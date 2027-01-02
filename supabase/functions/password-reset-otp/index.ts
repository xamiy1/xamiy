// XAMİY password-reset OTP — emails a 6-digit code via Resend from the single
// unified sender "XAMİY Support <support@xamiy.com>", and after the code is
// verified hands the client a one-time recovery token_hash (from the service
// role) so it can open a Supabase session and set a new password. No Supabase
// Auth email template is involved, so sender/branding stay fully ours.
// Codes are stored as HMAC-SHA256(OTP_PEPPER, email:code) (legacy SHA-256
// hashes from before the pepper deploy are accepted until they expire),
// expire after 10 minutes, allow
// 5 attempts, one code per 60s per email, max 5 codes/hour/email.
// Batch N/S: per-source (20/h) and global (1000/h) send caps gate issuance first (fail-closed).
// Responses are always 200 with {ok} so the client can read business errors;
// unknown emails also return {ok:true} (no enumeration from here — the app
// gates on registration before calling).
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }

const FROM = Deno.env.get("MAIL_FROM") || "XAMİY Support <support@xamiy.com>";
const TPL_AR = Deno.env.get("RESEND_OTP_TPL_AR") || "";
const TPL_EN = Deno.env.get("RESEND_OTP_TPL_EN") || "";
const TPL_TR = Deno.env.get("RESEND_OTP_TPL_TR") || "";
const TTL_MS = 10 * 60 * 1000;
const COOLDOWN_MS = 60 * 1000;
const MAX_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

type Lang = "ar" | "en" | "tr";
const normLang = (x: unknown): Lang => (x === "en" || x === "tr" ? x : "ar");

const COPY: Record<Lang, { subject: string; tag: string; title: string; body: string; exp: string; sec: string; badCode: string; sendFail: string; notConfig: string }> = {
  ar: {
    subject: "رمز استعادة كلمة المرور — XAMİY",
    tag: "الدعم الفني",
    title: "رمز استعادة كلمة المرور",
    body: "أدخل هذا الرمز في تطبيق XAMİY لتعيين كلمة مرور جديدة لحسابك.",
    exp: "هذا الرمز صالح لمدة 10 دقائق فقط.",
    sec: "نصيحة أمنية: لا تشارك هذا الرمز مع أي شخص — فريق XAMİY لن يطلب منك الرمز أبداً. إذا لم تطلب استعادة كلمة المرور، تجاهل هذه الرسالة.",
    badCode: "الرمز غير صحيح أو انتهت صلاحيته",
    sendFail: "تعذّر إرسال رمز الاستعادة. حاول مرة أخرى لاحقاً.",
    notConfig: "البريد غير مهيأ بعد على الخادم.",
  },
  en: {
    subject: "Your XAMİY password reset code",
    tag: "Support Team",
    title: "Password reset code",
    body: "Enter this code in the XAMİY app to set a new password for your account.",
    exp: "This code expires in 10 minutes.",
    sec: "Security tip: never share this code with anyone — XAMİY will never ask you for it. If you didn't request a password reset, please ignore this email.",
    badCode: "Invalid or expired code",
    sendFail: "Could not send the reset code. Please try again later.",
    notConfig: "Email is not configured on the server yet.",
  },
  tr: {
    subject: "XAMİY parola sıfırlama kodunuz",
    tag: "Destek Ekibi",
    title: "Parola sıfırlama kodunuz",
    body: "Hesabınız için yeni bir parola belirlemek üzere bu kodu XAMİY uygulamasına girin.",
    exp: "Kodun süresi 10 dakika içinde dolacaktır.",
    sec: "Güvenlik ipucu: bu kodu kimseyle paylaşmayın — XAMİY sizden asla istemez. Parola sıfırlama talebinde bulunmadıysanız, bu e-postayı görmezden gelin.",
    badCode: "Kod geçersiz veya süresi doldu",
    sendFail: "Sıfırlama kodu gönderilemedi. Lütfen daha sonra tekrar deneyin.",
    notConfig: "E-posta sunucuda henüz yapılandırılmadı.",
  },
};

