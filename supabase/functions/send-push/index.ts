// XAMİY Web Push sender — RFC 8291 (aes128gcm) + RFC 8292 (VAPID), zero dependencies.
// Deployed to the "xamiy" Supabase project as edge function `send-push` (verify_jwt on).
// Secrets required: VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected by the platform.
// Callers: an authenticated user can push to their own devices; a service-role
// call may target {user_id} or broadcast to everyone (omit user_id).
const enc = new TextEncoder();
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
function b64uDecode(s: string): Uint8Array { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
function b64uEncode(buf: Uint8Array): string { let s = ""; buf.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function concat(...parts: Uint8Array[]): Uint8Array { const total = parts.reduce((a, p) => a + p.length, 0); const out = new Uint8Array(total); let off = 0; for (const p of parts) { out.set(p, off); off += p.length; } return out; }
async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> { const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return new Uint8Array(await crypto.subtle.sign("HMAC", k, data)); }
async function hkdfExpand32(prk: Uint8Array, info: Uint8Array): Promise<Uint8Array> { return await hmac(prk, concat(info, new Uint8Array([1]))); }
async function deriveKeys(authSecret: Uint8Array, uaPub: Uint8Array, asPriv: CryptoKey, asPub: Uint8Array, salt: Uint8Array) {
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asPriv, 256));
  const prkKey = await hmac(authSecret, ecdh);
  const info = concat(enc.encode("WebPush: info"), new Uint8Array([0]), uaPub, asPub);
  const ikm = await hkdfExpand32(prkKey, info);
  const prk = await hmac(salt, ikm);
  const cek = (await hkdfExpand32(prk, concat(enc.encode("Content-Encoding: aes128gcm"), new Uint8Array([0])))).slice(0, 16);
  const nonce = (await hkdfExpand32(prk, concat(enc.encode("Content-Encoding: nonce"), new Uint8Array([0])))).slice(0, 12);
  return { cek, nonce };
}
async function encryptPayload(plaintext: Uint8Array, authSecret: Uint8Array, uaPub: Uint8Array, asPriv: CryptoKey, asPub: Uint8Array): Promise<Uint8Array> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const { cek, nonce } = await deriveKeys(authSecret, uaPub, asPriv, asPub, salt);
  const cekKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cekKey, concat(plaintext, new Uint8Array([2]))));
  const rs = new Uint8Array(4); new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPub.length]), asPub, cipher);
}
async function vapidJwt(aud: string, privKey: CryptoKey, subject: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64uEncode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64uEncode(enc.encode(JSON.stringify({ aud, exp: now + 12 * 3600, sub: subject })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privKey, enc.encode(header + "." + claims)));
  return header + "." + claims + "." + b64uEncode(sig);
}
// Batch J (obs 45): only trusted Web Push services over HTTPS may be fetched.
function pushEndpointOk(ep: unknown): boolean {
  try {
    const u = new URL(String(ep || ""));
    if (u.protocol !== "https:") return false;
    const h = u.hostname.toLowerCase();
    return h === "fcm.googleapis.com" || h === "updates.push.services.mozilla.com" || h === "web.push.apple.com" || h === "wn.push.apple.com" || h.endsWith(".notify.windows.com");
  } catch { return false; }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const VAPID_PRIV = Deno.env.get("VAPID_PRIVATE_KEY") || "";
  const VAPID_PUB = Deno.env.get("VAPID_PUBLIC_KEY") || "";
  const VAPID_SUB = Deno.env.get("VAPID_SUBJECT") || "mailto:support@xamiy.com";
  if (!SUPABASE_URL || !SERVICE_KEY || !VAPID_PRIV || !VAPID_PUB) return jsonRes({ error: "missing config" }, 500);
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  const isService = token === SERVICE_KEY;
  let callerId: string | null = null;
  if (!isService) {
    const userRes = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SERVICE_KEY, Authorization: authHeader } });
    if (userRes.ok) { const u = await userRes.json(); callerId = u.id; }
    if (!callerId) return jsonRes({ error: "unauthorized" }, 401);
  }
  let payload: any = {};
  try { payload = await req.json(); } catch { payload = {}; }
  const title = String(payload.title || "XAMİY");
  const body = String(payload.body || "");
  const url = String(payload.url || "./");
  const targetUser = isService ? (payload.user_id || null) : callerId;
  let q = SUPABASE_URL + "/rest/v1/push_subscriptions?select=*";
  if (targetUser) q += "&user_id=eq." + encodeURIComponent(targetUser);
  const subsRes = await fetch(q, { headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY } });
  if (!subsRes.ok) return jsonRes({ error: "db read failed" }, 500);
  const subs = await subsRes.json();
  const pubRaw = b64uDecode(VAPID_PUB);
  const privRaw = b64uDecode(VAPID_PRIV);
  const baseJwk: JsonWebKey = { kty: "EC", crv: "P-256", d: b64uEncode(privRaw), x: b64uEncode(pubRaw.slice(1, 33)), y: b64uEncode(pubRaw.slice(33, 65)), ext: true };
  const privKey = await crypto.subtle.importKey("jwk", { ...baseJwk, key_ops: ["sign"] }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const asPrivEcdh = await crypto.subtle.importKey("jwk", { ...baseJwk, key_ops: ["deriveBits"] }, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const plain = enc.encode(JSON.stringify({ title, body, url, tag: "xamiy-push" }));
  let sent = 0, failed = 0; const removed: string[] = [];
  for (const row of subs) {
    try {
      const sub = row.subscription;
      if (!pushEndpointOk(sub?.endpoint)) { removed.push(row.id); failed++; continue; }
      const encrypted = await encryptPayload(plain, b64uDecode(sub.keys.auth), b64uDecode(sub.keys.p256dh), asPrivEcdh, pubRaw);
      const jwt = await vapidJwt(new URL(sub.endpoint).origin, privKey, VAPID_SUB);
      const res = await fetch(sub.endpoint, { method: "POST", redirect: "error", headers: { "Authorization": "vapid t=" + jwt + ", k=" + VAPID_PUB, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", "TTL": "86400", "Urgency": "normal" }, body: encrypted });
      if (res.ok || res.status === 201) sent++; else if (res.status === 404 || res.status === 410) { removed.push(row.id); failed++; } else failed++;
    } catch (e) { failed++; }
  }
  if (removed.length) { await fetch(SUPABASE_URL + "/rest/v1/push_subscriptions?id=in.(" + removed.join(",") + ")", { method: "DELETE", headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY } }); }
  return jsonRes({ sent, failed, removed: removed.length, targets: subs.length });
});
