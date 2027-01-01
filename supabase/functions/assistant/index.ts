// XAMİY AI assistant proxy — answers questions from a client-provided data
// summary using OpenAI when OPENAI_API_KEY is set (optional AI_MODEL).
// Without a key returns { configured:false } and the app answers locally
// from the same summary (rule-based), so the assistant always works.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const KEY = Deno.env.get("OPENAI_API_KEY") || "";
  if (!KEY) return jsonRes({ configured: false });
  const authHeader = req.headers.get("Authorization") || "";
  const userRes = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SERVICE_KEY, Authorization: authHeader } });
  if (!userRes.ok) return jsonRes({ error: "unauthorized" }, 401);
  // Server-side daily AI usage cap: free 10/day, Normal 30/day, Medium 150/day, Premium 500/day.
  // Counting is atomic via the ai_bump_usage RPC and FAILS CLOSED (audit 24):
  // if the plan or usage lookup cannot be completed we deny instead of letting
  // unlimited AI calls through.
  {
    const u0: any = await userRes.json().catch(() => ({}));
    const uid0 = String(u0.id || "");
    if (!uid0 || !SERVICE_KEY) return jsonRes({ error: "usage unavailable" }, 503);
    const H3 = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json" };
    const today = new Date().toISOString().slice(0, 10);
    const pr = await fetch(SUPABASE_URL + "/rest/v1/profiles?select=pro_until,plan&id=eq." + uid0, { headers: H3 }).catch(() => null);
    if (!pr || !pr.ok) return jsonRes({ error: "usage unavailable" }, 503);
    const prows: any = await pr.json().catch(() => []);
    const prow0 = prows && prows[0] ? prows[0] : {};
    const isProUser = !!(prow0.pro_until && new Date(prow0.pro_until) > new Date());
    const cap = !isProUser ? 10 : prow0.plan == "normal" ? 30 : prow0.plan == "medium" ? 150 : 500;
    const br = await fetch(SUPABASE_URL + "/rest/v1/rpc/ai_bump_usage", { method: "POST", headers: H3, body: JSON.stringify({ p_user: uid0, p_day: today }) }).catch(() => null);
    if (!br || !br.ok) return jsonRes({ error: "usage unavailable" }, 503);
    const usedNow = +(await br.json().catch(() => 0)) || 0;
    if (usedNow > cap) return jsonRes({ error: "ai limit reached", limit: true }, 429);
  }
  let payload: any = {};
  try { payload = await req.json(); } catch { payload = {}; }
  const question = String(payload.question || "").slice(0, 600);
  if (!question) return jsonRes({ error: "empty question" }, 400);
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("AI_MODEL") || "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are XAMİY assistant. Answer concisely in the user's language using ONLY this JSON summary of their finance data. Never invent numbers. Summary: " + JSON.stringify(payload.summary || {}).slice(0, 6000) },
        { role: "user", content: question },
      ],
      temperature: 0.2, max_tokens: 400,
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  const answer = data?.choices?.[0]?.message?.content || "";
  if (!res.ok || !answer) return jsonRes({ error: data?.error?.message || "ai error" }, 502);
  return jsonRes({ configured: true, answer });
});
