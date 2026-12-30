// XAMİY password-reset OTP — emails a 6-digit code via Resend from the single
// unified sender "XAMİY Support <support@xamiy.com>", and after the code is
// verified hands the client a one-time recovery token_hash (from the service
// role) so it can open a Supabase session and set a new password. No Supabase
// Auth email template is involved, so sender/branding stay fully ours.
// Codes are stored as SHA-256(email:code), expire after 10 minutes, allow
// 5 attempts, one code per 60s per email, max 5 codes/hour/email.
// Responses are always 200 with {ok} so the client can read business errors;
// unknown emails also return {ok:true} (no enumeration from here — the app
// gates on registration before calling).
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }

const FROM = Deno.env.get("MAIL_FROM") || "XAMİY Support <support@xamiy.com>";
const TTL_MS = 10 * 60 * 1000;
const COOLDOWN_MS = 60 * 1000;
const MAX_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

type Lang = "ar" | "en" | "tr";
const normLang = (x: unknown): Lang => (x === "en" || x === "tr" ? x : "ar");

const COPY: Record<Lang, { subject: string; title: string; body: string; foot: string; badCode: string; sendFail: string; notConfig: string }> = {
  ar: {
    subject: "رمز استعادة كلمة المرور — XAMİY",
    title: "رمز استعادة كلمة المرور",
    body: "أدخل هذا الرمز في تطبيق XAMİY لتعيين كلمة مرور جديدة. الرمز صالح لمدة 10 دقائق فقط.",
    foot: "إذا لم تطلب هذا الرمز، تجاهل هذه الرسالة. — فريق XAMİY Support",
    badCode: "الرمز غير صحيح أو انتهت صلاحيته",
    sendFail: "تعذّر إرسال رمز الاستعادة. حاول مرة أخرى لاحقاً.",
    notConfig: "البريد غير مهيأ بعد على الخادم.",
  },
  en: {
    subject: "Your XAMİY password reset code",
    title: "Your password reset code",
    body: "Enter this code in the XAMİY app to set a new password. It expires in 10 minutes.",
    foot: "If you did not request this code, please ignore this email. — XAMİY Support",
    badCode: "Invalid or expired code",
    sendFail: "Could not send the reset code. Please try again later.",
    notConfig: "Email is not configured on the server yet.",
  },
  tr: {
    subject: "XAMİY parola sıfırlama kodunuz",
    title: "Parola sıfırlama kodunuz",
    body: "Yeni bir parola belirlemek için bu kodu XAMİY uygulamasına girin. Kod 10 dakika içinde geçerlidir.",
    foot: "Bu kodu siz talep etmediyseniz, lütfen bu e-postayı görmezden gelin. — XAMİY Support",
    badCode: "Kod geçersiz veya süresi doldu",
    sendFail: "Sıfırlama kodu gönderilemedi. Lütfen daha sonra tekrar deneyin.",
    notConfig: "E-posta sunucuda henüz yapılandırılmadı.",
  },
};

