// XAMİY dynamic invoice OG image — renders an SVG card (1200x630) used as the
// social preview image for shared invoice links. Public, read-only.
// Params: ?amount=115&cur=USD&shop=StoreName&n=INV-9
function esc(s: string): string {
  return String(s ?? "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));
}
Deno.serve((req) => {
  const u = new URL(req.url);
  const amountRaw = Number(u.searchParams.get("amount") || 0);
  const amount = Number.isFinite(amountRaw) ? amountRaw : 0;
  const curRaw = (u.searchParams.get("cur") || "USD").slice(0, 8);
  const cur = /^[A-Za-z]{3,8}$/.test(curRaw) ? curRaw.toUpperCase() : "USD";
  const shop = (u.searchParams.get("shop") || "XAMİY").slice(0, 60);
  const n = (u.searchParams.get("n") || "").slice(0, 40);
  let amt = "";
  try { amt = new Intl.NumberFormat("en", { style: "currency", currency: cur }).format(amount); }
  catch { amt = amount.toFixed(2) + " " + cur; }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1226"/><stop offset="1" stop-color="#16204a"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#g)"/>
<rect x="70" y="70" width="1060" height="490" rx="36" fill="#141b31" stroke="#2b3557" stroke-width="3"/>
<text x="110" y="150" font-family="Arial,sans-serif" font-size="44" font-weight="bold" fill="#8fb0ff">XAMİY</text>
<text x="1090" y="150" text-anchor="end" font-family="Arial,sans-serif" font-size="34" fill="#8b96b8">${esc(n)}</text>
<text x="110" y="240" font-family="Arial,sans-serif" font-size="36" fill="#aab4d4">${esc(shop)}</text>
<text x="110" y="400" font-family="Arial,sans-serif" font-size="110" font-weight="bold" fill="#ffffff">${esc(amt)}</text>
<rect x="110" y="450" width="190" height="58" rx="29" fill="#123c2a"/>
<text x="205" y="489" text-anchor="middle" font-family="Arial,sans-serif" font-size="30" font-weight="bold" fill="#4ade80">INVOICE · فاتورة</text>
</svg>`;
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=86400", "Content-Security-Policy": "sandbox", "X-Content-Type-Options": "nosniff" } });
});
