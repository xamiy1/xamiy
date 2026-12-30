/* XAMİY Business Pro — data, security, linking and approval logic (no DOM). */
(function () {
'use strict';

const DB_KEY = 'xamiy-business-pro-v1';
const enc = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
const uid = () => hex(crypto.getRandomValues(new Uint8Array(8)));
const num = (v) => (Number.isFinite(+v) ? +v : 0);

/* ---------- secrets ---------- */
async function derive(secret, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 120000 }, base, 256));
}
// Employee keys are stored encrypted with a key derived from the owner's security code.
async function sealKey(code, salt) {
  return crypto.subtle.importKey('raw', unhex(await derive(code, salt + ':seal')), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(text, code, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: hex(iv), data: hex(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sealKey(code, salt), enc.encode(text))) };
}
async function unseal(box, code, salt) {
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unhex(box.iv) }, await sealKey(code, salt), unhex(box.data)));
}
// "X" + 15 unambiguous characters, shown as XABC-DEFG-HJKL-MNPQ
function newAccessKey() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const raw = 'X' + Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => abc[b % abc.length]).join('');
  return raw.match(/.{4}/g).join('-');
}
const normKey = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
const validCode = (s) => typeof s === 'string' && s.length >= 9 && /[A-Z]/.test(s) && /[a-z]/.test(s) && /[^A-Za-z0-9]/.test(s) && !/\s/.test(s);
async function sha256Hex(text) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(String(text))));
}
// Cloud member login verifies this fast SHA-256 hash in Postgres (public.bp_login_with_key);
// the PBKDF2 keyHash above remains the device-local check. The access key itself is high-entropy.
async function fastKeyHash(salt, key) { return sha256Hex(String(salt || '') + ':' + normKey(key)); }
// Salt-independent fingerprint of the normalized key: lets uniqueness be checked
// across companies (whose salts differ) and enforced by a database trigger.
async function globalKeyHash(key) { return sha256Hex(normKey(key)); }
// Does this candidate key already belong to any peer employee? Peers are
// {salt, emp} pairs (the salt matters only for legacy peers without a global hash).
async function keyClashes(candidate, peers, self) {
  const g = await globalKeyHash(candidate);
  for (const peer of (peers || [])) {
    const e = peer && peer.emp;
    if (!e || e === self || (self && self.id && e.id === self.id)) continue;
    if (e.keyHashGlobal) { if (e.keyHashGlobal === g) return true; continue; }
    if (e.keyHashFast) { if (await fastKeyHash(peer.salt, candidate) === e.keyHashFast) return true; continue; }
    if (e.keyHash) { if (await derive(normKey(candidate), peer.salt) === e.keyHash) return true; }
  }
  return false;
}
// Keys are never merely "probably unique": a candidate is accepted only after it
// fails to clash with every existing key in the company and (when peers are
// supplied) in the owner's other companies. A clash discards the candidate and
// generates a fresh one, so even millions of issued keys cannot collide.
async function setEmployeeKey(company, emp, code, peers = []) {
  const allPeers = [...(company.employees || []).map((e) => ({ salt: company.salt, emp: e })), ...(peers || [])];
  for (let attempt = 0; attempt < 1000; attempt++) {
    const key = newAccessKey();
    if (await keyClashes(key, allPeers, emp)) continue;
    emp.keyHash = await derive(normKey(key), company.salt);
    emp.keyHashFast = await fastKeyHash(company.salt, key);
    emp.keyHashGlobal = await globalKeyHash(key);
    emp.sealed = await seal(key, code, company.salt);
    delete emp.noKey; // issuing a key turns a code-less employee into a coded one
    return key;
  }
  throw new Error('تعذر إنشاء مفتاح فريد / Could not generate a unique key');
}
// The copy an employee's device may hold: never the owner's code hash, never other
// employees' key material or emails. The employee keeps only their own PBKDF2 hash
// so the same-device offline login still works.
function memberSnapshot(company, employeeId) {
  const c = JSON.parse(JSON.stringify(company || {}));
  delete c.codeHash;
  c.employees = (c.employees || []).map((e) => {
    const x = { ...e };
    delete x.sealed;
    delete x.keyHashFast;
    delete x.keyHashGlobal;
    if (x.id !== employeeId) { delete x.keyHash; delete x.email; }
    return x;
  });
  return c;
}

