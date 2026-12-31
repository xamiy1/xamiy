/* XAMİY Business Pro — XCompany 2D: the company seen through "security cameras".
   The figures are drawings; only the status dot, shift times and account contents are live data. */
window.BPOffice = function (ui) {
'use strict';
const { T, esc, I, btn, ibtn, modal, closeModal, data, field, select, check, confirmBox, nameModal, save, render, pageHead, empty, when, uid, C, co, COLORS, toast } = ui;
const S = window.BPScene;
const PRESENCE_KEY = 'xamiy-bp-presence', VOICE_KEY = 'xamiy-bp-voice';
const { PI, max, min, abs, atan2 } = Math;
const state = { company: '', tab: 'in', office: '', focus: '', mode: 'room', angle: 0, arrange: false, cam: null };
const reset = () => Object.assign(state, { company: co()?.id || '', tab: 'in', office: '', focus: '', mode: 'room', angle: 0, arrange: false, cam: null });
const lang = () => T('ar', 'en'), dirNow = () => T('rtl', 'ltr');
const still = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---------- camera angles ---------- */
const ANGLES = () => [
  { name: T('من المدخل', 'Entrance'), yaw: 0, pitch: 0.6 }, { name: T('الزاوية اليمنى', 'Right corner'), yaw: 0.72, pitch: 0.55 },
  { name: T('الزاوية اليسرى', 'Left corner'), yaw: -0.72, pitch: 0.55 }, { name: T('من الأعلى', 'Overhead'), yaw: 0, pitch: 1.45 },
  { name: T('من الخلف', 'Behind desks'), yaw: PI, pitch: 0.62 }, { name: T('مستوى العين', 'Eye level'), yaw: 0.28, pitch: 0.17 }
];
const OUTSIDE = () => [
  { name: T('الواجهة', 'Front'), yaw: 0, pitch: 0.17 }, { name: T('من اليمين', 'Right'), yaw: 0.62, pitch: 0.24 }, { name: T('من اليسار', 'Left'), yaw: -0.62, pitch: 0.24 },
  { name: T('من الأعلى', 'Aerial'), yaw: 0.35, pitch: 0.82 }, { name: T('الجانب', 'Side'), yaw: 1.22, pitch: 0.28 }, { name: T('من الشارع', 'Street'), yaw: -0.2, pitch: 0.04 }
];

/* ---------- company brand ---------- */
const FONTS_AR = ['Cairo', 'Tajawal', 'Almarai', 'Amiri', 'Reem Kufi', 'Lalezar', 'El Messiri'];
const FONTS_EN = ['Inter', 'Poppins', 'Playfair Display', 'Montserrat', 'Bebas Neue', 'Lobster', 'Orbitron'];
const family = (name) => `'${name}', Cairo, sans-serif`;
function brand() {
  const b = co().brand || {};
  const names = { ar: b.ar || co().name, en: b.en || co().name };
  const fonts = { ar: FONTS_AR.includes(b.fontAr) ? b.fontAr : 'Cairo', en: FONTS_EN.includes(b.fontEn) ? b.fontEn : 'Inter' };
  if (window.BPCore?.ensureFont) { window.BPCore.ensureFont(fonts.ar); window.BPCore.ensureFont(fonts.en); } // v99 lazy decorative fonts
  const l = lang(), other = l === 'ar' ? 'en' : 'ar';
  return { name: names[l], sub: names[other] !== names[l] ? names[other] : '', font: family(fonts[l]), subFont: family(fonts[other]), names, fonts };
}

/* ---------- people and offices ---------- */
const hex = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(value) ? value : fallback); // edited backup files must not reach styles
const exterior = () => ({ style: STYLES().some(([id]) => id === co().exterior?.style) ? co().exterior.style : 'tower', color: hex(co().exterior?.color, '#6c8cff') });
const STYLES = () => [['tower', T('برج زجاجي', 'Glass tower')], ['modern', T('مبنى عصري', 'Modern block')], ['classic', T('كلاسيكي', 'Classic')], ['factory', T('مصنع', 'Factory')], ['shop', T('متجر', 'Storefront')], ['campus', T('مجمع تقني', 'Tech campus')]];
const staff = () => co().employees.filter((e) => e.active);
const emp = (id) => staff().find((e) => e.id === id);
function offices() {
  if (!co().offices?.length) { co().offices = [{ id: uid(), name: '' }]; save(); }
  return co().offices;
}
const officeName = (o, i = offices().indexOf(o)) => o.name || (i === 0 ? T('الغرفة الرئيسية', 'Main room') : T('غرفة ', 'Room ') + (i + 1));
const officeOf = (e) => (offices().some((o) => o.id === e.seat?.o) ? e.seat.o : offices()[0].id);
const current = () => offices().find((o) => o.id === state.office) || offices()[0];
const members = (id = current().id) => staff().filter((e) => officeOf(e) === id);

/* Room size and seats: saved positions are kept, everyone else fills the free places. */
const clear = (a, b) => abs(a.x - b.x) >= 1.84 || abs(a.z - b.z) >= 1.34;
function layout(officeId = current().id) {
  const people = members(officeId), n = people.length;
  const cols = n <= 4 ? 2 : n <= 9 ? 3 : n <= 20 ? 4 : 5, rows = max(2, Math.ceil(n / cols));
  let W = cols === 2 ? 8 : cols === 3 ? 10.4 : cols === 4 ? 13 : 15.6, D = 2.4 + rows * 2.9;
  const saved = people.filter((e) => e.seat?.o === officeId && Number.isFinite(e.seat.x) && Number.isFinite(e.seat.z));
  saved.forEach((e) => { W = max(W, min(24, abs(e.seat.x) * 2 + 2.4)); D = max(D, min(24, abs(e.seat.z) * 2 + 2.8)); });
  const seats = new Map(saved.map((e) => [e.id, { x: e.seat.x, z: e.seat.z }]));
  const cell = (i) => ({ x: (i % cols - (cols - 1) / 2) * 2.6, z: (Math.floor(i / cols) - (rows - 1) / 2) * 2.9 - 0.2 });
  let next = 0;
  people.forEach((e) => {
    if (seats.has(e.id)) return;
    let spot = cell(next++);
    while (next < 400 && ![...seats.values()].every((s) => clear(s, spot))) spot = cell(next++);
    seats.set(e.id, spot);
  });
  seats.forEach((s) => { D = max(D, abs(s.z) * 2 + 2.8); });
  return { W, D, people, seats };
}
const bounds = (room) => ({ x: room.W / 2 - 1.05, z0: -room.D / 2 + 0.75, z1: room.D / 2 - 1.15 });
const clamp = (v, a, b) => max(a, min(b, v));
// Nearest free place to (x, z) for one desk, or null when the room is full.
function freeSpot(room, id, x, z) {
  const b = bounds(room), others = [...room.seats].filter(([k]) => k !== id).map(([, s]) => s);
  const ok = (p) => others.every((s) => clear(s, p));
  const first = { x: clamp(x, -b.x, b.x), z: clamp(z, b.z0, b.z1) };
  if (ok(first)) return first;
  let best = null, bestD = Infinity;
  for (let px = -b.x; px <= b.x + 0.001; px += 0.2) for (let pz = b.z0; pz <= b.z1 + 0.001; pz += 0.2) {
    const d = (px - first.x) ** 2 + (pz - first.z) ** 2;
    if (d < bestD && ok({ x: px, z: pz })) { best = { x: px, z: pz }; bestD = d; }
  }
  return best;
}
const round = (v) => Math.round(v * 100) / 100;
// Move a desk. Every seat in the office is saved first, so the others stay where they are.
function place(id, x, z) {
  const e = emp(id);
  if (!e) return false;
  const office = officeOf(e), room = layout(office), spot = freeSpot(room, id, x, z);
  if (!spot) return false;
  room.people.forEach((p) => { const s = room.seats.get(p.id); p.seat = { o: office, x: round(s.x), z: round(s.z) }; });
  e.seat = { o: office, x: round(spot.x), z: round(spot.z) };
  return save();
}
function moveToOffice(id, officeId) {
  const e = emp(id);
  if (!e || !offices().some((o) => o.id === officeId) || officeOf(e) === officeId) return false;
  if (members(officeId).length >= 30) { toast(T('هذه الغرفة ممتلئة (الحد ٣٠ موظفاً)', 'This room is full (max 30)')); return false; }
  const from = layout(officeOf(e)); // freeze the desks that stay behind
  from.people.forEach((p) => { const s = from.seats.get(p.id); p.seat = { o: officeOf(p), x: round(s.x), z: round(s.z) }; });
  e.seat = { o: officeId };
  return save();
}

