// XAMİY geo-info — returns coarse region (city, country) for the CALLER's IP.
// Used by the activity log to show where a sign-in happened. The caller only
// ever learns its own coarse location; the client IP is read from the
// forwarded headers server-side and is never accepted from the client.
// Results are cached in geo_cache for 30 days keyed by SHA-256(ip) — raw IPs
// are never stored — so the free HTTPS geo tier is hit at most once
// per unique IP per month, plus a 1h in-isolate memory cache.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
async function sha256hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const mem = new Map<string, { t: number; v: any }>();
const rl = new Map<string, number[]>(); // per-isolate rate limit: 30 req/min/IP
const TTL_MS = 30 * 864e5;
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const xff = req.headers.get("x-forwarded-for") || "";
  const parts = xff.split(",");
  const ip = parts[parts.length - 1].trim(); // platform appends the real client IP last; earlier entries may be client-supplied
  if (!ip || /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|127\.|::1|fd|fe80)/i.test(ip)) return jsonRes({ ok: false });
  const nowMs = Date.now();
  const hits = (rl.get(ip) || []).filter((t) => nowMs - t < 60000);
  if (hits.length >= 30) return jsonRes({ ok: false, error: "rate limited" }, 429);
  hits.push(nowMs); rl.set(ip, hits);
  const key = await sha256hex(ip);
  const hit = mem.get(key);
  if (hit && Date.now() - hit.t < 3600e3) return jsonRes(hit.v);
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const H = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json" };
  if (SUPABASE_URL && SERVICE_KEY) {
    const cr = await fetch(SUPABASE_URL + "/rest/v1/geo_cache?ip_hash=eq." + key + "&select=city,region,country,cc,created_at", { headers: H }).catch(() => null);
    if (cr && cr.ok) {
      const rows: any = await cr.json().catch(() => []);
      const row = rows && rows[0];
      if (row && Date.now() - new Date(row.created_at).getTime() < TTL_MS) {
        const v = { ok: true, city: String(row.city || ""), region: String(row.region || ""), country: String(row.country || ""), cc: String(row.cc || "") };
        mem.set(key, { t: Date.now(), v });
        return jsonRes(v);
      }
    }
  }
  try {
    // HTTPS only (audit 25): the raw IP must never travel over plain HTTP.
    const r = await fetch("https://ipapi.co/" + encodeURIComponent(ip) + "/json/", { headers: { "User-Agent": "xamiy-geo/1.0" } });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok || j.error) return jsonRes({ ok: false });
    const v = { ok: true, city: String(j.city || ""), region: String(j.region || ""), country: String(j.country_name || ""), cc: String(j.country_code || "") };
    mem.set(key, { t: Date.now(), v });
    if (SUPABASE_URL && SERVICE_KEY) {
      await fetch(SUPABASE_URL + "/rest/v1/geo_cache", { method: "POST", headers: { ...H, Prefer: "return=minimal,resolution=merge-duplicates" }, body: JSON.stringify({ ip_hash: key, city: v.city, region: v.region, country: v.country, cc: v.cc, created_at: new Date().toISOString() }) }).catch(() => {});
    }
    return jsonRes(v);
  } catch (e) { return jsonRes({ ok: false }); }
});
