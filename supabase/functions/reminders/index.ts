// XAMİY scheduled reminders — scans synced user data for due loan installments,
// unpaid invoices and low stock, then pushes ONE digest per user via send-push.
// Invoked by pg_cron daily (header x-cron-secret) or by the service role.
// Processes subscription pages (100 rows, user_id cursor) with 8-way
// concurrency and continues the chain via waitUntil self-invocation, so it
// scales to large subscriber counts without one giant query or timeouts.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
const PAGE = 100;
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
  let payload: any = {};
  try { payload = await req.json(); } catch { payload = {}; }
  const after = String(payload.after || "");
  let q = SUPABASE_URL + "/rest/v1/push_subscriptions?select=user_id&order=user_id.asc&limit=" + PAGE;
  if (after) q += "&user_id=gt." + encodeURIComponent(after);
  const subsRes = await fetch(q, { headers: H });
  if (!subsRes.ok) return jsonRes({ error: "subs read failed" }, 500);
  const subs = await subsRes.json();
  const userIds: string[] = [...new Set((subs || []).map((s: any) => s.user_id).filter(Boolean))] as string[];
  let sent = 0;
  if (userIds.length) {
    const dataRes = await fetch(SUPABASE_URL + "/rest/v1/user_data?select=user_id,bucket,data&user_id=in.(" + userIds.join(",") + ")", { headers: H });
    if (!dataRes.ok) return jsonRes({ error: "data read failed" }, 500);
    const rows = await dataRes.json();
    const byUser: Record<string, any[]> = {};
    for (const r of rows || []) { (byUser[r.user_id] ||= []).push({ bucket: r.bucket || "", data: r.data || {} }); }
    // Entity overlay: loans/inv/inventory arrays live in sync_rows after the
    // cutover; overlay them (paged, stable order) onto the scalar payloads.
    // Fields without entity rows keep their legacy user_data arrays.
    const entAll: any[] = [];
    for (let off = 0; off < 50000; off += 1000) {
      const er = await fetch(SUPABASE_URL + "/rest/v1/sync_rows?select=user_id,bucket,field,ord,data&user_id=in.(" + userIds.join(",") + ")&field=in.(loans,inv,inventory)&order=user_id.asc,bucket.asc,field.asc,ord.asc&offset=" + off + "&limit=1000", { headers: H }).catch(() => null);
      if (!er || !er.ok) break;
      const batch: any[] = await er.json().catch(() => []);
      entAll.push(...batch);
      if (batch.length < 1000) break;
    }
    if (entAll.length) {
      const byKey: Record<string, any[]> = {};
      for (const r of entAll) { const k = r.user_id + "|" + (r.bucket || "") + "|" + r.field; (byKey[k] ||= []).push(r); }
      for (const uid2 of Object.keys(byUser)) {
        for (const ent of byUser[uid2]) {
          for (const f of ["loans", "inv", "inventory"]) {
            const k2 = uid2 + "|" + ent.bucket + "|" + f;
            if (byKey[k2] && byKey[k2].length) ent.data[f] = byKey[k2].slice().sort((a: any, b: any) => (a.ord || 0) - (b.ord || 0)).map((r: any) => r.data);
          }
        }
      }
    }
    const now = new Date();
    const process = async (uid: string) => {
      const lines: string[] = [];
      for (const ent of byUser[uid] || []) {
        const d = ent.data || {};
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
      }
      if (!lines.length) return;
      const res = await fetch(SUPABASE_URL + "/functions/v1/send-push", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + SERVICE_KEY, apikey: SERVICE_KEY },
        body: JSON.stringify({ user_id: uid, title: "XAMİY", body: lines.slice(0, 3).join(" · "), url: "./?go=wal" }),
      }).catch(() => null);
      if (res && res.ok) sent++;
    };
    let wi = 0;
    await Promise.all(Array.from({ length: Math.min(8, Math.max(1, userIds.length)) }, async () => { while (wi < userIds.length) { const cur = userIds[wi++]; await process(cur); } }));
  }
  const done = (subs || []).length < PAGE;
  if (!done) {
    const lastId = String(subs[subs.length - 1].user_id || "");
    const cont = fetch(SUPABASE_URL + "/functions/v1/reminders", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SERVICE_KEY, apikey: SERVICE_KEY }, body: JSON.stringify({ after: lastId }) }).catch(() => {});
    try { (globalThis as any).EdgeRuntime?.waitUntil(cont); } catch (e) { await cont; }
  }
  return jsonRes({ users: userIds.length, sent, continuing: !done });
});