/* ---------- presence (kept apart from the company data so it never overwrites it) ---------- */
const readPresence = () => { try { return JSON.parse(localStorage.getItem(PRESENCE_KEY)) || {}; } catch (e) { return {}; } };
function beat(id) {
  if (!id) return;
  try { localStorage.setItem(PRESENCE_KEY, JSON.stringify(Object.assign(readPresence(), { [id]: Date.now() }))); } catch (e) {}
}
const leave = (id) => { try { const p = readPresence(); delete p[id]; localStorage.setItem(PRESENCE_KEY, JSON.stringify(p)); } catch (e) {} };
const online = (id) => Date.now() - (readPresence()[id] || 0) < 20000;

/* ---------- characters ---------- */
const SKINS = ['#f6d3b3', '#eab893', '#d29b73', '#a9714b', '#7a4b2e'];
const HAIR_COLORS = ['#1f1a17', '#4a2f1d', '#8a5a2b', '#c99a52', '#8d8f96', '#7a2e1f', '#b5522d', '#5b6770'];
const SHIRTS = ['#3b5bcc', '#6d4bc4', '#0f7d6e', '#b8405f', '#c46624', '#334155', '#256b46', '#8f2a66', '#0e7490', '#65a30d'];
const HAIRS = () => [['short', T('قصير', 'Short')], ['side', T('مفروق', 'Side part')], ['curly', T('مجعد', 'Curly')], ['long', T('طويل', 'Long')], ['bun', T('مرفوع', 'Bun')], ['hijab', T('حجاب', 'Hijab')], ['bald', T('بدون شعر', 'Bald')]];
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function look(e) {
  const h = hash(e.id);
  const base = { skin: SKINS[h % 5], hair: ['short', 'side', 'curly', 'long', 'bun', 'short', 'side', 'bald', 'curly'][(h >>> 3) % 9], hairColor: HAIR_COLORS[(h >>> 6) % HAIR_COLORS.length], shirt: SHIRTS[(h >>> 9) % SHIRTS.length], glasses: (h >>> 12) % 4 === 0, beard: (h >>> 15) % 6 === 0 };
  const own = Object.assign({}, base, e.look);
  ['skin', 'hairColor', 'shirt'].forEach((k) => { own[k] = hex(own[k], base[k]); });
  if (!HAIRS().some(([id]) => id === own.hair)) own.hair = base.hair;
  return own;
}

/* ---------- shift ---------- */
const shiftOf = (e) => e?.shift || co().shift || { start: '09:00', end: '17:00' };
function remaining(e) {
  const s = C.shiftState(shiftOf(e)), mins = s.on ? s.left : s.until;
  const h = Math.floor(mins / 60), m = mins % 60;
  const text = [h ? T(`${h} ساعة`, `${h} h`) : '', m || !h ? T(`${m} دقيقة`, `${m} min`) : ''].filter(Boolean).join(T(' و', ' '));
  return s.on ? { label: T('متبقٍ على انتهاء الدوام', 'Time left in the shift'), text, done: Math.round((1 - s.left / s.length) * 100) }
    : { label: T('خارج الدوام، يبدأ بعد', 'Off shift, starts in'), text, done: 0 };
}

/* ---------- greeting and voice ---------- */
let voiceOn = true, talkingUntil = 0;
try { voiceOn = localStorage.getItem(VOICE_KEY) !== '0'; } catch (e) {}
function greeting(e) {
  const h = new Date().getHours(), hello = h >= 4 && h < 12 ? T('صباح الخير', 'Good morning') : T('مساء الخير', 'Good evening');
  const owner = co().owner || '';
  return { hello: `${hello} ${owner}`.trim(), text: T(`أنا ${e.name}${e.title ? '، ' + e.title : ''}. يسعدني مرورك، كيف يمكنني مساعدتك؟`, `I’m ${e.name}${e.title ? ', ' + e.title : ''}. It’s good to see you. How can I help?`) };
}
const voiceFor = (l) => (window.speechSynthesis?.getVoices?.() || []).find((v) => String(v.lang).toLowerCase().startsWith(l));
function voiceProblem() {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return T('المتصفح لا يدعم النطق الصوتي', 'This browser cannot speak');
  if ((window.speechSynthesis.getVoices?.() || []).length && !voiceFor(lang())) return T('لا يوجد صوت عربي مثبت على هذا الجهاز', 'No English voice is installed on this device');
  return '';
}
function hush() { talkingUntil = 0; try { window.speechSynthesis?.cancel(); } catch (e) {} }
function speak(text) {
  hush();
  if (!voiceOn) return;
  talkingUntil = Date.now() + min(9000, 900 + text.length * 70);
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  try {
    const u = new window.SpeechSynthesisUtterance(text);
    u.lang = T('ar-SA', 'en-GB'); u.rate = 0.97;
    const v = voiceFor(lang()); if (v) u.voice = v;
    u.onend = u.onerror = () => { talkingUntil = 0; };
    window.speechSynthesis.speak(u);
  } catch (e) {}
}

/* ---------- what the employee sees on their computer ---------- */
function workspaceOf(e) {
  const level = (t) => e.noKey ? 0 : max(Number(e.perms?.[t.id]) || 0, C.isSigner(t, e.id) ? 1 : 0); // no code: no permissions
  const depts = co().depts.map((d) => ({ name: d.name, tools: d.tools.filter(level).map((t) => ({ name: t.name, level: level(t), records: C.doneRows(t).length, waiting: t.rows.filter((r) => { const step = C.nextStep(t, r); return step && C.maySign(step, e.id, level(t)); }).length })) })).filter((d) => d.tools.length);
  const tools = depts.flatMap((d) => d.tools);
  return { depts, tools, pending: tools.reduce((s, t) => s + t.waiting, 0), messages: (co().messages || []).filter((m) => m.to === e.id).slice(-3).reverse() };
}
function screenHTML(e) {
  const w = workspaceOf(e), b = brand(), access = ['', T('عرض', 'View'), T('إضافة وتعديل', 'Add & edit'), T('تحكم كامل', 'Full')];
  const unread = w.messages.filter((m) => m.status === 'sent').length;
  const item = (icon, text, count, on) => `<span class="mnav ${on ? 'on' : ''}">${I(icon, 13)}<span>${text}</span>${count ? `<b>${count}</b>` : ''}</span>`;
  return `<div class="pc" role="dialog" aria-label="${T('حاسوب الموظف', 'Employee computer')}">
    <div class="pcbar"><span>${I('lock', 12)} xamiy.com/business-pro</span><b>${T('حاسوب ', 'Computer of ')}${esc(e.name)}</b>${ibtn('x', T('إغلاق الشاشة', 'Close screen'), 'officeScreen', '', 'sm')}</div>
    <div class="pcbody">
      <nav><strong>XAMİY <em>Business Pro</em></strong><span class="pcco" style="font-family:${esc(b.font)}">${esc(b.name)}</span>
        ${item('home', T('الرئيسية', 'Home'), 0, true)}${item('inbox', T('بانتظار توقيعي', 'Awaiting me'), w.pending)}${item('mail', 'XContact', unread)}
        ${w.depts.map((d) => item('folder', esc(d.name))).join('')}</nav>
      <section><h3>${T('أهلاً ', 'Welcome ')}${esc(e.name)}</h3>
        <div class="pcstats"><span><small>${T('الأقسام', 'Departments')}</small><b>${w.depts.length}</b></span><span><small>${T('الأدوات', 'Tools')}</small><b>${w.tools.length}</b></span><span><small>${T('بالانتظار', 'Waiting')}</small><b>${w.pending}</b></span></div>
        <h4>${T('الأدوات المتاحة', 'Available tools')}</h4>
        ${w.tools.length ? `<ul>${w.tools.map((t) => `<li><span>${esc(t.name)}</span><small>${access[t.level] || ''} · ${t.records} ${T('سجل', 'records')}</small></li>`).join('')}</ul>` : `<p>${T('لا توجد صلاحيات بعد.', 'No permissions yet.')}</p>`}
        ${w.messages.length ? `<h4>${T('آخر رسائلك', 'Your latest messages')}</h4><ul>${w.messages.map((m) => `<li><span>${esc(m.text.slice(0, 70))}</span><small>${when(m.at)}</small></li>`).join('')}</ul>` : ''}
      </section>
    </div>
    <p class="pcnote">${T('هذا ما يظهر في الحساب حسب الصلاحيات الممنوحة، وليس بثاً لشاشة الجهاز.', 'This is what the account shows with its permissions, not a live feed of the device.')}</p>
  </div>`;
}

