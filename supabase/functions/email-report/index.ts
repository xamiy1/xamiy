// XAMİY email reports & backups — sends a summary email (or a backup JSON
// attachment) via Resend. Requires secret RESEND_API_KEY (optional MAIL_FROM).
// Callers: authenticated user (own report), the service role, or pg_cron
// (header x-cron-secret + {cron:true} sends the latest stored snapshot to
// every active email_reports subscriber).
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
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
  const CRON_SECRET = Deno.env.get("CRON_SECRET") || "";
  const FROM = Deno.env.get("MAIL_FROM") || "XAMİY Support <support@xamiy.com>";
  const H = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY };
  const sendMail = async (recipient: string, subject: string, html: string) => {
    const res = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RESEND_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ from: FROM, to: [recipient], subject, html }) });
    const data: any = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, id: data.id || null } : { ok: false, error: data?.message || "send failed" };
  };
  let payload: any = {};
  try { payload = await req.json(); } catch { payload = {}; }
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  const cronOk = CRON_SECRET && req.headers.get("x-cron-secret") === CRON_SECRET;
  const isService = (SERVICE_KEY && token === SERVICE_KEY) || !!cronOk;
  // ---- scheduled mode: send latest stored snapshot to every active subscriber
  if (payload.cron && (isService || cronOk)) {
    if (!RESEND_KEY) return jsonRes({ configured: false });
    // Chunked + concurrent so weekly runs scale: PAGE subscribers per
    // invocation (8 in parallel), then continue via waitUntil self-invocation
    // with a user_id cursor. pg_cron starts each run at the first page.
    const PAGE = 200;
    const after = String(payload.after || "");
    let q = SUPABASE_URL + "/rest/v1/email_reports?active=eq.true&select=user_id,recipient&order=user_id.asc&limit=" + PAGE;
    if (after) q += "&user_id=gt." + encodeURIComponent(after);
    const rRes = await fetch(q, { headers: H });
    if (!rRes.ok) return jsonRes({ error: "db read failed" }, 500);
    const subs: any[] = await rRes.json();
    let sent = 0;
    const work = async (s: any) => {
      if (!s.recipient) return;
      const snapRes = await fetch(SUPABASE_URL + "/rest/v1/report_snapshots?user_id=eq." + encodeURIComponent(s.user_id) + "&order=week.desc&limit=1&select=summary", { headers: H }).catch(() => null);
      if (!snapRes || !snapRes.ok) return;
      const snaps = await snapRes.json().catch(() => null);
      const summary = snaps?.[0]?.summary;
      if (!summary) return;
      const r = await sendMail(s.recipient, "XAMİY Report", summaryHtml(summary));
      if (r.ok) sent++;
    };
    let wi = 0;
    await Promise.all(Array.from({ length: Math.min(8, Math.max(1, subs.length)) }, async () => { while (wi < subs.length) { const cur = subs[wi++]; await work(cur); } }));
    const done = subs.length < PAGE;
    if (!done) {
      const lastId = String(subs[subs.length - 1].user_id || "");
      const cont = fetch(SUPABASE_URL + "/functions/v1/email-report", { method: "POST", headers: { ...H, apikey: SERVICE_KEY, "x-cron-secret": CRON_SECRET, "Content-Type": "application/json" }, body: JSON.stringify({ cron: true, after: lastId }) }).catch(() => {});
      try { (globalThis as any).EdgeRuntime?.waitUntil(cont); } catch (e) { await cont; }
    }
    return jsonRes({ sent, processed: subs.length, continuing: !done });
  }
  let userId: string | null = null, userEmail = "";
  if (!isService) {
    const userRes = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SERVICE_KEY, Authorization: authHeader } });
    if (!userRes.ok) return jsonRes({ error: "unauthorized" }, 401);
    const u = await userRes.json(); userId = u.id; userEmail = u.email || "";
  } else if (payload.user_id) userId = payload.user_id;
  // Batch J (obs 47): non-service callers may only mail themselves or their
  // configured reports address — payload.recipient is never trusted outright.
  let configuredRecipient = "";
  if (userId) {
    const rRes = await fetch(SUPABASE_URL + "/rest/v1/email_reports?user_id=eq." + encodeURIComponent(userId) + "&select=recipient", { headers: H });
    if (rRes.ok) { const rows = await rRes.json(); if (rows?.[0]?.recipient) configuredRecipient = rows[0].recipient; }
  }
  let recipient = configuredRecipient || userEmail;
  if (isService && payload.recipient) recipient = String(payload.recipient);
  if (!isService && payload.recipient) {
    const pr = String(payload.recipient).toLowerCase();
    if (pr === userEmail.toLowerCase() || pr === configuredRecipient.toLowerCase()) recipient = String(payload.recipient);
  }
  if (!recipient) return jsonRes({ error: "no recipient" }, 400);
  if (!RESEND_KEY) return jsonRes({ configured: false });
  // Batch J (obs 47): per-user daily send cap via atomic DB counter.
  // Batch S (obs 12): fail closed - if the counter cannot be reached or its
  // answer is not a number, nothing is sent (503). A broken limiter must
  // never degrade to unlimited sending.
  if (!isService && userId) {
    const bumpRes = await fetch(SUPABASE_URL + "/rest/v1/rpc/email_bump", { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ p_user: userId }) }).catch(() => null);
    if (!bumpRes || !bumpRes.ok) return jsonRes({ error: "email rate limit unavailable" }, 503);
    const n = await bumpRes.json().catch(() => null);
    if (typeof n !== "number") return jsonRes({ error: "email rate limit unavailable" }, 503);
    if (n > 20) return jsonRes({ error: "daily email limit exceeded" }, 429);
  }
  const isBackup = payload.type === "backup";
  const subject = String(payload.subject || (isBackup ? "XAMİY Backup" : "XAMİY Report"));
  // ---- backup with attachment goes through Resend directly (needs attachments field)
  if (isBackup) {
    const body: any = { from: FROM, to: [recipient], subject, html: "<p>Your XAMİY backup is attached.</p>" };
    if (payload.contentB64) {
      const b64 = String(payload.contentB64);
      if (Math.floor((b64.length * 3) / 4) > 1048576) return jsonRes({ error: "attachment too large" }, 400);
      const safeName = (String(payload.filename || "xamiy-backup.json").split(/[\\/]/).pop() || "xamiy-backup.json").replace(/[^\w.\- ]/g, "_").slice(0, 80) || "xamiy-backup.json";
      body.attachments = [{ filename: safeName, content: b64 }];
    }
    const res = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RESEND_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) return jsonRes({ error: data?.message || "send failed" }, 502);
    return jsonRes({ sent: true, id: data.id || null });
  }
  const r = await sendMail(recipient, subject, summaryHtml(payload.summary || {}));
  if (!r.ok) return jsonRes({ error: r.error }, 502);
  if (userId) {
    await fetch(SUPABASE_URL + "/rest/v1/email_reports?user_id=eq." + encodeURIComponent(userId), { method: "PATCH", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ updated_at: new Date().toISOString() }) });
  }
  return jsonRes({ sent: true, id: r.id || null });
});
