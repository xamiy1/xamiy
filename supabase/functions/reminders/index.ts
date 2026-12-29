// XAMİY scheduled reminders — scans synced user data for due loan installments,
// unpaid invoices and low stock, then pushes ONE digest per user via send-push.
// Invoked by pg_cron daily (header x-cron-secret) or by the service role.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const CRON_SECRET = Deno.env.get("CRON_SECRET") || "";
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  const cronOk = CRON_SECRET && req.headers.get("x-cron-secret") === CRON_SECRET;
  const serviceOk = SERVICE_KEY && token === SERVICE_KEY;
  if (!cronOk && !serviceOk) return jsonRes({ error: "unauthorized" }, 401);
  if (!SUPABASE_URL || !SERVICE_KEY) return jsonRes({ error: "missing config" }, 500);
  const H = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY };
  const subsRes = await fetch(SUPABASE_URL + "/rest/v1/push_subscriptions?select=user_id", { headers: H });
  if (!subsRes.ok) return jsonRes({ error: "subs read failed" }, 500);
  const subs = await subsRes.json();
  const userIds = [...new Set((subs || []).map((s: any) => s.user_id).filter(Boolean))];
  if (!userIds.length) return jsonRes({ users: 0, sent: 0 });
  const dataRes = await fetch(SUPABASE_URL + "/rest/v1/user_data?select=user_id,bucket,data&user_id=in.(" + userIds.join(",") + ")", { headers: H });
  if (!dataRes.ok) return jsonRes({ error: "data read failed" }, 500);
  const rows = await dataRes.json();
  const byUser: Record<string, any[]> = {};
  for (const r of rows || []) { (byUser[r.user_id] ||= []).push(r); }
  const now = new Date();
  const monthKey = now.toISOString().slice(0, 7);
  let sent = 0;
  for (const uid of userIds) {
    const lines: string[] = [];
    for (const row of byUser[uid] || []) {
      const d = row.data || {};
      for (const l of d.loans || []) {
        if (l.due && +l.principal > +l.paid) {
          let due = new Date(now.getFullYear(), now.getMonth(), +l.due);
          if (due.getTime() < now.getTime() - 864e5) due = new Date(now.getFullYear(), now.getMonth() + 1, +l.due);
          const days = Math.round((due.getTime() - now.getTime()) / 864e5);
          if (days >= -1 && days <= 3) lines.push(`Loan due: ${String(l.name || "").slice(0, 40)}`);
        }
      }
      const unpaidInv = (d.inv || []).filter((x: any) => !x.p).length;
      if (unpaidInv) lines.push(`Unpaid invoices: ${unpaidInv}`);
      const low = (d.inventory || []).filter((p: any) => !p.archived && +p.qty <= +(p.reorder || 0)).length;
      if (low) lines.push(`Low stock items: ${low}`);
      void monthKey;
    }
    if (!lines.length) continue;
    const res = await fetch(SUPABASE_URL + "/functions/v1/send-push", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + SERVICE_KEY, apikey: SERVICE_KEY },
      body: JSON.stringify({ user_id: uid, title: "XAMİY", body: lines.slice(0, 3).join(" · "), url: "./?go=wal" }),
    });
    if (res.ok) sent++;
  }
  return jsonRes({ users: userIds.length, sent });
});
