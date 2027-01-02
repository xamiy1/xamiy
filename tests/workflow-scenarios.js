/* Workflow fuzzer — XAMİY Business Pro only.
   The personal-section SPA (the old --personal/--business groups) was removed
   in Batch U1; this fuzzer now boots the real Business Pro page in jsdom
   (same harness as tests/business-pro-test.js), registers a company through
   the actual wizard, then drives randomized UI workflows — navigation, tool
   forms, owner re-login, language toggles — collecting page errors and
   action failures per seeded scenario.

   CLI (CI-compatible):
     node tests/workflow-scenarios.js --advanced 10 --seed 20261221
     node tests/workflow-scenarios.js --advanced 1 --only advanced:3
   --personal/--business flags are accepted and ignored (notice printed). */
const fs = require('fs');
const path = require('path');
const { webcrypto, createHash } = require('crypto');
const { JSDOM } = require(path.join(__dirname, '..', 'node_modules', 'jsdom'));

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
if (args.includes('--personal') || args.includes('--business')) {
  console.log('[fuzzer] --personal/--business groups were removed with the personal section (Batch U1); running --advanced only.');
}
const ADVANCED = argNum('--advanced', argNum('--n', 25));
const BASE_SEED = argNum('--seed', 20261221);
const ONLY = argStr('--only', null); // "advanced:index"
const OUT = argStr('--out', path.join('tests', 'reports', `workflows-${BASE_SEED}.md`));
const VERBOSE = args.includes('--verbose');

/* ---------------------------------- RNG ---------------------------------- */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const scenarioSeed = (base, index) => (base ^ Math.imul(index + 1, 2654435761)) >>> 0;
const ri = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const WORDS = ['نور', 'أفق', 'بيان', 'روافد', 'سما', 'لمسة', 'براق', 'واحة', 'مدار', 'سيف', 'شروق', 'منارة', 'طلال', 'رنا', 'هيثم', 'جود', 'لينا', 'كريم', 'سلمى', 'طارق'];
const word = (rng) => pick(rng, WORDS);
const validCode = (rng) => 'Aa1!' + word(rng) + ri(rng, 10, 99) + 'Xy';

/* ------------------------------- BP harness ------------------------------ */
/* Mirrors tests/business-pro-test.js: eval the page scripts in order, seed a
   legacy main-site account (entitled), then drive the real DOM. */

const BP_SCRIPTS = [
  'assets/js/business-pro-catalog.js',
  'assets/js/business-pro-core.js',
  'assets/js/business-pro-templates.js',
  'assets/js/business-pro-editor.js',
  'assets/js/business-pro-stats.js',
  'assets/js/business-pro-contact.js',
  'assets/js/business-pro-scene.js',
  'assets/js/business-pro-office.js',
  'assets/js/business-pro-presentations.js',
];

