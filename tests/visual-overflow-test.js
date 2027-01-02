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

async function waitStable(page, fn, what, timeout = 10000) {
  // Poll until the measured value stops changing (settled layout) — robust
  // on slow CI runners where fixed sleeps can land mid-transition.
  const t0 = Date.now();
  let prevStr = null, last = null;
  while (Date.now() - t0 < timeout) {
    try {
      const v = await page.evaluate(fn);
      last = v;
      const cur = JSON.stringify(v);
      if (cur === prevStr && v !== null) return v;
      prevStr = cur;
    } catch (e) {}
    await sleep(200);
  }
  console.log('  !! stable-timeout:', what);
  return last;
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
    try {
      const envInfo = { node: process.version, ci: !!process.env.CI, chromium: await browser.version().catch(() => '?'), ua: await ev(() => navigator.userAgent), at: new Date().toISOString() };
      console.log('VISUAL ENV', JSON.stringify(envInfo));
      fs.writeFileSync(path.join(SHOTS, 'env.txt'), JSON.stringify(envInfo, null, 2) + '\n');
    } catch (e) {}
    const shot = async (name) => { await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

    /* ---------- 1) landing page: hero + CTAs fit, then seed legacy main account ---------- */
    await page.setViewport(vp(360, 800));
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await sleep(1500);
    try {
      const fstat = await ev(() => ({ fonts: document.fonts.status, cairo: document.fonts.check('16px Cairo'), tajawal: document.fonts.check('16px Tajawal') }));
      console.log('VISUAL FONTS', JSON.stringify(fstat));
      fs.appendFileSync(path.join(SHOTS, 'env.txt'), 'fonts: ' + JSON.stringify(fstat) + '\n');
    } catch (e) {}
    const heroInfo = await ev(() => {
      const h = document.querySelector('h1');
      const reg = document.querySelector('a[href="/business-pro/#register"]');
      const login = document.querySelector('a[href="/business-pro/#login"]');
      const r = h ? h.getBoundingClientRect() : null;
      return { h1: h ? h.textContent.trim().slice(0, 40) : '', fits: !!(r && r.left >= -1 && r.right <= innerWidth + 1), reg: !!reg, login: !!login, vw: innerWidth };
    });
    if (heroInfo && heroInfo.fits && heroInfo.reg && heroInfo.login) ok('landing hero + register/login CTAs fit phone width');
    else fail('landing hero + register/login CTAs fit phone width', JSON.stringify(heroInfo));
    await assertNoOverflow(page, 'landing phone', 'body');
    await shot('landing-phone');
    await page.setViewport(vp(1280, 800));
    await assertNoOverflow(page, 'landing desktop', 'body');
    await shot('landing-desktop');
    /* seed a legacy main-site account so the BP registration gate is entitled (local flow) */
    await ev(() => {
      try {
        localStorage.setItem('xamiy', JSON.stringify({ users: { 'qa@xamiy.test': { name: 'QA', plan: 'medium', proUntil: new Date(Date.now() + 864e5 * 30).toISOString(), secs: ['businesspro'], setup: 1, sec: 'personal' } }, sess: 'qa@xamiy.test', d: {}, p: { lang: 'ar', theme: 'dark' } }));
      } catch (e) {}
    });

    await page.setViewport(vp(360, 800));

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
    const drawerInfo = () => waitStable(page, () => { const sd = document.querySelector('#bp .side'); if (!sd) return null; const r = sd.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), vw: innerWidth, dir: document.documentElement.dir, cw: getComputedStyle(sd).width, mq: matchMedia('(max-width:900px)').matches, open: document.querySelector('#bp .shell')?.classList.contains('open') }; }, 'drawer settled', 8000);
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
    for (const pgName of ['about', 'security', 'support']) {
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

    /* 6) Admin app is now fully native Android (admin-app/android) — no web UI to screenshot here. */

    await browser.close();
    browser = null;
  } catch (e) {
    failures.push('harness: ' + e.message);
    try { fs.appendFileSync(path.join(SHOTS, 'env.txt'), 'failures: ' + JSON.stringify(failures) + '\n'); } catch (_) {}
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

  try { fs.appendFileSync(path.join(SHOTS, 'env.txt'), 'failures: ' + JSON.stringify(failures) + '\npageErrors: ' + JSON.stringify([...new Set(pageErrors)].slice(0, 5)) + '\n'); } catch (_) {}
  console.log('\n' + (failures.length ? `VISUAL OVERFLOW TEST FAILED (${failures.length}):` : 'VISUAL OVERFLOW TEST ALL PASSED'));
  failures.forEach((f) => console.log('  - ' + f));
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { console.error('VISUAL OVERFLOW TEST FATAL:', e.message); process.exit(2); });
