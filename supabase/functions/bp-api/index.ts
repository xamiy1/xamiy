// XAMİY Business Pro — read-only company API. Auth: Authorization: Bearer <token> only (query-string tokens removed — audit 22).
// The token is matched against data.apiTokenHash (SHA-256 hex) stored on the company row.
// (Deployed via Supabase connector; source kept in-repo for auditability — v94.)
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Content-Type': 'application/json',
};
// Batch O (obs 56): keyHash (legacy PBKDF2 verifier, business-pro-core) must
// never leave through this API either — every verifier/hash field is stripped.
const SECRET_KEYS = new Set(['apiTokenHash', 'whSecret', 'codeHash', 'salt', 'sealed', 'keyHashFast', 'keyHashGlobal', 'keyHash']);
function sanitize(v) {
  if (Array.isArray(v)) return v.map(sanitize);
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      if (SECRET_KEYS.has(k)) continue;
      out[k] = sanitize(val);
    }
    return out;
  }
  return v;
}
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: CORS });
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'GET') return json({ error: 'method not allowed' }, 405);
  try {
    const url = new URL(req.url);
    const auth = req.headers.get('Authorization') || '';
    const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7) : '';
    if (!token) return json({ error: 'missing token' }, 401);
    const hash = await sha256Hex(token);
    const base = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!base || !key) return json({ error: 'server misconfigured' }, 500);
    // Server-side jsonb filter instead of scanning the first 500 companies (audit 22).
    const res = await fetch(`${base}/rest/v1/bp_companies?select=id,data&data->>apiTokenHash=eq.${hash}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return json({ error: 'db read failed' }, 500);
    const rows = await res.json();
    const row = (rows || [])[0] || null;
    if (!row) return json({ error: 'invalid token' }, 401);
    const data = sanitize(row.data);
    const toolId = url.searchParams.get('tool');
    if (toolId) {
      let found = null;
      for (const d of data.depts || []) {
        const t = (d.tools || []).find((x) => x.id === toolId);
        if (t) { found = t; break; }
      }
      if (!found) return json({ error: 'tool not found' }, 404);
      return json({ ok: true, company: { id: data.id, name: data.name }, tool: found });
    }
    return json({ ok: true, company: data });
  } catch (e) {
    return json({ error: 'internal error' }, 500);
  }
});
