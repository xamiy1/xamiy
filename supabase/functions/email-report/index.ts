// XAMİY email reports & backups — sends a summary email (or a backup JSON
// attachment) via Resend. Requires secret RESEND_API_KEY (optional MAIL_FROM).
// Callers: authenticated user (own report) or the service role (scheduled send).
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
function esc(s: unknown): string { return String(s ?? "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c])); }
function summaryHtml(s: any): string {
  const rows = (arr: any[]) => (arr || []).map((r) => `<tr><td style="padding:6px 10px;border-bottom:1px solid #e5e9f2">${esc(r[0])}</td><td style="padding:6px 10px;border-bottom:1px solid #e5e9f2;text-align:end">${esc(r[1])}</td></tr>`).join("");
  return `<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#172033">
<h2 style="margin:0 0 4px">XAMİY ${esc(s.title || "Report")}</h2>
<p style="color:#667;margin-top:0">${esc(s.period || "")}</p>
<table style="width:100%;border-collapse:collapse;font-size:15px">
<tr><td style="padding:6px 10px;border-bottom:1px solid #e5e9f2">${esc(s.balanceLabel || "Balance")}</td><td style="padding:6px 10px;border-bottom:1px solid #e5e9f2;text-align:end"><b>${esc(s.balance)}</b></td></tr>
<tr><td style="padding:6px 10px;border-bottom:1px solid #e5e9f2">${esc(s.incomeLabel || "Income")}</td><td style="padding:6px 10px;border-bottom:1px solid #e5e9f2;text-align:end">${esc(s.income)}</td></tr>
<tr><td style="padding:6px 10px;border-bottom:1px solid #e5e9f2">${esc(s.expenseLabel || "Expenses")}</td><td style="padding:6px 10px;border-bottom:1px solid #e5e9f2;text-align:end">${esc(s.expenses)}</td></tr>
</table>
${s.topCategories?.length ? `<h3 style="margin:18px 0 6px">${esc(s.topTitle || "Top categories")}</h3><table style="width:100%;border-collapse:collapse;font-size:14px">${rows(s.topCategories)}</table>` : ""}
<p style="color:#99;font-size:12px;margin-top:22px">XAMİY · xamiy.com</p></div>`;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const RESEND_KEY = Deno.env.get("RESEND_API_KEY") || "";
  const FROM = Deno.env.get("MAIL_FROM") || "XAMİY Reports <reports@xamiy.com>";
  let payload: any = {};
  try { payload = await req.json(); } catch { payload = {}; }
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  const isService = token === SERVICE_KEY;
  let userId: string | null = null, userEmail = "";
  if (!isService) {
    const userRes = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SERVICE_KEY, Authorization: authHeader } });
    if (!userRes.ok) return jsonRes({ error: "unauthorized" }, 401);
    const u = await userRes.json(); userId = u.id; userEmail = u.email || "";
  } else if (payload.user_id) userId = payload.user_id;
  let recipient = String(payload.recipient || "");
  if (!recipient && userId) {
    const rRes = await fetch(SUPABASE_URL + "/rest/v1/email_reports?user_id=eq." + encodeURIComponent(userId) + "&select=recipient", { headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY } });
    if (rRes.ok) { const rows = await rRes.json(); if (rows?.[0]?.recipient) recipient = rows[0].recipient; }
  }
  if (!recipient) recipient = userEmail;
  if (!recipient) return jsonRes({ error: "no recipient" }, 400);
  if (!RESEND_KEY) return jsonRes({ configured: false });
  const isBackup = payload.type === "backup";
  const subject = String(payload.subject || (isBackup ? "XAMİY Backup" : "XAMİY Report"));
  const body: any = {
    from: FROM, to: [recipient], subject,
    html: isBackup ? "<p>Your XAMİY backup is attached.</p>" : summaryHtml(payload.summary || {}),
  };
  if (isBackup && payload.contentB64) body.attachments = [{ filename: String(payload.filename || "xamiy-backup.json"), content: String(payload.contentB64) }];
  const res = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RESEND_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) return jsonRes({ error: data?.message || "send failed" }, 502);
  if (userId) {
    await fetch(SUPABASE_URL + "/rest/v1/email_reports?user_id=eq." + encodeURIComponent(userId), { method: "PATCH", headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ updated_at: new Date().toISOString() }) });
  }
  return jsonRes({ sent: true, id: data.id || null });
});
