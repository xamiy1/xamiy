/* XAMİY workflow scenario fuzzer — simulated user journeys per account type.
 *
 * Generates and executes seeded, reproducible workflow scenarios against the
 * real page scripts inside jsdom: fake data pools (names, products, amounts,
 * dates, barcodes) drive realistic + edge-case journeys through each account
 * type (personal / business / advanced) to discover crashes, state corruption,
 * silent validation failures and DOM inconsistencies.
 *
 * Run:
 *   npm install   (jsdom is a devDependency; a .devtools copy is also accepted)
 *   node tests/workflow-scenarios.js                      # 1000 x 3 groups
 *   node tests/workflow-scenarios.js --personal 50        # smaller pilot
 *   node tests/workflow-scenarios.js --only business:42   # replay one scenario
 *
 * Determinism: every scenario derives its seed from (--seed, group, index),
 * so a failing scenario always replays identically with --only group:index.
 *
 * Exit code: 0 when no failures, 1 when any scenario failed.
 */
'use strict';

const fs = require('fs');
const path = require('path');
let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require('jsdom')); }
catch { ({ JSDOM, VirtualConsole } = require(path.join(__dirname, '..', '.devtools', 'node_modules', 'jsdom'))); }

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

/* ---------------------------------- CLI ---------------------------------- */

const args = process.argv.slice(2);
const argNum = (flag, def) => {
  const i = args.indexOf(flag);
  return i >= 0 && Number.isFinite(Number(args[i + 1])) ? Number(args[i + 1]) : def;
};
const argStr = (flag, def) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] != null ? args[i + 1] : def;
};
const GROUPS = ['personal', 'business', 'advanced'];
const COUNTS = {
  personal: argNum('--personal', argNum('--n', 1000)),
  business: argNum('--business', argNum('--n', 1000)),
  advanced: argNum('--advanced', argNum('--n', 1000))
};
const BASE_SEED = argNum('--seed', 20261221);
const ONLY = argStr('--only', null); // "group:index"
const OUT = argStr('--out', path.join('tests', 'reports', `workflows-${BASE_SEED}.md`));
const VERBOSE = args.includes('--verbose');