/* ---------- overlay inside the video frame ---------- */
const chip = (text, action, id, on, extra = '') => btn(text, action, id, 'hud-chip ' + (on ? 'on' : ''), extra);
function cardHTML() {
  const e = emp(state.focus);
  if (!e || state.mode === 'screen' || state.arrange) return '';
  const r = remaining(e), shift = shiftOf(e), list = offices();
  return `<aside class="glass closeup" aria-label="${esc(e.name)}">
    <header><span class="face" style="background:${look(e).shirt}">${esc([...e.name][0] || 'X')}</span><div><h2>${esc(e.name)}</h2><p class="job">${esc(e.title || T('موظف', 'Employee'))}</p></div>${ibtn('x', T('رجوع للكاميرا', 'Back to camera'), 'officeFocus', '', 'sm')}</header>
    <p class="presence ${online(e.id) ? 'on' : ''}" data-presence-text="${e.id}">${online(e.id) ? T('متصل بالنظام الآن', 'Signed in now') : T('غير متصل في هذا المتصفح', 'Not signed in on this browser')}</p>
    <div class="shiftbox"><span id="shift-label">${r.label}</span><strong id="shift-left">${r.text}</strong><div class="meter"><i id="shift-bar" style="width:${r.done}%"></i></div><small dir="ltr">${esc(shift.start)} - ${esc(shift.end)}</small></div>
    ${btn(I('mail', 17) + T('أرسل رسالة', 'Send message'), 'msgNew', e.id, 'primary block')}
    <div class="more">${btn(I('camera', 15) + T('شاشة الحاسوب', 'Computer'), 'officeScreen', e.id, 'sm')}${btn(T('شكل المجسم', 'Character'), 'officeLook', e.id, 'sm')}${btn(T('الدوام', 'Shift'), 'officeShift', e.id, 'sm')}</div>
    ${list.length > 1 ? `<label class="moveto">${T('الغرفة', 'Room')}<select data-move="${e.id}">${list.map((o, i) => { const n = members(o.id).length, mine = o.id === officeOf(e); return `<option value="${esc(o.id)}"${mine ? ' selected' : ''}${n >= 30 && !mine ? ' disabled' : ''}>${esc(officeName(o, i))} (${n}/30)</option>`; }).join('')}</select></label>` : ''}
  </aside>`;
}
function greetHTML() {
  const e = emp(state.focus);
  if (!e || state.mode !== 'focus' || state.arrange) return '';
  const g = greeting(e), problem = voiceOn ? voiceProblem() : '';
  return `<div class="glass greet" role="status"><span class="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><div><b>${esc(g.hello)}</b><p>${esc(g.text)}</p>${problem ? `<small>${problem}</small>` : ''}</div>${ibtn('next', T('إعادة الصوت', 'Play again'), 'officeSay', e.id, 'sm')}</div>`;
}
function hudHTML() {
  const inside = state.tab === 'in', angles = inside ? ANGLES() : OUTSIDE(), list = offices(), b = brand();
  return `<div class="hud hud-top"><div class="tags"><span class="tag rec"><i></i>REC</span><span class="tag" id="camid">CAM ${inside ? (state.mode === 'room' ? '0' + (state.angle + 1) : state.mode === 'focus' ? '07' : '08') : '0' + (state.angle + 1)}</span><span class="tag" dir="ltr" id="camtime"></span></div>
    <div class="tools">${ibtn(voiceOn ? 'volume' : 'mute', voiceOn ? T('كتم صوت الترحيب', 'Mute greeting') : T('تشغيل صوت الترحيب', 'Unmute greeting'), 'officeVoice', '', 'hud-btn ' + (voiceOn ? 'on' : 'muted'))}${btn(T('اسم الشركة', 'Company name'), 'officeBrand', '', 'hud-btn text')}${inside ? btn(state.arrange ? T('تم الترتيب', 'Done') : T('ترتيب المكاتب', 'Arrange desks'), 'officeArrange', '', 'hud-btn text ' + (state.arrange ? 'on' : '')) : ''}${btn(isFull() ? T('خروج من ملء الشاشة', 'Exit full screen') : T('ملء الشاشة', 'Full screen'), 'officeFull', '', 'hud-btn text full')}</div>
    <div class="brandtag"><b style="font-family:${esc(b.font)}">${esc(b.name)}</b>${b.sub ? `<span style="font-family:${esc(b.subFont)}">${esc(b.sub)}</span>` : ''}</div></div>
  ${cardHTML()}${state.mode === 'screen' && emp(state.focus) ? screenHTML(emp(state.focus)) : ''}
  <div class="hud hud-bottom">${greetHTML()}
    ${state.arrange ? `<p class="tag tip">${T('اسحب الموظف مع المكتب إلى أي مكان. بلوحة المفاتيح: اختر الاسم ثم استعمل الأسهم.', 'Drag a desk anywhere. With a keyboard: pick a name, then use the arrow keys.')}</p>` : ''}
    ${inside ? `<div class="row roster">${members().map((e) => chip(`<i class="dot ${online(e.id) ? 'on' : ''}" data-presence="${e.id}"></i>${esc(e.name)}`, 'officeFocus', e.id, state.focus === e.id)).join('')}</div>
    <div class="row offices">${list.map((o, i) => chip(esc(officeName(o, i)) + (list.length > 1 ? ` <small>${members(o.id).length}/30</small>` : ''), 'officeRoom', o.id, o.id === current().id)).join('')}${chip('+ ' + T('غرفة', 'Room'), 'officeAdd', '', false)}${ibtn('tool', T('تعديل الغرفة', 'Edit room'), 'officeEdit', current().id, 'hud-btn')}</div>` : ''}
    <div class="row angles" role="group" aria-label="${T('زوايا الكاميرا', 'Camera angles')}">${angles.map((a, i) => chip(`<b>${i + 1}</b><span>${a.name}</span>`, 'officeAngle', String(i), state.mode === 'room' && state.angle === i, `aria-label="${esc(a.name)}"`)).join('')}</div>
  </div>`;
}
function belowHTML() {
  const ex = exterior();
  if (state.tab === 'out') return `<section class="panel designer"><h3>${T('شكل مبنى الشركة', 'Building style')}</h3><div class="actions">${STYLES().map(([id, text]) => btn(text, 'officeStyle', id, 'chipbtn ' + (ex.style === id ? 'on' : ''))).join('')}</div>
    <div class="actions">${COLORS.map((c) => `<button type="button" class="swatch ${ex.color === c ? 'on' : ''}" style="background:${c}" data-a="officeColor" data-id="${c}" aria-label="${c}"></button>`).join('')}</div></section>`;
  if (!staff().length) return empty('users', T('لا يوجد موظفون نشطون بعد.', 'No active employees yet.'), btn(T('إضافة موظف', 'Add employee'), 'go', 'staff', 'primary'));
  return `<p class="hint">${T('اضغط على أي موظف لتقترب الكاميرا منه ويرحب بك. النقطة الخضراء تعني أنه متصل الآن. المجسمات وحركاتها رسوم للتوضيح.', 'Tap an employee to move the camera closer and be greeted. A green dot means signed in now. The figures and their movements are illustrations.')} ${T('يمكنك إنشاء أي عدد من الغرف من زر «+ غرفة» — حتى ٣٠ موظفاً في كل غرفة. اضغط ماكينة القهوة لتشغيلها أو إطفائها؛ الموظفون يتحركون ويقومون بإيماءات من تلقاء أنفسهم، وإن وجد أحدهم الماكينة مطفأة سيظهر انزعاجه بفقاعة فوق رأسه.', 'You can create as many rooms as you like with “+ Room” — up to 30 employees per room. Click the coffee machine to switch it on or off; employees move around and gesture on their own, and anyone who finds the machine off will show their annoyance in a bubble.')}</p>`;
}
const tabsHTML = () => [['in', T('داخل المكاتب', 'Inside')], ['out', T('مبنى الشركة', 'The building')]].map(([id, text]) => btn(text, 'officeTab', id, 'chipbtn ' + (state.tab === id ? 'on' : ''))).join('');

