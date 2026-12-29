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
  // Server-side daily AI usage cap: free 10/day, Normal 30/day, Medium 150/day, Premium 500/day (best-effort,
  // fails open on lookup errors so the assistant stays available).
  try {
    const u0: any = await userRes.json().catch(() => ({}));
    const uid0 = String(u0.id || "");
    if (uid0 && SERVICE_KEY) {
      const H3 = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY };
      const today = new Date().toISOString().slice(0, 10);
      const pr = await fetch(SUPABASE_URL + "/rest/v1/profiles?select=pro_until,plan&id=eq." + uid0, { headers: H3 });
      const prows: any = pr.ok ? await pr.json() : [];
      const prow0 = prows && prows[0] ? prows[0] : {};
      const isProUser = !!(prow0.pro_until && new Date(prow0.pro_until) > new Date());
      const cap = !isProUser ? 10 : prow0.plan == "normal" ? 30 : prow0.plan == "medium" ? 150 : 500;
      const ur = await fetch(SUPABASE_URL + "/rest/v1/ai_usage?select=n&user_id=eq." + uid0 + "&day=eq." + today, { headers: H3 });
      const urows: any = ur.ok ? await ur.json() : [];
      const used = urows && urows[0] ? (+urows[0].n || 0) : 0;
      if (used >= cap) return jsonRes({ error: "ai limit reached", limit: true }, 429);
      await fetch(SUPABASE_URL + "/rest/v1/ai_usage?on_conflict=user_id,day", { method: "POST", headers: { ...H3, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: uid0, day: today, n: used + 1 }) });
    }
  } catch (e) {}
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
