/* XAMİY Business Pro — XCompany 2D: the company seen through a "surveillance camera".
   Drawn with inline SVG. The figures are cartoons; only the status dot and shift times are live data. */
window.BPOffice = function (ui) {
'use strict';
const { T, esc, I, btn, modal, closeModal, data, field, select, check, save, render, pageHead, empty, C, co, COLORS } = ui;
const PRESENCE_KEY = 'xamiy-bp-presence';
const state = { company: '', tab: 'in', focus: '', box: null };
const STYLES = () => [['tower', T('برج زجاجي', 'Glass tower')], ['modern', T('مبنى عصري', 'Modern block')], ['classic', T('كلاسيكي', 'Classic')], ['factory', T('مصنع', 'Factory')], ['shop', T('متجر', 'Storefront')], ['campus', T('مجمع تقني', 'Tech campus')]];
// Colours go straight into the SVG, so anything but #rrggbb (e.g. from an edited backup file) is dropped.
const hex = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(value) ? value : fallback);
const exterior = () => ({ style: STYLES().some(([id]) => id === co().exterior?.style) ? co().exterior.style : 'tower', color: hex(co().exterior?.color, '#6c8cff') });
const staff = () => co().employees.filter((e) => e.active);
const emp = (id) => staff().find((e) => e.id === id);
const shiftOf = (e) => e?.shift || co().shift || { start: '09:00', end: '17:00' };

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
const HAIR_COLORS = ['#1f1a17', '#4a2f1d', '#8a5a2b', '#c99a52', '#8d8f96', '#7a2e1f'];
const SHIRTS = ['#4f7cff', '#8b5cf6', '#0f9d8a', '#e2557a', '#ef7d2f', '#334155', '#2f855a', '#b83280'];
const HAIRS = () => [['short', T('قصير', 'Short')], ['side', T('مفروق', 'Side part')], ['curly', T('مجعد', 'Curly')], ['long', T('طويل', 'Long')], ['bun', T('مرفوع', 'Bun')], ['hijab', T('حجاب', 'Hijab')], ['bald', T('بدون شعر', 'Bald')]];
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function look(e) {
  const h = hash(e.id);
  const base = { skin: SKINS[h % 5], hair: ['short', 'side', 'curly', 'short', 'side'][(h >>> 3) % 5], hairColor: HAIR_COLORS[(h >>> 6) % 4], shirt: SHIRTS[(h >>> 9) % 8], glasses: (h >>> 12) % 4 === 0, beard: false };
  const own = Object.assign({}, base, e.look);
  ['skin', 'hairColor', 'shirt'].forEach((k) => { own[k] = hex(own[k], base[k]); });
  if (!HAIRS().some(([id]) => id === own.hair)) own.hair = base.hair;
  return own;
}
// Head and chest in a 200 x 200 box, shared by the desk figure and the close-up.
function figure(l, detailed) {
  const hair = l.hairColor, cloth = l.shirt;
  const back = l.hair === 'long' ? `<path d="M55 78C48 40 72 22 100 22s52 18 45 56l8 66c-14 10-30 6-30 6H77s-16 4-30-6z" fill="${hair}"/>`
    : l.hair === 'hijab' ? `<path d="M50 84C46 38 72 18 100 18s54 20 50 66c-2 30 8 48 18 62-22 16-114 16-136 0 10-14 20-32 18-62z" fill="${cloth}" filter="brightness(.8)"/>` : '';
  const top = {
    short: `<path d="M62 74c-4-32 16-46 38-46s42 14 38 46c-6-16-10-22-16-24-14 8-36 8-48 2-6 6-10 12-12 22z" fill="${hair}"/>`,
    side: `<path d="M61 80c-8-38 16-54 40-54 28 0 44 20 38 54-4-20-10-30-18-34-16 14-38 18-52 14-4 6-6 12-8 20z" fill="${hair}"/>`,
    curly: `<g fill="${hair}">${[[66, 62], [72, 44], [88, 34], [106, 32], [122, 40], [133, 54], [136, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13"/>`).join('')}</g>`,
    long: `<path d="M62 78c-4-34 16-50 38-50s42 16 38 50c-8-18-18-26-30-30-10 14-28 22-46 30z" fill="${hair}"/>`,
    bun: `<circle cx="100" cy="24" r="17" fill="${hair}"/><path d="M62 76c-4-34 16-46 38-46s42 12 38 46c-8-22-20-28-38-28s-30 6-38 28z" fill="${hair}"/>`,
    hijab: `<path d="M62 86c-8-40 12-60 38-60s46 20 38 60c-2-30-16-44-38-44s-36 14-38 44z" fill="${cloth}"/><path d="M62 92c6 34 22 46 38 46s32-12 38-46c6 34-2 58-38 58s-44-24-38-58z" fill="${cloth}"/>`,
    bald: ''
  }[l.hair] || '';
  return `${back}
    <path d="M30 200c2-40 26-58 52-62h36c26 4 50 22 52 62z" fill="${cloth}"/>
    <path d="M86 108h28v34c-8 12-20 12-28 0z" fill="${l.skin}"/>
    ${detailed ? `<path d="M82 138l18 20 18-20 8 6-14 24-12-10-12 10-14-24z" fill="#fff" opacity=".92"/><circle cx="100" cy="176" r="2.6" fill="#fff" opacity=".8"/><circle cx="100" cy="190" r="2.6" fill="#fff" opacity=".8"/><rect x="126" y="168" width="20" height="12" rx="3" fill="#fff" opacity=".85"/>` : `<path d="M86 138l14 16 14-16" fill="#fff" opacity=".85"/>`}
    ${l.hair === 'hijab' ? '' : `<circle cx="62" cy="88" r="7" fill="${l.skin}"/><circle cx="138" cy="88" r="7" fill="${l.skin}"/>`}
    <ellipse cx="100" cy="82" rx="38" ry="44" fill="${l.skin}"/>
    ${top}
    <g class="blink"><ellipse cx="85" cy="84" rx="4.4" ry="5.2" fill="#26211f"/><ellipse cx="115" cy="84" rx="4.4" ry="5.2" fill="#26211f"/></g>
    <path d="M77 73q8-5 16 0M107 73q8-5 16 0" stroke="${l.hair === 'bald' ? '#5b4a40' : hair}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <path d="M100 88q-4 12 2 13" stroke="#000" stroke-opacity=".18" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    ${l.beard ? `<path d="M66 92c2 30 18 40 34 40s32-10 34-40c-8 14-16 12-22 10-8-5-16-5-24 0-6 2-14 4-22-10z" fill="${hair}"/>` : ''}
    <path d="M87 108q13 10 26 0" stroke="#8d3b3b" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    ${l.glasses ? '<g fill="none" stroke="#1d2433" stroke-width="3"><circle cx="85" cy="84" r="11"/><circle cx="115" cy="84" r="11"/><path d="M96 82h8M74 82l-10-4M126 82l10-4"/></g>' : ''}`;
}

/* ---------- office interior ---------- */
const DESK_W = 300, DESK_H = 270, WALL = 200;
const columns = () => { const n = Math.max(1, staff().length), narrow = window.innerWidth < 700; return Math.min(n < 3 ? 2 : narrow ? 2 : n < 7 ? 3 : 4, Math.max(2, n)); };
const size = () => { const cols = columns(); return { cols, w: cols * DESK_W + 100, h: WALL + Math.max(1, Math.ceil(staff().length / cols)) * DESK_H + 40 }; };
const deskAt = (i, cols) => ({ x: 50 + (i % cols) * DESK_W, y: WALL + 10 + Math.floor(i / cols) * DESK_H });
const clip = (s, n) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s);

function desk(e, i, cols) {
  const { x, y } = deskAt(i, cols), l = look(e), on = C.shiftState(shiftOf(e)).on, live = online(e.id), delay = (hash(e.id) % 20) / 10;
  return `<g class="desk ${state.focus === e.id ? 'focus' : ''} ${on ? '' : 'off'}" transform="translate(${x} ${y})" data-a="officeFocus" data-id="${e.id}" tabindex="0" role="button" aria-label="${esc(e.name)}">
    <ellipse cx="140" cy="238" rx="132" ry="17" fill="#000" opacity=".22"/>
    <rect x="86" y="44" width="92" height="118" rx="26" fill="#2b3350"/>
    <g class="breathe" style="animation-delay:-${delay}s"><g transform="translate(66 18) scale(.66)">${figure(l)}</g></g>
    <rect x="14" y="146" width="252" height="18" rx="7" fill="#b98355"/><rect x="14" y="160" width="252" height="7" fill="#8e5f3b"/>
    <rect x="30" y="166" width="12" height="70" fill="#5b3d2a"/><rect x="238" y="166" width="12" height="70" fill="#5b3d2a"/>
    <rect x="42" y="166" width="196" height="50" rx="4" fill="#7a5236"/>
    <g class="typing" style="animation-delay:-${delay}s"><ellipse cx="108" cy="147" rx="12" ry="8" fill="${l.skin}"/></g>
    <g class="typing b" style="animation-delay:-${delay}s"><ellipse cx="150" cy="147" rx="12" ry="8" fill="${l.skin}"/></g>
    <g><rect x="182" y="88" width="82" height="52" rx="6" fill="#161c2e" stroke="#596489" stroke-width="3"/><circle cx="223" cy="114" r="6" fill="${on ? 'var(--a)' : '#394058'}" class="${on ? 'glow' : ''}"/><rect x="217" y="140" width="12" height="8" fill="#596489"/><rect x="204" y="146" width="38" height="4" rx="2" fill="#596489"/></g>
    <rect x="90" y="150" width="80" height="7" rx="3" fill="#1d2338"/>
    <g transform="translate(36 126)"><rect width="18" height="20" rx="3" fill="${l.shirt}"/><path d="M18 5h4a5 5 0 010 10h-4" stroke="${l.shirt}" stroke-width="3" fill="none"/>${on ? '<path class="steam" d="M5-4q-4-7 1-13M12-4q4-7-1-13" stroke="#fff" stroke-width="2" fill="none" opacity=".5" stroke-linecap="round"/>' : ''}</g>
    <rect x="62" y="174" width="156" height="36" rx="8" fill="#f8fafc"/>
    <text x="140" y="190" class="plate">${esc(clip(e.name, 18))}</text><text x="140" y="204" class="role">${esc(clip(e.title || T('موظف', 'Employee'), 24))}</text>
    <circle cx="232" cy="60" r="9" fill="${live ? '#22c55e' : '#8b93a7'}" stroke="#fff" stroke-width="3" class="dot" data-presence="${e.id}"/>
    <g class="bubble" transform="translate(8 6)"><rect width="128" height="34" rx="14" fill="#fff"/><path d="M84 33l10 14 6-14z" fill="#fff"/><text x="64" y="22"></text></g>
  </g>`;
}
const plant = (x, y) => `<g class="prop plant" data-a="officeToy" data-id="plant" transform="translate(${x} ${y})"><g class="wiggle"><path d="M22 40C0 30 2 6 4 2c14 6 22 20 20 38zM24 40c22-12 24-32 20-38-16 6-24 22-22 38zM23 40C18 16 22 4 24 0c8 10 8 26 1 40z" fill="#2f9e66"/></g><path d="M6 38h36l-6 34H12z" fill="#c76b4a"/></g>`;
function interior() {
  const { cols, w, h } = size(), now = new Date(), night = now.getHours() < 6 || now.getHours() >= 19;
  const sky = night ? '#16213f' : '#9fd4ff';
  const windows = Array.from({ length: cols }, (_, i) => `<g transform="translate(${90 + i * DESK_W} 34)"><rect width="150" height="96" rx="8" fill="${sky}" stroke="#e7ecf7" stroke-width="7"/><path d="M75 0v96M0 48h150" stroke="#e7ecf7" stroke-width="4"/>${night ? '<circle cx="112" cy="24" r="10" fill="#f8f3c4"/>' : '<g class="cloud"><ellipse cx="40" cy="28" rx="22" ry="9" fill="#fff"/><ellipse cx="56" cy="24" rx="14" ry="10" fill="#fff"/></g>'}</g>`).join('');
  return `<svg class="scene office" id="office" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" direction="${T('rtl', 'ltr')}">
    <rect x="-3000" y="-3000" width="${w + 6000}" height="${3000 + WALL}" fill="#c9d3ea"/>
    <rect x="-3000" y="${WALL}" width="${w + 6000}" height="${h + 3000}" fill="#3a4362"/>
    <g stroke="#fff" stroke-opacity=".06" stroke-width="2">${Array.from({ length: Math.ceil((h - WALL) / 60) + 6 }, (_, i) => `<path d="M-3000 ${WALL + 30 + i * 60}H${w + 3000}"/>`).join('')}</g>
    <rect x="-3000" y="${WALL - 8}" width="${w + 6000}" height="12" fill="#8a94b4"/>
    ${windows}
    <g transform="translate(${w / 2} 164)"><circle r="24" fill="#fff" stroke="#2b3350" stroke-width="5"/><line id="hand-h" y2="-11" stroke="#2b3350" stroke-width="4" stroke-linecap="round"/><line id="hand-m" y2="-17" stroke="#2b3350" stroke-width="2.6" stroke-linecap="round"/></g>
    <text x="170" y="178" class="sign mid">${esc(clip(co().name, 22))}</text>
    ${staff().map((e, i) => desk(e, i, cols)).join('')}
    ${plant(4, WALL - 56)}${plant(w - 52, h - 90)}
    <g class="prop coffee" data-a="officeToy" data-id="coffee" transform="translate(${w - 92} ${WALL - 92})"><rect width="58" height="92" rx="9" fill="#4b5472"/><rect x="9" y="10" width="40" height="22" rx="4" fill="#141a2c"/><circle cx="18" cy="21" r="4" fill="#22c55e" class="glow"/><rect x="20" y="52" width="18" height="20" rx="3" fill="#fff"/><path class="steam" d="M26 46q-5-8 1-15M34 46q5-8-1-15" stroke="#fff" stroke-width="2.4" fill="none" opacity=".6" stroke-linecap="round"/></g>
    <g class="prop cat" data-a="officeToy" data-id="cat" transform="translate(${w - 150} ${h - 58})"><g class="hop"><ellipse cx="34" cy="30" rx="28" ry="17" fill="#e59b4f"/><circle cx="60" cy="18" r="14" fill="#e59b4f"/><path d="M50 10l2-14 10 9zM70 10l-1-14-10 9z" fill="#e59b4f"/><circle cx="56" cy="17" r="2.2" fill="#26211f"/><circle cx="66" cy="17" r="2.2" fill="#26211f"/><path class="tail" d="M8 28C-10 24-6 4 4 6" stroke="#e59b4f" stroke-width="7" fill="none" stroke-linecap="round"/></g></g>
  </svg>`;
}

/* ---------- building exterior ---------- */
function building(style, color, night) {
  const glass = night ? '#ffe08a' : '#cfe8ff';
  const pane = (x, y, w, h, i = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${night && i % 4 === 3 ? '#3b4568' : glass}"/>`;
  const grid = (x, y, cols, rows, w, h, gx, gy) => Array.from({ length: cols * rows }, (_, i) => pane(x + (i % cols) * (w + gx), y + Math.floor(i / cols) * (h + gy), w, h, i)).join('');
  const door = (x, y) => `<g class="door" data-a="officeTab" data-id="in" tabindex="0" role="button" aria-label="${T('ادخل إلى المكتب', 'Enter the office')}"><rect x="${x}" y="${y}" width="84" height="${430 - y}" rx="6" fill="#1d2640"/><path d="M${x + 42} ${y + 6}V430" stroke="#8aa0d8" stroke-width="3"/><circle cx="${x + 33}" cy="${(y + 430) / 2}" r="3.5" fill="#fff"/><circle cx="${x + 51}" cy="${(y + 430) / 2}" r="3.5" fill="#fff"/></g>`;
  const sign = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="40" rx="10" fill="#fff"/><text x="${x + w / 2}" y="${y + 27}" class="sign mid">${esc(clip(co().name, Math.floor(w / 13)))}</text>`;
  const b = {
    tower: () => `<rect x="370" y="60" width="260" height="370" rx="10" fill="${color}"/><rect x="420" y="36" width="160" height="28" rx="6" fill="${color}" opacity=".8"/><path d="M500 36V8" stroke="${color}" stroke-width="5"/><circle cx="500" cy="8" r="5" fill="#ef4444" class="blinker"/>${grid(390, 84, 4, 7, 46, 30, 12, 10)}${sign(390, 356, 220).replace('y="356"', 'y="358"')}${door(458, 400)}`,
    modern: () => `<rect x="250" y="190" width="330" height="240" rx="8" fill="#f1f4fb"/><rect x="520" y="120" width="230" height="310" rx="8" fill="${color}"/>${grid(274, 216, 4, 2, 62, 56, 14, 18)}${grid(544, 144, 3, 4, 54, 40, 10, 14)}${sign(274, 372, 200)}${door(486, 356)}`,
    classic: () => `<polygon points="240,170 500,70 760,170" fill="#e9dcc3"/><polygon points="300,160 500,88 700,160" fill="${color}" opacity=".85"/><rect x="250" y="170" width="500" height="260" fill="#f4ead7"/>${[268, 340, 412, 564, 636, 708].map((x) => `<rect x="${x}" y="232" width="24" height="186" fill="#fff"/><rect x="${x - 6}" y="224" width="36" height="10" fill="#e0cfae"/><rect x="${x - 6}" y="416" width="36" height="14" fill="#e0cfae"/>`).join('')}${grid(300, 252, 2, 3, 30, 36, 42, 16)}${grid(596, 252, 2, 3, 30, 36, 42, 16)}${sign(360, 182, 280)}${door(458, 318)}`,
    factory: () => `<rect x="700" y="90" width="40" height="190" fill="#8b5b4a"/><rect x="760" y="130" width="34" height="150" fill="#8b5b4a"/><g class="smoke" fill="#fff" opacity=".5"><circle cx="722" cy="68" r="17"/><circle cx="744" cy="44" r="12"/><circle cx="778" cy="108" r="13"/></g><path d="M220 430V250l90-50v50l90-50v50l90-50v50l90-50v50h230v180z" fill="${color}"/>${grid(248, 276, 8, 2, 46, 34, 20, 18)}${sign(590, 262, 190).replace('y="262"', 'y="380"').replace('y="289"', 'y="407"')}${door(478, 370)}`,
    shop: () => `<rect x="260" y="150" width="480" height="280" rx="8" fill="#eef1f8"/><rect x="260" y="150" width="480" height="62" rx="8" fill="${color}"/>${sign(360, 161, 280)}<g>${Array.from({ length: 10 }, (_, i) => `<path d="M${260 + i * 48} 224h48v34q-24 18-48 0z" fill="${i % 2 ? '#fff' : color}"/>`).join('')}</g><rect x="284" y="280" width="160" height="130" rx="6" fill="${glass}"/><rect x="556" y="280" width="160" height="130" rx="6" fill="${glass}"/><g fill="${color}" opacity=".75"><rect x="300" y="360" width="34" height="50" rx="4"/><rect x="346" y="338" width="34" height="72" rx="4"/><circle cx="614" cy="358" r="24"/><rect x="656" y="334" width="34" height="76" rx="4"/></g>${door(458, 290)}`,
    campus: () => `<rect x="180" y="250" width="200" height="180" rx="40" fill="#f1f4fb"/><rect x="620" y="250" width="200" height="180" rx="40" fill="#f1f4fb"/><rect x="340" y="170" width="320" height="260" rx="70" fill="${color}"/>${grid(212, 290, 3, 2, 36, 40, 16, 18)}${grid(660, 290, 3, 2, 36, 40, 16, 18)}${grid(384, 236, 5, 2, 34, 40, 16, 16)}<path d="M360 190q140-90 280 0" stroke="#fff" stroke-width="8" fill="none" opacity=".6"/>${sign(390, 176, 220)}${door(458, 350)}`
  };
  return (b[style] || b.tower)();
}
function outside() {
  const { style, color } = exterior(), hour = new Date().getHours();
  const night = hour < 6 || hour >= 19, dusk = !night && (hour >= 17 || hour < 8);
  const [a, z] = night ? ['#0b1230', '#27335f'] : dusk ? ['#6d6fb8', '#f7b58c'] : ['#6fbdf5', '#dff2ff'];
  const tree = (x) => `<g transform="translate(${x} 352)"><rect x="-6" y="40" width="12" height="40" fill="#7a5236"/><g class="wiggle"><circle cy="20" r="34" fill="#2f9e66"/><circle cx="-20" cy="34" r="22" fill="#38b277"/><circle cx="22" cy="34" r="22" fill="#26885a"/></g></g>`;
  return `<svg class="scene street" viewBox="0 0 1000 520" preserveAspectRatio="xMidYMid slice" direction="${T('rtl', 'ltr')}">
    <defs><linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${z}"/></linearGradient></defs>
    <rect width="1000" height="430" fill="url(#skyg)"/>
    ${night ? Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 137) % 1000}" cy="${(i * 53) % 230}" r="${1 + (i % 3) / 2}" fill="#fff" class="twinkle" style="animation-delay:-${i % 7}s"/>`).join('') + '<circle cx="870" cy="80" r="30" fill="#f8f3c4"/>' : '<circle cx="870" cy="80" r="36" fill="#ffd75e"/>'}
    <g class="cloud slow" opacity="${night ? 0.2 : 0.9}" fill="#fff"><ellipse cx="160" cy="90" rx="62" ry="22"/><ellipse cx="196" cy="74" rx="40" ry="26"/><ellipse cx="640" cy="56" rx="50" ry="17"/><ellipse cx="668" cy="44" rx="30" ry="20"/></g>
    ${building(style, color, night)}
    ${tree(120)}${tree(895)}
    <rect y="430" width="1000" height="30" fill="#b9bfce"/><rect y="460" width="1000" height="60" fill="#2f3548"/><path d="M0 490H1000" stroke="#fff" stroke-width="4" stroke-dasharray="34 26" opacity=".7"/>
    <g class="car"><g transform="translate(0 462)"><path d="M10 28q4-12 24-14l18-14h44l20 16q22 3 22 14v10H10z" fill="#ef4444"/><path d="M58 4h16v12H44zM78 4h14l14 12H78z" fill="#cfe8ff"/><circle cx="40" cy="40" r="10" fill="#10131f"/><circle cx="108" cy="40" r="10" fill="#10131f"/></g></g>
  </svg>`;
}

/* ---------- close-up ---------- */
function remaining(e) {
  const s = C.shiftState(shiftOf(e)), mins = s.on ? s.left : s.until;
  const h = Math.floor(mins / 60), m = mins % 60;
  const text = [h ? T(`${h} ساعة`, `${h} h`) : '', m || !h ? T(`${m} دقيقة`, `${m} min`) : ''].filter(Boolean).join(T(' و', ' '));
  return s.on ? { label: T('متبقٍ على انتهاء الدوام', 'Time left in the shift'), text, done: Math.round((1 - s.left / s.length) * 100) }
    : { label: T('خارج الدوام، يبدأ بعد', 'Off shift, starts in'), text, done: 0 };
}
function closeup() {
  const e = emp(state.focus);
  if (!e) return '';
  const r = remaining(e), shift = shiftOf(e);
  return `<aside class="panel closeup" aria-label="${esc(e.name)}">
    <div class="portrait"><svg viewBox="0 0 200 200" role="img" aria-label="${esc(e.name)}"><circle cx="100" cy="100" r="96" fill="var(--a)" opacity=".18"/><g class="breathe">${figure(look(e), true)}</g></svg></div>
    <h2>${esc(e.name)}</h2><p class="job">${esc(e.title || T('موظف', 'Employee'))}</p>
    <p class="presence ${online(e.id) ? 'on' : ''}" data-presence-text="${e.id}">${online(e.id) ? T('متصل بالنظام الآن', 'Signed in now') : T('غير متصل في هذا المتصفح', 'Not signed in on this browser')}</p>
    <div class="shiftbox"><span id="shift-label">${r.label}</span><strong id="shift-left">${r.text}</strong><div class="meter"><i id="shift-bar" style="width:${r.done}%"></i></div><small dir="ltr">${esc(shift.start)} - ${esc(shift.end)}</small></div>
    <div class="actions center">${btn(I('mail', 17) + T('أرسل رسالة', 'Send message'), 'msgNew', e.id, 'primary')}${btn(T('شكل المجسم', 'Character'), 'officeLook', e.id)}${btn(T('دوامه', 'Shift'), 'officeShift', e.id)}${btn(T('رجوع للكاميرا', 'Back to camera'), 'officeFocus', '')}</div>
  </aside>`;
}

/* ---------- screen ---------- */
function view() {
  if (state.company !== co().id) Object.assign(state, { company: co().id, tab: 'in', focus: '', box: null });
  if (!emp(state.focus)) { if (state.focus) state.box = null; state.focus = ''; }
  const inside = state.tab === 'in', ex = exterior();
  const tabs = `<div class="actions chips">${[['in', T('داخل المكتب', 'Inside')], ['out', T('الشركة من الخارج', 'Outside')]].map(([id, text]) => btn(text, 'officeTab', id, 'chipbtn ' + (state.tab === id ? 'on' : ''))).join('')}</div>`;
  const designer = `<section class="panel designer"><h3>${T('شكل الشركة من الخارج', 'Building style')}</h3><div class="actions">${STYLES().map(([id, text]) => btn(text, 'officeStyle', id, 'chipbtn ' + (ex.style === id ? 'on' : ''))).join('')}</div>
    <div class="actions">${COLORS.map((c) => `<button type="button" class="swatch ${ex.color === c ? 'on' : ''}" style="background:${c}" data-a="officeColor" data-id="${c}" aria-label="${c}"></button>`).join('')}</div></section>`;
  const camera = (scene) => `<div class="cctv">${scene}<span class="rec"><i></i>REC</span><span class="camid">${inside ? (state.focus ? 'CAM 02' : 'CAM 01') : 'CAM 00'}</span><span class="camtime" dir="ltr" id="camtime"></span><span class="scan"></span></div>`;
  const body = !inside ? camera(outside()) + designer
    : !staff().length ? empty('users', T('لا يوجد موظفون نشطون بعد.', 'No active employees yet.'), btn(T('إضافة موظف', 'Add employee'), 'go', 'staff', 'primary'))
      : `<div class="stage ${state.focus ? 'zoomed' : ''}">${camera(interior())}${closeup()}</div><p class="hint">${T('اضغط على أي موظف لتقترب الكاميرا منه. النقطة الخضراء تعني أنه متصل الآن. المجسمات وحركاتها رسوم للمرح.', 'Tap an employee to move the camera closer. A green dot means signed in now. The figures and their movements are cartoons for fun.')}</p>`;
  return pageHead('XCompany 2D', T('شركتك كأنك تراها من كاميرا المراقبة.', 'Your company as seen from a surveillance camera.'), btn(I('sliders', 17) + T('ساعات الدوام', 'Working hours'), 'officeShift', '')) + tabs + body;
}

/* ---------- camera movement ---------- */
function target() {
  const { cols, w, h } = size(), i = staff().findIndex((e) => e.id === state.focus);
  if (i < 0) return [0, 0, w, h];
  const p = deskAt(i, cols);
  return [p.x - 12, p.y - 14, 304, 266];
}
let frame = 0;
function fly(svg, to) {
  cancelAnimationFrame(frame);
  const from = state.box || svg.getAttribute('viewBox').split(' ').map(Number);
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const set = (box) => { state.box = box; svg.setAttribute('viewBox', box.join(' ')); };
  if (still || from.every((v, i) => Math.abs(v - to[i]) < 1)) return set(to);
  set(from);
  let start = null;
  const step = (now) => {
    if (!svg.isConnected) return;
    start ??= now;
    const t = Math.min(1, (now - start) / 1200), k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    set(from.map((v, i) => v + (to[i] - v) * k));
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

/* ---------- live details ---------- */
const BUBBLES = () => [T('صباح النشاط', 'Lively day'), T('أنجزت المهمة', 'Task done'), T('وقت القهوة', 'Coffee time'), T('فكرة جديدة', 'New idea'), T('فريق رائع', 'Great team'), T('على الموعد', 'On schedule'), T('لحظة واحدة', 'One moment'), T('هيا بنا', 'Let’s go')];
let ticker = 0, ticks = 0;
function bubble(desk, text) {
  const b = desk?.querySelector('.bubble');
  if (!b) return;
  b.querySelector('text').textContent = text;
  b.classList.add('show');
  clearTimeout(b.timer);
  b.timer = setTimeout(() => b.classList.remove('show'), 2600);
}
function live(root) {
  const now = new Date();
  const clock = root.querySelector('#camtime');
  if (clock) clock.textContent = now.toLocaleDateString('en-CA') + '  ' + now.toLocaleTimeString('en-GB');
  root.querySelector('#hand-h')?.setAttribute('transform', `rotate(${(now.getHours() % 12) * 30 + now.getMinutes() / 2})`);
  root.querySelector('#hand-m')?.setAttribute('transform', `rotate(${now.getMinutes() * 6})`);
  root.querySelectorAll('[data-presence]').forEach((d) => d.setAttribute('fill', online(d.dataset.presence) ? '#22c55e' : '#8b93a7'));
  const e = emp(state.focus);
  if (!e) return;
  const r = remaining(e), set = (id, v) => { const el = root.querySelector(id); if (el) el.textContent = v; };
  set('#shift-label', r.label); set('#shift-left', r.text);
  const barEl = root.querySelector('#shift-bar'); if (barEl) barEl.style.width = r.done + '%';
  const p = root.querySelector('[data-presence-text]');
  if (p) { p.classList.toggle('on', online(e.id)); p.textContent = online(e.id) ? T('متصل بالنظام الآن', 'Signed in now') : T('غير متصل في هذا المتصفح', 'Not signed in on this browser'); }
}
function mount(root) {
  clearInterval(ticker);
  const holder = root.querySelector('.cctv');
  if (!holder) return;
  const svg = holder.querySelector('#office');
  if (svg) {
    fly(svg, target());
    if (state.focus) bubble(svg.querySelector('.desk.focus'), T('أهلاً يا مدير', 'Hello, boss'));
    svg.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.a) { e.preventDefault(); actions[e.target.dataset.a]?.(e.target.dataset.id, e.target); } });
  }
  live(root);
  ticker = setInterval(() => {
    if (!holder.isConnected) return clearInterval(ticker);
    live(root);
    if (svg && !state.focus && ++ticks % 4 === 0) {
      const desks = [...svg.querySelectorAll('.desk:not(.off)')], lines = BUBBLES();
      bubble(desks[Math.floor(Math.random() * desks.length)], lines[Math.floor(Math.random() * lines.length)]);
    }
  }, 1000);
}

/* ---------- forms ---------- */
function shiftModal(id) {
  const e = id ? emp(id) : null, s = shiftOf(e);
  modal(e ? T('دوام', 'Shift') + ' — ' + esc(e.name) : T('ساعات دوام الشركة', 'Company working hours'),
    field(T('بداية الدوام', 'Starts'), 'start', 'type="time" required', s.start) + field(T('نهاية الدوام', 'Ends'), 'end', 'type="time" required', s.end)
    + (e ? check(T('يتبع دوام الشركة', 'Follow company hours'), 'company', !e.shift) : ''), (form) => {
      const d = data(form);
      if (e && d.company) delete e.shift;
      else if (e) e.shift = { start: d.start, end: d.end };
      else co().shift = { start: d.start, end: d.end };
      save(); closeModal(); render();
    });
}
function lookModal(id) {
  const e = emp(id);
  if (!e) return;
  const l = look(e), colors = (list, name) => list.map((c, i) => [c, `${name} ${i + 1}`]);
  modal(T('شكل المجسم', 'Character') + ' — ' + esc(e.name),
    select(T('الشعر أو الغطاء', 'Hair or cover'), 'hair', HAIRS(), l.hair) + select(T('لون البشرة', 'Skin tone'), 'skin', colors(SKINS, T('درجة', 'Tone')), l.skin)
    + select(T('لون الشعر', 'Hair color'), 'hairColor', colors(HAIR_COLORS, T('لون', 'Color')), l.hairColor) + select(T('لون الملابس', 'Clothes color'), 'shirt', colors(SHIRTS, T('لون', 'Color')), l.shirt)
    + check(T('نظارة', 'Glasses'), 'glasses', l.glasses) + check(T('لحية', 'Beard'), 'beard', l.beard)
    + `<div class="wide portrait small"><svg id="look-preview" viewBox="0 0 200 200">${figure(l, true)}</svg></div>`, (form) => {
      const d = data(form);
      e.look = { hair: d.hair, skin: d.skin, hairColor: d.hairColor, shirt: d.shirt, glasses: !!d.glasses, beard: !!d.beard };
      save(); closeModal(); render();
    });
  const form = document.querySelector('#bp-dlg form');
  form?.addEventListener('change', () => { const d = data(form); form.querySelector('#look-preview').innerHTML = figure(Object.assign({}, d, { glasses: !!d.glasses, beard: !!d.beard }), true); });
}

const actions = {
  officeTab: (id) => { state.tab = id === 'out' ? 'out' : 'in'; state.focus = ''; state.box = null; render(); },
  officeFocus: (id) => {
    const svg = document.getElementById('office'), now = svg?.getAttribute('viewBox').split(' ').map(Number);
    state.focus = id && emp(id) && state.focus !== id ? id : '';
    state.box = now || state.box;
    render();
  },
  officeStyle: (id) => { co().exterior = Object.assign(exterior(), { style: id }); save(); render(); },
  officeColor: (id) => { co().exterior = Object.assign(exterior(), { color: id }); save(); render(); },
  officeShift: (id) => shiftModal(id),
  officeLook: (id) => lookModal(id),
  officeToy: (id, el) => { const g = el.closest?.('[data-a]') || el; g.classList.remove('play'); void g.getBoundingClientRect(); g.classList.add('play'); }
};
// Opening the section again starts from the wide camera.
const reset = () => Object.assign(state, { tab: 'in', focus: '', box: null });
return { view, mount, actions, reset, beat, leave, online, focused: () => state.focus, unfocus: () => actions.officeFocus('') };
};