/* ---------- screen ---------- */
function view() {
  if (state.company !== co().id) reset();
  if (!offices().some((o) => o.id === state.office)) state.office = offices()[0].id;
  if (!emp(state.focus) || officeOf(emp(state.focus)) !== state.office) { state.focus = ''; state.mode = 'room'; }
  return pageHead('XCompany 2D', T('شركتك كأنك تراها من كاميرات المراقبة.', 'Your company as seen from security cameras.'), btn(I('sliders', 17) + T('ساعات الدوام', 'Working hours'), 'officeShift', '') + btn(I('users', 17) + T('إضافة موظف', 'Add employee'), 'go', 'staff'))
    + `<div class="actions chips" id="office-tabs">${tabsHTML()}</div>
    <div class="studio" id="office-frame" dir="${dirNow()}"><canvas id="office-canvas" role="img" aria-label="${T('مشهد متحرك لمكتب الشركة: موظفون يعملون ويتحركون، وماكينة قهوة وبراد ماء وقطة. انقر ماكينة القهوة لتشغيلها أو إطفائها، وانقر أي موظف للتركيز عليه.', 'Animated company office scene: employees working and moving, a coffee machine, a water dispenser and a cat. Click the coffee machine to toggle it; click an employee to focus on them.')}"></canvas><p class="visually-hidden">${T('مشهد مكتب متحرك للتوضيح؛ المعلومات النصية الكاملة متاحة في صفحات الموقع الأخرى.', 'Animated office scene for illustration; all text information is available on other pages of the site.')}</p><span class="scan"></span><div id="office-hud"></div></div>
    <div id="office-below">${belowHTML()}</div>`;
}