/* ---------- storage ---------- */
function load() {
  try { const d = JSON.parse(localStorage.getItem(DB_KEY)); if (d && Array.isArray(d.companies)) return d; } catch (e) {}
  return { companies: [] };
}

/* ---------- formulas (no eval) ---------- */
function calc(expr, values) {
  const tokens = String(expr).match(/\{[^}]*\}|\d+(\.\d+)?|[-+*/()]|\S/g) || [];
  let i = 0;
  const factor = () => {
    const t = tokens[i++];
    if (t === '-') return -factor();
    if (t === '(') { const v = sum(); if (tokens[i++] !== ')') throw 0; return v; }
    if (t && t[0] === '{') return num(values(t.slice(1, -1).trim()));
    if (/^\d/.test(t || '')) return +t;
    throw 0;
  };
  const term = () => { let v = factor(); while (tokens[i] === '*' || tokens[i] === '/') { const o = tokens[i++], r = factor(); v = o === '*' ? v * r : (r ? v / r : 0); } return v; };
  const sum = () => { let v = term(); while (tokens[i] === '+' || tokens[i] === '-') { const o = tokens[i++], r = term(); v = o === '+' ? v + r : v - r; } return v; };
  try { const v = sum(); return i === tokens.length && Number.isFinite(v) ? v : null; } catch (e) { return null; }
}

/* ---------- linked values ---------- */
const allTools = (company) => company.depts.flatMap((d) => d.tools);
const toolById = (company, id) => allTools(company).find((t) => t.id === id);
const isDone = (row) => row.done !== false && !row.voided;
const doneRows = (t) => t.rows.filter(isDone);
const COMPUTED = ['formula', 'rollup', 'lookup'];

function value(company, t, row, field, depth = 0) {
  if (!field || depth > 5) return 0;
  if (field.type === 'formula') return calc(field.formula, (name) => {
    const f = t.fields.find((x) => x.k === name || x.ar === name || x.en === name);
    return f && f !== field ? value(company, t, row, f, depth + 1) : 0;
  });
  if (field.type === 'rollup') {
    const src = toolById(company, field.source);
    if (!src) return 0;
    const rows = doneRows(src).filter((r) => r.values[field.via] === row.id); // only fully signed records count
    if (!field.target) return rows.length;
    const target = src.fields.find((f) => f.k === field.target);
    return rows.reduce((s, r) => s + num(value(company, src, r, target, depth + 1)), 0);
  }
  if (field.type === 'lookup') {
    // Snapshot taken when the record was saved or signed, so later price changes do not rewrite history.
    if (row.snap && field.k in row.snap) return row.snap[field.k];
    const link = t.fields.find((f) => f.k === field.via), src = link && toolById(company, link.target);
    const other = src?.rows.find((r) => r.id === row.values[field.via]);
    return other ? value(company, src, other, src.fields.find((f) => f.k === field.target), depth + 1) : '';
  }
  return row.values[field.k];
}
function takeSnapshot(company, t, row) {
  // The fetched value is fixed when first linked; it is read again only if another record gets picked.
  const old = row.snap || {}, from = row.snapFrom || {};
  delete row.snap; delete row.snapFrom;
  const lookups = t.fields.filter((f) => f.type === 'lookup');
  if (!lookups.length) return;
  const snap = {}, source = {};
  lookups.forEach((f) => {
    source[f.k] = row.values[f.via] || '';
    snap[f.k] = f.k in old && from[f.k] === source[f.k] ? old[f.k] : value(company, t, row, f);
  });
  row.snap = snap; row.snapFrom = source;
}
const isNumeric = (company, t, f, depth = 0) => {
  if (['money', 'number', 'formula', 'rollup'].includes(f.type)) return true;
  if (f.type !== 'lookup' || depth > 5) return false;
  const link = t.fields.find((x) => x.k === f.via), src = link && toolById(company, link.target);
  const target = src?.fields.find((x) => x.k === f.target);
  return !!target && isNumeric(company, src, target, depth + 1);
};