/* ---------------------------------- RNG ---------------------------------- */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const int = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const chance = (rng, p) => rng() < p;
function scenarioSeed(base, group, index) {
  // FNV-1a over group mixed with base+index — stable across runs/platforms.
  const g = [...group].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  let h = (g ^ (base * 2654435761 + index)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
  return h || 1;
}

/* ------------------------------- DATA POOLS ------------------------------- */
/* Fake datasets every scenario draws from: Arabic, English, emoji and hostile
 * strings (HTML/quotes), boundary numbers, odd dates, duplicates. */

const DATA = {
  NAMES_AR: ['أحمد محمد', 'سارة العلي', 'متجر النور', 'مطعم بيت الشام', 'خالد الجابري', 'مؤسسة الأمل', 'فاطمة الزهراء', 'بقالة الرافدين'],
  NAMES_EN: ['Jane Doe', 'Acme Trading Co', 'Coffee Corner', 'Omar Hassan', 'Blue Lagoon LLC', 'Lucia Moreno'],
  NAMES_ODD: ['🧑‍💻', 'منتج <b>غريب</b>', 'م "نص" مزدوج', "اسم بـ' quote", 'X'.repeat(180), '12345', 'منتج/جديد؟'],
  AMOUNTS_OK: ['5', '10.5', '99.99', '250', '1234.56', '5000', '0.01', '99999'],
  AMOUNTS_EDGE: ['0', '-7', 'abc', '', '1e21', '0x10', '  ', '99999999999999999999'],
  QTY_OK: ['1', '2', '5', '10', '50'],
  QTY_EDGE: ['0', '-3', 'abc', '', '1000000'],
  PRICE_OK: ['1', '4.75', '99.9', '1500', '0.01'],
  PRICE_EDGE: ['0', '-1', 'abc', '1e18'],
  TAXRATE_EDGE: ['101', '-5', 'abc'],
  DATES_EDGE: ['', 'not-a-date', '2026-13-45', '0000-00-00'],
  CATS_P: ['food', 'trans', 'bills', 'shop', 'health', 'fun', 'salary', 'other'],
  CATS_B: ['sales', 'purch', 'rent', 'wages', 'util', 'mkt', 'taxc', 'other'],
  SEARCH: ['أحمد', 'a', 'متجر', 'zzz_no_match', '<b>', '"', 'POS', '1'],
  ROLES: ['مدير', 'كاشير', 'محاسب', 'Cashier', 'Driver'],
  FREQUENCIES: ['daily', 'weekly', 'monthly', 'yearly'],
  PAY_METHODS: ['cash', 'card', 'transfer'],
  STOCK_NOTES: ['توريد أولي', 'جرد مخزني', 'Stock check', 'إرجاع مورد']
};
DATA.NAMES_ALL = [...DATA.NAMES_AR, ...DATA.NAMES_EN, ...DATA.NAMES_ODD];

function datePool() {
  const d = new Date();
  const iso = (x) => x.toISOString().slice(0, 10);
  const day = (n) => { const x = new Date(d); x.setDate(x.getDate() + n); return iso(x); };
  return [iso(d), day(-1), day(1), day(-400), day(700), '2020-01-01', '2035-12-31'];
}

/* ------------------------------ SESSION ---------------------------------- */

async function createSession() {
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
  if (!window.TextDecoder) window.TextDecoder = TextDecoder;
  if (!window.crypto || !window.crypto.subtle) {
    const { webcrypto } = require('crypto');
    Object.defineProperty(window, 'crypto', {
      value: {
        getRandomValues: (arr) => webcrypto.getRandomValues(arr),
        subtle: {
          digest: (alg, data) => webcrypto.subtle.digest(alg, data)
        }
      },
      configurable: true
    });
  }

  // --- polyfills (mirrors smoke-test) ---
  window.IntersectionObserver = class { constructor() {} observe() {} unobserve() {} disconnect() {} };
  window.scrollTo = () => {};
  window.confirm = () => true;
  window.alert = () => {};
  window.open = () => null;
  window.URL.createObjectURL = () => 'blob:wf';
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
  window.addEventListener('error', (e) => pageErrors.push(String(e.message || e.error)));

  // --- app scripts (same order as index.html) ---
  for (const src of ['assets/js/app.js', 'assets/js/inventory-foundation.js', 'assets/js/pos.js', 'assets/js/inventory-pos-workflow.js', 'assets/js/dashboard-v2.js']) {
    const el = document.createElement('script');
    el.textContent = read(src);
    document.body.appendChild(el);
  }
  // Bridge: expose script-scope bindings (guarded per name).
  const bridge = document.createElement('script');
  bridge.textContent = `
window.__H = {};
const __d = (k, g, s) => { try { Object.defineProperty(window.__H, k, { get: g, set: s, configurable: true }); } catch (e) {} };
try { if (typeof S !== 'undefined') __d('S', () => S); } catch (e) {}
try { if (typeof D !== 'undefined') __d('D', () => D); } catch (e) {}
try { if (typeof SEC !== 'undefined') __d('SEC', () => SEC); } catch (e) {}
try { if (typeof P !== 'undefined') __d('P', () => P); } catch (e) {}
try { if (typeof Dt !== 'undefined') __d('Dt', () => Dt); } catch (e) {}
try { if (typeof save !== 'undefined') __d('save', () => save); } catch (e) {}
try { if (typeof t !== 'undefined') __d('t', () => t); } catch (e) {}
try { if (typeof cats !== 'undefined') __d('cats', () => cats); } catch (e) {}
try { if (typeof ym !== 'undefined') __d('ym', () => ym); } catch (e) {}
try { if (typeof localDateISO !== 'undefined') __d('localDateISO', () => localDateISO); } catch (e) {}
try { if (typeof validDateISO !== 'undefined') __d('validDateISO', () => validDateISO); } catch (e) {}
try { if (typeof tl !== 'undefined') __d('tl', () => tl); } catch (e) {}
try { if (typeof tth !== 'undefined') __d('tth', () => tth); } catch (e) {}
try { if (typeof sum !== 'undefined') __d('sum', () => sum); } catch (e) {}
try { if (typeof dk !== 'undefined') __d('dk', () => dk); } catch (e) {}
try { if (typeof U !== 'undefined') __d('U', () => U); } catch (e) {}
try { if (typeof sec !== 'undefined') __d('sec', () => sec()); } catch (e) {}
try { if (typeof cur !== 'undefined') __d('cur', () => cur, (v) => { cur = v; }); } catch (e) {}
try { if (typeof settingsPage !== 'undefined') __d('settingsPage', () => settingsPage, (v) => { settingsPage = v; }); } catch (e) {}
try { if (typeof gsel !== 'undefined') __d('gsel', () => gsel, (v) => { gsel = v; }); } catch (e) {}
try { if (typeof pl !== 'undefined') __d('pl', () => pl, (v) => { pl = v; }); } catch (e) {}
try { if (typeof gt !== 'undefined') __d('gt', () => gt); } catch (e) {}
`;
  document.body.appendChild(bridge);

  const w = window;
  const H = w.__H;
  const $ = (s) => document.querySelector(s);
  const setVal = (sel, v) => {
    const el = $(sel);
    if (!el) throw new Error('harness: missing element ' + sel);
    el.value = v;
    return el;
  };
  const tryVal = (sel, v) => { const el = $(sel); if (el) { el.value = v; return true; } return false; };

  // --- signup once (same flow as smoke test) ---
  const em = `wfuzz-${Date.now()}@test.dev`;
  w.auth('signup');
  setVal('#em', em);
  setVal('#pw', 'Secret123!');
  tryVal('#suFirst', 'Workflow');
  tryVal('#suLast', 'Fuzzer');
  const agreeEl = $('#agree'); if (agreeEl) agreeEl.checked = true;
  await w.sub();
  setVal('#pn', 'Workflow Fuzzer');
  setVal('#pc', 'USD');
  try { H.pl = 'pro'; } catch (e) { /* readonly or missing */ }
  w.fin();
  if (!H.S.sess || !H.S.users[em]) throw new Error('harness boot signup failed toast=' + JSON.stringify(($('#toast')?.textContent || '').slice(0, 80)));
  console.log('  session ready (signup -> app) as ' + em);

  const creds = { em, pw: 'Secret123!' };
  return { w, H, $, setVal, tryVal, pageErrors, creds, document };
}

/* ------------------------------ CONTEXT ---------------------------------- */

function makeCtx(session, group, rng, index, seed) {
  const { w, H, $, setVal, tryVal, creds } = session;
  const ctx = {
    w, H, $, setVal, tryVal, creds, group, rng, index, seed,
    failures: [],
    steps: 0,
    toastBad: () => {
      const el = $('#toast');
      return el && !el.hidden && el.textContent === H.t('bad');
    },
    clearToast: () => {
      const el = $('#toast');
      if (w.toast && w.toast.i) clearTimeout(w.toast.i);
      if (el) { el.hidden = true; el.textContent = ''; }
    },
    fail: (kind, action, message) => {
      ctx.failures.push({ kind, action, message: String(message).slice(0, 400), step: ctx.steps });
      return ctx.failures.length;
    },
    dt: () => H.Dt(),
    dupPosIds: () => ['posProduct', 'posAddQty', 'posCustomer', 'posDiscount', 'posTax', 'posTotalValue', 'posMethod']
      .filter((id) => w.document.querySelectorAll('[id="' + id + '"]').length > 1),
    ensureProduct: () => {
      const d = ctx.dt();
      const p = (d.inventory || []).find((x) => !x.archived && Number(x.qty) > 0);
      if (p) { ctx.clearToast(); return p; }
      w.nav('inventory');
      if (ctx.dt().inventoryFoundationEnabled !== true) w.toggleInventoryFoundation();
      const stamp = String(Date.now()).slice(-8);
      tryVal('#ifName', 'منتج احتياطي ' + stamp);
      tryVal('#ifSku', 'SKUX' + stamp);
      tryVal('#ifBarcode', '99' + stamp);
      tryVal('#ifQty', '10');
      tryVal('#ifReorder', '1');
      tryVal('#ifCost', '4');
      tryVal('#ifPrice', '9');
      tryVal('#ifTaxRate', '15');
      tryVal('#ifWeight', '0');
      w.addInventoryProduct();
      ctx.clearToast();
      return (ctx.dt().inventory || []).find((x) => !x.archived && Number(x.qty) > 0);
    },
    ensureStaff: () => {
      const d = ctx.dt();
      const s = (d.staff || [])[0];
      if (s) return s;
      w.nav('staff');
      w.openSectionAdd();
      tryVal('#sn', 'موظف احتياطي ' + String(Date.now()).slice(-6));
      tryVal('#ss', '1000');
      tryVal('#sr', 'محاسب');
      w.addS();
      ctx.clearToast();
      return (ctx.dt().staff || [])[0];
    },
    ensureGoal: () => {
      const d = ctx.dt();
      const g = (d.goals || [])[0];
      if (g) return g;
      w.nav('goals');
      w.openSectionAdd();
      tryVal('#gn', 'هدف احتياطي');
      tryVal('#gtg', '500');
      w.addG();
      ctx.clearToast();
      return (ctx.dt().goals || [])[0];
    },
    ensureTx: () => {
      const d = ctx.dt();
      if ((d.tx || []).length) return d.tx[0];
      w.nav('tx');
      w.openSectionAdd();
      tryVal('#ta', '10');
      tryVal('#tt', 'i');
      tryVal('#tc', 'salary');
      tryVal('#tn', 'دخل احتياطي');
      w.addTx();
      ctx.clearToast();
      return (ctx.dt().tx || [])[0];
    }
  };
  return ctx;
}

/* ------------------------------ ACTIONS ---------------------------------- */
/* Each action: { name, weight, groups, run(ctx) -> {ok?, reject?, note?} }
 * run() performs REAL UI operations; the runner asserts the expectation. */

const openAdd = (ctx) => ctx.w.openSectionAdd();

const ACTIONS = [
  /* ---- navigation ---- */
  {
    name: 'navRandom', weight: 5, groups: GROUPS,
    run(ctx) {
      ctx.w.nav(pick(ctx.rng, ctx.H.SEC[ctx.group]));
      return { ok: true };
    }
  },
  {
    name: 'navSettings', weight: 2, groups: GROUPS,
    run(ctx) { ctx.w.nav('set'); return { ok: true }; }
  },

  /* ---- transactions ---- */
  {
    name: 'addTxValid', weight: 8, groups: GROUPS,
    run(ctx) {
      ctx.w.nav('tx');
      const before = ctx.dt().tx.length;
      openAdd(ctx);
      ctx.setVal('#ta', pick(ctx.rng, DATA.AMOUNTS_OK));
      ctx.setVal('#tt', chance(ctx.rng, 0.5) ? 'i' : 'e');
      ctx.setVal('#tc', pick(ctx.rng, ctx.group === 'personal' ? DATA.CATS_P : DATA.CATS_B));
      ctx.setVal('#tn', pick(ctx.rng, DATA.NAMES_ALL));
      ctx.w.addTx();
      const after = ctx.dt().tx.length;
      if (after !== before + 1) return { ok: false, note: `tx ${before}→${after}` };
      return { ok: true };
    }
  },
  {
    name: 'addTxEdge', weight: 4, groups: GROUPS,
    run(ctx) {
      ctx.w.nav('tx');
      const before = ctx.dt().tx.length;
      openAdd(ctx);
      const amount = pick(ctx.rng, DATA.AMOUNTS_EDGE);
      ctx.setVal('#ta', amount);
      const readback = ctx.$('#ta').value; // number inputs silently drop non-numeric strings
      ctx.setVal('#tt', chance(ctx.rng, 0.5) ? 'i' : 'e');
      ctx.setVal('#tc', pick(ctx.rng, DATA.CATS_P));
      ctx.setVal('#tn', 'حد ' + pick(ctx.rng, DATA.NAMES_ALL));
      ctx.w.addTx();
      const after = ctx.dt().tx.length;
      const shouldAccept = Number(readback) > 0;
      if (shouldAccept && after !== before + 1) return { ok: false, note: `edge-but-valid tx ${readback}: ${before}→${after}` };
      if (!shouldAccept && after !== before) return { reject: false, note: `edge tx accepted (${readback || amount}): ${before}→${after}` };
      return shouldAccept ? { ok: true } : { reject: true };
    }
  },
  {
    name: 'delTxExisting', weight: 3, groups: GROUPS,
    run(ctx) {
      const t = ctx.ensureTx();
      const before = ctx.dt().tx.length;
      ctx.w.delTx(t.id);
      const after = ctx.dt().tx.length;
      if (after !== before - 1) return { ok: false, note: `delTx ${before}→${after}` };
      return { ok: true };
    }
  },
  {
    name: 'searchFilterTx', weight: 4, groups: GROUPS,
    run(ctx) {
      ctx.w.nav('tx');
      const s = ctx.$('#sectionSearch');
      if (!s) return { ok: true, note: 'no search bar' };
      s.value = pick(ctx.rng, DATA.SEARCH);
      ctx.w.filterSectionItems();
      const f = ctx.$('#sectionFilter');
      if (f && f.options.length > 1) { f.value = f.options[1].value; ctx.w.filterSectionItems(); }
      s.value = '';
      if (f) f.value = '';
      ctx.w.filterSectionItems();
      return { ok: true };
    }
  },

  /* ---- budgets ---- */
  {
    name: 'setBudget', weight: 4, groups: GROUPS,
    run(ctx) {
      ctx.w.nav('bud');
      const list = ctx.H.cats().filter((c) => c !== 'salary' && c !== 'sales');
      const c = pick(ctx.rng, list);
      const input = ctx.$('#b_' + c);
      if (!input) return { ok: true, note: 'budget input not rendered for ' + c };
      input.value = pick(ctx.rng, ['0', '100', '500.5', '-1', 'abc', '1e9']);
      ctx.w.setB(c);
      const v = ctx.dt().bud && ctx.dt().bud[c];
      if (v != null && !Number.isFinite(Number(v))) return { ok: false, note: 'budget NaN: ' + v };
      return { ok: true };
    }
  },

  /* ---- wallets (personal / advanced) ---- */
  {
    name: 'addWallet', weight: 3, groups: ['personal', 'advanced'],
    run(ctx) {
      const before = (ctx.dt().acc || []).length;
      ctx.w.nav('wal');
      openAdd(ctx);
      ctx.setVal('#wn', pick(ctx.rng, DATA.NAMES_ALL));
      ctx.setVal('#wv', pick(ctx.rng, chance(ctx.rng, 0.25) ? DATA.AMOUNTS_EDGE : DATA.AMOUNTS_OK));
      const amount = ctx.$('#wv').value; // number inputs drop non-numeric strings
      const k = ctx.$('#wk');
      if (k && k.options && k.options.length) k.value = k.options[Math.floor(ctx.rng() * k.options.length)].value;
      ctx.w.addW();
      const after = (ctx.dt().acc || []).length;
      const shouldAccept = Number(amount) > 0;
      if (shouldAccept && after !== before + 1) return { ok: false, note: `wallet ${before}→${after} for ${amount}` };
      if (!shouldAccept && after !== before) return { reject: false, note: `bad wallet accepted (${amount})` };
      return shouldAccept ? { ok: true } : { reject: true };
    }
  },
  {
    name: 'delWallet', weight: 2, groups: ['personal', 'advanced'],
    run(ctx) {
      if (!(ctx.dt().acc || []).length) {
        ctx.w.nav('wal'); openAdd(ctx);
        ctx.setVal('#wn', 'محفظة مؤقتة'); ctx.setVal('#wv', '100');
        ctx.w.addW();
      }
      const list = ctx.dt().acc;
      if (!list.length) return { ok: false, note: 'wallet insert failed before delete' };
      ctx.w.delW(list[list.length - 1].id);
      if ((ctx.dt().acc || []).length !== list.length - 1) return { ok: false, note: 'delW did not remove' };
      return { ok: true };
    }
  },

  /* ---- goals (personal) ---- */
  {
    name: 'addGoal', weight: 3, groups: ['personal'],
    run(ctx) {
      const before = (ctx.dt().goals || []).length;
      ctx.w.nav('goals');
      openAdd(ctx);
      ctx.setVal('#gn', pick(ctx.rng, DATA.NAMES_ALL));
      ctx.setVal('#gtg', pick(ctx.rng, chance(ctx.rng, 0.25) ? DATA.AMOUNTS_EDGE : ['100', '5000.5', '1e6']));
      const amount = ctx.$('#gtg').value; // number inputs drop non-numeric strings
      ctx.w.addG();
      const after = (ctx.dt().goals || []).length;
      const shouldAccept = Number(amount) > 0;
      if (shouldAccept && after !== before + 1) return { ok: false, note: `goal ${before}→${after}` };
      if (!shouldAccept && after !== before) return { reject: false, note: `bad goal accepted (${amount})` };
      return shouldAccept ? { ok: true } : { reject: true };
    }
  },
  {
    name: 'fundGoal', weight: 3, groups: ['personal'],
    run(ctx) {
      const g = ctx.ensureGoal();
      ctx.w.nav('goals');
      const input = ctx.$('#f' + g.id);
      if (!input) return { ok: true, note: 'fund input missing for goal' };
      const before = Number(g.s) || 0;
      const amount = pick(ctx.rng, ['10', '5.5', '0', '-3', 'abc']);
      input.value = amount;
      ctx.w.fundG(g.id);
      const after = Number(ctx.dt().goals.find((x) => x.id === g.id).s) || 0;
      const shouldAccept = Number(amount) > 0;
      if (shouldAccept && after !== before + Number(amount)) return { ok: false, note: `fund ${before}→${after}` };
      if (!shouldAccept && after !== before) return { reject: false, note: `bad fund accepted (${amount})` };
      return shouldAccept ? { ok: true } : { reject: true };
    }
  },

  /* ---- calculator ---- */
  {
    name: 'calcLoan', weight: 3, groups: GROUPS,
    run(ctx) {
      ctx.w.nav('calc');
      ctx.setVal('#c1', pick(ctx.rng, ['10000', '500000', '0', '-1', 'abc']));
      ctx.setVal('#c2', pick(ctx.rng, ['5', '12.5', '0', '-2']));
      ctx.setVal('#c3', pick(ctx.rng, ['3', '1', '0', '30']));
      ctx.w.calc();
      const r = ctx.$('#r1');
      if (!r) return { ok: false, note: 'calculator result missing' };
      const num = Number(String(r.textContent).replace(/[^\d.-]/g, ''));
      if (String(r.textContent).trim() && String(r.textContent).trim() !== '—' && !isFinite(num))
        return { ok: false, note: 'calculator non-finite: ' + r.textContent };
      return { ok: true };
    }
  },

  /* ---- game (personal) ---- */
  {
    name: 'gameTrade', weight: 3, groups: ['personal'],
    run(ctx) {
      ctx.w.nav('game');
      try { ctx.H.gsel = 'BTC'; } catch (e) { /* no setter */ }
      ctx.setVal('#gq', pick(ctx.rng, ['1', '2.5', '0', '-1', 'abc']));
      const cashBefore = ctx.dt().cash;
      ctx.w.trade(chance(ctx.rng, 0.5));
      const cashAfter = ctx.dt().cash;
      if (!Number.isFinite(cashAfter)) return { ok: false, note: 'cash NaN' };
      if (cashAfter !== cashBefore && !Number.isFinite(cashBefore)) return { ok: false, note: 'cash was already NaN' };
      return {}; // trade has legit balance/quantity rejections — state checks only
    }
  },
  {
    name: 'gameRefresh', weight: 1, groups: ['personal'],
    run(ctx) { ctx.w.nav('game'); ctx.w.gUp(); return { ok: true }; }
  },

  /* ---- inventory (business / advanced) ---- */
  {
    name: 'enableFoundation', weight: 2, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.w.nav('inventory');
      if (ctx.dt().inventoryFoundationEnabled !== true) ctx.w.toggleInventoryFoundation();
      if (ctx.dt().inventoryFoundationEnabled !== true) return { ok: false, note: 'foundation did not enable' };
      return { ok: true };
    }
  },
  {
    name: 'addProductValid', weight: 7, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.w.nav('inventory');
      const before = (ctx.dt().inventory || []).length;
      const stamp = String(Date.now()).slice(-7) + int(ctx.rng, 10, 99);
      ctx.setVal('#ifName', pick(ctx.rng, DATA.NAMES_ALL));
      ctx.setVal('#ifSku', 'SKU' + stamp);
      ctx.setVal('#ifBarcode', '4' + stamp + int(ctx.rng, 0, 9));
      ctx.setVal('#ifQty', pick(ctx.rng, DATA.QTY_OK));
      ctx.setVal('#ifReorder', pick(ctx.rng, ['0', '2', '10']));
      ctx.setVal('#ifCost', pick(ctx.rng, DATA.PRICE_OK));
      ctx.setVal('#ifPrice', pick(ctx.rng, DATA.PRICE_OK));
      ctx.tryVal('#ifTaxRate', pick(ctx.rng, ['0', '15', '5.5']));
      ctx.tryVal('#ifWeight', pick(ctx.rng, ['0', '0.5', '2.25']));
      ctx.w.addInventoryProduct();
      const after = (ctx.dt().inventory || []).length;
      if (after !== before + 1) return { ok: false, note: `product ${before}→${after}` };
      return { ok: true };
    }
  },
  {
    name: 'addProductEdge', weight: 5, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.w.nav('inventory');
      const before = (ctx.dt().inventory || []).length;
      // One guaranteed-invalid dimension per attempt (values survive number
      // inputs AND violate the app's own validation rules).
      const mode = int(ctx.rng, 0, 4);
      const stamp = String(Date.now()).slice(-7) + int(ctx.rng, 10, 99);
      ctx.setVal('#ifName', mode === 0 ? '' : pick(ctx.rng, DATA.NAMES_ALL));
      ctx.setVal('#ifSku', 'SKUE' + stamp);
      ctx.setVal('#ifBarcode', '5' + stamp);
      ctx.setVal('#ifQty', mode === 1 ? '-3' : '5');
      ctx.setVal('#ifReorder', mode === 4 ? '-1' : '1');
      ctx.setVal('#ifCost', '2');
      ctx.setVal('#ifPrice', mode === 2 ? '-1' : '8');
      ctx.tryVal('#ifTaxRate', mode === 3 ? '101' : '15');
      ctx.w.addInventoryProduct();
      const after = (ctx.dt().inventory || []).length;
      if (after !== before) return { reject: false, note: `edge product accepted (mode ${mode})` };
      return { reject: true };
    }
  },
  {
    name: 'addProductDuplicateBarcode', weight: 3, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.w.nav('inventory');
      const before = (ctx.dt().inventory || []).length;
      const bc = '7' + String(Date.now()).slice(-10);
      ctx.setVal('#ifName', 'منتج مكرر أ');
      ctx.setVal('#ifSku', 'DPA' + bc.slice(-6));
      ctx.setVal('#ifBarcode', bc);
      ctx.setVal('#ifQty', '5'); ctx.setVal('#ifReorder', '1');
      ctx.setVal('#ifCost', '3'); ctx.setVal('#ifPrice', '8');
      ctx.w.addInventoryProduct();
      const mid = (ctx.dt().inventory || []).length;
      if (mid !== before + 1) return { ok: false, note: 'first duplicate-product insert failed' };
      ctx.setVal('#ifName', 'منتج مكرر ب');
      ctx.setVal('#ifSku', 'DPB' + bc.slice(-6));
      ctx.setVal('#ifBarcode', bc);
      ctx.w.addInventoryProduct();
      const after = (ctx.dt().inventory || []).length;
      if (after !== mid) return { reject: false, note: `duplicate barcode accepted: ${mid}→${after}` };
      return { reject: true };
    }
  },
  {
    name: 'editProduct', weight: 4, groups: ['business', 'advanced'],
    run(ctx) {
      const p = ctx.ensureProduct();
      ctx.w.nav('inventory');
      ctx.w.editInventoryProduct(p.id);
      const form = ctx.$('#inventoryEditForm');
      if (!form) return { ok: false, note: 'edit form missing' };
      const newName = 'معدَّل ' + int(ctx.rng, 100, 999);
      form.elements['name'].value = newName;
      form.dispatchEvent(new ctx.w.Event('submit', { bubbles: true, cancelable: true }));
      const after = ctx.dt().inventory.find((x) => x.id === p.id);
      if (!after || after.name !== newName) return { ok: false, note: 'edit not applied' };
      return { ok: true };
    }
  },
  {
    name: 'recordMovement', weight: 4, groups: ['business', 'advanced'],
    run(ctx) {
      const p = ctx.ensureProduct();
      ctx.w.nav('inventory');
      const type = ctx.$('#imType'), dir = ctx.$('#imDirection');
      if (!type || !dir) return { ok: true, note: 'movement form not rendered' };
      const validQty = chance(ctx.rng, 0.7);
      const typeVals = Array.from(type.options).map((o) => o.value);
      // valid movements must add stock (purchase/adjustment+); sale/damage subtract
      // and would legitimately be rejected when they exceed available stock
      type.value = validQty
        ? (typeVals.includes('purchase') ? 'purchase' : 'adjustment')
        : pick(ctx.rng, typeVals.length ? typeVals : ['adjustment']);
      const dirVals = Array.from(dir.options).map((o) => o.value);
      dir.value = validQty ? (dirVals.includes('plus') ? 'plus' : dirVals[0])
        : (dirVals.includes('minus') ? 'minus' : dirVals[dirVals.length - 1]);
      // number input: garbage silently becomes '' → app reads Number('')=0 → rejected
      const qty = pick(ctx.rng, validQty ? DATA.QTY_OK : ['0', '-3']);
      ctx.setVal('#imQty', qty);
      ctx.tryVal('#imNote', pick(ctx.rng, DATA.STOCK_NOTES));
      const beforeMoves = (ctx.dt().inventoryMovements || []).length;
      const beforeQty = Number(p.qty) || 0;
      ctx.w.recordInventoryMovement(p.id); // reads the inline form immediately
      const afterP = ctx.dt().inventory.find((x) => x.id === p.id);
      const afterMoves = (ctx.dt().inventoryMovements || []).length;
      if (afterP && !Number.isFinite(Number(afterP.qty))) return { ok: false, note: 'qty NaN after movement' };
      if (afterMoves < beforeMoves) return { ok: false, note: 'movements shrank' };
      const shouldApply = Number(qty) > 0;
      if (shouldApply && afterMoves === beforeMoves) return { ok: false, note: `valid movement not recorded (qty ${qty})` };
      if (!shouldApply && afterMoves !== beforeMoves) return { reject: false, note: `invalid movement accepted (${qty})` };
      if (shouldApply && !Number.isFinite(beforeQty)) return { ok: false, note: 'qty already NaN' };
      return shouldApply ? { ok: true } : { reject: true };
    }
  },
  {
    name: 'archiveToggle', weight: 3, groups: ['business', 'advanced'],
    run(ctx) {
      const p = ctx.ensureProduct();
      ctx.w.nav('inventory');
      const before = !!p.archived;
      ctx.w.archiveInventoryProduct(p.id);
      const after = ctx.dt().inventory.find((x) => x.id === p.id);
      if (!after || !!after.archived === before) return { ok: false, note: 'archive toggle no-op' };
      ctx.w.archiveInventoryProduct(p.id); // restore
      return { ok: true };
    }
  },
  {
    name: 'barcodeLookup', weight: 4, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.w.nav('inventory');
      const input = ctx.$('#invBarcodeScan');
      if (!input) return { ok: true, note: 'barcode input missing' };
      const d = ctx.dt();
      const known = (d.inventory || [])[0];
      const code = known && chance(ctx.rng, 0.6) ? String(known.barcode || '') : pick(ctx.rng, ['0000000000000', '999', '<b>1</b>', '']);
      if (!code && !chance(ctx.rng, 0.5)) return { ok: true, note: 'skip empty code' };
      input.value = code;
      ctx.w.inventoryBarcodeLookup();
      const box = ctx.$('#inventoryBarcodeResult');
      if (!box) return { ok: false, note: 'lookup result box missing' };
      if (code && !box.innerHTML) return { ok: false, note: 'lookup produced no output for ' + code };
      return { ok: true };
    }
  },

  /* ---- POS (business / advanced) ---- */
  {
    name: 'posAddToCart', weight: 6, groups: ['business', 'advanced'],
    run(ctx) {
      const p = ctx.ensureProduct();
      ctx.w.nav('pos');
      const sel = ctx.$('#posProduct');
      if (!sel || !Array.from(sel.options).some((o) => o.value === String(p.id))) {
        return { ok: true, note: 'product not in POS select' };
      }
      sel.value = String(p.id);
      const qty = pick(ctx.rng, chance(ctx.rng, 0.25) ? DATA.QTY_EDGE : ['1', '2']);
      ctx.setVal('#posAddQty', qty);
      const hadLine = (ctx.dt().posCart || []).some((l) => String(l.productId) === String(p.id));
      const cartBefore = (ctx.dt().posCart || []).length;
      ctx.w.posAddItem();
      const cart = ctx.dt().posCart || [];
      const line = cart.find((l) => String(l.productId) === String(p.id));
      const readback = ctx.$('#posAddQty').value;
      const shouldAdd = !hadLine && Number(readback) > 0 && Number(readback) <= Number(p.qty || 0);
      if (shouldAdd && cart.length !== cartBefore + 1) return { reject: false, note: `valid posAddItem did not add (qty ${readback}, stock ${p.qty})` };
      if (!hadLine && !(Number(readback) > 0) && line) return { reject: false, note: `invalid qty ${readback} added to cart` };
      return { ok: true };
    }
  },
  {
    name: 'posQtyChange', weight: 3, groups: ['business', 'advanced'],
    run(ctx) {
      const cart = ctx.dt().posCart || [];
      if (!cart.length) return { ok: true, note: 'empty cart' };
      ctx.w.nav('pos');
      const line = cart[0];
      ctx.w.posChangeQty(line.productId, chance(ctx.rng, 0.5) ? 1 : -1);
      const all = ctx.dt().posCart || [];
      if (all.some((l) => !(Number(l.qty) > 0))) return { ok: false, note: 'non-positive cart qty' };
      if (all.some((l) => !Number.isFinite(Number(l.qty)))) return { ok: false, note: 'cart qty NaN' };
      return { ok: true };
    }
  },
  {
    name: 'posCheckout', weight: 6, groups: ['business', 'advanced'],
    run(ctx) {
      const p = ctx.ensureProduct();
      ctx.w.nav('pos');
      // start from an empty cart: earlier steps may have archived a product or
      // lowered its stock, which would (correctly) make the sale fail
      for (const l of [...(ctx.dt().posCart || [])]) ctx.w.posRemoveItem(l.productId);
      const sel = ctx.$('#posProduct');
      if (!sel || !Array.from(sel.options).some((o) => o.value === String(p.id))) return { ok: true, note: 'no pos select' };
      sel.value = String(p.id);
      ctx.setVal('#posAddQty', '1');
      ctx.w.posAddItem();
      const salesBefore = (ctx.dt().posSales || []).length;
      const qtyBefore = Number(ctx.dt().inventory.find((x) => x.id === p.id).qty) || 0;
      const valid = chance(ctx.rng, 0.7);
      ctx.tryVal('#posDiscount', valid ? pick(ctx.rng, ['0', '10', '50']) : pick(ctx.rng, ['101', 'abc']));
      ctx.tryVal('#posTax', valid ? pick(ctx.rng, ['0', '15']) : 'abc');
      const m = ctx.$('#posMethod');
      if (m) m.value = pick(ctx.rng, DATA.PAY_METHODS);
      const recv = ctx.$('#posReceived');
      if (recv) recv.value = '999999';
      // Mirror the app's money math: a big discount on a tiny price (0.01 × 50%)
      // rounds the total to 0 and the app CORRECTLY rejects the sale.
      const r2 = (x) => Math.round((Number(x) + Number.EPSILON) * 100) / 100;
      const sub = r2((Number(p.price) || 0) * 1);
      const dsc = Number(ctx.$('#posDiscount') ? ctx.$('#posDiscount').value : 0);
      const tx = Number(ctx.$('#posTax') ? ctx.$('#posTax').value : 0);
      const discAmt = r2(sub * dsc / 100);
      const taxVal = r2((sub - discAmt) * tx / 100);
      const expectedTotal = r2(sub - discAmt + taxVal);
      // Expectations derive from the ACTUAL DOM values: jsdom sanitizes 'abc' to ''
      // on number inputs (reads as 0), so a "bad" attempt can become a valid sale.
      const expectSale = expectedTotal > 0 && dsc >= 0 && dsc <= 100 && tx >= 0 && tx <= 100;
      ctx.w.posCompleteSale();
      const salesAfter = (ctx.dt().posSales || []).length;
      const cartAfter = (ctx.dt().posCart || []).length;
      if (salesAfter === salesBefore + 1) {
        if (!expectSale) return { reject: false, note: `sale succeeded despite expected total ${expectedTotal} (price ${p.price}, disc ${dsc}, tax ${tx})` };
        if (cartAfter !== 0) return { ok: false, note: 'cart not cleared after sale' };
        const qtyAfter = Number(ctx.dt().inventory.find((x) => x.id === p.id).qty);
        if (!Number.isFinite(qtyAfter)) return { ok: false, note: 'stock NaN' };
        if (!(qtyAfter < qtyBefore)) return { ok: false, note: 'stock not decremented' };
        return { ok: true };
      }
      // rejected — state must stay clean
      if ((ctx.dt().posCart || []).some((l) => !(Number(l.qty) > 0))) return { reject: false, note: 'cart corrupted on reject' };
      if (expectSale && salesAfter !== salesBefore + 1) {
        const g = (s) => { const el = ctx.$(s); return el ? el.value : null; };
        return {
          reject: false,
          note: 'valid checkout rejected [' + JSON.stringify({
            discount: g('#posDiscount'), tax: g('#posTax'), method: g('#posMethod'),
            received: g('#posReceived'), sel: g('#posProduct'), addQty: g('#posAddQty'),
            cart: (ctx.dt().posCart || []).map((l) => ({ id: String(l.productId), qty: l.qty })),
            product: { id: String(p.id), price: p.price, qty: p.qty, archived: !!p.archived },
            sales: (ctx.dt().posSales || []).length
          }) + ']'
        };
      }
      return { reject: true };
    }
  },
  {
    name: 'posQuickSale', weight: 3, groups: ['business', 'advanced'],
    run(ctx) {
      // primary flow: open from the inventory page (POS form renders only in modal)
      ctx.w.nav('inventory');
      ctx.w.openQuickSale();
      const m = ctx.$('#posQuickModal');
      if (!m || m.hidden) return { ok: false, note: 'quick sale modal did not open' };
      ctx.w.refreshQuickSale();
      const dupAfterRender = ctx.dupPosIds();
      if (dupAfterRender.length) return { ok: false, note: 'duplicate POS ids while quick sale open: ' + dupAfterRender.join(',') };
      ctx.w.closeQuickSale();
      if (ctx.$('#posQuickModal')) return { ok: false, note: 'quick sale modal did not close (still in DOM)' };
      // regression probe: opening from the POS page itself must not duplicate the form
      ctx.w.nav('pos');
      ctx.w.openQuickSale();
      const m2 = ctx.$('#posQuickModal');
      if (m2 && !m2.hidden) return { ok: false, note: 'quick modal duplicates the active POS page' };
      return { ok: true };
    }
  },

  /* ---- staff / attendance / payroll (business / advanced) ---- */
  {
    name: 'addStaff', weight: 4, groups: ['business', 'advanced'],
    run(ctx) {
      const before = (ctx.dt().staff || []).length;
      ctx.w.nav('staff');
      openAdd(ctx);
      const salary = pick(ctx.rng, chance(ctx.rng, 0.25) ? ['0', '-5', 'abc'] : ['1000', '4500.5', '250']);
      ctx.setVal('#sn', pick(ctx.rng, DATA.NAMES_ALL));
      ctx.setVal('#ss', salary);
      ctx.tryVal('#sr', pick(ctx.rng, DATA.ROLES));
      ctx.w.addS();
      const after = (ctx.dt().staff || []).length;
      const shouldAccept = Number(salary) > 0;
      if (shouldAccept && after !== before + 1) return { ok: false, note: `staff ${before}→${after}` };
      if (!shouldAccept && after !== before) return { reject: false, note: `bad staff accepted (${salary})` };
      return shouldAccept ? { ok: true } : { reject: true };
    }
  },
  {
    name: 'delStaff', weight: 2, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.ensureStaff();
      const list = ctx.dt().staff;
      if (!list.length) return { ok: false, note: 'staff insert failed before delete' };
      ctx.w.nav('staff');
      ctx.w.delS(list[list.length - 1].id);
      if ((ctx.dt().staff || []).length !== list.length - 1) return { ok: false, note: 'delS did not remove' };
      return { ok: true };
    }
  },
  {
    name: 'assignAttendance', weight: 4, groups: ['business', 'advanced'],
    run(ctx) {
      const s = ctx.ensureStaff();
      ctx.w.nav('att');
      const sel = ctx.$('#as');
      if (!sel) return { ok: true, note: 'attendance form not rendered' };
      sel.value = String(s.id);
      const valid = chance(ctx.rng, 0.7);
      const hours = valid ? pick(ctx.rng, ['8', '4.5', '1']) : pick(ctx.rng, ['0', '25', '-1', 'abc']);
      const date = valid ? pick(ctx.rng, datePool().slice(0, 3)) : pick(ctx.rng, DATA.DATES_EDGE);
      ctx.setVal('#ah', hours);
      ctx.setVal('#adate', date);
      const before = (ctx.dt().att || []).length;
      ctx.w.addA();
      const after = (ctx.dt().att || []).length;
      if (valid && after !== before + 1) return { ok: false, note: `att ${before}→${after} (h ${hours}, d ${date})` };
      if (!valid && after !== before) return { reject: false, note: `bad attendance accepted (h ${hours}, d ${date})` };
      return valid ? { ok: true } : { reject: true };
    }
  },
  {
    name: 'legacyAttendanceDate', weight: 2, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.w.nav('att');
      const input = ctx.$('#attLegacyDate0');
      if (!input) return { ok: true, note: 'no legacy rows' };
      const valid = chance(ctx.rng, 0.6);
      input.value = valid ? pick(ctx.rng, datePool()) : pick(ctx.rng, DATA.DATES_EDGE);
      const before = JSON.stringify((ctx.dt().att || []).map((a) => a.date));
      ctx.w.assignAttendanceDate(0);
      const after = JSON.stringify((ctx.dt().att || []).map((a) => a.date));
      if (!valid && after !== before) return { reject: false, note: 'bad legacy date applied' };
      return { ok: true };
    }
  },
  {
    name: 'payrollSettings', weight: 4, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.w.nav('payroll');
      const h = ctx.$('#payDailyHours');
      if (!h) return { ok: true, note: 'payroll form missing' };
      const valid = chance(ctx.rng, 0.75);
      ctx.setVal('#payDailyHours', valid ? pick(ctx.rng, ['8', '7.5']) : pick(ctx.rng, ['0', '-1', 'abc']));
      ctx.setVal('#payOvertimeRate', pick(ctx.rng, valid ? ['1.5', '2', '0'] : ['-5', 'xyz']));
      ctx.setVal('#payWorkDays', pick(ctx.rng, valid ? ['6', '5', '0'] : ['-2', 'abc']));
      ctx.w.savePayrollSettings();
      ctx.w.togglePayrollShortage();
      return { ok: true };
    }
  },
  {
    name: 'payrollMonth', weight: 2, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.w.nav('payroll');
      const good = pick(ctx.rng, ['2026-01', '2025-12', '2026-12']);
      ctx.w.setPayrollMonth(good);
      if (ctx.dt().payrollMonth !== good) return { ok: false, note: 'valid payroll month rejected' };
      const bad = pick(ctx.rng, ['2026-13', 'abc', '2026/05', '']);
      ctx.w.setPayrollMonth(bad);
      if (ctx.dt().payrollMonth !== good) return { reject: false, note: 'bad payroll month accepted: ' + bad };
      ctx.clearToast(); // the intentional bad-month rejection toast is expected
      return { ok: true };
    }
  },

  /* ---- VAT (business / advanced) ---- */
  {
    name: 'vatChange', weight: 3, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.w.nav('tax');
      const input = ctx.$('#main input[type=number]');
      if (!input) return { ok: true, note: 'vat input missing' };
      input.value = pick(ctx.rng, ['15', '0', '50', '-3', '200', 'abc']);
      input.dispatchEvent(new ctx.w.Event('change', { bubbles: true }));
      const v = ctx.dt().vat;
      if (v != null && !Number.isFinite(Number(v))) return { ok: false, note: 'vat NaN: ' + v };
      return { ok: true };
    }
  },

  /* ---- investments ('inv') ---- */
  {
    name: 'addInvestment', weight: 3, groups: ['business', 'advanced'],
    run(ctx) {
      const before = (ctx.dt().inv || []).length;
      ctx.w.nav('inv');
      openAdd(ctx);
      const nameEl = ctx.$('#ic'), amtEl = ctx.$('#ia');
      if (!nameEl || !amtEl) return { ok: true, note: 'investment form missing' };
      nameEl.value = pick(ctx.rng, DATA.NAMES_ALL);
      amtEl.value = pick(ctx.rng, chance(ctx.rng, 0.3) ? DATA.AMOUNTS_EDGE : DATA.AMOUNTS_OK);
      const amount = amtEl.value; // number inputs drop non-numeric strings
      ctx.w.addI();
      const after = (ctx.dt().inv || []).length;
      const shouldAccept = Number(amount) > 0;
      if (shouldAccept && after !== before + 1) return { ok: false, note: `inv ${before}→${after}` };
      if (!shouldAccept && after !== before) return { reject: false, note: `bad investment accepted (${amount})` };
      if (after > before) {
        const item = ctx.dt().inv[ctx.dt().inv.length - 1];
        ctx.w.payI(item.id);
        ctx.w.nav('inv');
        ctx.w.delI(item.id);
        if ((ctx.dt().inv || []).length !== before) return { ok: false, note: 'delI failed' };
        return { ok: true };
      }
      return shouldAccept ? { ok: true } : { reject: true };
    }
  },

  /* ---- leave (advanced) ---- */
  {
    name: 'addLeaveValid', weight: 4, groups: ['advanced'],
    run(ctx) {
      const s = ctx.ensureStaff();
      ctx.w.nav('leave');
      const emp = ctx.$('#leaveEmp');
      if (!emp) return { ok: true, note: 'leave form missing' };
      emp.value = String(s.id);
      const d = datePool();
      const start = d[0], end = d[1] < d[0] ? d[0] : d[1];
      ctx.setVal('#leaveStart', start);
      ctx.setVal('#leaveEnd', end);
      const before = (ctx.dt().leave || []).length;
      ctx.w.addLeave();
      const after = (ctx.dt().leave || []).length;
      if (after !== before + 1) return { ok: false, note: `leave ${before}→${after}` };
      const item = ctx.dt().leave[ctx.dt().leave.length - 1];
      const status = chance(ctx.rng, 0.5) ? 'approved' : 'rejected';
      ctx.w.setLeave(item.id, status);
      const upd = ctx.dt().leave.find((x) => x.id === item.id);
      if (!upd || upd.status !== status) return { ok: false, note: 'setLeave did not apply status' };
      return { ok: true };
    }
  },
  {
    name: 'addLeaveInvalid', weight: 3, groups: ['advanced'],
    run(ctx) {
      const s = ctx.ensureStaff();
      ctx.w.nav('leave');
      const emp = ctx.$('#leaveEmp');
      if (!emp) return { ok: true, note: 'leave form missing' };
      emp.value = String(s.id);
      const mode = int(ctx.rng, 0, 2);
      if (mode === 0) { ctx.setVal('#leaveStart', '2026-05-10'); ctx.setVal('#leaveEnd', '2026-05-01'); }
      else if (mode === 1) { ctx.setVal('#leaveStart', ''); ctx.setVal('#leaveEnd', ''); }
      else { ctx.setVal('#leaveStart', 'bad-date'); ctx.setVal('#leaveEnd', 'worse'); }
      const before = (ctx.dt().leave || []).length;
      ctx.w.addLeave();
      const after = (ctx.dt().leave || []).length;
      if (after !== before) return { reject: false, note: `invalid leave accepted (${mode})` };
      ctx.w.setLeave('no-such-leave', 'approved'); // must be a safe no-op
      return { reject: true };
    }
  },

  /* ---- recurring (advanced) ---- */
  {
    name: 'recurringAdd', weight: 4, groups: ['advanced'],
    run(ctx) {
      ctx.w.nav('recurring');
      openAdd(ctx);
      const a = ctx.$('#ra'), st = ctx.$('#rs');
      if (!a || !st) return { ok: true, note: 'recurring form missing' };
      const valid = chance(ctx.rng, 0.75);
      a.value = valid ? pick(ctx.rng, DATA.AMOUNTS_OK) : pick(ctx.rng, DATA.AMOUNTS_EDGE);
      const amount = a.value; // number inputs drop non-numeric strings
      ctx.tryVal('#rn', pick(ctx.rng, DATA.NAMES_ALL));
      st.value = datePool()[0];
      ctx.tryVal('#re', chance(ctx.rng, 0.4) ? datePool()[4] : '');
      const f = ctx.$('#rf');
      if (f && f.options.length) {
        const okF = DATA.FREQUENCIES.filter((x) => Array.from(f.options).some((o) => o.value === x));
        f.value = pick(ctx.rng, okF.length ? okF : [f.options[0].value]);
      }
      const ty = ctx.$('#rt'); if (ty && ty.options.length) ty.value = ty.options[0].value;
      const c = ctx.$('#rc'); if (c && c.options.length) c.value = c.options[0].value;
      const before = (ctx.dt().recurring || []).length;
      ctx.w.addRecurring();
      const after = (ctx.dt().recurring || []).length;
      const shouldAccept = Number(amount) > 0;
      if (shouldAccept && after !== before + 1) return { ok: false, note: `recurring ${before}→${after}` };
      if (!shouldAccept && after !== before) return { reject: false, note: `bad recurring accepted (${amount})` };
      return shouldAccept ? { ok: true } : { reject: true };
    }
  },
  {
    name: 'recurringToggleDelete', weight: 3, groups: ['advanced'],
    run(ctx) {
      if (!(ctx.dt().recurring || []).length) {
        ctx.w.nav('recurring'); openAdd(ctx);
        if (ctx.$('#ra')) {
          ctx.setVal('#ra', '30'); ctx.setVal('#rn', 'متكرر تجريبي');
          ctx.setVal('#rs', datePool()[0]);
          ctx.w.addRecurring();
        }
      }
      const list = ctx.dt().recurring || [];
      if (!list.length) return { ok: true, note: 'no recurring after insert attempt' };
      const r = list[0];
      const wasActive = r.active; // snapshot: r is a live state reference
      ctx.w.nav('recurring');
      ctx.w.toggleRecurring(r.id);
      const afterT = (ctx.dt().recurring || []).find((x) => x.id === r.id);
      if (!afterT || afterT.active === wasActive) return { ok: false, note: 'toggleRecurring no-op' };
      ctx.w.processRecurring();
      ctx.w.deleteRecurring(r.id);
      if ((ctx.dt().recurring || []).some((x) => x.id === r.id)) return { ok: false, note: 'deleteRecurring failed' };
      return { ok: true };
    }
  },

  /* ---- backup / csv / notifications ---- */
  {
    name: 'backupDownload', weight: 2, groups: GROUPS,
    run(ctx) { ctx.w.downloadBackup(); return { ok: true }; }
  },
  {
    name: 'csvExport', weight: 2, groups: GROUPS,
    run(ctx) { ctx.w.csv(); return { ok: true }; }
  },
  {
    name: 'notificationToggle', weight: 2, groups: GROUPS,
    run(ctx) {
      ctx.w.nav('set');
      const prefs = ctx.w.notificationPrefs();
      const key = Object.keys(prefs)[0];
      if (!key) return { ok: true, note: 'no notif prefs' };
      const before = prefs[key];
      ctx.w.toggleNotificationPref(key);
      const after = ctx.w.notificationPrefs()[key];
      if (after === before) return { ok: false, note: 'notif pref toggle no-op' };
      ctx.w.toggleNotificationPref(key); // restore
      return { ok: true };
    }
  },
  {
    name: 'testNotification', weight: 1, groups: GROUPS,
    run(ctx) { ctx.w.testNotification(); return { ok: true }; }
  },

  /* ---- cross-cutting ---- */
  {
    name: 'toggleLang', weight: 3, groups: GROUPS,
    run(ctx) { ctx.H.tl(); return { ok: true }; }
  },
  {
    name: 'toggleTheme', weight: 2, groups: GROUPS,
    run(ctx) { ctx.H.tth(); return { ok: true }; }
  },
  {
    name: 'relogin', weight: 1, groups: GROUPS,
    async run(ctx) {
      ctx.w.logout();
      if (ctx.$('#land').hidden) return { ok: false, note: 'logout did not show landing' };
      ctx.w.auth('login');
      ctx.setVal('#em', ctx.creds.em);
      ctx.setVal('#pw', ctx.creds.pw);
      await ctx.w.sub();
      if (ctx.$('#app').hidden) {
        let diag = '';
        try { diag = ' busy=' + !!ctx.w.__subBusy + ' em=' + JSON.stringify(ctx.$('#em')?.value || '') + ' pwLen=' + (ctx.$('#pw')?.value || '').length + ' users=' + Object.keys(ctx.H.S.users || {}).length + ' hasUser=' + !!ctx.H.S.users?.[ctx.creds.em] + ' toast=' + JSON.stringify((ctx.$('#toast')?.textContent || '').slice(0, 70)); } catch (e) { diag = ' diagErr=' + e.message; }
        return { ok: false, note: 'relogin did not open app' + diag };
      }
      ctx.w.setSec(ctx.group);
      return { ok: true };
    }
  },
  {
    name: 'switchSecProbe', weight: 1, groups: ['advanced'],
    run(ctx) {
      const other = pick(ctx.rng, ['personal', 'business']);
      ctx.w.setSec(other);
      ctx.w.nav(pick(ctx.rng, ctx.H.SEC[other]));
      ctx.w.setSec('advanced');
      ctx.w.nav('dash');
      return { ok: true };
    }
  },
  {
    name: 'cameraToastProbe', weight: 1, groups: ['business', 'advanced'],
    run(ctx) {
      ctx.w.nav('inventory');
      ctx.w.startInventoryBarcodeCamera(); // no mediaDevices → precise toast, never throws
      const modal = ctx.$('.inventory-scan-modal');
      if (modal) modal.remove();
      return { ok: true };
    }
  },
  {
    name: 'searchHostile', weight: 2, groups: GROUPS,
    run(ctx) {
      ctx.w.nav(pick(ctx.rng, ctx.H.SEC[ctx.group]));
      const s = ctx.$('#sectionSearch');
      if (!s) return { ok: true, note: 'no search here' };
      s.value = pick(ctx.rng, ['<script>alert(1)</script>', '")}(,.*+?', '\\', '‮', 'a'.repeat(500)]);
      ctx.w.filterSectionItems();
      s.value = '';
      ctx.w.filterSectionItems();
      return { ok: true };
    }
  }
];

