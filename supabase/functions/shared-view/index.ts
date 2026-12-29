// XAMİY shared snapshot viewer — token-gated, service-role read.
// The shared_snapshots table is NOT directly readable by anon/authenticated
// (except its owner), so snapshot tokens cannot be enumerated. Only a caller
// who already knows a valid, unexpired token can fetch that one snapshot.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!SUPABASE_URL || !SERVICE_KEY) return jsonRes({ error: "missing config" }, 500);
  let token = "";
  try { const b: any = await req.json(); token = String(b.token || ""); } catch (e) { token = ""; }
  if (!token) { try { token = String(new URL(req.url).searchParams.get("token") || ""); } catch (e) {} }
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(token)) return jsonRes({ ok: false, error: "invalid" }, 404);
  const r = await fetch(SUPABASE_URL + "/rest/v1/shared_snapshots?select=title,data,expires_at&token=eq." + encodeURIComponent(token), { headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY } });
  if (!r.ok) return jsonRes({ error: "db read failed" }, 500);
  const rows = await r.json();
  const row = rows && rows[0];
  if (!row || !row.data) return jsonRes({ ok: false, error: "invalid" }, 404);
  if (row.expires_at && Date.now() > new Date(row.expires_at).getTime()) return jsonRes({ ok: false, error: "expired" }, 404);
  return jsonRes({ ok: true, title: row.title || "", data: row.data });
});