async function sha256hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const OTP_PEPPER = Deno.env.get("OTP_PEPPER") || "";
async function hmacHex(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const buf = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function codeHashFor(email: string, code: string): Promise<string> {
  return OTP_PEPPER ? await hmacHex(OTP_PEPPER, email + ":" + code) : await sha256hex(email + ":" + code);
}
function genCode(): string {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 1000000).padStart(6, "0");
}
function mailHtml(code: string, lang: Lang): string {
  const c = COPY[lang];
  const rtl = lang === "ar";
  const align = rtl ? "right" : "left";
  const dir = rtl ? "rtl" : "ltr";
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f6f3;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f3;padding:34px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e3e8e0;border-radius:16px;overflow:hidden">
<tr><td bgcolor="#1d9e57" style="background:#1d9e57;padding:24px 30px;text-align:${align}" dir="${dir}">
<div style="font-size:27px;font-weight:800;color:#ffffff;letter-spacing:1px">XAMİY</div>
<div style="font-size:12px;color:#d9f4e3;margin-top:3px">${c.tag}</div>
</td></tr>
<tr><td style="padding:30px 30px 4px;text-align:${align}" dir="${dir}">
<h1 style="margin:0 0 10px;font-size:22px;line-height:1.4;color:#14231a">${c.title}</h1>
<p style="margin:0;font-size:15px;line-height:1.75;color:#44524a">${c.body}</p>
</td></tr>
<tr><td align="center" style="padding:24px 30px 4px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td dir="ltr" style="background:#eef6f0;border:1.5px solid #1d9e57;border-radius:14px;padding:16px 22px 16px 32px;font-size:37px;font-weight:800;letter-spacing:10px;color:#14231a;font-family:Arial,Helvetica,sans-serif">${code}</td></tr></table>
</td></tr>
<tr><td style="padding:14px 30px 0;text-align:center" dir="${dir}">
<p style="margin:0;font-size:13px;color:#7a877e">${c.exp}</p>
</td></tr>
<tr><td style="padding:20px 30px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#fff8e6;border:1px solid #f0e2b6;border-radius:10px;padding:12px 16px;font-size:12.5px;line-height:1.75;color:#7a6420;text-align:${align}" dir="${dir}">${c.sec}</td></tr></table>
</td></tr>
<tr><td style="background:#f7faf7;border-top:1px solid #e8eee8;padding:16px 30px;text-align:center">
<p style="margin:0;font-size:12px;color:#8a978d">XAMİY Support · xamiy.com</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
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
    // Batch J (obs 48): never issue new codes without the HMAC pepper (plain
    // SHA-256 of a 6-digit code is offline-brute-forceable if the table leaks).
    // Verify still accepts legacy plain hashes until they expire.
    if (!OTP_PEPPER) return jsonRes({ ok: false, text: c.notConfig });
    // Batch N (obs 55): per-source + global hourly send caps, checked before
    // any user lookup. Source = last X-Forwarded-For entry (platform-appended
    // real client IP). Capped requests get the same silent ok:true as unknown
    // emails. Batch S (obs 13): RPC unreachable -> fail closed with the same
    // silent ok:true (nothing issued) instead of silently dropping the caps.
    const xffParts = (req.headers.get('x-forwarded-for') || '').split(',');
    const srcRaw = (xffParts[xffParts.length - 1] || req.headers.get('cf-connecting-ip') || '').trim();
    const srcKey = srcRaw ? await sha256hex(srcRaw) : '';
    const srcBump = async (k: string, limit: number): Promise<boolean> => {
      const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/otp_source_bump', { method: 'POST', headers: H, body: JSON.stringify({ p_src: k, p_limit: limit }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      return r === true;
    };
    if (srcKey && !(await srcBump(srcKey, 20))) return jsonRes({ ok: true });
    if (!(await srcBump('global', 1000))) return jsonRes({ ok: true });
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
    const code = genCode();
    const codeHash = await codeHashFor(email, code);
    // Atomic issue (audit 34): advisory-locked cooldown + hourly cap + invalidate + insert in one DB transaction. Fail closed on RPC error.
    const iss = await fetch(SUPABASE_URL + "/rest/v1/rpc/otp_issue_code", { method: "POST", headers: H, body: JSON.stringify({ p_email: email, p_code_hash: codeHash, p_ttl_seconds: TTL_MS / 1000, p_cooldown_seconds: COOLDOWN_MS / 1000, p_max_per_hour: MAX_PER_HOUR }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!iss) return jsonRes({ ok: false, text: c.sendFail });
    if (!iss.ok) return jsonRes({ ok: true }); // cooldown/capped: silent (no enumeration, no email)
    // Email is always English for now (AR/TR templates come later): use the
    // EN Resend template when configured, else the built-in English HTML.
    const mailBody: any = TPL_EN
      ? { from: FROM, to: [email], subject: COPY.en.subject, template: { id: TPL_EN, variables: { code } } }
      : { from: FROM, to: [email], subject: COPY.en.subject, html: mailHtml(code, "en") };
    const mRes = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RESEND_KEY, "Content-Type": "application/json" }, body: JSON.stringify(mailBody) });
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
    const given = await codeHashFor(email, code);
    const legacy = OTP_PEPPER ? await sha256hex(email + ":" + code) : given;
    // Atomic consume (audit 34): row lock + expiry/attempts + hash compare + one-time mark (or atomic bump) in one transaction. Fail closed on RPC error — no PATCH fallback.
    const cres = await fetch(SUPABASE_URL + "/rest/v1/rpc/otp_consume", { method: "POST", headers: H, body: JSON.stringify({ p_email: email, p_hashes: legacy !== given ? [given, legacy] : [given], p_max_attempts: MAX_ATTEMPTS }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!cres || !cres.ok) return jsonRes({ ok: false, text: c.badCode });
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