/* ---------- approval flow ---------- */
const flowOf = (t) => t.flow || [];
const signed = (row, step) => (row.signs || []).some((s) => s.step === step.id);
const nextStep = (t, row) => (isDone(row) || row.rejected ? null : flowOf(t).find((s) => !signed(row, s)) || null);
// An empty signer list means: any employee who may add records in this tool.
const maySign = (step, empId, level) => (step.who.length ? step.who.includes(empId) : level >= 2);
const isSigner = (t, empId) => flowOf(t).some((s) => s.who.includes(empId));
// Fields not assigned to any step belong to the first one.
function stepFields(t, step) {
  const flow = flowOf(t), inputs = t.fields.filter((f) => !COMPUTED.includes(f.type));
  if (!flow.length) return inputs;
  const claimed = new Set(flow.flatMap((s) => s.fields));
  return inputs.filter((f) => step.fields.includes(f.k) || (step === flow[0] && !claimed.has(f.k)));
}
function sign(t, row, step, who, name) {
  row.signs = (row.signs || []).concat({ step: step.id, label: step.name, by: who, name, at: new Date().toISOString() });
  if (!nextStep(t, row)) row.done = true;
}
// After the owner edits the steps, records whose remaining steps were removed become final.
function settle(t) {
  t.rows.forEach((r) => { if (!isDone(r) && !r.rejected && !r.voided && !nextStep(t, r)) r.done = true; });
}

/* ---------- finance ---------- */
const OUT_NAMES = /مصاريف|مصروف|مشتريات|الشراء|رواتب|expense|purchase|payroll|salar/i;
const SKIP_NAMES = /تحصيل|collection|receipt|المقبوضات/i; // the operation itself is already counted
const IN_NAMES = /مبيع|البيع|فواتير|طلب|طلبي|حجوز|زيارات|الجلسات|تبرع|اشتراك|تسجيل|عقود|العقود|شحنات|الشحنات|صفقات|مشاريع|المشاريع|حملات|الحملات|قضايا|الملفات|المواعيد|الفعاليات|أوامر|sales|order|invoice|booking|visit|session|donation|subscription|enrol|registration|contract|shipment|deal|project|campaign|case|appointment|event|rental|deliver|job|due|engagement/i;
const TOTAL_NAMES = ['الإجمالي', 'التكلفة', 'المبلغ', 'الصافي', 'القيمة', 'total', 'cost', 'amount', 'net', 'value'];
// The money column of a tool: its total if it has one, otherwise its first amount.
function moneyField(company, t) {
  const numeric = t.fields.filter((f) => isNumeric(company, t, f));
  for (const name of TOTAL_NAMES) { const hit = numeric.find((f) => [f.ar, f.en].some((n) => String(n || '').toLowerCase() === name)); if (hit) return hit; }
  return numeric.find((f) => f.type === 'money') || null;
}
// 'in' revenue, 'out' spending, 'none'. The owner's choice (t.money) wins over the guess from the name.
function financeKind(company, t) {
  if (!moneyField(company, t)) return 'none';
  if (['in', 'out', 'none'].includes(t.money)) return t.money;
  if (/طلبات الإجازة|leave request/i.test(t.name)) return 'none';
  return SKIP_NAMES.test(t.name) ? 'none' : OUT_NAMES.test(t.name) ? 'out' : IN_NAMES.test(t.name) ? 'in' : 'none';
}
function rowDate(t, row) {
  const f = t.fields.find((x) => x.type === 'date' && row.values[x.k]);
  const d = new Date(f ? row.values[f.k] + 'T12:00:00' : row.at);
  return Number.isNaN(d.getTime()) ? new Date(row.at || 0) : d;
}
function rateToBase(company, t) { if (!t.cur || !company.cur || t.cur === company.cur) return 1; const r = num(t.rate); return r > 0 ? r : 1; }
function ledger(company) {
  return allTools(company).flatMap((t) => {
    const kind = financeKind(company, t);
    if (kind === 'none') return [];
    const f = moneyField(company, t);
    return doneRows(t).filter((r) => !r.rejected).map((r) => ({ kind, tool: t, row: r, amount: num(value(company, t, r, f)) * rateToBase(company, t), date: rowDate(t, r) }));
  });
}

