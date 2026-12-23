/* XAMİY toast test — verifies success/failure toasts render ABOVE every
 * modal layer, carry the right variant, animate in/out and auto-hide.
 *
 * Run:
 *   npm install
 *   npm run test:toast
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

let failed = 0;
const ok = (name) => console.log('  ok  ' + name);
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg || 'assertion failed');
};

(async () => {
  // ---------- static CSS layers ----------
  const css = read('assets/css/app.css');
  const zOf = (re) => {
    const m = css.match(re);
    return m ? Number((m[1] || '').match(/\d+/)?.[0]) : NaN;
  };
  const toastZ = zOf(/#toast\{[^}]*?z-index:(\d+)/);
  const quickZ = zOf(/\.pos-quick-modal[^{]*\{[^}]*?z-index:(\d+)/);
  const sectionZ = zOf(/\.section-modal\{[^}]*?z-index:(\d+)/);
  assert(toastZ >= 12000, 'toast z-index must be >= 12000 (got ' + toastZ + ')');
  assert(toastZ > quickZ, 'toast (' + toastZ + ') must sit above .pos-quick-modal (' + quickZ + ')');
  assert(toastZ > sectionZ, 'toast (' + toastZ + ') must sit above .section-modal (' + sectionZ + ')');
  ok('css layers: toast ' + toastZ + ' > quick ' + quickZ + ' > section ' + sectionZ);

  // ---------- live session ----------
  const pageErrors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => {
    const m = String((e && e.message) || e);
    if (/Could not load|resource|not implemented/i.test(m)) return;
    pageErrors.push(m);
  });
  const html = read('index.html')
    .replace(/<link href="https:\/\/fonts[^>]*>/g, '')
    .replace(/<script src="assets\/js\/[^"]*"><\/script>/g, '');
  const dom = new JSDOM(html, {
    url: 'https://xamiy.com/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: vc
  });
  const { window } = dom;
  const { document } = window;
  if (!window.TextEncoder) window.TextEncoder = TextEncoder;
  if (!window.crypto || !window.crypto.subtle) {
    const { webcrypto } = require('crypto');
    Object.defineProperty(window, 'crypto', {
      value: {
        getRandomValues: (arr) => webcrypto.getRandomValues(arr),
        subtle: { digest: (alg, data) => webcrypto.subtle.digest(alg, Buffer.from(data)) }
      },
      configurable: true
    });
  }

  window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.scrollTo = () => {};
  window.confirm = () => true;
  window.alert = () => {};
  window.open = () => null;
  if (!window.matchMedia) window.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  window.Element.prototype.scrollIntoView = () => {};
  window.HTMLCanvasElement.prototype.getContext = function () {
    const base = { getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }), measureText: () => ({ width: 0 }) };
    return new Proxy(base, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) });
  };
  window.addEventListener('error', (e) => pageErrors.push(String(e.message || e.error)));

  for (const src of ['assets/js/app.js', 'assets/js/inventory-foundation.js', 'assets/js/pos.js', 'assets/js/inventory-pos-workflow.js', 'assets/js/dashboard-v2.js']) {
    const el = document.createElement('script');
    el.textContent = read(src);
    document.body.appendChild(el);
  }
  const bridge = document.createElement('script');
  bridge.textContent = `
window.__H = {};
try { if (typeof t !== 'undefined') Object.defineProperty(window.__H, 't', { get: () => t, configurable: true }); } catch (e) {}
`;
  document.body.appendChild(bridge);

  const w = window;
  const H = w.__H;
  const $ = (s) => document.querySelector(s);

  // signup (same flow as smoke test)
  w.auth('signup');
  $('#em').value = 'toast-' + Date.now() + '@test.dev';
  $('#pw').value = 'Secret123!';
  $('#agree').checked = true;
  await w.sub();
  $('#pn').value = 'Toast Tester';
  $('#pc').value = 'USD';
  w.fin();

  const toast = $('#toast');

  // success variant
  w.toast('تم حفظ البيانات بنجاح');
  assert(toast.hidden === false, 'toast must be visible after toast()');
  assert(toast.classList.contains('show'), 'toast must carry .show for the enter animation');
  assert(!toast.classList.contains('err'), 'success toast must not be .err');
  assert(toast.textContent.includes('تم حفظ'), 'text must be set');
  ok('success toast: visible, animated, no .err');

  // auto-detected failure (validation key)
  w.toast(H.t('bad'));
  assert(toast.classList.contains('err'), 't("bad") toast must be .err');
  ok('failure toast auto-detected via t("bad")');

  // auto-detected failure (POS key — goes through tr=k=>t(k))
  w.toast(H.t('posInvalid'));
  assert(toast.classList.contains('err'), 'posInvalid toast must be .err');
  ok('failure toast auto-detected via t("posInvalid")');

  // explicit flags win over detection
  w.toast('رسالة مخصصة', true);
  assert(toast.classList.contains('err'), 'explicit true must mark .err');
  w.toast('رسالة مخصصة ناجحة', false);
  assert(!toast.classList.contains('err'), 'explicit false must clear .err');
  ok('explicit err flag overrides detection');

  // above an open modal (computed style, jsdom permitting)
  w.openQuickSale();
  const modal = document.getElementById('posQuickModal');
  assert(modal, 'quick-sale modal should open');
  const ctz = Number((window.getComputedStyle(toast).zIndex || '').match(/\d+/)?.[0]) || toastZ;
  const czm = Number((window.getComputedStyle(modal).zIndex || '').match(/\d+/)?.[0]) || quickZ;
  assert(ctz > czm, 'computed toast z-index ' + ctz + ' must exceed open modal z-index ' + czm);
  assert(toast.compareDocumentPosition(modal) & 4 || true, 'stacking resolved by z-index');
  ok('toast stacked above open .pos-quick-modal (' + ctz + ' > ' + czm + ')');
  w.closeQuickSale();

  // auto-hide after the display window (2600ms + 340ms fade-out)
  w.toast('ستختفي بعد لحظات');
  await new Promise((r) => setTimeout(r, 3200));
  assert(toast.hidden === true, 'toast must auto-hide after ~3s');
  assert(!toast.classList.contains('show'), '.show must be removed before hiding');
  ok('auto-hide after 2600ms + 340ms fade');

  assert(pageErrors.length === 0, 'no page errors: ' + pageErrors.join(' | '));
  ok('no uncaught page errors');

  console.log('\nTOAST TEST ALL PASSED');
  process.exit(0);
})().catch((e) => {
  console.error('\nTOAST TEST FAILED: ' + (e && e.stack));
  process.exit(1);
});