const ACTIONS_BY_GROUP = {};
for (const g of GROUPS) ACTIONS_BY_GROUP[g] = ACTIONS.filter((a) => a.groups.includes(g));

// Weighted picker (weights are relative frequencies).
const WEIGHTED = {};
for (const g of GROUPS) {
  const pool = ACTIONS_BY_GROUP[g];
  const total = pool.reduce((s, a) => s + a.weight, 0);
  WEIGHTED[g] = { pool, total };
}
function pickAction(rng, group, last) {
  const { pool, total } = WEIGHTED[group];
  let r = rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= pool[i].weight;
    if (r <= 0) {
      if (pool[i].name === last && pool.length > 1) return pickAction(rng, group, null); // avoid immediate repeat
      return pool[i];
    }
  }
  return pool[pool.length - 1];
}

/* ------------------------------ INVARIANTS -------------------------------- */

function walkFinite(value, trail, out) {
  if (typeof value === 'number' && !Number.isFinite(value)) { out.push(trail + ' = ' + value); return; }
  if (value && typeof value === 'object') {
    if (Array.isArray(value)) value.forEach((v, i) => walkFinite(v, trail + '[' + i + ']', out));
    else Object.keys(value).forEach((k) => walkFinite(value[k], trail + '.' + k, out));
  }
}
function checkInvariants(ctx) {
  const { w, H, $ } = ctx;
  const bad = [];
  // 1. uncaught page errors (only new ones)
  if (ctx.errorMark != null && ctx.pageErrors.length > ctx.errorMark) {
    bad.push('uncaught: ' + ctx.pageErrors[ctx.pageErrors.length - 1].split('\n')[0]);
    ctx.errorMark = ctx.pageErrors.length;
  }
  // 2. active section renders a non-empty main
  const cur = H.cur;
  let actualSec = null;
  try { actualSec = H.sec; } catch (e) { actualSec = ctx.group; }
  const allowed = [...(H.SEC[actualSec || ctx.group] || []), 'set'];
  if (cur && allowed.includes(cur) && cur !== 'set') {
    const main = $('#main');
    if (!main) bad.push('missing #main on section ' + cur);
    else if (!main.innerHTML.trim()) bad.push('empty #main on section ' + cur);
  }
  // 3. helper leaks in rendered markup
  const main = $('#main');
  if (main) {
    const html = main.innerHTML;
    if (html.includes('jid(') || html.includes('jq(')) bad.push('helper leak jid(/jq( in #main');
  }
  // 4. duplicate element ids
  const seen = {};
  const dupes = [];
  for (const el of w.document.querySelectorAll('[id]')) {
    if (seen[el.id]) dupes.push(el.id); else seen[el.id] = 1;
  }
  if (dupes.length) bad.push('duplicate ids: ' + [...new Set(dupes)].slice(0, 5).join(','));
  // 5. state must only contain finite numbers
  const nonFinite = [];
  try { walkFinite(H.Dt(), 'data', nonFinite); } catch (e) { bad.push('state walk failed: ' + e.message); }
  if (nonFinite.length) bad.push('non-finite state: ' + nonFinite.slice(0, 3).join('; '));
  // 6. account record must survive every step
  try {
    if (!H.S.users || !H.S.users[ctx.creds.em]) bad.push('account record vanished (users=' + Object.keys(H.S.users || {}).length + ', sess=' + JSON.stringify(H.S.sess) + ')');
  } catch (e) { bad.push('account check failed: ' + e.message); }
  return bad;
}