/* ---------- working hours ---------- */
const minutes = (hm) => { const [h, m] = String(hm || '').split(':'); return num(h) * 60 + num(m); };
// Where `now` falls in a shift that may cross midnight.
function shiftState(shift, now = new Date()) {
  const start = minutes(shift?.start || '09:00'), end = minutes(shift?.end || '17:00');
  const t = now.getHours() * 60 + now.getMinutes();
  const length = (end - start + 1440) % 1440 || 1440, since = (t - start + 1440) % 1440;
  if (since < length) return { on: true, left: length - since, length };
  return { on: false, until: 1440 - since, length };
}

/* ---------- cross-tab sync ---------- */
// Copy `source` into `target` keeping object identity, so open forms keep pointing at live records.
function mergeInto(target, source) {
  const isObj = (v) => v !== null && typeof v === 'object';
  const take = (old, next) => (isObj(old) && isObj(next) && Array.isArray(old) === Array.isArray(next) ? mergeInto(old, next) : next);
  if (Array.isArray(target)) {
    const byId = new Map(target.filter((x) => x && x.id).map((x) => [x.id, x]));
    const next = source.map((x, i) => take(x && x.id ? byId.get(x.id) : target[i] && !target[i].id ? target[i] : undefined, x));
    target.length = 0; target.push(...next);
    return target;
  }
  const badKey = (k) => k === '__proto__' || k === 'constructor' || k === 'prototype';
  Object.keys(target).forEach((k) => { if (!badKey(k) && !(k in source)) delete target[k]; });
  Object.keys(source).forEach((k) => { if (!badKey(k)) target[k] = take(target[k], source[k]); });
  return target;
}