async function sha256hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function genCode(): string {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 1000000).padStart(6, "0");
}
function mailHtml(code: string, lang: Lang): string {
  const c = COPY[lang];
  const dir = lang === "ar" ? "rtl" : "ltr";
  return `<div dir="${dir}" style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#172033;text-align:center">
<h2 style="margin:0 0 10px">${c.title}</h2>
<p style="color:#445;font-size:15px;margin:0 0 18px">${c.body}</p>
<div style="display:inline-block;font-size:34px;font-weight:700;letter-spacing:8px;color:#172033;background:#f1f4fa;border:1px solid #d9e1ee;border-radius:12px;padding:12px 22px" dir="ltr">${code}</div>
<p style="color:#99;font-size:12px;margin-top:22px">${c.foot}</p>
</div>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const RESEND_KEY = Deno.env.get("RESEND_API_KEY") || "";
  if (!SUPABASE_URL || !SERVICE_KEY) return jsonRes({ ok: false, error: "missing config" }, 500);
  const H = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json" };
  let payload: any = {};
  try { payload = await req.json(); } catch { payload = {}; }
  const email = String(payload.email || "").trim().toLowerCase();
  const lang = normLang(payload.lang);
  const c = COPY[lang];
  if (!email || email.indexOf("@") < 1) return jsonRes({ ok: false, text: c.badCode });

  if (payload.action === "send") {
    if (!RESEND_KEY) return jsonRes({ ok: false, text: c.notConfig });
    // account must exist (silent ok otherwise — no enumeration from here)
    let found = false;
    for (let page = 1; page <= 3 && !found; page++) {
      const uRes = await fetch(SUPABASE_URL + "/auth/v1/admin/users?per_page=200&page=" + page + "&search=" + encodeURIComponent(email), { headers: H }).catch(() => null);
      if (!uRes || !uRes.ok) return jsonRes({ ok: false, text: c.sendFail });
      const uData: any = await uRes.json().catch(() => ({}));
      const users = uData.users || [];
      found = users.some((u: any) => String(u.email || "").toLowerCase() === email);
      if (users.length < 200) break;
    }
    if (!found) return jsonRes({ ok: true });
    // cooldown + hourly cap from recent codes
    const rRes = await fetch(SUPABASE_URL + "/rest/v1/password_reset_codes?email=eq." + encodeURIComponent(email) + "&order=created_at.desc&limit=" + MAX_PER_HOUR + "&select=created_at", { headers: H });
    if (rRes.ok) {
      const rows: any[] = await rRes.json();
      const now = Date.now();
      if (rows.length && now - new Date(rows[0].created_at).getTime() < COOLDOWN_MS) return jsonRes({ ok: true });
      const hourAgo = rows.filter((r) => now - new Date(r.created_at).getTime() < 3600 * 1000).length;
      if (hourAgo >= MAX_PER_HOUR) return jsonRes({ ok: true });
    }
    const code = genCode();
    const codeHash = await sha256hex(email + ":" + code);
    // invalidate previous unused codes for this email
    await fetch(SUPABASE_URL + "/rest/v1/password_reset_codes?email=eq." + encodeURIComponent(email) + "&used=eq.false", { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ used: true }) }).catch(() => {});
    const iRes = await fetch(SUPABASE_URL + "/rest/v1/password_reset_codes", { method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify({ email, code_hash: codeHash, expires_at: new Date(Date.now() + TTL_MS).toISOString() }) });
    if (!iRes.ok) return jsonRes({ ok: false, text: c.sendFail });
    const mRes = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RESEND_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ from: FROM, to: [email], subject: c.subject, html: mailHtml(code, lang) }) });
    if (!mRes.ok) {
      const detail = await mRes.text().catch(() => "");
      console.log("password-reset-otp resend rejected:", detail.slice(0, 300));
      return jsonRes({ ok: false, text: c.sendFail });
    }
    return jsonRes({ ok: true });
  }

  if (payload.action === "verify") {
    const code = String(payload.code || "").replace(/\D/g, "");
    if (code.length !== 6) return jsonRes({ ok: false, text: c.badCode });
    const rRes = await fetch(SUPABASE_URL + "/rest/v1/password_reset_codes?email=eq." + encodeURIComponent(email) + "&used=eq.false&order=created_at.desc&limit=1", { headers: H });
    if (!rRes.ok) return jsonRes({ ok: false, text: c.badCode });
    const rows: any[] = await rRes.json();
    const row = rows && rows[0];
    if (!row || new Date(row.expires_at).getTime() < Date.now() || row.attempts >= MAX_ATTEMPTS) return jsonRes({ ok: false, text: c.badCode });
    const given = await sha256hex(email + ":" + code);
    const mark = async (patch: any) => { await fetch(SUPABASE_URL + "/rest/v1/password_reset_codes?id=eq." + row.id, { method: "PATCH", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify(patch) }).catch(() => {}); };
    if (given !== row.code_hash) { await mark({ attempts: (row.attempts || 0) + 1 }); return jsonRes({ ok: false, text: c.badCode }); }
    await mark({ used: true });
    // one-time recovery token -> client opens a session with verifyOtp(token_hash)
    const gRes = await fetch(SUPABASE_URL + "/auth/v1/admin/generate_link", { method: "POST", headers: H, body: JSON.stringify({ type: "recovery", email }) });
    if (!gRes.ok) return jsonRes({ ok: false, text: c.badCode });
    const gData: any = await gRes.json().catch(() => ({}));
    const hashed = gData.hashed_token || (gData.properties && gData.properties.hashed_token) || "";
    if (!hashed) return jsonRes({ ok: false, text: c.badCode });
    return jsonRes({ ok: true, hashed_token: hashed });
  }

  return jsonRes({ ok: false, text: c.badCode });
});
