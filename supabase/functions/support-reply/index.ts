// XAMİY support replies — admin-only. Sends the admin's reply for a support
// ticket to the customer via Resend (MAIL_FROM env, default
// "XAMİY Support <support@xamiy.com>", reply-to support@xamiy.com).
// Caller must be a service key or a user listed in xamiy_admins (same gate as
// admin-notify). The ticket row (reply/status) is saved by the client first;
// this function only delivers the email and stamps emailed_at.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
function esc(s: unknown): string { return String(s ?? "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c])); }
const SUBJECTS: Record<string, Record<string, string>> = {
  account: { ar: "الحساب والاشتراكات", en: "Account & subscriptions", tr: "Hesap ve abonelikler", fr: "Compte et abonnements" },
  personal: { ar: "القسم الشخصي", en: "Personal section", tr: "Kişisel bölüm", fr: "Section personnelle" },
  bp: { ar: "القسم المتقدم (Business Pro)", en: "Advanced section (Business Pro)", tr: "Gelişmiş bölüm (Business Pro)", fr: "Section avancée (Business Pro)" },
  tech: { ar: "مشكلة تقنية", en: "Technical issue", tr: "Teknik sorun", fr: "Problème technique" },
  other: { ar: "أخرى", en: "Other", tr: "Diğer", fr: "Autre" },
  general: { ar: "عام", en: "General", tr: "Genel", fr: "Général" },
};
const COPY: Record<string, any> = {
  ar: { subject: (s: string) => `رد XAMİY على رسالتك: ${s}`, hello: (n: string) => `أهلًا ${n}،`, intro: "شكرًا لتواصلك معنا. هذا ردّ فريق الدعم على رسالتك:", yours: "رسالتك:", reply: "ردّنا:", footer: "يمكنك الرد على هذا البريد مباشرة وسيصلنا ردّك. — فريق XAMİY" },
  en: { subject: (s: string) => `Your XAMİY reply: ${s}`, hello: (n: string) => `Hello ${n},`, intro: "Thanks for contacting us. Here is the support team's reply to your message:", yours: "Your message:", reply: "Our reply:", footer: "You can reply directly to this email and your answer will reach us. — XAMİY Support" },
  tr: { subject: (s: string) => `XAMİY yanıtınız: ${s}`, hello: (n: string) => `Merhaba ${n},`, intro: "Bizimle iletişime geçtiğiniz için teşekkürler. Destek ekibimizin yanıtı:", yours: "Mesajınız:", reply: "Yanıtımız:", footer: "Bu e-postayı doğrudan yanıtlayabilirsiniz. — XAMİY Destek" },
  fr: { subject: (s: string) => `Votre réponse XAMİY : ${s}`, hello: (n: string) => `Bonjour ${n},`, intro: "Merci de nous avoir contactés. Voici la réponse de l'équipe de support :", yours: "Votre message :", reply: "Notre réponse :", footer: "Vous pouvez répondre directement à cet e-mail. — L'équipe XAMİY" },
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
  const MAIL_FROM = Deno.env.get("MAIL_FROM") || "XAMİY Support <support@xamiy.com>";
  if (!SUPABASE_URL || !SERVICE_KEY) return jsonRes({ error: "missing config" }, 500);
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  let isAdmin = token === SERVICE_KEY;
  if (!isAdmin && token) {
    try {
      const r = await fetch(SUPABASE_URL + "/rest/v1/rpc/is_xamiy_admin", { method: "POST", headers: { apikey: ANON_KEY, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: "{}" });
      isAdmin = r.ok && (await r.json()) === true;
    } catch (e) { isAdmin = false; }
  }
  if (!isAdmin) return jsonRes({ error: "forbidden" }, 403);
  let payload: any = {};
  try { payload = await req.json(); } catch (e) { return jsonRes({ error: "bad json" }, 400); }
  const ticketId = String(payload.ticket_id || "");
  if (!ticketId) return jsonRes({ error: "ticket_id required" }, 400);
  const H = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY };
  const tr = await fetch(SUPABASE_URL + "/rest/v1/support_tickets?id=eq." + encodeURIComponent(ticketId) + "&select=*", { headers: H });
  if (!tr.ok) return jsonRes({ error: "ticket load failed" }, 502);
  const rows = await tr.json().catch(() => []);
  const t = rows && rows[0];
  if (!t || !t.email || !t.reply) return jsonRes({ error: "ticket not found or empty reply" }, 404);
  if (!RESEND_API_KEY) return jsonRes({ configured: false });
  const lang = COPY[String(t.lang || "en")] ? String(t.lang) : "en";
  const c = COPY[lang];
  const subjLabel = (SUBJECTS[String(t.subject || "general")] || SUBJECTS.general)[lang];
  const subject = c.subject(subjLabel);
  const paras = (s: string) => String(s).split(/\n+/).map((p: string) => `<p style="margin:0 0 10px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#172033">
<p style="margin:0 0 10px">${esc(c.hello(String(t.name || "")))}</p>
<p style="margin:0 0 14px">${esc(c.intro)}</p>
<h3 style="margin:0 0 6px;font-size:15px">${esc(c.yours)}</h3>
<div style="background:#f4f6fb;border-radius:10px;padding:12px 14px;margin-bottom:16px">${paras(String(t.message || ""))}</div>
<h3 style="margin:0 0 6px;font-size:15px">${esc(c.reply)}</h3>
<div style="background:#eef8f1;border-radius:10px;padding:12px 14px;margin-bottom:16px">${paras(String(t.reply))}</div>
<p style="color:#667;font-size:12px;margin-top:18px">${esc(c.footer)} · XAMİY · xamiy.com</p></div>`;
  const text = `${c.hello(String(t.name || ""))}\n\n${c.intro}\n\n${c.yours}\n${t.message}\n\n${c.reply}\n${t.reply}\n\n${c.footer} · XAMİY · xamiy.com`;
  const mr = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RESEND_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ from: MAIL_FROM, to: [String(t.email)], reply_to: "support@xamiy.com", subject, html, text }) });
  const md: any = await mr.json().catch(() => ({}));
  if (!mr.ok) return jsonRes({ error: md?.message || "send failed" }, 502);
  try { await fetch(SUPABASE_URL + "/rest/v1/support_tickets?id=eq." + encodeURIComponent(ticketId), { method: "PATCH", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ emailed_at: new Date().toISOString() }) }); } catch (e) {}
  return jsonRes({ sent: true, id: md.id || null });
});
