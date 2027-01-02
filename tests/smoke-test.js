/* Smoke test — XAMİY landing page shell + Business Pro page integrity.
   The personal-section SPA was removed (Batch U1); this guards the new root:
   a static marketing landing that hands off to /business-pro/, with no
   personal app assets anywhere in the shell, service worker, or links. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const ok = (m) => console.log('  ok  ' + m);

/* ---------- static shell guards ---------- */
const html = read('index.html');
assert(html.includes('<title>XAMİY'), 'landing title present');
assert(html.includes('href="/business-pro/#register"'), 'landing register CTA -> /business-pro/#register');
assert(html.includes('href="/business-pro/#login"'), 'landing login CTA -> /business-pro/#login');
assert(html.includes('assets/css/landing.css') && html.includes('assets/js/landing.js'), 'landing loads its own css/js');
assert(!html.includes('assets/js/app.js') && !html.includes('cloud-sync') && !html.includes('dashboard-v2'), 'landing does not load personal SPA assets');
const csp = (html.match(/Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
assert(csp.includes("script-src 'self'"), 'landing CSP restricts scripts to self');
assert(!csp.includes("'unsafe-inline'"), 'landing CSP has no unsafe-inline');
ok('landing shell: title, CTAs, own assets, strict CSP');

const landingJs = read('assets/js/landing.js');
assert(landingJs.includes('serviceWorker') && landingJs.includes("register('./sw.js')"), 'landing registers the service worker');
assert(landingJs.includes('xamiy-bp-lang'), 'landing shares the language preference key with Business Pro');
ok('landing.js: SW registration + shared lang pref');

const bpHtml = read('business-pro/index.html');
assert(bpHtml.includes('@supabase/supabase-js@2.121.0/dist/umd/supabase.js'), 'BP page loads pinned supabase-js 2.121.0');
assert(bpHtml.includes('integrity="sha384-'), 'BP page supabase-js carries SRI');
assert(!bpHtml.includes('supabase.min.js'), 'BP page no longer loads unpinned supabase.min.js');
ok('business-pro page: pinned supabase-js + SRI');

const sw = read('sw.js');
assert(sw.includes("const VERSION = 'xamiy-v131'"), 'service worker at v131');
assert(sw.includes('./assets/css/landing.css') && sw.includes('./business-pro/'), 'SW precaches landing + BP shell');
for (const gone of ['assets/js/app.js', 'cloud-sync', 'dashboard-v2', 'inventory-foundation', 'inventory-pos']) {
  assert(!sw.includes(gone), 'SW must not precache removed personal asset: ' + gone);
}
ok('service worker: v130 precaches landing + BP only');

assert(read('personal/index.html').includes('url=/business-pro/'), 'old /personal/ URL redirects to /business-pro/');
assert(read('budgets/en/index.html').includes('url=/business-pro/'), 'old /budgets/en/ URL redirects to /business-pro/');
ok('removed landing URLs meta-refresh to /business-pro/');

const pricing = read('pricing/index.html');
assert(pricing.includes('/business-pro/#register'), 'pricing CTA -> BP register');
assert(!pricing.includes('auth=signup'), 'pricing no longer links into the removed SPA auth');
ok('kept site pages link into Business Pro auth');

for (const gone of ['assets/js/app.js', 'assets/js/cloud-sync.js', 'assets/js/dashboard-v2.js', 'assets/css/app.css']) {
  assert(!fs.existsSync(path.join(root, gone)), 'personal asset must be deleted: ' + gone);
}
ok('personal SPA files deleted from repo');

/* ---------- landing boot (jsdom) ---------- */
const errors = [];
const dom = new JSDOM(html.replace(/<script[^>]*><\/script>/g, ''), { url: 'https://xamiy.com/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window, d = w.document;
w.addEventListener('error', (e) => errors.push(e.message));
w.eval(landingJs);
const h1ar = d.querySelector('h1').textContent;
assert(h1ar.includes('شركتك'), 'landing boots in Arabic (RTL) by default');
assert(d.documentElement.dir === 'rtl' && d.documentElement.lang === 'ar', 'default dir/lang are ar/rtl');
d.getElementById('langToggle').click();
assert(d.documentElement.dir === 'ltr' && d.documentElement.lang === 'en', 'lang toggle switches to English LTR');
assert(d.querySelector('h1').textContent.includes('company'), 'hero copy switches to English');
d.getElementById('langToggle').click();
assert(d.documentElement.dir === 'rtl' && d.querySelector('h1').textContent.includes('شركتك'), 'lang toggle switches back to Arabic RTL');
assert(errors.length === 0, 'landing produced page errors: ' + errors.join(' | '));
ok('landing boots + AR/EN toggle works both ways');

const bpJsU2 = read('assets/js/business-pro.js');
assert(bpJsU2.includes('data-f="account"') && bpJsU2.includes('data-f="accountLogin"'), 'BP in-page Supabase account forms present (U2)');
assert(bpJsU2.includes('signUp(') && bpJsU2.includes('signInWithPassword'), 'BP signUp/signIn wired to Supabase');
assert(bpJsU2.includes('xamiy-pending-account'), 'BP pending-company hand-off present');
assert(!bpJsU2.includes("location.href='/#ref'") && !bpJsU2.includes('xamiy-intent-sec'), 'BP menu personal-era items removed');
ok('BP in-page registration (U2): account forms + pending hand-off');

console.log('SMOKE TEST ALL PASSED');