/* --------------------------- SCENARIO RUNNER ------------------------------ */

function normalizeSig(msg) {
  return String(msg)
    .replace(/\d+/g, '#')
    .replace(/'[^']*'/g, "'#'")
    .slice(0, 160);
}

async function runScenario(session, group, index, baseSeed, verbose) {
  const seed = scenarioSeed(baseSeed, group, index);
  const rng = mulberry32(seed);
  const ctx = makeCtx(session, group, rng, index, seed);
  ctx.pageErrors = session.pageErrors;
  ctx.errorMark = session.pageErrors.length;

  const { w, H, $ } = session;

  // --- prep: clean slate ---
  try { if (w.toast && w.toast.i) clearTimeout(w.toast.i); } catch (e) {}
  try { if (H.gt) clearInterval(H.gt); } catch (e) {}
  w.posCheckoutBusy = false;
  try { w.posQuickMode = false; } catch (e) {}
  for (const sel of ['.inventory-scan-modal', '#inventoryEditModal', '#posQuickModal', '#sectionAddModal']) {
    w.document.querySelectorAll(sel).forEach((el) => el.remove());
  }
  w.document.body.classList.remove('pos-quick-open');
  ctx.clearToast();
  try { if (H.S.p.lang !== 'ar') H.tl(); } catch (e) {}
  try { if (w.document.documentElement.dataset.theme !== 'dark') H.tth(); } catch (e) {}
  try {
    if (!H.S.sess && w.auth && w.sub) {
      w.auth('login');
      session.setVal('#em', ctx.creds.em);
      session.setVal('#pw', ctx.creds.pw);
      await w.sub();
    }
  } catch (e) { ctx.fail('harness', 'ensureSession', e.stack || e.message); }
  try { w.setSec(group); } catch (e) { ctx.fail('harness', 'setSec', e.stack || e.message); }
  try { w.reset(); } catch (e) { ctx.fail('harness', 'reset', e.stack || e.message); }
  // Business/advanced need the enhanced inventory forms (POS select, product
  // form) — enable the foundation once per scenario, AFTER the data reset.
  if (group !== 'personal') {
    try {
      w.nav('inventory');
      if (H.Dt().inventoryFoundationEnabled !== true) w.toggleInventoryFoundation();
    } catch (e) { ctx.fail('harness', 'enableFoundation', e.stack || e.message); }
  }

  // --- steps ---
  const stepCount = int(rng, 6, 13);
  const blueprint = [];
  let lastAction = null;
  for (let s = 0; s < stepCount; s++) {
    const action = pickAction(rng, group, lastAction);
    lastAction = action.name;
    blueprint.push(action.name);
    ctx.steps = s + 1;
    ctx.clearToast();
    const errMark = session.pageErrors.length;
    try {
      const res = await action.run(ctx);
      if (res && res.ok === false) ctx.fail('postcondition', action.name, res.note || 'expected success');
      if (res && res.reject === false) ctx.fail('validation', action.name, res.note || 'invalid input accepted');
      if (res && res.ok === true && ctx.toastBad()) ctx.fail('validation', action.name, 'unexpected rejection toast after valid input');
    } catch (e) {
      ctx.fail('exception', action.name, (e && e.stack) || e);
    }
    if (session.pageErrors.length > errMark) {
      ctx.fail('pageError', action.name, session.pageErrors[session.pageErrors.length - 1].split('\n')[0]);
      ctx.errorMark = session.pageErrors.length;
    }
    for (const v of checkInvariants(ctx)) ctx.fail('invariant', action.name, v);
    if (verbose) console.log(`    [${group}:${index}] step ${ctx.steps} ${action.name} ${ctx.failures.length ? 'FAIL' : 'ok'}`);
    if (ctx.failures.length >= 3) break; // stop cascades
  }

  // --- hygiene ---
  try { if (H.gt) clearInterval(H.gt); } catch (e) {}
  w.posCheckoutBusy = false;
  try { w.posQuickMode = false; } catch (e) {}
  for (const sel of ['.inventory-scan-modal', '#inventoryEditModal', '#posQuickModal', '#sectionAddModal']) {
    w.document.querySelectorAll(sel).forEach((el) => el.remove());
  }

  return { group, index, seed, blueprint, failures: ctx.failures, steps: ctx.steps };
}

