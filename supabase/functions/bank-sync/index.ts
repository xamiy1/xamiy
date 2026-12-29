// XAMİY Open Banking via GoCardless Bank Account Data (Nordigen) API.
// Secrets: BANK_SECRET_ID, BANK_SECRET_KEY. Without them: { configured:false }.
// Actions (authenticated user JWT required):
//   default        -> sync linked accounts, returns { linked, items:[{d,n,a,t,cur}] }
//   {action:'institutions', country} -> [{id,name}] top institutions for a country
//   {action:'link', institution_id, redirect_url} -> { link } consent URL to open
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function jsonRes(obj: unknown, status = 200) { return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } }); }
const API = "https://bankaccountdata.gocardless.com";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const SID = Deno.env.get("BANK_SECRET_ID") || "";
  const SKEY = Deno.env.get("BANK_SECRET_KEY") || "";
  if (!SID || !SKEY) return jsonRes({ configured: false });
  const authHeader = req.headers.get("Authorization") || "";
  const userRes = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SERVICE_KEY, Authorization: authHeader } });
  if (!userRes.ok) return jsonRes({ error: "unauthorized" }, 401);
  let payload: any = {};
  try { payload = await req.json(); } catch { payload = {}; }
  const tokRes = await fetch(API + "/api/v2/token/new/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret_id: SID, secret_key: SKEY }) });
  if (!tokRes.ok) return jsonRes({ error: "bank auth failed" }, 502);
  const tok: any = await tokRes.json();
  const H = { Authorization: "Bearer " + tok.access };
  const action = String(payload.action || "sync");
  if (action === "institutions") {
    const cc = String(payload.country || "SA").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2) || "SA";
    const r = await fetch(API + "/api/v2/institutions/?country=" + encodeURIComponent(cc), { headers: H });
    if (!r.ok) return jsonRes({ error: "institutions failed" }, 502);
    const list: any = await r.json();
    const arr = Array.isArray(list) ? list : [];
    return jsonRes({ configured: true, institutions: arr.slice(0, 30).map((i: any) => ({ id: i.id, name: i.name })) });
  }
  if (action === "link") {
    const inst = String(payload.institution_id || "");
    const redirect = String(payload.redirect_url || "https://xamiy.com/?bank=linked");
    if (!inst) return jsonRes({ error: "institution_id required" }, 400);
    const r = await fetch(API + "/api/v2/requisitions/", {
      method: "POST", headers: { ...H, "Content-Type": "application/json" },
      body: JSON.stringify({ redirect, institution_id: inst, reference: "xamiy-" + Date.now() }),
    });
    if (!r.ok) return jsonRes({ error: "link failed" }, 502);
    const rq: any = await r.json();
    return jsonRes({ configured: true, link: rq.link || "", requisition_id: rq.id || "" });
  }
  const reqRes = await fetch(API + "/api/v2/requisitions/", { headers: H });
  if (!reqRes.ok) return jsonRes({ error: "requisitions failed" }, 502);
  const reqs: any = await reqRes.json();
  const list = Array.isArray(reqs.results) ? reqs.results : (Array.isArray(reqs) ? reqs : []);
  const linked = list.find((r: any) => r.status === "LN") || list[0];
  if (!linked?.accounts?.length) return jsonRes({ configured: true, linked: false, items: [] });
  const items: any[] = [];
  for (const accId of linked.accounts.slice(0, 5)) {
    const txRes = await fetch(API + "/api/v2/accounts/" + accId + "/transactions/", { headers: H });
    if (!txRes.ok) continue;
    const tx: any = await txRes.json();
    const booked = tx?.transactions?.booked || [];
    for (const x of booked) {
      const amt = Math.abs(Number(x.transactionAmount?.amount || 0));
      if (!amt) continue;
      items.push({
        d: x.bookingDate || x.valueDate || "",
        n: String(x.remittanceInformationUnstructured || x.remittanceInformationStructured || x.creditorName || "").slice(0, 200),
        a: amt, t: x.creditDebitIndicator === "CR" ? "i" : "e",
        cur: x.transactionAmount?.currency || "",
      });
    }
  }
  return jsonRes({ configured: true, linked: true, items });
});