/* ---------- camera and drawing ---------- */
let frame = null, canvas = null, size = { w: 0, h: 0 }, raf = 0, ticker = 0, tween = null, hits = [], drag = null, toys = {}, last = 0;
const DESK_WOODS = ['#a7764e', '#8a5a3b', '#b08968', '#6f4a2f', '#9c6644', '#7f5539'];
const coffeeOn = () => co().coffeeOn !== false;
const acts = {}, trips = {}, tripNext = {};
let pendingTrip = null;
const GESTURES = [['wave', 1900], ['stretch', 2300], ['nod', 1600], ['think', 2700], ['cheer', 1500], ['yawn', 1900], ['sip', 2100], ['wave', 1900], ['nod', 1600]];
function clearTrips() { Object.keys(trips).forEach((k) => delete trips[k]); }
function gestureNow(id, t) { const a = acts[id]; if (!a || !a.kind) return null; const p = (t - a.start) / a.dur; return p >= 0 && p <= 1 ? { kind: a.kind, p } : null; }
function updateActs(t) {
  members().forEach((e) => {
    if (trips[e.id]) return;
    let a = acts[e.id];
    if (!a) { acts[e.id] = { kind: null, start: 0, dur: 0, next: t + 1200 + (hash(e.id) % 4500) }; return; }
    if (a.kind && t >= a.start + a.dur) { a.kind = null; a.next = t + 4000 + Math.random() * 9000; }
    if (!a.kind && t >= a.next && state.mode === 'room' && !state.arrange) {
      const g = GESTURES[Math.floor(Math.random() * GESTURES.length)];
      a.kind = g[0]; a.dur = g[1]; a.start = t;
    }
  });
}
const SPEED = 1.7; // walking speed, world units per second
function tripPath(e, kind, room) {
  const seat = room.seats.get(e.id); if (!seat) return null;
  const x = room.W / 2, z = room.D / 2;
  const mx = kind === 'coffee' ? x - 0.6 : -x + 1.25, standZ = -z + 0.45 + 1.05;
  const pts = [{ x: seat.x, z: seat.z + 1.05 }, { x: seat.x, z: seat.z + 1.95 }, { x: mx, z: seat.z + 1.95 }, { x: mx, z: standZ }];
  let total = 0; const segs = [];
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); segs.push(d); total += d; }
  return { pts, segs, total, dur: total / SPEED * 1000, kind, drinkDur: 2600 };
}
function tripPos(tr, dist) {
  let d = Math.max(0, Math.min(tr.total, dist));
  for (let i = 0; i < tr.segs.length; i++) {
    const a = tr.pts[i], b = tr.pts[i + 1];
    if (d <= tr.segs[i] || i === tr.segs.length - 1) {
      const k = tr.segs[i] > 0 ? d / tr.segs[i] : 0;
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, dirx: b.x - a.x, dirz: b.z - a.z };
    }
    d -= tr.segs[i];
  }
  const p = tr.pts[tr.pts.length - 1];
  return { x: p.x, z: p.z, dirx: 0, dirz: -1 };
}
function tripFrame(tr, t) {
  const el = t - tr.t0;
  if (el < 0) return null;
  const easeIO = (u) => u * u * (3 - 2 * u);
  const at = (d, back) => {
    const p = tripPos(tr, d);
    const a = tripPos(tr, Math.max(0, d - 0.15)), b = tripPos(tr, Math.min(tr.total, d + 0.15));
    let dx = b.x - a.x, dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (back) { dx = -dx; dz = -dz; }
    return { x: p.x, z: p.z, dirx: dx, dirz: dz, phase: d * 3.2 };
  };
  if (el < tr.dur) return Object.assign(at(easeIO(el / tr.dur) * tr.total, false), { moving: true, drink: 0 });
  const de = el - tr.dur;
  if (de < tr.drinkDur) { const p = tripPos(tr, tr.total); return { x: p.x, z: p.z, dirx: 0, dirz: -1, phase: tr.total * 3.2, moving: false, drink: min(1, de / 350), atMachine: true, drinkEl: de }; }
  const be = de - tr.drinkDur;
  if (be < tr.dur) return Object.assign(at((1 - easeIO(be / tr.dur)) * tr.total, true), { moving: true, drink: 0, justLeft: be });
  return null;
}
function startTrip(e, kind, t, room) {
  const tr = tripPath(e, kind, room); if (!tr) return;
  tr.t0 = t;
  tr.train = kind === 'coffee' && !coffeeOn();
  tr.emoji = kind === 'coffee' ? (tr.train ? (hash(e.id) % 2 ? '😞' : '😠') : (hash(e.id) % 2 ? '☕' : '😌')) : '💧';
  trips[e.id] = tr;
}
function scheduleTripSoon(kind) {
  const cands = members().filter((e) => e.id !== state.focus);
  if (!cands.length) return;
  const free = cands.filter((e) => !trips[e.id]);
  const pool = free.length ? free : cands;
  const e = pool[Math.floor(Math.random() * pool.length)];
  pendingTrip = { id: e.id, kind, at: window.performance.now() + 1100 };
}
function updateTrips(t, room) {
  if (pendingTrip && t >= pendingTrip.at) {
    const e = emp(pendingTrip.id);
    if (e && !trips[e.id] && e.id !== state.focus) { startTrip(e, pendingTrip.kind, t, room); pendingTrip = null; }
    else if (!e) pendingTrip = null;
    else pendingTrip.at = t + 1200; // busy or focused: try again shortly
  }
  if (state.mode === 'room' && !state.arrange && !still()) {
    members().forEach((e) => {
      if (trips[e.id] || e.id === state.focus || (pendingTrip && pendingTrip.id === e.id)) return;
      if (!tripNext[e.id]) tripNext[e.id] = t + 9000 + (hash(e.id) % 26000);
      if (t >= tripNext[e.id]) {
        startTrip(e, hash(e.id + Math.floor(t / 60000)) % 100 < 55 ? 'coffee' : 'water', t, room);
        tripNext[e.id] = t + 55000 + Math.random() * 80000;
      }
    });
  }
}
function measure() {
  size = { w: canvas.clientWidth || 960, h: canvas.clientHeight || 560 };
  const ratio = min(2, window.devicePixelRatio || 1);
  const w = Math.round(size.w * ratio), h = Math.round(size.h * ratio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return ratio;
}
// The area of the frame the subject should fill, leaving room for the overlay.
function goal() {
  const { w, h } = size, narrow = w < 640, rtl = dirNow() === 'rtl';
  if (state.tab === 'out') {
    const a = OUTSIDE()[state.angle], style = exterior().style;
    const half = style === 'campus' ? 7 : 5.6, top = style === 'tower' ? 12.2 : style === 'modern' ? 7.8 : style === 'factory' ? 8.5 : style === 'shop' ? 5 : 7;
    const right = half + Math.max(0, offices().length - 1) * 2.4; // annex rooms sit beside the main building
    const points = [[-half, 0, 2.6], [right, 0, 2.6], [-half, 0, -2.6], [right, 0, -2.6], [-half * 0.7, top, 0], [half * 0.7, top, 0], [0, -0.4, 6.4]];
    return S.fit({ tx: 0, ty: top / 3, tz: 0, yaw: a.yaw, pitch: a.pitch, dist: 34, f: 1, cx: 0, cy: 0 }, points, { x: 8, y: 52, w: w - 16, h: h - 120 });
  }
  const room = layout(), seat = state.focus && room.seats.get(state.focus);
  if (seat && state.mode === 'screen') {
    const m = S.monitorFrame(seat.x, seat.z), c = m.c, u = 0.4, v = 0.26;
    const points = [[c[0] - m.right[0] * u, c[1] + v, c[2] - m.right[2] * u], [c[0] + m.right[0] * u, c[1] - v, c[2] + m.right[2] * u]];
    return S.fit({ tx: c[0], ty: c[1], tz: c[2], yaw: atan2(m.n[0], m.n[2]), pitch: 0.08, dist: 2.4, f: 1, cx: 0, cy: 0 }, points, { x: w * 0.06, y: h * 0.08, w: w * 0.88, h: h * 0.84 });
  }
  if (seat && state.mode === 'focus') {
    const a = ANGLES()[state.angle], yaw = abs(a.yaw) > 1 ? 0 : clamp(a.yaw, -0.32, 0.32);
    const card = min(320, w * 0.42);
    const rect = narrow ? { x: 8, y: 124, w: w - 16, h: h * 0.34 } : { x: rtl ? card + 16 : 16, y: 52, w: w - card - 32, h: h - 180 };
    const points = [[seat.x - 0.55, 1.66, seat.z], [seat.x + 0.8, 1.66, seat.z], [seat.x, 0.72, seat.z + 0.45]];
    return S.fit({ tx: seat.x + 0.08, ty: 1.16, tz: seat.z, yaw, pitch: 0.15, dist: 4.6, f: 1, cx: 0, cy: 0 }, points, rect);
  }
  const a = ANGLES()[state.angle], x = room.W / 2, z = room.D / 2;
  const points = [[-x, 0, -z], [x, 0, -z], [-x, 0, z], [x, 0, z]];
  const far = Math.cos(a.yaw) >= 0 ? -z : z;
  points.push([-x, a.pitch > 1 ? 0 : 3, far], [x, a.pitch > 1 ? 0 : 3, far]);
  // On a phone the floor's side edges may be cropped so the desks stay readable.
  const crop = narrow ? 1.14 : 1;
  return S.fit({ tx: 0, ty: 0.8, tz: 0, yaw: a.yaw, pitch: a.pitch, dist: 30, f: 1, cx: 0, cy: 0 }, points, { x: -w * (crop - 1) / 2 + 6, y: narrow ? 124 : 46, w: w * crop - 12, h: h - (narrow ? 280 : 188) });
}
const KEYS = ['tx', 'ty', 'tz', 'pitch', 'dist', 'cx', 'cy'];
function retarget(instant) {
  if (!canvas) return;
  const to = goal();
  if (instant || still() || !state.cam) { state.cam = to; tween = null; return; }
  const from = state.cam;
  let turn = (to.yaw - from.yaw) % (2 * PI);
  if (turn > PI) turn -= 2 * PI; if (turn < -PI) turn += 2 * PI;
  tween = { from, to, turn, start: null, length: 1400 };
}
function advance(now) {
  if (!tween) return;
  tween.start ??= now;
  const p = min(1, (now - tween.start) / tween.length), k = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const { from, to, turn } = tween, cam = { yaw: from.yaw + turn * k, f: from.f * Math.pow(to.f / from.f, k) };
  KEYS.forEach((key) => { cam[key] = from[key] + (to[key] - from[key]) * k; });
  state.cam = p >= 1 ? to : cam;
  if (p >= 1) tween = null;
}
let fade = 0; // how far the other desks have faded while the camera is close to one
function draw(now) {
  if (!canvas?.isConnected) return;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;
  const ratio = measure();
  if (!state.cam) retarget(true);
  advance(now);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const hour = new Date().getHours(), night = hour < 6 || hour >= 19, dusk = !night && (hour >= 17 || hour < 8);
  const b = brand(), v = S.view(state.cam), t = now;
  const common = { t, night, dusk, still: still(), brand: b.name, sub: b.sub, fontBrand: b.font, fontSub: b.subFont, font: b.font, dir: dirNow(), accent: hex(co().prefs?.owner?.ui?.color, '#6c8cff'), rooms: offices().length, currentRoom: offices().indexOf(current()), nextRoom: offices().length > 1 ? officeName(offices()[(offices().indexOf(current()) + 1) % offices().length]) : '' };
  hits = [];
  if (state.tab === 'out') { S.exterior(ctx, v, Object.assign({}, common, exterior(), { rooms: common.rooms, currentRoom: common.currentRoom }), size); return; }
  const bg = ctx.createLinearGradient(0, 0, 0, size.h); bg.addColorStop(0, '#0d1226'); bg.addColorStop(1, '#1a2140');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, size.w, size.h);
  const room = layout();
  if (!still()) { updateTrips(t, room); updateActs(t); }
  const liveTrips = {};
  Object.keys(trips).forEach((id) => { const f = tripFrame(trips[id], t); if (f) liveTrips[id] = f; else { delete trips[id]; tripNext[id] = t + 55000 + Math.random() * 80000; } });
  S.room(ctx, v, Object.assign({ W: room.W, D: room.D }, common));
  fade += ((state.mode === 'room' || !state.focus ? 0 : 1) - fade) * (still() ? 1 : 0.09);
  const focusSeat = room.seats.get(state.focus), focusDepth = focusSeat ? v.local([focusSeat.x, 1, focusSeat.z])[2] : 0;
  const x = room.W / 2, z = room.D / 2, talking = Date.now() < talkingUntil;
  const toy = (name) => (toys[name] ? (t - toys[name]) / 900 : 9);
  const walkerItems = Object.entries(liveTrips).map(([id, f]) => {
    const e = emp(id); if (!e) return null;
    const tr = trips[id];
    return { at: [f.x, 0.9, f.z], draw: () => {
      const annoyed = !!(tr && tr.train && !coffeeOn());
      const w = S.walker(ctx, v, f.x, f.z, look(e), { t, seed: (hash(e.id) % 628) / 100, still: still(), moving: f.moving, phase: f.phase, dirx: f.dirx, dirz: f.dirz, drink: annoyed ? 0 : f.drink, annoyed });
      if (w && tr) {
        const emojiNow = tr.kind === 'coffee' && coffeeOn() ? (tr.train ? '☕' : tr.emoji) : tr.emoji;
        let showT = 0;
        if (f.atMachine && f.drinkEl > (annoyed ? 250 : 450) && f.drinkEl < tr.drinkDur - 100) showT = f.drinkEl;
        else if (f.justLeft !== undefined && f.justLeft < 1000) showT = 1000 - f.justLeft;
        if (showT) { const sc = min(1, showT / 240); S.bubble(ctx, { x: w.head.x, y: w.head.y - Math.sin(t / 280) * w.head.r * 0.07, r: w.head.r }, emojiNow, 0.5 + 0.5 * sc); }
      }
    } };
  }).filter(Boolean);
  const items = [
    { at: [-x + 0.45, 0.6, -z + 0.45], draw: () => S.plant(ctx, v, -x + 0.45, -z + 0.45, t, toy('plant') < 1) },
    { at: [x - 0.45, 0.6, z - 0.55], draw: () => S.plant(ctx, v, x - 0.45, z - 0.55, t, false) },
    { at: [x - 0.6, 0.6, -z + 0.45], draw: () => { S.coffee(ctx, v, x - 0.6, -z + 0.45, t, { on: coffeeOn(), brewing: toy('coffee') < 3 }); const p = v.P([x - 0.6, 0.8, -z + 0.45]); hits.push({ toy: 'coffee', rect: { x: p.x - p.s * 0.4, y: p.y - p.s * 0.8, w: p.s * 0.8, h: p.s * 1.5 } }); } },
    { at: [-x + 1.25, 0.6, -z + 0.45], draw: () => { S.water(ctx, v, -x + 1.25, -z + 0.45, t, toy('water') < 2.5); const p = v.P([-x + 1.25, 0.8, -z + 0.45]); hits.push({ toy: 'water', rect: { x: p.x - p.s * 0.4, y: p.y - p.s * 0.9, w: p.s * 0.8, h: p.s * 1.6 } }); } },
    { at: [-x + 0.9, 0.2, z - 0.45], draw: () => { const r = S.cat(ctx, v, -x + 0.9, z - 0.45, t, toy('cat')); if (r) { hits.push({ toy: 'cat', rect: r }); if (toy('cat') < 1.5) S.bubble(ctx, { x: r.x + r.w / 2, y: r.y + r.h * 0.15, r: r.w * 0.4 }, '🐾', min(1, toy('cat') * 2) * 0.6 + 0.4); } } },
    ...room.people.map((e) => {
      const seat = drag && drag.id === e.id && drag.pos ? drag.pos : room.seats.get(e.id);
      return { at: [seat.x, 0.8, seat.z + 0.3], id: e.id, draw: () => {
        const focused = state.focus === e.id, working = C.shiftState(shiftOf(e)).on;
        const hidden = focused && state.mode === 'screen' && fade > 0.5;
        const part = S.station(ctx, v, { x: seat.x, z: seat.z, wood: DESK_WOODS[hash(e.id) % DESK_WOODS.length], look: look(e), name: e.name, title: e.title || T('موظف', 'Employee'), online: online(e.id), accent: common.accent },
          Object.assign({}, common, { seed: (hash(e.id) % 628) / 100, working, talking: focused && talking, hidePerson: hidden || !!liveTrips[e.id], gesture: gestureNow(e.id, t), highlight: (state.arrange && (drag?.id === e.id || state.focus === e.id)) ? '#ffd166' : state.arrange ? 'rgba(255,255,255,.45)' : null }));
        hits.push(Object.assign({ id: e.id }, part));
      } };
    }),
    ...walkerItems
  ];
  items.map((item) => ({ item, depth: v.local(item.at)[2] })).sort((a, c) => c.depth - a.depth).forEach(({ item, depth }) => {
    let alpha = 1;
    if (focusSeat && item.id !== state.focus && depth < focusDepth + 0.6) alpha = max(0, 1 - fade * 1.05);
    if (alpha < 0.04) return;
    ctx.globalAlpha = alpha; item.draw(); ctx.globalAlpha = 1;
  });
}
const busy = () => tween || drag || Date.now() < talkingUntil || Object.keys(trips).length > 0 || Object.values(acts).some((a) => a && a.kind) || Object.values(toys).some((t) => (window.performance?.now() || 0) - t < 2800);
function loop(now) {
  if (!canvas?.isConnected) { raf = 0; return; }
  // Idle movement runs at a gentle rate; camera flights and dragging at full rate.
  if (!document.hidden && (busy() || now - last > (still() ? 1000 : 50))) { last = now; draw(now); }
  raf = window.requestAnimationFrame(loop);
}
function redraw() { last = 0; }
function refreshLive() {
  if (!frame?.isConnected) { window.clearInterval(ticker); return; }
  const now = new Date();
  const clock = frame.querySelector('#camtime');
  if (clock) clock.textContent = now.toLocaleDateString('en-CA') + '  ' + now.toLocaleTimeString('en-GB');
  frame.querySelectorAll('[data-presence]').forEach((d) => d.classList.toggle('on', online(d.dataset.presence)));
  const e = emp(state.focus);
  if (!e) return;
  const r = remaining(e), set = (id, v) => { const el = frame.querySelector(id); if (el) el.textContent = v; };
  set('#shift-label', r.label); set('#shift-left', r.text);
  const bar = frame.querySelector('#shift-bar'); if (bar) bar.style.width = r.done + '%';
  const p = frame.querySelector('[data-presence-text]');
  if (p) { p.classList.toggle('on', online(e.id)); p.textContent = online(e.id) ? T('متصل بالنظام الآن', 'Signed in now') : T('غير متصل في هذا المتصفح', 'Not signed in on this browser'); }
}