function boot(email) {
  const dom = new JSDOM(read('business-pro/index.html').replace(/<script[^>]*><\/script>/g, ''), { url: 'https://xamiy.com/business-pro/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  const errors = [];
  w.addEventListener('error', (e) => errors.push(String(e.message || e.error)));
  Object.defineProperty(w, 'crypto', { value: webcrypto });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.scrollTo = () => {};
  const gradient = { addColorStop: () => {} };
  const context = new Proxy({}, { get: (o, k) => (k in o ? o[k] : /Gradient$/.test(String(k)) ? () => gradient : () => {}), set: (o, k, v) => ((o[k] = v), true) });
  w.HTMLCanvasElement.prototype.getContext = () => context;
  w.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  w.speechSynthesis = { speak: () => {}, cancel: () => {}, getVoices: () => [{ lang: 'en-GB' }] };
  for (const src of BP_SCRIPTS) w.eval(read(src));
  w.localStorage.setItem('xamiy', JSON.stringify({
    users: { [email]: { pw: createHash('sha256').update('Secret123!').digest('hex'), name: 'Fuzz', plan: 'medium', proUntil: new Date(Date.now() + 864e5 * 30).toISOString(), secs: ['businesspro'], setup: 1, sec: 'personal' } },
    sess: email, d: {}, p: { lang: 'ar', theme: 'dark', color: '#6c8cff', font: 'Cairo', bg: 'aurora', mo: 'slide', speed: 1, hover: 1, sound: 1 },
  }));
  w.eval(read('assets/js/business-pro.js'));
  return { dom, w, d, errors };
}

/* --------------------------------- helpers -------------------------------- */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function normalizeSig(msg) {
  return String(msg).replace(/\d+/g, '#').replace(/'[^']*'/g, "'#'").slice(0, 160);
}

async function until(fn, what, d) {
  for (let i = 0; i < 160; i++) { if (fn()) return; await sleep(25); }
  throw new Error('timeout: ' + what + ' | ' + (d ? d.body.textContent.slice(0, 400) : ''));
}

/* ------------------------------ generic filler ----------------------------- */

function genericValue(el, name, ctx) {
  const t = (el.type || '').toLowerCase();
  if (t === 'checkbox' || t === 'radio') return true;
  if (el.tagName === 'SELECT') { const o = el.options; return o.length ? o[ctx.ri(0, o.length - 1)].value : ''; }
  if (t === 'email' || name === 'email') return ctx.email;
  if (t === 'tel' || name === 'phone') return '+90 555 0' + ctx.ri(10, 99);
  if (t === 'number') return String(ctx.ri(1, 99));
  if (t === 'date') return '2026-01-15';
  if (t === 'password' || /code/i.test(name)) return ctx.code;
  if (/owner|emp|user|name/i.test(name)) return ctx.word() + ' ' + ctx.word();
  if (/address|addr/i.test(name)) return ctx.word() + ' ' + ctx.word() + ' ' + ctx.ri(1, 99);
  if (/about|note|desc|msg/i.test(name)) return ctx.word() + ' ' + ctx.word() + ' ' + ctx.word();
  if (/price|amount|qty|salary|rate/i.test(name)) return String(ctx.ri(1, 500));
  return ctx.word();
}

function fillAndSubmit(ctx, values) {
  const { d, w } = ctx;
  const form = d.querySelector('#bp-dlg form') || d.querySelector('#bp form') || d.querySelector('form');
  if (!form) return false;
  const vals = values || {};
  for (const el of [...form.elements]) {
    if (!el.name || el.disabled) continue;
    const v = el.name in vals ? vals[el.name] : genericValue(el, el.name, ctx);
    if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!v;
    else el.value = v;
  }
  form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  return true;
}

/* ------------------------------- company flow ------------------------------ */

async function registerCompany(ctx) {
  const { d } = ctx;
  const clickGo = (id) => {
    const el = [...d.querySelectorAll('[data-a="go"]')].find((x) => x.dataset.id === id);
    if (!el) throw new Error('missing go button: ' + id);
    el.click();
  };
  clickGo('register');
  const indSel = d.querySelector('select[name=industry]');
  const industry = indSel && indSel.options.length > 1 ? indSel.options[ctx.ri(1, indSel.options.length - 1)].value : 'retail';
  fillAndSubmit(ctx, { name: 'شركة ' + ctx.word() + ' ' + ctx.ri(100, 999), industry, address: ctx.word() + ' ' + ctx.word(), size: String(ctx.ri(1, 50)) });
  await until(() => d.querySelector('[name=phone]'), 'bp step 2', d);
  fillAndSubmit(ctx, { phone: '+90 555', email: ctx.email, about: ctx.word() + ' ' + ctx.word() });
  await until(() => d.querySelector('[name=code]'), 'bp step 3', d);
  fillAndSubmit(ctx, { owner: ctx.word() + ' ' + ctx.word(), code: ctx.code, code2: ctx.code, agree: true });
  await until(() => d.querySelector('code.key, .key'), 'bp welcome key', d);
}

/* --------------------------------- actions --------------------------------- */

function actNav(ctx) {
  const btns = [...ctx.d.querySelectorAll('[data-a="go"][data-id]')];
  if (!btns.length) return 'noop';
  ctx.pick(btns).click();
  return 'go';
}

function actTool(ctx) {
  const db = JSON.parse(ctx.w.localStorage.getItem('xamiy-business-pro-v1') || '{}');
  const companies = db.companies || [];
  if (!companies.length) return 'noop';
  const c = companies[0];
  if (!c.depts || !c.depts.length) return 'noop'; // fresh wizard company starts with no departments/tools yet
  const dept = ctx.pick(c.depts);
  if (!dept.tools || !dept.tools.length) return 'noop';
  const tool = ctx.pick(dept.tools);
  const deptBtn = [...ctx.d.querySelectorAll('[data-a="dept"]')].find((x) => x.dataset.id === dept.id);
  if (deptBtn) deptBtn.click();
  const toolBtn = [...ctx.d.querySelectorAll('[data-a="tool"]')].find((x) => x.dataset.id === tool.id);
  if (toolBtn) toolBtn.click();
  return 'tool:' + tool.id;
}

function actSubmitForm(ctx) {
  return fillAndSubmit(ctx) ? 'form' : 'noop';
}

function actRelogin(ctx) {
  const out = ctx.d.querySelector('[data-a="logout"]');
  if (!out) return 'noop';
  out.click();
  const owner = [...ctx.d.querySelectorAll('[data-a="go"]')].find((x) => x.dataset.id === 'owner');
  if (!owner) return 'logout-only';
  owner.click();
  fillAndSubmit(ctx, { email: ctx.email, code: ctx.code });
  return 'relogin';
}

function actChrome(ctx) {
  const dots = ctx.d.getElementById('topMenuBtn');
  if (dots) dots.click();
  const lang = ctx.d.querySelector('#topMenu [data-a="lang"]');
  if (lang) lang.click();
  return 'chrome';
}

const ACTIONS = [
  ['nav', actNav], ['tool', actTool], ['form', actSubmitForm], ['relogin', actRelogin], ['chrome', actChrome],
];

/* --------------------------------- scenario -------------------------------- */

async function runScenario(index, baseSeed, verbose) {
  const seed = scenarioSeed(baseSeed, index);
  const rng = mulberry32(seed);
  const email = `fuzz${index}@xamiy.test`;
  const failures = [];
  const fail = (where, msg) => failures.push({ where, sig: normalizeSig(msg) });
  const { dom, w, d, errors } = boot(email);
  const ctx = {
    w, d, email, rng,
    ri: (a, b) => ri(rng, a, b),
    pick: (arr) => pick(rng, arr),
    word: () => word(rng),
    code: validCode(rng),
  };
  const errMark = () => errors.length;
  let mark = errMark();
  const blueprint = [];
  try {
    await registerCompany(ctx);
    blueprint.push('register');
  } catch (e) {
    fail('register', e.stack || e.message);
  }
  const stepCount = ri(rng, 6, 13);
  for (let s = 0; s < stepCount; s++) {
    const [name, fn] = pick(rng, ACTIONS);
    try {
      const detail = fn(ctx);
      blueprint.push(name + (detail && detail !== 'noop' ? ':' + detail : ''));
      await sleep(120);
    } catch (e) {
      fail(name, e.stack || e.message);
      blueprint.push(name + ':threw');
    }
    if (errors.length > mark) {
      fail('pageErrors', errors.slice(mark).join(' | '));
      mark = errors.length;
    }
  }
  try {
    const db = JSON.parse(w.localStorage.getItem('xamiy-business-pro-v1') || '{}');
    if (!(db.companies || []).length && blueprint.includes('register')) fail('state', 'no company persisted after register flow');
  } catch (e) { fail('state', e.message); }
  try { dom.window.close(); } catch (e) { /* noop */ }
  if (verbose) console.log(`  advanced:${index} seed=${seed} steps=[${blueprint.join(', ')}]${failures.length ? ' FAIL ' + JSON.stringify(failures) : ''}`);
  return { index, seed, blueprint, failures };
}

/* ----------------------------------- main ---------------------------------- */

(async () => {
  const t0 = Date.now();
  const indices = ONLY && ONLY.startsWith('advanced:')
    ? [Number(ONLY.split(':')[1])]
    : Array.from({ length: Math.max(0, ADVANCED) }, (_, i) => i);
  const results = [];
  for (const i of indices) {
    const r = await runScenario(i, BASE_SEED, VERBOSE);
    results.push(r);
    console.log(`advanced:${i} seed=${r.seed} ${r.failures.length ? 'FAIL' : 'PASS'} (${r.blueprint.length} steps)`);
  }
  const failed = results.filter((r) => r.failures.length);
  const sigMap = new Map();
  for (const r of results) for (const f of r.failures) {
    const k = f.where + ' :: ' + f.sig;
    sigMap.set(k, (sigMap.get(k) || 0) + 1);
  }
  const lines = [
    `# Workflow fuzzer report (Business Pro)`,
    ``,
    `- seed: ${BASE_SEED}`,
    `- advanced scenarios: ${results.length} (${results.length - failed.length} passed, ${failed.length} failed)`,
    `- duration: ${((Date.now() - t0) / 1000).toFixed(1)}s`,
    `- personal/business groups: removed with the personal section (Batch U1)`,
    ``,
  ];
  if (sigMap.size) {
    lines.push('## Failure signatures', '');
    for (const [k, n] of [...sigMap.entries()].sort((a, b) => b[1] - a[1])) lines.push(`- (${n}x) ${k}`);
    lines.push('');
  }
  lines.push('## Scenarios', '');
  for (const r of results) lines.push(`- advanced:${r.index} seed=${r.seed} ${r.failures.length ? 'FAIL' : 'PASS'} — ${r.blueprint.join(' → ')}`);
  try {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, lines.join('\n') + '\n');
  } catch (e) { console.log('[fuzzer] report write failed: ' + e.message); }
  console.log(`WORKFLOW FUZZER (advanced): ${results.length - failed.length}/${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('workflow fuzzer crashed:', e); process.exit(2); });
