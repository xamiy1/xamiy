/* XAMİY Business Pro — interface.
   Cloud member access (Phase 3): employees sign in with their access key on any device;
   the server returns a sanitized company snapshot, and owner-managed fields (owner code
   hash, permissions, key state) are preserved server-side during member sync. Offline
   local login/storage remains as a fallback. */
(function () {
'use strict';

const CAT = window.BPCatalog;
const C = window.BPCore;
const { uid, num } = C;
const SESSION_KEY = 'xamiy-business-pro-session';
const app = document.getElementById('bp');
const dlg = document.getElementById('bp-dlg');

/* ---------- language and utilities ---------- */
let mainSite = {};
try { mainSite = JSON.parse(localStorage.getItem('xamiy'))?.p || {}; } catch (e) {}
let LANG = mainSite.lang === 'en' ? 'en' : 'ar';
try { LANG = localStorage.getItem('xamiy-bp-lang') || LANG; } catch (e) {}
const T = (ar, en) => (LANG === 'en' ? en : ar);
const L = (o) => (LANG === 'en' ? o.en || o.ar : o.ar || o.en);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => num(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const when = (iso) => new Date(iso).toLocaleString(LANG === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

/* ---------- icons ---------- */
const PATHS = { back: 'M19 12H5M12 19l-7-7 7-7', sync: 'M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5', redo: 'M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5', cal: 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM16 2v4M8 2v4M3 10h18', printer: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z', ban: 'M22 12A10 10 0 1 1 12 2a10 10 0 0 1 10 10ZM5.64 5.64l12.72 12.72',
  home: 'M3 11l9-8 9 8v10H3z',
  panel: 'M3 4h18v16H3zM9 4v16',
  gear: 'M20 7h-9M14 17H5M17 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6M7 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  out: 'M9 21H5V3h4M16 17l5-5-5-5M21 12H9',
  folder: 'M3 6h6l2 2h10v11H3z',
  inbox: 'M4 4h16l2 10v6H2v-6zM2 14h6l2 3h4l2-3h6',
  tool: 'M14 6a4 4 0 0 0 5 5l-9 9a2.8 2.8 0 0 1-4-4l9-9zM14 6l3-3a5 5 0 0 0-3 3',
  flow: 'M4 3h6v6H4zM14 15h6v6h-6zM7 9v5a4 4 0 0 0 4 4h3',
  users: 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M23 17a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  building: 'M4 21V3h11v18M15 9h5v12M2 21h20M8 7h3M8 11h3M8 15h3',
  store: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9M9 20v-6h6v6',
  sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M16 4v4M10 10v4M18 16v4',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  menu: 'M4 6h16M4 12h16M4 18h16',
  x: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  check: 'M5 13l4 4L19 7',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  upload: 'M12 16V4M7 9l5-5 5 5M4 21h16',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  eyeOff: 'M2 2l20 20M10.6 10.6a3 3 0 0 0 4.2 4.2M9.9 5.2A11 11 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.9-.7',
  key: 'M8 11a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 13l9-9M17 8l3 3M14 11l2 2',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  link: 'M9 15l6-6M10 6l2-2a4 4 0 0 1 6 6l-2 2M14 18l-2 2a4 4 0 0 1-6-6l2-2',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
  chart: 'M4 20V4M4 20h16M8 16v-5M12 16V7M16 16v-8',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  table: 'M3 5h18v14H3zM3 10h18M9 10v9',
  board: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z',
  screen: 'M3 4h18v12H3zM8 20h8M12 16v4',
  wand: 'M4 20L16 8M14 6l4 4M19 3v4M17 5h4M6 4v3M4.5 5.5h3',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  code: 'M9 7l-5 5 5 5M15 7l5 5-5 5',
  minus: 'M5 12h14',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z',
  crown: 'M3 18h18l-1.6-9.2L14 13l-2-6.2L10 13l-5.4-4.2z',
  headset: 'M3 14v-3a9 9 0 0 1 18 0v3M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7zM21 14h-3a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-7z',
  bell: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
  userAcc: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2',
  share2: 'M18 5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  unlink: 'M10 6l2-2a4 4 0 0 1 6 6l-2 2M14 18l-2 2a4 4 0 0 1-6-6l2-2M4 4l16 16',
  swap: 'M17 2l4 4-4 4M3 11v1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3',
  cart: 'M3 4h3l2 11h10l3-8H7M9 20h.01M18 20h.01',
  box: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',
  next: 'M5 5l9 7-9 7zM19 5v14',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  camera: 'M3 7h13v10H3zM16 10l5-3v10l-5-3M7 11h.01',
  volume: 'M4 9h4l5-5v16l-5-5H4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12',
  mute: 'M4 9h4l5-5v16l-5-5H4zM17 9l5 6M22 9l-5 6'
};
const I = (name, size = 20) => `<svg class="i i-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

/* ---------- appearance (same choices as the main site) ---------- */
const COLORS = ['#6c8cff', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#64748b'];
const FONTS = ['Cairo', 'Tajawal', 'Almarai', 'Inter', 'Poppins'];
const PHOTOS = ['1464822759023-fed622ff2c3b', '1519608487953-e999c86e7455', '1448375240586-882707db888b', '1462331940025-496dfbfc7564', '1500375592092-40eb2168fd21', '1486406146926-c627a92ad1ab', '1509316785289-025f5b846b35', '1470252649378-9c29740c9fa8'];
const BGS = ['plain', 'grad', 'grid', 'dots', 'aurora', 'mesh', 'waves', 'glass', ...PHOTOS.map((_, i) => 'photo' + (i + 1))];
const BG_NAMES = () => ({ plain: T('سادة', 'Plain'), grad: T('تدرج', 'Gradient'), grid: T('شبكة', 'Grid'), dots: T('نقاط', 'Dots'), aurora: T('شفق', 'Aurora'), mesh: T('ألوان متداخلة', 'Mesh'), waves: T('أمواج', 'Waves'), glass: T('زجاج', 'Glass') });
const MOTIONS = ['slide', 'fade', 'zoom', 'rise', 'none'];
const pick = (v, list, d) => (list.includes(v) ? v : d);
const uiDefaults = () => ({ theme: mainSite.theme === 'light' ? 'light' : 'dark', color: pick(mainSite.color, COLORS, '#6c8cff'), font: pick(mainSite.font, FONTS, 'Cairo'), bg: pick(mainSite.bg, BGS, 'aurora'), motion: pick(mainSite.mo, MOTIONS, 'slide') });

/* ---------- state ---------- */
let DB = C.load();
try {
  if (window.XIDB && XIDB.available()) XIDB.get(C.DB_KEY).then((rec) => {
    if (!rec || typeof rec.t !== 'number' || typeof rec.v !== 'string') return;
    let st = 0; try { st = parseInt(localStorage.getItem('xamiy-bp-t') || '0', 10) || 0; } catch (e) {}
    if (rec.t <= st) return;
    let parsed; try { parsed = JSON.parse(rec.v); } catch (e) { return; }
    if (!parsed || !Array.isArray(parsed.companies)) return;
    DB = parsed;
    try { localStorage.setItem(C.DB_KEY, rec.v); localStorage.setItem('xamiy-bp-t', String(rec.t)); } catch (e) {}
    let rl = false; try { rl = !!sessionStorage.getItem('xamiy-bp-idb-rl'); if (!rl) sessionStorage.setItem('xamiy-bp-idb-rl', '1'); } catch (e) { rl = true; }
    if (!rl) { try { location.reload(); return; } catch (e) {} }
    try { if (typeof render === 'function') render(); } catch (e) {}
  }).catch(() => {});
} catch (e) {}
let session = null;
try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch (e) {}
const BP_META_KEY = 'xamiy-bp-cloud-meta-v1';
const MEMBER_KEY = 'xamiy-bp-member-key';
let bpMeta = {};
try { bpMeta = JSON.parse(localStorage.getItem(BP_META_KEY)) || {}; } catch (e) {}
let bpClient = null, ownerSyncTimer = null, memberSyncTimer = null, bpSyncBusy = false;
const bpMetaSave = () => { try { localStorage.setItem(BP_META_KEY, JSON.stringify(bpMeta)); } catch (e) {} };
const bpCompanyMeta = (id, patch) => { if (!id) return {}; if (patch) { bpMeta[id] = { ...(bpMeta[id] || {}), ...patch }; bpMetaSave(); } return bpMeta[id] || {}; };
const bpMemberKey = () => { try { return sessionStorage.getItem(MEMBER_KEY) || ''; } catch (e) { return ''; } };
const bpSetMemberKey = (k) => { try { k ? sessionStorage.setItem(MEMBER_KEY, k) : sessionStorage.removeItem(MEMBER_KEY); } catch (e) {} };
function bpSupabase() {
  if (bpClient) return bpClient;
  try {
    const cfg = window.XAM_SUPA;
    if (!cfg?.url || !cfg?.anonKey || !window.supabase?.createClient) return null;
    bpClient = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  } catch (e) { return null; }
  return bpClient;
}
const setSession = (s) => {
  session = s;
  if (s) { try { navigator.storage?.persist?.().catch(() => {}); } catch (e) {} }
  try { s ? sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)) : sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  if (!s) bpSetMemberKey('');
  try { if (s?.role === 'owner') queueBpSync(); else if (s?.role === 'employee' && bpCompanyMeta(s.company).dirty) queueBpSync(); } catch (e) {}
};
function writeDB() {
  const str = JSON.stringify(DB), t = Date.now();
  let ok = false;
  try { localStorage.setItem(C.DB_KEY, str); ok = true; } catch (e) {}
  if (ok) { try { localStorage.setItem('xamiy-bp-t', String(t)); } catch (e) {} }
  let idbOk = false;
  try { if (window.XIDB && XIDB.available()) { XIDB.set(C.DB_KEY, { t, v: str }).catch(() => {}); idbOk = true; } } catch (e) {}
  if (!ok && !idbOk) { toast(T('تعذر الحفظ: مساحة المتصفح ممتلئة', 'Could not save: browser storage is full'), true); return false; }
  return true;
}
function save() {
  if (!writeDB()) return false;
  if (session?.company) bpCompanyMeta(session.company, { dirty: true });
  queueBpSync();
  return true;
}
const co = () => DB.companies.find((c) => c.id === session?.company);
/* ---------- v90: global undo / redo (company snapshots) + overdue tasks ---------- */
const undoStack = [], redoStack = [];
function pushUndo(label) {
  const c = co(); if (!session || !c) return;
  undoStack.push({ cid: c.id, label: label || '', snap: JSON.stringify(c) });
  if (undoStack.length > 25) undoStack.shift();
  redoStack.length = 0;
}
function applySnap(cid, snap) {
  DB = C.load();
  const i = DB.companies.findIndex((x) => x.id === cid);
  if (i < 0) return false;
  try { DB.companies[i] = JSON.parse(snap); } catch (e) { return false; }
  return save();
}
function doUndo() {
  if (!session || view.name === 'builder') return; // the visual editor keeps its own history
  const e = undoStack.pop();
  if (!e) return toast(T('لا شيء للتراجع عنه', 'Nothing to undo'));
  const cur = co(); if (cur && cur.id === e.cid) redoStack.push({ cid: e.cid, label: e.label, snap: JSON.stringify(cur) });
  if (applySnap(e.cid, e.snap)) { render(); toast((e.label ? e.label + ' — ' : '') + T('تم التراجع', 'Undone')); }
}
function doRedo() {
  if (!session || view.name === 'builder') return;
  const e = redoStack.pop();
  if (!e) return toast(T('لا شيء لإعادة تنفيذه', 'Nothing to redo'));
  const cur = co(); if (cur && cur.id === e.cid) undoStack.push({ cid: e.cid, label: e.label, snap: JSON.stringify(cur) });
  if (applySnap(e.cid, e.snap)) { render(); toast((e.label ? e.label + ' — ' : '') + T('أُعيد التنفيذ', 'Redone')); }
}
const lateTasks = () => (((co() || {}).tasks) || []).filter((t) => !t.done && t.due && t.due < today());
/* ---------- unified XAMİY account (main site) ---------- */
/* Unified XAMİY account (Batch U2): Supabase session first (cached in
   'xamiy-main-cache' by bpRefreshMain), legacy SPA local record as fallback
   so pre-existing browsers keep working offline/locally. */
let _bpMainCache = null;
function mainAccount() {
  try {
    if (_bpMainCache && _bpMainCache.email) return _bpMainCache;
    const c = JSON.parse(localStorage.getItem('xamiy-main-cache') || 'null');
    if (c && c.email && c.user) return { email: c.email, user: c.user };
    const d = JSON.parse(localStorage.getItem('xamiy'));
    if (d && d.sess && d.users && d.users[d.sess]) return { email: d.sess, user: d.users[d.sess] };
  } catch (e) {}
  return null;
}
async function bpRefreshMain() {
  const cl = bpSupabase(); if (!cl) return null;
  try {
    const { data } = await cl.auth.getSession();
    const u = data && data.session && data.session.user;
    if (!u) return null;
    const { data: p } = await cl.from('profiles').select('email,name,plan,pro_until,plan_since,bp_trial_start,created_at').eq('id', u.id).maybeSingle();
    _bpMainCache = { email: (p && p.email) || u.email, user: p ? { name: p.name, email: p.email, plan: p.plan, proUntil: p.pro_until, planSince: p.plan_since, bpTrialStart: p.bp_trial_start, createdAt: p.created_at } : {} };
    try { localStorage.setItem('xamiy-main-cache', JSON.stringify({ email: _bpMainCache.email, user: _bpMainCache.user })); } catch (e) {}
    return _bpMainCache;
  } catch (e) { return null; }
}
function bpAuthErr(error) {
  const m = String((error && (error.message || error.code)) || '').toLowerCase();
  if (m.includes('already') || m.includes('registered') || m.includes('exists')) return T('الحساب موجود مسبقًا — سجّل الدخول بدلًا من إنشاء حساب جديد.', 'This account already exists — log in instead of signing up again.');
  if (m.includes('invalid login') || m.includes('invalid_credentials')) return T('البريد أو كلمة المرور غير صحيحة.', 'Wrong email or password.');
  if (m.includes('confirm') && m.includes('email')) return T('أكّد بريدك الإلكتروني أولًا من رابط التأكيد المُرسل إليك.', 'Please confirm your email first via the link we sent you.');
  if (m.includes('password')) return T('كلمة المرور لا تستوفي الشروط.', 'The password does not meet the requirements.');
  if (m.includes('network') || m.includes('fetch')) return T('تعذّر الاتصال بالخادم. تحقق من الإنترنت وحاول مجددًا.', 'Could not reach the server. Check your connection and try again.');
  return T('تعذّر إتمام العملية. حاول مجددًا.', 'Could not complete the operation. Please try again.');
}
function bpRankOf(u) { try { if (!u || !u.proUntil || new Date(u.proUntil) <= new Date()) return 0; const p = u.plan || ''; if (p === 'normal') return 1; if (p === 'medium') return 2; return 3; } catch (e) { return 0; } }
function bpTrialOk(u) { try { if (!u) return false; const r = bpRankOf(u); if (r >= 2) return true; const st = u.bpTrialStart ? new Date(u.bpTrialStart) : (u.planSince ? new Date(u.planSince) : (u.createdAt ? new Date(u.createdAt) : null)); if (!st || isNaN(st)) return false; return Date.now() < st.getTime() + 3 * 864e5 + 12 * 36e5; } catch (e) { return false; } }
function entitledMain(u) {
  if (!u) return false;
  if (bpTrialOk(u)) return true; // same rule as the main app's entitled(): Medium+ full, Normal 3-day trial + 12h grace
  // Legacy records from before the plan system (secs was the entitlement, no trial footprint on the record).
  if (!u.proUntil && !u.planSince && !u.bpTrialStart && Array.isArray(u.secs)) return u.secs.includes('businesspro') || u.secs.includes('business') || u.secs.includes('advanced');
  return false;
}
function bpSubModal() {
  const ma = mainAccount(), u = ma && ma.user;
  const rank = u ? bpRankOf(u) : 0;
  const planName = rank >= 3 ? T('المميزة', 'Premium') : rank == 2 ? T('المتوسطة', 'Medium') : rank == 1 ? T('العادية', 'Normal') : T('مجاني', 'Free');
  const money = (v) => '$' + (v % 1 ? v.toFixed(2).replace(/0$/, '') : v);
  let status = '';
  if (!u) status = `<p class="wide">${T('سجّل الدخول بحساب XAMİY هنا لعرض اشتراكك وتفعيل خطتك.', 'Sign in with your XAMİY account here to view your subscription and activate your plan.')}</p><div class="wide actions">${btn(T('تسجيل الدخول بحساب XAMİY', 'Log in with XAMİY account'), 'accountLoginGo', '', 'primary block')}</div>`;
  else {
    const days = u.proUntil && new Date(u.proUntil) > new Date() ? Math.ceil((new Date(u.proUntil) - Date.now()) / 864e5) : 0;
    const until = days ? new Date(u.proUntil).toLocaleDateString(LANG == 'ar' ? 'ar' : 'en-GB') : '';
    const bpAccess = entitledMain(u) ? (rank >= 2 ? T('قسم Business Pro مفعّل بالكامل في حسابك.', 'Business Pro is fully active on your account.') : T('تجربة Business Pro نشطة حاليًا.', 'Your Business Pro trial is currently active.')) : T('قسم Business Pro يتطلب خطة متوسطة أو مميزة، أو تجربة 3 أيام مع الخطة العادية.', 'Business Pro requires a Medium or Premium plan, or the 3-day Normal-plan trial.');
    status = `<section class="panel wide"><h3>${I('crown', 18)} ${esc(planName)}${days ? ` · ${T('نشطة حتى', 'active until')} ${esc(until)} (${fmt(days)} ${T('يوم', 'days')})` : ''}</h3><p class="muted">${bpAccess}</p></section>`;
  }
  const card = (nm, price, feat, need) => `<section class="panel"><h3>${nm}</h3><b>${money(price)}</b><small> ${T('شهريًا', 'per month')}</small><p class="muted">${feat}</p><p class="small muted">${T('3 أشهر', '3 months')}: ${money(Math.round(price * 2.75 * 100) / 100)} · ${T('سنوي', 'yearly')}: ${money(Math.round(price * 9.25 * 100) / 100)}</p>${rank == need ? `<button type="button" class="btn" disabled>${T('خطتك الحالية', 'Current plan')}</button>` : rank > need ? `<button type="button" class="btn" disabled>${T('مشمولة في خطتك', 'Included in your plan')}</button>` : btn(T('ترقية / شراء', 'Upgrade / buy'), 'bpsubGo', '', 'primary block')}</section>`;
  modal(T('الاشتراك', 'Subscription'), status + (u ? `<div class="wide actions">${btn(T('استرداد رمز خطة', 'Redeem a plan code'), 'redeemOpen', '', 'primary block')}</div>` : '') + card(T('العادية', 'Normal'), 15, T('تجربة Business Pro مجانية لمدة 3 أيام.', 'Free 3-day Business Pro trial.'), 1) + card(T('المتوسطة', 'Medium'), 30, T('Business Pro كاملًا مع كل مزايا العادية.', 'Full Business Pro access with everything in Normal.'), 2) + card(T('المميزة', 'Premium'), 50, T('أعلى الحدود وكل مزايا المتوسطة.', 'Highest limits and everything in Medium.'), 3));
}
function ownedCompanies(email) { const em = String(email || '').toLowerCase(); return DB.companies.filter((c) => (c.ownerEmail || '').toLowerCase() === em || (c.email || '').toLowerCase() === em); }
const me = () => co()?.employees.find((e) => e.id === session?.employee);
const isOwner = () => session?.role === 'owner';
const userId = () => (isOwner() ? 'owner' : session.employee);
const allTools = () => C.allTools(co());
const tool = (id) => C.toolById(co(), id);
const dept = (id) => co().depts.find((d) => d.id === id);
const emp = (id) => co().employees.find((e) => e.id === id);
const deptOf = (toolId) => co().depts.find((d) => d.tools.some((t) => t.id === toolId));
// 0 none, 1 view, 2 add & edit, 3 also delete. Being named in a signature step grants viewing.
const level = (t) => (isOwner() ? 1 : me()?.noKey ? 0 : Math.max(num(me()?.perms?.[t.id]), C.isSigner(t, me()?.id) ? 1 : 0));
const myDepts = () => co().depts.filter((d) => isOwner() || d.tools.some((t) => level(t)));
const myTools = () => allTools().filter((t) => level(t));
const canSign = (t, row) => { const s = C.nextStep(t, row); return !!s && (isOwner() || (!me()?.noKey && C.maySign(s, me().id, level(t)))); };
const canCreate = (t) => isOwner() || (C.flowOf(t).length ? C.maySign(C.flowOf(t)[0], me().id, level(t)) : level(t) >= 2);
const canEdit = (t) => !C.flowOf(t).length && (isOwner() || level(t) >= 2);
const pending = () => (isOwner() ? allTools().flatMap((t) => t.rows.filter((r) => C.nextStep(t, r)).map((r) => ({ t, r })))
  : myTools().flatMap((t) => t.rows.filter((r) => canSign(t, r)).map((r) => ({ t, r }))));


/* ---------- cloud member access (Phase 3) ---------- */
const bpValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim().toLowerCase());
function bpCleanCompanyForCloud(company) {
  const c = JSON.parse(JSON.stringify(company || {}));
  delete c._bpUpdatedAt;
  return c;
}
async function bpFetchMemberCompany(key) {
  const cl = bpSupabase(); if (!cl) return null;
  try {
    const r = await cl.rpc('bp_login_with_key', { p_key: C.normKey(key) });
    if (!r || r.error || !r.data || !r.data.company || !r.data.employeeId) return null;
    const company = C.memberSnapshot(r.data.company, r.data.employeeId);
    const emp = (company.employees || []).find((e) => e.id === r.data.employeeId);
    if (!emp || !emp.active || emp.noKey) return null;
    return { company, employeeId: r.data.employeeId, updatedAt: r.data.serverUpdatedAt || r.data.updated_at || '' };
  } catch (e) { return null; }
}
function bpApplyMemberSnapshot(fresh, key) {
  if (!fresh?.company?.id) return false;
  DB = C.load();
  const i = DB.companies.findIndex((c) => c.id === fresh.company.id);
  if (i >= 0) DB.companies[i] = fresh.company; else DB.companies.push(fresh.company);
  if (!writeDB()) return false;
  bpCompanyMeta(fresh.company.id, { updatedAt: fresh.updatedAt || '', dirty: false });
  if (key) bpSetMemberKey(C.normKey(key));
  return true;
}
async function bpPullMemberCompanies() {
  const cl = bpSupabase(); if (!cl) return;
  try {
    const ses = await cl.auth.getSession();
    if (!ses?.data?.session?.user) return;
    bpSyncMark('sync');
    const r = await cl.rpc('bp_list_member_companies');
    if (r?.error || !Array.isArray(r.data) || !r.data.length) { if (session) bpSyncMark('ok'); return; }
    DB = C.load();
    let changed = false;
    for (const item of r.data) {
      if (!item?.company?.id || !item.employeeId) continue;
      const snap = C.memberSnapshot(item.company, item.employeeId);
      const i = DB.companies.findIndex((c) => c.id === snap.id);
      if (i >= 0 && bpCompanyMeta(snap.id).dirty) continue; // never clobber unsynced local edits
      if (i >= 0 && JSON.stringify(DB.companies[i]) === JSON.stringify(snap)) { bpCompanyMeta(snap.id, { updatedAt: item.serverUpdatedAt || item.updated_at || '' }); continue; }
      if (i >= 0) DB.companies[i] = snap; else DB.companies.push(snap);
      bpCompanyMeta(snap.id, { updatedAt: item.serverUpdatedAt || item.updated_at || '', dirty: false });
      changed = true;
    }
    if (changed && writeDB() && session) { bpSyncMark('ok'); if (!(dlg && dlg.open)) render(); }
    else if (session) bpSyncMark('ok');
  } catch (e) {}
}
async function bpSyncMemberRegistry(cl, comp) {
  try {
    const rows = (comp.employees || []).filter((e) => bpValidEmail(e.email) && !e.noKey).map((e) => ({
      company_id: String(comp.id), email: String(e.email).trim().toLowerCase(), employee_id: e.id,
      access: { employeeId: e.id, active: !!e.active, perms: e.perms || {}, via: 'owner' }
    }));
    if (rows.length) {
      const r = await cl.from('bp_members').upsert(rows, { onConflict: 'company_id,email' });
      if (r?.error) throw r.error;
    }
    const ex = await cl.from('bp_members').select('email').eq('company_id', String(comp.id));
    const want = new Set(rows.map((r) => r.email));
    for (const row of (ex?.data || [])) {
      if (!want.has(String(row.email).toLowerCase())) await cl.from('bp_members').delete().eq('company_id', String(comp.id)).eq('email', row.email);
    }
  } catch (e) { try { console.warn('[bp-cloud] member registry sync failed', e); } catch (_) {} }
}
async function syncOwnerCompanyNow() {
  if (bpSyncBusy || !session || session.role !== 'owner') return { ok: false, skipped: true };
  const cl = bpSupabase(); if (!cl) return { ok: false, skipped: true };
  const comp = co(); if (!comp?.codeHash) return { ok: false, skipped: true }; // never upload a sanitized member snapshot as owner
  bpSyncBusy = true; bpSyncMark('sync');
  const sent = JSON.stringify(comp);
  try {
    const ses = await cl.auth.getSession();
    const user = ses?.data?.session?.user;
    if (!user) return { ok: false, skipped: true };
    const payload = bpCleanCompanyForCloud(comp);
    const r = await cl.from('bp_companies').upsert(
      { id: String(comp.id), owner_id: user.id, owner_email: user.email, data: payload, updated_at: new Date().toISOString() },
      { onConflict: 'id' }).select('updated_at').single();
    if (r?.error) throw r.error;
    const nowComp = co();
    const changedAgain = !!(nowComp && JSON.stringify(nowComp) !== sent);
    bpCompanyMeta(comp.id, { updatedAt: r.data?.updated_at || '', dirty: changedAgain });
    bpSyncMark('ok');
    await bpSyncMemberRegistry(cl, payload);
    if (changedAgain) queueBpSync();
    return { ok: true };
  } catch (e) {
    bpSyncMark('err');
    if (/duplicate employee key/.test(String(e?.message || ''))) {
      try { toast(T('تعارض مفتاح موظف مع الخادم — لن تتم مزامنة هذا المفتاح. أعد إصدار مفتاح جديد للموظف المعني.', 'An employee key conflicts with the server — this key will not sync. Reissue a new key for that employee.'), true); } catch (_) {}
    }
    try { console.warn('[bp-cloud] owner sync failed', e); } catch (_) {}
    return { ok: false, error: e };
  }
  finally { bpSyncBusy = false; }
}
// Issuance guard for the cross-owner corner case: two owners on disconnected
// devices can independently mint the identical key (local checks cannot see
// each other). When the owner is signed in to Supabase, a key is revealed only
// after the server accepts it; a global duplicate reissues a fresh key first,
// so the colliding key is never handed to an employee.
async function bpEnsureKeySynced(company, emp, code, shownKey) {
  for (let i = 0; i < 5; i++) {
    const r = await syncOwnerCompanyNow();
    if (!r || r.ok || r.skipped) return shownKey;
    if (!/duplicate employee key/.test(String(r.error?.message || r.error || ''))) return shownKey;
    shownKey = await C.setEmployeeKey(company, emp, code, keyPeersFor(emp.id));
    save();
  }
  return shownKey;
}
async function syncMemberCompanyNow() {
  if (bpSyncBusy || !session || session.role !== 'employee' || !session.cloud) return;
  const key = bpMemberKey(); if (!key) return;
  const cl = bpSupabase(); if (!cl) return;
  const comp = co(); if (!comp) return;
  const meta = bpCompanyMeta(comp.id);
  if (!meta.updatedAt) return;
  bpSyncBusy = true; bpSyncMark('sync');
  const sent = JSON.stringify(comp);
  try {
    const payload = C.memberSnapshot(comp, session.employee);
    const r = session.account
      ? await cl.rpc('bp_sync_my_member_company', { p_company_id: comp.id, p_data: payload, p_base_updated_at: meta.updatedAt })
      : await cl.rpc('bp_sync_member_company', { p_key: key, p_company_id: comp.id, p_data: payload, p_base_updated_at: meta.updatedAt });
    if (r?.error) throw r.error;
    const data = r.data || {};
    if (data.ok) {
      const nowComp = co();
      const changedAgain = !!(nowComp && JSON.stringify(nowComp) !== sent);
      bpCompanyMeta(comp.id, { updatedAt: data.updated_at || data.serverUpdatedAt || meta.updatedAt, dirty: changedAgain });
      bpSyncMark('ok');
      if (changedAgain) queueBpSync();
      return;
    }
    if (data.event === 'invalid') {
      bpSetMemberKey('');
      bpCompanyMeta(comp.id, { dirty: false });
      setSession(null);
      go('home');
      toast(T('تم إيقاف مفتاح العضو أو تغييره من الشركة.', 'Your member key was disabled or replaced by the company.'), true);
      return;
    }
    if (data.event === 'conflict') {
      toast(T('تغيّرت بيانات الشركة على الخادم. ستُحدّث نسختك من السحابة، ولن تُحفظ التغييرات غير المرسلة.', 'Company data changed on the server. Your copy will be refreshed from the cloud; unsent changes were not saved.'), true);
      const fresh = await bpFetchMemberCompany(key);
      if (fresh && bpApplyMemberSnapshot(fresh, key) && session) render();
      else bpCompanyMeta(comp.id, { dirty: true });
    }
  } catch (e) { bpSyncMark('err'); try { console.warn('[bp-cloud] member sync failed', e); } catch (_) {} }
  finally { bpSyncBusy = false; }
}
function queueBpSync() {
  if (!session?.company) return;
  if (session.role === 'owner') {
    clearTimeout(ownerSyncTimer);
    ownerSyncTimer = setTimeout(() => { if (bpSyncBusy) queueBpSync(); else syncOwnerCompanyNow(); }, 700);
  } else if (session.role === 'employee' && session.cloud) {
    clearTimeout(memberSyncTimer);
    memberSyncTimer = setTimeout(() => { if (bpSyncBusy) queueBpSync(); else syncMemberCompanyNow(); }, 700);
  }
}
window.addEventListener('online', () => { bpPeriodicPull(); queueBpSync(); });
let bpSyncTxt = '', bpSyncCls = '';
function bpSyncMark(st) {
  if (st === 'sync') { bpSyncTxt = T('جارٍ التحديث…', 'Updating…'); bpSyncCls = 'sync'; }
  else if (st === 'ok') { bpSyncTxt = T('تمت المزامنة', 'Synced') + ' ' + new Date().toLocaleTimeString(LANG === 'ar' ? 'ar' : 'en', { hour: '2-digit', minute: '2-digit' }); bpSyncCls = 'ok'; }
  else if (st === 'err') { bpSyncTxt = T('تعذّرت المزامنة', 'Sync failed'); bpSyncCls = 'err'; }
  const el = document.getElementById('bpSyncSt');
  if (el) { el.innerHTML = I('sync', 15); el.title = bpSyncTxt; el.setAttribute('aria-label', bpSyncTxt); el.className = 'syncst ' + bpSyncCls; }
}
async function bpPullOwnerCompany() {
  if (bpSyncBusy || !session || session.role !== 'owner' || !co()) return;
  if (bpCompanyMeta(session.company).dirty) return; // never clobber unsynced local edits
  const cl = bpSupabase(); if (!cl) return;
  try {
    const r = await cl.from('bp_companies').select('data,updated_at').eq('id', String(session.company)).single();
    if (r?.error || !r.data?.data?.id) return;
    bpSyncMark('sync');
    const server = r.data.data, meta0 = bpCompanyMeta(session.company);
    if (meta0.updatedAt && r.data.updated_at && String(r.data.updated_at) <= String(meta0.updatedAt)) { bpSyncMark('ok'); return; }
    DB = C.load();
    const i = DB.companies.findIndex((c) => c.id === server.id);
    if (i >= 0) DB.companies[i] = server; else DB.companies.push(server);
    if (!writeDB()) return;
    bpCompanyMeta(server.id, { updatedAt: r.data.updated_at || '', dirty: false });
    bpSyncMark('ok');
    if (session && !(dlg && dlg.open)) render();
  } catch (e) {}
}
async function bpPeriodicPull() {
  try {
    if (!session || bpSyncBusy || (dlg && dlg.open)) return;
    if (session.role === 'employee') await bpPullMemberCompanies();
    else if (session.role === 'owner') await bpPullOwnerCompany();
  } catch (e) {}
}
setInterval(bpPeriodicPull, 60000);

function prefs() {
  const c = co(), id = userId();
  c.prefs ||= {};
  const p = (c.prefs[id] ||= {});
  p.ui = Object.assign(uiDefaults(), p.ui);
  return p;
}
function applyUI() {
  const ui = session && co() ? prefs().ui : uiDefaults();
  const h = document.documentElement;
  h.lang = LANG; h.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  h.dataset.theme = ui.theme === 'light' ? 'light' : 'dark';
  h.dataset.bg = pick(ui.bg, BGS, 'aurora');
  h.dataset.mo = pick(ui.motion, MOTIONS, 'slide');
  h.style.setProperty('--a', pick(ui.color, COLORS, '#6c8cff'));
  h.style.setProperty('--f', `'${pick(ui.font, FONTS, 'Cairo')}', system-ui, sans-serif`);
  const photo = PHOTOS[+h.dataset.bg.slice(5) - 1];
  h.style.setProperty('--photo', photo ? `url('https://images.unsplash.com/photo-${photo}?auto=format&fit=crop&w=2000&q=80')` : 'none');
}

/* ---------- field display ---------- */
const val = (t, r, f) => C.value(co(), t, r, f);
const isNum = (t, f) => C.isNumeric(co(), t, f);
const rowLabel = (t, row) => String(row.values[t.fields[0]?.k] ?? '') || '#' + row.id.slice(0, 4);
function plain(t, row, f) {
  const v = val(t, row, f);
  if (f.type === 'check') return v ? T('نعم', 'Yes') : T('لا', 'No');
  if (f.type === 'link') { const x = tool(f.target), r = x?.rows.find((y) => y.id === v); return r ? rowLabel(x, r) : '—'; }
  if (v === null) return T('خطأ', 'Error');
  if (v === '' || v === undefined) return '—';
  return isNum(t, f) ? fmt(v) : String(v);
}
const show = (t, row, f) => esc(plain(t, row, f));
const total = (t, f) => C.doneRows(t).reduce((s, r) => s + num(val(t, r, f)), 0);
const stateBadge = (t, r) => {
  if (r.voided) return `<span class="badge bad">${T('مبطل', 'Voided')}</span>`;
  if (r.rejected) return `<span class="badge bad">${T('مرفوض', 'Rejected')}</span>`;
  const s = C.nextStep(t, r);
  return s ? `<span class="badge wait">${T('بانتظار', 'Waiting')}: ${esc(s.name)}</span>` : `<span class="badge ok">${T('معتمد', 'Approved')}</span>`;
};

/* ---------- ui helpers ---------- */
let toastTimer;
/* v99: toast(msg, bad, {label, fn}) shows a clickable action (Undo/Open) for longer. */
function toast(msg, bad, action) {
  let el = document.getElementById('bp-toast');
  if (!el) { el = document.createElement('p'); el.id = 'bp-toast'; el.setAttribute('role', 'status'); }
  const host = dlg.open ? dlg : document.body; // an open dialog covers the page
  if (el.parentNode !== host) host.appendChild(el);
  el.textContent = '';
  const txt = document.createElement('span'); txt.textContent = msg; el.appendChild(txt);
  if (action && action.label && typeof action.fn === 'function') {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-act-bp'; b.textContent = action.label;
    b.addEventListener('click', () => { el.className = ''; clearTimeout(toastTimer); try { action.fn(); } catch (e) {} });
    el.appendChild(b);
    el.className = (bad ? 'on bad has-act' : 'on has-act');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.className = ''), 6500);
    return;
  }
  el.className = bad ? 'on bad' : 'on';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.className = ''), 3200);
}
const undoAction = () => ({ label: T('تراجع', 'Undo'), fn: () => doUndo() });
/* v99: skeleton shown while the first signed-in screen renders / data loads. */
const bpSkeleton = () => `<div class="shell" role="status" aria-label="${esc(T('جارٍ التحميل', 'Loading'))}"><div class="content"><main><div class="skel skel-hero" aria-hidden="true"></div><div class="skel-grid" aria-hidden="true">${'<div class="skel skel-card"></div>'.repeat(4)}</div><div class="skel skel-line" style="width:62%" aria-hidden="true"></div><div class="skel skel-line" style="width:38%" aria-hidden="true"></div></main></div></div>`;
/* v99: inline validation — mark a field invalid as the user types (required
   empty, number below its min, malformed email); clear it once fixed. */
function bpValidateField(el) {
  if (!el || !el.matches?.('input,select,textarea')) return;
  let bad = false;
  if (el.type === 'checkbox') bad = false;
  else if (el.required && !String(el.value || '').trim()) bad = true;
  else if (el.type === 'number' && el.value !== '' && (Number.isNaN(+el.value) || (el.min !== '' && +el.value < +el.min))) bad = true;
  else if (el.type === 'email' && el.value && !/^\S+@\S+\.\S+$/.test(el.value)) bad = true;
  if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
}
document.addEventListener('input', (e) => { bpValidateField(e.target); });
document.addEventListener('focusin', (e) => { const el = e.target; if (el?.matches?.('input[type="number"]') && !el.hasAttribute('inputmode')) el.setAttribute('inputmode', 'decimal'); });
const field = (label, name, attrs = '', v = '') => `<label><span>${label}</span><input name="${name}" value="${esc(v)}"${/type="number"/.test(attrs) && !/inputmode/.test(attrs) ? ' inputmode="decimal"' : ''} ${attrs}></label>`;
const area = (label, name, v = '', attrs = '') => `<label class="wide"><span>${label}</span><textarea name="${name}" rows="3" ${attrs}>${esc(v)}</textarea></label>`;
const select = (label, name, options, v = '', attrs = '') => `<label><span>${label}</span><select name="${name}" ${attrs}>${options.map(([o, text]) => `<option value="${esc(o)}"${String(o) === String(v) ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
const check = (label, name, on, v = '1') => `<label class="check"><input type="checkbox" name="${name}" value="${esc(v)}"${on ? ' checked' : ''}><span>${label}</span></label>`;
const btn = (text, action, arg = '', cls = '', extra = '') => `<button type="button" class="btn ${cls}" data-a="${action}" data-id="${esc(arg)}" ${extra}>${text}</button>`;
const ibtn = (icon, label, action, arg = '', cls = '', extra = '') => btn(I(icon, 17), action, arg, 'icon ' + cls, `aria-label="${esc(label)}" title="${esc(label)}" ${extra}`);
const backBtn = (action, id) => `<button type="button" class="backbtn" data-a="${action}" data-id="${esc(id || '')}" aria-label="${T('رجوع', 'Back')}" title="${T('رجوع', 'Back')}">${I('back', 17)}</button>`;
const empty = (icon, text, action = '') => `<div class="empty">${I(icon, 40)}<p>${text}</p>${action}</div>`;
const pageHead = (title, sub = '', actions = '') => `<div class="pagehead"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;

/* Eye toggle on every secret field, plus the live requirements meter for a new owner code. */
function pwEyes(root) {
  root.querySelectorAll('input[type=password]:not([data-eye])').forEach((inp) => {
    inp.dataset.eye = '1';
    const box = document.createElement('span'); box.className = 'pwbox';
    inp.after(box); box.appendChild(inp);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pweye-bp'; b.innerHTML = I('eye', 16);
    const label = () => b.setAttribute('aria-label', inp.type === 'password' ? T('إظهار الرمز', 'Show code') : T('إخفاء الرمز', 'Hide code'));
    b.addEventListener('click', () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.innerHTML = I(show ? 'eyeOff' : 'eye', 16); label(); inp.focus(); });
    label(); box.appendChild(b);
  });
}
const bpPwRules = (w) => [[T('9 أحرف على الأقل', 'At least 9 characters'), w.length >= 9], [T('حرف كبير على الأقل', 'At least one uppercase letter'), /[A-Z]/.test(w)], [T('حرف صغير على الأقل', 'At least one lowercase letter'), /[a-z]/.test(w)], [T('رمز على الأقل', 'At least one symbol'), /[^A-Za-z0-9]/.test(w)]];
function bpPwMeter(inp) {
  const w = inp?.value || '', rules = bpPwRules(w), n = rules.filter((r) => r[1]).length;
  const fill = document.querySelector('#bp-pwfill'), lab = document.querySelector('#bp-pwlab'), list = document.querySelector('#bp-pwreq');
  if (fill) { fill.style.width = [6, 26, 48, 72, 100][n] + '%'; fill.style.background = ['#ef4444', '#f97316', '#eab308', '#84cc16', '#22c55e'][n]; }
  if (lab) lab.textContent = [T('ضعيف', 'Weak'), T('ضعيف', 'Weak'), T('متوسط', 'Fair'), T('جيد', 'Good'), T('قوي جداً', 'Very strong')][n];
  if (list) rules.forEach((r, k) => { const li = list.children[k]; if (li) li.className = r[1] ? 'ok' : ''; });
}

let dlgSubmit = null;
/* ---------- v93: modal draft preservation (create forms keep typed values across accidental closes) ---------- */
let bpDraftDk;
function bpDraftKeyNow() {
  if (bpDraftDk === null) return null;
  if (typeof bpDraftDk === 'string') return 'xamiy-bp-draft:' + bpDraftDk;
  if (view.name === 'builder') return null;
  const title = (dlg.querySelector('.dhead h2') || {}).textContent || '';
  return 'xamiy-bp-draft:' + view.name + ':' + (view.tool || '') + ':' + title;
}
function bpDraftCapture() {
  try {
    const key = bpDraftKeyNow(); if (!key || !dlgSubmit) return;
    const form = dlg.querySelector('form'); if (!form) return;
    const vals = {}; let any = false;
    form.querySelectorAll('[name]').forEach((el) => { if (el.type === 'password' || el.type === 'file') return; const v = el.type === 'checkbox' ? el.checked : el.value; if (v !== '' && v !== false) any = true; vals[el.name] = v; });
    if (!any) return;
    const txt = JSON.stringify(vals);
    if (txt.length < 20000) sessionStorage.setItem(key, txt);
  } catch (e) {}
}
function bpDraftClear() { try { const key = bpDraftKeyNow(); if (key) sessionStorage.removeItem(key); } catch (e) {} }
function bpDraftApply() {
  try {
    const key = bpDraftKeyNow(); if (!key) return;
    const raw = sessionStorage.getItem(key); if (!raw) return;
    const vals = JSON.parse(raw), form = dlg.querySelector('form'); if (!form) return;
    Object.entries(vals).forEach(([k, v]) => { const el = form.elements[k]; if (!el || el.type === 'password' || el.type === 'file') return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; });
  } catch (e) {}
}
function modal(title, body, onSubmit, okText = T('حفظ', 'Save'), draftKey) {
  bpDraftDk = draftKey;
  dlgSubmit = onSubmit ? (form) => { bpDraftClear(); return onSubmit(form); } : null;
  dlg.innerHTML = `<form method="dialog"><header class="dhead"><h2>${title}</h2>${backBtn('close', '')}</header>
    <div class="grid">${body}</div><p class="err" role="alert"></p>
    ${onSubmit ? `<div class="actions end"><button class="btn primary">${okText}</button>${btn(T('إلغاء', 'Cancel'), 'close')}</div>` : ''}</form>`;
  if (!dlg.open) dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', '');
  if (onSubmit) bpDraftApply();
  const entry = onSubmit ? '.grid input:not([type=password]):not([type=checkbox]), .grid select, .grid textarea' : '[data-a="edSection"]';
  if (dlg.querySelector(entry)) window.XTips?.attach(dlg.querySelector('form'), LANG);
}
function closeModal() { bpDraftDk = undefined; dlgSubmit = null; if (dlg.open) dlg.close ? dlg.close() : dlg.removeAttribute('open'); dlg.innerHTML = ''; }
const fail = (form, msg) => { const e = form.querySelector('.err'); if (e) e.textContent = msg; else toast(msg, true); };
const data = (form) => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]));
const confirmBox = (msg, yes) => modal(T('تأكيد', 'Confirm'), `<p class="wide">${msg}</p>`, () => { closeModal(); yes(); }, T('نعم، تابع', 'Yes, continue'));
const nameModal = (title, v, then) => modal(title, field(T('الاسم', 'Name'), 'name', 'required maxlength="60"', v), (form) => { closeModal(); then(data(form).name); });

/* ---------- security code gate ---------- */
const attempts = {};
async function checkCode(company, code) {
  const a = (attempts[company.id] ||= { n: 0, until: 0 });
  if (Date.now() < a.until) throw new Error(T('محاولات كثيرة، انتظر دقيقة', 'Too many attempts, wait a minute'));
  if ((await C.derive(code.toUpperCase(), company.salt)) === company.codeHash) { a.n = 0; return true; }
  if (++a.n >= 5) { a.n = 0; a.until = Date.now() + 60000; }
  return false;
}
function askCode(title, then) {
  modal(title, `<p class="wide muted">${T('أدخل رمز الأمان لإثبات أنك مالك الشركة.', 'Enter the security code to prove you own the company.')}</p>${field(T('رمز الأمان', 'Security code'), 'code', 'type="password" autocomplete="off" required dir="ltr"')}`,
    async (form) => {
      const code = data(form).code;
      if (!(await checkCode(co(), code))) return fail(form, T('رمز الأمان غير صحيح', 'Wrong security code'));
      closeModal(); then(code.toUpperCase());
    }, T('تأكيد', 'Confirm'));
}

/* ---------- owner login lockout: 3 tries -> 3 minutes, again -> 30 minutes, then email-code proof ---------- */
const LOCK_KEY = 'xamiy-bp-lock-v1';
const lockDB = () => { try { return JSON.parse(localStorage.getItem(LOCK_KEY)) || {}; } catch (e) { return {}; } };
const lockSave = (db) => { try { localStorage.setItem(LOCK_KEY, JSON.stringify(db)); } catch (e) {} };
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
function bpLock(email) {
  const db = lockDB(), L = db[email]; if (!L) return {}; const now = Date.now();
  if (L.verify) return { verify: 1 };
  if (L.until > now) return { locked: L.until - now };
  if (L.until) { L.until = 0; if (L.lvl >= 3) { L.verify = 1; lockSave(db); return { verify: 1 }; } lockSave(db); }
  return {};
}
function bpLockFail(email) {
  const db = lockDB(), L = db[email] || (db[email] = { n: 0, lvl: 1, until: 0, verify: 0 }); L.n++;
  if (L.n >= 3) {
    L.n = 0; L.lvl += 1; L.until = Date.now() + (L.lvl >= 3 ? 1800000 : 180000); lockSave(db);
    return T(L.lvl >= 3 ? 'رمز خاطئ 3 مرات مجدداً — قُفل الحساب لمدة 30 دقيقة' : 'رمز خاطئ 3 مرات — قُفل الحساب لمدة 3 دقائق', L.lvl >= 3 ? 'Wrong code 3 times again — account locked for 30 minutes' : 'Wrong code 3 times — account locked for 3 minutes');
  }
  lockSave(db); return T(`رمز غير صحيح — محاولات متبقية: ${3 - L.n}`, `Wrong code — attempts left: ${3 - L.n}`);
}
function bpLockClear(email) { const db = lockDB(); delete db[email]; lockSave(db); }
function bpVerifyModal(email) {
  modal(T('إثبات الهوية مطلوب', 'Identity verification required'),
    `<p class="wide muted">${T('بعد انتهاء مدة القفل يجب إثبات هويتك برمز أمان نرسله إلى بريد الشركة: ', 'After the lock expires, prove your identity with a security code sent to the company email: ')}<b dir="ltr">${esc(email)}</b></p>
    <div class="wide actions">${btn(T('إرسال رمز الأمان', 'Send security code'), 'bpSendCode', email, 'sm primary')}</div>
    <div class="wide codemail-bp" hidden><div class="cmhead-bp">${I('mail', 15)}<span>${T('صندوق وارد تجريبي', 'Demo inbox')}</span></div><b class="code" dir="ltr"></b><small>${T('في الخدمة الفعلية يصل الرمز عبر البريد الإلكتروني؛ في هذه النسخة التجريبية يظهر هنا. ينتهي بعد 10 دقائق.', 'In the live service the code arrives by email; in this demo build it appears here. It expires in 10 minutes.')}</small></div>`
    + field(T('رمز الأمان المرسل إلى البريد', 'Code sent to the email'), 'code', 'required maxlength="6" inputmode="numeric" dir="ltr" autocomplete="one-time-code"'),
    async (form) => {
      const code = data(form).code.replace(/\D/g, '');
      DB = C.load();
      const c = DB.companies.find((x) => x.email.toLowerCase() === email);
      const db = lockDB(), L = db[email];
      if (!c || !L?.vc) return fail(form, T('رمز الأمان غير صحيح أو انتهت صلاحيته.', 'Wrong or expired security code.'));
      if (Date.now() > L.vc.exp) return fail(form, T('انتهت صلاحية الرمز. اطلب رمزاً جديداً.', 'The code expired. Request a new one.'));
      if ((await C.derive('vc:' + code, email)) !== L.vc.h) {
        L.vc.tries++; if (L.vc.tries >= 3) delete L.vc; lockSave(db);
        return fail(form, T('رمز الأمان غير صحيح.', 'Wrong security code.'));
      }
      bpLockClear(email); closeModal(); setSession({ company: c.id, role: 'owner' }); go('dash');
      toast(T('تم إثبات الهوية بنجاح.', 'Identity verified.'));
    }, T('تأكيد الهوية', 'Verify identity'));
}

/* ---------- public screens ---------- */
let view = { name: 'home' };
let drawer = false, customizing = false;
/* Refresh restore: remember the current screen (per tab) and reopen it after a reload. */
const BP_VIEW_KEY = 'xamiy-bp-view';
const BP_VIEW_SAVE = ['stats', 'office', 'contact', 'presentations', 'dash', 'dept', 'tool', 'inbox', 'builder', 'templates', 'flows', 'staff', 'profile', 'settings', 'tasks', 'gsearch'];
function bpSaveView() {
  try {
    if (!BP_VIEW_SAVE.includes(view.name)) return;
    sessionStorage.setItem(BP_VIEW_KEY, JSON.stringify({ name: view.name, dept: view.dept || '', tool: view.name === 'tool' ? (view.tool || '') : '' }));
  } catch (e) {}
}
function bpLoadView() {
  try {
    const sv = JSON.parse(sessionStorage.getItem(BP_VIEW_KEY) || 'null');
    if (sv && BP_VIEW_SAVE.includes(sv.name)) {
      view = { name: sv.name };
      if (sv.dept) view.dept = String(sv.dept);
      if (sv.tool) view.tool = String(sv.tool);
    }
  } catch (e) {}
}
/* v99: per-tool record filters (search, status, sort, calendar) persist across
   sessions in localStorage, keyed by tool id. */
const BP_FILTERS_KEY = 'xamiy-bp-filters-v99';
const bpFiltersLoad = () => { try { return JSON.parse(localStorage.getItem(BP_FILTERS_KEY) || '{}') || {}; } catch (e) { return {}; } };
function bpFiltersSave() {
  if (!view.tool) return;
  try {
    const all = bpFiltersLoad();
    all[view.tool] = { q: view.q || '', rf: view.rf || 'all', sort: view.sort || null, cal: !!view.cal, calM: view.calM || '' };
    localStorage.setItem(BP_FILTERS_KEY, JSON.stringify(all));
  } catch (e) {}
}
function bpFiltersApply(toolId) {
  try {
    const f = bpFiltersLoad()[toolId];
    if (!f) return;
    view.q = f.q || ''; view.rf = f.rf || 'all';
    if (f.sort && f.sort.k) view.sort = f.sort;
    view.cal = !!f.cal; if (f.calM) view.calM = f.calM;
  } catch (e) {}
}
const go = (name, extra) => { view = Object.assign({ name }, extra); drawer = false; customizing = false; document.body.style.overflow = ''; if (name === 'tool' && extra?.tool) bpFiltersApply(extra.tool); bpSaveView(); render(); window.scrollTo?.(0, 0); };

const brand = '<a href="/" class="logo">XAMİY <em>Business Pro</em></a>';
const publicHeader = (right) => `<header class="top">${brand}<div class="actions">${right}${btn(LANG === 'ar' ? 'EN' : 'عربي', 'lang', '', 'ghost sm')}</div></header>`;

function bpQuickBlock() {
  if (session) return '';
  const ma = mainAccount();
  if (!ma) return `<section class="panel gate"><h3>${T('حساب XAMİY أولاً', 'XAMİY account first')}</h3><p>${T('أنشئ حسابك مجاناً هنا ثم فعّل قسم Business Pro، وبعدها تدخل هنا مباشرة — ويمكنك امتلاك أكثر من شركة ومتجر تحت الحساب نفسه.', 'Create your free account here, enable the Business Pro section, then come straight here — you can own several companies and stores under one account.')}</p><div class="actions center">${btn(T('إنشاء حساب XAMİY مجاناً', 'Create a free XAMİY account'), 'go', 'account', 'primary')}</div></section>`;
  if (!entitledMain(ma.user)) return `<section class="panel gate"><p>${T('قسم Business Pro يتطلب خطة مناسبة: متوسطة أو بريميوم للدخول الكامل، أو تجربة 3 أيام مع الخطة العادية. فعّل خطتك من حسابك ثم عد إلى هنا.', 'The Business Pro section requires a suitable plan: Medium or Premium for full access, or a 3-day trial with the Normal plan. Activate your plan from your account, then come back here.')}</p><div class="actions center"><a class="btn primary" href="/">${T('فتح حسابي في XAMİY', 'Open my XAMİY account')}</a></div></section>`;
  const owned = ownedCompanies(ma.email);
  if (!owned.length) return `<section class="doors"><button class="door" data-a="go" data-id="quick">${I('building', 28)}<span><b>${T('أنشئ شركتك أو متجرك الأول', 'Create your first company or store')}</b><small>${T('بحساب XAMİY نفسه', 'With your XAMİY account')}</small></span>${I('arrow', 18)}</button></section>`;
  return `<section class="doors">${owned.map((c) => `<button class="door" data-a="bpQuick" data-id="${c.id}">${I(c.kind === 'store' ? 'store' : 'building', 28)}<span><b>${esc(c.name)}</b><small>${T('دخول بحساب XAMİY — ', 'Enter with your XAMİY account — ')}${c.kind === 'store' ? T('متجر', 'Store') : T('شركة', 'Company')}</small></span>${I('arrow', 18)}</button>`).join('')}<button class="door" data-a="go" data-id="quick">${I('plus', 28)}<span><b>${T('شركة أو متجر جديد', 'New company or store')}</b><small>${T('أضف نشاطاً آخر إلى حسابك', 'Add another business to your account')}</small></span>${I('arrow', 18)}</button></section>`;
}
function home() {
  const feature = (icon, title, text) => `<article class="feature">${I(icon, 24)}<h3>${title}</h3><p>${text}</p></article>`;
  return publicHeader(`<a class="btn ghost" href="/">${T('الرئيسية', 'Home')}</a>`) + `<main class="wrap">
  <section class="hero"><span class="eyebrow">${T('نظام إدارة الشركات', 'Company operating system')}</span>
    <h1>${T('شركتك كلها في نظام واحد', 'Your whole company in one system')}</h1>
    <p>${T('ابنِ الأقسام، اربط الأدوات، وحدّد من يوقّع على كل عملية قبل اعتمادها.', 'Build departments, link tools and decide who signs each operation before it counts.')}</p>
    <div class="actions center">${btn(T('إنشاء شركة', 'Create a company') + I('arrow', 18), 'go', 'register', 'light lg')}${btn(T('إنشاء حساب XAMİY', 'Create XAMİY account'), 'go', 'account', 'lg')}</div>
    <div class="stats"><div><b>${fmt(CAT.templates.length)}</b><span>${T('قالب أداة', 'tool templates')}</span></div><div><b>${CAT.industries.length - 1}</b><span>${T('مجال عمل', 'industries')}</span></div><div><b>${CAT.variants.length}</b><span>${T('طرق استخدام', 'ways to use')}</span></div></div></section>
  ${bpQuickBlock()}
  <section class="doors">
    <button class="door" data-a="go" data-id="accountLogin">${I('userAcc', 28)}<span><b>${T('دخول بحساب XAMİY', 'Log in with XAMİY account')}</b><small>${T('بالبريد وكلمة المرور', 'Email and password')}</small></span>${I('arrow', 18)}</button>
    <button class="door" data-a="go" data-id="owner">${I('building', 28)}<span><b>${T('دخول المالك', 'Owner login')}</b><small>${T('بالبريد ورمز الأمان', 'Email and security code')}</small></span>${I('arrow', 18)}</button>
    <button class="door" data-a="go" data-id="employee">${I('key', 28)}<span><b>${T('دخول الموظف', 'Employee login')}</b><small>${T('بمفتاح المرور', 'With your access key')}</small></span>${I('arrow', 18)}</button>
  </section>
  <section class="features">
    ${feature('link', T('أدوات مترابطة', 'Linked tools'), T('المبيعات تقرأ من المنتجات، والمجاميع تتحدث تلقائياً.', 'Sales read from products and totals update on their own.'))}
    ${feature('flow', T('تواقيع على مراحل', 'Staged signatures'), T('مدير المبيعات ينشئ، والمحاسب يحتسب، ثم تُعتمد.', 'The sales manager creates, the accountant prices, then it is final.'))}
    ${feature('chart', T('لوحة تخصصها أنت', 'Your own dashboard'), T('اختر الإحصائيات والألوان والخلفية والترتيب.', 'Choose statistics, colors, background and order.'))}
  </section>
  <p class="notice">${I('lock', 18)}<span>${T('البيانات محفوظة في هذا المتصفح، وتُزامن إلى السحابة مع حساب مالك الشركة عند تفعيل المزامنة؛ يدخل الموظفون بمفتاح المرور من أجهزتهم.', 'Data is stored in this browser and synced to the company owner’s cloud account when sync is active; employees sign in with their access key on their own devices.')}</span></p></main>`;
}

function login() {
  const door = (kind, icon, title, sub) => `<button class="door" data-a="go" data-id="${kind}">${I(icon, 28)}<span><b>${title}</b><small>${sub}</small></span>${I('arrow', 18)}</button>`;
  return publicHeader(backBtn('go', 'home')) + `<main class="wrap narrow"><h2 class="center">${T('تسجيل الدخول', 'Log in')}</h2>
    <section class="doors">${door('accountLogin', 'userAcc', T('دخول بحساب XAMİY', 'Log in with XAMİY account'), T('بالبريد وكلمة المرور', 'Email and password'))}${door('owner', 'building', T('دخول المالك', 'Owner login'), T('بالبريد ورمز الأمان', 'Email and security code'))}${door('employee', 'key', T('دخول الموظف', 'Employee login'), T('بمفتاح المرور', 'With your access key'))}</section>
    <div class="actions center">${btn(T('إنشاء حساب شركتك', 'Create your company account'), 'go', 'account', 'primary')}</div></main>`;
}

function authScreen(kind) {
  const owner = kind === 'owner';
  return publicHeader(backBtn('go', 'home')) + `<main class="wrap narrow"><form class="panel authform" data-f="${kind}">
    <span class="bigicon">${I(owner ? 'building' : 'key', 30)}</span><h2>${owner ? T('دخول المالك', 'Owner login') : T('دخول الموظف', 'Employee login')}</h2>
    <div class="stack">${owner ? field(T('بريد الشركة', 'Company email'), 'email', 'type="email" required dir="ltr" autocomplete="username"') + field(T('رمز الأمان', 'Security code'), 'code', 'type="password" required dir="ltr" autocomplete="current-password"')
      : field(T('مفتاح المرور', 'Access key'), 'key', 'required dir="ltr" autocomplete="off" placeholder="XXXX-XXXX-XXXX-XXXX"') + `<p class="muted">${T('لا تملك مفتاحاً؟ اطلبه من مالك الشركة.', 'No key? Ask the company owner.')}</p>`}</div>
    <p class="err" role="alert"></p><button class="btn primary block lg">${T('دخول', 'Log in')}</button></form></main>`;
}

function accountScreen() {
  return publicHeader(backBtn('go', 'home')) + `<main class="wrap narrow"><form class="panel authform" data-f="account">
    <span class="bigicon">${I('building', 30)}</span><h2>${T('إنشاء حساب XAMİY', 'Create your XAMİY account')}</h2>
    <p class="muted">${T('الاسم الكامل والبريد وكلمة المرور. بيانات الشركة اختيارية — أضفها الآن أو لاحقًا من داخل النظام.', 'Full name, email and password. Company details are optional — add them now or later inside the system.')}</p>
    <div class="stack">${field(T('الاسم الكامل', 'Full name'), 'fullName', 'required maxlength="80" autocomplete="name"') + field(T('البريد الإلكتروني', 'Email'), 'email', 'type="email" required dir="ltr" autocomplete="username"') + field(T('كلمة المرور', 'Password'), 'password', 'type="password" required dir="ltr" autocomplete="new-password"')}
    <p class="muted">${T('بيانات الشركة (اختياري)', 'Company details (optional)')}</p>
    ${field(T('اسم الشركة', 'Company name'), 'coName', 'maxlength="80"') + field(T('عنوان الشركة', 'Company address'), 'coAddress', 'maxlength="160"') + field(T('بريد الشركة', 'Company email'), 'coEmail', 'type="email" dir="ltr"') + select(T('التخصص / مجال العمل', 'Specialty / industry'), 'coIndustry', industryOptions(), 'retail')}</div>
    <p class="err" role="alert"></p><button class="btn primary block lg">${T('إنشاء الحساب', 'Create account')}</button>
    <p class="center muted">${T('لديك حساب بالفعل؟', 'Already have an account?')} <a href="#accountLogin" data-a="go" data-id="accountLogin"><b>${T('تسجيل الدخول', 'Log in')}</b></a></p></form></main>`;
}
function accountLoginScreen() {
  return publicHeader(backBtn('go', 'home')) + `<main class="wrap narrow"><form class="panel authform" data-f="accountLogin">
    <span class="bigicon">${I('userAcc', 30)}</span><h2>${T('دخول بحساب XAMİY', 'Log in with XAMİY account')}</h2>
    <div class="stack">${field(T('البريد الإلكتروني', 'Email'), 'email', 'type="email" required dir="ltr" autocomplete="username"') + field(T('كلمة المرور', 'Password'), 'password', 'type="password" required dir="ltr" autocomplete="current-password"')}</div>
    <p class="err" role="alert"></p><button class="btn primary block lg">${T('دخول', 'Log in')}</button>
    <p class="center muted">${T('ليس لديك حساب بعد؟', 'No account yet?')} <a href="#account" data-a="go" data-id="account"><b>${T('أنشئ حساب شركتك', 'Create your company account')}</b></a></p></form></main>`;
}
function accountDoneScreen() {
  return publicHeader(backBtn('go', 'home')) + `<main class="wrap narrow"><section class="panel center"><span class="bigicon">${I('mail', 30)}</span><h2>${T('تحقق من بريدك الإلكتروني', 'Check your email')}</h2><p>${T('أرسلنا رابط تأكيد إلى بريدك. فعّل حسابك من الرابط، ثم سجّل الدخول هنا لإكمال إعداد شركتك.', 'We sent a confirmation link to your email. Activate your account from it, then log in here to finish setting up your company.')}</p><div class="actions center">${btn(T('تسجيل الدخول', 'Log in'), 'go', 'accountLogin', 'primary')}</div></section></main>`;
}

const industryOptions = () => CAT.industries.map((i) => [i.id, L(i)]);
const companyFields = (c) => select(T('نوع النشاط', 'Business type'), 'kind', [['company', T('شركة', 'Company')], ['store', T('متجر', 'Store')]], c.kind || 'company') + field(T('اسم الشركة', 'Company name'), 'name', 'required maxlength="80"', c.name) +
  select(T('مجال العمل', 'Industry'), 'industry', industryOptions(), c.industry) +
  field(T('العنوان', 'Address'), 'address', 'required maxlength="160"', c.address) +
  field(T('عدد الموظفين', 'Number of employees'), 'size', 'type="number" min="1" max="1000000" required', c.size);
const contactFields = (c) => field(T('هاتف التواصل', 'Contact phone'), 'phone', 'type="tel" required maxlength="30" dir="ltr"', c.phone) +
  field(T('البريد الإلكتروني', 'Email'), 'email', 'type="email" required maxlength="120" dir="ltr"', mainAccount()?.email || c.email) +
  field(T('الموقع أو حساب التواصل (اختياري)', 'Website or social account (optional)'), 'web', 'maxlength="160" dir="ltr"', c.web) +
  area(T('لمحة بسيطة عن الشركة', 'Short description'), 'about', c.about, 'maxlength="600" required');

let draft = {};
function quickCreate() {
  const ma = mainAccount();
  if (!ma || !entitledMain(ma.user)) return register();
  try { if (localStorage.getItem('xamiy-adv-bpquick') === '0') return register(); } catch (e) {}
  return publicHeader(backBtn('go', 'home')) + `<main class="wrap narrow"><form class="panel authform" data-f="quick"><span class="bigicon">${I('building', 30)}</span><h2>${T('إنشاء سريع: شركة أو متجر جديد', 'Quick create: new company or store')}</h2><p class="muted">${T('تحت حساب XAMİY نفسه: الاسم والنوع والمجال فقط، ثم كلمة مرور حسابك مرة واحدة لتوليد رمز أمان الشركة.', 'Under your XAMİY account: name, type and industry only, then your account password once to generate the company security code.')}</p><div class="stack">${field(T('اسم الشركة أو المتجر', 'Company or store name'), 'name', 'required maxlength="80"', (function(){try{return localStorage.getItem('xamiy-adv-defco')||''}catch(e){return ''}})()) + select(T('نوع النشاط', 'Business type'), 'kind', [['company', T('شركة', 'Company')], ['store', T('متجر', 'Store')]]) + select(T('مجال العمل', 'Industry'), 'industry', industryOptions()) + field(T('كلمة مرور حساب XAMİY', 'Your XAMİY account password'), 'pass', 'type="password" required dir="ltr" autocomplete="current-password"')}</div><p class="err" role="alert"></p><div class="actions"><button class="btn primary">${T('إنشاء النشاط', 'Create business')}</button>${btn(T('المعالج الكامل', 'Full wizard'), 'go', 'register', 'ghost')}</div></form></main>`;
}
function register() {
  const ma = mainAccount();
  const gatePanel = (title, text, href, cta) => publicHeader(backBtn('go', 'home')) + `<main class="wrap narrow"><section class="panel center"><span class="bigicon">${I('user', 30)}</span><h2>${title}</h2><p>${text}</p><div class="actions center"><a class="btn primary" href="${href}">${cta}</a><a class="btn ghost" href="/">${T('الموقع الرئيسي', 'Main site')}</a></div></section></main>`;
  if (!ma) return gatePanel(T('أنشئ حساب XAMİY أولاً', 'Create a XAMİY account first'), T('أنشئ حسابك مجانًا هنا (الاسم الكامل والبريد وكلمة المرور — وبيانات شركتك اختيارية) ثم أنشئ شركتك أو متجرك، ليبقى كل شيء تحت حساب واحد ويمكنك امتلاك أكثر من نشاط.', 'Create your free account here (full name, email and password — company details optional), then create your company or store, so everything stays under one account and you can own several businesses.'), '#account', T('إنشاء حسابي المجاني', 'Create my free account'));
  if (!entitledMain(ma.user)) return publicHeader(backBtn('go', 'home')) + `<main class="wrap narrow"><section class="panel center"><span class="bigicon">${I('crown', 30)}</span><h2>${T('فعّل Business Pro في حسابك', 'Enable Business Pro in your account')}</h2><p>${T('قسم Business Pro يتطلب خطة مناسبة: متوسطة أو بريميوم للدخول الكامل، أو تجربة 3 أيام مع الخطة العادية. فعّل خطتك من نافذة الاشتراك أو باسترداد رمز، ثم عد هنا لإنشاء شركتك أو متجرك.', 'The Business Pro section requires a suitable plan: Medium or Premium for full access, or a 3-day trial with the Normal plan. Activate your plan from the subscription dialog or by redeeming a code, then come back to create your company or store.')}</p><div class="actions center">${btn(T('خطط الاشتراك', 'Subscription plans'), 'bpsub', '', 'primary')}${btn(T('تسجيل الدخول بحساب آخر', 'Log in with another account'), 'go', 'accountLogin', 'ghost')}</div></section></main>`;
  const step = view.step || 1;
  const steps = [T('الشركة', 'Company'), T('التواصل', 'Contact'), T('المالك والأمان', 'Owner & security')];
  const groups = [companyFields(draft), contactFields(draft),
    field(T('اسم المالك', 'Owner name'), 'owner', 'required maxlength="80"', draft.owner) +
    field(T('رمز الأمان', 'Security code'), 'code', 'type="password" required dir="ltr" autocomplete="new-password"') +
    `<div class="wide bp-pwpanel"><div class="bp-pwbar"><i id="bp-pwfill"></i></div><div class="bp-pwlab"><span>${T('متطلبات رمز الأمان', 'Security code requirements')}</span><b id="bp-pwlab">${T('ضعيف', 'Weak')}</b></div><ul class="bp-pwreq" id="bp-pwreq">${bpPwRules('').map((r) => `<li><span class="pwck-bp">${I('check', 11)}</span>${r[0]}</li>`).join('')}</ul></div>` +
    field(T('أعد كتابة رمز الأمان', 'Repeat the security code'), 'code2', 'type="password" required dir="ltr" autocomplete="new-password"') +
    `<p class="muted wide">${T('احفظه جيداً: هو إثبات ملكيتك، ولا يمكن استرجاعه.', 'Keep it safe: it proves ownership and cannot be recovered.')}</p>` +
    `<label class="bp-agree wide"><input type="checkbox" name="agree"><span>${T('أوافق على', 'I agree to')} <a href="/privacy/" target="_blank" rel="noopener">${T('سياسة الخصوصية وشروط الاستخدام', 'the Privacy Policy and Terms of Use')}</a></span></label>`];
  return publicHeader(btn(T('إلغاء', 'Cancel'), 'go', 'home', 'ghost')) + `<main class="wrap narrow">
    <ol class="steps">${steps.map((s, i) => `<li class="${i + 1 <= step ? 'on' : ''}"><b>${i + 1}</b>${s}</li>`).join('')}</ol>
    <form class="panel" data-f="register"><h2>${steps[step - 1]}</h2><div class="grid">${groups[step - 1]}</div><p class="err" role="alert"></p>
    <div class="actions"><button class="btn primary">${step < 3 ? T('التالي', 'Next') : T('إنشاء الشركة', 'Create company')}</button>${step > 1 ? btn(T('السابق', 'Back'), 'prev') : ''}</div></form></main>`;
}

/* ---------- workspace shell: one sidebar for desktop and phone ---------- */
function navItems() {
  const count = pending().length, mail = contact.unread();
  const tcount = ((co() && co().tasks) || []).filter((t) => !t.done).length;
  const tlate = lateTasks().length;
  const main = [['dash', 'home', T('الرئيسية', 'Home')], ['inbox', 'inbox', isOwner() ? T('العمليات المعلقة', 'Pending operations') : T('بانتظار توقيعي', 'Awaiting my signature'), count], ['contact', 'mail', 'XContact', mail], ['tasks', 'check', T('المهام', 'Tasks'), tcount, tlate ? 'bad' : ''], ['gsearch', 'search', T('بحث عام', 'Global search')]];
  if (isOwner()) main.splice(1, 0, ['stats', 'chart', T('الإحصائيات والأرباح', 'Statistics & profit')], ['office', 'camera', 'XCompany 2D'], ['presentations', 'screen', T('العروض التقديمية', 'Presentations')]);
  const manage = isOwner() ? [['builder', 'tool', T('محرر النظام', 'System editor')], ['templates', 'grid', T('القوالب الجاهزة', 'Ready templates')], ['flows', 'flow', T('مسارات التوقيع', 'Signature flows')], ['acct', 'chart', T('المحاسبة', 'Accounting')], ['staff', 'users', T('الموظفون', 'Employees')], ['profile', 'building', T('ملف الشركة', 'Company')]] : [];
  return { main, manage };
}
const SIDE_KEY = 'xamiy-side-collapsed';
const SIDE_GKEY = 'xamiy-bp-sideg';
let sideClosed = {};
try { sideClosed = JSON.parse(localStorage.getItem(SIDE_GKEY) || '{}') || {}; } catch (e) { sideClosed = {}; }
let mini = false;
try { mini = localStorage.getItem(SIDE_KEY) === '1'; } catch (e) {}
function toggleSide() {
  mini = !mini;
  try { localStorage.setItem(SIDE_KEY, mini ? '1' : '0'); } catch (e) {}
  const shellEl = app.querySelector('.shell');
  shellEl?.classList.toggle('mini', mini);
  app.querySelector('[data-a="sideToggle"]')?.setAttribute('aria-expanded', String(!mini));
  if (view.name === 'builder') render(); // the canvas width changed
}
function shell(body) {
  const c = co(), { main, manage } = navItems();
  const CHEV = '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const item = ([v, icon, text, count, ccls], firstMain) => `<button class="nav ${view.name === v ? 'on' : ''}" data-a="go" data-id="${v}" title="${esc(text)}">${I(icon)}<span>${text}</span>${count ? `<b class="count ${ccls || ''}">${count}</b>` : ''}${firstMain ? `<span class="schev" data-a="sgroup" data-id="main" role="button" tabindex="-1" aria-expanded="${!sideClosed.main}" aria-label="${T('إظهار/إخفاء الأقسام', 'Show/hide sections')}">${CHEV}</span>` : ''}</button>`;
  const cosBtn = isOwner() ? `<button class="nav" data-a="coswitch">${I('building')}<span>${T('تبديل الشركة / إضافة نشاط', 'Switch company / add business')}</span></button>` : '';
  /* v100: header back button removed (user request — freed top-bar space; sidebar/drawer navigate) */
  const _light = (session && co() ? prefs().ui : uiDefaults()).theme === 'light';
  return `<div class="shell ${drawer ? 'open' : ''} ${mini ? 'mini' : ''}">
    <aside class="side" aria-label="${T('القائمة', 'Menu')}">
      <div class="sidehead">${brand}${ibtn('x', T('إغلاق القائمة', 'Close menu'), 'drawer', '', 'only-mobile')}</div>
      <div class="cocard" title="${esc(c.name)}"><span class="avatar">${esc([...c.name][0] || 'X')}</span><div><b>${esc(c.name)}</b><small>${esc(L(CAT.industries.find((i) => i.id === c.industry) || { ar: c.industry }))}</small></div></div>
      <nav>${main.length ? item(main[0], main.length > 1) + `<div class="sitems${sideClosed.main ? ' closed' : ''}" data-g="main">${main.slice(1).map((p) => item(p)).join('')}</div>` : ''}
        ${manage.length ? `<button type="button" class="sep shead" data-a="sgroup" data-id="manage" aria-expanded="${!sideClosed.manage}"><span>${T('إدارة النظام', 'Manage')}</span>${CHEV}</button><div class="sitems${sideClosed.manage ? ' closed' : ''}" data-g="manage">${manage.map((p) => item(p)).join('')}${cosBtn}</div>` : cosBtn}
        <button type="button" class="sep shead" data-a="sgroup" data-id="depts" aria-expanded="${!sideClosed.depts}"><span>${T('الأقسام', 'Departments')}</span>${CHEV}</button><div class="sitems${sideClosed.depts ? ' closed' : ''}" data-g="depts">${myDepts().map((d) => `<button class="nav ${view.dept === d.id ? 'on' : ''}" data-a="dept" data-id="${d.id}" title="${esc(d.name)}">${I('folder')}<span>${esc(d.name)}</span></button>`).join('') || `<p class="muted small">${T('لا توجد أقسام بعد', 'No departments yet')}</p>`}</div>
      </nav>
      <div class="sidefoot">${item(['settings', 'gear', T('المظهر والإعدادات', 'Appearance')])}<button class="nav" data-a="logout" title="${T('تسجيل الخروج', 'Log out')}">${I('out')}<span>${T('تسجيل الخروج', 'Log out')}</span></button></div>
    </aside>
    <div class="scrim" data-a="drawer"></div>
    <div class="content"><header class="bar">${ibtn('menu', T('القائمة', 'Menu'), 'drawer', '', 'only-mobile')}${ibtn('panel', T('طي القائمة الجانبية أو فتحها (Ctrl+B)', 'Collapse or expand the sidebar (Ctrl+B)'), 'sideToggle', '', 'only-desktop', `aria-expanded="${!mini}"`)}
      ${brand}<span class="grow"></span>
      <span class="topmenu-wrap"><button type="button" class="ib topmenu-btn" id="topMenuBtn" aria-haspopup="menu" aria-expanded="false" aria-label="${T('قائمة إضافية', 'More menu')}"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></button><div class="topmenu" id="topMenu" role="menu" hidden><button type="button" class="topmenu-item" role="menuitem" data-a="lang">${I('globe', 18)}<span>${T('اللغة', 'Language')}</span><span class="tm-cur">${LANG === 'ar' ? 'العربية' : 'English'}</span></button><button type="button" class="topmenu-item tm-theme-item" role="menuitem" data-a="ui" data-key="theme" data-id="${_light ? 'dark' : 'light'}"><span class="tm-ico">${I(_light ? 'moon' : 'sun', 18)}</span><span data-tm-lbl>${_light ? T('الوضع الليلي', 'Dark mode') : T('الوضع النهاري', 'Light mode')}</span><span class="tm-switch${_light ? '' : ' on'}"></span></button><button type="button" class="topmenu-item" role="menuitem" data-a="notifs">${I('bell', 18)}<span>${T('الإشعارات', 'Notifications')}</span>${notifCount() ? `<span class="tm-badge">${notifCount()}</span>` : ''}</button><button type="button" class="topmenu-item" role="menuitem" data-a="bpsub"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 18h18l-1.6-9.2L14 13l-2-6.2L10 13l-5.4-4.2z"/></svg><span>${T('حالة الاشتراك', 'Subscription status')}</span></button><a class="topmenu-item" role="menuitem" href="/support/" style="text-decoration:none">${I('headset', 18)}<span>${T('خدمة العملاء', 'Customer service')}</span></a><div class="topmenu-sep" aria-hidden="true"></div><button type="button" class="topmenu-item" role="menuitem" data-a="go" data-id="profile">${I('userAcc', 18)}<span>${T('حسابي', 'My account')}</span></button><button type="button" class="topmenu-item danger" role="menuitem" data-a="logout">${I('logout', 18)}<span>${T('تسجيل الخروج', 'Log out')}</span></button></div></span></header>
      <main>${body}</main></div></div>`;
}

/* ---------- dashboard widgets ---------- */
const WIDGET_TYPES = () => [['number', T('رقم إجمالي', 'Single number')], ['bar', T('أعمدة', 'Bar chart')], ['line', T('خط', 'Line chart')], ['area', T('مساحة', 'Area chart')], ['donut', T('دائري', 'Donut chart')], ['list', T('آخر السجلات', 'Latest records')], ['activity', T('آخر التواقيع', 'Recent signatures')], ['pending', T('العمليات المعلقة', 'Pending operations')]];
const SIZES = () => [['1', T('صغير', 'Small')], ['2', T('متوسط', 'Medium')], ['4', T('عرض كامل', 'Full width')]];
function defaultWidgets() {
  const list = [{ type: 'number', source: 'departments' }, { type: 'number', source: isOwner() ? 'employees' : 'tools' }, { type: 'number', source: 'records' }, { type: 'number', source: 'pending' }, { type: 'pending', size: '2' }, { type: 'activity', size: '2' }];
  return list.map((w) => Object.assign({ id: uid(), size: '1' }, w));
}
const widgets = () => (prefs().widgets ||= defaultWidgets());

const SYSTEM = () => ({ departments: T('الأقسام', 'Departments'), employees: T('الموظفون', 'Employees'), tools: T('الأدوات', 'Tools'), records: T('السجلات المعتمدة', 'Approved records'), pending: T('بانتظار التوقيع', 'Awaiting signature') });
function systemValue(source) {
  if (source === 'departments') return myDepts().length;
  if (source === 'employees') return co().employees.length;
  if (source === 'tools') return myTools().length;
  if (source === 'records') return myTools().reduce((s, t) => s + C.doneRows(t).length, 0);
  return pending().length;
}
// Group approved records by a choice/link field, or by month.
function series(t, w) {
  const metric = t.fields.find((f) => f.k === w.metric);
  const amount = (r) => (metric ? num(val(t, r, metric)) : 1);
  const group = t.fields.find((f) => f.k === w.group);
  const out = new Map();
  if (!group) {
    for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); out.set(d.getFullYear() + '-' + d.getMonth(), { label: d.toLocaleDateString(LANG === 'ar' ? 'ar' : 'en', { month: 'short' }), v: 0 }); }
    C.doneRows(t).forEach((r) => { const d = new Date(r.at), x = out.get(d.getFullYear() + '-' + d.getMonth()); if (x) x.v += amount(r); });
  } else {
    C.doneRows(t).forEach((r) => { const label = plain(t, r, group), x = out.get(label) || { label, v: 0 }; x.v += amount(r); out.set(label, x); });
  }
  return [...out.values()].slice(0, 8);
}
function chart(type, rows, color) {
  if (!rows.some((r) => r.v)) return `<p class="muted nodata">${T('لا توجد بيانات معتمدة بعد', 'No approved data yet')}</p>`;
  if (type === 'donut') {
    const sum = rows.reduce((s, r) => s + Math.max(0, r.v), 0) || 1; let off = 0;
    const arcs = rows.map((r, i) => { const p = Math.max(0, r.v) / sum * 100, c = i ? COLORS[i % COLORS.length] : color; const a = `<circle cx="21" cy="21" r="15.9" fill="none" stroke="${c}" stroke-width="6" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${25 - off}"/>`; off += p; return { a, c, r }; });
    return `<div class="donut"><svg viewBox="0 0 42 42" role="img">${arcs.map((x) => x.a).join('')}</svg><ul>${arcs.map((x) => `<li><i style="background:${x.c}"></i>${esc(x.r.label)}<b>${fmt(x.r.v)}</b></li>`).join('')}</ul></div>`;
  }
  const W = 600, H = 210, max = Math.max(1, ...rows.map((r) => r.v)), step = W / rows.length, y = (v) => 180 - Math.max(0, v) / max * 155;
  let marks;
  if (type === 'bar') marks = rows.map((r, i) => `<rect x="${step * i + step * 0.22}" y="${y(r.v)}" width="${step * 0.56}" height="${180 - y(r.v)}" rx="6" fill="${color}"/>`).join('');
  else {
    const pts = rows.map((r, i) => `${step * (i + 0.5)},${y(r.v)}`).join(' ');
    marks = (type === 'area' ? `<polygon points="${step / 2},180 ${pts} ${W - step / 2},180" fill="${color}" opacity=".18"/>` : '') + `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${marks}${rows.map((r, i) => `<text x="${step * (i + 0.5)}" y="${y(r.v) - 7}" class="v">${fmt(r.v)}</text><text x="${step * (i + 0.5)}" y="202">${esc(String(r.label).slice(0, 12))}</text>`).join('')}</svg>`;
}
function activity(limit) {
  return myTools().flatMap((t) => t.rows.flatMap((r) => (r.signs || []).map((s) => ({ t, r, s })).concat(r.rejected ? [{ t, r, s: Object.assign({ label: T('رفض', 'Rejected') }, r.rejected) }] : [])))
    .sort((a, b) => String(b.s.at).localeCompare(a.s.at)).slice(0, limit);
}
function widgetBody(w) {
  const color = pick(w.color, COLORS, 'var(--a)');
  if (w.type === 'activity') return `<ul class="feed">${activity(6).map(({ t, r, s }) => `<li><span class="dot"></span><div><b>${esc(s.name)}</b> ${esc(s.label)}<small>${esc(t.name)} · ${esc(rowLabel(t, r))} · ${when(s.at)}</small></div></li>`).join('') || `<li class="muted">${T('لا يوجد نشاط بعد', 'No activity yet')}</li>`}</ul>`;
  if (w.type === 'pending') return `<ul class="feed">${pending().slice(0, 6).map(({ t, r }) => `<li><span class="dot wait"></span><div><b>${esc(rowLabel(t, r))}</b><small>${esc(t.name)}</small></div>${stateBadge(t, r)}</li>`).join('') || `<li class="muted">${T('لا توجد عمليات معلقة', 'Nothing is pending')}</li>`}</ul>`;
  if (w.type === 'number' && SYSTEM()[w.source]) return `<strong class="big" style="color:${color}">${fmt(systemValue(w.source))}</strong>`;
  const t = tool(w.source);
  if (!t || !level(t)) return `<p class="muted">${T('الأداة غير متاحة', 'Tool not available')}</p>`;
  if (w.type === 'number') { const m = t.fields.find((f) => f.k === w.metric); return `<strong class="big" style="color:${color}">${fmt(m ? total(t, m) : C.doneRows(t).length)}</strong>`; }
  if (w.type === 'list') return `<ul class="feed">${C.doneRows(t).slice(-5).reverse().map((r) => `<li><span class="dot"></span><div><b>${esc(rowLabel(t, r))}</b><small>${t.fields.slice(1, 4).map((f) => `${esc(L(f))}: ${show(t, r, f)}`).join(' · ')}</small></div></li>`).join('') || `<li class="muted">${T('لا توجد سجلات', 'No records')}</li>`}</ul>`;
  return chart(w.type, series(t, w), color);
}
function widgetTitle(w) {
  if (w.title) return w.title;
  if (w.type === 'activity' || w.type === 'pending') return WIDGET_TYPES().find((x) => x[0] === w.type)[1];
  if (SYSTEM()[w.source]) return SYSTEM()[w.source];
  const t = tool(w.source), m = t?.fields.find((f) => f.k === w.metric);
  return t ? t.name + ' · ' + (m ? L(m) : T('عدد السجلات', 'Count')) : '—';
}
function dash() {
  const list = widgets();
  return shell(pageHead(T('الرئيسية', 'Home'), isOwner() ? T('متابعة عمل الشركة وأقسامها', 'Follow the company and its departments') : T('أهلاً', 'Welcome') + ' ' + esc(me().name),
    customizing ? btn(I('plus', 17) + T('إحصائية', 'Statistic'), 'widget', '', 'primary') + btn(T('استعادة الافتراضي', 'Reset layout'), 'resetWidgets') + btn(I('check', 17) + T('تم', 'Done'), 'customize')
      : btn(I('sliders', 17) + T('تخصيص الصفحة', 'Customize'), 'customize'))
    + (customizing ? `<p class="hint">${T('اسحب البطاقات أو استخدم الأسهم لترتيبها، وعدّل نوعها وحجمها ولونها.', 'Drag cards or use the arrows to reorder; edit their type, size and color.')}</p>` : '')
    + `<div class="widgets ${customizing ? 'editing' : ''}">${list.map((w) => `<article class="panel widget s${pick(String(w.size), ['1', '2', '4'], '1')}" data-w="${esc(w.id)}" ${customizing ? 'draggable="true"' : ''}><header><h3>${esc(widgetTitle(w))}</h3>${customizing ? `<div class="actions">${ibtn('up', T('قبل', 'Move earlier'), 'wUp', w.id)}${ibtn('down', T('بعد', 'Move later'), 'wDown', w.id)}${ibtn('edit', T('تعديل', 'Edit'), 'widget', w.id)}${ibtn('trash', T('إزالة', 'Remove'), 'wDel', w.id, 'danger')}</div>` : ''}</header>${widgetBody(w)}</article>`).join('') || empty('chart', T('لم تضف أي إحصائية بعد.', 'No statistics yet.'), btn(T('أضف إحصائية', 'Add statistic'), 'widget', '', 'primary'))}</div>`
    + (lateTasks().length ? `<p class="notice late">${I('inbox', 17)}<span>${lateTasks().length} ${T('مهمة متأخرة بانتظار الإنجاز', 'overdue tasks awaiting completion')}</span>${btn(T('عرض المهام', 'View tasks'), 'go', 'tasks', 'sm primary')}</p>` : '') + (isOwner() ? stats.summary() : '')
    + (myDepts().length ? `<h2 class="section">${T('الأقسام', 'Departments')}</h2><div class="cards">${myDepts().map(deptCard).join('')}</div>`
      : isOwner() ? empty('folder', T('ابدأ ببناء أول قسم في شركتك.', 'Start by building your first department.'), btn(I('grid', 17) + T('اختيار قالب جاهز', 'Choose a template'), 'go', 'templates', 'primary') + ' ' + btn(I('tool', 17) + T('فتح المحرر', 'Open the editor'), 'go', 'builder')) : empty('lock', T('لم يمنحك المالك صلاحيات بعد.', 'The owner has not granted you access yet.'))));
}
const deptCard = (d) => {
  const tools = d.tools.filter((t) => level(t));
  const waiting = tools.reduce((s, t) => s + t.rows.filter((r) => C.nextStep(t, r)).length, 0);
  return `<button class="panel tile" data-a="dept" data-id="${d.id}">${I('folder', 26)}<h3>${esc(d.name)}</h3><p>${tools.length} ${T('أداة', 'tools')} · ${tools.reduce((s, t) => s + C.doneRows(t).length, 0)} ${T('سجل معتمد', 'approved')}</p>${waiting ? `<span class="badge wait">${waiting} ${T('معلق', 'pending')}</span>` : ''}</button>`;
};

function widgetModal(id) {
  const old = widgets().find((w) => w.id === id);
  const w = Object.assign({ type: 'number', source: 'records', metric: '', group: '', size: '1', color: '', title: '' }, old);
  const paint = () => {
    const needsTool = ['bar', 'line', 'area', 'donut', 'list'].includes(w.type);
    const sources = [...(w.type === 'number' ? Object.entries(SYSTEM()) : []), ...myTools().map((t) => [t.id, deptOf(t.id).name + ' / ' + t.name])];
    if (!['activity', 'pending'].includes(w.type) && !sources.some((s) => s[0] === w.source)) w.source = sources[0]?.[0] || '';
    const t = tool(w.source);
    modal(old ? T('تعديل الإحصائية', 'Edit statistic') : T('إحصائية جديدة', 'New statistic'),
      select(T('الشكل', 'Display'), 'type', WIDGET_TYPES(), w.type, 'data-re') +
      (['activity', 'pending'].includes(w.type) ? '' : select(T('المصدر', 'Source'), 'source', sources.length ? sources : [['', T('أنشئ أداة أولاً', 'Create a tool first')]], w.source, 'data-re')) +
      (t && w.type !== 'list' ? select(T('القيمة', 'Value'), 'metric', [['', T('عدد السجلات', 'Record count')], ...t.fields.filter((f) => isNum(t, f)).map((f) => [f.k, T('مجموع ', 'Sum of ') + L(f)])], w.metric) : '') +
      (t && needsTool && w.type !== 'list' ? select(T('التوزيع حسب', 'Group by'), 'group', [['', T('الأشهر', 'Month')], ...t.fields.filter((f) => ['select', 'status', 'link', 'text', 'check'].includes(f.type)).map((f) => [f.k, L(f)])], w.group) : '') +
      select(T('الحجم', 'Size'), 'size', SIZES(), w.size) +
      select(T('اللون', 'Color'), 'color', [['', T('لون النظام', 'Theme color')], ...COLORS.map((c, i) => [c, T('لون ', 'Color ') + (i + 1)])], w.color) +
      field(T('عنوان مخصص (اختياري)', 'Custom title (optional)'), 'title', 'maxlength="60"', w.title),
    (form) => {
      const next = Object.assign({ id: old?.id || uid(), metric: '', group: '' }, data(form));
      if (needsTool && !tool(next.source)) return fail(form, T('اختر أداة', 'Choose a tool'));
      const list = widgets(), i = list.findIndex((x) => x.id === next.id);
      if (i < 0) list.push(next); else list[i] = next;
      save(); closeModal(); render();
    });
    dlg.querySelectorAll('[data-re]').forEach((s) => s.addEventListener('change', () => { Object.assign(w, data(dlg.querySelector('form'))); paint(); }));
  };
  paint();
}
function moveWidget(id, to) {
  const list = widgets(), from = list.findIndex((w) => w.id === id);
  if (from < 0 || to < 0 || to >= list.length) return;
  list.splice(to, 0, list.splice(from, 1)[0]); save(); render();
}

/* ---------- departments and records ---------- */
function deptView() {
  const d = dept(view.dept);
  if (!d) return dash();
  const tools = d.tools.filter((t) => level(t));
  return shell(pageHead(esc(d.name), isOwner() ? T('عرض فقط. للتعديل على البنية استخدم المحرر.', 'View only. Use the editor to change the structure.') : '', isOwner() ? btn(I('tool', 17) + T('تعديل في المحرر', 'Edit in editor'), 'go', 'builder') : '')
    + (tools.length ? `<div class="cards">${tools.map((t) => `<button class="panel tile" data-a="tool" data-id="${t.id}">${I(t.view === 'board' ? 'flow' : 'chart', 24)}<h3>${esc(t.name)}</h3><p><b>${C.doneRows(t).length}</b> ${T('سجل معتمد', 'approved')}</p>${C.flowOf(t).length ? `<small>${C.flowOf(t).map((s) => esc(s.name)).join(' › ')}</small>` : ''}${t.rows.some((r) => C.nextStep(t, r)) ? `<span class="badge wait">${t.rows.filter((r) => C.nextStep(t, r)).length} ${T('معلق', 'pending')}</span>` : ''}</button>`).join('')}</div>`
      : empty('folder', T('لا توجد أدوات في هذا القسم.', 'No tools in this department.'))));
}
function rowActions(t, r) {
  let out = ibtn('eye', T('التفاصيل', 'Details'), 'detail', r.id);
  if (canSign(t, r)) out += btn(I('check', 16) + T('توقيع', 'Sign'), 'sign', r.id, 'sm primary');
  if (canEdit(t)) out += ibtn('edit', T('تعديل', 'Edit'), 'editRow', r.id);
  if (canCreate(t) && t.view !== 'queue') out += ibtn('copy', T('نسخ', 'Duplicate'), 'dupRow', r.id);
  if (isOwner() || level(t) >= 3) out += ibtn('trash', T('حذف', 'Delete'), 'delRow', r.id, 'danger');
  if (t.chainNext && !r.voided && !r._convertedTo && tool(t.chainNext) && canCreate(tool(t.chainNext))) out += ibtn('swap', T('تحويل إلى المستند التالي', 'Convert to next document'), 'convertDoc', r.id);
  if (isOwner() && !r.voided) out += ibtn('ban', T('إبطال', 'Void'), 'voidRow', r.id, 'danger');
  return out;
}
/* ---------- v90: records sort / status filter / pagination / calendar ---------- */
const PAGE_SIZE = 50;
const rfMatch = (r, rf) => !rf || rf === 'all' ? true : rf === 'pending' ? !C.isDone(r) && !r.rejected && !r.voided : rf === 'approved' ? C.isDone(r) : rf === 'rejected' ? !!r.rejected && !r.voided : !!r.voided;
function rfChips(t, base) {
  if (!C.flowOf(t).length && !t.rows.some((r) => !C.isDone(r))) return '';
  const kinds = [['all', T('الكل', 'All')], ['pending', T('قيد الانتظار', 'Pending')], ['approved', T('معتمدة', 'Approved')], ['rejected', T('مرفوضة', 'Rejected')], ['voided', T('مبطلة', 'Voided')]];
  const cur = view.rf || 'all';
  return `<div class="actions chips rfilter">${kinds.map(([k, label]) => btn(`${label} <b>${base.filter((r) => rfMatch(r, k)).length}</b>`, 'rfilter', k, 'chipbtn ' + (cur === k ? 'on' : ''))).join('')}</div>`;
}
function sortRows(t, rows) {
  const s = view.sort;
  if (!s || s.t !== t.id) return rows;
  const f = t.fields.find((x) => x.k === s.k);
  if (!f) return rows;
  const numeric = isNum(t, f), dir = s.dir === 'desc' ? -1 : 1;
  return rows.slice().sort((a, b) => {
    const x = numeric ? num(val(t, a, f)) : String(plain(t, a, f) || ''), y = numeric ? num(val(t, b, f)) : String(plain(t, b, f) || '');
    return (x < y ? -1 : x > y ? 1 : 0) * dir;
  });
}
function calMonthAdd(m, d) { const p = m.split('-').map(Number), dt = new Date(p[0], p[1] - 1 + d, 1); return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'); }
function calView(t, df, rows) {
  const now = today(), month = view.calM && /^\d{4}-\d{2}$/.test(view.calM) ? view.calM : now.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), lead = first.getDay();
  const loc = LANG === 'ar' ? 'ar' : 'en';
  const title = new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric' }).format(first);
  const wd = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(loc, { weekday: 'short' }).format(new Date(2026, 0, 4 + i)));
  const byDay = {};
  rows.forEach((r) => { const d = String(r.values[df.k] || '').slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) (byDay[d] ||= []).push(r); });
  const undated = rows.length - Object.values(byDay).reduce((sum, a) => sum + a.length, 0);
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<td class="calcell empty"></td>';
  for (let day = 1; day <= days; day++) {
    const ds = month + '-' + String(day).padStart(2, '0');
    const evs = byDay[ds] || [];
    cells += `<td class="calcell${ds === now ? ' today' : ''}"><span class="dnum">${day}</span>${evs.slice(0, 3).map((r) => `<button type="button" class="calchip" data-a="detail" data-id="${r.id}">${esc(rowLabel(t, r))}</button>`).join('')}${evs.length > 3 ? `<span class="calmore">+${evs.length - 3}</span>` : ''}</td>`;
    if ((lead + day) % 7 === 0 && day < days) cells += '</tr><tr>';
  }
  const tail = (7 - (lead + days) % 7) % 7;
  for (let i = 0; i < tail; i++) cells += '<td class="calcell empty"></td>';
  return `<div class="actions chips calnav">${btn(T('السابق', 'Prev'), 'calPrev', '', 'chipbtn sm')}<b>${esc(title)}</b>${btn(T('التالي', 'Next'), 'calNext', '', 'chipbtn sm')}${btn(T('اليوم', 'Today'), 'calToday', '', 'chipbtn sm')}</div><div class="calwrap"><table class="caltable"><thead><tr>${wd.map((w) => `<th>${esc(w)}</th>`).join('')}</tr></thead><tbody><tr>${cells}</tr></tbody></table></div>${undated ? `<p class="muted">${undated} ${T('سجل بلا تاريخ لا يظهر في التقويم', 'records without a date are not shown in the calendar')}</p>` : ''}`;
}
function bulkBar(t, rows) {
  const sel = rows.filter((r) => view.bsel && view.bsel[r.id]);
  if (!sel.length) return '';
  const canDel = isOwner() || level(t) >= 3;
  return `<div class="actions bulkbar"><b>${sel.length} ${T('مختار', 'selected')}</b>${canDel ? btn(I('trash', 15) + T('حذف', 'Delete'), 'bulkDel', '', 'sm danger') : ''}${btn(I('download', 15) + 'CSV', 'bulkCsv', '', 'sm')}${btn(I('printer', 15) + T('طباعة', 'Print'), 'bulkPrint', '', 'sm')}${btn(T('إلغاء التحديد', 'Clear selection'), 'bulkClear', '', 'sm ghost')}</div>`;
}
function records(t) {
  const q = (view.q || '').toLowerCase();
  const base = q ? t.rows.filter((r) => t.fields.map((f) => plain(t, r, f)).join(' ').toLowerCase().includes(q)) : t.rows;
  const rows = sortRows(t, base.filter((r) => rfMatch(r, view.rf || 'all')));
  const screen = t.view === 'queue' && !q ? queueScreen(t) : '';
  const flow = C.flowOf(t).length > 0 || t.rows.some((r) => !C.isDone(r));
  const status = t.fields.find((f) => f.type === 'status');
  const chips = !screen && (flow || (view.rf && view.rf !== 'all')) ? rfChips(t, base) : '';
  if (!rows.length) {
    if (screen) return screen;
    return chips + (base.length ? empty('inbox', T('لا توجد سجلات بهذه الحالة', 'No records with this status'), btn(T('عرض الكل', 'Show all'), 'rfilter', 'all', 'primary')) : canCreate(t) ? empty('inbox', T('لا توجد سجلات', 'No records'), btn(I('plus', 17) + T('إضافة سجل', 'Add record'), 'addRow', '', 'primary')) : empty('inbox', T('لا توجد سجلات', 'No records')));
  }
  if (t.view === 'board' && status) {
    const of = (o) => rows.filter((r) => (r.values[status.k] || status.options[0]) === o);
    return chips + `<div class="board">${status.options.map((o) => `<section data-col="${esc(o)}"><h3>${esc(o)}<b class="count">${of(o).length}</b></h3>${of(o).map((r) => `<article class="panel" draggable="true" data-card="${r.id}"><b>${esc(rowLabel(t, r))}</b>${flow ? stateBadge(t, r) : ''}${t.fields.slice(1).filter((f) => f !== status).slice(0, 3).map((f) => `<small>${esc(L(f))}: ${show(t, r, f)}</small>`).join('')}
      <div class="actions">${canEdit(t) ? status.options.filter((x) => x !== o).map((x) => btn(esc(x), 'move', r.id, 'sm', `data-to="${esc(x)}"`)).join('') : ''}${rowActions(t, r)}</div></article>`).join('')}</section>`).join('')}</div>`;
  }
  const dateField = t.fields.find((f) => f.type === 'date');
  if (view.cal && dateField && t.view !== 'queue') return chips + calView(t, dateField, rows);
  const numeric = t.fields.map((f) => isNum(t, f));
  const page = Math.max(1, view.page || 1), shown = rows.slice(0, page * PAGE_SIZE);
  const sorted = view.sort && view.sort.t === t.id ? view.sort : null;
  const th = t.fields.map((f) => `<th class="sortable${sorted && sorted.k === f.k ? ' dir-' + sorted.dir : ''}"><button type="button" class="thsort" data-a="sort" data-id="${f.k}">${esc(L(f))}</button></th>`).join('');
  return screen + chips + bulkBar(t, rows) + `<div class="tablewrap"><table><thead><tr><th class="bulkh"><input type="checkbox" data-bulkall${shown.length && shown.every((r) => view.bsel && view.bsel[r.id]) ? ' checked' : ''} aria-label="${T('تحديد الكل', 'Select all')}"></th>${th}${flow ? `<th>${T('الحالة', 'State')}</th>` : ''}<th></th></tr></thead><tbody>
    ${shown.map((r) => `<tr${r.voided ? ' class="voided"' : ''}><td class="bulkc"><input type="checkbox" data-bulkrow="${r.id}"${view.bsel && view.bsel[r.id] ? ' checked' : ''} aria-label="${esc(rowLabel(t, r))}"></td>${t.fields.map((f) => `<td data-label="${esc(L(f))}">${show(t, r, f)}</td>`).join('')}${flow ? `<td data-label="${T('الحالة', 'State')}">${stateBadge(t, r)}</td>` : ''}<td class="rowact"><div class="actions">${rowActions(t, r)}</div></td></tr>`).join('')}
    </tbody>${numeric.some(Boolean) && base.some(C.isDone) ? `<tfoot><tr data-title="${T('مجموع المعتمد', 'Approved total')}"><td class="blank"></td>${t.fields.map((f, i) => `<td data-label="${esc(L(f))}" class="${numeric[i] ? '' : 'blank'}">${numeric[i] ? fmt(base.filter(C.isDone).reduce((s, r) => s + num(val(t, r, f)), 0)) : i ? '' : T('مجموع المعتمد', 'Approved total')}</td>`).join('')}${flow ? '<td class="blank"></td>' : ''}<td class="blank"></td></tr></tfoot>` : ''}</table></div><div class="recfoot"><span class="muted">${T('عرض', 'Showing')} ${shown.length} ${T('من', 'of')} ${rows.length}</span>${rows.length > shown.length ? btn(I('plus', 15) + T('عرض المزيد', 'Show more'), 'moreRows', '', 'sm') : ''}</div>`;
}
function queueScreen(t) {
  const q = C.queueState(t);
  if (!q) return '';
  const number = (r) => fmt(r.values[q.ticket.k]);
  return `<section class="queue" id="queue"><div class="now"><span>${T('يُخدم الآن', 'Now serving')}</span><strong>${q.serving.map(number).join(' · ') || '—'}</strong></div>
    <div class="waiting"><span>${T('التالي', 'Up next')} (${q.waiting.length})</span><div>${q.waiting.slice(0, 8).map((r) => `<b>${number(r)}</b>`).join('') || `<small>${T('لا أحد بالانتظار', 'Nobody is waiting')}</small>`}</div></div>
    <div class="actions center">${canCreate(t) && !C.flowOf(t).length ? btn(I('plus', 17) + T('تذكرة جديدة', 'New ticket'), 'qNew', t.id, 'light') : ''}${canEdit(t) ? btn(I('next', 17) + T('النداء التالي', 'Call next'), 'qNext', t.id, 'primary') : ''}${btn(I('fit', 17) + T('ملء الشاشة', 'Full screen'), 'full', '', 'ghost')}</div></section>`;
}
function toolView() {
  const t = tool(view.tool);
  if (!t || !level(t)) return dash();
  return shell(pageHead(esc(t.name), esc(deptOf(t.id).name), (canCreate(t) ? btn(I('plus', 17) + T('إضافة', 'Add'), 'addRow', '', 'primary') : '') + btn(I('download', 17) + 'CSV', 'csv') + (canCreate(t) ? btn(I('upload', 17) + T('استيراد', 'Import'), 'importOpen', '', 'sm') : '') + (t.stockQty ? btn(I('box', 17) + T('جرد المخزون', 'Stocktake'), 'stocktakeOpen', '', 'sm') : '') + (BP_PEOPLE.test(t.name) ? btn(I('cart', 17) + T('الكوبونات', 'Coupons'), 'couponsOpen', '', 'sm') : '') + (isOwner() ? btn(I('tool', 17) + T('تعديل البنية', 'Edit structure'), 'buildTool', t.id) : ''))
    + (C.flowOf(t).length ? `<ol class="flowline">${C.flowOf(t).map((s, i) => `<li><b>${i + 1}</b><div>${esc(s.name)}<small>${esc(signers(s))}</small></div></li>`).join('')}</ol>` : '')
    + `${(() => { const df = t.fields.find((f) => f.type === 'date'); return df && t.view !== 'board' && t.view !== 'queue' ? `<div class="actions chips">${btn(I('table', 15) + T('جدول', 'Table'), 'calMode', 'table', 'chipbtn ' + (!view.cal ? 'on' : ''))}${btn(I('cal', 15) + T('تقويم', 'Calendar'), 'calMode', 'cal', 'chipbtn ' + (view.cal ? 'on' : ''))}</div>` : ''; })()}<label class="search">${I('search', 17)}<input data-search placeholder="${T('بحث…', 'Search…')}" value="${esc(view.q || '')}"></label><div id="records">${records(t)}</div>`);
}
const signers = (s) => (s.who.length ? s.who.map((id) => emp(id)?.name).filter(Boolean).join(T('، ', ', ')) || T('لا أحد', 'Nobody') : T('أي موظف مصرح له', 'Any permitted employee'));