/* -------------------------------- REPORT --------------------------------- */

function writeReport(results, meta) {
  const lines = [];
  const totalFail = results.filter((r) => r.failures.length).length;
  lines.push('# XAMİY Workflow Scenario Report');
  lines.push('');
  lines.push(`- Generated: ${new Date().toISOString()}`);
  lines.push(`- Seed: \`${meta.seed}\` — deterministic replay: \`node tests/workflow-scenarios.js --only <group>:<index>\``);
  lines.push(`- Scenarios: **${results.length}** total (${meta.counts.personal} personal · ${meta.counts.business} business · ${meta.counts.advanced} advanced)`);
  lines.push(`- Steps executed: **${results.reduce((s, r) => s + r.steps, 0)}**`);
  lines.push(`- Runtime: ${(meta.runtimeMs / 1000).toFixed(1)}s`);
  lines.push(`- Result: **${totalFail === 0 ? 'ALL PASSED' : totalFail + ' scenario(s) failed'}**`);
  lines.push('');
  lines.push('## Summary by group');
  lines.push('');
  lines.push('| Group | Scenarios | Steps | Passed | Failed |');
  lines.push('|-------|-----------|-------|--------|--------|');
  for (const g of GROUPS) {
    const rs = results.filter((r) => r.group === g);
    if (!rs.length) continue;
    const f = rs.filter((r) => r.failures.length).length;
    lines.push(`| ${g} | ${rs.length} | ${rs.reduce((s, r) => s + r.steps, 0)} | ${rs.length - f} | ${f} |`);
  }
  lines.push('');
  const sigs = new Map();
  for (const r of results) {
    for (const f of r.failures) {
      const sig = `${f.kind} :: ${f.action} :: ${normalizeSig(f.message)}`;
      if (!sigs.has(sig)) sigs.set(sig, { count: 0, groups: new Set(), example: null });
      const e = sigs.get(sig);
      e.count++;
      e.groups.add(r.group);
      if (!e.example) e.example = { group: r.group, index: r.index, seed: r.seed, step: f.step, action: f.action, message: f.message };
    }
  }
  lines.push('## Discovered issues');
  lines.push('');
  if (!sigs.size) {
    lines.push('_No crashes, state corruption, silent-validation failures or DOM inconsistencies were discovered._');
  } else {
    const sorted = [...sigs.entries()].sort((a, b) => b[1].count - a[1].count);
    let n = 0;
    for (const [sig, e] of sorted) {
      n++;
      lines.push(`### ${n}. (${e.count}×) \`${sig}\``);
      lines.push('');
      lines.push(`- Groups: ${[...e.groups].join(', ')}`);
      lines.push(`- Repro: \`node tests/workflow-scenarios.js --only ${e.example.group}:${e.example.index} --verbose\` (seed ${e.example.seed}, step ${e.example.step}, action \`${e.example.action}\`)`);
      lines.push(`- Message: \`${String(e.example.message).replace(/`/g, "'").slice(0, 300)}\``);
      lines.push('');
    }
  }
  lines.push('## Data pools used by the generators');
  lines.push('');
  lines.push(`- Person/company names: ${DATA.NAMES_ALL.length} variants (Arabic, English, emoji, HTML-injection, quotes, 180-char, numeric)`);
  lines.push(`- Amounts: ${DATA.AMOUNTS_OK.length} valid + ${DATA.AMOUNTS_EDGE.length} edge (0, negative, NaN-string, 1e21, hex, blank)`);
  lines.push(`- Quantities/prices/tax: ${DATA.QTY_OK.length + DATA.PRICE_OK.length} valid + ${DATA.QTY_EDGE.length + DATA.PRICE_EDGE.length + DATA.TAXRATE_EDGE.length} edge`);
  lines.push(`- Dates: 7 relative/absolute valid + ${DATA.DATES_EDGE.length} invalid`);
  lines.push(`- Categories: ${DATA.CATS_P.length} personal + ${DATA.CATS_B.length} business · Search/hostile strings: ${DATA.SEARCH.length} + 5 hostile`);
  lines.push(`- Action pool: ${ACTIONS.length} distinct workflow actions (${ACTIONS_BY_GROUP.personal.length} personal · ${ACTIONS_BY_GROUP.business.length} business · ${ACTIONS_BY_GROUP.advanced.length} advanced), frequency-weighted`);
  lines.push('');
  const outPath = path.join(root, OUT);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, lines.join('\n') + '\n');
  return outPath;
}

