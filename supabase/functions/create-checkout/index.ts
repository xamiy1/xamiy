// XAMİY Pro checkout — creates a Stripe Checkout session for the logged-in user.
// Requires secrets: STRIPE_SECRET_KEY, STRIPE_PRICE_PRO. Without them returns
// { configured:false } so the app can show a graceful "payments coming soon".
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const STRIPE_KEY = Deno.env.get("STRIPE_SECRET_KEY") || "";
  const PRICE = Deno.env.get("STRIPE_PRICE_PRO") || "";
  if (!STRIPE_KEY || !PRICE) return jsonRes({ configured: false });
  const authHeader = req.headers.get("Authorization") || "";
  const userRes = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SERVICE_KEY, Authorization: authHeader } });
  if (!userRes.ok) return jsonRes({ error: "unauthorized" }, 401);
  const user = await userRes.json();
  let payload: any = {};
  try { payload = await req.json(); } catch { payload = {}; }
  const base = String(payload.return_url || "https://xamiy.com/").replace(/\/$/, "");
  const form = new URLSearchParams({
    "mode": "subscription",
    "success_url": base + "/?pro=success&session_id={CHECKOUT_SESSION_ID}",
    "cancel_url": base + "/?pro=cancel",
    "client_reference_id": user.id,
    "metadata[user_id]": user.id,
    "line_items[0][price]": PRICE,
    "line_items[0][quantity]": "1",
    "allow_promotion_codes": "true",
  });
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { "Authorization": "Bearer " + STRIPE_KEY, "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) return jsonRes({ error: data?.error?.message || "stripe error" }, 502);
  return jsonRes({ configured: true, url: data.url, session_id: data.id });
});