function inbox() {
  const list = pending();
  const waitSince = (r) => { const s = (r.signs || []).at(-1); return new Date(s ? s.at : r.at); };
  const H48 = 48 * 36e5;
  list.sort((a, b) => waitSince(a.r) - waitSince(b.r));
  return shell(pageHead(isOwner() ? T('العمليات المعلقة', 'Pending operations') : T('بانتظار توقيعي', 'Awaiting my signature'), T('لا تدخل العملية في المجاميع حتى تكتمل كل التواقيع.', 'An operation counts in totals only after every signature.'))
    + (list.length ? `<div class="cards">${list.map(({ t, r }) => { const since = waitSince(r), late = Date.now() - since.getTime() > H48; return `<article class="panel${late ? ' lateitem' : ''}"><small class="muted">${esc(deptOf(t.id).name)} / ${esc(t.name)}</small><h3>${esc(rowLabel(t, r))}</h3>${stateBadge(t, r)}${late ? `<span class="badge bad">${T('بانتظار منذ أكثر من يومين', 'Waiting over 2 days')}</span>` : ''}<p class="muted">${esc(signers(C.nextStep(t, r)))}${late ? ' · ' + T('منذ', 'since') + ' ' + esc(when(since.toISOString())) : ''}</p><div class="actions">${canSign(t, r) ? btn(I('check', 16) + T('مراجعة وتوقيع', 'Review & sign'), 'sign', r.id, 'primary', `data-tool="${t.id}"`) : ''}${btn(T('التفاصيل', 'Details'), 'detail', r.id, '', `data-tool="${t.id}"`)}</div></article>`; }).join('')}</div>` : empty('check', T('لا توجد عمليات معلقة.', 'Nothing is pending.'))));
}
function recordPrintBody(t, r) {
  const c = co() || {};
  const stateTxt = r.voided ? T('مبطل', 'Voided') : r.rejected ? T('مرفوض', 'Rejected') : C.nextStep(t, r) ? T('بانتظار التوقيع', 'Awaiting signature') : T('معتمد', 'Approved');
  const rows = t.fields.map((f) => `<tr><th>${esc(L(f))}</th><td>${show(t, r, f)}</td></tr>`).join('');
  const signs = (r.signs || []).map((s) => `<li>${esc(s.label)} — ${esc(s.name)} · ${esc(when(s.at))}</li>`).join('') + (r.rejected ? `<li>${esc(T('رفضه', 'Rejected by'))} ${esc(r.rejected.name)}: ${esc(r.rejected.reason)} · ${esc(when(r.rejected.at))}</li>` : '') + (r.voided ? `<li>${esc(T('أبطله', 'Voided by'))} ${esc(r.voided.name)}: ${esc(r.voided.reason)} · ${esc(when(r.voided.at))}</li>` : '');
  return `<h1>${esc(rowLabel(t, r))}</h1><p class="sub">${esc(c.name || '')} · ${esc(t.name)} · <b>${esc(stateTxt)}</b>${r.docNo ? ' · ' + T('رقم المستند', 'Document no.') + ': <b>' + esc(r.docNo) + '</b>' : ''}</p><table>${rows}</table>` + (signs ? '<h3>' + T('سجل التوقيع', 'Signature trail') + '</h3><ul>' + signs + '</ul>' : '');
}
function bpPrintDoc(bodyHtml) {
  const c = co() || {};
  const html = '<!DOCTYPE html><html lang="' + LANG + '" dir="' + document.documentElement.dir + '"><head><meta charset="utf-8"><title>' + esc(c.name || 'XAMİY') + '</title><style>body{font-family:Tahoma,Arial,sans-serif;margin:24px;color:#111}h1{font-size:20px}table{border-collapse:collapse;width:100%;margin-bottom:18px}th,td{border:1px solid #bbb;padding:8px;text-align:start}th{background:#f0f0f0;width:32%}ul{line-height:1.9}.sub{color:#666}hr{border:0;border-top:2px solid #999;margin:26px 0}</style></head><body>' + bodyHtml + '<p class="sub">XAMİY Business Pro</p></body></html>';
  const w = window.open('', '_blank');
  if (!w) return toast(T('تعذّر فتح نافذة الطباعة', 'Could not open the print window'), true);
  try { w.opener = null; } catch (e) {}
  w.document.write(html); w.document.close(); w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} try { const iv = setInterval(() => { if (w.closed) clearInterval(iv); }, 500); setTimeout(() => { clearInterval(iv); try { w.close(); } catch (e) {} }, 60000); } catch (e) {} }, 400);
}
function bpPrintRecord(t, r) { bpPrintDoc(recordPrintBody(t, r)); }
function bpPrintRecords(t, rows) { bpPrintDoc(rows.map((r) => recordPrintBody(t, r)).join('<hr>')); }
function voidModal(t, id) {
  modal(T('إبطال السجل', 'Void record'), area(T('سبب الإبطال', 'Void reason'), 'reason', '', 'required maxlength="200"'), (form) => {
    const r = tool(t.id)?.rows.find((x) => x.id === id);
    if (!r || !isOwner() || r.voided) return closeModal();
    pushUndo(T('إبطال سجل', 'Void record')); r.voided = { by: userId(), name: co().owner || co().email || 'Owner', reason: data(form).reason, at: new Date().toISOString() };
    histPush(r, 'void');
    if (r._stockApplied) { stockApply(t, r, -1); r._stockApplied = false; delete r._stockDelta; }
    bpAfterReverse(tool(t.id) || t, r);
    bpEvent('record.voided', tool(t.id) || t, r);
    save(); closeModal(); render(); toast(T('أُبطل السجل', 'Record voided'));
  }, T('إبطال', 'Void'));
}
function histPush(r, type) {
  if (!r) return;
  (r.hist ||= []).push({ t: type, by: userId(), name: isOwner() ? (co()?.owner || 'Owner') : (me()?.name || ''), at: new Date().toISOString() });
  if (r.hist.length > 50) r.hist.shift();
}
/* ---------- v94 Phase 3: stock engine (linked movement adjusts item quantity once on approval, reversed on void/delete) ---------- */
function stockApply(t, r, sign) {
  try {
    const cfg = t && t.stockMove;
    if (!cfg || !cfg.item || !cfg.qty) return;
    const lf = t.fields.find((f) => f.k === cfg.item && f.type === 'link');
    const qf = t.fields.find((f) => f.k === cfg.qty);
    if (!lf || !qf) return;
    const it = allTools().find((x) => x.id === lf.target);
    if (!it || !it.stockQty) return;
    const iqf = it.fields.find((f) => f.k === it.stockQty);
    if (!iqf || C.COMPUTED.includes(iqf.type)) return;
    const item = it.rows.find((x) => x.id === r.values[lf.k]);
    if (!item) return;
    const qty = C.num(C.value(co(), t, r, qf));
    const delta = sign < 0 && r._stockDelta != null ? -r._stockDelta : (cfg.dir === 'out' ? -qty : qty) * sign;
    item.values[it.stockQty] = String(Math.round((C.num(C.value(co(), it, item, iqf)) + delta) * 1000) / 1000);
    // v97: batches (FEFO) and serial numbers mirror the same approval, and restore exactly on reversal.
    try {
      if (sign > 0 && cfg.dir === 'out') {
        if (Array.isArray(item.batches) && item.batches.length) { const a = C.allocateBatches(item.batches, qty); if (a.alloc.length) { C.applyBatchAlloc(item.batches, a.alloc, -1); r._batchAlloc = a.alloc; } }
        if (Array.isArray(item.serials) && item.serials.length) { const used = []; serialCodesOf(t, r).forEach((cd) => { const sn = item.serials.find((x) => x.code === cd && x.st !== 'out'); if (sn) { sn.st = 'out'; used.push(sn.code); } }); if (used.length) r._serialAlloc = used; }
      } else if (sign < 0) {
        if (r._batchAlloc) { C.applyBatchAlloc(item.batches || [], r._batchAlloc, 1); delete r._batchAlloc; }
        if (r._serialAlloc) { r._serialAlloc.forEach((cd) => { const sn = (item.serials || []).find((x) => x.code === cd); if (sn) sn.st = 'in'; }); delete r._serialAlloc; }
      }
    } catch (e) {}
    return delta;
  } catch (e) {}
}
function serialCodesOf(t, r) {
  const f = t.fields.find((x) => /تسلسل|serial/i.test((x.ar || '') + ' ' + (x.en || '')) && ['text', 'long'].includes(x.type));
  return f ? String(r.values[f.k] || '').split(/[\n,;،]+/).map((x) => x.trim()).filter(Boolean) : [];
}
/* ---------- v96: document chain, recurring records, bulk import ---------- */
const BP_PEOPLE = /عملاء|زبائن|مرضى|طلاب|متدرب|نزلاء|مسافر|مشترك|متبرع|مراجع|أعضاء|موكل|تجار|مشترون|مستأجر|مرسل|أصحاب|أطفال|الجهات|client|customer|patient|student|trainee|guest|traveller|member|donor|visitor|shopper|buyer|renter|shipper|merchant|owner|children|learner|distributor|site/i;
function meName() { return isOwner() ? (co()?.owner || co()?.email || 'Owner') : (me()?.name || ''); }
function fieldByName(t, re) { return t.fields.find((f) => re.test((f.ar || '') + ' ' + (f.en || ''))); }
function assignDocNo(t, r) {
  if (!t || !t.docStage || !r || r.docNo) return;
  const c = co(); if (!c) return;
  c.docSeq = c.docSeq || {};
  const n = (c.docSeq[t.id] || 0) + 1; c.docSeq[t.id] = n;
  r.docNo = (t.docPrefix || 'DOC') + '-' + String(n).padStart(4, '0');
}
function docStageLabel(s) { return ({ quote: T('عرض سعر', 'Quotation'), order: T('أمر', 'Order'), invoice: T('فاتورة', 'Invoice'), purchase: T('طلب شراء', 'Purchase order'), return: T('مرتجع', 'Return'), receipt: T('سند قبض', 'Receipt') })[s] || s || ''; }
function convertDoc(t, r, targetId) {
  const dest = allTools().find((x) => x.id === targetId);
  if (!dest || !canCreate(dest) || r.voided || r.rejected) return;
  if (r._convertedTo === dest.id) return toast(T('حُوّل هذا السجل من قبل إلى: ', 'This record was already converted to: ') + (dest.name || ''), true);
  pushUndo(T('تحويل مستند', 'Convert document'));
  const values = {};
  t.fields.forEach((f) => {
    if (C.COMPUTED.includes(f.type) || r.values[f.k] === undefined) return;
    const df = dest.fields.find((x) => x.k === f.k) || dest.fields.find((x) => x.type === f.type && (f.type === 'link' ? x.target === f.target : (x.ar === f.ar || x.en === f.en)));
    if (df) values[df.k] = r.values[f.k];
  });
  const nr = { id: uid(), values, by: userId(), at: new Date().toISOString(), signs: [], done: !C.flowOf(dest).length, comments: [], files: [] };
  histPush(nr, 'create'); assignDocNo(dest, nr); dest.rows.push(nr);
  r._convertedTo = dest.id; r._convertedDocNo = nr.docNo || ''; histPush(r, 'edit');
  if (nr.done) { const sd = stockApply(dest, nr, 1); if (sd != null) nr._stockDelta = sd; nr._stockApplied = true; bpAfterApprove(dest, nr); }
  bpEvent('record.created', dest, nr); bpEvent('record.edited', t, r);
  save(); render(); toast(T('أُنشئ المستند التالي', 'Next document created') + (nr.docNo ? ' · ' + nr.docNo : ''));
}
function bpRecurRun() {
  const c = co(); if (!c || !session) return 0;
  const tk = 'xamiy-bp-recur-' + c.id + '-' + today();
  try { if (sessionStorage.getItem(tk)) return 0; sessionStorage.setItem(tk, '1'); } catch (e) {}
  let made = 0;
  allTools().forEach((t) => {
    if (t.view === 'queue') return;
    t.rows.slice().forEach((r) => {
      const rc = r.recur;
      if (!rc || rc.active === false || r.voided || !rc.next) return;
      const origNext = rc.next; let guard = 0;
      while (rc.next && rc.next <= today() && guard < 12) {
        guard++;
        const clone = JSON.parse(JSON.stringify(r));
        clone.id = uid(); clone.at = new Date().toISOString(); clone.by = userId();
        clone.signs = []; clone.done = !C.flowOf(t).length;
        ['rejected', 'voided', 'hist', '_stockApplied', '_stockDelta', '_batchAlloc', '_serialAlloc', '_journalId', '_coupon', '_pointsCredited', '_pointsTo', 'docNo', '_convertedTo', '_convertedDocNo'].forEach((k) => delete clone[k]);
        clone.comments = []; clone.files = [];
        t.fields.filter((f) => f.type === 'date' && clone.values[f.k]).forEach((f) => { const nv = C.addPeriodISO(String(clone.values[f.k]).slice(0, 10), rc.per, (rc.every || 1) * guard); if (nv) clone.values[f.k] = nv; });
        clone._fromRecur = r.id;
        clone.recur = { ...rc, active: false, next: C.addPeriodISO(origNext, rc.per, (rc.every || 1) * guard) };
        histPush(clone, 'create'); assignDocNo(t, clone); t.rows.push(clone); made++;
        if (clone.done) { const sd = stockApply(t, clone, 1); if (sd != null) clone._stockDelta = sd; clone._stockApplied = true; bpAfterApprove(t, clone); }
        bpEvent('record.created', t, clone);
        rc.next = C.addPeriodISO(rc.next, rc.per, rc.every || 1);
        if (rc.until && rc.next > rc.until) { rc.active = false; break; }
      }
    });
  });
  if (made) save();
  return made;
}
let impData = null;
function impParse(text) {
  const t = tool(view.tool); if (!t) return;
  const rows = C.parseCsv(text);
  if (rows.length < 2) return toast(T('الملف فارغ أو بلا صفوف بيانات', 'The file is empty or has no data rows'), true);
  impData = { rows };
  const fields = t.fields.filter((f) => !C.COMPUTED.includes(f.type));
  const optsFor = (h) => { const m = fields.find((f) => [f.ar, f.en].some((n) => String(n).toLowerCase() === String(h).trim().toLowerCase())); return `<option value="">${T('تجاهل', 'Ignore')}</option>` + fields.map((f) => `<option value="${f.k}"${m && m.k === f.k ? ' selected' : ''}>${esc(L(f))}</option>`).join(''); };
  const mapBox = dlg.querySelector('[data-impmap]');
  if (mapBox) mapBox.innerHTML = '<h4>' + T('مطابقة الأعمدة', 'Column mapping') + '</h4>' + rows[0].map((h, i) => `<label><span>${esc(h || ('#' + (i + 1)))}</span><select data-impcol="${i}">${optsFor(h)}</select></label>`).join('');
  const prev = dlg.querySelector('[data-impprev]');
  if (prev) prev.innerHTML = '<h4>' + T('معاينة', 'Preview') + ' (' + (rows.length - 1) + ')</h4><div class="tablewrap"><table><thead><tr>' + rows[0].map((h) => `<th>${esc(h)}</th>`).join('') + '</tr></thead><tbody>' + rows.slice(1, 6).map((r) => '<tr>' + rows[0].map((_, i) => `<td>${esc(r[i] ?? '')}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>';
}
function importModal(t) {
  impData = null;
  modal(T('استيراد سجلات — ', 'Import records — ') + esc(t.name), `<div class="wide stack">
    <p class="hint">${T('اختر ملف CSV أو الصق محتواه ثم عايِن وطابِق الأعمدة. أول صف هو الترويسات بأسماء الحقول.', 'Choose a CSV file or paste its content, then preview and map the columns. The first row is headers using field names.')}</p>
    <label><span>${T('ملف', 'File')}</span><input type="file" accept=".csv,.txt,.tsv,text/csv" data-impfile></label>
    <label class="wide"><span>${T('أو لصق النص', 'Or paste text')}</span><textarea rows="5" data-imptext dir="ltr"></textarea></label>
    <div class="actions">${btn(T('معاينة ومطابقة', 'Preview & map'), 'impPreview', '', 'sm')}</div>
    <div data-impmap></div><div data-impprev></div></div>`, (form) => {
    if (!impData) return fail(form, T('عايِن الملف أولاً', 'Preview the file first'));
    const rows = impData.rows; impData = null;
    const map = {};
    form.querySelectorAll('[data-impcol]').forEach((sel) => { if (sel.value && map[sel.value] == null) map[sel.value] = +sel.dataset.impcol; });
    if (!Object.keys(map).length) return fail(form, T('طابِق عموداً واحداً على الأقل', 'Map at least one column'));
    pushUndo(T('استيراد سجلات', 'Import records'));
    let added = 0, skipped = 0, warned = 0;
    const linkCache = {};
    rows.slice(1, 1001).forEach((cells) => {
      const values = {};
      Object.entries(map).forEach(([fk, ci]) => {
        const f = t.fields.find((x) => x.k === fk); let v = String(cells[ci] ?? '').trim();
        if (f.type === 'link') {
          if (!v) { values[fk] = ''; return; }
          const tx = tool(f.target);
          if (!linkCache[fk]) { linkCache[fk] = new Map(); (tx ? C.doneRows(tx) : []).forEach((rr) => { linkCache[fk].set(rr.id.toLowerCase(), rr.id); linkCache[fk].set(rowLabel(tx, rr).trim().toLowerCase(), rr.id); }); }
          const hit = linkCache[fk].get(v.toLowerCase());
          if (hit) values[fk] = hit; else { values[fk] = ''; warned++; }
          return;
        }
        if (['number', 'money'].includes(f.type)) { const nn = v.replace(/[٠-٩]/g, (d) => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]).replace(/[^0-9.\-]/g, ''); values[fk] = nn === '' || nn === '-' ? '' : String(num(nn)); return; }
        if (f.type === 'date') { const m = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(v); values[fk] = m ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : ''; if (v && !values[fk]) warned++; return; }
        if (f.type === 'check') { values[fk] = /^(1|true|yes|نعم|صح)$/i.test(v) ? '1' : ''; return; }
        if (['select', 'status'].includes(f.type)) { values[fk] = (f.options || []).includes(v) ? v : ''; if (v && !values[fk]) warned++; return; }
        values[fk] = v.slice(0, 500);
      });
      const missing = t.fields.some((f) => (f.req || f === t.fields[0]) && !C.COMPUTED.includes(f.type) && String(values[f.k] ?? '').trim() === '');
      if (missing) { skipped++; return; }
      const rec = { id: uid(), values, by: userId(), at: new Date().toISOString(), signs: [], done: !C.flowOf(t).length, comments: [], files: [] };
      C.takeSnapshot(co(), t, rec); assignDocNo(t, rec); histPush(rec, 'create'); t.rows.push(rec); added++;
      if (rec.done) { const sd = stockApply(t, rec, 1); if (sd != null) rec._stockDelta = sd; rec._stockApplied = true; bpAfterApprove(t, rec); }
    });
    save(); closeModal(); render();
    toast(T('أُضيفت سجلات', 'Records added') + ': ' + added + (skipped ? ' · ' + T('تُخطّي', 'skipped') + ': ' + skipped : '') + (warned ? ' · ' + T('تحذيرات', 'warnings') + ': ' + warned : ''));
  }, T('استيراد الآن', 'Import now'));
}
/* ---------- v97: stocktake, batch/serial helpers, payroll ---------- */
function expirySoon() {
  const out = [];
  allTools().forEach((t) => { if (!t.stockQty) return; (t.rows || []).forEach((r) => { (r.batches || []).forEach((b) => { if (num(b.qty) > 0 && b.exp) { const dd = C.daysBetween(today(), b.exp); if (dd != null && dd >= 0 && dd <= 30) out.push({ t, r, b, dd }); } }); }); });
  return out.sort((a, b) => a.dd - b.dd);
}
function stocktakeModal(t) {
  const qf = t.fields.find((f) => f.k === t.stockQty); if (!qf) return;
  const items = t.rows.filter((r) => !r.voided && !r.rejected);
  modal(T('جرد المخزون', 'Stocktake') + ' — ' + esc(t.name), `<div class="wide stack"><p class="hint">${T('قارن الكمية المعدودة فعلاً بكمية النظام لكل صنف. ستُنشأ سجلات تسوية بالفروقات فقط، وتبقى قابلة للمراجعة في أداة التسويات.', 'Compare the physically counted quantity with the system quantity per item. Adjustment records are created for differences only, and stay reviewable in the adjustments tool.')}</p>`
    + items.slice(0, 300).map((r) => `<div class="li"><span>${esc(rowLabel(t, r))}<br><small>${T('النظام', 'System')}: ${esc(plain(t, r, qf))}</small></span><input type="number" step="any" data-count="${r.id}" value="${esc(plain(t, r, qf))}" style="width:110px" aria-label="${esc(rowLabel(t, r))}"></div>`).join('')
    + (items.length > 300 ? `<p class="muted">${T('تظهر أول 300 صنف فقط في الجرد الواحد.', 'Only the first 300 items appear in one stocktake.')}</p>` : '') + '</div>', (form) => {
    const c = co(); const d = deptOf(t.id);
    let adj = allTools().find((x) => x.id === t.stockAdjTool) || d.tools.find((x) => x.name === T('تسويات المخزون', 'Stock adjustments'));
    if (!adj) {
      adj = { id: uid(), name: T('تسويات المخزون', 'Stock adjustments'), view: 'table', adjItemK: 'f' + uid(), adjDeltaK: 'f' + uid(), adjReasonK: 'f' + uid(), money: 'none', docStage: 'receipt', docPrefix: 'ADJ', rows: [], flow: [] };
      adj.fields = [
        { k: adj.adjItemK, ar: 'الصنف', en: 'Item', type: 'link', target: t.id },
        { k: adj.adjDeltaK, ar: 'الفرق', en: 'Difference', type: 'number' },
        { k: adj.adjReasonK, ar: T('جرد فعلي', 'Stocktake'), en: T('جرد فعلي', 'Stocktake'), type: 'select', options: [T('جرد فعلي', 'Stocktake'), T('تلف', 'Damage'), T('سرقة/فقد', 'Loss'), T('تصحيح', 'Correction')] }
      ];
      adj.stockMove = { item: adj.adjItemK, qty: adj.adjDeltaK, dir: 'in' };
      d.tools.push(adj); t.stockAdjTool = adj.id;
    }
    pushUndo(T('جرد مخزون', 'Stocktake'));
    let n = 0;
    items.slice(0, 300).forEach((r) => {
      const inp = form.querySelector(`[data-count="${r.id}"]`); if (!inp) return;
      const counted = parseFloat(inp.value); if (!Number.isFinite(counted)) return;
      const sys = num(C.value(c, t, r, qf));
      const diff = Math.round((counted - sys) * 1000) / 1000;
      if (!diff) return;
      const row = { id: uid(), values: { [adj.adjItemK]: r.id, [adj.adjDeltaK]: String(diff), [adj.adjReasonK]: T('جرد فعلي', 'Stocktake') }, by: userId(), at: new Date().toISOString(), signs: [], done: true, comments: [], files: [] };
      histPush(row, 'create'); assignDocNo(adj, row); adj.rows.push(row);
      const sd = stockApply(adj, row, 1); if (sd != null) row._stockDelta = sd; row._stockApplied = true;
      bpEvent('record.created', adj, row); n++;
    });
    save(); closeModal(); render(); toast(T('أُنشئت تسويات', 'Adjustments created') + ': ' + n);
  }, T('اعتماد الجرد', 'Confirm stocktake'));
}
function payslipCalc(e, month) {
  const agg = { ot: 0, bonus: 0, ded: 0 };
  allTools().filter((tt) => /حضور|attendance/i.test(tt.name)).forEach((tt) => {
    const lf = tt.fields.find((f) => f.type === 'link'); if (!lf) return;
    const tgt = tool(lf.target); if (!tgt) return;
    const df = tt.fields.find((f) => f.type === 'date'); if (!df) return;
    const otF = fieldByName(tt, /إضافي|overtime/i), bonF = fieldByName(tt, /مكافأة|bonus/i), dedF = fieldByName(tt, /خصم|deduction/i);
    tt.rows.filter((r) => C.isDone(r) && String(r.values[df.k] || '').slice(0, 7) === month).forEach((r) => {
      const linked = tgt.rows.find((x) => x.id === r.values[lf.k]);
      if (!linked || rowLabel(tgt, linked) !== e.name) return;
      if (otF) agg.ot += num(C.value(co(), tt, r, otF));
      if (bonF) agg.bonus += num(C.value(co(), tt, r, bonF));
      if (dedF) agg.ded += num(C.value(co(), tt, r, dedF));
    });
  });
  const outstanding = (e.advances || []).filter((a) => String(a.at || '').slice(0, 7) <= month).reduce((s, a) => s + Math.max(0, num(a.amt) - num(a.repaid)), 0);
  return { agg, res: C.computePayslip({ salary: num(e.salary), otHours: agg.ot, bonus: agg.bonus, deduction: agg.ded, advanceDue: outstanding }) };
}
function payslipApply(e, month) {
  e.payslips = e.payslips || [];
  const oldIdx = e.payslips.findIndex((p) => p.month === month);
  if (oldIdx >= 0) { const old = e.payslips[oldIdx]; (old.advAlloc || []).forEach((al) => { const a = (e.advances || []).find((x) => x.id === al.advId); if (a) a.repaid = C.r2(Math.max(0, num(a.repaid) - num(al.amt))); }); e.payslips.splice(oldIdx, 1); }
  const { agg, res } = payslipCalc(e, month);
  let rest = res.advTake; const alloc = [];
  (e.advances || []).filter((a) => String(a.at || '').slice(0, 7) <= month && num(a.amt) - num(a.repaid) > 0).sort((x, y) => (String(x.at) < String(y.at) ? -1 : 1)).forEach((a) => { if (rest <= 0) return; const take = C.r2(Math.min(rest, num(a.amt) - num(a.repaid))); if (take > 0) { a.repaid = C.r2(num(a.repaid) + take); alloc.push({ advId: a.id, amt: take }); rest = C.r2(rest - take); } });
  const slip = { month, at: new Date().toISOString(), base: res.base, otHours: C.r2(agg.ot), otRate: res.otRate, otAmt: res.otAmt, bonus: res.bonus, gross: res.gross, deduction: res.deduction, dedCarry: res.dedCarry, advTake: res.advTake, advCarry: res.advCarry, net: res.net, advAlloc: alloc };
  e.payslips.push(slip);
  return slip;
}
function payslipHtml(e, slip) {
  const c = co() || {};
  const row = (label, v, bold) => `<tr${bold ? ' style="font-weight:bold"' : ''}><th>${esc(label)}</th><td>${esc(v)}</td></tr>`;
  return `<h1>${T('كشف راتب', 'Payslip')} — ${esc(e.name)}</h1><p class="sub">${esc(c.name || '')} · ${esc(slip.month)} · ${esc(e.title || '')}</p><table>`
    + row(T('الراتب الأساسي', 'Base salary'), fmt(slip.base))
    + row(T('عمل إضافي', 'Overtime') + ' (' + fmt(slip.otHours) + ' × ' + fmt(slip.otRate) + ')', fmt(slip.otAmt))
    + row(T('المكافآت', 'Bonuses'), fmt(slip.bonus))
    + row(T('الإجمالي المستحق', 'Gross due'), fmt(slip.gross), true)
    + row(T('الخصومات', 'Deductions'), fmt(slip.deduction))
    + (slip.dedCarry > 0 ? row(T('خصومات مرحّلة لشهر لاحق', 'Deductions carried forward'), fmt(slip.dedCarry)) : '')
    + row(T('استقطاع السلف', 'Advances recovered'), fmt(slip.advTake))
    + (slip.advCarry > 0 ? row(T('سلف متبقية مرحّلة', 'Advances carried forward'), fmt(slip.advCarry)) : '')
    + row(T('صافي المستحق', 'Net due'), fmt(slip.net), true)
    + `</table>`;
}
function payslipModal(e) {
  if (!e || !isOwner()) return;
  const months = []; const now = new Date();
  for (let i = 0; i < 12; i++) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); }
  modal(T('كشف الراتب', 'Payslip') + ' — ' + esc(e.name), select(T('الشهر', 'Month'), 'month', months.map((m) => [m, m]), months[0]) + `<p class="hint wide">${T('يُحسب من الراتب الأساسي وساعات الحضور الإضافية والمكافآت والخصومات والسلف المستحقة في ذلك الشهر. إعادة إنشاء نفس الشهر تستبدل الكشف السابق.', 'Calculated from base salary, attendance overtime, bonuses, deductions and advances due that month. Regenerating the same month replaces its payslip.')}</p>`, (form) => {
    pushUndo(T('كشف راتب', 'Payslip'));
    const slip = payslipApply(e, data(form).month);
    save(); closeModal(); bpPrintDoc(payslipHtml(e, slip)); render();
  }, T('إنشاء وطباعة', 'Create & print'));
}
function empAdvModal(e) {
  if (!e || !isOwner()) return;
  modal(T('سلفة جديدة', 'New advance') + ' — ' + esc(e.name), field(T('المبلغ', 'Amount'), 'amt', 'type="number" step="any" min="0.01" required') + field(T('ملاحظة', 'Note'), 'note', 'maxlength="120"'), (form) => {
    const d = data(form); const amt = parseFloat(d.amt);
    if (!(amt > 0)) return fail(form, T('أدخل مبلغاً صحيحاً', 'Enter a valid amount'));
    pushUndo(T('سلفة موظف', 'Employee advance'));
    (e.advances ||= []).push({ id: uid(), at: today(), amt: C.r2(amt), note: d.note || '', repaid: 0 });
    save(); closeModal(); render(); toast(T('حُفظت السلفة', 'Advance saved'));
  });
}
/* ---------- v98: CRM helpers, coupons, loyalty, journal posting ---------- */
function followOverdue() {
  const out = [];
  allTools().forEach((t) => {
    if (t.view !== 'board') return;
    const sf = t.fields.find((f) => f.type === 'status');
    const df = t.fields.find((f) => f.type === 'date' && /متابعة|follow/i.test((f.ar || '') + ' ' + (f.en || '')));
    if (!sf || !df) return;
    t.rows.forEach((r) => { const st = String(r.values[sf.k] || ''), du = String(r.values[df.k] || '').slice(0, 10); if (du && du < today() && !/فاز|خسر|won|lost/i.test(st) && !r.voided) out.push({ t, r, du }); });
  });
  return out;
}
function peopleLink(t) {
  return t.fields.find((f) => f.type === 'link' && tool(f.target) && !tool(f.target).stockQty && BP_PEOPLE.test(tool(f.target).name))
    || t.fields.find((f) => f.type === 'link' && tool(f.target) && !tool(f.target).stockQty);
}
function couponApply(t, r) {
  if (r._coupon || r.voided || r.rejected) return 0;
  const cf = t.fields.find((f) => /كوبون|coupon/i.test((f.ar || '') + ' ' + (f.en || '')) && ['text', 'long', 'select'].includes(f.type));
  if (!cf) return 0;
  const code = String(r.values[cf.k] || '').trim().toUpperCase(); if (!code) return 0;
  const cp = (co().coupons || []).find((x) => x.active !== false && String(x.code).toUpperCase() === code);
  if (!cp || (cp.exp && cp.exp < today()) || (cp.maxUses && (cp.uses || 0) >= cp.maxUses)) return 0;
  const mf = C.moneyField(co(), t); if (!mf) return 0;
  const amt = num(C.value(co(), t, r, mf)); if (amt <= 0) return 0;
  const disc = C.r2(cp.kind === 'pct' ? amt * num(cp.val) / 100 : Math.min(num(cp.val), amt));
  if (disc <= 0) return 0;
  const df = t.fields.find((f) => /خصم|discount/i.test((f.ar || '') + ' ' + (f.en || '')) && f.type === 'money');
  if (df) r.values[df.k] = String(C.r2(num(C.value(co(), t, r, df)) + disc));
  cp.uses = (cp.uses || 0) + 1;
  r._coupon = { code: cp.code, disc, couponId: cp.id };
  return disc;
}
function couponUndo(t, r) {
  if (!r._coupon) return;
  const cp = (co().coupons || []).find((x) => x.id === r._coupon.couponId);
  if (cp) cp.uses = Math.max(0, (cp.uses || 0) - 1);
  delete r._coupon;
}
function couponsModal() {
  const c = co(); c.coupons = c.coupons || [];
  modal(T('الكوبونات ونقاط الولاء', 'Coupons & loyalty'), `<div class="wide stack">`
    + c.coupons.map((cp) => `<div class="li"><span><code>${esc(cp.code)}</code><small>${cp.kind === 'pct' ? fmt(cp.val) + '%' : fmt(cp.val)} · ${T('استُخدم', 'used')} ${cp.uses || 0}${cp.maxUses ? '/' + cp.maxUses : ''} · ${esc(cp.exp || T('بلا انتهاء', 'no expiry'))}</small></span>${btn(cp.active === false ? T('تفعيل', 'Enable') : T('تعطيل', 'Disable'), 'couponToggle', cp.id, 'sm')}</div>`).join('')
    + (c.coupons.length ? '' : `<p class="muted">${T('لا كوبونات بعد.', 'No coupons yet.')}</p>`)
    + `<p class="hint">${T('يُطبَّق الكوبون تلقائياً عند اعتماد سجل فيه حقل باسم «كوبون»، وتُمنح نقاط ولاء للعميل عند كل بيع معتمد (نقطة لكل 10 من العملة، قابلة للتعديل من إعدادات كوبونات لاحقاً عبر الحقل).', 'A coupon applies automatically when an approved record has a field named “Coupon”, and loyalty points are granted to the customer on each approved sale.')}</p>`
    + field(T('الكود', 'Code'), 'code', 'required maxlength="24"')
    + select(T('النوع', 'Kind'), 'kind', [['pct', T('نسبة %', 'Percent %')], ['amt', T('مبلغ ثابت', 'Fixed amount')]], 'pct')
    + field(T('القيمة', 'Value'), 'val', 'type="number" step="any" min="0.01" required')
    + field(T('الانتهاء (اختياري)', 'Expiry (optional)'), 'exp', 'type="date"')
    + field(T('الحد الأقصى للاستخدامات (اختياري)', 'Max uses (optional)'), 'maxUses', 'type="number" min="1" step="1"')
    + '</div>', (form) => {
    const d = data(form);
    const code = d.code.trim().toUpperCase().replace(/\s+/g, '-');
    if (!code || c.coupons.some((x) => String(x.code).toUpperCase() === code)) return fail(form, T('الكود مكرر أو غير صحيح', 'Code is duplicated or invalid'));
    if (!(parseFloat(d.val) > 0)) return fail(form, T('أدخل قيمة صحيحة', 'Enter a valid value'));
    pushUndo(T('كوبون جديد', 'New coupon'));
    c.coupons.push({ id: uid(), code, kind: d.kind === 'amt' ? 'amt' : 'pct', val: C.r2(d.val), exp: d.exp || '', maxUses: parseInt(d.maxUses) > 0 ? parseInt(d.maxUses) : 0, uses: 0, active: true });
    save(); closeModal(); render(); couponsModal();
  });
}
function pointsApply(t, r) {
  if (r._pointsCredited != null || r.voided || r.rejected) return;
  if (C.financeKind(co(), t) !== 'in') return;
  const lf = peopleLink(t); if (!lf) return;
  const tt = tool(lf.target); const crow = tt && tt.rows.find((x) => x.id === r.values[lf.k]);
  if (!crow) return;
  const mf = C.moneyField(co(), t); if (!mf) return;
  const pts = C.pointsFor(num(C.value(co(), t, r, mf)) * C.rateToBase(co(), t), co().loyaltyPer || 10);
  if (pts <= 0) return;
  crow.points = String(num(crow.points) + pts);
  r._pointsCredited = pts; r._pointsTo = crow.id;
}
function pointsUndo(t, r) {
  if (r._pointsCredited == null) return;
  const lf = peopleLink(t);
  const tt = lf && tool(lf.target);
  const crow = tt && tt.rows.find((x) => x.id === (r._pointsTo || r.values[lf.k]));
  if (crow) crow.points = String(Math.max(0, num(crow.points) - r._pointsCredited));
  delete r._pointsCredited; delete r._pointsTo;
}
function journalPostForRow(t, r) {
  const c = co();
  if (!c || !C.isDone(r) || r.voided || r.rejected) return null;
  if (C.journalForSrc(c, t.id, r.id).some((e) => !e.reversed)) return null;
  const mf = C.moneyField(c, t); if (!mf) return null;
  const amt = C.r2(num(C.value(c, t, r, mf)) * C.rateToBase(c, t));
  if (amt <= 0) return null;
  const rate = num(t.vat), tax = rate > 0 ? C.r2(amt * rate / (100 + rate)) : 0, net = C.r2(amt - tax);
  let lines = null;
  if (/تحصيل|collection|receipt|المقبوضات/i.test(t.name)) lines = [{ code: '1110', d: amt }, { code: '1310', c: amt }];
  else {
    const kind = C.financeKind(c, t);
    if (kind === 'in') lines = [{ code: '1310', d: amt }, { code: '4100', c: net }, ...(tax > 0 ? [{ code: '2110', c: tax }] : [])];
    else if (kind === 'out') {
      if (/مشتريات|purchase/i.test(t.name)) lines = [{ code: '1510', d: net }, ...(tax > 0 ? [{ code: '2110', d: tax }] : []), { code: '2210', c: amt }];
      else if (/رواتب|salar|payroll/i.test(t.name)) lines = [{ code: '5200', d: amt }, { code: '1110', c: amt }];
      else lines = [{ code: '5100', d: net }, ...(tax > 0 ? [{ code: '2110', d: tax }] : []), { code: '1110', c: amt }];
    }
  }
  if (!lines) return null;
  const e = C.postJournal(c, { desc: t.name + ' · ' + rowLabel(t, r), lines, src: { toolId: t.id, rowId: r.id }, by: meName() });
  if (e) r._journalId = e.id;
  return e;
}
function journalReverseForRow(t, r) {
  C.journalForSrc(co(), t.id, r.id).filter((e) => !e.reversed).forEach((e) => C.reverseJournal(co(), e.id, meName()));
  delete r._journalId;
}
function journalCorrect(t, r) {
  journalReverseForRow(t, r);
  journalPostForRow(t, r);
}
function bpAfterApprove(t, r) {
  try { couponApply(t, r); } catch (e) {}
  try { pointsApply(t, r); } catch (e) {}
  try { journalPostForRow(t, r); } catch (e) {}
}
function bpAfterReverse(t, r) {
  try { journalReverseForRow(t, r); } catch (e) {}
  try { pointsUndo(t, r); } catch (e) {}
  try { couponUndo(t, r); } catch (e) {}
}
/* ---------- v98: accounting screens ---------- */
function acctLineHtml() {
  const opts = co().accounts.map((a) => `<option value="${a.id}">${esc(a.code)} · ${esc(L(a))}</option>`).join('');
  return `<div class="li"><select data-al-acct aria-label="${T('الحساب', 'Account')}">${opts}</select><input type="number" step="any" min="0" data-al-d placeholder="${T('مدين', 'Debit')}" style="width:100px"><input type="number" step="any" min="0" data-al-c placeholder="${T('دائن', 'Credit')}" style="width:100px"></div>`;
}
function acctManualModal() {
  C.ensureChart(co());
  modal(T('قيد يومية يدوي', 'Manual journal entry'), field(T('المرجع', 'Reference'), 'ref', 'maxlength="30"', 'JE-' + today()) + field(T('البيان', 'Description'), 'desc', 'maxlength="120"') + field(T('التاريخ', 'Date'), 'date', 'type="date"', today()) + `<div class="wide" data-acctlines>${acctLineHtml()}${acctLineHtml()}</div><div class="wide">${btn(T('إضافة سطر', 'Add line'), 'acctLineAdd', '', 'sm')}</div><p class="hint wide">${T('يجب أن يتساوى مجموع المدين مع الدائن، وسطرين على الأقل.', 'Total debit must equal total credit, with at least two lines.')}</p>`, (form) => {
    const d = data(form);
    const accts = form.querySelectorAll('[data-al-acct]'), ds = form.querySelectorAll('[data-al-d]'), cs = form.querySelectorAll('[data-al-c]');
    const lines = [...accts].map((sel, i) => ({ a: sel.value, d: parseFloat(ds[i].value) || 0, c: parseFloat(cs[i].value) || 0 }));
    const e = C.postJournal(co(), { at: (d.date || today()) + 'T12:00:00', ref: d.ref || undefined, desc: d.desc, lines, by: meName() });
    if (!e) return fail(form, T('القيد غير متوازن أو ناقص الأسطر', 'Entry is unbalanced or incomplete'));
    save(); closeModal(); render(); toast(T('حُفظ القيد', 'Entry posted'));
  });
}
function acctAddModal() {
  C.ensureChart(co());
  modal(T('حساب جديد', 'New account'), field(T('الكود', 'Code'), 'code', 'required maxlength="12"') + field(T('الاسم', 'Name'), 'name', 'required maxlength="60"') + select(T('النوع', 'Type'), 'type', [['asset', T('أصل', 'Asset')], ['liability', T('خصم/التزام', 'Liability')], ['equity', T('حقوق ملكية', 'Equity')], ['revenue', T('إيراد', 'Revenue')], ['expense', T('مصروف', 'Expense')]], 'expense'), (form) => {
    const d = data(form);
    if (co().accounts.some((a) => a.code === d.code.trim())) return fail(form, T('الكود مستخدم من قبل', 'Code already in use'));
    pushUndo(T('حساب جديد', 'New account'));
    co().accounts.push({ id: uid(), code: d.code.trim(), ar: d.name.trim(), en: d.name.trim(), type: d.type });
    save(); closeModal(); render();
  });
}
function acctBackfill() {
  const c = co(); C.ensureChart(c);
  let n = 0;
  allTools().forEach((t) => t.rows.forEach((r) => { if (C.isDone(r) && !r.rejected && journalPostForRow(t, r)) n++; }));
  save(); render(); toast(T('رُحّلت قيود جديدة', 'New entries posted') + ': ' + n);
}
function assetModal() {
  C.ensureChart(co());
  modal(T('أصل ثابت جديد', 'New fixed asset'), field(T('الاسم', 'Name'), 'name', 'required maxlength="60"') + field(T('التكلفة', 'Cost'), 'cost', 'type="number" step="any" min="0.01" required') + field(T('تاريخ الشراء', 'Purchase date'), 'date', 'type="date" required', today()) + field(T('العمر الإنتاجي بالسنوات', 'Useful life (years)'), 'life', 'type="number" step="any" min="0.25" required value="5"') + check(T('سجّل قسط الشراء الآن في دفتر اليومية (مدين أصول / دائن خزينة)', 'Post the purchase now (Dr fixed assets / Cr cash)'), 'buyNow', true), (form) => {
    const d = data(form); const cost = parseFloat(d.cost), life = parseFloat(d.life);
    if (!(cost > 0) || !(life > 0)) return fail(form, T('أدخل تكلفة وعمراً صحيحين', 'Enter a valid cost and life'));
    const c = co();
    pushUndo(T('أصل ثابت', 'Fixed asset'));
    const asset = { id: uid(), name: d.name.trim(), cost: C.r2(cost), date: d.date || today(), life };
    c.assets = c.assets || []; c.assets.push(asset);
    if (d.buyNow) C.postJournal(c, { at: asset.date + 'T12:00:00', desc: asset.name, lines: [{ code: '1410', d: asset.cost }, { code: '1110', c: asset.cost }], src: { assetId: asset.id, purchase: true }, by: meName() });
    save(); closeModal(); render(); toast(T('حُفظ الأصل', 'Asset saved'));
  });
}
function deprRun() {
  const c = co(); C.ensureChart(c);
  const month = today().slice(0, 7); let n = 0;
  (c.assets || []).forEach((a) => {
    if ((c.journal || []).some((e) => e.src && e.src.assetId === a.id && e.src.month === month)) return;
    const sy = +(a.date || month).slice(0, 4), sm = +((a.date || month).slice(5, 7) || 1);
    const ty = +month.slice(0, 4), tm = +month.slice(5, 7);
    const elapsed = (ty - sy) * 12 + (tm - sm) + 1;
    if (elapsed < 1 || elapsed > Math.round(a.life * 12)) return;
    const amt = C.r2(a.cost / (a.life * 12));
    if (!(amt > 0)) return;
    if (C.postJournal(c, { at: month + '-01T12:00:00', ref: 'DEP-' + month, desc: a.name, lines: [{ code: '5300', d: amt }, { code: '1420', c: amt }], src: { assetId: a.id, month }, by: meName() })) n++;
  });
  save(); render(); toast(n ? T('رُحّل إهلاك', 'Depreciation posted') + ': ' + n : T('لا إهلاك مستحق هذا الشهر', 'No depreciation due this month'));
}
function acctView() {
  const c = co(); C.ensureChart(c);
  const tb = C.trialBalance(c), bs = C.balanceSheet(c), bals = C.acctBalances(c);
  const acctName = (id) => { const a = c.accounts.find((x) => x.id === id); return a ? a.code + ' ' + L(a) : ''; };
  const j = [...(c.journal || [])].slice(-25).reverse();
  const sec = (title, body) => `<section class="panel stat wide"><h3>${title}</h3>${body}</section>`;
  const listOf = (rows) => rows.length ? rows.map((x) => `<div class="li"><span>${esc(x.code)} · ${esc(x.label)}</span><b>${fmt(x.amt)}</b></div>`).join('') : `<p class="muted">${T('لا شيء.', 'Nothing.')}</p>`;
  const tbHtml = tb.rows.length ? `<div class="tablewrap"><table><thead><tr><th>${T('الحساب', 'Account')}</th><th>${T('مدين', 'Debit')}</th><th>${T('دائن', 'Credit')}</th></tr></thead><tbody>${tb.rows.map((m) => `<tr><td>${esc(m.account.code)} · ${esc(L(m.account))}</td><td class="num">${m.bal > 0 ? fmt(m.bal) : ''}</td><td class="num">${m.bal < 0 ? fmt(-m.bal) : ''}</td></tr>`).join('')}</tbody><tfoot><tr><td>${T('الإجمالي', 'Totals')}</td><td class="num">${fmt(tb.totDr)}</td><td class="num">${fmt(tb.totCr)}</td></tr></tfoot></table></div>${tb.balanced ? '' : `<p class="muted">${T('اختلال بين الطرفين — راجع القيود.', 'Out of balance — review the entries.')}</p>`}` : `<p class="muted">${T('لا قيود بعد. رحّل السجلات المعتمدة أو أضف قيداً يدوياً.', 'No entries yet. Post approved records or add a manual entry.')}</p>`;
  const bsHtml = `<div class="cards">` + sec(T('الأصول', 'Assets'), listOf(bs.assets) + `<div class="li"><span><b>${T('مجموع الأصول', 'Total assets')}</b></span><b>${fmt(bs.totalA)}</b></div>`)
    + sec(T('الخصوم وحقوق الملكية', 'Liabilities & equity'), listOf(bs.liabilities) + listOf(bs.equity) + (bs.profit ? `<div class="li"><span>${T('صافي ربح الفترة', 'Current period profit')}</span><b>${fmt(bs.profit)}</b></div>` : '') + `<div class="li"><span><b>${T('المجموع', 'Total')}</b></span><b>${fmt(bs.totalLE)}</b></div>`) + `</div><p class="muted">${bs.balanced ? T('الميزانية متوازنة.', 'Balance sheet balances.') : T('الميزانية غير متوازنة بعد — أكمل الترحيل.', 'Balance sheet does not balance yet — finish posting.')}</p>`;
  const jHtml = j.length ? j.map((e) => `<article class="panel"><small class="muted">${esc(e.ref)} · ${esc(e.at ? String(e.at).slice(0, 10) : '')} · ${esc(e.desc || '')}</small><p>${(e.lines || []).map((l) => `${esc(acctName(l.a))} — ${l.d ? T('مدين', 'Dr') + ' ' + fmt(l.d) : T('دائن', 'Cr') + ' ' + fmt(l.c)}`).join(' · ')}</p>${e.reversalOf ? `<span class="badge wait">${T('قيد عكسي', 'Reversal')}</span>` : ''}${e.reversed ? `<span class="badge bad">${T('مُعكوس', 'Reversed')}</span>` : ''}</article>`).join('') : `<p class="muted">${T('لا قيود بعد.', 'No entries yet.')}</p>`;
  const chartHtml = `<div class="tablewrap"><table><thead><tr><th>${T('الكود', 'Code')}</th><th>${T('الحساب', 'Account')}</th><th>${T('النوع', 'Type')}</th><th>${T('الرصيد', 'Balance')}</th></tr></thead><tbody>${bals.map((m) => `<tr><td>${esc(m.account.code)}</td><td>${esc(L(m.account))}</td><td>${esc(m.account.type)}</td><td class="num">${m.bal ? fmt(Math.abs(m.bal)) + (m.bal > 0 ? ' ' + T('مدين', 'Dr') : ' ' + T('دائن', 'Cr')) : ''}</td></tr>`).join('')}</tbody></table></div>`;
  const assetsHtml = (c.assets || []).length ? c.assets.map((a) => `<div class="li"><span>${esc(a.name)}<br><small>${esc(a.date)} · ${fmt(a.life)} ${T('سنوات', 'years')} · ${T('شهرياً', 'monthly')} ${fmt(C.r2(a.cost / (a.life * 12)))}</small></span><b>${fmt(a.cost)}</b></div>`).join('') : `<p class="muted">${T('لا أصول ثابتة مسجلة.', 'No fixed assets recorded.')}</p>`;
  return shell(pageHead(T('المحاسبة', 'Accounting'), T('قيود مزدوجة متوازنة: كل عملية معتمدة تُرحَّل تلقائياً، والإبطال ينشئ قيداً عكسياً لا يحذف الأصل.', 'Balanced double entries: every approved record posts automatically, and voiding creates a reversing entry.'),
    btn(I('plus', 16) + T('قيد يدوي', 'Manual entry'), 'acctManual', '', 'primary') + btn(T('ترحيل المعتمد سابقاً', 'Post previously approved'), 'acctBackfill') + btn(T('حساب جديد', 'New account'), 'acctAdd'))
    + `<div class="statgrid">${sec(T('ميزان المراجعة', 'Trial balance'), tbHtml)}${sec(T('قائمة المركز المالي', 'Balance sheet'), bsHtml)}</div>`
    + `<h2 class="section">${T('دفتر اليومية', 'Journal')}</h2><div class="cards">${jHtml}</div>`
    + sec(T('دليل الحسابات', 'Chart of accounts'), chartHtml)
    + sec(T('الأصول الثابتة والإهلاك', 'Fixed assets & depreciation'), assetsHtml + `<div class="actions">${btn(I('plus', 15) + T('أصل ثابت جديد', 'New fixed asset'), 'assetAdd', '', 'sm')}${btn(T('ترحيل إهلاك هذا الشهر', 'Post this month’s depreciation'), 'deprRun', '', 'sm')}</div>`));
}

/* ---------- v94 Phase 5: outbound webhook events (fire-and-forget, never blocks work) ---------- */
async function bpWhSig(secret, body) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function bpEvent(type, t, r, extra) {
  const c = co();
  if (!c || !c.whUrl || typeof fetch !== 'function') return;
  const payload = { event: type, at: new Date().toISOString(), company: { id: c.id, name: c.name }, tool: t ? { id: t.id, name: t.name } : null, row: r ? { id: r.id, values: r.values, done: !!r.done, rejected: !!r.rejected, voided: !!r.voided } : null, ...(extra || {}) };
  const body = JSON.stringify(payload);
  (async () => {
    try {
      const headers = { 'Content-Type': 'application/json', 'X-Xamiy-Event': type };
      if (c.whSecret && crypto?.subtle) headers['X-Xamiy-Signature'] = await bpWhSig(c.whSecret, body);
      const res = await fetch(c.whUrl, { method: 'POST', headers, body });
      c.whLast = { at: Date.now(), ok: !!res.ok, status: res.status };
    } catch (e) { c.whLast = { at: Date.now(), ok: false, status: 0 }; }
    try { save(); } catch (e) {}
  })();
}
/* ---------- v94 Phase 4: notifications (my pending + new comments) ---------- */
function notifSeenKey() { return 'xamiy-bp-seen:' + (co()?.id || '') + ':' + userId(); }
function notifSeen() { try { return +localStorage.getItem(notifSeenKey()) || 0; } catch (e) { return 0; } }
function newComments() {
  const seen = notifSeen(), meId = userId(), out = [];
  allTools().forEach((t) => { if (level(t) < 1) return; t.rows.forEach((r) => (r.comments || []).forEach((c) => { if (c.by !== meId && new Date(c.at).getTime() > seen) out.push({ t, r, c }); })); });
  return out.sort((a, b) => new Date(b.c.at) - new Date(a.c.at));
}
function notifCount() { try { return pending().length + newComments().length + expirySoon().length + followOverdue().length; } catch (e) { return 0; } }
function notifModal() {
  const p = pending(), nc = newComments(), ex = expirySoon(), fo = followOverdue();
  modal(T('التنبيهات', 'Notifications'), `<div class="wide stack">
    <h4>${T('بانتظار إجراء', 'Awaiting action')} (${p.length})</h4>
    ${p.length ? p.slice(0, 10).map(({ t, r }) => `<div class="li"><span><small>${esc(deptOf(t.id)?.name || '')} / ${esc(t.name)}</small><br><b>${esc(rowLabel(t, r))}</b></span>${btn(T('فتح', 'Open'), 'gopen', t.id, 'sm primary', `data-row="${r.id}"`)}</div>`).join('') : `<p class="muted">${T('لا شيء معلق.', 'Nothing pending.')}</p>`}
    <h4>${T('دفعات قاربت على الانتهاء (30 يوماً)', 'Batches expiring within 30 days')} (${ex.length})</h4>
    ${ex.length ? ex.slice(0, 10).map(({ t, r, b, dd }) => `<div class="li"><span><small>${esc(t.name)}</small><br><b>${esc(rowLabel(t, r))}</b> · ${esc(b.code)}<br><small>${T('ينتهي خلال', 'expires in')} ${dd} ${T('يوم', 'days')} — ${esc(b.exp)}</small></span>${btn(T('فتح', 'Open'), 'gopen', t.id, 'sm primary', `data-row="${r.id}"`)}</div>`).join('') : `<p class="muted">${T('لا دفعات قاربة الانتهاء.', 'No expiring batches.')}</p>`}
    <h4>${T('متابعات صفقات متأخرة', 'Overdue deal follow-ups')} (${fo.length})</h4>
    ${fo.length ? fo.slice(0, 10).map(({ t, r, du }) => `<div class="li"><span><small>${esc(t.name)}</small><br><b>${esc(rowLabel(t, r))}</b><br><small>${T('كان مقرراً', 'was due')} ${esc(du)}</small></span>${btn(T('فتح', 'Open'), 'gopen', t.id, 'sm primary', `data-row="${r.id}"`)}</div>`).join('') : `<p class="muted">${T('لا متابعات متأخرة.', 'No overdue follow-ups.')}</p>`}
    <h4>${T('تعليقات جديدة', 'New comments')} (${nc.length})</h4>
    ${nc.length ? nc.slice(0, 15).map(({ t, r, c }) => `<div class="li"><span><small>${esc(t.name)} · ${esc(c.name)} · ${when(c.at)}</small><br>${esc(c.text.slice(0, 120))}</span>${btn(T('فتح', 'Open'), 'gopen', t.id, 'sm', `data-row="${r.id}"`)}</div>`).join('') : `<p class="muted">${T('لا تعليقات جديدة.', 'No new comments.')}</p>`}
  </div>`, null);
  try { localStorage.setItem(notifSeenKey(), String(Date.now())); } catch (e) {}
}
/* ---------- v94 Phase 3: employee edit incl. monthly salary ---------- */
function empEditModal(e) {
  if (!e || !isOwner()) return;
  modal(T('تعديل الموظف', 'Edit employee') + ' — ' + esc(e.name),
    field(T('الاسم', 'Name'), 'name', 'required maxlength="80"', e.name)
    + field(T('المسمى الوظيفي', 'Job title'), 'title', 'maxlength="80"', e.title || '')
    + field(T('الراتب الشهري', 'Monthly salary'), 'salary', 'type="number" step="any" min="0"', e.salary ?? ''), (form) => {
      const d = data(form);
      if (!d.name) return;
      pushUndo(T('تعديل موظف', 'Edit employee'));
      e.name = d.name; e.title = d.title || '';
      const sal = parseFloat(d.salary);
      if (sal > 0) e.salary = sal; else delete e.salary;
      save(); closeModal(); render();
    });
}
function bpAttach(input) {
  const t = tool(input.dataset.tool), r = t && t.rows.find((x) => x.id === input.dataset.id);
  const file = input.files && input.files[0];
  if (!t || !r || !file || !(isOwner() || level(t) >= 2)) return;
  if (file.size > 512 * 1024) { toast(T('الملف أكبر من 512KB', 'File exceeds 512KB'), true); input.value = ''; return; }
  if ((r.files || []).length >= 3) { toast(T('الحد الأقصى 3 مرفقات لكل سجل', 'Maximum 3 attachments per record'), true); input.value = ''; return; }
  const rd = new FileReader();
  rd.onload = () => { (r.files ||= []).push({ name: file.name, size: file.size, by: userId(), data: String(rd.result || '') }); save(); detailModal(t, r); };
  rd.readAsDataURL(file);
  input.value = '';
}
function detailModal(t, r) {
  const byMe = (who) => isOwner() || who === userId();
  const feed = [
    ...(r.signs || []).map((s) => ({ at: s.at, html: `<li><span class="dot"></span><div><b>${esc(s.label)}</b><small>${T('وقّع', 'Signed by')}: ${esc(s.name)} · ${when(s.at)}</small></div></li>` })),
    ...(r.hist || []).filter((h) => h.t === 'create' || h.t === 'edit').map((h) => ({ at: h.at, html: `<li><span class="dot"></span><div><b>${esc(h.t === 'create' ? T('أُنشئ', 'Created') : T('عُدّل', 'Edited'))}</b><small>${esc(h.name || '')} · ${when(h.at)}</small></div></li>` })),
    ...(r.comments || []).map((c) => ({ at: c.at, html: `<li><span class="dot"></span><div><b>${esc(c.name || '')}</b><small>${when(c.at)}</small><p>${esc(c.text)}</p>${byMe(c.by) ? `<div class="actions"><button type="button" class="ib sm" data-a="delComment" data-tool="${t.id}" data-id="${r.id}" data-cid="${c.id}" aria-label="${T('حذف التعليق', 'Delete comment')}">${I('x', 13)}</button></div>` : ''}</div></li>` })),
    ...(r.voided ? [{ at: r.voided.at, html: `<li><span class="dot bad"></span><div><b>${T('أبطله', 'Voided by')} ${esc(r.voided.name)}</b><small>${esc(r.voided.reason)} · ${when(r.voided.at)}</small></div></li>` }] : []),
    ...(r.rejected ? [{ at: r.rejected.at, html: `<li><span class="dot bad"></span><div><b>${T('رفضه', 'Rejected by')} ${esc(r.rejected.name)}</b><small>${esc(r.rejected.reason)} · ${when(r.rejected.at)}</small></div></li>` }] : []),
  ].sort((a, b) => new Date(a.at || 0) - new Date(b.at || 0)).map((x) => x.html).join('');
  const files = (r.files || []).map((f, i) => `<li><span>${I('download', 14)} ${/^data:(image\/(png|jpe?g|gif|webp)|text\/plain|application\/(pdf|octet-stream))[;,]/i.test(f.data || '') ? `<a href="${esc(f.data)}" download="${esc(f.name)}">${esc(f.name)}</a>` : `<span>${esc(f.name)}</span>`} <small>(${Math.max(1, Math.round((f.size || 0) / 1024))}KB)</small></span>${byMe(f.by) ? `<button type="button" class="ib sm" data-a="delFile" data-tool="${t.id}" data-id="${r.id}" data-idx="${i}" aria-label="${T('حذف المرفق', 'Delete attachment')}">${I('x', 14)}</button>` : ''}</li>`).join('');
  const docExtra = (() => {
    let h = '';
    if (r.docNo) h += `<div class="wide"><h4>${T('المستند', 'Document')}</h4><p>${T('رقم المستند', 'Document no.')}: <b>${esc(r.docNo)}</b>${t.docStage ? ' · ' + esc(docStageLabel(t.docStage)) : ''}${r._convertedTo ? '<br>' + T('حُوّل إلى', 'Converted to') + ': ' + esc(tool(r._convertedTo)?.name || '') + (r._convertedDocNo ? ' (' + esc(r._convertedDocNo) + ')' : '') : ''}</p></div>`;
    if (t.stockQty) {
      const canM = isOwner() || level(t) >= 2;
      const bl = (r.batches || []).map((b) => { const dd = b.exp ? C.daysBetween(today(), b.exp) : null; return `<li><span>${I('box', 14)} ${esc(b.code)} · ${T('المتبقي', 'remaining')} ${fmt(b.qty)}${b.exp ? ' · ' + T('الانتهاء', 'expiry') + ' ' + esc(b.exp) : ''}${dd != null && dd >= 0 && dd <= 30 ? ` <span class="badge bad">${T('قارب الانتهاء', 'expiring soon')}</span>` : ''}</span>${canM ? `<button type="button" class="ib sm" data-a="batchDel" data-tool="${t.id}" data-id="${r.id}" data-batch="${b.id}" aria-label="${T('حذف الدفعة', 'Delete batch')}">${I('x', 13)}</button>` : ''}</li>`; }).join('');
      const sl = (r.serials || []);
      h += `<div class="wide"><h4>${T('الدفعات والأرقام التسلسلية', 'Batches & serial numbers')}</h4>`
        + (bl ? `<ul class="files">${bl}</ul>` : `<p class="muted">${T('لا دفعات مسجلة.', 'No batches recorded.')}</p>`)
        + (sl.length ? `<p class="muted">${T('أرقام تسلسلية', 'Serials')}: ${sl.filter((x) => x.st !== 'out').length} ${T('متاح', 'available')} · ${sl.filter((x) => x.st === 'out').length} ${T('خارج', 'out')}</p>` : `<p class="muted">${T('لا أرقام تسلسلية.', 'No serial numbers.')}</p>`)
        + (canM ? `<div class="grid"><label><span>${T('رمز الدفعة', 'Batch code')}</span><input data-batch-code maxlength="40"></label><label><span>${T('الكمية', 'Quantity')}</span><input type="number" step="any" min="0" data-batch-qty></label><label><span>${T('تاريخ الانتهاء', 'Expiry date')}</span><input type="date" data-batch-exp></label></div><div class="actions">${btn(T('إضافة دفعة', 'Add batch'), 'batchAdd', r.id, 'sm', `data-tool="${t.id}"`)}</div><label class="wide"><span>${T('أرقام تسلسلية جديدة (كل رقم في سطر)', 'New serial numbers (one per line)')}</span><textarea rows="3" data-serial-text dir="ltr"></textarea></label><div class="actions">${btn(T('إضافة الأرقام', 'Add serials'), 'serialAdd', r.id, 'sm', `data-tool="${t.id}"`)}</div>` : '')
        + '</div>';
    }
    return h;
  })();
  modal(esc(rowLabel(t, r)), `<dl class="wide">${t.fields.map((f) => `<div><dt>${esc(L(f))}</dt><dd>${show(t, r, f)}</dd></div>`).join('')}</dl>
    <div class="wide">${stateBadge(t, r)}<ul class="feed">${feed}</ul></div>
    ${docExtra}${files ? `<div class="wide"><h4>${T('المرفقات', 'Attachments')}</h4><ul class="files">${files}</ul></div>` : ''}
    ${isOwner() || level(t) >= 2 ? `<div class="wide"><label class="btn sm">${I('plus', 14)} ${T('إرفاق ملف (512KB كحد أقصى)', 'Attach file (512KB max)')}<input type="file" data-attach data-tool="${t.id}" data-id="${r.id}" hidden></label></div>` : ''}
    ${level(t) >= 1 ? `<div class="wide commentbox"><label>${T('تعليق جديد', 'New comment')}<textarea data-comment-text rows="2" maxlength="1000"></textarea></label><div class="actions"><button type="button" class="btn primary sm" data-a="addComment" data-tool="${t.id}" data-id="${r.id}">${T('إضافة تعليق', 'Add comment')}</button></div></div>` : ''}
    <div class="wide"><button type="button" class="btn" data-print-rec>${I('printer', 16)} ${T('طباعة', 'Print')}</button></div>`, null);
  const pb = dlg.querySelector('[data-print-rec]');
  if (pb) pb.addEventListener('click', () => bpPrintRecord(t, r));
}
/* Create, edit or sign a record. `step` limits the inputs to the fields of that signature step. */
function rowModal(t, row, step) {
  const editable = step ? C.stepFields(t, step) : t.fields.filter((f) => !C.COMPUTED.includes(f.type));
  const ticket = !row && t.view === 'queue' && C.queueState(t) ? C.nextTicket(t, new Date().toISOString().slice(0, 10)) : '';
  const inputs = editable.map((f) => {
    const v = row?.values[f.k] ?? (f === t.fields[0] ? ticket : ''), label = esc(L(f)), req = (f.req || f === t.fields[0]) ? 'required' : '';
    if (f.type === 'long') return area(label, f.k, v, req);
    if (f.type === 'check') return check(label, f.k, !!v);
    if (f.type === 'select' || f.type === 'status') return select(label, f.k, [...(f.type === 'select' ? [['', '—']] : []), ...f.options.map((o) => [o, o])], v, req);
    if (f.type === 'link') { const x = tool(f.target); return select(label, f.k, [['', '—'], ...(x ? C.doneRows(x) : []).map((r) => [r.id, rowLabel(x, r)])], v, req); }
    const type = { number: 'number', money: 'number', date: 'date', phone: 'tel', email: 'email' }[f.type] || 'text';
    return field(label, f.k, `type="${type}" ${type === 'number' ? 'step="any"' : ''} ${req}`, v);
  }).join('');
  const before = row && step ? t.fields.filter((f) => !editable.includes(f)) : [];
  const context = before.length ? `<dl class="wide">${before.map((f) => `<div><dt>${esc(L(f))}</dt><dd>${show(t, row, f)}</dd></div>`).join('')}</dl>` : '';
  const recurHtml = (!step || !row) && t.view !== 'queue' ? `<div class="wide"><label><span>${T('تكرار السجل تلقائياً', 'Repeat this record automatically')}</span><select name="recurPer">${[['none', T('بدون تكرار', 'No repeat')], ['day', T('يومي', 'Daily')], ['week', T('أسبوعي', 'Weekly')], ['month', T('شهري', 'Monthly')], ['year', T('سنوي', 'Yearly')]].map(([v, l]) => `<option value="${v}"${(row?.recur?.per || 'none') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label><span>${T('كل', 'Every')}</span><input type="number" min="1" name="recurEvery" value="${row?.recur?.every || 1}"></label><label><span>${T('حتى تاريخ (اختياري)', 'Until (optional)')}</span><input type="date" name="recurUntil" value="${esc(row?.recur?.until || '')}"></label></div>` : '';
  const title = step ? esc(step.name) : row ? T('تعديل سجل', 'Edit record') : T('سجل جديد', 'New record');
  const note = step ? `<p class="hint wide">${T('بالضغط على «توقيع» يُسجل اسمك على هذه الخطوة ولا يمكن التراجع.', 'Pressing Sign records your name on this step and cannot be undone.')}</p>` : '';
  modal(title, context + inputs + recurHtml + note + (step && row ? `<div class="wide">${btn(T('رفض العملية', 'Reject'), 'reject', row.id, 'danger', `data-tool="${t.id}"`)}</div>` : ''), (form) => {
    const d = data(form);
    DB = C.load(); // another tab may have signed meanwhile
    const fresh = tool(t.id);
    const current = row && fresh?.rows.find((r) => r.id === row.id);
    const freshStep = fresh && step && (current ? C.nextStep(fresh, current) : C.flowOf(fresh)[0]);
    const allowed = fresh && (step ? freshStep?.id === step.id && (current ? canSign(fresh, current) : canCreate(fresh)) : row ? current && canEdit(fresh) : canCreate(fresh) && !C.flowOf(fresh).length);
    if (!allowed) { closeModal(); render(); return toast(T('تغيّرت حالة السجل أو صلاحيتك، أعد المحاولة', 'The record or your access changed, try again'), true); }
    if (!step) pushUndo(T('حفظ سجل', 'Save record'));
    const record = current || { id: uid(), values: {}, by: userId(), at: new Date().toISOString(), done: !step };
    const appliedBefore = !!record._stockApplied;
    editable.forEach((f) => (record.values[f.k] = d[f.k] || ''));
    if (!current) assignDocNo(fresh, record);
    C.takeSnapshot(co(), fresh, record);
    if ((!step || !current) && fresh.view !== 'queue') { const per = d.recurPer; if (per && per !== 'none') { const every = Math.max(1, parseInt(d.recurEvery) || 1); const df0 = fresh.fields.find((x) => x.type === 'date' && record.values[x.k]); record.recur = { per, every, next: C.addPeriodISO(String(df0 ? record.values[df0.k] : today()).slice(0, 10), per, every) || today(), active: true }; if (d.recurUntil) record.recur.until = d.recurUntil; } else delete record.recur; }
    if (step) C.sign(fresh, record, freshStep, userId(), me()?.name || co().owner || 'Owner');
    if (!current) fresh.rows.push(record);
    if (!current) histPush(record, 'create'); else if (!step) histPush(record, 'edit');
    if (record.done && !appliedBefore) { const sd = stockApply(fresh, record, 1); if (sd != null) record._stockDelta = sd; record._stockApplied = true; }
    if (record.done && !appliedBefore) bpAfterApprove(fresh, record);
    else if (record.done && appliedBefore && current) journalCorrect(fresh, record);
    if (save()) { bpEvent(current ? (step ? 'record.signed' : 'record.edited') : 'record.created', fresh, record); try { sessionStorage.removeItem('xamiy-bp-recur-' + co().id + '-' + today()); } catch (e) {} closeModal(); render(); if (step) toast(record.done ? T('اعتُمدت العملية نهائياً', 'The operation is approved') : T('تم توقيعك وأُرسلت للخطوة التالية', 'Signed and sent to the next step')); }
  }, step ? T('توقيع', 'Sign') : T('حفظ', 'Save'), row ? null : 'rownew:' + t.id);
}
function rejectModal(t, id) {
  modal(T('رفض العملية', 'Reject operation'), area(T('سبب الرفض', 'Reason'), 'reason', '', 'required maxlength="200"'), (form) => {
    const r = tool(t.id)?.rows.find((x) => x.id === id);
    if (!r || !canSign(tool(t.id), r)) return closeModal();
    r.rejected = { by: userId(), name: me()?.name || co().owner || 'Owner', reason: data(form).reason, at: new Date().toISOString() };
    histPush(r, 'reject');
    bpEvent('record.rejected', tool(t.id) || t, r);
    save(); closeModal(); render();
  }, T('رفض', 'Reject'));
}

/* ---------- owner: builder ---------- */
const TYPE_NAMES = () => ({ text: T('نص', 'Text'), long: T('نص طويل', 'Long text'), number: T('رقم', 'Number'), money: T('مبلغ', 'Money'), date: T('تاريخ', 'Date'), phone: T('هاتف', 'Phone'), email: T('بريد', 'Email'), check: T('صح/خطأ', 'Checkbox'), select: T('قائمة خيارات', 'Choice list'), status: T('حالة (أعمدة لوحة)', 'Status (board columns)'), link: T('ربط', 'Link'), lookup: T('جلب', 'Fetch'), rollup: T('تجميع', 'Total'), formula: T('حساب', 'Calculate') });
const BASIC_TYPES = ['text', 'long', 'number', 'money', 'date', 'phone', 'email', 'check', 'select', 'status'];
const fieldName = (t, k) => L(t?.fields.find((f) => f.k === k) || { ar: '?' });
// Readable code line for each connection rule.
function ruleText(t, f) {
  const me_ = `[${t.name}].${L(f)}`;
  if (f.type === 'link') return `${me_} = ${T('اختر_من', 'PICK_FROM')}([${tool(f.target)?.name || '?'}])`;
  if (f.type === 'lookup') { const link = t.fields.find((x) => x.k === f.via); return `${me_} = ${T('اجلب', 'FETCH')}(${fieldName(t, f.via)}.${fieldName(tool(link?.target), f.target)})`; }
  if (f.type === 'rollup') { const src = tool(f.source); return `${me_} = ${f.target ? T('مجموع', 'SUM') : T('عدد', 'COUNT')}([${src?.name || '?'}]${f.target ? '.' + fieldName(src, f.target) : ''} ${T('حيث', 'WHERE')} ${fieldName(src, f.via)} = ${T('هذا', 'THIS')})`; }
  return `${me_} = ${f.formula}`;
}
function addBlock(kind) {
  const t = tool(view.tool);
  if (!t) return;
  const name = field(T('اسم الحقل الجديد', 'New field name'), 'label', 'required maxlength="40"');
  const links = t.fields.filter((f) => f.type === 'link' && tool(f.target));
  const others = allTools().filter((x) => x.id !== t.id);
  let body, missing = '';
  if (kind === 'field') body = name + select(T('النوع', 'Type'), 'type', BASIC_TYPES.map((k) => [k, TYPE_NAMES()[k]]), 'text') + field(T('خيارات القائمة أو الحالة (بفواصل)', 'Choices for list or status (comma separated)'), 'options') + check(T('حقل إلزامي', 'Required field'), 'req', false);
  if (kind === 'link') { if (!others.length) missing = T('أنشئ أداة ثانية أولاً ليتم الربط بها.', 'Create a second tool to link to first.'); body = name + select(T('يختار من أداة', 'Picks from tool'), 'target', others.map((x) => [x.id, deptOf(x.id).name + ' / ' + x.name])); }
  if (kind === 'lookup') {
    const choices = links.flatMap((l) => tool(l.target).fields.map((f) => [l.k + '|' + f.k, L(l) + ' › ' + L(f)]));
    if (!choices.length) missing = T('أضف أولاً قاعدة «ربط» في هذه الأداة.', 'Add a Link rule to this tool first.');
    body = name + select(T('اجلب من', 'Fetch from'), 'lookup', choices);
  }
  if (kind === 'rollup') {
    const choices = others.flatMap((src) => src.fields.filter((f) => f.type === 'link' && f.target === t.id).flatMap((via) => [[`${src.id}|${via.k}|`, `${T('عدد سجلات', 'Count of')} ${src.name} (${L(via)})`],
      ...src.fields.filter((f) => isNum(src, f)).map((f) => [`${src.id}|${via.k}|${f.k}`, `${T('مجموع', 'Sum of')} ${L(f)} — ${src.name} (${L(via)})`])]));
    if (!choices.length) missing = T('أضف أولاً قاعدة «ربط» في أداة أخرى تشير إلى هذه الأداة.', 'First add a Link rule in another tool pointing here.');
    body = name + select(T('المصدر', 'Source'), 'rollup', choices);
  }
  if (kind === 'formula') body = name + field(T('المعادلة', 'Formula'), 'formula', 'required maxlength="200"') + `<div class="wide"><small class="muted">${T('اضغط لإدراج حقل أو عملية', 'Tap to insert a field or operator')}</small><div class="actions">${t.fields.filter((f) => isNum(t, f)).map((f) => btn(esc(L(f)), 'insert', '{' + L(f) + '}', 'sm')).join('')}${['+', '-', '*', '/', '(', ')'].map((o) => btn(o, 'insert', o, 'sm')).join('')}</div></div>`;
  const titles = { field: T('حقل جديد', 'New field'), link: T('قاعدة ربط', 'Link rule'), lookup: T('قاعدة جلب', 'Fetch rule'), formula: T('قاعدة حساب', 'Calculate rule'), rollup: T('قاعدة تجميع', 'Total rule') };
  if (missing) return modal(titles[kind], `<p class="wide">${missing}</p>`, null);
  modal(titles[kind], body, (form) => {
    const d = data(form);
    if (/[{}]/.test(d.label) || t.fields.some((f) => [f.ar, f.en].includes(d.label))) return fail(form, T('اسم الحقل مكرر أو فيه أقواس', 'Field name is duplicated or has braces'));
    const f = { k: 'f' + uid(), ar: d.label, en: d.label, type: kind === 'field' ? d.type : kind };
    if (d.req) f.req = 1;
    if (f.type === 'select' || f.type === 'status') {
      f.options = [...new Set(d.options.split(/[,،]/).map((x) => x.trim()).filter(Boolean))];
      if (!f.options.length) return fail(form, T('أدخل الخيارات', 'Enter the choices'));
    }
    if (kind === 'link') f.target = d.target;
    if (kind === 'lookup') [f.via, f.target] = d.lookup.split('|');
    if (kind === 'rollup') [f.source, f.via, f.target] = d.rollup.split('|');
    if (kind === 'formula') {
      const names = t.fields.flatMap((x) => [x.k, x.ar, x.en]);
      const refs = [...d.formula.matchAll(/\{([^}]*)\}/g)].map((m) => m[1].trim());
      if (C.calc(d.formula, () => 1) === null || refs.some((r) => !names.includes(r))) return fail(form, T('المعادلة غير صحيحة أو تشير إلى حقل غير موجود', 'The formula is invalid or refers to a missing field'));
      f.formula = d.formula;
    }
    t.fields.push(f); save(); closeModal(); render(); toast(T('تمت الإضافة', 'Added'));
  }, T('إضافة', 'Add'));
}
function delField(k) {
  const t = tool(view.tool);
  const lost = C.dependents(co(), t, [k]).filter((x) => !(x.tool === t.id && x.k === k)).map((x) => { const s = tool(x.tool); return s.name + ': ' + L(s.fields.find((f) => f.k === x.k)); });
  confirmBox(T('حذف الحقل؟', 'Delete the field?') + (lost.length ? `<br><small>${T('ستُحذف أيضاً', 'Also removes')}: ${lost.map(esc).join(T('، ', ', '))}</small>` : ''), () => { C.removeFields(co(), tool(t.id), [k]); save(); render(); });
}
const addTool = (d, name, fields, viewType) => { const t = { id: uid(), name, view: viewType, fields, rows: [], flow: [] }; d.tools.push(t); save(); return t; };
function catalogModal(deptId) {
  const state = { ind: co().industry, variant: '', q: '', limit: 40 };
  modal(T('فهرس القوالب', 'Template catalog'), `
    ${select(T('المجال', 'Industry'), 'ind', [['', T('كل المجالات', 'All industries')], ['common', T('مشتركة لكل الشركات', 'Common to all')], ...industryOptions()], state.ind, 'data-cat')}
    ${select(T('طريقة الاستخدام', 'Way of use'), 'variant', [['', T('الكل', 'All')], ...CAT.variants.map((v) => [v.id, L(v)])], '', 'data-cat')}
    <label class="wide"><span>${T('بحث', 'Search')}</span><input name="q" data-cat placeholder="${T('مثال: العملاء، المخزون…', 'e.g. customers, stock…')}"></label>
    <div class="wide" id="cat-list"></div>`, () => closeModal(), T('تم', 'Done'));
  const form = dlg.querySelector('form'), list = dlg.querySelector('#cat-list');
  const draw = () => {
    const found = CAT.templates.filter((t) => (!state.ind || t.ind === state.ind) && (!state.variant || t.variant === state.variant) && (!state.q || (t.ar + ' ' + t.en).toLowerCase().includes(state.q.toLowerCase())));
    list.innerHTML = `<p class="muted">${fmt(found.length)} ${T('قالب', 'templates')}</p><div class="catalog">${found.slice(0, state.limit).map((t) => `<button type="button" class="tpl" data-tpl="${t.id}">${I('plus', 14)}${esc(L(t))}</button>`).join('')}</div>${found.length > state.limit ? `<button type="button" class="btn block" data-more>${T('عرض المزيد', 'Show more')}</button>` : ''}`;
  };
  form.addEventListener('input', (e) => { if (e.target.hasAttribute('data-cat')) { state[e.target.name] = e.target.value; state.limit = 40; draw(); } });
  list.addEventListener('click', (e) => {
    if (e.target.closest('[data-more]')) { state.limit += 40; draw(); return; }
    const b = e.target.closest('[data-tpl]');
    if (!b) return;
    const tpl = CAT.templates.find((t) => t.id === b.dataset.tpl);
    const added = addTool(dept(deptId), L(tpl), tpl.build(LANG), tpl.view); const fk = C.financeKind(co(), added); if (fk !== 'none') { added.money = fk; save(); } editor.select(added.id);
    b.disabled = true; render(); toast(T('أُضيفت: ', 'Added: ') + L(tpl));
  });
  draw();
}
/* ---------- owner: signature flows ---------- */
function flows() {
  return shell(pageHead(T('مسارات التوقيع', 'Signature flows'), T('حدّد من ينشئ العملية ومن يوقّعها قبل اعتمادها. بلا خطوات تُعتمد فوراً.', 'Decide who creates an operation and who signs before it counts. With no steps it is final at once.'))
    + (allTools().length ? co().depts.filter((d) => d.tools.length).map((d) => `<h2 class="section">${esc(d.name)}</h2><div class="stack">${d.tools.map((t) => `<article class="panel"><div class="panelhead"><h3>${esc(t.name)}</h3>${btn(I('plus', 16) + T('خطوة', 'Step'), 'step', t.id, 'sm primary', 'data-step=""')}</div>
      ${C.flowOf(t).length ? `<ol class="flowline">${C.flowOf(t).map((s, i) => `<li><b>${i + 1}</b><div>${esc(s.name)}<small>${esc(signers(s))}</small></div>
        <div class="actions">${i ? ibtn('up', T('قبل', 'Earlier'), 'stepUp', t.id, '', `data-step="${s.id}"`) : ''}${ibtn('edit', T('تعديل', 'Edit'), 'step', t.id, '', `data-step="${s.id}"`)}${ibtn('trash', T('إزالة الخطوة', 'Remove step'), 'stepDel', t.id, 'danger', `data-step="${s.id}"`)}</div></li>`).join('')}</ol>`
        : `<p class="muted">${T('اعتماد فوري: من لديه صلاحية الإضافة يسجل العملية نهائياً.', 'Instant: whoever may add records makes them final.')}</p>`}</article>`).join('')}</div>`).join('')
      : empty('flow', T('أنشئ أدوات أولاً.', 'Create tools first.'), btn(T('فتح المحرر', 'Open the editor'), 'go', 'builder', 'primary'))));
}
function stepModal(toolId, stepId) {
  const t = tool(toolId), old = C.flowOf(t).find((s) => s.id === stepId);
  const inputs = t.fields.filter((f) => !C.COMPUTED.includes(f.type));
  modal((old ? T('تعديل خطوة', 'Edit step') : T('خطوة توقيع جديدة', 'New signature step')) + ' — ' + esc(t.name),
    field(T('اسم الخطوة', 'Step name'), 'name', 'required maxlength="60" placeholder="' + T('مثال: موافقة المحاسب', 'e.g. Accountant approval') + '"', old?.name) +
    `<fieldset class="wide"><legend>${T('من يوقّع؟ (بلا اختيار: أي موظف لديه صلاحية الإضافة)', 'Who signs? (none selected: anyone with add access)')}</legend>${co().employees.filter((e) => !e.noKey).map((e) => check(esc(e.name) + (e.title ? ` <small>${esc(e.title)}</small>` : ''), 'who_' + e.id, old?.who.includes(e.id))).join('') || `<p class="muted">${T('لا يوجد موظفون لديهم مفتاح', 'No employees with a key')}</p>`}</fieldset>` +
    `<fieldset class="wide"><legend>${T('الحقول التي يملؤها في هذه الخطوة', 'Fields filled at this step')}</legend>${inputs.map((f) => check(esc(L(f)), 'fld_' + f.k, old?.fields.includes(f.k))).join('')}</fieldset><p class="muted wide">${T('الحقول غير المحددة في أي خطوة تُملأ في الخطوة الأولى.', 'Fields not assigned to any step are filled in the first one.')}</p>`,
    (form) => {
      const d = data(form);
      const s = { id: old?.id || uid(), name: d.name, who: co().employees.filter((e) => d['who_' + e.id]).map((e) => e.id), fields: inputs.filter((f) => d['fld_' + f.k]).map((f) => f.k) };
      t.flow ||= [];
      // A field belongs to one step only.
      t.flow.forEach((x) => (x.fields = x.fields.filter((k) => !s.fields.includes(k))));
      const i = t.flow.findIndex((x) => x.id === s.id);
      if (i < 0) t.flow.push(s); else t.flow[i] = s;
      save(); closeModal(); render();
    });
}

/* ---------- owner: employees and company ---------- */
function bpLoadSheet() { if (window.XLSX) return Promise.resolve(); return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'; s.onload = () => res(); s.onerror = rej; document.head.appendChild(s); }); }
async function bpImportEmployees(input) {
  const f = input.files && input.files[0]; input.value = ''; if (!f || !co()) return;
  try {
    let text;
    const fn = String(f.name || '').toLowerCase();
    if (fn.endsWith('.xlsx')) { await bpLoadSheet(); const wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array' }); text = window.XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]); }
    else if (fn.endsWith('.xls')) { const raw = await f.text(); const doc = new DOMParser().parseFromString(raw, 'text/html'); text = [...doc.querySelectorAll('tr')].map((tr) => [...tr.querySelectorAll('td,th')].map((c) => '"' + String(c.textContent || '').replace(/"/g, '""') + '"').join(',')).join('\n') || raw; }
    else { const buf = await f.arrayBuffer(); try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('windows-1256').decode(buf); } }
    const rows = text.split(/\r?\n/).map((r) => r.split(',').map((c) => c.trim().replace(/^"|"$/g, ''))).filter((r) => r[0]);
    let added = 0, skipped = 0;
    for (const r of rows) {
      const name = (r[0] || '').trim();
      if (!name || /^(name|الاسم)$/i.test(name)) { skipped++; continue; }
      try { await addEmployee(co(), name, (r[1] || '').trim(), (r[3] || '').trim() ? (r[3] || '').trim().toUpperCase() : null, '', (r[2] || '').trim()); added++; }
      catch (e) { skipped++; }
    }
    render();
    toast(added + ' ' + T('موظف تم استيراده', 'employees imported') + (skipped ? ' · ' + skipped + ' ' + T('تم تخطيه', 'skipped') : ''));
  } catch (e) { toast(T('تعذر الاستيراد', 'Import failed'), true); }
}
window.bpImportEmployees = bpImportEmployees;
function gresHtml() {
  const q = (view.gq || '').trim().toLowerCase();
  if (q.length < 2) return `<p class="muted center">${T('اكتب حرفين على الأقل للبحث في كل الأدوات', 'Type at least 2 characters to search all tools')}</p>`;
  const hits = [];
  allTools().forEach((t) => { if (!level(t)) return; t.rows.forEach((r) => { if (t.fields.map((f) => plain(t, r, f)).join(' ').toLowerCase().includes(q)) hits.push({ t, r }); }); });
  if (!hits.length) return `<p class="muted center">${T('لا نتائج مطابقة', 'No matching results')}</p>`;
  return `<div class="cards">${hits.slice(0, 50).map(({ t, r }) => `<article class="panel"><small class="muted">${esc(deptOf(t.id)?.name || '')} / ${esc(t.name)}</small><h3>${esc(rowLabel(t, r))}</h3>${stateBadge(t, r)}<div class="actions">${btn(I('eye', 15) + T('فتح', 'Open'), 'gopen', t.id, 'sm primary', `data-row="${r.id}"`)}</div></article>`).join('')}</div>${hits.length > 50 ? `<p class="muted center">${T('أول 50 نتيجة من', 'First 50 of')} ${hits.length}</p>` : ''}`;
}
function gsearchView() {
  return shell(pageHead(T('بحث عام', 'Global search'), T('يبحث في سجلات كل أدواتك وعلى كل الحقول.', 'Searches records across all your tools and fields.')) + `<label class="search">${I('search', 17)}<input data-gsearch placeholder="${T('بحث في كل شيء…', 'Search everything…')}" value="${esc(view.gq || '')}"></label><div id="gres">${gresHtml()}</div>`);
}
function tasksView() {
  const c = co(); c.tasks = c.tasks || [];
  const owner = isOwner();
  const list = c.tasks.slice().sort((a, b) => (a.done === b.done) ? String(a.due || '9999-99-99').localeCompare(String(b.due || '9999-99-99')) : (a.done ? 1 : -1));
  const done = c.tasks.filter((t) => t.done).length;
  const byPerson = {};
  c.tasks.forEach((t) => { if (t.assignee) { byPerson[t.assignee] = byPerson[t.assignee] || { done: 0, all: 0 }; byPerson[t.assignee].all++; if (t.done) byPerson[t.assignee].done++; } });
  const rows = list.map((t) => `<div class="li section-item${t.due && !t.done && t.due < today() ? ' late' : ''}"><span><b style="${t.done ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(t.title)}</b><br><small>${esc(t.assignee || '—')}${t.due ? ' · ' + esc(t.due) : ''}${t.due && !t.done && t.due < today() ? ' · <b class="neg">' + T('متأخرة', 'Overdue') + '</b>' : ''}${t.recur ? ' · ' + T('متكررة', 'Recurring') : ''}${t.due && !t.done && t.due === today() ? ' · <b>' + T('مستحقة اليوم', 'Due today') + '</b>' : ''}</small></span><span class="row"><button class="chip ${t.done ? 'on' : ''}" data-a="taskToggle" data-id="${t.id}">${t.done ? T('تم', 'Done') : T('إتمام', 'Complete')}</button>${owner ? `<button class="ib" data-a="taskEdit" data-id="${t.id}" aria-label="${T('تعديل', 'Edit')}">${I('edit', 16)}</button><button class="ib" data-a="taskDel" data-id="${t.id}" aria-label="Delete">${I('x', 16)}</button>` : ''}</span></div>`).join('');
  const people = Object.entries(byPerson).map(([n, v]) => `<div class="li"><span>${esc(n)}</span><b>${v.done}/${v.all}</b></div>`).join('');
  const late = lateTasks().length;
  return pageHead(T('لوحة المهام', 'Tasks board'), T('مهام الفريق — الإنجاز يظهر هنا مباشرة', 'Team tasks — achievement shows here live') + ` — ${done}/${c.tasks.length}`, owner ? btn(I('plus', 17) + T('مهمة جديدة', 'New task'), 'taskAdd', '', 'primary') : '')
    + (late ? `<p class="notice late">${I('inbox', 17)}<span>${T('تنبيه:', 'Reminder:')} ${late} ${T('مهمة متأخرة تحتاج إنجاز', 'overdue tasks need completion')}</span></p>` : '')
    + `<div class="card">${rows || `<p>${T('لا مهام بعد', 'No tasks yet')}</p>`}</div>`
    + (people ? `<div class="card"><h3>${T('الإنجاز حسب الشخص', 'Achievement by person')}</h3>${people}</div>` : '');
}
function bpAdvanceDue(iso, recur) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
  if (recur === 'daily') d.setDate(d.getDate() + 1);
  else if (recur === 'weekly') d.setDate(d.getDate() + 7);
  else if (recur === 'monthly') { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); }
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function taskModal(task) {
  const c = co(); c.tasks = c.tasks || [];
  const people = [...new Set([...(c.employees || []).map((e) => e.name), ...c.tasks.map((t) => t.assignee).filter(Boolean), ...(task && task.assignee ? [task.assignee] : [])])];
  const t0 = task || {};
  modal(task ? T('تعديل المهمة', 'Edit task') : T('مهمة جديدة', 'New task'),
    `<label>${T('العنوان', 'Title')}<input name="title" required value="${esc(t0.title || '')}"></label><label>${T('المسؤول', 'Assignee')}<select name="assignee"><option value="">${T('بدون مسؤول', 'Unassigned')}</option>${people.map((n) => `<option value="${esc(n)}"${t0.assignee === n ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label><label>${T('تاريخ الاستحقاق', 'Due date')}<input name="due" type="date" value="${esc(t0.due || '')}"></label><label>${T('التكرار', 'Repeat')}<select name="recur">${[['', T('لا يتكرر', 'Does not repeat')], ['daily', T('يومياً', 'Daily')], ['weekly', T('أسبوعياً', 'Weekly')], ['monthly', T('شهرياً', 'Monthly')]].map(([v, l]) => `<option value="${v}"${(t0.recur || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`,
    (form) => {
      const d = data(form); if (!d.title) return;
      pushUndo(task ? T('تعديل مهمة', 'Edit task') : T('مهمة جديدة', 'New task'));
      if (task) Object.assign(task, { title: d.title, assignee: d.assignee || '', due: d.due || '', recur: d.recur || '' });
      else c.tasks.push({ id: uid(), title: d.title, assignee: d.assignee || '', due: d.due || '', recur: d.recur || '', done: false, createdAt: Date.now() });
      save(); closeModal(); render();
    }, undefined, task ? null : 'task:new');
}
function staffView() {
  return shell('<input type="file" id="bpEmpCsvInput" accept=".csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onchange="bpImportEmployees(this)">' + pageHead(T('الموظفون', 'Employees'), T('موظف بمفتاح وصلاحيات، أو موظف فقط بلا رمز وبلا صلاحيات — القرار للمدير.', 'An employee with a key and permissions, or employee only with no code and no permissions — the manager decides.'), btn(I('plus', 17) + T('موظف جديد', 'New employee'), 'newEmp', '', 'primary') + btn(T('استيراد CSV', 'Import CSV'), 'importEmpCsv'))
    + `<div class="cards">${co().employees.map((e) => `<article class="panel person"><div class="cocard"><span class="avatar">${esc([...e.name][0] || '?')}</span><div><b>${esc(e.name)}</b><small>${esc(e.title || '—')}${e.email ? ' • ' + esc(e.email) : ''}</small></div>${e.salary ? ` · ${T('الراتب', 'Salary')}: ${fmt(e.salary)}` : ''}${e.noKey ? `<span class="badge bad">${T('بدون رمز أمان', 'No security code')}</span>` : e.active ? '' : `<span class="badge bad">${T('موقوف', 'Disabled')}</span>`}</div>
      ${e.noKey ? `<p class="muted">${T('موظف فقط: بلا مفتاح دخول وبلا أي صلاحيات.', 'Employee only: no access key and no permissions.')}</p>`
        + `<div class="actions">${btn(I('edit', 15) + T('تعديل', 'Edit'), 'empEdit', e.id, 'sm')}${btn(I('printer', 15) + T('كشف راتب', 'Payslip'), 'payslip', e.id, 'sm')}${btn(T('سلفة', 'Advance'), 'adv', e.id, 'sm')}${btn(I('key', 15) + T('إصدار مفتاح له لاحقاً', 'Issue a key later'), 'rekey', e.id, 'sm primary')}${btn(e.active ? T('إيقاف', 'Disable') : T('تفعيل', 'Enable'), 'toggleEmp', e.id, 'sm')}${ibtn('trash', T('حذف', 'Delete'), 'delEmp', e.id, 'danger')}</div>`
        : `<code class="key sm">X•••-••••-••••-••••</code><p class="muted">${allTools().filter((t) => e.perms[t.id] || C.isSigner(t, e.id)).length} ${T('أداة متاحة', 'tools available')}</p>${e.keyHashFast ? '' : `<p class="muted">${T('الدخول السحابي غير مفعّل لهذا المفتاح بعد — اضغط «إظهار المفتاح» مرة لتفعيله.', 'Cloud sign-in is not activated for this key yet — reveal the key once to activate it.')}</p>`}
      <div class="actions">${btn(I('edit', 15) + T('تعديل', 'Edit'), 'empEdit', e.id, 'sm')}${btn(I('printer', 15) + T('كشف راتب', 'Payslip'), 'payslip', e.id, 'sm')}${btn(T('سلفة', 'Advance'), 'adv', e.id, 'sm')}${btn(I('lock', 15) + T('الصلاحيات', 'Permissions'), 'perms', e.id, 'sm primary')}${btn(I('key', 15) + T('إظهار المفتاح', 'Reveal key'), 'reveal', e.id, 'sm')}${btn(T('مفتاح جديد', 'New key'), 'rekey', e.id, 'sm')}${btn(e.active ? T('إيقاف', 'Disable') : T('تفعيل', 'Enable'), 'toggleEmp', e.id, 'sm')}${ibtn('trash', T('حذف', 'Delete'), 'delEmp', e.id, 'danger')}</div>`}</article>`).join('')}</div>`);
}
const showKey = (e, key) => modal(T('مفتاح مرور', 'Access key') + ' — ' + esc(e.name), `<div class="wide center"><code class="key">${esc(key)}</code><div class="actions center">${btn(T('نسخ', 'Copy'), 'copy', key, 'primary')}</div></div>`, null);
function permsModal(e) {
  if (e.noKey) { // no code means no permissions: the employee is only listed in the company
    modal(T('صلاحيات', 'Permissions') + ' — ' + esc(e.name), `<p class="wide">${T('هذا الموظف أُنشئ بلا رمز أمان، لذلك لا صلاحيات له إطلاقاً — هو موظف فقط. لإعطائه صلاحيات، أصدر له مفتاحاً أولاً من زر «إصدار مفتاح له لاحقاً» في بطاقته.', 'This employee was created without a security code, so they have no permissions at all — employee only. To grant permissions, issue them a key first with the “Issue a key later” button on their card.')}</p>`, null);
    return;
  }
  const levels = [['0', T('مخفية', 'Hidden')], ['1', T('عرض فقط', 'View')], ['2', T('إضافة وتعديل', 'Add & edit')], ['3', T('تحكم كامل (مع الحذف)', 'Full (with delete)')]];
  const body = co().depts.map((d) => `<fieldset class="wide"><legend>${esc(d.name)}</legend>${select(T('الكل في هذا القسم', 'All in this department'), '_all', [['', '—'], ...levels], '', 'data-all')}
    ${d.tools.map((t) => select(esc(t.name), t.id, levels, String(e.perms[t.id] || 0))).join('') || '<p class="muted">—</p>'}</fieldset>`).join('');
  modal(T('صلاحيات', 'Permissions') + ' — ' + esc(e.name), body || `<p class="wide">${T('أنشئ قسماً وأدوات أولاً.', 'Create a department and tools first.')}</p>`, (form) => {
    const d = data(form);
    e.perms = {};
    allTools().forEach((t) => { if (num(d[t.id])) e.perms[t.id] = num(d[t.id]); });
    save(); closeModal(); render(); toast(T('حُفظت الصلاحيات', 'Permissions saved'));
  });
}
/* Rooms hold at most 30 active employees each; rooms are unlimited — a new one is created automatically when all are full. */
const ROOM_MAX = 30;
function companyOffices(company) {
  if (!company.offices?.length) company.offices = [{ id: uid(), name: '' }];
  return company.offices;
}
function roomOf(company, e) { return companyOffices(company).some((o) => o.id === e.seat?.o) ? e.seat.o : companyOffices(company)[0].id; }
const roomLoad = (company, id) => company.employees.filter((x) => x.active && roomOf(company, x) === id).length;
const freeRoom = (company) => companyOffices(company).find((o) => roomLoad(company, o.id) < ROOM_MAX);
// Every other employee across all of the owner's companies, for global key-uniqueness checks.
function keyPeersFor(excludeId) {
  const out = [];
  (DB.companies || []).forEach((c) => (c.employees || []).forEach((e) => { if (e.id !== excludeId) out.push({ salt: c.salt, emp: e }); }));
  return out;
}
async function addEmployee(company, name, title, code, officeId = '', email = '') {
  const chosen = companyOffices(company).find((o) => o.id === officeId);
  let room = (chosen && roomLoad(company, chosen.id) < ROOM_MAX) ? chosen : freeRoom(company);
  if (!room) { room = { id: uid(), name: '' }; companyOffices(company).push(room); }
  const e = { id: uid(), name, title, ...(email ? { email: String(email).trim().toLowerCase() } : {}), perms: {}, active: true, seat: { o: room.id } };
  let key = null;
  if (code) key = await C.setEmployeeKey(company, e, code, keyPeersFor(e.id)); else e.noKey = true; // no code: no key, no permissions — just an employee
  company.employees.push(e);
  return { e, key };
}
function profileView() {
  return shell(pageHead(T('ملف الشركة', 'Company profile'))
    + `<form class="panel" data-f="profile"><div class="grid">${companyFields(co())}${contactFields(co())}</div><p class="err" role="alert"></p><button class="btn primary">${T('حفظ', 'Save')}</button></form>
    <section class="panel"><h3>${T('النسخ الاحتياطي', 'Backup')}</h3><p class="muted">${T('ملف يحتوي كل بيانات الشركة. احفظه في مكان آمن.', 'A file with all company data. Keep it safe.')}</p><div class="actions">${btn(I('download', 17) + T('تنزيل نسخة', 'Download backup'), 'backup')}<label class="btn">${I('upload', 17)}${T('استعادة من ملف', 'Restore from file')}<input type="file" accept="application/json" data-restore hidden></label></div></section>
    <section class="panel"><h3>${T('التكامل والربط', 'Integrations')}</h3>
      <form data-f="integrations"><div class="grid">
        <label><span>${T('رابط Webhook', 'Webhook URL')}</span><input name="whUrl" type="url" dir="ltr" placeholder="https://…" value="${esc(co().whUrl || '')}"></label>
        <label><span>${T('سر التوقيع (اختياري)', 'Signing secret (optional)')}</span><input name="whSecret" type="text" dir="ltr" autocomplete="off" value="${esc(co().whSecret || '')}"></label>
      </div><p class="muted">${T('عند أي حدث سجل (إنشاء، تعديل، توقيع، إبطال، حذف، تعليق) يُرسل POST JSON إلى هذا الرابط مع توقيع HMAC-SHA256 في ترويسة X-Xamiy-Signature عند وجود سر.', 'On any record event (create, edit, sign, void, delete, comment) a JSON POST is sent to this URL, with an HMAC-SHA256 signature in X-Xamiy-Signature when a secret is set.')}</p>
      <p class="err" role="alert"></p><div class="actions"><button class="btn primary">${T('حفظ الربط', 'Save integration')}</button>${btn(T('إرسال حدث اختبار', 'Send test event'), 'whTest', '', 'sm')}<span class="muted">${co().whLast ? T('آخر محاولة', 'Last attempt') + ': ' + esc(when(new Date(co().whLast.at).toISOString())) + ' — ' + (co().whLast.ok ? 'OK ' + co().whLast.status : T('فشل', 'Failed') + ' ' + co().whLast.status) : ''}</span></div></form>
      <div class="stack" style="margin-top:1rem">
        <b>${T('رمز الـ API (قراءة فقط)', 'API token (read-only)')}</b>
        ${co().apiTokenHash ? `<p class="muted">${T('مفعّل وينتهي بـ', 'Active, ends with')} <code dir="ltr">••••${esc(co().apiTokenLast4 || '')}</code> — GET <code dir="ltr">/functions/v1/bp-api</code> + <code dir="ltr">Authorization: Bearer TOKEN</code></p><div class="actions">${btn(T('تجديد الرمز', 'Regenerate token'), 'apiGen', '', 'sm')}${btn(T('إلغاء الرمز', 'Revoke token'), 'apiRevoke', '', 'sm danger')}</div>`
        : `<p class="muted">${T('يتيح قراءة بيانات شركتك عبر API لمن يحمل الرمز.', 'Lets the token holder read your company data via API.')}</p><div class="actions">${btn(T('إنشاء رمز API', 'Generate API token'), 'apiGen', '', 'sm primary')}</div>`}
      </div></section>`);
}

/* ---------- appearance ---------- */
function settings() {
  const ui = prefs().ui;
  const chips = (key, list, label = (x) => x) => `<div class="actions">${list.map((x) => btn(label(x), 'ui', x, 'chipbtn ' + (ui[key] === x ? 'on' : ''), `data-key="${key}"`)).join('')}</div>`;
  const moNames = { slide: T('انزلاق', 'Slide'), fade: T('تلاشي', 'Fade'), zoom: T('تكبير', 'Zoom'), rise: T('صعود', 'Rise'), none: T('بدون', 'None') };
  return shell(pageHead(T('المظهر والإعدادات', 'Appearance'), T('التغييرات تخص حسابك أنت فقط.', 'These choices apply to your account only.'))
    + `<section class="panel"><h3>${T('المظهر', 'Mode')}</h3>${chips('theme', ['dark', 'light'], (x) => (x === 'dark' ? T('داكن', 'Dark') : T('فاتح', 'Light')))}</section>
    <section class="panel"><h3>${T('لون النظام', 'Theme color')}</h3><div class="actions">${COLORS.map((c) => `<button type="button" class="swatch ${ui.color === c ? 'on' : ''}" style="background:${c}" data-a="ui" data-key="color" data-id="${c}" aria-label="${c}">${ui.color === c ? I('check', 16) : ''}</button>`).join('')}</div></section>
    <section class="panel"><h3>${T('الخط', 'Font')}</h3>${chips('font', FONTS)}</section>
    <section class="panel"><h3>${T('الخلفية', 'Background')}</h3><div class="bgs">${BGS.map((b) => `<button type="button" class="bgopt bg-${b} ${ui.bg === b ? 'on' : ''}" data-a="ui" data-key="bg" data-id="${b}" ${b.startsWith('photo') ? `style="background-image:url('https://images.unsplash.com/photo-${PHOTOS[+b.slice(5) - 1]}?auto=format&fit=crop&w=300&q=60')"` : ''}><span>${BG_NAMES()[b] || T('صورة ', 'Photo ') + b.slice(5)}</span></button>`).join('')}</div></section>
    <section class="panel"><h3>${T('حركة الصفحات', 'Page motion')}</h3>${chips('motion', MOTIONS, (x) => moNames[x])}</section>
    <section class="panel"><h3>${T('اللغة', 'Language')}</h3><div class="actions">${btn('العربية', 'lang', '', 'chipbtn ' + (LANG === 'ar' ? 'on' : ''))}${btn('English', 'lang', '', 'chipbtn ' + (LANG === 'en' ? 'on' : ''))}</div></section>`);
}

/* ---------- render ---------- */
let lastPage = '';
function render() {
  if (session && (!co() || (!isOwner() && !me()?.active))) setSession(null);
  try { if (session && co()) { const rk = 'xamiy-bp-taskrem-' + today(); if (!sessionStorage.getItem(rk) && lateTasks().length) { sessionStorage.setItem(rk, '1'); const ln = lateTasks().length; setTimeout(() => toast(T('تنبيه: لديك ' + ln + ' مهمة متأخرة', 'Reminder: you have ' + ln + ' overdue tasks')), 700); } } } catch (e) {}
  try { if (session && co() && bpRecurRun()) setTimeout(() => toast(T('تم إنشاء سجلات متكررة مستحقة', 'Due recurring records were generated')), 900); } catch (e) {}
  const inside = ['stats', 'office', 'contact', 'presentations', 'dash', 'dept', 'tool', 'inbox', 'builder', 'templates', 'flows', 'acct', 'staff', 'profile', 'settings', 'tasks', 'gsearch', 'welcome'];
  if (inside.includes(view.name) && !session) view = { name: 'home' };
  if (session && !inside.includes(view.name)) view = { name: 'dash' };
  if (session && ['builder', 'templates', 'flows', 'acct', 'staff', 'profile', 'stats', 'office', 'presentations'].includes(view.name) && !isOwner()) view = { name: 'dash' };
  bpSaveView();
  applyUI();
  if (view.name !== 'office') office.leavePage();
  // In full screen the video frame must stay in the page, so only its overlay is rebuilt.
  else if (office.isFull()) { office.sync(); contact.check(); return; }
  const screens = { home, login, stats: () => shell(stats.view()), acct: () => shell(acctView()), office: () => shell(office.view()), contact: () => shell(contact.view()), presentations: () => shell(pres.view()), owner: () => authScreen('owner'), employee: () => authScreen('employee'), account: accountScreen, accountLogin: accountLoginScreen, accountDone: accountDoneScreen, register, quick: quickCreate, welcome, dash, dept: deptView, tool: toolView, inbox, gsearch: gsearchView, builder: () => { view.tool = editor.selected(); return shell(editor.view()); }, templates: () => shell(editor.gallery()), flows, staff: staffView, profile: profileView, tasks: () => shell(tasksView()), settings };
  const __sy = window.scrollY || 0, __sideEl = document.querySelector('.side');
  const __ssy = __sideEl ? __sideEl.scrollTop : 0;
  app.innerHTML = screens[view.name]();
  pwEyes(app);
  if (view.name === 'register' && view.step === 3) { const codeInput = app.querySelector('[name=code]'); if (codeInput) { const meter = () => bpPwMeter(codeInput); codeInput.addEventListener('input', meter); meter(); } }
  const page = [view.name, view.dept, view.name === 'tool' ? view.tool : ''].join();
  if (page !== lastPage) app.querySelector('main')?.classList.add('enter'); // animate navigation, not every refresh
  lastPage = page;
  if (view.name === 'builder') editor.mount(app);
  if (view.name === 'presentations') pres.mount(app);
  if (view.name === 'office') office.mount(app);
  if (__sy) try { window.scrollTo(0, __sy); } catch (e) {}
  const __side2 = app.querySelector('.side');
  if (__side2 && __ssy) __side2.scrollTop = __ssy;
  // Money tips also accompany account creation.
  if (view.name === 'register' || view.name === 'welcome') window.XTips?.attach(app.querySelector('main .panel'), LANG);
  contact.check();
  heartbeat();
}
function welcome() {
  return publicHeader('') + `<main class="wrap narrow"><section class="panel center"><span class="bigicon">${I('check', 30)}</span><h2>${T('أُنشئت شركتك', 'Your company is ready')}</h2>
    <p>${T('هذا مفتاح مرور أول موظف. أعطه لموظف واحد، ثم حدّد صلاحياته من صفحة «الموظفون».', 'This is your first employee’s access key. Give it to one employee, then set permissions on the Employees page.')}</p>
    <code class="key">${esc(view.key)}</code><div class="actions center">${btn(T('نسخ', 'Copy'), 'copy', view.key)}${btn(I('grid', 17) + T('اختيار قالب جاهز', 'Choose a template'), 'go', 'templates', 'primary') + btn(T('متابعة إلى النظام', 'Continue'), 'go', 'dash')}</div>
    <p class="muted">${T('يمكنك إظهاره لاحقاً برمز الأمان.', 'You can reveal it again with your security code.')}</p></section></main>`;
}

/* ---------- Batch U2: plan redemption + shared company finalizer ---------- */
function bpRedeemModal() {
  modal(T('استرداد رمز الخطة', 'Redeem plan code'),
    field(T('رمز الاسترداد', 'Redemption code'), 'code', 'required maxlength="40" dir="ltr" autocomplete="off"'),
    async (form) => {
      const cl = bpSupabase(); if (!cl) return fail(form, T('المزامنة السحابية غير مهيأة على هذا الجهاز بعد.', 'Cloud sync is not configured on this device yet.'));
      const code = String(data(form).code || '').trim().toUpperCase();
      if (!code) return fail(form, T('أدخل رمز الاسترداد.', 'Enter the redemption code.'));
      const { data: res, error } = await cl.rpc('redeem_code', { p_code: code });
      if (error) return fail(form, bpAuthErr(error));
      if (!res || res.ok !== true) {
        const e = res && res.error;
        return fail(form, e === 'used' ? T('هذا الرمز مستخدم بالفعل.', 'This code was already used.') : e === 'locked' ? T('الحساب مقفل. تواصل مع الدعم.', 'Account locked. Please contact support.') : T('الرمز غير صحيح.', 'Invalid code.'));
      }
      await bpRefreshMain();
      closeModal();
      toast(T('تم تفعيل خطتك بنجاح', 'Your plan was activated'));
      bpSubModal();
    }, T('تفعيل', 'Activate'));
}
async function bpFinalizeCompany(profile, codeUpper) {
  const c = Object.assign(profile, { id: uid(), salt: uid() + uid(), depts: [], employees: [], prefs: {}, ownerEmail: (mainAccount() || {}).email || '', created: today() });
  c.codeHash = await C.derive(codeUpper, c.salt);
  const { e: firstEmp, key } = await addEmployee(c, T('الموظف الأول', 'First employee'), '', codeUpper);
  DB = C.load(); DB.companies.push(c);
  if (!save()) return undefined;
  setSession({ company: c.id, role: 'owner' });
  return await bpEnsureKeySynced(c, firstEmp, codeUpper, key);
}

/* ---------- forms ---------- */
const forms = {
  integrations(form) { if (!isOwner()) return; const d = data(form), c = co(); c.whUrl = (d.whUrl || '').trim(); c.whSecret = (d.whSecret || '').trim(); if (!c.whUrl) delete c.whUrl; if (!c.whSecret) delete c.whSecret; save(); render(); toast(T('حُفظت إعدادات الربط', 'Integration saved')); },
  async register(form) {
    Object.assign(draft, data(form));
    const step = view.step || 1;
    const ma = mainAccount();
    if (step === 2 && ma) draft.email = ma.email;
    if (step === 2 && DB.companies.some((c) => c.email.toLowerCase() === draft.email.toLowerCase() && (c.ownerEmail || '').toLowerCase() !== (ma ? ma.email.toLowerCase() : ''))) return fail(form, T('يوجد حساب بهذا البريد', 'An account with this email already exists'));
    if (step < 3) return go('register', { step: step + 1 });
    if (draft.agree !== 'on') return fail(form, T('يجب الموافقة على سياسة الخصوصية أولاً لإنشاء الشركة', 'Please agree to the Privacy Policy first to create the company'));
    if (!C.validCode(draft.code)) return fail(form, T('رمز الأمان: 9 أحرف على الأقل، مع حرف كبير وحرف صغير ورمز', 'Security code: at least 9 characters with an uppercase, a lowercase and a symbol'));
    if (draft.code.toUpperCase() !== String(draft.code2).toUpperCase()) return fail(form, T('الرمزان غير متطابقين', 'The codes do not match'));
    const { code, code2, agree, ...profile } = draft;
    const c = Object.assign(profile, { id: uid(), salt: uid() + uid(), depts: [], employees: [], prefs: {}, ownerEmail: (mainAccount() || {}).email || '', created: today() });
    c.codeHash = await C.derive(code.toUpperCase(), c.salt);
    const { e: firstEmp, key } = await addEmployee(c, T('الموظف الأول', 'First employee'), '', code.toUpperCase());
    DB = C.load(); DB.companies.push(c);
    if (!save()) return;
    draft = {};
    setSession({ company: c.id, role: 'owner' });
    const shownKey = await bpEnsureKeySynced(c, firstEmp, code.toUpperCase(), key);
    go('welcome', { key: shownKey });
  },
  async owner(form) {
    const d = data(form);
    DB = C.load();
    const email = d.email.toLowerCase();
    const c = DB.companies.find((x) => x.email.toLowerCase() === email);
    const st = bpLock(email);
    if (st.locked) return fail(form, T(`الحساب مقفل. يتبقّى على فتحه: ${mmss(st.locked)}`, `Account locked. Unlocks in: ${mmss(st.locked)}`));
    if (st.verify) { bpVerifyModal(email); return; }
    if (!c || !(await checkCode(c, d.code))) return fail(form, c ? bpLockFail(email) : T('البريد أو رمز الأمان غير صحيح', 'Wrong email or security code'));
    bpLockClear(email);
    // Phase 3 activation: a proven owner login upgrades every sealed legacy key
    // with its cloud fast hash (same keys, nothing changes for employees).
    try {
      const enteredCode = d.code.toUpperCase();
      let upgradedKeys = false;
      for (const e of (c.employees || [])) {
        if (e.sealed && !e.keyHashFast) {
          try { const plainKey = await C.unseal(e.sealed, enteredCode, c.salt); e.keyHashFast = await C.fastKeyHash(c.salt, plainKey); e.keyHashGlobal = await C.globalKeyHash(plainKey); upgradedKeys = true; } catch (err) {}
        }
      }
      if (upgradedKeys) save();
    } catch (e) {}
    const ma = mainAccount();
    if (ma && ma.email.toLowerCase() === email && !c.ownerEmail) { c.ownerEmail = ma.email; save(); }
    setSession({ company: c.id, role: 'owner' }); go('dash');
  },
  async employee(form) {
    const key = C.normKey(data(form).key);
    if (key.length === 16 && key[0] === 'X') {
      // Cloud first: on a fresh device the company snapshot comes from Supabase (Phase 3).
      const fresh = await bpFetchMemberCompany(key);
      if (fresh && bpApplyMemberSnapshot(fresh, key)) {
        setSession({ company: fresh.company.id, role: 'employee', employee: fresh.employeeId, cloud: true });
        return go('dash');
      }
      // Offline / legacy fallback: same-device login against the local snapshot.
      DB = C.load();
      for (const c of DB.companies) {
        const hash = await C.derive(key, c.salt);
        const e = c.employees.find((x) => x.keyHash && x.keyHash === hash && x.active); // code-less employees have no keyHash and can never sign in
        if (e) {
          if (e.keyHashFast) bpSetMemberKey(key);
          setSession({ company: c.id, role: 'employee', employee: e.id, cloud: !!(e.keyHashFast && bpCompanyMeta(c.id).updatedAt) });
          return go('dash');
        }
      }
    }
    fail(form, T('مفتاح المرور غير صحيح أو موقوف', 'The access key is wrong or disabled'));
  },
  async account(form) {
    const d = data(form);
    const cl = bpSupabase(); if (!cl) return fail(form, T('المزامنة السحابية غير مهيأة على هذا الجهاز بعد.', 'Cloud sync is not configured on this device yet.'));
    const fullName = String(d.fullName || '').trim();
    if (fullName.length < 2) return fail(form, T('أدخل الاسم الكامل.', 'Please enter your full name.'));
    const email = String(d.email || '').trim().toLowerCase();
    if (!C.validCode(d.password)) return fail(form, T('كلمة المرور: 9 أحرف على الأقل، مع حرف كبير وحرف صغير ورمز.', 'Password: at least 9 characters with an uppercase, a lowercase and a symbol.'));
    const { data: res, error } = await cl.auth.signUp({ email, password: d.password, options: { data: { name: fullName } } });
    if (error) return fail(form, bpAuthErr(error));
    const comp = { name: String(d.coName || '').trim(), address: String(d.coAddress || '').trim(), email: String(d.coEmail || '').trim().toLowerCase() || email, industry: d.coIndustry || 'retail' };
    if (res && res.session) {
      await bpRefreshMain();
      if (comp.name) {
        const key = await bpFinalizeCompany({ name: comp.name, kind: 'company', industry: comp.industry, address: comp.address, size: '1', phone: '', email: comp.email, web: '', about: '' }, String(d.password).toUpperCase());
        if (key !== undefined) return go('welcome', { key });
      }
      return go('register');
    }
    try { localStorage.setItem('xamiy-pending-account', JSON.stringify({ email, fullName, company: comp.name ? comp : null })); } catch (e) {}
    return go('accountDone');
  },
  async accountLogin(form) {
    const d = data(form);
    const cl = bpSupabase(); if (!cl) return fail(form, T('المزامنة السحابية غير مهيأة على هذا الجهاز بعد.', 'Cloud sync is not configured on this device yet.'));
    const email = String(d.email || '').trim().toLowerCase();
    const { error } = await cl.auth.signInWithPassword({ email, password: d.password });
    if (error) return fail(form, bpAuthErr(error));
    await bpRefreshMain();
    try {
      const p = JSON.parse(localStorage.getItem('xamiy-pending-account') || 'null');
      if (p && p.email === email) {
        localStorage.removeItem('xamiy-pending-account');
        if (p.company && p.company.name) Object.assign(draft, { name: p.company.name, kind: 'company', industry: p.company.industry || 'retail', address: p.company.address || '', size: '1', phone: '', email: p.company.email || email, web: '', about: '' });
      }
    } catch (e) {}
    DB = C.load();
    return go(DB.companies.length ? 'login' : 'register');
  },
  async quick(form) {
    const d = data(form), ma = mainAccount();
    if (!ma || !entitledMain(ma.user)) return fail(form, T('خطتك الحالية لا تتيح قسم Business Pro بعد', 'Your current plan does not include Business Pro yet'));
    if (!C.validCode(d.pass)) return fail(form, T('كلمة مرور الحساب لا تستوفي متطلبات رمز الأمان (٩ أحرف مع كبير وصغير ورمز)', 'Your account password does not meet the security-code policy (9+ chars with upper, lower and symbol)'));
    const _cl = bpSupabase();
    if (_cl) {
      const { error } = await _cl.auth.signInWithPassword({ email: ma.email, password: d.pass });
      if (error) return fail(form, T('كلمة مرور الحساب غير صحيحة', 'Wrong account password'));
      await bpRefreshMain();
    } else {
      let ph;
      try { const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(d.pass)); ph = Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join(''); } catch (e) { return fail(form, T('تعذر التحقق، حاول مجدداً', 'Verification failed, try again')); }
      if (!ma.user.pw || ph !== ma.user.pw) return fail(form, T('كلمة مرور الحساب غير صحيحة', 'Wrong account password'));
    }
    const code = d.pass.toUpperCase();
    DB = C.load();
    const c = { id: uid(), salt: uid() + uid(), depts: [], employees: [], prefs: {}, ownerEmail: ma.email, email: ma.email, name: d.name, kind: d.kind || 'company', industry: d.industry || 'retail', address: '', size: '1', phone: '', web: '', about: '', created: today() };
    c.codeHash = await C.derive(code, c.salt);
    const { e: firstEmp, key } = await addEmployee(c, T('الموظف الأول', 'First employee'), '', code);
    DB.companies.push(c);
    if (!save()) return;
    setSession({ company: c.id, role: 'owner' });
    const shownKey = await bpEnsureKeySynced(c, firstEmp, code, key);
    go('welcome', { key: shownKey });
  },
  profile(form) {
    const d = data(form);
    if (DB.companies.some((c) => c.id !== co().id && c.email.toLowerCase() === d.email.toLowerCase())) return fail(form, T('البريد مستخدم لشركة أخرى', 'Email is used by another company'));
    Object.assign(co(), d); if (save()) { render(); toast(T('تم الحفظ', 'Saved')); }
  }
};

/* ---------- export and restore ---------- */
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const csvCell = (v) => '"' + String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
function restore(file) {
  if (file && file.size > 50 * 1024 * 1024) return toast(T('الملف أكبر من 50MB', 'File exceeds 50MB'), true);
  const reader = new FileReader();
  reader.onload = () => {
    const safe = (x) => /^[a-f0-9]+$/.test(x?.id);
    const cleanKeys = (v, dep = 0) => { if (v === null || typeof v !== 'object') return true; if (dep > 40) return false; return Object.keys(v).every((k) => !['__proto__', 'prototype', 'constructor'].includes(k) && cleanKeys(v[k], dep + 1)); };
    let c, ok = false;
    try {
      const d = JSON.parse(reader.result);
      c = d.app === 'xamiy-business-pro' && d.company;
      const tools = c.depts.flatMap((x) => x.tools);
      ok = c.id === co().id && c.codeHash === co().codeHash && [...c.depts, ...c.employees, ...tools, ...tools.flatMap((t) => [...t.rows, ...(t.flow || [])]), ...(c.messages || []), ...(c.offices || [])].every(safe)
        && tools.every((t) => t.fields.every((f) => /^\w+$/.test(f.k))) && cleanKeys(d);
    } catch (e) {}
    if (!ok) return toast(T('الملف لا يخص هذه الشركة أو تالف', 'This file is damaged or belongs to another company'), true);
    askCode(T('استعادة النسخة (تستبدل البيانات الحالية)', 'Restore backup (replaces current data)'), () => { pushUndo(T('استعادة نسخة', 'Restore backup')); DB.companies = DB.companies.map((x) => (x.id === c.id ? c : x)); if (save()) { render(); toast(T('تمت الاستعادة', 'Restored')); } });
  };
  reader.readAsText(file);
}

/* ---------- actions ---------- */
const rowAction = (el) => { const t = tool(el.dataset.tool || view.tool); const r = t?.rows.find((x) => x.id === el.dataset.id); return t && level(t) && r ? { t, r } : null; };
/* v102: sync the overflow-menu theme switch in place (menu stays open) */
function bpTmThemeSync() {
  const el = document.querySelector('#topMenu [data-key="theme"]'); if (!el) return;
  const light = document.documentElement.dataset.theme === 'light';
  el.dataset.id = light ? 'dark' : 'light';
  const ico = el.querySelector('.tm-ico'); if (ico) ico.innerHTML = I(light ? 'moon' : 'sun', 18);
  const lb = el.querySelector('[data-tm-lbl]'); if (lb) lb.textContent = light ? T('الوضع الليلي', 'Dark mode') : T('الوضع النهاري', 'Light mode');
  const sw = el.querySelector('.tm-switch'); if (sw) sw.classList.toggle('on', !light);
}
const actions = {
  go: (id) => { if (id === 'office' && view.name !== 'office') office.reset(); go(id); },
  prev: () => { const form = app.querySelector('form'); if (form) Object.assign(draft, data(form)); go('register', { step: view.step - 1 }); },
  lang: () => { const f = app.querySelector('form[data-f="register"]'); if (f) Object.assign(draft, data(f)); LANG = LANG === 'ar' ? 'en' : 'ar'; try { localStorage.setItem('xamiy-bp-lang', LANG); } catch (e) {} render(); },
  close: () => { bpDraftCapture(); closeModal(); },
  bpQuick: (id) => { const ma = mainAccount(), c = DB.companies.find((x) => x.id === id); if (!ma || !c || !ownedCompanies(ma.email).some((x) => x.id === id)) return; if (!c.ownerEmail) { c.ownerEmail = ma.email; save(); } setSession({ company: c.id, role: 'owner' }); go('dash'); },
  copy: (text) => navigator.clipboard?.writeText(text).then(() => toast(T('تم النسخ', 'Copied'))).catch(() => toast(T('تعذر النسخ، انسخه يدوياً', 'Copy failed, copy it manually'), true))
};
const memberActions = {
  taskToggle: (id) => { const c = co(), t = (c.tasks || []).find((x) => x.id === id); if (!t) return; const completing = !t.done; if (completing && t.recur) pushUndo(T('إتمام مهمة متكررة', 'Complete recurring task')); t.done = completing; if (t.done) { t.doneAt = Date.now(); if (t.recur) c.tasks.push({ id: uid(), title: t.title, assignee: t.assignee || '', due: bpAdvanceDue(t.due, t.recur), recur: t.recur, done: false, createdAt: Date.now(), seriesId: t.seriesId || t.id }); } save(); render(); },
  coswitch: () => { if (!isOwner()) return; const list = ownedCompanies(mainAccount()?.email || co().email); if (!list.some((c) => c.id === co().id)) list.unshift(co()); modal(T('شركاتي ومتاجري', 'My companies and stores'), `<div class="wide stack">${list.map((c) => `<button type="button" class="btn ${c.id === co().id ? 'primary' : 'ghost'} block" data-a="coset" data-id="${c.id}">${esc(c.name)} — ${c.kind === 'store' ? T('متجر', 'Store') : T('شركة', 'Company')}${c.id === co().id ? ' ✓' : ''}</button>`).join('')}<button type="button" class="btn primary block" data-a="coquick">${T('إنشاء سريع بنفس الحساب', 'Quick create with this account')}</button><button type="button" class="btn primary block" data-a="coreg">${T('إنشاء شركة أو متجر جديد', 'Create a new company or store')}</button></div>`, null); },
  coset: (id) => { if (!isOwner()) return; closeModal(); setSession({ company: id, role: 'owner' }); go('dash'); },
  coquick: () => { if (!isOwner()) return; closeModal(); setSession(null); go('quick'); },
  coreg: () => { if (!isOwner()) return; closeModal(); setSession(null); go('register'); },
  sideToggle: () => toggleSide(),
  bpsub: () => bpSubModal(),
  bpsubGo: () => { closeModal(); bpSubModal(); },
  accountLoginGo: () => { closeModal(); go('accountLogin'); },
  redeemOpen: () => { bpRedeemModal(); },
  sgroup: (gid) => { sideClosed[gid] = !sideClosed[gid]; try { localStorage.setItem(SIDE_GKEY, JSON.stringify(sideClosed)); } catch (e) {} document.querySelectorAll('[data-g="' + gid + '"]').forEach((n) => n.classList.toggle('closed', !!sideClosed[gid])); document.querySelectorAll('[data-a="sgroup"][data-id="' + gid + '"]').forEach((n) => n.setAttribute('aria-expanded', String(!sideClosed[gid]))); },
  drawer: () => { drawer = !drawer; app.querySelector('.shell')?.classList.toggle('open', drawer); document.body.style.overflow = drawer && innerWidth <= 900 ? 'hidden' : ''; },
  logout: () => { if (!isOwner()) office.leave(session.employee); bpSetMemberKey(''); setSession(null); try { sessionStorage.removeItem(BP_VIEW_KEY); } catch (e) {} closeModal(); contact.clear(); stats.reset(); go('home'); },
  dept: (id) => go('dept', { dept: id }),
  tool: (id) => go('tool', { tool: id, dept: deptOf(id)?.id }),
  sort: (id) => { const t = tool(view.tool); if (!t || !t.fields.some((f) => f.k === id)) return; const cur = view.sort; view.sort = cur && cur.t === t.id && cur.k === id ? { t: t.id, k: id, dir: cur.dir === 'asc' ? 'desc' : 'asc' } : { t: t.id, k: id, dir: 'asc' }; view.page = 1; bpFiltersSave(); render(); },
  rfilter: (id) => { view.rf = id; view.page = 1; bpFiltersSave(); render(); },
  moreRows: () => { view.page = (view.page || 1) + 1; const el = document.getElementById('records'); if (el) el.innerHTML = records(tool(view.tool)); },
  calMode: (id) => { view.cal = id === 'cal'; view.page = 1; bpFiltersSave(); render(); },
  calPrev: () => { view.calM = calMonthAdd(view.calM && /^\d{4}-\d{2}$/.test(view.calM) ? view.calM : today().slice(0, 7), -1); render(); },
  calNext: () => { view.calM = calMonthAdd(view.calM && /^\d{4}-\d{2}$/.test(view.calM) ? view.calM : today().slice(0, 7), 1); render(); },
  calToday: () => { view.calM = today().slice(0, 7); render(); },
  undo: () => doUndo(),
  redo: () => doRedo(),
  addRow: () => { const t = tool(view.tool); if (canCreate(t)) rowModal(t, null, C.flowOf(t)[0]); },
  editRow: (id, el) => { const x = rowAction(el); if (x && canEdit(x.t)) rowModal(x.t, x.r); },
  sign: (id, el) => { const x = rowAction(el); if (x && canSign(x.t, x.r)) rowModal(x.t, x.r, C.nextStep(x.t, x.r)); },
  reject: (id, el) => { const x = rowAction(el); if (x && canSign(x.t, x.r)) rejectModal(x.t, id); },
  voidRow: (id, el) => { const x = rowAction(el); if (x && isOwner() && !x.r.voided) voidModal(x.t, id); },
  detail: (id, el) => { const x = rowAction(el); if (x) detailModal(x.t, x.r); },
  delRow: (id, el) => { const x = rowAction(el); if (x && (isOwner() || level(x.t) >= 3)) confirmBox(T('حذف هذا السجل؟', 'Delete this record?'), () => { pushUndo(T('حذف سجل', 'Delete record')); if (x.r._stockApplied) stockApply(x.t, x.r, -1); bpAfterReverse(x.t, x.r); bpEvent('record.deleted', x.t, x.r); x.t.rows = x.t.rows.filter((r) => r.id !== id); save(); render(); toast(T('حُذف السجل', 'Record deleted'), false, undoAction()); }); },
  addComment: (id, el) => { const x = rowAction(el); if (!x || level(x.t) < 1) return; const ta = dlg.querySelector('[data-comment-text]'); const text = ((ta && ta.value) || '').trim(); if (!text) return; (x.r.comments ||= []).push({ id: uid(), by: userId(), name: isOwner() ? (co()?.owner || 'Owner') : (me()?.name || ''), text: text.slice(0, 1000), at: new Date().toISOString() }); save(); bpEvent('record.commented', x.t, x.r); detailModal(x.t, x.r); },
  delComment: (id, el) => { const x = rowAction(el); if (!x) return; const c = (x.r.comments || []).find((c2) => c2.id === el.dataset.cid); if (!c || !(isOwner() || c.by === userId())) return; pushUndo(T('حذف تعليق', 'Delete comment')); x.r.comments = x.r.comments.filter((c2) => c2.id !== el.dataset.cid); save(); detailModal(x.t, x.r); },
  delFile: (id, el) => { const x = rowAction(el); if (!x || !x.r.files) return; const f = x.r.files[+el.dataset.idx]; if (!f || !(isOwner() || f.by === userId())) return; pushUndo(T('حذف مرفق', 'Delete attachment')); x.r.files.splice(+el.dataset.idx, 1); save(); detailModal(x.t, x.r); },
  notifs: () => notifModal(),
  empEdit: (id) => empEditModal(emp(id)),
  whTest: () => { const c = co(); if (!c.whUrl) return toast(T('أضف رابط Webhook أولاً واحفظه', 'Add and save the webhook URL first'), true); bpEvent('test', allTools()[0] || null, null); toast(T('أُرسل حدث اختبار', 'Test event sent')); },
  apiGen: async () => { if (!isOwner()) return; const tok = 'xamiy_' + [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''); co().apiTokenHash = await C.sha256Hex(tok); co().apiTokenLast4 = tok.slice(-4); save(); modal(T('رمز الـ API', 'API token'), `<div class="wide stack"><p>${T('انسخه الآن — لن يظهر كاملاً مرة أخرى. استخدمه في ترويسة Authorization: Bearer فقط.', 'Copy it now — it will not be shown in full again. Use it in the Authorization: Bearer header only.')}</p><code class="key" dir="ltr">${esc(tok)}</code><div class="actions">${btn(T('نسخ', 'Copy'), 'copy', tok, 'primary')}</div><p dir="ltr"><small>GET https://xpjrqwyqmgphjrgbtaro.supabase.co/functions/v1/bp-api — Authorization: Bearer TOKEN</small></p></div>`, null); render(); },
  apiRevoke: () => { if (!isOwner()) return; confirmBox(T('إلغاء رمز الـ API الحالي؟', 'Revoke the current API token?'), () => { delete co().apiTokenHash; delete co().apiTokenLast4; save(); render(); }); },
  dupRow: (id, el) => { const x = rowAction(el); if (!x || !canCreate(x.t) || x.t.view === 'queue') return; pushUndo(T('نسخ سجل', 'Duplicate record')); const copy = JSON.parse(JSON.stringify(x.r)); copy.id = uid(); copy.at = new Date().toISOString(); copy.by = userId(); copy.signs = []; copy.done = !C.flowOf(x.t).length; delete copy.rejected; delete copy.voided; delete copy.hist; delete copy._stockApplied; copy.comments = []; copy.files = []; histPush(copy, 'create'); x.t.rows.splice(x.t.rows.indexOf(x.r) + 1, 0, copy); save(); render(); toast(T('نُسخ السجل', 'Record duplicated'), false, undoAction()); },
  bulkDel: () => { const t = tool(view.tool); if (!t || !(isOwner() || level(t) >= 3)) return; const ids = t.rows.filter((r) => view.bsel && view.bsel[r.id]).map((r) => r.id); if (!ids.length) return; confirmBox(T('حذف', 'Delete') + ' ' + ids.length + ' ' + T('سجلاً مختاراً؟', 'selected records?'), () => { pushUndo(T('حذف جماعي', 'Bulk delete')); t.rows.filter((r) => ids.includes(r.id)).forEach((r) => { if (r._stockApplied) stockApply(t, r, -1); bpAfterReverse(t, r); }); bpEvent('records.bulkDeleted', t, null, { count: ids.length }); t.rows = t.rows.filter((r) => !ids.includes(r.id)); view.bsel = {}; save(); render(); toast(T('حُذفت السجلات المحددة', 'Selected records deleted'), false, undoAction()); }); },
  bulkCsv: () => { const t = tool(view.tool); if (!t) return; const sel = t.rows.filter((r) => view.bsel && view.bsel[r.id]); if (!sel.length) return; const lines = [[...t.fields.map(L), T('معتمد', 'Approved')], ...sel.map((r) => [...t.fields.map((f) => plain(t, r, f)), C.isDone(r) ? T('نعم', 'Yes') : T('لا', 'No')])]; download(t.name + '.csv', '\ufeff' + lines.map((l) => l.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8'); },
  bulkPrint: () => { const t = tool(view.tool); if (!t) return; const sel = t.rows.filter((r) => view.bsel && view.bsel[r.id]); if (sel.length) bpPrintRecords(t, sel); },
  bulkClear: () => { view.bsel = {}; render(); },
  gopen: (id, el) => { const t = tool(id), r = t && t.rows.find((x) => x.id === el.dataset.row); if (!t || !r || !level(t)) return; go('tool', { tool: id, dept: deptOf(id)?.id }); detailModal(t, r); },
  move: (id, el) => { const x = rowAction(el); if (!x || !canEdit(x.t)) return; pushUndo(T('نقل سجل', 'Move record')); x.r.values[x.t.fields.find((f) => f.type === 'status').k] = el.dataset.to; save(); render(); },
  csv: () => {
    const t = tool(view.tool);
    if (!level(t)) return;
    const lines = [[...t.fields.map(L), T('معتمد', 'Approved')], ...t.rows.map((r) => [...t.fields.map((f) => plain(t, r, f)), C.isDone(r) ? T('نعم', 'Yes') : T('لا', 'No')])];
    download(t.name + '.csv', '\ufeff' + lines.map((l) => l.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  },
  customize: () => { customizing = !customizing; render(); },
  widget: (id) => widgetModal(id),
  wUp: (id) => moveWidget(id, widgets().findIndex((w) => w.id === id) - 1),
  wDown: (id) => moveWidget(id, widgets().findIndex((w) => w.id === id) + 1),
  wDel: (id) => confirmBox(T('حذف هذه البطاقة من اللوحة؟', 'Delete this card from the dashboard?'), () => { pushUndo(T('حذف بطاقة', 'Delete widget')); prefs().widgets = widgets().filter((w) => w.id !== id); save(); render(); }),
  resetWidgets: () => { prefs().widgets = defaultWidgets(); save(); render(); },
  ui: (v, el) => { prefs().ui[el.dataset.key] = v; save(); if (el.dataset.key === 'theme' && el.closest('.topmenu')) { applyUI(); bpTmThemeSync(); } else render(); },
  qNew: (id) => {
    const t = tool(id);
    if (!canCreate(t) || C.flowOf(t).length) return;
    DB = C.load();
    const fresh = tool(id), q = C.queueState(fresh);
    fresh.rows.push({ id: uid(), values: { [q.ticket.k]: String(C.nextTicket(fresh, new Date().toISOString().slice(0, 10))), [q.status.k]: q.states.waiting }, by: userId(), at: new Date().toISOString(), done: true });
    if (save()) render();
  },
  qNext: (id) => {
    if (!canEdit(tool(id))) return;
    DB = C.load();
    const q = C.queueState(tool(id));
    q.serving.forEach((r) => (r.values[q.status.k] = q.states.done));
    if (q.waiting[0]) q.waiting[0].values[q.status.k] = q.states.serving;
    else toast(T('لا أحد بالانتظار', 'Nobody is waiting'));
    if (save()) render();
  },
  full: () => { const el = document.getElementById('queue'); if (el?.requestFullscreen) el.requestFullscreen().catch(() => {}); },
  convertDoc: (id, el) => { const x = rowAction(el); if (x && x.t.chainNext && !x.r.voided) convertDoc(x.t, x.r, x.t.chainNext); },
  importOpen: () => { const t = tool(view.tool); if (t && canCreate(t)) importModal(t); },
  impPreview: () => { const ta = dlg.querySelector('[data-imptext]'); if (ta) impParse(ta.value); },
  stocktakeOpen: () => { const t = tool(view.tool); if (t && t.stockQty && (isOwner() || level(t) >= 2)) stocktakeModal(t); },
  couponsOpen: () => { const t = tool(view.tool); if (isOwner() || (t && level(t) >= 3)) couponsModal(); else toast(T('متاح للمالك أو كامل الصلاحية', 'Available to the owner or full permission'), true); },
  couponToggle: (id) => { const cp = (co().coupons || []).find((x) => x.id === id); if (!cp || !isOwner()) return; cp.active = cp.active === false ? true : false; save(); couponsModal(); },
  batchAdd: (id, el) => { const x = rowAction(el); if (!x || !(isOwner() || level(x.t) >= 2)) return; const code = (dlg.querySelector('[data-batch-code]')?.value || '').trim(), qty = parseFloat(dlg.querySelector('[data-batch-qty]')?.value), exp = dlg.querySelector('[data-batch-exp]')?.value || ''; if (!code || !(qty > 0)) return toast(T('أدخل رمز الدفعة وكمية صحيحة', 'Enter a batch code and a valid quantity'), true); pushUndo(T('إضافة دفعة', 'Add batch')); (x.r.batches ||= []).push({ id: uid(), code: code.slice(0, 40), qty, exp }); save(); detailModal(x.t, x.r); },
  batchDel: (id, el) => { const x = rowAction(el); if (!x || !(isOwner() || level(x.t) >= 2)) return; pushUndo(T('حذف دفعة', 'Delete batch')); x.r.batches = (x.r.batches || []).filter((b) => b.id !== el.dataset.batch); save(); detailModal(x.t, x.r); },
  serialAdd: (id, el) => { const x = rowAction(el); if (!x || !(isOwner() || level(x.t) >= 2)) return; const ta = dlg.querySelector('[data-serial-text]'); const codes = [...new Set(String(ta?.value || '').split(/[\n,;،]+/).map((x) => x.trim()).filter(Boolean))]; if (!codes.length) return; pushUndo(T('إضافة أرقام تسلسلية', 'Add serial numbers')); x.r.serials ||= []; let added = 0; codes.forEach((cd) => { if (!x.r.serials.some((snn) => snn.code === cd)) { x.r.serials.push({ id: uid(), code: cd.slice(0, 60), st: 'in' }); added++; } }); save(); detailModal(x.t, x.r); toast(T('أُضيفت أرقام', 'Serials added') + ': ' + added); }
};
const ownerActions = {
  taskAdd: () => taskModal(null),
  taskEdit: (id) => { if (!isOwner()) return; const t = (co().tasks || []).find((x) => x.id === id); if (t) taskModal(t); },
  taskDel: (id) => { pushUndo(T('حذف مهمة', 'Delete task')); co().tasks = (co().tasks || []).filter((t) => t.id !== id); save(); render(); },
  newDept: () => nameModal(T('قسم جديد', 'New department'), '', (name) => { co().depts.push({ id: uid(), name, tools: [] }); save(); render(); }),
  delDept: (id) => confirmBox(T('حذف القسم وكل أدواته وسجلاته؟', 'Delete the section with all its tools and records?'), () => { pushUndo(T('حذف قسم', 'Delete section')); C.removeTools(co(), dept(id).tools.map((t) => t.id)); co().depts = co().depts.filter((d) => d.id !== id); save(); render(); }),
  buildTool: (id) => { editor.select(id); if (view.name === 'builder') render(); else go('builder'); },
  delTool: (id) => confirmBox(T('حذف الأداة وسجلاتها وكل روابطها؟', 'Delete the tool, its records and all links to it?'), () => { pushUndo(T('حذف أداة', 'Delete tool')); C.removeTools(co(), [id]); save(); render(); }),
  addBlock: (kind) => { view.tool = editor.selected(); addBlock(kind); },
  insert: (text) => { const el = dlg.querySelector('[name=formula]'); el.value = (el.value + ' ' + text).trim(); },
  delField: (k) => { view.tool = editor.selected(); delField(k); },
  step: (id, el) => stepModal(id, el.dataset.step),
  stepUp: (id, el) => { const flow = tool(id).flow, i = flow.findIndex((s) => s.id === el.dataset.step); if (i > 0) { flow.splice(i - 1, 0, flow.splice(i, 1)[0]); save(); render(); } },
  stepDel: (id, el) => confirmBox(T('إزالة الخطوة؟ العمليات التي لم يبقَ لها توقيع مطلوب ستُعتمد.', 'Remove the step? Operations with no remaining signature become approved.'), () => { pushUndo(T('إزالة خطوة', 'Remove step')); const t = tool(id); t.flow = t.flow.filter((s) => s.id !== el.dataset.step); C.settle(t); save(); render(); }),
  importEmpCsv: () => { document.getElementById('bpEmpCsvInput')?.click(); },
  newEmp: () => {
    const rooms = companyOffices(co()).map((o, i) => [o.id, `${o.name || (i === 0 ? T('الغرفة الرئيسية', 'Main room') : T('غرفة ', 'Room ') + (i + 1))} (${roomLoad(co(), o.id)}/${ROOM_MAX})`]);
    modal(T('موظف جديد', 'New employee'), field(T('اسم الموظف', 'Employee name'), 'name', 'required maxlength="80"') + field(T('المسمى الوظيفي', 'Job title'), 'title', 'maxlength="80"') + field(T('الراتب الشهري (اختياري)', 'Monthly salary (optional)'), 'salary', 'type="number" step="any" min="0"') + field(T('بريد الموظف (اختياري — لتفعيل سجل العضو)', 'Employee email (optional — activates the member record)'), 'email', 'type="email" dir="ltr" autocomplete="email" maxlength="120"')
      + select(T('الغرفة', 'Room'), 'room', rooms, freeRoom(co())?.id || '')
      + check(T('بدون رمز أمان — موظف فقط بلا صلاحيات ولا مفتاح دخول', 'No security code — employee only, no permissions and no access key'), 'nocode', false)
      + field(T('رمز الأمان', 'Security code'), 'code', 'type="password" dir="ltr" autocomplete="off"')
      + `<p class="muted wide">${T('رمز الأمان هنا هو رمز المدير نفسه: به يُختم مفتاح الموظف. اختر «بدون رمز أمان» لمن لا يحتاج حساباً — يُضاف للسجل والمكتب فقط، ويمكن إصدار مفتاح له لاحقاً.', 'The security code here is the manager’s own code: it seals the employee’s key. Choose “No security code” for anyone who needs no account — they join the roster and the office only, and a key can be issued later.')}</p>`,
      async (form) => {
        const d = data(form);
        if (d.room && roomLoad(co(), d.room) >= ROOM_MAX) return fail(form, T('هذه الغرفة ممتلئة (٣٠ موظفاً). اختر غرفة أخرى أو أنشئ غرفة جديدة من شاشة المكتب.', 'This room is full (30 employees). Choose another room or create a new one from the office screen.'));
        if (d.email && !bpValidEmail(d.email)) return fail(form, T('بريد الموظف غير صحيح', 'Invalid employee email'));
        if (!d.nocode && !(await checkCode(co(), d.code || ''))) return fail(form, T('رمز الأمان غير صحيح', 'Wrong security code'));
        const { e, key } = await addEmployee(co(), d.name, d.title, d.nocode ? null : d.code.toUpperCase(), d.room, d.email || '');
        if (parseFloat(d.salary) > 0) e.salary = parseFloat(d.salary);
        save(); closeModal(); render();
        if (key) { const shownKey = await bpEnsureKeySynced(co(), e, d.code.toUpperCase(), key); showKey(e, shownKey); } else toast(T('أُضيف الموظف بلا رمز أمان: بلا صلاحيات وبلا دخول.', 'Employee added without a security code: no permissions and no access.'));
      }, T('إنشاء المفتاح', 'Create key'));
    const form = document.querySelector('#bp-dlg form');
    const codeEl = form?.querySelector('[name=code]'), noEl = form?.querySelector('[name=nocode]');
    const syncCode = () => { if (codeEl && noEl) { codeEl.disabled = noEl.checked; codeEl.required = !noEl.checked; } };
    form?.addEventListener('change', syncCode); syncCode();
  },
  reveal: (id) => { const e = emp(id); if (!e?.sealed) return toast(T('هذا الموظف بلا مفتاح (أُنشئ بلا رمز أمان).', 'This employee has no key (created without a security code).'), true); askCode(T('إظهار المفتاح', 'Reveal key'), async (code) => { const key = await C.unseal(e.sealed, code, co().salt); if (!e.keyHashFast || !e.keyHashGlobal) { e.keyHashFast = await C.fastKeyHash(co().salt, key); e.keyHashGlobal = await C.globalKeyHash(key); save(); } showKey(e, key); }); },
  rekey: (id) => askCode(T('إصدار مفتاح جديد (يُلغى القديم)', 'Issue a new key (the old one stops working)'), async (code) => { const empRef = emp(id); const key = await C.setEmployeeKey(co(), empRef, code, keyPeersFor(id)); save(); const shownKey = await bpEnsureKeySynced(co(), empRef, code, key); render(); showKey(empRef, shownKey); }),
  perms: (id) => permsModal(emp(id)),
  toggleEmp: (id) => {
    const e = emp(id);
    if (!e) return;
    if (!e.active) { // re-enabling must respect the 30-per-room cap (a new room is created when all are full)
      const here = roomOf(co(), e);
      if (roomLoad(co(), here) >= ROOM_MAX) {
        let free = freeRoom(co());
        if (!free) { free = { id: uid(), name: '' }; companyOffices(co()).push(free); }
        e.seat = { o: free.id };
      }
    }
    e.active = !e.active; save(); render();
  },
  delEmp: (id) => confirmBox(emp(id)?.noKey ? T('حذف هذا الموظف؟', 'Delete this employee?') : T('حذف الموظف وإلغاء مفتاحه؟', 'Delete the employee and revoke the key?'), () => {
    pushUndo(T('حذف موظف', 'Delete employee')); co().employees = co().employees.filter((e) => e.id !== id);
    // Never widen a step to "anyone" just because its only signer left: the owner must reassign it.
    allTools().forEach((t) => C.flowOf(t).forEach((s) => { if (s.who.length > 1) s.who = s.who.filter((x) => x !== id); }));
    delete co().prefs?.[id]; save(); render();
  }),
  backup: () => askCode(T('تنزيل نسخة احتياطية', 'Download backup'), () => download('xamiy-business-pro-' + today() + '.json', JSON.stringify({ app: 'xamiy-business-pro', company: co() }), 'application/json')),
  payslip: (id) => payslipModal(emp(id)),
  adv: (id) => empAdvModal(emp(id)),
  acctManual: () => acctManualModal(),
  acctLineAdd: () => { const box = dlg.querySelector('[data-acctlines]'); if (box) box.insertAdjacentHTML('beforeend', acctLineHtml()); },
  acctBackfill: () => acctBackfill(),
  acctAdd: () => acctAddModal(),
  assetAdd: () => assetModal(),
  deprRun: () => deprRun()
};

const renameDept = (id) => nameModal(T('اسم القسم', 'Section name'), dept(id).name, (name) => { dept(id).name = name; save(); render(); });
const editor = window.BPEditor({ T, L, esc, I, btn, ibtn, modal, closeModal, fail, data, field, select, check, confirmBox, nameModal, toast, save, render, go, pageHead, COLORS, uid, C, co, catalogModal, renameDept, isNum, signers, ruleText, typeName: (k) => TYPE_NAMES()[k] || k });
Object.assign(ownerActions, editor.actions, { renameDept });
const shared = { T, L, getLang: () => LANG, esc, I, btn, ibtn, modal, closeModal, fail, data, field, area, select, check, confirmBox, nameModal, save, render, pageHead, empty, when, fmt, uid, toast, C, co, me, isOwner, allTools, plain, COLORS };
const contact = window.BPContact(shared);
const office = window.BPOffice(shared);
const stats = window.BPStats(Object.assign({ messageSummary: () => contact.summary() }, shared));
const pres = window.BPPresentations(Object.assign({ go }, shared));
// Owner-only actions come with the statistics and office screens; message replies belong to employees too.
Object.assign(ownerActions, stats.actions, office.actions, { msgNew: contact.actions.msgNew, msgDel: contact.actions.msgDel });
Object.assign(ownerActions, pres.actions);
Object.assign(memberActions, { msgConfirm: contact.actions.msgConfirm, msgIgnore: contact.actions.msgIgnore, msgAllow: contact.actions.msgAllow });
function heartbeat() { if (session && !isOwner() && me()?.active) office.beat(me().id); }
setInterval(heartbeat, 5000);
window.addEventListener('pagehide', () => { if (session && !isOwner()) office.leave(session.employee); });

/* ---------- events ---------- */
let busy = false;
async function run(fn) {
  if (busy) return;
  busy = true;
  try { await fn(); }
  catch (e) { toast(e?.message || T('حدث خطأ', 'Something went wrong'), true); }
  finally { busy = false; }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const name = el.dataset.a;
  const member = session && co() && (isOwner() || me()?.active);
  const fn = actions[name] || (member && memberActions[name]) || (member && isOwner() && ownerActions[name]);
  if (fn) fn(el.dataset.id, el);
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.closest('#bp-dlg')) return dlgSubmit && run(() => dlgSubmit(form));
  run(() => forms[form.dataset.f]?.(form));
});
document.addEventListener('input', (e) => {
  if (e.target.matches('[data-search]')) { view.q = e.target.value; view.page = 1; bpFiltersSave(); document.getElementById('records').innerHTML = records(tool(view.tool)); }
  if (e.target.matches('[data-gsearch]')) { view.gq = e.target.value; const g = document.getElementById('gres'); if (g) g.innerHTML = gresHtml(); }
  if (e.target.matches('[data-tplsearch]')) editor.search(e.target.value);
  if (e.target.matches('[data-all]') && e.target.value !== '') e.target.closest('fieldset').querySelectorAll('select:not([data-all])').forEach((s) => (s.value = e.target.value));
});
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-impfile]')) { const f = e.target.files && e.target.files[0]; if (f) { if (f.size > 2 * 1024 * 1024) toast(T('الملف أكبر من 2MB', 'File exceeds 2MB'), true); else { const rd = new FileReader(); rd.onload = () => impParse(String(rd.result || '')); rd.readAsText(f); } } return; }
  if (e.target.matches('[data-attach]')) { bpAttach(e.target); return; }
  if (e.target.matches('[data-bulkrow]')) { const t = tool(view.tool); if (!t) return; view.bsel ||= {}; if (e.target.checked) view.bsel[e.target.dataset.bulkrow] = 1; else delete view.bsel[e.target.dataset.bulkrow]; render(); return; }
  if (e.target.matches('[data-bulkall]')) { const t = tool(view.tool); if (!t) return; view.bsel ||= {}; const on = e.target.checked; document.querySelectorAll('#records [data-bulkrow]').forEach((cb) => { if (on) view.bsel[cb.dataset.bulkrow] = 1; else delete view.bsel[cb.dataset.bulkrow]; }); render(); return; }
  if (e.target.matches('[data-restore]') && e.target.files[0] && isOwner()) restore(e.target.files[0]);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && drawer) memberActions.drawer();
  else if (e.key === 'Escape' && view.name === 'office' && office.focused() && !dlg.open) office.unfocus();
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyB' && app.querySelector('.shell') && !dlg.open) { e.preventDefault(); toggleSide(); }
});
document.addEventListener('keydown', (e) => {
  if (!session || !((e.ctrlKey || e.metaKey) && !e.altKey)) return;
  const k = String(e.key || '').toLowerCase();
  if (k !== 'z' && k !== 'y') return;
  if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return; // keep native text undo
  e.preventDefault();
  if (k === 'z' && !e.shiftKey) doUndo(); else doRedo();
});
let dragged = null;
document.addEventListener('dragstart', (e) => { dragged = e.target.closest?.('[data-w]')?.dataset.w || null; });
document.addEventListener('dragover', (e) => { if (dragged && e.target.closest?.('[data-w]')) e.preventDefault(); });
document.addEventListener('drop', (e) => { const over = e.target.closest?.('[data-w]')?.dataset.w; if (dragged && over) { e.preventDefault(); moveWidget(dragged, widgets().findIndex((w) => w.id === over)); } dragged = null; });
/* v90: board drag & drop between status columns (move buttons remain as fallback) */
let bcDrag = null;
document.addEventListener('dragstart', (e) => { const card = e.target.closest?.('[data-card]'); if (card) { bcDrag = card.dataset.card; try { e.dataTransfer?.setData('text/plain', bcDrag); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; } catch (_) {} } });
document.addEventListener('dragover', (e) => { const sec = e.target.closest?.('.board > section[data-col]'); if (sec && bcDrag) { e.preventDefault(); document.querySelectorAll('.board section.dragover').forEach((x) => { if (x !== sec) x.classList.remove('dragover'); }); sec.classList.add('dragover'); } });
document.addEventListener('dragleave', (e) => { const sec = e.target.closest?.('.board > section[data-col]'); if (sec && !sec.contains(e.relatedTarget)) sec.classList.remove('dragover'); });
document.addEventListener('drop', (e) => {
  const sec = e.target.closest?.('.board > section[data-col]');
  document.querySelectorAll('.board section.dragover').forEach((x) => x.classList.remove('dragover'));
  if (!sec) return;
  e.preventDefault();
  let id = bcDrag; try { id = id || e.dataTransfer?.getData('text/plain'); } catch (_) {}
  bcDrag = null;
  const t = tool(view.tool), status = t ? t.fields.find((f) => f.type === 'status') : null, col = sec.dataset.col;
  if (!t || !status || !id || !canEdit(t)) return;
  const r = t.rows.find((x) => x.id === id);
  if (!r || (r.values[status.k] || status.options[0]) === col) return;
  pushUndo(T('نقل سجل', 'Move record'));
  r.values[status.k] = col; save(); render();
});
dlg.addEventListener('cancel', () => { bpDraftCapture(); dlgSubmit = null; });
// Another tab saved: update objects in place so open forms keep working on live records.
window.addEventListener('storage', (e) => {
  if (e.key !== C.DB_KEY) return;
  C.mergeInto(DB, C.load());
  if (!dlg.open) render(); else contact.check();
});

if (!window.crypto?.subtle) app.innerHTML = '<p class="notice">Web Crypto غير متاح. افتح الموقع عبر HTTPS.</p>';
else {
  const wanted = { '#register': 'register', '#login': 'login', '#quick': 'quick', '#account': 'account', '#accountLogin': 'accountLogin', '#account-login': 'accountLogin' }[location.hash];
  if (wanted) { view = { name: wanted }; history.replaceState(null, '', location.pathname); }
  else bpLoadView();
  if (view.name === 'tool' && view.tool) bpFiltersApply(view.tool);
  if (session && !['presentations', 'builder'].includes(view.name)) { app.innerHTML = bpSkeleton(); (window.requestAnimationFrame || ((f) => setTimeout(f, 30)))(() => render()); }
  else render();
  bpPullMemberCompanies();
  queueBpSync();
  bpRefreshMain().then((m) => { if (m) { try { render(); } catch (e) {} } }).catch(() => {});
}
/* v101: ⋮ overflow menu (replaces bell + shell chips in the top bar) */
document.addEventListener('click', (e) => {
  const menu = document.getElementById('topMenu'); if (!menu) return;
  const btn = e.target.closest?.('#topMenuBtn');
  if (btn) { const willHide = !menu.hidden; menu.hidden = willHide; btn.setAttribute('aria-expanded', String(!willHide)); return; }
  const _it = e.target.closest?.('.topmenu-item'); if (_it && !_it.classList.contains('tm-theme-item')) { menu.hidden = true; document.getElementById('topMenuBtn')?.setAttribute('aria-expanded', 'false'); return; } if (_it) return;
  if (!menu.hidden && !e.target.closest?.('.topmenu-wrap')) { menu.hidden = true; document.getElementById('topMenuBtn')?.setAttribute('aria-expanded', 'false'); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const m = document.getElementById('topMenu'); if (m && !m.hidden) { m.hidden = true; const b = document.getElementById('topMenuBtn'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); } } } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