/* ---------- structure editing ---------- */
const uniqueName = (t, base) => { let n = base, i = 2; while (t.fields.some((f) => f.ar === n || f.en === n)) n = base + ' ' + i++; return n; };
// Fields that stop working when `keys` of tool `t` disappear (fetches, totals, formulas), found transitively.
function dependents(company, t, keys) {
  const gone = new Set(keys.map((k) => t.id + '|' + k));
  const lost = (tool, k) => gone.has(tool + '|' + k);
  let grew = true;
  while (grew) {
    grew = false;
    allTools(company).forEach((s) => s.fields.forEach((f) => {
      if (lost(s.id, f.k)) return;
      const link = f.type === 'lookup' && s.fields.find((x) => x.k === f.via);
      const broken = (f.type === 'lookup' && (lost(s.id, f.via) || (link && lost(link.target, f.target))))
        || (f.type === 'rollup' && (lost(f.source, f.via) || (f.target && lost(f.source, f.target))))
        || (f.type === 'formula' && s.fields.some((x) => lost(s.id, x.k) && [x.k, x.ar, x.en].some((n) => f.formula.includes('{' + n + '}'))));
      if (broken) { gone.add(s.id + '|' + f.k); grew = true; }
    }));
  }
  return [...gone].map((x) => { const [tool, k] = x.split('|'); return { tool, k }; });
}
// Stored values are kept so that undo can bring a field back intact.
function removeFields(company, t, keys) {
  dependents(company, t, keys).forEach(({ tool, k }) => {
    const s = toolById(company, tool);
    if (!s) return;
    s.fields = s.fields.filter((f) => f.k !== k);
    flowOf(s).forEach((step) => (step.fields = step.fields.filter((x) => x !== k)));
  });
}
function removeTools(company, ids) {
  ids.forEach((id) => {
    const t = toolById(company, id);
    if (!t) return;
    allTools(company).forEach((s) => {
      const links = s.fields.filter((f) => s.id !== id && f.type === 'link' && f.target === id).map((f) => f.k);
      if (links.length) removeFields(company, s, links);
    });
    removeFields(company, t, t.fields.map((f) => f.k));
    company.depts.forEach((d) => (d.tools = d.tools.filter((x) => x.id !== id)));
  });
  (company.employees || []).forEach((e) => ids.forEach((id) => delete e.perms[id]));
}
// Connect two tools: `from` picks a record of `to`, optionally fetching values and sending totals back.
function connect(company, from, to, opts) {
  const link = { k: 'f' + uid(), ar: uniqueName(from, opts.name || to.name), type: 'link', target: to.id };
  link.en = link.ar;
  from.fields.push(link);
  (opts.fetch || []).forEach((k) => {
    const f = to.fields.find((x) => x.k === k);
    if (!f) return;
    const name = uniqueName(from, f.ar);
    from.fields.push({ k: 'f' + uid(), ar: name, en: name, type: 'lookup', via: link.k, target: k });
  });
  const total = (label, target) => { const name = uniqueName(to, label); to.fields.push({ k: 'f' + uid(), ar: name, en: name, type: 'rollup', source: from.id, via: link.k, target }); };
  if (opts.count) total(opts.countLabel || from.name, '');
  (opts.sums || []).forEach((k) => { const f = from.fields.find((x) => x.k === k); if (f) total(f.ar + ' - ' + from.name, k); });
  return link;
}
// A queue screen needs a ticket number and a three-state status.
function ensureQueue(t, labels) {
  let status = t.fields.find((f) => f.type === 'status' && f.options.length >= 3);
  if (!status) { const n = uniqueName(t, labels.status); status = { k: 'f' + uid(), ar: n, en: n, type: 'status', options: labels.states }; t.fields.push(status); }
  if (t.fields[0]?.type !== 'number') { const n = uniqueName(t, labels.ticket); t.fields.unshift({ k: 'f' + uid(), ar: n, en: n, type: 'number' }); }
  t.view = 'queue';
}
function queueState(t) {
  const status = t.fields.find((f) => f.type === 'status' && f.options.length >= 3), ticket = t.fields[0];
  if (!status || ticket?.type !== 'number') return null;
  const [waiting, serving, done] = status.options;
  const rows = t.rows.filter(isDone).slice().sort((a, b) => num(a.values[ticket.k]) - num(b.values[ticket.k]));
  const at = (s) => rows.filter((r) => (r.values[status.k] || waiting) === s);
  return { status, ticket, waiting: at(waiting), serving: at(serving), done: at(done), states: { waiting, serving, done } };
}
// Tickets restart at 1 every day.
const nextTicket = (t, day) => t.rows.filter((r) => String(r.at).slice(0, 10) === day).reduce((m, r) => Math.max(m, num(r.values[t.fields[0].k])), 0) + 1;

window.BPCore = { moneyField, financeKind, rowDate, ledger, rateToBase, shiftState, mergeInto, DB_KEY, uid, num, derive, seal, unseal, newAccessKey, normKey, validCode, setEmployeeKey, sha256Hex, fastKeyHash, globalKeyHash, keyClashes, memberSnapshot, load, calc, allTools, toolById, isDone, doneRows, COMPUTED, value, takeSnapshot, isNumeric, flowOf, nextStep, maySign, isSigner, stepFields, sign, settle, uniqueName, dependents, removeFields, removeTools, connect, ensureQueue, queueState, nextTicket };
})();