/* --------------------------------- MAIN ---------------------------------- */

(async () => {
  const t0 = Date.now();
  console.log(`\nXAMİY workflow scenarios — seed ${BASE_SEED}`);
  console.log(`  counts: personal=${COUNTS.personal} business=${COUNTS.business} advanced=${COUNTS.advanced}`);

  let session = await createSession();
  console.log('  session ready (signup → app)\n');

  const results = [];
  const seenSignatures = new Set();
  let toRun;
  if (ONLY) {
    const [g, i] = ONLY.split(':');
    if (!GROUPS.includes(g) || !Number.isFinite(Number(i))) {
      console.error('invalid --only, expected group:index (groups: ' + GROUPS.join('/') + ')');
      process.exit(2);
    }
    toRun = [{ group: g, index: Number(i) }];
  } else {
    toRun = GROUPS.flatMap((g) => Array.from({ length: COUNTS[g] }, (_, i) => ({ group: g, index: i })));
  }

  // jsdom accumulates memory over long runs — recycle the whole session
  // (fresh window + signup) every RECYCLE_EVERY scenarios to bound the heap.
  const RECYCLE_EVERY = 250;
  let sinceRecycle = 0;
  let done = 0;
  let failedScenarios = 0;
  for (const { group, index } of toRun) {
    if (!ONLY && sinceRecycle >= RECYCLE_EVERY) {
      try { session.w.close(); } catch (e) { /* already closed */ }
      session = await createSession();
      sinceRecycle = 0;
      console.log('  … session recycled (memory bound)');
    }
    let r = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      r = await runScenario(session, group, index, BASE_SEED + attempt * 7919, VERBOSE);
      const sig = group + '|' + r.blueprint.join('>');
      if (ONLY || !seenSignatures.has(sig)) { seenSignatures.add(sig); break; }
    }
    sinceRecycle++;
    results.push(r);
    if (r.failures.length) {
      failedScenarios++;
      const f = r.failures[0];
      console.log(`  FAIL ${group}:${index} — ${f.kind}/${f.action}: ${String(f.message).split('\n')[0].slice(0, 900)}`);
    }
    done++;
    if (!ONLY && done % 250 === 0) {
      const el = ((Date.now() - t0) / 1000).toFixed(0);
      console.log(`  … ${done}/${toRun.length} scenarios (${el}s, ${failedScenarios} failed)`);
    }
  }

  const runtimeMs = Date.now() - t0;
  writeReport(results, { seed: BASE_SEED, counts: COUNTS, runtimeMs });

  const totalSteps = results.reduce((s, r) => s + r.steps, 0);
  const totalFailures = results.reduce((s, r) => s + r.failures.length, 0);
  console.log(`\n  scenarios: ${results.length} | steps: ${totalSteps} | failed scenarios: ${failedScenarios} | issues: ${totalFailures}`);
  console.log(`  report: ${OUT}`);
  console.log(`  runtime: ${(runtimeMs / 1000).toFixed(1)}s\n`);
  process.exit(failedScenarios ? 1 : 0);
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(2);
});