/* Rebuild the overlay and aim the camera again, without replacing the frame (that would leave full screen). */
function sync(instant) {
  if (!frame?.isConnected) return;
  if (!offices().some((o) => o.id === state.office)) state.office = offices()[0].id;
  if (!emp(state.focus) || officeOf(emp(state.focus)) !== state.office) { state.focus = ''; state.mode = 'room'; }
  const hud = frame.querySelector('#office-hud');
  const select = document.activeElement;
  const keep = select && hud.contains(select) ? [select.dataset.a, select.dataset.id] : null;
  hud.innerHTML = hudHTML();
  if (keep) [...hud.querySelectorAll('[data-a]')].find((el) => el.dataset.a === keep[0] && el.dataset.id === keep[1])?.focus({ preventScroll: true });
  frame.classList.toggle('arranging', state.arrange);
  frame.dataset.mode = state.tab === 'in' ? state.mode : 'outside';
  frame.dataset.cam = String(state.angle + 1);
  const below = document.getElementById('office-below'); if (below) below.innerHTML = belowHTML();
  const tabs = document.getElementById('office-tabs'); if (tabs) tabs.innerHTML = tabsHTML();
  refreshLive();
  retarget(instant);
  redraw();
}

/* ---------- pointer: tap to approach, drag to arrange ---------- */
const inRect = (p, r) => r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
function inPoly(p, pts) {
  if (!pts) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i].y > p.y) !== (pts[j].y > p.y) && p.x < (pts[j].x - pts[i].x) * (p.y - pts[i].y) / (pts[j].y - pts[i].y) + pts[i].x) inside = !inside;
  return inside;
}
function hitAt(p) {
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (h.toy) { if (inRect(p, h.rect)) return h; continue; }
    if (inPoly(p, h.screen)) return Object.assign({ onScreen: true }, h);
    if ((h.head && Math.hypot(p.x - h.head.x, p.y - h.head.y) <= h.head.r * 1.2) || inRect(p, h.chest) || inPoly(p, h.desk)) return h;
  }
  return null;
}
const at = (event) => { const r = canvas.getBoundingClientRect(); return { x: event.clientX - r.left, y: event.clientY - r.top }; };
function down(event) {
  if (state.tab !== 'in' || event.button > 0) return;
  const p = at(event), hit = hitAt(p);
  if (!state.arrange || !hit?.id) return;
  const seat = layout().seats.get(hit.id), floor = S.view(state.cam).floorAt(p.x, p.y, 0.75);
  if (!seat || !floor) return;
  drag = { id: hit.id, dx: seat.x - floor.x, dz: seat.z - floor.z, pos: null, start: p };
  canvas.setPointerCapture?.(event.pointerId);
  event.preventDefault();
}
function move(event) {
  if (!drag) { if (canvas && state.tab === 'in') canvas.style.cursor = hitAt(at(event)) ? (state.arrange ? 'grab' : 'pointer') : 'default'; return; }
  const p = at(event);
  if (!drag.pos && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < 5) return;
  const floor = S.view(state.cam).floorAt(p.x, p.y, 0.75), b = bounds(layout());
  if (floor) drag.pos = { x: clamp(floor.x + drag.dx, -b.x, b.x), z: clamp(floor.z + drag.dz, b.z0, b.z1) };
  redraw();
}
function up() {
  if (!drag) return;
  const { id, pos } = drag;
  drag = null;
  if (pos) place(id, pos.x, pos.z);
  state.focus = id;
  sync(true);
}
function tap(event) {
  if (state.tab !== 'in' || state.arrange || state.mode === 'screen') return;
  const hit = hitAt(at(event));
  if (hit?.toy === 'coffee') {
    co().coffeeOn = !coffeeOn(); save();
    if (co().coffeeOn) { toys.coffee = window.performance.now(); toast(T('ماكينة القهوة تعمل الآن — القهوة جاهزة', 'Coffee machine is on — coffee is ready')); }
    else toast(T('أُطفئت ماكينة القهوة', 'Coffee machine turned off'));
    scheduleTripSoon('coffee'); redraw(); return;
  }
  if (hit?.toy) { toys[hit.toy] = window.performance.now(); if (hit.toy === 'water') scheduleTripSoon('water'); redraw(); return; }
  if (hit?.onScreen && state.focus === hit.id) return actions.officeScreen(hit.id);
  if (hit?.id) return state.focus === hit.id ? null : actions.officeFocus(hit.id);
  if (state.focus) actions.officeFocus('');
}
function keys(event) {
  if (!state.arrange || !state.focus) return;
  const step = { ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, -0.3], ArrowDown: [0, 0.3] }[event.key];
  if (!step) return;
  event.preventDefault();
  const seat = layout().seats.get(state.focus), flip = Math.cos(ANGLES()[state.angle].yaw) < 0 ? -1 : 1;
  place(state.focus, seat.x + step[0] * flip, seat.z + step[1] * flip);
  sync(true);
}

