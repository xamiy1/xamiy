// XAMİY Open Banking sync — pulls linked account transactions via GoCardless
// Bank Account Data (Nordigen) API. Requires secrets BANK_SECRET_ID and
// BANK_SECRET_KEY, plus a completed bank requisition (user links their bank
// once through the provider's consent flow). Without secrets returns
// { configured:false }. Items are returned in the app's bank-import shape:
// { d, n, a, t, cur } where t is 'i' (credit) or 'e' (debit).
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
  const tokRes = await fetch(API + "/api/v2/token/new/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret_id: SID, secret_key: SKEY }) });
  if (!tokRes.ok) return jsonRes({ error: "bank auth failed" }, 502);
  const tok: any = await tokRes.json();
  const H = { Authorization: "Bearer " + tok.access };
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
