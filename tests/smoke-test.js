/* XAMİY smoke test — exercises the real page scripts inside jsdom.
 *
 * Run:
 *   npm install
 *   npm run test:smoke
 *
 * Covers: boot, auth, every navigation section, transactions, budgets,
 * reports, recurring schedules, enhanced inventory (add product incl. tax
 * rate / weight), POS checkout (incl. month key on the sale transaction),
 * section search/filter, settings pages, language and theme toggles.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const failures = [];
const pass = (name) => console.log('  ok  ' + name);
const fail = (name, err) => {
  failures.push(name + ' :: ' + ((err && err.message) || err));
  console.log('  FAIL ' + name + ' :: ' + ((err && err.stack) || err));
};
const step = async (name, fn) => {
  try {
    await fn();
    pass(name);
  } catch (err) {
    fail(name, err);
  }
};
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg || 'assertion failed');
};

(async () => {
  const pageErrors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => {
    const m = String((e && e.message) || e);
    if (/Could not load|resource|not implemented/i.test(m)) return;
    pageErrors.push(m + ' :: ' + ((e && e.stack) || ''));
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
        subtle: {
          digest: (alg, data) => webcrypto.subtle.digest(alg, Buffer.from(data))
        }
      },
      configurable: true
    });
  }

  // --- polyfills for APIs jsdom lacks (the app guards most of these) ---
  window.IntersectionObserver = class {
    constructor() {}
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  window.scrollTo = () => {};
  window.confirm = () => true;
  window.alert = () => {};
  window.open = () => null;
  window.URL.createObjectURL = () => 'blob:xamiy';
  window.URL.revokeObjectURL = () => {};
  if (!window.matchMedia) window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  window.Element.prototype.scrollIntoView = () => {};
  window.HTMLCanvasElement.prototype.getContext = function () {
    const base = {
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(4, (w | 0) * (h | 0) * 4)), width: w | 0, height: h | 0 }),
      measureText: () => ({ width: 0 })
    };
    return new Proxy(base, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) });
  };
  // Camera environment stubs for the barcode scanner tests.
  const fakeStream = { getTracks: () => [{ stop() {} }] };
  Object.defineProperty(window.navigator, 'mediaDevices', {
    value: { getUserMedia: () => Promise.resolve(fakeStream) },
    configurable: true
  });
  window.HTMLMediaElement.prototype.play = () => Promise.resolve();
  for (const [prop, value] of [['readyState', 4], ['videoWidth', 640], ['videoHeight', 480]]) {
    try {
      Object.defineProperty(window.HTMLMediaElement.prototype, prop, { get: () => value, configurable: true });
    } catch (e) { /* jsdom may define it non-configurably; tests that need it will surface failures */ }
  }
  // jsdom defines videoWidth/videoHeight on HTMLVideoElement.prototype (shadowing the media proto), and
  // does not implement isSecureContext at all — mirror what a real https page provides.
  for (const [prop, value] of [['videoWidth', 640], ['videoHeight', 480]]) {
    Object.defineProperty(window.HTMLVideoElement.prototype, prop, { get: () => value, configurable: true });
  }
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  const waitFor = async (fn, ms = 4000) => {
    const t0 = Date.now();
    for (;;) {
      if (fn()) return;
      if (Date.now() - t0 > ms) throw new Error('timeout waiting for condition');
      await new Promise((r) => setTimeout(r, 20));
    }
  };

  const uncaught = [];
  window.addEventListener('error', (e) => uncaught.push(String(e.message || e.error)));

  // --- load the application scripts in the same order as index.html ---
  for (const src of ['assets/js/app.js', 'assets/js/inventory-foundation.js', 'assets/js/pos.js', 'assets/js/inventory-pos-workflow.js', 'assets/js/dashboard-v2.js']) {
    const el = document.createElement('script');
    el.textContent = read(src);
    document.body.appendChild(el);
  }
  // Bridge: top-level const/let bindings live in the script scope, not on window.
  const bridge = document.createElement('script');
  bridge.textContent =
    'window.__T={get D(){return D},get S(){return S},get SEC(){return SEC},Dt,ym,localDateISO,tl,tth,' +
    'get cur(){return cur},get settingsPage(){return settingsPage},set settingsPage(v){settingsPage=v},get U(){return U},mySecs,sec,secData,bizList,links,save,secToolsList,openSection,bpDB,bpOwned,convertAmt,unifiedNetWorth,fxCardHTML,applyP};';
  document.body.appendChild(bridge);

  const w = window;
  const T = w.__T;
  const $ = (s) => document.querySelector(s);
  const setVal = (sel, v) => {
    const el = $(sel);
    if (!el) throw new Error('missing element ' + sel);
    el.value = v;
    return el;
  };
  // Section add-forms are parked (detached) until the section-tools "Add" button opens the modal.
  const openAddModal = () => {
    w.openSectionAdd();
    if ($('#sectionAddModal') && $('#sectionAddModal').hidden) throw new Error('add modal did not open');
  };

  console.log('\nXAMİY smoke test');

  await step('boots on the landing page', () => {
    assert($('#land') && !$('#land').hidden, 'landing hidden');
    assert($('#app').hidden, 'app should start hidden');
    assert(document.querySelectorAll('#land .fc').length === 0, 'landing cards removed');
    assert($('.biglogo'), 'professional English wordmark rendered');
    assert($('.tag3') && $('.tag3').textContent.trim().split(/\s+/).length === 3, 'three-word tagline under the wordmark');
    assert($('#lmock'), 'live interface mock rendered');
    assert(!$('#how'), 'how-to-start steps section removed from landing');
    assert($('#more #faq a[href="/faq/"]'), 'landing links to the complete FAQ page');
    assert($('#more .foot2 a[href="/privacy/"]'), 'landing links to the privacy policy');
    assert(document.querySelectorAll('.footlist > *').length === 10, 'footer stack: login, new account, company, about, privacy, security, apps, support, social, rights');
    assert($('#more .footline'), 'thin divider before footer');
    assert(document.querySelectorAll('#secs2 .secblk h2').length === 2, 'two section blocks (personal + advanced)');
    assert($('#more').querySelectorAll('#faq details').length === 4, 'four landing FAQ questions');
    assert(T.D && T.D.ar && T.D.en, 'translation dictionaries present');
    assert(w.jid && w.jq, 'onclick id helpers present');
  });

  await step('no duplicate translation keys / correct back label', () => {
    assert(T.D.ar.back === 'رجوع', 'ar back should be رجوع, got ' + T.D.ar.back);
    assert(T.D.en.back === 'Back', 'en back should be Back, got ' + T.D.en.back);
    assert(T.D.ar.backHint === 'اضغط للعودة' && T.D.en.backHint === 'Tap to go back', 'backHint missing');
  });

  await step('signup integrated (sections in form) -> app', async () => {
    w.auth('signup');
    assert(!$('#ov').hidden, 'auth overlay open');
    setVal('#em', 'smoke@test.dev');
    setVal('#pw', 'Secret123!');
    await w.sub();
    assert($('#plan').hidden, 'signup blocked without privacy agreement');
    assert($('#agree'), 'privacy agreement checkbox rendered');
    $('#agree').checked = true;
    setVal('#suFirst', 'Smoke');
    setVal('#suLast', 'Tester');
    assert($('#su-businesspro'), 'advanced section choice rendered inside signup form');
    assert(!$('#su-business') && !$('#su-advanced'), 'removed sections are not offered at signup');
    $('#su-businesspro').click();
    await w.sub();
    assert($('#plan').hidden, 'no separate chooser step after integrated signup');
    assert(T.U().secs.join(',') === 'personal,businesspro', 'chosen sections stored: ' + T.U().secs);
    assert(T.U().setup === 1 && T.U().name === 'Smoke Tester', 'setup + name stored from signup form');
    assert(!$('#app').hidden, 'app should be open');
    assert($('#land').hidden, 'landing hidden after login');
    assert($('#side').children.length > 3, 'sidebar rendered');
  });

  await step('tool library: add tool from another section, reorder, reset', async () => {
    w.nav('cust');
    assert(T.secToolsList('personal').includes('inventory') === false, 'inventory not in personal by default');
    w.custToggleTool('personal', 'inventory', true);
    assert(T.secToolsList('personal').includes('inventory'), 'inventory added to personal from library');
    w.toolMove('personal', 'inventory', -1);
    assert((T.S.users[T.S.sess].toolOrder.personal || []).length >= 2, 'sidebar order stored');
    w.custResetTools('personal');
    w.nav('dash');
    assert(T.secToolsList('personal').includes('inventory') === false, 'reset restored section defaults');
  });

  await step('link board renders and transfers between the two sections', async () => {
    const kp = T.secData('personal');
    kp.tx.push({ id: 777001, t: 'i', a: 300, c: 'salary', n: 'bp-seed-income', d: '1/1/2026', m: '2026-01' });
    T.save();
    window.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify({ companies: [{ id: 'co1', name: 'Smoke Co', kind: 'company', ownerEmail: 'smoke@test.dev', email: 'smoke@test.dev', industry: 'trade', depts: [{ id: 'd1', name: 'Sales', tools: [{ id: 't1', name: 'Sales tool', fields: [{ k: 'f1', type: 'money', ar: 'المبلغ', en: 'Amount' }, { k: 'f2', type: 'text', ar: 'ملاحظة', en: 'Note' }], rows: [] }] }] }] }));
    w.nav('link');
    assert($('#lkBoard') && $('#lkNS-s-personal') && $('#lkNS-bp-co1'), 'visual board nodes rendered (personal + advanced company)');
    setVal('#lkKind', 'toBp'); setVal('#lkBpCo', 'co1'); w.linkBpCoChanged(); setVal('#lkBpTool', 't1'); w.linkBpToolChanged(); setVal('#lkBpField', 'f1'); setVal('#lkAgg', 'inc'); setVal('#lkMode', 'manual');
    w.linkAdd();
    const rule = T.links()[T.links().length - 1];
    assert(rule && rule.kind === 'toBp', 'toBp rule stored');
    w.linkRunBtn(rule.id);
    const tool = T.bpDB().companies.find((c) => c.id === 'co1').depts[0].tools[0];
    assert(tool.rows.length === 1 && +tool.rows[0].values.f1 === 300, 'personal income aggregate sent to advanced company: ' + JSON.stringify(tool.rows));
    w.nav('dash');
  });

  await step('disabled section is refused', async () => {
    w.setSec('advanced');
    assert(T.sec() === 'personal', 'advanced not enabled, still on ' + T.sec());
  });

  await step('link editor transfers aggregates back from advanced to personal', async () => {
    w.nav('link');
    assert($('#lkKind'), 'link editor rendered');
    setVal('#lkKind', 'bpSum'); setVal('#lkBpCo', 'co1'); w.linkBpCoChanged(); setVal('#lkBpTool', 't1'); w.linkBpToolChanged(); setVal('#lkBpField', 'f1'); setVal('#lkTo', 'personal'); setVal('#lkMode', 'manual');
    w.linkAdd();
    const rule = T.links()[T.links().length - 1];
    assert(rule && rule.kind === 'bpSum', 'bpSum rule stored');
    const before = T.secData('personal').tx.length;
    w.linkRunBtn(rule.id);
    const txs = T.secData('personal').tx;
    assert(txs.length === before + 1 && +txs[txs.length - 1].a === 300, 'advanced aggregate copied back into personal: ' + JSON.stringify(txs[txs.length - 1]));
    w.nav('dash');
  });

  await step('multiple businesses/stores with separate data', async () => {
    w.nav('cust');
    assert($('#main').textContent.includes('Smoke Co'), 'customize page lists advanced companies');
    const db = T.bpDB();
    db.companies.push({ id: 'co2', name: 'Smoke Store', kind: 'store', ownerEmail: 'smoke@test.dev', email: 'smoke@test.dev', industry: 'retail', depts: [{ id: 'd2', name: 'Shop', tools: [{ id: 't2', name: 'Shop tool', fields: [{ k: 'g1', type: 'number' }], rows: [] }] }] });
    window.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify(db));
    assert(T.bpOwned().length === 2, 'second company/store registered under same account');
    w.nav('cust');
    assert($('#main').textContent.includes('Smoke Store'), 'both businesses listed in customize');
    T.U().bizs = [{ id: 'bx1', name: 'Store X', kind: 'store' }]; T.save();
    const a = T.secData('business', 'bx1'), b = T.secData('business', 'main');
    assert(a !== b && a.tx !== b.tx, 'separate data bucket per activity');
    const bLen = b.tx.length;
    a.tx.push({ id: 1, t: 'i', a: 5 });
    assert(b.tx.length === bLen, 'activity data isolated');
    w.nav('dash');
  });

  await step('collect section keys', () => {
    const sections = [];
    for (const k of ['personal', 'business', 'advanced']) sections.push(...T.SEC[k]);
    assert(new Set(sections).size >= 9, 'sections collected: ' + new Set(sections).size);
    T.sections = [...new Set(sections)];
  });

  for (const key of T.sections || []) {
    await step('nav(' + key + ') renders', () => {
      w.nav(key);
      assert($('#main').innerHTML.length > 40, 'main content for ' + key);
      assert(!$('#main').textContent.includes('undefined'), 'no literal undefined for ' + key);
    });
  }

  await step('language + theme toggles', () => {
    T.tl();
    assert(document.documentElement.lang === 'en', 'lang switched to en');
    assert(document.documentElement.dir === 'ltr', 'dir switched to ltr');
    assert(T.D.tr && T.D.tr.dash === 'Ana sayfa', 'tr strings resolve (resource kept)');
    assert(Object.keys(T.D.tr).length === Object.keys(T.D.en).length, 'tr covers every en key');
    assert(T.D.fr && T.D.fr.dash, 'fr strings resolve (resource kept)');
    T.tl();
    assert(document.documentElement.lang === 'ar', 'lang toggled back to ar (ar<->en cycle)');
    T.tth();
    assert(document.documentElement.dataset.theme === 'light', 'theme light');
    T.tth();
    assert(document.documentElement.dataset.theme === 'dark', 'theme dark');
  });

  await step('fx: missing rate excludes accounts + warns (obs 38)', () => {
    const d = T.Dt();
    const keepAcc = d.acc;
    d.acc = [{ v: 100, cur: 'USD', k: 'a' }, { v: 500, cur: 'ZZZ', k: 'a' }, { v: 50, cur: 'ZZZ', k: 'b' }];
    const u0 = T.U(); const keepCur = u0.cur; u0.cur = 'USD';
    assert(T.convertAmt(100, 'USD', 'EUR') > 0, 'known rates convert');
    assert(T.convertAmt(500, 'ZZZ', 'USD') === null, 'missing from-rate -> null (no fallback 1)');
    assert(T.convertAmt(500, 'USD', 'ZZZ') === null, 'missing to-rate -> null');
    assert(T.convertAmt(7, 'ZZZ', 'ZZZ') === 7, 'same-currency bypasses rates');
    const u = T.unifiedNetWorth();
    assert(u.net === 100 && u.a === 100 && u.b === 0, 'missing-rate accounts excluded from totals, got net=' + u.net);
    assert(u.missing.includes('ZZZ'), 'missing currencies reported');
    const html = T.fxCardHTML();
    assert(html.includes('ZZZ') && html.includes('⚠'), 'fx card shows visible missing-rate warning');
    d.acc = keepAcc; u0.cur = keepCur;
  });

  await step('language: stored tr/fr normalize to en, chips restricted (obs 37)', () => {
    T.S.p.lang = 'tr';
    T.applyP();
    assert(T.S.p.lang === 'en', 'stored tr normalized to en on apply');
    T.S.p.lang = 'fr';
    T.applyP();
    assert(T.S.p.lang === 'en', 'stored fr normalized to en on apply');
    T.settingsPage = 'gen';
    w.nav('set');
    assert(!document.body.innerHTML.includes("sp('lang','tr')"), 'no tr chip in settings');
    assert(!document.body.innerHTML.includes("sp('lang','fr')"), 'no fr chip in settings');
    assert(document.body.innerHTML.includes("sp('lang','ar')"), 'ar chip remains');
    T.S.p.lang = 'ar';
    T.applyP();
  });

  await step('transactions: add + search filter works', () => {
    w.nav('tx');
    openAddModal(); // form lives in the section-add modal until opened
    setVal('#ta', '150');
    setVal('#tn', 'smoke income');
    w.addTx();
    const before = T.Dt().tx.length;
    assert(before >= 1, 'transaction stored');
    w.nav('tx');
    const search = $('#sectionSearch');
    assert(search, 'section search bar rendered');
    search.value = 'smoke';
    w.filterSectionItems(); // used to throw: $ returned one element without forEach
    search.value = '';
    w.filterSectionItems();
    openAddModal();
    setVal('#ta', '50');
    setVal('#tt', 'e');
    const tc = $('#tc');
    if (tc) tc.value = tc.options[0].value;
    w.addTx();
    assert(T.Dt().tx.length === before + 1, 'second transaction stored');
  });

  await step('budget + reports render with data', () => {
    w.nav('bud');
    assert($('#main').querySelectorAll('.card').length >= 3, 'budget cards');
    w.nav('rep');
    assert($('#main').querySelectorAll('.mb u').length >= 6, 'six-month bars');
    assert($('#main').querySelector('.dn'), 'category chart rendered for recorded expenses');
  });

  await step('recurring: add schedule generates transaction, list stays visible', () => {
    w.nav('recurring');
    // The list must live outside the add-form card so section tools cannot hide it.
    assert($('#main .recurring-list'), 'recurring list rendered in main');
    assert($('#main .recurring-panel') === null, 'form card must be parked outside main by section tools');
    openAddModal();
    assert($('#sectionAddBody .recurring-panel'), 'form card opens in the add modal');
    const txBefore = T.Dt().tx.length;
    setVal('#ra', '25');
    setVal('#rn', 'smoke recurring');
    setVal('#rs', T.localDateISO(new Date()));
    w.addRecurring();
    assert(T.Dt().recurring.length === 1, 'schedule stored');
    assert(T.Dt().tx.length > txBefore, 'due transaction generated immediately');
  });

  await step('enhanced inventory: enable + add product with tax/weight', () => {
    w.nav('inventory');
    w.toggleInventoryFoundation();
    assert(T.Dt().inventoryFoundationEnabled === true, 'foundation enabled');
    setVal('#ifName', 'Smoke Product');
    setVal('#ifSku', 'SKU-1');
    setVal('#ifBarcode', '111222333');
    setVal('#ifQty', '10');
    setVal('#ifReorder', '3');
    setVal('#ifCost', '4');
    setVal('#ifPrice', '9');
    setVal('#ifTaxRate', '15');
    setVal('#ifWeight', '0.5');
    w.addInventoryProduct(); // previously threw ReferenceError: taxRate is not defined
    const inv = T.Dt().inventory;
    assert(inv.length === 1, 'product stored');
    assert(inv[0].taxRate === 15 && inv[0].weight === 0.5, 'taxRate/weight saved: ' + JSON.stringify([inv[0].taxRate, inv[0].weight]));
    assert(!$('#main').textContent.includes('jid('), 'helper never leaks into markup');
    assert(!$('#main').textContent.includes('jq('), 'helper never leaks into markup');
  });

  await step('inventory row buttons produce callable onclick attributes', () => {
    const html = $('#main').innerHTML;
    const m = html.match(/onclick="(editInventoryProduct|recordInventoryMovement|archiveInventoryProduct)\('([^']+)'\)"/);
    assert(m, "expected fn('id') onclick, got: " + (html.match(/onclick="[^"]{0,60}/g) || []).slice(0, 8).join(' | '));
    assert(m[2].length > 0, 'id extracted');
  });

  await step('camera scan: native BarcodeDetector path', async () => {
    w.nav('inventory');
    assert($('#invBarcodeScan'), 'barcode input present');
    window.BarcodeDetector = class {
      constructor() {}
      static async getSupportedFormats() { return ['ean_13', 'code_128']; }
      async detect() { return [{ rawValue: '111222333' }]; }
    };
    $('#invBarcodeScan').value = '';
    w.startInventoryBarcodeCamera();
    await waitFor(() => $('#invBarcodeScan').value === '111222333');
    assert(!document.querySelector('.inventory-scan-modal'), 'scan modal closed after hit');
    assert($('#inventoryBarcodeResult').textContent.includes('Smoke Product'), 'lookup resolved the product');
  });

  await step('camera scan: ZXing fallback path (no native API)', async () => {
    delete window.BarcodeDetector;
    window.ZXing = {
      DecodeHintType: { POSSIBLE_FORMATS: 2, TRY_HARDER: 3 },
      BarcodeFormat: { EAN_13: 7, EAN_8: 8, UPC_A: 12, UPC_E: 13, CODE_128: 4, CODE_39: 9, ITF: 10 },
      MultiFormatReader: class {
        setHints() {}
        decode() { return { getText: () => '111222333' }; }
        reset() {}
      },
      HTMLCanvasElementLuminanceSource: class { constructor(canvas) { this.canvas = canvas; } },
      HybridBinarizer: class { constructor(source) { this.source = source; } },
      BinaryBitmap: class { constructor(source) { this.source = source; } }
    };
    $('#invBarcodeScan').value = '';
    w.startInventoryBarcodeCamera();
    await waitFor(() => $('#invBarcodeScan').value === '111222333');
    assert(!document.querySelector('.inventory-scan-modal'), 'scan modal closed after hit');
    delete window.ZXing;
  });

  await step('camera scan: permission denied shows a precise message', async () => {
    window.BarcodeDetector = class {
      constructor() {}
      static async getSupportedFormats() { return ['ean_128']; }
      async detect() { return []; }
    };
    Object.defineProperty(window.navigator, 'mediaDevices', {
      value: { getUserMedia: () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' })) },
      configurable: true
    });
    const pend=[...document.querySelectorAll('.inventory-scan-modal')];
    $('#invBarcodeScan').value = '';
    w.startInventoryBarcodeCamera();
    await waitFor(() => ($('#toast') && !$('#toast').hidden && $('#toast').textContent.includes('رفض إذن الكاميرا')));
    pend.forEach((m) => { if (m.isConnected) m.remove(); });
    assert(!document.querySelector('.inventory-scan-modal'), 'modal closed after failure');
    assert($('#invBarcodeScan').value === '', 'input untouched after failure');
    // restore working camera for any later steps
    Object.defineProperty(window.navigator, 'mediaDevices', {
      value: { getUserMedia: () => Promise.resolve(fakeStream) },
      configurable: true
    });
    delete window.BarcodeDetector;
  });

  await step('POS: cart, checkout, sale lands in reports (month key)', () => {
    w.nav('pos');
    setVal('#posAddQty', '2');
    w.posAddItem();
    assert(T.Dt().posCart.length === 1, 'cart line added');
    assert($('#main').innerHTML.includes("posChangeQty('"), 'cart qty buttons quoted correctly');
    const total = Number(String($('#posTotalValue').textContent).replace(/[^\d.]/g, '')) || 0;
    setVal('#posReceived', String(total || 18));
    const txBefore = T.Dt().tx.length;
    w.posCompleteSale();
    assert(T.Dt().posSales.length === 1, 'sale recorded');
    assert(T.Dt().posCart.length === 0, 'cart cleared');
    const saleTx = T.Dt().tx[T.Dt().tx.length - 1];
    assert(T.Dt().tx.length === txBefore + 1, 'income transaction pushed');
    assert(saleTx.m === T.ym(new Date()), 'sale transaction has month key (reports fix), got ' + JSON.stringify(saleTx.m));
    w.nav('rep');
    assert($('#main').innerHTML.length > 400, 'reports render after sale');
    w.nav('dash');
    assert($('#main').innerHTML.length > 400, 'dashboard renders after sale');
  });

  // Audit batch B (obs 18/19): POS money correctness.
  let auditOrigPlan = null, auditOrigProUntil = null;
  const auditPremium = () => { const u = T.U(); if (!u) return; if (auditOrigPlan === null) { auditOrigPlan = u.plan; auditOrigProUntil = u.proUntil; } u.plan = 'premium'; u.proUntil = new Date(Date.now() + 30 * 864e5).toISOString(); T.save(); };
  const auditRestorePlan = () => { const u = T.U(); if (u && auditOrigPlan !== null) { u.plan = auditOrigPlan; if (auditOrigProUntil == null) delete u.proUntil; else u.proUntil = auditOrigProUntil; T.save(); } auditOrigPlan = null; auditOrigProUntil = null; };

  await step('POS audit B: loyalty redeem recomputes change (obs 18)', () => {
    auditPremium();
    const x = T.Dt();
    x.inventory = x.inventory || [];
    if (!x.inventory.some((q) => q.id === 'audit-prod')) x.inventory.push({ id: 'audit-prod', name: 'AuditProd', sku: 'AP1', barcode: '', price: 10, cost: 4, qty: 100, archived: false });
    x.customers = [{ id: 'ac1', name: 'Sami', phone: '', balance: 0, points: 1500, payments: [] }];
    x.posCart = []; x.posSales = x.posSales || [];
    w.nav('pos');
    setVal('#posProduct', 'audit-prod'); setVal('#posAddQty', '2'); w.posAddItem();
    setVal('#posCustomer', 'Sami');
    const rd = $('#posRedeem'); assert(rd, 'redeem checkbox rendered');
    rd.checked = true;
    setVal('#posReceived', '20');
    w.posRefreshTotals();
    const ch = Number(String($('#posChangeValue').textContent).replace(/[^\d.]/g, '')) || 0;
    assert(Math.abs(ch - 15) < 0.001, 'preview change accounts for points (want 15), got ' + ch);
    const before = x.posSales.length;
    w.posCompleteSale();
    assert(x.posSales.length === before + 1, 'sale recorded with redeem');
    const s = x.posSales[x.posSales.length - 1];
    assert(s.total === 5, 'redeemed total is 5, got ' + s.total);
    assert(s.change === 15, 'recorded change is 15, got ' + s.change);
    assert(s.redeemed === 15 && s.pointsUsed === 1500, 'redeem recorded on sale');
    const cu = x.customers.find((c) => c.id === 'ac1');
    assert(cu.points === 5, 'points 1500-1500+5 earned = 5, got ' + cu.points);
  });

  await step('POS audit B: exact post-redeem amount passes validation (obs 18)', () => {
    auditPremium();
    const x = T.Dt();
    const cu = x.customers.find((c) => c.id === 'ac1');
    cu.points = 500; cu.balance = 0;
    x.posCart = [];
    w.nav('pos');
    setVal('#posProduct', 'audit-prod'); setVal('#posAddQty', '2'); w.posAddItem();
    setVal('#posCustomer', 'Sami');
    $('#posRedeem').checked = true;
    setVal('#posReceived', '15'); // due after 5.00 of points on a 20.00 sale
    const before = x.posSales.length;
    w.posCompleteSale();
    assert(x.posSales.length === before + 1, 'sale accepted at post-redeem due amount');
    const s = x.posSales[x.posSales.length - 1];
    assert(s.total === 15 && s.change === 0, 'total 15 change 0, got ' + s.total + '/' + s.change);
  });

  await step('POS audit B: overpaying a customer balance is rejected (obs 19)', () => {
    const x = T.Dt();
    const cu = x.customers.find((c) => c.id === 'ac1');
    cu.balance = 30; cu.payments = [];
    const txN = x.tx.length;
    let answer = '50';
    try { Object.defineProperty(w, 'prompt', { value: () => answer, configurable: true }); } catch (e) { w.prompt = () => answer; }
    w.posCustPay('ac1');
    assert(cu.balance === 30, 'overpay rejected, balance unchanged, got ' + cu.balance);
    assert((cu.payments || []).length === 0, 'no payment recorded on overpay');
    assert(x.tx.length === txN, 'no income transaction on overpay');
    answer = '20';
    w.posCustPay('ac1');
    assert(cu.balance === 10, 'partial payment applied, got ' + cu.balance);
    assert(cu.payments.length === 1 && cu.payments[0].amount === 20, 'payment recorded at applied amount');
    assert(x.tx.length === txN + 1 && x.tx[x.tx.length - 1].a === 20, 'income transaction matches applied amount');
  });

  await step('POS audit B: credit needs a customer; credit return reverses balance, cash return books expense (obs 19)', () => {
    auditPremium();
    try {
      const x = T.Dt();
      const cu = x.customers.find((c) => c.id === 'ac1');
      cu.balance = 0; cu.points = 0;
      const prod = () => x.inventory.find((q) => q.id === 'audit-prod');
      // credit without a customer must be rejected
      x.posCart = []; w.nav('pos');
      setVal('#posProduct', 'audit-prod'); setVal('#posAddQty', '1'); w.posAddItem();
      setVal('#posMethod', 'credit'); w.posRefreshPayment();
      setVal('#posCustomer', '');
      let n = x.posSales.length;
      w.posCompleteSale();
      assert(x.posSales.length === n, 'credit sale without customer rejected');
      // credit sale with a customer adds to the balance
      setVal('#posCustomer', 'Sami');
      w.posCompleteSale();
      assert(x.posSales.length === n + 1, 'credit sale recorded');
      const s = x.posSales[x.posSales.length - 1];
      assert(s.paymentMethod === 'credit' && cu.balance === s.total, 'credit sale adds to balance');
      const txN = x.tx.length, stock1 = prod().qty;
      w.posReturnSale(s.id);
      assert(s.returned === true, 'sale marked returned');
      assert(cu.balance === 0, 'credit return reverses balance, got ' + cu.balance);
      assert(x.tx.length === txN, 'credit return books no expense');
      assert(prod().qty === stock1 + 1, 'stock restored on credit return');
      // cash return books a refund expense
      x.posCart = []; w.nav('pos');
      setVal('#posProduct', 'audit-prod'); setVal('#posAddQty', '1'); w.posAddItem();
      setVal('#posMethod', 'cash'); w.posRefreshPayment();
      setVal('#posCustomer', ''); setVal('#posReceived', '10');
      w.posCompleteSale();
      const s2 = x.posSales[x.posSales.length - 1];
      const txN2 = x.tx.length;
      w.posReturnSale(s2.id);
      assert(x.tx.length === txN2 + 1 && x.tx[x.tx.length - 1].t === 'e', 'cash return books refund expense');
    } finally { auditRestorePlan(); }
  });

  await step('settings: all sub-pages render (incl. work + notifications)', () => {
    w.nav('set');
    for (const page of ['gen', 'app', 'pers', 'adv', 'mot', 'notifications', 'work', 'charts', 'layout']) {
      T.settingsPage = page;
      w.nav('set');
      assert($('#main').innerHTML.length > 120, 'settings page ' + page);
    }
    T.settingsPage = 'app';
    w.nav('set');
    assert(document.querySelectorAll('.photo-grid .bg-choice').length === 30, '30 real background photos offered');
    w.setBgPhotoFilter('city');
    assert(document.querySelectorAll('.photo-grid .bg-choice').length === 5, 'photo category filter works');
    w.setBgPhotoFilter('all');
    T.settingsPage = 'home';
    w.nav('set');
  });

  await step('dashboard blocks render in fixed order; home editor removed', () => {
    w.nav('dash');
    const html = $('#main').innerHTML;
    assert(html.includes('dash-balance-hero'), 'hero renders');
    assert(html.includes('dash-kpis') && html.includes('dash-actions'), 'kpi + actions blocks render');
    const acts = $('#main').querySelectorAll('.dash-action');
    assert(acts.length >= 4, 'quick action buttons render (' + acts.length + ')');
    assert(!$('#xamiy-edit-launch'), 'no home editor launch button');
    const order = ['dash-balance-hero', 'dash-kpis', 'dash-actions', 'dash-chart-card', 'dash-recent'].map((c) => html.indexOf(c));
    assert(order.every((v, i) => i === 0 || v > order[i - 1]), 'blocks in fixed order');
    T.settingsPage = 'home';
  });
  await step('payroll settings save (single definition path)', () => {
    T.settingsPage = 'work';
    w.nav('set');
    setVal('#payDailyHours', '8');
    setVal('#payOvertimeRate', '1.5');
    setVal('#payWorkDays', '22');
    w.savePayrollSettings();
    const cfg = w.payrollConfig();
    assert(cfg.dailyHours === 8 && cfg.overtimeRate === 1.5 && cfg.workDays === 22, 'payroll cfg saved');
  });

  await step('account page embeds backup export/restore', () => {
    w.nav('acc');
    assert($('#backupFile'), 'backup file input present');
    assert($('#main').innerHTML.includes('downloadBackup'), 'export button present');
    assert($('#cpCur') && $('#qkAmt'), 'account page: change-password + quick-transfer fields present');
  });

  await step('account: pencil edit, quick transfer between sections, change password', async () => {
    w.nav('acc');
    w.accToggleEdit();
    assert($('#accName'), 'pencil opens inline edit form');
    setVal('#accName', 'Smoke Renamed');
    w.accSave();
    assert(T.U().name === 'Smoke Renamed', 'name edited via pencil');
    const before = T.secData('personal').tx.length;
    setVal('#qkFrom', 'businesspro'); setVal('#qkTo', 'personal'); setVal('#qkKind', 'inc'); setVal('#qkAmt', '125');
    w.quickTransfer();
    const txs = T.secData('personal').tx;
    assert(txs.length === before + 1 && +txs[txs.length - 1].a === 125, 'quick transfer landed in personal');
    setVal('#cpCur', 'WrongPass1!'); setVal('#cpNew', 'NewSecret2!'); setVal('#cpNew2', 'NewSecret2!');
    const h0 = T.U().pw;
    await w.chgPw();
    assert(T.U().pw === h0, 'wrong current password rejected');
    setVal('#cpCur', 'Secret123!');
    await w.chgPw();
    assert(T.U().pw !== h0, 'password changed with correct current');
    setVal('#cpCur', 'NewSecret2!'); setVal('#cpNew', 'Secret123!'); setVal('#cpNew2', 'Secret123!');
    await w.chgPw();
    assert(T.U().pw === h0, 'password restored for later steps');
  });

  await step('landing/footer intent opens signup with section and login honors it', async () => {
    w.logout();
    w.openSection('personal');
    assert(!$('#ov').hidden, 'signup opened for logged-out visitor');
    assert($('#su-personal').classList.contains('on'), 'personal preselected in signup form');
    assert(!$('#su-business') && !$('#su-advanced'), 'removed sections not offered');
    $('#ov').hidden = true;
    w.auth('login');
    setVal('#em', 'smoke@test.dev'); setVal('#pw', 'Secret123!');
    await w.sub();
    assert(!$('#app').hidden, 'app reopened after login');
    assert(T.sec() === 'personal', 'intent section opened after login, sec=' + T.sec());
    w.logout();
    w.openSection('business');
    assert($('#su-businesspro').classList.contains('on'), 'legacy business intent maps to the advanced section');
    $('#ov').hidden = true;
  });

  await step('legacy account without setup still gets the chooser', async () => {
    T.S.users['legacy@test.dev'] = { pw: 'x', name: 'Legacy', plan: 'free', cur: 'USD' };
    w.enter('legacy@test.dev');
    assert(!$('#plan').hidden, 'chooser shown for legacy account');
    if (!$('#sc-businesspro').classList.contains('on')) w.pick('businesspro');
    w.fin();
    assert(T.U().setup === 1 && T.U().secs.includes('businesspro') && !T.U().secs.includes('business'), 'legacy sections stored (advanced only)');
  });

  await step('refresh restore: current tab persisted and reopened', async () => {
    window.nav('tx');
    const sv = JSON.parse(window.sessionStorage.getItem('xamiy-ui-view') || 'null');
    assert(sv && sv.cur === 'tx' && typeof sv.sec === 'string', 'current tab persisted on navigation: ' + JSON.stringify(sv));
    window.openApp();
    const on = document.querySelector('#side .on');
    assert(on && (on.getAttribute('onclick') || '').includes("nav('tx')"), 'openApp (boot path) restores the saved tab');
    window.nav('dash');
  });
  await step('overflow menu: opens, theme toggle keeps it open (v101/v103)', async () => {
    const btn = $('#topMenuBtn'), menu = $('#topMenu');
    assert(btn && menu, 'top menu elements exist in the shell');
    assert(menu.hidden, 'menu starts hidden');
    btn.click();
    assert(!menu.hidden, 'menu opens on dots click (listener registered once)');
    btn.click();
    assert(menu.hidden, 'menu closes on second dots click');
    btn.click();
    assert(!menu.hidden, 'menu reopens');
    const th = $('.tm-theme-item');
    assert(th, 'theme item with switch exists');
    const before = document.documentElement.dataset.theme;
    th.click();
    assert(!menu.hidden, 'menu stays open after theme toggle');
    assert(document.documentElement.dataset.theme !== before, 'theme actually toggled');
    th.click();
    assert(!menu.hidden, 'menu still open after second toggle');
    btn.click();
    assert(menu.hidden, 'menu closes via dots button after toggles');
  });

  await step('logout returns to landing', () => {
    w.logout();
    assert(!$('#land').hidden, 'landing visible');
    assert($('#app').hidden, 'app hidden');
  });

  await step('PWA files wired up', () => {
    assert(read('assets/js/app.js').includes("register('./sw.js')"), 'register call present');
    assert(fs.existsSync(path.join(root, 'sw.js')), 'sw.js exists');
    assert(fs.existsSync(path.join(root, 'manifest.webmanifest')), 'manifest exists');
    assert(fs.existsSync(path.join(root, 'icons', 'icon-192.png')), 'icons exist');
    assert(fs.existsSync(path.join(root, 'assets', 'vendor', 'zxing.min.js')), 'vendored ZXing decoder exists');
    assert(read('assets/js/inventory-pos-workflow.js').includes("assets/vendor/zxing.min.js"), 'lazy loader points at vendored file');
    assert(!read('sw.js').includes('assets/vendor/zxing.min.js'), 'service worker does not precache lazy-loaded decoder');
    const page = read('index.html');
    assert(page.includes('rel="manifest"'), 'manifest link present');
  });

  await step('no uncaught page errors', () => {
    const all = [...uncaught, ...pageErrors];
    assert(all.length === 0, 'errors: ' + all.join(' || '));
  });

  await step('security hardening present (CSP meta, no third-party ad script)', () => {
    const idx = read('index.html');
    assert(idx.includes('Content-Security-Policy'), 'index.html missing CSP meta');
    assert(idx.includes('window.top!==window.self'), 'index.html missing frame-bust');
    assert(!idx.includes('adsbygoogle'), 'third-party ad script still present in index.html');
    const bp = read('business-pro/index.html');
    assert(bp.includes('Content-Security-Policy'), 'business-pro page missing CSP meta');
  });

  window.close();

  console.log('\n' + (failures.length ? failures.length + ' FAILED' : 'ALL PASSED'));
  if (failures.length) failures.forEach((f) => console.log(' - ' + f));
  process.exit(failures.length ? 1 : 0);
})().catch((e) => {
  console.error('smoke test crashed:', e);
  process.exit(1);
});