/* ---------- full screen ---------- */
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
const isFull = () => !!frame?.isConnected && (fsElement() === frame || frame.classList.contains('faux-full'));
// Toasts and confirmations must stay visible while only the frame is on screen.
function hostNotes() {
  const host = fsElement() === frame && frame ? frame : document.body;
  ['bp-toast', 'bp-notes'].forEach((id) => { const el = document.getElementById(id); if (el && el.parentNode !== host) host.appendChild(el); });
}
function afterFull() { hostNotes(); if (frame?.isConnected) { state.cam = null; sync(true); } }
function exitFull() {
  if (!frame) return;
  frame.classList.remove('faux-full');
  document.documentElement.classList.remove('noscroll');
  if (fsElement() === frame) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {}); } catch (e) {} }
  ['bp-toast', 'bp-notes'].forEach((id) => { const el = document.getElementById(id); if (el) document.body.appendChild(el); });
}
function toggleFull() {
  if (!frame) return;
  if (isFull()) { exitFull(); return afterFull(); }
  const faux = () => { frame.classList.add('faux-full'); document.documentElement.classList.add('noscroll'); afterFull(); };
  const request = frame.requestFullscreen || frame.webkitRequestFullscreen;
  if (!request) return faux(); // iPhone Safari has no element full screen
  try { const r = request.call(frame); if (r?.then) r.then(afterFull, faux); else afterFull(); } catch (e) { faux(); }
}
document.addEventListener('fullscreenchange', afterFull);
document.addEventListener('webkitfullscreenchange', afterFull);

function mount(root) {
  window.clearInterval(ticker);
  if (raf) window.cancelAnimationFrame(raf);
  raf = 0;
  frame = root.querySelector('#office-frame');
  if (!frame) return;
  canvas = frame.querySelector('canvas');
  measure();
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => { drag = null; redraw(); });
  canvas.addEventListener('click', tap);
  frame.addEventListener('keydown', keys);
  frame.addEventListener('change', (e) => { if (!e.target.dataset.move) return; if (moveToOffice(e.target.dataset.move, e.target.value)) state.office = e.target.value; sync(); });
  sync(!state.cam);
  if (window.ResizeObserver) new window.ResizeObserver(() => { if (!canvas?.isConnected) return; measure(); retarget(true); redraw(); }).observe(canvas);
  document.fonts?.load?.(`700 20px ${brand().font}`).then(redraw).catch(() => {});
  raf = window.requestAnimationFrame(loop);
  ticker = window.setInterval(refreshLive, 1000);
}

