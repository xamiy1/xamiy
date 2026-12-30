// XAMİY Support admin notifications — admin-only.
// Inserts an in-app inbox message (shown on next app open) and/or sends
// Web Push via send-push, and/or an email via Resend when configured.
// Caller must be a service key or a user listed in xamiy_admins.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
  const MAIL_FROM = Deno.env.get("MAIL_FROM") || "XAMİY Support <support@xamiy.com>";
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!SUPABASE_URL || !SERVICE_KEY) return jsonRes({ error: "missing config" }, 500);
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
  const ids: string[] = (Array.isArray(payload.user_ids) ? payload.user_ids : payload.user_id ? [payload.user_id] : []).filter((x: any) => typeof x === "string" && x).slice(0, 500);
  const title = String(payload.title || "XAMİY").slice(0, 120);
  const body = String(payload.body || "").slice(0, 2000);
  const url = String(payload.url || "./?go=acc").slice(0, 300);
  const wantEmail = payload.email !== false;
  const wantPush = payload.push !== false;
  if (!ids.length || !body) return jsonRes({ error: "user_id(s) and body required" }, 400);
  const H = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json" };
  let inbox = 0, push = 0, email = 0;
  let emailById: Record<string, string> = {};
  if (wantEmail && RESEND_API_KEY) {
    try {
      const er = await fetch(SUPABASE_URL + "/rest/v1/profiles?select=id,email&id=in.(" + ids.join(",") + ")", { headers: H });
      if (er.ok) for (const row of await er.json()) if (row.email) emailById[row.id] = row.email;
    } catch (e) {}
  }
  for (const uid of ids) {
    try {
      const ir = await fetch(SUPABASE_URL + "/rest/v1/inbox_messages", { method: "POST", headers: H, body: JSON.stringify({ user_id: uid, title, body, url }) });
      if (ir.ok) inbox++;
    } catch (e) {}
    if (wantPush) {
      try {
        const pr = await fetch(SUPABASE_URL + "/functions/v1/send-push", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + SERVICE_KEY, apikey: SERVICE_KEY }, body: JSON.stringify({ user_id: uid, title, body, url }) });
        if (pr.ok) push++;
      } catch (e) {}
    }
    const em = emailById[uid];
    if (wantEmail && RESEND_API_KEY && em) {
      try {
        const mr = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + RESEND_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ from: MAIL_FROM, to: [em], subject: title, text: body }) });
        if (mr.ok) email++;
      } catch (e) {}
    }
  }
  return jsonRes({ ok: true, targets: ids.length, inbox, push, email, emailConfigured: !!RESEND_API_KEY });
});
