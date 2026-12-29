// XAMİY Stripe webhook — on successful Pro checkout, extends profiles.pro_until
// by 30 days. Requires secrets: STRIPE_WEBHOOK_SECRET (+ SUPABASE_SERVICE_ROLE_KEY
// injected by the platform). verify_jwt must be OFF for this function.
const enc = new TextEncoder();
async function hmacHex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
  return Array.from(sig).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function timingEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
Deno.serve(async (req) => {
  const SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") || "";
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!SECRET) return new Response(JSON.stringify({ configured: false }), { status: 500, headers: { "Content-Type": "application/json" } });
  const raw = await req.text();
  const sigHeader = req.headers.get("stripe-signature") || "";
  const parts = Object.fromEntries(sigHeader.split(",").map((p) => { const i = p.indexOf("="); return [p.slice(0, i), p.slice(i + 1)]; }));
  const t = parts["t"] || "", v1 = parts["v1"] || "";
  if (!t || !v1) return new Response("bad signature", { status: 400 });
  const expected = await hmacHex(SECRET, t + "." + raw);
  if (!timingEq(expected, v1)) return new Response("bad signature", { status: 400 });
  let evt: any = {};
  try { evt = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  const obj = evt?.data?.object || {};
  const userId = obj.client_reference_id || obj.metadata?.user_id || "";
  const paid = evt.type === "checkout.session.completed" || evt.type === "invoice.paid";
  if (paid && userId) {
    const until = new Date(Date.now() + 30 * 864e5).toISOString();
    const res = await fetch(SUPABASE_URL + "/rest/v1/profiles?on_conflict=id", {
      method: "POST",
      headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ id: userId, plan: "pro", pro_until: until, updated_at: new Date().toISOString() }),
    });
    if (!res.ok) return new Response("db error", { status: 502 });
  }
  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
