// XAMİY personal API — token-authenticated read access to your own summary.
// Auth: header x-api-token, or ?token=, or JSON body {token}.
// Returns { ok, email, currency, balance, incomeMonth, expensesMonth, plan, proUntil }.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-api-token", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!SUPABASE_URL || !SERVICE_KEY) return jsonRes({ error: "missing config" }, 500);
  const u = new URL(req.url);
  let token = req.headers.get("x-api-token") || u.searchParams.get("token") || "";
  if (!token && req.method === "POST") { try { const b = await req.json(); token = String(b?.token || ""); } catch { /* ignore */ } }
  if (!token) return jsonRes({ error: "missing token" }, 401);
  const H = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY };
  async function sha256hex(s: string): Promise<string> {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Tokens are stored hashed (api_token_hash). Legacy plaintext fallback during migration window.
  const th = await sha256hex(token);
  const pRes = await fetch(SUPABASE_URL + "/rest/v1/profiles?api_token_hash=eq." + th + "&select=id,email,cur,plan,pro_until", { headers: H });
  if (!pRes.ok) return jsonRes({ error: "lookup failed" }, 500);
  let profs = await pRes.json();
  let prof = profs?.[0];
  if (!prof) {
    const lRes = await fetch(SUPABASE_URL + "/rest/v1/profiles?api_token=eq." + encodeURIComponent(token) + "&select=id,email,cur,plan,pro_until", { headers: H }).catch(() => null);
    if (lRes && lRes.ok) { const lp = await lRes.json().catch(() => []); prof = lp?.[0]; }
  }
  if (!prof) return jsonRes({ error: "invalid token" }, 401);
  let tx: any[] = [];
  // Entity rows first (post-cutover tx lives in sync_rows); legacy fallback.
  for (let off = 0; off < 100000; off += 1000) {
    const eRes = await fetch(SUPABASE_URL + "/rest/v1/sync_rows?user_id=eq." + encodeURIComponent(prof.id) + "&bucket=eq.&field=eq.tx&select=ord,data&order=ord.asc&offset=" + off + "&limit=1000", { headers: H }).catch(() => null);
    if (!eRes || !eRes.ok) break;
    const batch: any[] = await eRes.json().catch(() => []);
    tx.push(...batch);
    if (batch.length < 1000) break;
  }
  tx = tx.sort((a: any, b: any) => (a.ord || 0) - (b.ord || 0)).map((r: any) => r.data);
  if (!tx.length) {
    const dRes = await fetch(SUPABASE_URL + "/rest/v1/user_data?user_id=eq." + encodeURIComponent(prof.id) + "&bucket=eq.&select=data", { headers: H }).catch(() => null);
    if (dRes && dRes.ok) { const rows = await dRes.json().catch(() => []); tx = rows?.[0]?.data?.tx || []; }
  }
  let balance = 0, incomeMonth = 0, expensesMonth = 0;
  if (tx.length) {
    const mk = new Date().toISOString().slice(0, 7);
    for (const x of tx) {
      if (x.t === "i") balance += +x.a || 0; else balance -= +x.a || 0;
      if (x.m === mk) { if (x.t === "i") incomeMonth += +x.a || 0; else expensesMonth += +x.a || 0; }
    }
  }
  return jsonRes({
    ok: true, email: prof.email || "", currency: prof.cur || "USD",
    balance: Math.round(balance * 100) / 100,
    incomeMonth: Math.round(incomeMonth * 100) / 100,
    expensesMonth: Math.round(expensesMonth * 100) / 100,
    plan: prof.plan || "free", proUntil: prof.pro_until || null,
  });
});
