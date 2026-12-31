/* XAMİY real-browser visual QA — horizontal-overflow regression guard.
 *
 * Drives the actual site in headless Chromium (puppeteer-core +
 * @sparticuz/chromium) at phone (360px) and desktop (1280px) widths and
 * asserts that no visible element spills outside the viewport:
 *   1. landing .secblk sections (after scroll-reveal) fit the phone width
 *   2. app topbar (.bar .cs icon row) fits the phone width
 *   3. main app screens have no horizontal offenders (<360px> scope #app)
 *   4. Business Pro presentation editor: phone + desktop (#bp scope,
 *      .pres-stagecol inside the viewport)
 *
 * Run:  npm install && npm run test:visual
 * Env:  CHROMIUM_PATH=/path/to/chrome to use a system Chromium instead of
 *       the bundled @sparticuz/chromium.
 * Exit: 0 = clean, 1 = overflow found / flow broke, 2 = harness failure.
 * Screenshots land in tests/visual-shots/.
 */
'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(__dirname, 'visual-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const failures = [];
const pageErrors = [];
function ok(name) { console.log('  ok  ' + name); }
function fail(name, extra) { failures.push(name); console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); }

/* ---------------- static server for the repo ---------------- */
const MIME = { '.html': 'text/html;charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.txt': 'text/plain' };
function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      try {
        let u = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
        if (u.endsWith('/')) u += 'index.html';
        const fp = path.join(ROOT, u);
        if (!fp.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
        fs.readFile(fp, (err, data) => {
          if (err) { res.writeHead(404); return res.end('not found'); }
          res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
          res.end(data);
        });
      } catch (e) { res.writeHead(500); res.end(); }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

/* ---------------- browser launch (CI + local sandboxes) ---------------- */
async function launchBrowser(puppeteer) {
  const baseArgs = ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'];
  const envExe = process.env.CHROMIUM_PATH || process.env.PUPPETEER_EXECUTABLE_PATH;
  if (envExe) return puppeteer.launch({ executablePath: envExe, headless: true, args: baseArgs });
  const mod = require('@sparticuz/chromium');
  const chromium = mod.default || mod;
  const exe = await chromium.executablePath();
  const args = [...(chromium.args || []), ...baseArgs];
  try {
    return await puppeteer.launch({ executablePath: exe, headless: true, args });
  } catch (e) {
    // Sandbox images often lack NSS/NSPR libs; the package bundles them
    // (al2023.tar.br). Extract and retry with LD_LIBRARY_PATH.
    const binDir = path.join(ROOT, 'node_modules', '@sparticuz', 'chromium', 'bin');
    const libDir = path.join(os.tmpdir(), 'xamiy-visual-libs');
    fs.mkdirSync(libDir, { recursive: true });
    const tarPath = path.join(libDir, 'al2023.tar');
    fs.writeFileSync(tarPath, zlib.brotliDecompressSync(fs.readFileSync(path.join(binDir, 'al2023.tar.br'))));
    execSync(`tar -xf "${tarPath}" -C "${libDir}"`);
    return puppeteer.launch({ executablePath: exe, headless: true, args, env: { ...process.env, LD_LIBRARY_PATH: libDir + '/lib:/tmp' } });
  }
}

/* ---------------- overflow measurement (in-page) ---------------- */
const MEASURE_FN = (scopeSel) => {
  const vw = window.innerWidth;
  const scope = (scopeSel && document.querySelector(scopeSel)) || document.body;
  const rootOverflow = document.documentElement.scrollWidth - vw;
  const shown = (el) => {
    let p = el;
    while (p && p !== document.body) {
      const cs = getComputedStyle(p);
      if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      p = p.parentElement;
    }
    return true;
  };
  const bad = [];
  for (const el of scope.querySelectorAll('*')) {
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.right <= vw + 1 && r.left >= -1) continue;
    let p = el, scrollable = false;
    while (p && p !== document.body) {
      const ox = getComputedStyle(p).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth + 1) { scrollable = true; break; }
      p = p.parentElement;
    }
    if (scrollable) continue;
    // Parked off-canvas drawers sit fully outside the viewport by design;
    // real clipping defects partially overlap an edge (and expand scrollWidth).
    if ((r.left >= vw || r.right <= 0) && rootOverflow <= 1) continue;
    const cx0 = r.left + r.width / 2, cy0 = r.top + r.height / 2;
    if (cx0 >= 0 && cx0 <= vw && cy0 >= 0 && cy0 <= innerHeight) {
      const top = document.elementFromPoint(Math.min(Math.max(cx0, 0), vw - 1), Math.min(Math.max(cy0, 0), innerHeight - 1));
      if (top && top !== el && !el.contains(top) && !top.contains(el)) continue;
    }
    const cn = (el.className && el.className.baseVal !== undefined) ? el.className.baseVal : (el.className || '');
    bad.push({ tag: el.tagName, cls: String(cn).slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
    if (bad.length >= 8) break;
  }
  return { vw, rootOverflow, bad };
};

async function assertNoOverflow(page, label, scopeSel) {
  const m = await page.evaluate(MEASURE_FN, scopeSel || null).catch((e) => ({ error: e.message }));
  if (m.error) return fail(label, 'measure failed: ' + m.error);
  if (m.rootOverflow > 1 || m.bad.length) {
    return fail(label, `rootOverflow=${m.rootOverflow}px :: ` + m.bad.slice(0, 3).map((b) => `${b.tag}.${b.cls}[${b.left}..${b.right}]`).join(' ; '));
  }
  ok(label);
}

async function waitFor(page, fn, what, timeout = 12000, arg) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await page.evaluate(fn, arg)) return true; } catch (e) {}
    await sleep(350);
  }
  console.log('  !! timeout waiting:', what);
  return false;
}

