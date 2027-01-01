/* XAMİY UX v99 checks — WCAG text contrast for the design tokens plus static
 * guards for the three UX phases (44px touch targets, danger styling, safe-area,
 * skeleton loaders, toast Undo actions, persisted filters, lazy webfonts).
 * Runs inside `npm test`; pure file reads, no DOM needed.
 *   npm test (part of) / node tests/ux-contrast-test.js
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const ok = (m) => console.log('  ok ', m);

/* ---------- WCAG 2.x relative luminance + contrast ratio ---------- */
function lum(hex) {
  const c = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => {
    const v = parseInt(c.substr(i, 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
const ratio = (a, b) => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};
/* Pull `--name:#hex` out of the first `:root{...}` (or a given selector block). */
function token(css, name, selector) {
  const esc = (selector || ':root').replace(/[.*+?^${}()|[\]\\"']/g, '\\$&');
  const block = css.match(new RegExp(esc + '\\{([^}]*)\\}'));
  assert(block, 'block ' + (selector || ':root') + ' found in css');
  const m = block[1].match(new RegExp('--' + name + ':(#[0-9a-fA-F]{3,8})'));
  assert(m, '--' + name + ' defined in ' + (selector || ':root'));
  return m[1];
}
function checkPair(label, fg, bg, min) {
  const r = ratio(fg, bg);
  assert(r >= min, label + ': ' + fg + ' on ' + bg + ' = ' + r.toFixed(2) + ' (needs ≥ ' + min + ')');
  ok(label + ' ' + r.toFixed(2) + ':1 ≥ ' + min);
}

const appCss = read('assets/css/app.css');
const bpCss = read('assets/css/business-pro.css');
const uxCss = read('assets/css/ux-v99.css');

/* Main app, dark tokens (first :root) */
let tx = token(appCss, 'tx'), bg = token(appCss, 'bg'), c = token(appCss, 'c');
let mu = token(appCss, 'mu');
checkPair('main dark text/bg', tx, bg, 7);
checkPair('main dark text/card', tx, c, 7);
checkPair('main dark muted/bg', mu, bg, 4.5);
checkPair('main dark muted/card', mu, c, 4.5);
/* Main app, light tokens */
tx = token(appCss, 'tx', '[data-theme=light]'); bg = token(appCss, 'bg', '[data-theme=light]');
c = token(appCss, 'c', '[data-theme=light]'); mu = token(appCss, 'mu', '[data-theme=light]');
checkPair('main light text/bg', tx, bg, 7);
checkPair('main light text/card', tx, c, 7);
checkPair('main light muted/bg', mu, bg, 4.5);
checkPair('main light muted/card', mu, c, 4.5);
checkPair('main light border/bg (non-text)', token(appCss, 'b', '[data-theme=light]'), bg, 1.05);

/* BP dark + light (BP text token is --t; --c carries an alpha byte) */
tx = token(bpCss, 't'); bg = token(bpCss, 'bg'); c = token(bpCss, 'c'); mu = token(bpCss, 'mu');
checkPair('bp dark text/bg', tx, bg, 7);
checkPair('bp dark text/card', tx, c, 7);
checkPair('bp dark muted/bg', mu, bg, 4.5);
checkPair('bp dark muted/card', mu, c, 4.5);
tx = token(bpCss, 't', '[data-theme=light]'); bg = token(bpCss, 'bg', '[data-theme=light]');
c = token(bpCss, 'c', '[data-theme=light]'); mu = token(bpCss, 'mu', '[data-theme=light]');
checkPair('bp light text/bg', tx, bg, 7);
checkPair('bp light text/card', tx, c, 7);
checkPair('bp light muted/bg', mu, bg, 4.5);
checkPair('bp light muted/card', mu, c, 4.5);
/* Status colours carry text meaning in BP (ok / bad / wait) */
checkPair('bp ok text', token(bpCss, 'ok'), token(bpCss, 'bg'), 4.5);
checkPair('bp bad text', token(bpCss, 'bad'), token(bpCss, 'bg'), 4.5);
checkPair('bp wait text', token(bpCss, 'wait'), token(bpCss, 'bg'), 4.5);

/* ---------- Phase 1/2 static guards ---------- */
assert(uxCss.includes('--touch:44px') || uxCss.includes('--touch: 44px'), 'v99: 44px touch token defined');
assert(uxCss.includes('min-height:var(--touch)') && uxCss.includes('min-width:var(--touch)'), 'v99: coarse pointers get ≥44px targets');
assert(uxCss.includes('.tour-chip') && uxCss.includes('.tour-card'), 'v99: tour elements repositioned by class');
assert(uxCss.includes('safe-area-inset-bottom'), 'v99: bottom bars respect safe-area');
assert(uxCss.includes('.btn.danger') || uxCss.includes('.danger'), 'v99: danger button style exists');
assert(uxCss.includes('[aria-invalid="true"]'), 'v99: inline validation style exists');
assert(uxCss.includes('.skel'), 'v99: skeleton shimmer styles exist');
assert(uxCss.includes('.toast-act'), 'v99: toast action button styles exist');
assert(!/#side[^}]*display:none/.test(uxCss), 'v99: mobile bottom nav (#side) is not hidden');
ok('v99 css layer: touch targets, tour, safe-area, danger, validation, skeleton, toast actions');

const appJs = read('assets/js/app.js');
const bpJs = read('assets/js/business-pro.js');
const coreJs = read('assets/js/business-pro-core.js');
const presJs = read('assets/js/business-pro-presentations.js');
const officeJs = read('assets/js/business-pro-office.js');
const dashJs = read('assets/js/dashboard-v2.js');
const statsJs = read('assets/js/business-pro-stats.js');
const mainHtml = read('index.html');
const bpHtml = read('business-pro/index.html');
const sw = read('sw.js');

assert(appJs.includes('undoToastAct'), 'main: delete-toasts carry Undo actions');
assert(bpJs.includes('undoAction'), 'bp: delete-toasts carry Undo actions');
assert(appJs.includes('delTx') && appJs.includes('$mp('), 'main: plain money formatter retained for text contexts');
assert(appJs.includes('\\u2066') && appJs.includes('\\u2069'), 'main: money isolated with unicode bidi marks (v100)');
assert(!appJs.includes("'<bdi>'+$mp"), 'main: no literal bdi markup in the money formatter (v100)');
assert(appJs.includes('UX_FILTERS_KEY'), 'main: section filters persisted');
assert(appJs.includes('uxSkeletonHTML'), 'main: skeleton while lazy sections load');
assert(appJs.includes('xamiy-ux-filters-main-v99'), 'main: filter storage key present');
assert(bpJs.includes('BP_FILTERS_KEY'), 'bp: per-tool filters persisted');
assert(bpJs.includes('xamiy-bp-filters-v99'), 'bp: filter storage key present');
assert(bpJs.includes('bpSkeleton()'), 'bp: skeleton on first signed-in render');
assert(bpJs.includes('bpValidateField'), 'bp: inline field validation wired');
assert(coreJs.includes('ensureFont'), 'core: lazy webfont loader exported');
assert(presJs.includes('ensureFont('), 'presentations: fonts load on demand');
assert(officeJs.includes('ensureFont('), 'office brand: fonts load on demand');
assert(presJs.includes('danger') && presJs.includes('presDelDeck'), 'presentations: delete buttons are danger-styled');
assert(dashJs.includes("if(!total)return ''"), 'dashboard: empty balance donut hidden');
assert(!bpJs.includes('class="who"'), 'bp: owner/employee block removed from the top bar (v100)');
assert(!bpJs.includes('id="bpSyncSt"'), 'bp: sync-status icon removed from the top bar (v100)');
assert(!bpJs.includes('${backHtml}'), 'bp: header back button removed (v100)');
assert(!dashJs.includes("style:'currency'") && !appJs.includes("style:'currency',currency:U()"), 'money: no Intl currency-style formatting left (v100 suffix-code)');
assert(statsJs.includes('hasOps'), 'bp stats: zero-state KPIs hidden');
assert(statsJs.includes('xamiy-bp-stat-filter-v1'), 'bp stats: period filter persisted');
assert(mainHtml.includes('ux-v99.css'), 'main shell loads ux-v99.css');
assert(bpHtml.includes('ux-v99.css'), 'bp shell loads ux-v99.css');
assert(!bpHtml.includes('family=Amiri') && !bpHtml.includes('family=Playfair'), 'bp shell no longer eagerly loads decorative fonts');
assert(mainHtml.includes('id="topMenuBtn"') && mainHtml.includes('id="topMenu"'), 'v101: main overflow menu in shell');
assert(!mainHtml.includes('id="bvip"') && !mainHtml.includes('id="bth"') && !mainHtml.includes('id="bacc"') && !mainHtml.includes('id="bsec"') && !mainHtml.includes('id="bset"'), 'v101: old main top-bar buttons replaced by the menu');
assert(bpJs.includes('id="topMenuBtn"') && !bpJs.includes('bellwrap'), 'v101: BP header uses overflow menu, bell folded in');
assert(!bpJs.includes('undobtns'), 'v102: BP undo/redo buttons removed from the top bar');
assert(uxCss.includes('.tm-switch') && uxCss.includes('.topmenu-btn'), 'v102: glass menu switch + transparent dots styles');
assert(bpJs.includes('tm-theme-item') && bpJs.includes('bpTmThemeSync'), 'v102: BP theme switch stays in the open menu');
assert(mainHtml.includes('tm-switch') && mainHtml.includes('tm-theme-item'), 'v102: main theme switch in the menu');
assert(appJs.split("e.target.closest('#topMenuBtn')").length === 2, 'v103: main menu toggle listener registered exactly once (top level, not in applyP)');
assert(uxCss.includes('html[dir=rtl] .topmenu{left:0}') && uxCss.includes('html[dir=ltr] .topmenu{right:0}'), 'v104: overflow menu anchored physically per page direction (RTL off-screen fix)');
const __tmHull=mainHtml.slice(mainHtml.indexOf('id="topMenu"'));assert(__tmHull.indexOf('data-tm="support"')>__tmHull.indexOf('data-tm="tmSub"')&&__tmHull.indexOf('data-tm="support"')<__tmHull.indexOf('topmenu-sep'),'v115: main overflow menu - customer service under subscription status, before the divider');
const __bpHull=bpJs.slice(bpJs.indexOf('data-a="bpsub"'));assert(__bpHull.indexOf('href="/support/"')>=0&&__bpHull.indexOf('href="/support/"')<__bpHull.indexOf('topmenu-sep')&&bpJs.includes('headset:'),'v115: BP overflow menu - customer service under subscription status, before the divider');
assert(bpJs.includes("data-a=\"notifs\">${I('bell', 18)}")&&bpJs.includes("bell: 'M18 8A6"),'v116: BP menu notifications use the Personal bell icon');
assert(bpJs.includes('data-a="bpsub"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"'),'v116: BP menu subscription crown is filled like Personal');
assert(bpJs.includes("T('حسابي', 'My account')")&&bpJs.includes("LANG === 'ar' ? 'العربية' : 'English'")&&bpJs.includes("location.href='/#ref'\">${I('users', 18)}"),'v116: BP menu labels/icons match Personal (account, language value, referrals)');
assert(uxCss.includes('.topmenu-item svg{flex:none;color:var(--mu);stroke-width:2}'),'v116: menu icons share Personal stroke weight in both shells');
assert(!read('assets/css/site-pages.css').includes('left:-9999px')&&read('assets/css/site-pages.css').includes('clip-path:inset(50%)'),'v117: honeypot clipped in place, no off-screen abspos overflow');
assert(sw.includes('xamiy-v126') && sw.includes('site-pages.css') && !sw.includes('support-admin'), 'service worker v120: public PWA shell only — admin UI is NOT published on the site');
assert(read('assets/css/site-pages.css').includes('.sec a.btn{color:#fff}'), 'v109: section CTA buttons stay white (.sec a green-on-green bug)');
assert(read('assets/css/site-pages.css').includes('body{background:var(--bg);background:radial-gradient')&&read('assets/css/site-pages.css').includes('.sec{background:var(--c);background:color-mix')&&read('assets/css/site-pages.css').includes('@supports not ((background-clip:text)'), 'v113: solid fallbacks before color-mix in site-pages.css (blank page on engines without color-mix)');
assert(read('assets/css/site-pages.css').includes('text-size-adjust:100%')&&read('assets/css/site-pages.css').includes(';overflow-x:hidden')&&!read('assets/css/site-pages.css').includes('overflow-x:clip'),'v118: autosizing guard + main-app overflow setup (body hidden, no root clip)');
const __braces=(css)=>{let d=0;for(const ch of css){if(ch=='{')d++;else if(ch=='}'){d--;if(d<0)return false}}return d==0};
assert(__braces(read('assets/css/site-pages.css')), 'v108: site-pages.css braces balanced (unclosed-@media regression)');
for(const pg of ['about','security','apps']){const h=read(pg+'/index.html');assert(h.includes('/assets/css/site-pages.css')&&h.includes('langToggle')&&!h.includes('<style'),'v108: /'+pg+'/ uses shared stylesheet + language toggle, no broken inline style')}
assert(read('support/index.html').includes('<style>')&&read('support/index.html').includes('langToggle')&&!read('support/index.html').includes('site-pages.css'),'v119: /support/ fully self-contained (inline style, no shared sheet)');
assert(!/color-mix|backdrop-filter|9999px|position:sticky/.test(read('support/index.html')),'v119: support page uses no exotic CSS');
assert(read('support/index.html').includes('width:1px!important')&&read('assets/css/site-pages.css').includes('width:1px!important'),'v120: honeypot 1px width !important beats .supform input specificity');
assert(read('about/index.html').includes('عبدالله شاكر')&&read('about/index.html').includes('Abdullah Shaker')&&read('about/index.html').includes('كريم الأحمد')&&read('about/index.html').includes('Karim Al-Ahmad'), 'v108: About names the founders Abdullah Shaker & Karim Al-Ahmad');
assert(read('support/index.html').includes('supForm')&&read('support/index.html').includes('support_tickets'), 'v108: support form posts to support_tickets');
assert(read('support/index.html').includes('mailto:support@xamiy.com'), 'v110: support page publishes the direct support email');
assert(!read('assets/js/cloud-sync.js').includes('fetchSupportTickets')&&!read('assets/js/cloud-sync.js').includes('replySupportTicket')&&!read('assets/js/cloud-sync.js').includes('support-reply'), 'v112: support inbox data layer removed from the user app cloud sync');
assert(!appJs.includes('P.supin')&&!appJs.includes('supAdminBtn')&&!appJs.includes('fetchSupportTickets'), 'v112: support inbox removed from the personal shell');
const nativeMain=read('admin-app/android/app/src/main/java/com/xamiy/admin/MainActivity.java');
const nativeApi=read('admin-app/android/app/src/main/java/com/xamiy/admin/ApiClient.java');
const nativeWorker=read('admin-app/android/app/src/main/java/com/xamiy/admin/AdminAlertWorker.java');
assert(nativeMain.includes('hideSystemBars')&&nativeMain.includes('WindowInsetsController')&&nativeMain.includes('openDrawer')&&nativeMain.includes('adminExpanded')&&nativeMain.includes('showMembers')&&nativeMain.includes('showCodes')&&nativeMain.includes('Icons.FILTER')&&nativeMain.includes('showStats')&&nativeMain.includes('showActive'), 'native admin: immersive top bar + side drawer with collapsible admin section (codes / statistics / active users)');
assert(!read('.github/workflows/deploy.yml').includes('support-admin'), 'v112: site deploy does not publish any admin page');
assert(nativeApi.includes('is_xamiy_admin')&&nativeApi.includes('support_tickets')&&nativeApi.includes('/functions/v1/support-reply')&&nativeApi.includes('/rest/v1/profiles')&&nativeApi.includes('redeem_codes')&&nativeApi.includes('deleteOldTickets'), 'native admin: verifies is_xamiy_admin, manages tickets with 7-day purge + profiles + codes');
assert(read('admin-app/android/app/src/main/java/com/xamiy/admin/Icons.java').includes('class IconView')&&nativeMain.includes('Type.navigationBars()')&&!nativeMain.includes('setDecorFitsSystemWindows(false)')&&nativeMain.includes('drawerToken')&&nativeMain.includes('animateIn')&&read('admin-app/android/app/src/main/AndroidManifest.xml').includes('adjustResize'), 'native admin: classic app-colored status bar, hidden navigation bar, hand-drawn icons (no symbol glyphs), race-free drawer animation, resize-aware keyboard');
assert(nativeMain.includes('setOnApplyWindowInsetsListener')&&nativeMain.includes('localizeInput')&&nativeMain.includes('Type.ime()'), 'native admin: system bars stay hidden while the keyboard is open (navigation bar re-hidden while typing); inputs localize to the app language');
assert(nativeMain.includes('offsetMs'), 'iso parser handles PostgREST timezone offsets so active 7/30-day counts and member expiry are correct');
assert(nativeApi.includes('markCodeUsed')&&nativeMain.includes('openGiftPanel'), 'codes: gift flow applies the code plan to the recipient and marks the code used_by');
assert(nativeMain.includes('setStatusBarColor(0xFF0E1D13)')&&nativeMain.includes('topBar.setElevation'), 'native admin: system status bar uses the app color and the app bar is visually separated by elevation');
assert(read('admin-app/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml').includes('@drawable/ic_launcher_foreground')&&read('admin-app/android/app/src/main/res/drawable/ic_launcher_background.xml').includes('startColor')&&read('admin-app/android/app/src/main/res/drawable/ic_launcher_foreground.xml').includes('strokeLineCap'), 'app icon: adaptive dark-gradient background with green X tile (professional launcher icon)');
assert(nativeWorker.includes('support_tickets')&&nativeWorker.includes('/rest/v1/profiles')&&nativeWorker.includes('PeriodicWorkRequest')&&nativeWorker.includes('public static void schedule')&&nativeMain.includes('AdminAlertWorker.schedule')&&read('admin-app/android/app/build.gradle').includes('work-runtime'), 'native admin: background worker alerts on new tickets + new customers even when the app is closed');
assert(read('supabase/admin_console.sql').includes('admins read profiles')&&read('supabase/admin_console.sql').includes('admins manage redeem codes'), 'v112: admin console RLS policies mirrored in SQL');
assert(read('supabase/profiles_autocreate.sql').includes('handle_new_user')&&read('supabase/profiles_autocreate.sql').includes('on_auth_user_created'), 'profiles: signup trigger auto-creates a profile row so new users appear in admin immediately');
assert(nativeMain.includes('extends Activity')&&!nativeMain.includes('android.webkit')&&!nativeMain.includes('BridgeActivity')&&!nativeMain.includes('.loadUrl(')&&!read('admin-app/android/app/build.gradle').includes('capacitor')&&read('.github/workflows/build-admin-apk.yml').includes('assembleDebug')&&!read('.github/workflows/build-admin-apk.yml').includes('cap sync'), 'native admin: fully native Android app (com.xamiy.admin) — no WebView/Capacitor; APK workflow present');
assert(read('support/index.html').includes('support_tickets')&&!read('support/index.html').includes('support-admin'), 'v112: public support page stays visitor-only and does not link the admin inbox');
assert(read('supabase/functions/support-reply/index.ts').includes('support@xamiy.com')&&read('supabase/functions/support-reply/index.ts').includes('is_xamiy_admin'), 'v112: support-reply edge function remains admin-gated and sends from the official address');
assert(read('supabase/support_tickets.sql').includes('admins read support tickets'), 'v112: ticket admin RLS policies remain mirrored in SQL');
assert(appJs.includes("if(entitled(U())){openSection('businesspro');return}openVip()") && appJs.includes('await XCloudExtra.fetchPro()'), 'v107: section swap follows entitlement (not secs membership) and openBP refreshes the plan from cloud before gating');
assert(bpJs.includes('data-a="bpsub"') && bpJs.includes('bpsubGo') && !bpJs.includes("location.href='/#vip'"), 'v107: BP subscription opens an in-BP dialog instead of leaving to the personal section');
assert(!appJs.includes('sec=personal') && !bpJs.includes('sec=personal') && !read('business-pro/index.html').includes('sec=personal'), 'v107: clean URLs — no ?sec=personal anywhere');
assert(uxCss.includes('html[dir=rtl] .topmenu{direction:rtl}') && uxCss.includes('html[dir=ltr] .topmenu{direction:ltr}'), 'v106: overflow menu content follows page direction (main .bar .cs forces ltr)');
assert(uxCss.includes('@media(hover:hover){.topmenu-item:hover'), 'v106: menu item hover only on hover-capable devices (no sticky touch highlight)');
assert(uxCss.includes('#bp .bar{border-bottom:0}') && uxCss.includes('#bp .side{border-inline-end:0}') && uxCss.includes('#bp .sidefoot{border-top:0}'), 'v105: BP bar/sidebar edges removed');
assert(uxCss.includes('#bp .bar .logo{display:none}') && uxCss.includes('@media(max-width:900px){#bp .bar .logo{display:inline-block'), 'v105: BP bar carries the site name when the sidebar brand is hidden');
assert(bpJs.split('${brand}').length >= 3, 'v105: BP top bar renders the brand (in addition to public header + sidebar head)');
ok('v99 wiring: undo toasts, persisted filters, skeletons, validation, lazy fonts, danger, zero-states');

console.log('\nUX CONTRAST + GUARDS ALL PASSED');