/* ---------- forms ---------- */
const done = () => { closeModal(); render(); };
function shiftModal(id) {
  const e = id ? emp(id) : null, s = shiftOf(e);
  modal(e ? T('دوام', 'Shift') + ' — ' + esc(e.name) : T('ساعات دوام الشركة', 'Company working hours'),
    field(T('بداية الدوام', 'Starts'), 'start', 'type="time" required', s.start) + field(T('نهاية الدوام', 'Ends'), 'end', 'type="time" required', s.end)
    + (e ? check(T('يتبع دوام الشركة', 'Follow company hours'), 'company', !e.shift) : ''), (form) => {
      const d = data(form);
      if (e && d.company) delete e.shift;
      else if (e) e.shift = { start: d.start, end: d.end };
      else co().shift = { start: d.start, end: d.end };
      save(); done();
    });
}
const lookFrom = (d) => Object.assign({}, d, { glasses: !!d.glasses, beard: !!d.beard });
function preview(canvasEl, l) {
  const ctx = canvasEl?.getContext?.('2d');
  if (ctx) S.portrait(ctx, canvasEl.width, canvasEl.height, l);
}
function lookModal(id) {
  const e = emp(id);
  if (!e) return;
  const l = look(e), colors = (list, name) => list.map((c, i) => [c, `${name} ${i + 1}`]);
  modal(T('شكل المجسم', 'Character') + ' — ' + esc(e.name),
    select(T('الشعر أو الغطاء', 'Hair or cover'), 'hair', HAIRS(), l.hair) + select(T('لون البشرة', 'Skin tone'), 'skin', colors(SKINS, T('درجة', 'Tone')), l.skin)
    + select(T('لون الشعر', 'Hair color'), 'hairColor', colors(HAIR_COLORS, T('لون', 'Color')), l.hairColor) + select(T('لون السترة', 'Jacket color'), 'shirt', colors(SHIRTS, T('لون', 'Color')), l.shirt)
    + check(T('نظارة', 'Glasses'), 'glasses', l.glasses) + check(T('لحية', 'Beard'), 'beard', l.beard)
    + '<div class="wide center"><canvas id="look-preview" width="220" height="240"></canvas></div>', (form) => {
      const d = lookFrom(data(form));
      e.look = { hair: d.hair, skin: d.skin, hairColor: d.hairColor, shirt: d.shirt, glasses: d.glasses, beard: d.beard };
      save(); done();
    });
  const form = document.querySelector('#bp-dlg form');
  const paint = () => preview(form.querySelector('#look-preview'), lookFrom(data(form)));
  form?.addEventListener('change', paint);
  if (form) paint();
}
function brandModal() {
  const b = brand(), saved = co().brand || {};
  const fonts = (list) => list.map((f) => [f, f]);
  modal(T('اسم الشركة على المبنى والشاشات', 'Company name on the building and screens'),
    field(T('الاسم بالعربية', 'Arabic name'), 'ar', 'maxlength="40" dir="rtl"', saved.ar || co().name) + select(T('الخط العربي', 'Arabic font'), 'fontAr', fonts(FONTS_AR), b.fonts.ar)
    + field(T('الاسم بالإنجليزية', 'English name'), 'en', 'maxlength="40" dir="ltr"', saved.en || '') + select(T('الخط الإنجليزي', 'English font'), 'fontEn', fonts(FONTS_EN), b.fonts.en)
    + '<div class="wide brandpreview" aria-live="polite"><b id="pv-ar" dir="rtl"></b><b id="pv-en" dir="ltr"></b></div>', (form) => {
      const d = data(form);
      co().brand = { ar: d.ar, en: d.en, fontAr: d.fontAr, fontEn: d.fontEn };
      save(); done();
    });
  const form = document.querySelector('#bp-dlg form');
  const paint = () => {
    const d = data(form);
    [['#pv-ar', d.ar || co().name, d.fontAr], ['#pv-en', d.en || co().name, d.fontEn]].forEach(([sel, text, font]) => { const el = form.querySelector(sel); el.textContent = text; el.style.fontFamily = family(font); if (window.BPCore?.ensureFont) window.BPCore.ensureFont(font); });
  };
  form?.addEventListener('input', paint); form?.addEventListener('change', paint);
  if (form) paint();
}
function editOffice(id) {
  const o = offices().find((x) => x.id === id);
  if (!o) return;
  const first = offices()[0] === o;
  modal(T('الغرفة', 'Room'), field(T('اسم الغرفة', 'Room name'), 'name', 'maxlength="30"', officeName(o))
    + (first ? '' : check(T('احذف هذه الغرفة وانقل موظفيها إلى الغرف ذات الأماكن الشاغرة', 'Delete this room and move its people to rooms with free places'), 'remove', false)), (form) => {
    const d = data(form);
    if (d.remove && !first) {
      const rest = offices().filter((x) => x !== o);
      const displaced = co().employees.filter((e) => e.seat?.o === o.id);
      const activeCount = displaced.filter((e) => e.active).length;
      const freePlaces = rest.reduce((s, r) => s + Math.max(0, 30 - members(r.id).length), 0);
      if (freePlaces < activeCount) { toast(T('لا مكان لموظفي هذه الغرفة في الغرف الأخرى. انقل بعضهم أولاً أو أنشئ غرفة جديدة.', 'No room for this room’s people elsewhere. Move some first or create a new room.'), true); return; }
      displaced.forEach((e) => { const target = rest.find((r) => members(r.id).length < 30) || rest[0]; e.seat = { o: target.id }; });
      co().offices = rest;
      state.office = rest[0].id;
    } else o.name = d.name === officeName(o) && !o.name ? '' : d.name;
    save(); done();
  });
}

const actions = {
  officeTab: (id) => { hush(); clearTrips(); pendingTrip = null; Object.assign(state, { tab: id === 'out' ? 'out' : 'in', focus: '', mode: 'room', angle: 0, arrange: false }); sync(true); },
  officeAngle: (id) => { hush(); Object.assign(state, { angle: clamp(Number(id) || 0, 0, 5), focus: state.arrange ? state.focus : '', mode: 'room' }); sync(); },
  officeFocus: (id) => {
    const e = id && emp(id);
    if (!frame?.isConnected) return;
    if (state.arrange) { state.focus = e ? e.id : ''; sync(true); return; }
    hush();
    if (!e || (state.focus === e.id && state.mode === 'focus')) Object.assign(state, { focus: '', mode: 'room' });
    else { Object.assign(state, { focus: e.id, mode: 'focus', office: officeOf(e) }); speak(Object.values(greeting(e)).join(T('، ', '. '))); const nw = window.performance.now(); acts[e.id] = { kind: 'wave', start: nw, dur: 2100, next: nw + 9000 + Math.random() * 6000 }; }
    sync();
  },
  officeSay: (id) => { const e = emp(id); if (!e) return; if (!voiceOn) actions.officeVoice(); speak(Object.values(greeting(e)).join(T('، ', '. '))); },
  officeVoice: () => { voiceOn = !voiceOn; try { localStorage.setItem(VOICE_KEY, voiceOn ? '1' : '0'); } catch (e) {} if (!voiceOn) hush(); sync(true); },
  officeScreen: (id) => {
    if (state.mode === 'screen') state.mode = 'focus';
    else if (emp(id)) { hush(); Object.assign(state, { focus: id, mode: 'screen', arrange: false }); } else return;
    sync();
  },
  officeArrange: () => { hush(); state.arrange = !state.arrange; if (state.arrange) { clearTrips(); pendingTrip = null; } state.mode = 'room'; state.focus = ''; if (state.arrange) state.angle = 3; sync(); },
  officeRoom: (id) => { hush(); clearTrips(); pendingTrip = null; Object.assign(state, { office: id, focus: '', mode: 'room' }); sync(true); },
  officeAdd: () => {
    nameModal(T('اسم الغرفة الجديدة', 'New room name'), '', (name) => {
      const o = { id: uid(), name: name.slice(0, 30) };
      offices().push(o); save(); Object.assign(state, { office: o.id, focus: '', mode: 'room' }); render();
    });
  },
  officeEdit: (id) => editOffice(id),
  officeFull: () => toggleFull(),
  officeBrand: () => brandModal(),
  officeStyle: (id) => { co().exterior = Object.assign(exterior(), { style: id }); save(); sync(); },
  officeColor: (id) => { co().exterior = Object.assign(exterior(), { color: id }); save(); sync(); },
  officeShift: (id) => shiftModal(id),
  officeLook: (id) => lookModal(id)
};
function unfocus() {
  if (frame?.classList.contains('faux-full') && !state.focus) return toggleFull();
  if (state.mode === 'screen') return actions.officeScreen();
  if (state.focus) actions.officeFocus('');
}
function leavePage() { hush(); exitFull(); window.clearInterval(ticker); }

return { view, mount, actions, reset, beat, leave, online, unfocus, leavePage, isFull, sync: () => sync(true), place, layout, moveToOffice, roomList: () => offices().map((o, i) => ({ id: o.id, name: officeName(o, i), count: members(o.id).length })), roomCount: () => offices().length, roomFull: (id) => members(id).length >= 30, focused: () => state.focus || frame?.classList.contains('faux-full') };
};
