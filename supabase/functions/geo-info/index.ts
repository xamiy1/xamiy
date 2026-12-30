// XAMİY geo-info — returns coarse region (city, country) for the CALLER's IP.
// Used by the activity log to show where a sign-in happened. The caller only
// ever learns its own coarse location; the client IP is read from the
// forwarded headers server-side and is never accepted from the client.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const xff = req.headers.get("x-forwarded-for") || "";
  const ip = xff.split(",")[0].trim();
  if (!ip || /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|127\.|::1|fd|fe80)/i.test(ip)) return jsonRes({ ok: false });
  try {
    const r = await fetch("http://ip-api.com/json/" + encodeURIComponent(ip) + "?fields=status,country,countryCode,regionName,city", { headers: { "User-Agent": "xamiy-geo/1.0" } });
    const j: any = await r.json();
    if (!r.ok || j.status !== "success") return jsonRes({ ok: false });
    return jsonRes({ ok: true, city: String(j.city || ""), region: String(j.regionName || ""), country: String(j.country || ""), cc: String(j.countryCode || "") });
  } catch (e) { return jsonRes({ ok: false }); }
});