(async () => {
  const puppeteer = require('puppeteer-core');
  const { server, port } = await startServer();
  const BASE = `http://127.0.0.1:${port}`;
  let browser;
  try {
    browser = await launchBrowser(puppeteer);
    const vp = (width, height) => ({ width, height, isMobile: width < 600, hasTouch: width < 600, deviceScaleFactor: 2 });
    const page = await browser.newPage();
    page.on('pageerror', (e) => pageErrors.push(String(e.message || e).slice(0, 150)));
    const ev = async (fn, arg) => { try { return await page.evaluate(fn, arg); } catch (e) { return 'EVALERR: ' + e.message.slice(0, 120); } };
    const shot = async (name) => { await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

    /* ---------- 1) landing: .secblk fits after scroll-reveal ---------- */
    await page.setViewport(vp(360, 800));
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await sleep(2000);
    await ev(() => { document.querySelector('section.secblk')?.scrollIntoView({ block: 'center' }); });
    await sleep(1800);
    const secRect = await ev(() => {
      const el = document.querySelector('section.secblk');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth, opacity: getComputedStyle(el).opacity };
    });
    if (secRect && secRect.left >= -1 && secRect.right <= secRect.vw + 1) ok(`landing .secblk fits phone width (${secRect.left}..${secRect.right})`);
    else fail('landing .secblk fits phone width', JSON.stringify(secRect));
    await shot('landing-phone');

    /* ---------- signup (real flow) ---------- */
    await ev(() => {
      const b = [...document.querySelectorAll('button, a')].find((x) => /تسجيل/.test(x.textContent) && !/دخول/.test(x.textContent));
      if (b) b.click(); return !!b;
    });
    await waitFor(page, () => !!document.querySelector('#em'), 'auth #em', 10000);
    await sleep(600);
    await ev(() => {
      const b = [...document.querySelectorAll('button, a, [role=tab]')].filter((x) => x.offsetParent !== null).find((x) => x.textContent.trim() === 'تسجيل');
      if (b) b.click(); return !!b;
    });
    await waitFor(page, () => { const e = document.querySelector('#suFirst'); return e && e.offsetParent !== null; }, '#suFirst visible', 8000);
    const stamp = Date.now();
    await ev((em) => {
      const set = (s, v) => { const e = document.querySelector(s); if (!e) return false; e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; };
      set('#suFirst', 'Visual'); set('#suLast', 'Qa'); set('#em', em); set('#pw', 'Secret123!');
      const ag = document.querySelector('#agree'); if (ag) ag.checked = true;
      let panel = document.querySelector('#suFirst');
      while (panel && panel !== document.body && !panel.querySelector('button')) panel = panel.parentElement;
      const btns = [...panel.querySelectorAll('button')].filter((x) => x.getBoundingClientRect().width > 0 && /تسجيل|إنشاء/.test(x.textContent));
      btns.sort((a, b) => a.getBoundingClientRect().width - b.getBoundingClientRect().width);
      const b = btns[btns.length - 1];
      if (b) { b.scrollIntoView({ block: 'center' }); b.click(); }
      return true;
    }, `visualqa-${stamp}@test.dev`);
    const inApp = await waitFor(page, () => {
      const t = document.body.innerText || '';
      const em = document.querySelector('#em');
      return t.includes('تسجيل الخروج') || (em && em.offsetParent === null && document.querySelectorAll('[onclick*="nav("]').length >= 3);
    }, 'app shell after signup', 15000);
    if (!inApp) { fail('signup flow reaches app'); throw new Error('signup flow broken — aborting remaining checks'); }
    ok('signup flow reaches app');
    await sleep(1500);

    /* ---------- 2) topbar fits phone width ---------- */
    const bar = await ev(() => {
      const cs = document.querySelector('.bar .cs');
      if (!cs) return null;
      const cr = cs.getBoundingClientRect();
      const btns = [...cs.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; });
      return { cs: [Math.round(cr.left), Math.round(cr.right)], btns, vw: innerWidth };
    });
    const barOk = bar && bar.cs[0] >= -1 && bar.cs[1] <= bar.vw + 1 && bar.btns.every(([l, r]) => l >= -1 && r <= bar.vw + 1);
    if (barOk) ok(`topbar icon row fits phone (${JSON.stringify(bar.btns)})`);
    else fail('topbar icon row fits phone', JSON.stringify(bar));
    await shot('app-dash-phone');

    /* ---------- 2b) overflow (⋮) menu: on-screen in ar + en, toggles (v104) ---------- */
    const menuState = async (label) => {
      const st = await ev(() => {
        const m = document.getElementById('topMenu');
        if (!m) return null;
        const r = m.getBoundingClientRect();
        return { hidden: m.hidden, x: Math.round(r.x), right: Math.round(r.right), w: Math.round(r.width), vw: innerWidth, dir: document.documentElement.dir, mdir: getComputedStyle(m).direction };
      });
      const good = st && !st.hidden && st.w > 0 && st.x >= -1 && st.right <= st.vw + 1 && st.mdir === st.dir;
      if (good) ok(`${label} (${st.x}..${st.right}/${st.vw}, dir=${st.dir})`);
      else fail(label, JSON.stringify(st));
      return st;
    };
    await page.click('#topMenuBtn').catch((e) => console.log('menu click err', e.message));
    await sleep(450);
    await menuState('overflow menu opens on-screen (ar)');
    await shot('app-menu-ar');
    await page.click('#topMenuBtn');
    await sleep(250);
    const closedAr = await ev(() => document.getElementById('topMenu')?.hidden);
    if (closedAr) ok('overflow menu closes via dots (ar)'); else fail('overflow menu closes via dots (ar)');
    await page.click('#topMenuBtn');
    await sleep(450);
    await menuState('overflow menu reopens on-screen (ar)');
    await ev(() => { try { tl(); } catch (e) {} });
    await sleep(900);
    await menuState('overflow menu on-screen after language switch (en)');
    await page.click('#topMenuBtn');
    await sleep(400);
    await page.click('#topMenuBtn');
    await sleep(450);
    await menuState('overflow menu reopens after close (en)');
    await page.click('#topMenuBtn');
    await sleep(250);

    /* v107: entitled (Premium) user whose secs lack businesspro swaps straight to BP — no VIP list */
    await ev(() => {
      try {
        localStorage.removeItem('xamiy-intent-sec'); localStorage.removeItem('xamiy-open-bp');
        const d = JSON.parse(localStorage.getItem('xamiy') || '{}');
        const u = d.users && d.sess && d.users[d.sess]; if (!u) return;
        u.plan = 'premium'; u.proUntil = new Date(Date.now() + 30 * 864e5).toISOString(); u.planSince = new Date().toISOString();
        u.secs = ['personal']; u.setup = 1;
        localStorage.setItem('xamiy', JSON.stringify(d));
      } catch (e) {}
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await sleep(2200);
    await ev(() => { const b = document.getElementById('topMenuBtn'); if (b) b.click(); });
    await sleep(400);
    await ev(() => { const s = document.querySelector('#topMenu [onclick*="__secSwap"]'); if (s) s.click(); });
    await sleep(2000);
    const landed = await ev(() => location.pathname);
    if (landed.includes('/business-pro/')) ok('Premium swap without secs membership opens BP directly (v107)');
    else fail('Premium swap without secs membership opens BP directly (v107)', landed);
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await sleep(2000);

    /* ---------- 3) app screens: no offenders ---------- */
    await assertNoOverflow(page, 'app dash phone (#app)', '#app');
    await ev(() => { try { window.nav('tx'); } catch (e) {} });
    await sleep(900);
    await assertNoOverflow(page, 'app transactions phone (#app)', '#app');

    /* ---------- 3b) refresh keeps page WITHOUT leaking the dashboard editor button ---------- */
    await ev(() => { try { window.nav('recurring'); } catch (e) {} });
    await sleep(700);
    const preReload = await ev(() => ({
      cur: (typeof cur !== 'undefined' ? cur : null),
      pill: !!document.querySelector('#xamiy-edit-launch'),
    }));
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
    await waitFor(page, () => {
      const v = document.getElementById('xVeil');
      const a = document.getElementById('app');
      return (!v || v.hidden) && a && !a.hidden && typeof cur !== 'undefined';
    }, 'app restored after reload', 25000);
    await sleep(600);
    const postReload = await ev(() => ({
      cur: (typeof cur !== 'undefined' ? cur : null),
      pill: !!document.querySelector('#xamiy-edit-launch'),
    }));
    if (postReload.cur === 'recurring' && !postReload.pill) ok('reload restores page without dashboard-editor leak');
    else fail('reload restores page without dashboard-editor leak', JSON.stringify({ preReload, postReload }));
    await shot('app-reload-recurring');
    await ev(() => { try { window.nav('dash'); } catch (e) {} });
    await sleep(700);
    const onDash = await ev(() => !!document.querySelector('#xamiy-edit-launch'));
    if (!onDash) ok('home editor button removed from home page');
    else fail('home editor button removed from home page');

    /* ---------- enable Business Pro section ---------- */
    await ev(() => { try { window.nav('acc'); } catch (e) {} });
    await sleep(1200);
    await ev(() => { try { if (typeof window.custToggleSec === 'function') window.custToggleSec('businesspro'); } catch (e) {} });
    await sleep(800);

    /* ---------- BP flow ---------- */
    const clickA = async (a, id) => ev(([a, id]) => {
      const all = [...document.querySelectorAll(`[data-a="${a}"]`)].filter((x) => id === undefined || x.dataset.id === id);
      const vis = all.find((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
      const el = vis || all[0];
      if (!el) return false; el.click(); return true;
    }, [a, id]);
    const fillForm = async (vals) => ev((vals) => {
      const form = document.querySelector('#bp-dlg form') || document.querySelector('#bp form') || document.querySelector('form');
      if (!form) return 'no form';
      for (const [k, v] of Object.entries(vals)) {
        const el = form.elements[k]; if (!el) return 'missing ' + k;
        if (el.type === 'checkbox') el.checked = !!v;
        else { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
      }
      form.requestSubmit(); return 'submitted';
    }, vals);

    await page.goto(BASE + '/business-pro/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await sleep(2200);
    const bpGate = await ev(() => (document.body.innerText || '').includes('فعّل Business Pro'));
    if (bpGate) fail('BP gate opens after enabling section', 'still blocked');
    else ok('BP gate opens after enabling section');

    await clickA('go', 'register');
    const hasForm = await waitFor(page, () => !!document.querySelector('#bp form, #bp-dlg form'), 'bp register form', 10000);
    if (!hasForm) { fail('BP register form appears'); throw new Error('BP registration flow broken — aborting'); }
    await fillForm({ name: 'شركة الاختبار البصري', industry: 'retail', address: 'إسطنبول', size: '5' });
    await waitFor(page, () => !!document.querySelector('[name=phone]'), 'bp step2', 10000);
    await fillForm({ phone: '+90 555', email: 'a@b.co', about: 'فحص بصري' });
    await waitFor(page, () => !!document.querySelector('[name=code]'), 'bp step3', 10000);
    await fillForm({ owner: 'QA', code: 'Abcd123!x', code2: 'Abcd123!x', agree: true });
    const welcomed = await waitFor(page, () => !!document.querySelector('code.key, .key'), 'bp welcome key', 12000);
    if (!welcomed) { fail('BP registration completes (welcome key)'); throw new Error('BP registration broken — aborting'); }
    ok('BP registration completes');
    await clickA('go', 'dash');
    await sleep(1800);

    /* ---------- 2c) BP top bar + drawer (v105): site name, borderless chrome, flush sidebar ---------- */
    const barInfo = await ev(() => {
      const bar = document.querySelector('#bp .bar'); const logo = bar && bar.querySelector('.logo');
      const dots = document.getElementById('topMenuBtn');
      const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), vis: r.width > 0 }; };
      return { logo: R(logo), logoTxt: logo ? logo.textContent.trim() : '', dots: R(dots), vw: innerWidth, barBorder: bar ? getComputedStyle(bar).borderBottomWidth : null };
    });
    if (barInfo && barInfo.logo && barInfo.logo.vis && barInfo.logo.l >= 0 && barInfo.logo.r <= barInfo.vw && barInfo.logoTxt.includes('XAMİY')) ok('BP bar shows site name on-screen (' + barInfo.logo.l + '..' + barInfo.logo.r + '/' + barInfo.vw + ')');
    else fail('BP bar shows site name on-screen', JSON.stringify(barInfo));
    if (barInfo && barInfo.dots && barInfo.dots.vis && barInfo.dots.l >= 0 && barInfo.dots.r <= barInfo.vw + 1) ok('BP dots button on-screen at bar end (' + barInfo.dots.l + '..' + barInfo.dots.r + ')');
    else fail('BP dots button on-screen', JSON.stringify(barInfo && barInfo.dots));
    if (barInfo && barInfo.barBorder === '0px') ok('BP bar bottom edge removed');
    else fail('BP bar bottom edge removed', barInfo && barInfo.barBorder);
    await shot('bp-bar-phone');
    await ev(() => { const b = document.querySelector('#bp .bar [data-a="drawer"]'); if (b) b.click(); });
    await sleep(550);
    const drawerInfo = () => ev(() => { const sd = document.querySelector('#bp .side'); if (!sd) return null; const r = sd.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), vw: innerWidth, dir: document.documentElement.dir, cw: getComputedStyle(sd).width, mq: matchMedia('(max-width:900px)').matches, open: document.querySelector('#bp .shell')?.classList.contains('open') }; });
    const drawerAr = await drawerInfo();
    const flush1 = drawerAr && drawerAr.open && (drawerAr.dir === 'rtl' ? Math.abs(drawerAr.r - drawerAr.vw) <= 2 : Math.abs(drawerAr.l) <= 2) && drawerAr.l >= 0 && drawerAr.r <= drawerAr.vw + 1;
    if (flush1) ok('BP drawer flush to inline-start edge (' + drawerAr.dir + ' ' + drawerAr.l + '..' + drawerAr.r + '/' + drawerAr.vw + ')');
    else fail('BP drawer flush to inline-start edge', JSON.stringify(drawerAr));
    await shot('bp-drawer-ar');
    await ev(() => { const c = document.querySelector('#bp .sidehead [data-a="drawer"]') || document.querySelector('#bp .scrim'); if (c) c.click(); });
    await sleep(550);
    await ev(() => { const b = document.getElementById('topMenuBtn'); if (b) b.click(); });
    await sleep(350);
    await ev(() => { const l = document.querySelector('#topMenu [data-a="lang"]'); if (l) l.click(); });
    await sleep(1300);
    await ev(() => { const b = document.querySelector('#bp .bar [data-a="drawer"]'); if (b) b.click(); });
    await sleep(550);
    const drawerEn = await drawerInfo();
    const flush2 = drawerEn && drawerEn.open && (drawerEn.dir === 'rtl' ? Math.abs(drawerEn.r - drawerEn.vw) <= 2 : Math.abs(drawerEn.l) <= 2) && drawerEn.l >= 0 && drawerEn.r <= drawerEn.vw + 1;
    if (flush2 && drawerEn.dir !== drawerAr.dir) ok('BP drawer flush after language switch (' + drawerEn.dir + ' ' + drawerEn.l + '..' + drawerEn.r + '/' + drawerEn.vw + ')');
    else fail('BP drawer flush after language switch', JSON.stringify(drawerEn));
    await shot('bp-drawer-en');
    await ev(() => { const c = document.querySelector('#bp .sidehead [data-a="drawer"]') || document.querySelector('#bp .scrim'); if (c) c.click(); });
    await sleep(450);
    /* v107: Subscription status opens an in-BP dialog — the URL must stay in /business-pro/ */
    await ev(() => { const b = document.getElementById('topMenuBtn'); if (b) b.click(); });
    await sleep(350);
    await ev(() => { const s = document.querySelector('#topMenu [data-a="bpsub"]'); if (s) s.click(); });
    await sleep(650);
    const subInfo = await ev(() => { const d = document.querySelector('#bp-dlg'); return { open: !!(d && (d.open || d.hasAttribute('open'))), path: location.pathname }; });
    if (subInfo && subInfo.open && subInfo.path.includes('/business-pro/')) ok('BP subscription dialog opens inside the advanced section (v107)');
    else fail('BP subscription dialog opens inside the advanced section (v107)', JSON.stringify(subInfo));
    await shot('bp-sub-dialog');
    await ev(() => { const c = document.querySelector('#bp-dlg [data-a="close"]'); if (c) c.click(); });
    await sleep(450);
    await clickA('go', 'office');
    await sleep(3800);
    await shot('bp-office-phone');
    await clickA('go', 'dash');
    await sleep(1200);
    await clickA('go', 'presentations');
    await sleep(1600);
    await ev(() => { const el = document.querySelector('[data-a="presUse"]'); if (el) el.click(); });
    await sleep(2200);

    /* ---------- 4a) BP editor phone ---------- */
    await assertNoOverflow(page, 'BP presentation editor phone (#bp)', '#bp');
    await shot('bp-editor-phone');

    /* ---------- 4b) BP editor desktop ---------- */
    await page.setViewport(vp(1280, 800));
    await sleep(1200);
    await assertNoOverflow(page, 'BP presentation editor desktop (#bp)', '#bp');
    const presRect = await ev(() => {
      const sc = document.querySelector('.pres-stagecol');
      if (!sc) return null;
      const r = sc.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth };
    });
    if (presRect && presRect.left >= -1 && presRect.right <= presRect.vw + 1) ok(`desktop stage column inside viewport (${presRect.left}..${presRect.right})`);
    else fail('desktop stage column inside viewport', JSON.stringify(presRect));
    await shot('bp-editor-desktop');

    /* ---------- 5) static pages (v108): styled in dark mode, lang toggle, founders, support form ---------- */
    await page.setViewport(vp(360, 800));
    try { await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]); } catch (e) {}
    await sleep(300);
    for (const pgName of ['about', 'security', 'apps', 'support']) {
      await page.goto(BASE + '/' + pgName + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await sleep(900);
      const pgInfo = await ev(() => ({ bg: getComputedStyle(document.body).backgroundColor, h1: (document.querySelector('h1') || {}).innerText || '' }));
      const btnColor = await ev(() => { const b = document.querySelector('.sec .btn'); return b ? getComputedStyle(b).color : 'none'; });
      if (btnColor === 'rgb(255, 255, 255)') ok('/' + pgName + '/ section CTA label is visible (white on green)');
      else fail('/' + pgName + '/ section CTA label is visible (white on green)', btnColor);
      if (pgInfo && pgInfo.bg === 'rgb(4, 6, 5)') ok('/' + pgName + '/ renders with site dark styling (v108)');
      else fail('/' + pgName + '/ renders with site dark styling (v108)', JSON.stringify(pgInfo));
      await assertNoOverflow(page, 'static page /' + pgName + '/ phone', 'body');
    }
    await ev(() => { try { localStorage.setItem('xamiy-page-lang', 'ar'); } catch (e) {} });
    await page.goto(BASE + '/about/', { waitUntil: 'domcontentloaded' });
    await sleep(800);
    const foundersOk = await ev(() => { const t = document.body.innerText || ''; return t.includes('عبدالله شاكر') && t.includes('كريم الأحمد'); });
    if (foundersOk) ok('About page names the founders (Abdullah Shaker & Karim Al-Ahmad)');
    else fail('About page names the founders (Abdullah Shaker & Karim Al-Ahmad)');
    await shot('page-about-phone');
    await ev(() => { const b = document.getElementById('langToggle'); if (b) b.click(); });
    await sleep(500);
    const enInfo = await ev(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, h1: (document.querySelector('h1') || {}).innerText || '' }));
    if (enInfo && enInfo.lang === 'en' && enInfo.dir === 'ltr' && /About/.test(enInfo.h1)) ok('static page language toggle switches to English LTR');
    else fail('static page language toggle switches to English LTR', JSON.stringify(enInfo));
    await shot('page-about-en');
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      if (req.url().includes('/support_tickets')) req.respond({ status: 201, contentType: 'application/json', body: '{}' }).catch(() => {});
      else req.continue().catch(() => {});
    });
    await page.goto(BASE + '/support/', { waitUntil: 'domcontentloaded' });
    await sleep(900);
    await ev(() => { try { localStorage.setItem('xamiy-page-lang', 'ar'); document.documentElement.lang = 'ar'; document.documentElement.dir = 'rtl'; } catch (e) {} });
    await sleep(200);
    const filledOk = await ev(() => {
      const f = document.getElementById('supForm'); if (!f) return 'no form';
      f.elements['name'].value = 'QA Visual'; f.elements['email'].value = 'qa@xamiy.test'; f.elements['message'].value = 'رسالة اختبار بصري للنموذج';
      f.requestSubmit(); return 'submitted';
    });
    await sleep(1000);
    const sentInfo = await ev(() => { const m = document.getElementById('supMsg'); return m ? m.className : ''; });
    if (filledOk === 'submitted' && sentInfo.includes('ok')) ok('support form submits and confirms (intercepted)');
    else fail('support form submits and confirms (intercepted)', filledOk + ' / ' + sentInfo);
    const mailOk = await ev(() => { const a = document.querySelector('a[href="mailto:support@xamiy.com"]'); return a ? (a.textContent || '') : ''; });
    if (mailOk.includes('support@xamiy.com')) ok('support page publishes direct email support@xamiy.com (mailto)');
    else fail('support page publishes direct email support@xamiy.com (mailto)', mailOk);
    await ev(() => { const a = document.querySelector('.sec a.btn[href="mailto:support@xamiy.com"]'); if (a) a.scrollIntoView({ block: 'center', inline: 'nearest' }); });
    await sleep(400);
    await shot('page-support-email');
    await ev(() => { const f = document.getElementById('supForm'); if (f) f.scrollIntoView({ block: 'center', inline: 'nearest' }); });
    await sleep(500);
    await shot('page-support-phone');
    await page.setRequestInterception(false);

    /* ---------- 6) standalone support admin (v112): own login gate + ticket inbox ---------- */
    const supaCors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, prefer',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
      'Access-Control-Allow-Private-Network': 'true'
    };
    const supaRespond = (req, status, body) => req.respond({ status, contentType: 'application/json', headers: supaCors, body: JSON.stringify(body) }).catch(() => {});
    const sampleTicket = {
      id: 'qa-admin-1', name: 'QA Customer', email: 'customer@example.test', subject: 'account',
      message: 'رسالة اختبار لوحة الدعم', lang: 'ar', created_at: new Date().toISOString(),
      status: 'open', reply: null, replied_at: null, emailed_at: null
    };
    const sampleUser = { id: 'qa-user-1', email: 'someone@example.test', name: 'QA User', plan: 'free', pro_until: null, plan_since: null, locked: false, updated_at: new Date().toISOString() };
    const sampleCode = { code: 'XAMY-QATEST-0001', plan: 'premium', days: 30, created_at: new Date().toISOString(), used_by: null, used_at: null };
    page.removeAllListeners('request');
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('.supabase.co') && req.method() === 'OPTIONS') return supaRespond(req, 200, {});
      if (url.includes('/auth/v1/token?grant_type=password')) return supaRespond(req, 200, { access_token: 'qa-access', refresh_token: 'qa-refresh', expires_in: 3600, user: { email: 'support@xamiy.com' } });
      if (url.includes('/rest/v1/rpc/is_xamiy_admin')) return supaRespond(req, 200, true);
      if (url.includes('/rest/v1/profiles')) {
        if (req.method() === 'GET') return supaRespond(req, 200, [sampleUser]);
        if (req.method() === 'PATCH') {
          let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
          return supaRespond(req, 200, [{ ...sampleUser, ...body }]);
        }
      }
      if (url.includes('/rest/v1/redeem_codes')) {
        if (req.method() === 'GET') return supaRespond(req, 200, [sampleCode]);
        if (req.method() === 'POST') {
          let body = []; try { body = JSON.parse(req.postData() || '[]'); } catch (e) {}
          return supaRespond(req, 201, body);
        }
        if (req.method() === 'DELETE') return supaRespond(req, 200, {});
      }
      if (url.includes('/rest/v1/support_tickets')) {
        if (req.method() === 'GET') return supaRespond(req, 200, [sampleTicket]);
        if (req.method() === 'PATCH') {
          let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
          return supaRespond(req, 200, [{ ...sampleTicket, ...body }]);
        }
      }
      if (url.includes('/functions/v1/support-reply')) return supaRespond(req, 200, { sent: true, id: 'qa-mail' });
      return req.continue().catch(() => {});
    });
    await page.goto(BASE + '/admin-app/www/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await sleep(900);
    const loginState = await ev(() => ({
      loginHidden: document.getElementById('loginView').hidden,
      adminHidden: document.getElementById('adminView').hidden,
      robots: (document.querySelector('meta[name="robots"]') || {}).content || '',
      scripts: [...document.scripts].map((s) => s.src),
      text: document.body.innerText || ''
    }));
    if (loginState && !loginState.loginHidden && loginState.adminHidden && loginState.robots.includes('noindex') && !loginState.scripts.some((s) => s.includes('/assets/js/app.js') || s.includes('cloud-sync.js')) && loginState.text.includes('تسجيل دخول الإدارة')) ok('standalone support admin starts at its own login gate without user-app scripts (v112)');
    else fail('standalone support admin starts at its own login gate without user-app scripts (v112)', JSON.stringify(loginState));
    await assertNoOverflow(page, 'standalone support admin login phone (v112)', 'body');
    await shot('support-admin-login-phone');
    await ev(() => { try { localStorage.setItem('xamiy-support-admin-lang', 'en'); } catch (e) {} });
    await page.goto(BASE + '/admin-app/www/', { waitUntil: 'domcontentloaded' });
    await sleep(700);
    const filledAdmin = await ev(() => {
      const f = document.getElementById('loginForm'); if (!f) return 'no form';
      f.elements['password'].value = 'qa-password';
      f.requestSubmit(); return 'submitted';
    });
    await sleep(1400);
    const adminState = await ev(() => ({
      loginHidden: document.getElementById('loginView').hidden,
      adminHidden: document.getElementById('adminView').hidden,
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
      text: document.body.innerText || '',
      tickets: document.querySelectorAll('.ticket-card').length,
      countOpen: document.getElementById('countOpen') ? document.getElementById('countOpen').textContent : ''
    }));
    if (filledAdmin === 'submitted' && adminState && adminState.loginHidden && !adminState.adminHidden && adminState.lang === 'en' && adminState.dir === 'ltr' && adminState.tickets === 1 && adminState.countOpen === '1' && adminState.text.includes('QA Customer')) ok('standalone support admin logs in, verifies admin, and lists tickets (v112)');
    else fail('standalone support admin logs in, verifies admin, and lists tickets (v112)', filledAdmin + ' / ' + JSON.stringify(adminState));
    await assertNoOverflow(page, 'standalone support admin inbox phone (v112)', 'body');
    await shot('support-admin-inbox-phone');
    await ev(() => { const b = document.getElementById('tabSubsBtn'); if (b) b.click(); });
    await sleep(1000);
    const subsState = await ev(() => ({
      subsHidden: document.getElementById('subsTab').hidden,
      supportHidden: document.getElementById('supportTab').hidden,
      text: document.body.innerText || '',
      users: document.querySelectorAll('#userList .ticket-card').length,
      codes: document.querySelectorAll('.code-row').length
    }));
    if (subsState && !subsState.subsHidden && subsState.supportHidden && subsState.users === 1 && subsState.codes === 1 && subsState.text.includes('someone@example.test') && subsState.text.includes('XAMY-QATEST-0001')) ok('admin app subscriptions tab lists users and redeem codes (v112)');
    else fail('admin app subscriptions tab lists users and redeem codes (v112)', JSON.stringify(subsState));
    await assertNoOverflow(page, 'admin app subscriptions phone (v112)', 'body');
    await shot('support-admin-subs-phone');
    await page.setRequestInterception(false);

    await browser.close();
    browser = null;
  } catch (e) {
    failures.push('harness: ' + e.message);
    console.log('FATAL', e.message);
    console.log('\nVISUAL OVERFLOW TEST FAILED (' + failures.length + ')');
    failures.forEach((f) => console.log('  - ' + f));
    if (browser) { try { await browser.close(); } catch (_) {} }
    server.close();
    process.exit(2);
  }
  server.close();

  const uniqPE = [...new Set(pageErrors)];
  if (uniqPE.length) { fail('zero page errors', uniqPE.slice(0, 3).join(' | ')); }
  else ok('zero page errors');

  console.log('\n' + (failures.length ? `VISUAL OVERFLOW TEST FAILED (${failures.length}):` : 'VISUAL OVERFLOW TEST ALL PASSED'));
  failures.forEach((f) => console.log('  - ' + f));
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { console.error('VISUAL OVERFLOW TEST FATAL:', e.message); process.exit(2); });
