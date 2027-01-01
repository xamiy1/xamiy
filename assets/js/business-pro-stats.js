/* XAMİY Business Pro — owner statistics: revenue, spending, profit and activity charts. */
window.BPStats = function (ui) {
'use strict';
const { T, L, esc, I, btn, modal, closeModal, data, select, save, render, pageHead, fmt, C, co, allTools, plain, COLORS } = ui;
const PERIODS = () => [['1', T('هذا الشهر', 'This month')], ['6', T('6 أشهر', '6 months')], ['12', T('12 شهراً', '12 months')], ['0', T('الكل', 'All time')]];
const state = { period: '6', demo: false, rpt: 'pl', from: '', to: '', acctKind: 'client', acctParty: '' };
/* v99: the chosen period survives reloads (persisted filter). */
const STAT_KEY = 'xamiy-bp-stat-filter-v1';
try { const _sf = JSON.parse(localStorage.getItem(STAT_KEY) || 'null'); if (_sf && ['1', '6', '12', '0'].includes(String(_sf.period))) state.period = String(_sf.period); if (_sf && _sf.rpt) state.rpt = _sf.rpt; } catch (e) {}
const saveStatFilter = () => { try { localStorage.setItem(STAT_KEY, JSON.stringify({ period: state.period, rpt: state.rpt })); } catch (e) {} };
const CURRS = ['USD', 'EUR', 'GBP', 'SAR', 'AED', 'QAR', 'KWD', 'EGP', 'TRY', 'JOD', 'IQD', 'SYP', 'LBP', 'LYD', 'MAD', 'TND', 'DZD', 'OMR', 'BHD'];

/* ---------- data ---------- */
const monthKey = (d) => d.getFullYear() * 12 + d.getMonth();
const monthName = (key) => new Date(Math.floor(key / 12), key % 12, 1).toLocaleDateString(T('ar-EG-u-nu-latn', 'en-GB'), { month: 'short' });
const since = () => (state.period === '0' ? -Infinity : monthKey(new Date()) - Number(state.period) + 1);
const inPeriod = (date) => { const k = monthKey(date); return k >= since() && k <= monthKey(new Date()); };
const group = (items, label, amount) => {
  const out = new Map();
  items.forEach((x) => { const k = label(x); if (k) out.set(k, (out.get(k) || 0) + (amount(x) || 0)); });
  return [...out].map(([label, v]) => ({ label, v })).sort((a, b) => b.v - a.v);
};
// Keep charts readable: the largest entries, the rest folded into "other".
const top = (rows, n = 6) => (rows.length <= n ? rows : [...rows.slice(0, n - 1), { label: T('أخرى', 'Other'), v: rows.slice(n - 1).reduce((s, r) => s + r.v, 0) }]);

// The record picked by the first link field that does (people) or does not (items) look like a person list.
const PEOPLE = /عملاء|زبائن|مرضى|طلاب|متدرب|نزلاء|مسافر|مشترك|متبرع|مراجع|أعضاء|موكل|تجار|مشترون|مستأجر|مرسل|أصحاب|أطفال|الجهات|client|customer|patient|student|trainee|guest|traveller|member|donor|visitor|shopper|buyer|renter|shipper|merchant|owner|children|learner|distributor|site/i;
function picked(entry, people) {
  const f = entry.tool.fields.find((x) => {
    if (x.type !== 'link') return false;
    const target = allTools().find((t) => t.id === x.target);
    return target && PEOPLE.test(target.name) === people;
  });
  return f && entry.row.values[f.k] ? plain(entry.tool, entry.row, f) : '';
}

function real() {
  const company = co(), ledger = C.ledger(company).filter((x) => inPeriod(x.date));
  const rows = allTools().flatMap((t) => t.rows.map((r) => ({ t, r }))).filter((x) => inPeriod(C.rowDate(x.t, x.r)));
  const income = ledger.filter((x) => x.kind === 'in'), spending = ledger.filter((x) => x.kind === 'out');
  const sum = (list) => list.reduce((s, x) => s + (x.amount || 0), 0);
  const first = state.period === '0' ? Math.min(monthKey(new Date()) - 5, ...ledger.map((x) => monthKey(x.date))) : monthKey(new Date()) - Math.max(5, Number(state.period) - 1);
  const months = [];
  for (let k = Math.max(first, monthKey(new Date()) - 23); k <= monthKey(new Date()); k++) {
    const of = (list) => list.filter((x) => monthKey(x.date) === k);
    months.push({ label: monthName(k), in: sum(of(income)), out: sum(of(spending)), count: rows.filter((x) => monthKey(C.rowDate(x.t, x.r)) === k).length });
  }
  const signs = allTools().flatMap((t) => t.rows.flatMap((r) => r.signs || [])).filter((s) => inPeriod(new Date(s.at)));
  return {
    income: sum(income), spending: sum(spending), operations: income.length + spending.length, rateMissing: ledger.filter((x) => x.rateMissing).length, sales: income.length, months,
    incomeBy: group(income, (x) => x.tool.name, (x) => x.amount),
    spendingBy: group(spending, (x) => x.tool.name, (x) => x.amount),
    items: group(income, (x) => picked(x, false), (x) => x.amount),
    clients: group(income, (x) => picked(x, true), (x) => x.amount),
    status: [
      { label: T('معتمد', 'Approved'), v: rows.filter((x) => C.isDone(x.r) && !x.r.rejected).length, color: '#22c55e' },
      { label: T('بانتظار التوقيع', 'Waiting'), v: rows.filter((x) => !C.isDone(x.r) && !x.r.rejected).length, color: '#eab308' },
      { label: T('مرفوض', 'Rejected'), v: rows.filter((x) => x.r.rejected).length, color: '#ef4444' }],
    departments: company.depts.map((d) => ({ label: d.name, v: rows.filter((x) => d.tools.includes(x.t)).length })),
    titles: group(company.employees.filter((e) => e.active), (e) => e.title || T('بدون مسمى', 'No title'), () => 1),
    signers: group(signs, (s) => s.name, () => 1),
    messages: ui.messageSummary(),
    payroll: (() => { const list = company.employees.filter((x) => x.active && C.num(x.salary) > 0); return { total: list.reduce((a2, x) => a2 + C.num(x.salary), 0), byTitle: group(list, (x) => x.title || T('بدون مسمى', 'No title'), (x) => C.num(x.salary)), top: list.map((x) => ({ label: x.name, v: C.num(x.salary) })).sort((a2, b2) => b2.v - a2.v).slice(0, 8) }; })(),
    hasStock: allTools().some((t) => t.stockQty),
    stockAlerts: allTools().filter((t) => t.stockQty).flatMap((t) => { const qf = t.fields.find((f) => f.k === t.stockQty); if (!qf) return []; return t.rows.filter((r) => !r.voided && !r.rejected && C.num(C.value(company, t, r, qf)) <= C.num(t.lowAt)).map((r) => ({ label: plain(t, r, t.fields[0]) || t.name, tool: t.name, qty: plain(t, r, qf) })); }),
    expiryAlerts: (() => { const pad = (n) => String(n).padStart(2, '0'); const td = new Date().getFullYear() + '-' + pad(new Date().getMonth() + 1) + '-' + pad(new Date().getDate()); const out = []; allTools().filter((t) => t.stockQty).forEach((t) => (t.rows || []).forEach((r) => (r.batches || []).forEach((b) => { const dd = C.daysBetween ? C.daysBetween(td, b.exp) : null; if (dd != null && dd >= 0 && dd <= 30 && C.num(b.qty) > 0) out.push({ label: (plain(t, r, t.fields[0]) || t.name) + ' · ' + (b.code || ''), tool: t.name, qty: b.exp + ' (' + dd + ')' }); }))); return out.sort((a, b) => a.qty < b.qty ? -1 : 1); })(),
    crm: (() => {
      const deals = allTools().filter((t) => t.fields.some((f) => /احتمالية|probability/i.test((f.ar || '') + ' ' + (f.en || ''))));
      if (!deals.length) return null;
      const terminal = /فاز|خسر|won|lost/i;
      const nowD = new Date(), nowM = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0');
      let openN = 0, weighted = 0, closeMonth = 0;
      const stages = [];
      deals.forEach((t) => {
        const sf = t.fields.find((f) => f.type === 'status');
        const vf = C.moneyField(company, t);
        const pf = t.fields.find((f) => /احتمالية|probability/i.test((f.ar || '') + ' ' + (f.en || '')));
        const df = t.fields.find((f) => f.type === 'date' && /إغلاق|close/i.test((f.ar || '') + ' ' + (f.en || '')));
        const m = new Map();
        t.rows.filter((r) => C.isDone(r) && !r.voided && !r.rejected).forEach((r) => {
          const st = sf ? String(r.values[sf.k] || '') : '';
          const val = vf ? C.num(C.value(company, t, r, vf)) : 0;
          const pr = pf ? Math.min(100, Math.max(0, C.num(C.value(company, t, r, pf)))) : 100;
          const exp = Math.round(val * pr) / 100;
          m.set(st, (m.get(st) || 0) + exp);
          if (!terminal.test(st)) { openN++; weighted += exp; if (df && String(r.values[df.k] || '').slice(0, 7) === nowM) closeMonth += exp; }
        });
        m.forEach((v, k) => stages.push({ label: k || t.name, v }));
      });
      return stages.length ? { stages: stages.sort((a, b) => b.v - a.v), openN, weighted: Math.round(weighted * 100) / 100, closeMonth: Math.round(closeMonth * 100) / 100 } : null;
    })(),
    records: rows.length, employees: company.employees.filter((e) => e.active).length, departmentsCount: company.depts.length, tools: allTools().length
  };
}
// Fixed illustrative numbers; never stored and always labelled on screen.
function sample() {
  const now = monthKey(new Date()), inc = [42000, 47500, 45200, 53800, 58100, 64900], out = [31000, 33800, 36400, 35100, 39700, 41200];
  const list = (names, values) => names.map((label, i) => ({ label, v: values[i] }));
  const income = inc.reduce((a, b) => a + b), spending = out.reduce((a, b) => a + b);
  return {
    income, spending, operations: 486, sales: 342, records: 518, employees: 9, departmentsCount: 4, tools: 13,
    months: inc.map((v, i) => ({ label: monthName(now - 5 + i), in: v, out: out[i], count: 64 + i * 9 })),
    incomeBy: list([T('فواتير البيع', 'Sales invoices'), T('الطلبات الإلكترونية', 'Online orders'), T('العقود', 'Contracts')], [198000, 74500, 39000]),
    spendingBy: list([T('المشتريات', 'Purchases'), T('الرواتب', 'Payroll'), T('المصاريف', 'Expenses')], [118000, 71000, 28200]),
    items: list([T('صنف أ', 'Item A'), T('صنف ب', 'Item B'), T('صنف ج', 'Item C'), T('صنف د', 'Item D')], [96000, 81500, 67000, 33000]),
    clients: list([T('عميل 1', 'Client 1'), T('عميل 2', 'Client 2'), T('عميل 3', 'Client 3'), T('عميل 4', 'Client 4')], [58000, 44000, 31500, 22000]),
    status: [{ label: T('معتمد', 'Approved'), v: 486, color: '#22c55e' }, { label: T('بانتظار التوقيع', 'Waiting'), v: 24, color: '#eab308' }, { label: T('مرفوض', 'Rejected'), v: 8, color: '#ef4444' }],
    departments: list([T('المبيعات', 'Sales'), T('المالية', 'Finance'), T('التشغيل', 'Operations'), T('الإدارة', 'Management')], [252, 118, 104, 44]),
    titles: list([T('مبيعات', 'Sales'), T('محاسبة', 'Accounting'), T('مخزن', 'Warehouse'), T('إدارة', 'Management')], [4, 2, 2, 1]),
    signers: list([T('مدير المبيعات', 'Sales manager'), T('المحاسب', 'Accountant')], [342, 318]),
    messages: list([T('مؤكدة', 'Confirmed'), T('مقروءة', 'Seen'), T('لم تُقرأ', 'Unread')], [14, 9, 3]),
    payroll: { total: 52000, byTitle: list([T('مبيعات', 'Sales'), T('محاسبة', 'Accounting'), T('مخزن', 'Warehouse')], [26000, 16000, 10000]), top: list([T('موظف ١', 'Employee 1'), T('موظف ٢', 'Employee 2'), T('موظف ٣', 'Employee 3')], [12000, 9500, 8000]) },
    hasStock: true,
    expiryAlerts: [{ label: T('خضار', 'Vegetables') + ' · B-12', tool: T('الأصناف', 'Items'), qty: '2027-01-05 (12)' }],
    crm: { stages: [{ label: T('تفاوض', 'Negotiation'), v: 18400 }, { label: T('عرض مقدم', 'Proposal sent'), v: 9200 }, { label: T('جديد', 'New'), v: 4300 }], openN: 7, weighted: 31900, closeMonth: 6400 },
    stockAlerts: [{ label: T('صنف ب', 'Item B'), tool: T('المنتجات', 'Products'), qty: '3' }, { label: T('صنف د', 'Item D'), tool: T('المنتجات', 'Products'), qty: '0' }]
  };
}

/* ---------- charts ---------- */
const colorAt = (r, i) => r.color || (i ? COLORS[i % COLORS.length] : 'var(--a)');
const none = () => `<p class="muted nodata">${T('لا توجد بيانات في هذه الفترة', 'No data in this period')}</p>`;
function donut(rows, center = '') {
  const total = rows.reduce((s, r) => s + Math.max(0, r.v), 0);
  if (!total) return none();
  let offset = 25;
  const arcs = rows.map((r, i) => {
    const p = Math.max(0, r.v) / total * 100, arc = `<circle cx="21" cy="21" r="15.9" fill="none" stroke="${colorAt(r, i)}" stroke-width="6" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="${offset}"><title>${esc(r.label)}: ${fmt(r.v)}</title></circle>`;
    offset -= p; return arc;
  }).join('');
  return `<div class="donut big-donut"><div class="ringbox"><svg viewBox="0 0 42 42" role="img">${arcs}</svg><b>${center || fmt(total)}</b></div><ul>${rows.map((r, i) => `<li><i style="background:${colorAt(r, i)}"></i>${esc(r.label)}<b>${fmt(r.v)}<small>${Math.round(Math.max(0, r.v) / total * 100)}%</small></b></li>`).join('')}</ul></div>`;
}
// Vertical bars; several series side by side. Negative values hang below the zero line.
function bars(rows, series) {
  const values = rows.flatMap((r) => series.map((s) => r[s.key]));
  if (!values.some((v) => v)) return none();
  const W = 640, H = 250, max = Math.max(0, ...values), min = Math.min(0, ...values), span = max - min || 1;
  const y = (v) => 24 + (max - v) / span * 190, step = W / rows.length, width = Math.min(36, step * 0.74 / series.length);
  const short = (v) => (Math.abs(v) >= 1000 ? fmt(Math.round(v / 100) / 10) + 'K' : fmt(v));
  const marks = rows.map((r, i) => series.map((s, j) => {
    const v = r[s.key], x = step * (i + 0.5) - width * series.length / 2 + width * j;
    const h = Math.abs(y(v) - y(0)), top = v >= 0 ? y(v) : y(0);
    return `<rect class="bar-v" x="${x + 1}" y="${top}" width="${width - 2}" height="${h}" rx="4" fill="${v < 0 ? '#ef4444' : s.color}"><title>${esc(r.label)} ${esc(s.label || '')}: ${fmt(v)}</title></rect>`
      + (v && rows.length * series.length <= 14 ? `<text class="v" x="${x + width / 2}" y="${v >= 0 ? top - 5 : top + h + 11}">${short(v)}</text>` : '');
  }).join('') + (rows.length <= 14 || i % 2 === 0 ? `<text x="${step * (i + 0.5)}" y="${H - 6}">${esc(String(r.label).slice(0, 11))}</text>` : '')).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img"><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="zero"/>${marks}</svg>`
    + (series.length > 1 ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('')}</div>` : '');
}
const one = (rows) => bars(rows.map((r) => ({ label: r.label, v: r.v })), [{ key: 'v', color: 'var(--a)' }]);
/* v99: a panel whose chart has no data renders nothing at all — the page
   notice already says there is no data, so ten empty "no data" boxes are noise. */
const panel = (title, body, wide) => (!body || body.startsWith('<p class="muted nodata"')) ? '' : `<article class="panel stat ${wide ? 'wide' : ''}"><h3>${title}</h3>${body}</article>`;
const kpi = (label, value, tone = '', note = '') => `<article class="panel kpi ${tone}"><span>${label}</span><strong>${value}</strong>${note ? `<small>${note}</small>` : ''}</article>`;
const margin = (d) => (d.income ? Math.round((d.income - d.spending) / d.income * 100) + '%' : '—');

/* ---------- v93: financial statements (income statement, account statement, aging, VAT) ---------- */
const PARTY = /عملاء|زبائن|مرضى|طلاب|متدرب|نزلاء|مسافر|مشترك|متبرع|مراجع|أعضاء|موكل|تجار|مشترون|مورد|مستأجر|مرسل|أصحاب|جهات|client|customer|patient|student|supplier|vendor|merchant|buyer|renter|shipper|distributor|partner/i;
const isPartyTool = (t) => !!t && PARTY.test(t.name);
function partyName(entry) {
  const f = entry.tool.fields.find((x) => x.type === 'link' && isPartyTool(allTools().find((t) => t.id === x.target)));
  if (f && entry.row.values[f.k]) return plain(entry.tool, entry.row, f);
  const g = entry.tool.fields.find((x) => x.type === 'link');
  return g && entry.row.values[g.k] ? plain(entry.tool, entry.row, g) : '';
}
const pad2 = (n) => String(n).padStart(2, '0');
const isoOf = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
function dISO(v) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
function stmtRange() {
  const now = new Date();
  let a = dISO(state.from) || new Date(now.getFullYear(), now.getMonth(), 1);
  let b = dISO(state.to) || new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (b < a) { const tmp = a; a = b; b = tmp; }
  b = new Date(b.getFullYear(), b.getMonth(), b.getDate(), 23, 59, 59, 999);
  return { a, b };
}
const inRange = (x, a, b) => x.date >= a && x.date <= b;
const chgStr = (cur, prev) => !prev ? '—' : ((cur - prev) >= 0 ? '+' : '') + Math.round((cur - prev) / Math.abs(prev) * 100) + '%';
function plReport() {
  const { a, b } = stmtRange();
  const len = b - a, pa = new Date(a.getTime() - len - 864e5), pb = new Date(a.getTime() - 864e5);
  const led = C.ledger(co());
  const agg = (x, y) => {
    const cur = led.filter((e) => inRange(e, x, y));
    const g = (kind) => group(cur.filter((e) => e.kind === kind), (e) => e.tool.name, (e) => e.amount);
    const sum = (l) => l.reduce((s2, r) => s2 + r.v, 0);
    const inc = g('in'), sp = g('out');
    return { inc, sp, ti: sum(inc), ts: sum(sp), net: sum(inc) - sum(sp) };
  };
  const cur = agg(a, b), prev = agg(pa, pb);
  const missN = led.filter((e) => e.rateMissing && inRange(e, a, b)).length;
  const rows = [];
  const sec = (list, pList) => {
    const pm = Object.fromEntries(pList.map((r) => [r.label, r.v]));
    const seen = new Set();
    list.forEach((r) => { rows.push({ c: [r.label, r.v, pm[r.label] || 0, chgStr(r.v, pm[r.label] || 0)], num: [1, 2] }); seen.add(r.label); });
    pList.forEach((r) => { if (!seen.has(r.label)) rows.push({ c: [r.label, 0, r.v, chgStr(0, r.v)], num: [1, 2] }); });
  };
  rows.push({ c: [T('الإيرادات', 'Revenue'), '', '', ''], num: [] });
  sec(cur.inc, prev.inc);
  rows.push({ c: [T('إجمالي الإيرادات', 'Total revenue'), cur.ti, prev.ti, chgStr(cur.ti, prev.ti)], num: [1, 2] });
  rows.push({ c: [T('المصروفات', 'Expenses'), '', '', ''], num: [] });
  sec(cur.sp, prev.sp);
  rows.push({ c: [T('إجمالي المصروفات', 'Total expenses'), cur.ts, prev.ts, chgStr(cur.ts, prev.ts)], num: [1, 2] });
  return { title: T('قائمة الأرباح والخسائر', 'Profit and loss statement'), heads: [T('البند', 'Item'), T('الفترة الحالية', 'Current period'), T('الفترة السابقة', 'Previous period'), T('التغير', 'Change')], rows, tots: { c: [T('صافي الربح', 'Net profit'), cur.net, prev.net, chgStr(cur.net, prev.net)], num: [1, 2] }, note: T('الفترة السابقة بنفس طول الفترة الحالية مباشرة قبلها.', 'The previous period is the same length, immediately before.') + (missN ? ' ' + T('استُبعد ' + missN + ' سجل من الفترة الحالية لغياب سعر الصرف.', missN + ' records were excluded from the current period for missing exchange rates.') : '') };
}
function partyList(kind) {
  const names = new Set();
  C.ledger(co()).forEach((x) => { const p = partyName(x); if (p) names.add(p); });
  return [...names].sort();
}
function acctReport() {
  const kind = state.acctKind === 'supplier' ? 'supplier' : 'client';
  const parties = partyList(kind);
  if (!state.acctParty || !parties.includes(state.acctParty)) state.acctParty = parties[0] || '';
  const p = state.acctParty;
  const entries = C.ledger(co()).filter((x) => partyName(x) === p).sort((x, y) => x.date - y.date);
  let bal = 0;
  const rows = entries.map((x) => {
    const isIn = x.kind === 'in';
    const debit = kind === 'client' ? (isIn ? x.amount || 0 : 0) : (isIn ? x.amount || 0 : 0);
    const credit = kind === 'client' ? (isIn ? 0 : x.amount || 0) : (isIn ? x.amount || 0 : 0);
    bal += kind === 'client' ? debit - credit : credit - debit;
    const label = plain(x.tool, x.row, x.tool.fields[0]) || x.tool.name;
    return { c: [isoOf(x.date), `${label} · ${x.tool.name}`, debit || '', credit || '', bal], num: [2, 3, 4] };
  });
  const missN = entries.filter((x) => x.rateMissing).length;
  const totD = rows.reduce((s2, r) => s2 + (r.c[2] || 0), 0), totC = rows.reduce((s2, r) => s2 + (r.c[3] || 0), 0);
  return { title: T('كشف حساب', 'Statement of account') + ' — ' + (kind === 'client' ? T('عميل', 'Client') : T('مورد', 'Supplier')) + ': ' + p, heads: [T('التاريخ', 'Date'), T('البيان', 'Description'), T('مدين', 'Debit'), T('دائن', 'Credit'), T('الرصيد', 'Balance')], rows, tots: { c: [T('الإجمالي', 'Totals'), '', totD, totC, bal], num: [2, 3, 4] }, parties, kind, note: missN ? T('استُبعد ' + missN + ' سجل لغياب سعر الصرف من الرصيد.', missN + ' records excluded from the balance for missing exchange rates.') : '' };
}
function agingReport() {
  const led = C.ledger(co());
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const bucket = (x) => { const age = Math.floor((today - x.date) / 864e5); return age <= 30 ? 0 : age <= 60 ? 1 : age <= 90 ? 2 : 3; };
  const rows = [];
  const mk = (kind, label) => {
    const by = new Map();
    led.filter((x) => x.kind === kind).forEach((x) => { const p = partyName(x) || x.tool.name; const arr = by.get(p) || [0, 0, 0, 0]; arr[bucket(x)] += x.amount || 0; by.set(p, arr); });
    [...by].sort((a2, b2) => b2[1].reduce((s2, v) => s2 + v, 0) - a2[1].reduce((s2, v) => s2 + v, 0)).forEach(([p, arr]) => rows.push({ c: [label, p, arr[0], arr[1], arr[2], arr[3], arr.reduce((s2, v) => s2 + v, 0)], num: [2, 3, 4, 5, 6] }));
  };
  mk('in', T('عميل', 'Client'));
  mk('out', T('مورد', 'Supplier'));
  const tots = { c: [T('الإجمالي', 'Totals'), '', 0, 0, 0, 0, 0], num: [2, 3, 4, 5, 6] };
  rows.forEach((r) => { for (let i = 2; i <= 6; i++) tots.c[i] += r.c[i] || 0; });
  return { title: T('تقرير أعمار المستحقات والمديونيات', 'Receivables and payables aging'), heads: [T('النوع', 'Type'), T('الطرف', 'Party'), T('0–30 يوم', '0-30 days'), T('31–60', '31-60'), T('61–90', '61-90'), T('أكثر من 90', 'Over 90'), T('الإجمالي', 'Total')], rows, tots, note: T('العمر يُحسب من تاريخ السجل المعتمد حتى اليوم.', 'Age is counted from the approved record date to today.') + (led.some((x) => x.rateMissing) ? ' ' + T('استُبعد ' + led.filter((x) => x.rateMissing).length + ' سجل بلا سعر صرف من المجموعات.', led.filter((x) => x.rateMissing).length + ' records without an exchange rate were excluded from totals.') : '') };
}
function vatReport() {
  const { a, b } = stmtRange();
  const led = C.ledger(co()).filter((x) => inRange(x, a, b) && x.tool.vat > 0);
  const by = new Map();
  led.forEach((x) => {
    const rate = x.tool.vat, tax = Math.round((x.amount || 0) * rate / (100 + rate) * 100) / 100;
    const k = x.tool.id + '|' + x.kind;
    const row = by.get(k) || { name: x.tool.name, kind: x.kind === 'in' ? T('مخرجات', 'Output') : T('مدخلات', 'Input'), gross: 0, tax: 0 };
    row.gross += x.amount || 0; row.tax += tax; by.set(k, row);
  });
  const rows = [...by.values()].map((r) => ({ c: [r.name, r.kind, r.gross, r.tax, r.gross - r.tax], num: [2, 3, 4] }));
  const outTax = rows.filter((r) => r.c[1] === T('مخرجات', 'Output')).reduce((s2, r) => s2 + r.c[3], 0);
  const inTax = rows.filter((r) => r.c[1] === T('مدخلات', 'Input')).reduce((s2, r) => s2 + r.c[3], 0);
  return { title: T('تقرير ضريبة القيمة المضافة', 'VAT report'), heads: [T('الأداة', 'Tool'), T('الاتجاه', 'Direction'), T('المبلغ الإجمالي', 'Gross amount'), T('الضريبة المدمجة', 'Embedded VAT'), T('الصافي', 'Net')], rows, tots: { c: [T('صافي الضريبة المستحقة (المخرجات − المدخلات)', 'Net VAT due (output − input)'), '', '', outTax - inTax, ''], num: [3] }, note: T('الضريبة مدمجة في المبالغ المسجلة: الضريبة = المبلغ × النسبة ÷ (100 + النسبة). المخرجات: ' + fmt(outTax) + ' · المدخلات: ' + fmt(inTax) + (led.some((x) => x.rateMissing) ? ' · استُبعد ' + led.filter((x) => x.rateMissing).length + ' سجل بلا سعر صرف' : ''), 'VAT is embedded in recorded amounts: tax = amount × rate ÷ (100 + rate). Output: ' + fmt(outTax) + ' · Input: ' + fmt(inTax) + (led.some((x) => x.rateMissing) ? ' · ' + led.filter((x) => x.rateMissing).length + ' records without an exchange rate excluded' : '')) };
}
function tbReport() {
  const tb = C.trialBalance(co());
  const rows = tb.rows.map((m) => ({ c: [m.account.code + ' · ' + (T('ar', 'en') === 'ar' ? m.account.ar : m.account.en), m.bal > 0 ? m.bal : '', m.bal < 0 ? -m.bal : ''], num: [1, 2] }));
  return { title: T('ميزان المراجعة', 'Trial balance'), heads: [T('الحساب', 'Account'), T('مدين', 'Debit'), T('دائن', 'Credit')], rows, tots: { c: [T('الإجمالي', 'Totals'), tb.totDr, tb.totCr], num: [1, 2] }, note: tb.balanced ? T('متوازن: مجموع المدين يساوي مجموع الدائن.', 'Balanced: total debit equals total credit.') : T('غير متوازن — راجع دفتر اليومية.', 'Out of balance — review the journal.') + ' ' + T('يُحسب من دفتر اليومية كاملاً لا من فترة العرض.', 'Computed from the full journal, not the display period.') };
}
function bsReport() {
  const bs = C.balanceSheet(co());
  const rows = [];
  rows.push({ c: [T('الأصول', 'Assets'), '', ''], num: [] });
  bs.assets.forEach((x) => rows.push({ c: [x.code + ' · ' + (T('ar', 'en') === 'ar' ? x.label : x.en), x.amt, ''], num: [1] }));
  rows.push({ c: [T('مجموع الأصول', 'Total assets'), bs.totalA, ''], num: [1] });
  rows.push({ c: [T('الخصوم وحقوق الملكية', 'Liabilities & equity'), '', ''], num: [] });
  bs.liabilities.forEach((x) => rows.push({ c: [x.code + ' · ' + (T('ar', 'en') === 'ar' ? x.label : x.en), '', x.amt], num: [2] }));
  bs.equity.forEach((x) => rows.push({ c: [x.code + ' · ' + (T('ar', 'en') === 'ar' ? x.label : x.en), '', x.amt], num: [2] }));
  rows.push({ c: [T('مجموع الخصوم وحقوق الملكية', 'Total liabilities & equity'), '', bs.totalLE], num: [2] });
  return { title: T('قائمة المركز المالي', 'Balance sheet'), heads: [T('البند', 'Item'), T('أصول', 'Assets'), T('خصوم وحقوق ملكية', 'Liabilities & equity')], rows, note: (bs.balanced ? T('متوازنة.', 'Balanced.') : T('غير متوازنة بعد — أكمل الترحيل من صفحة المحاسبة.', 'Not balanced yet — finish posting from the Accounting page.')) + ' ' + T('صافي ربح الفترة المحتجز ضمن حقوق الملكية: ', 'Current period profit inside equity: ') + fmt(bs.profit) + '. ' + T('يُحسب من دفتر اليومية كاملاً.', 'Computed from the full journal.') };
}
function currentReport() {
  return state.rpt === 'acct' ? acctReport() : state.rpt === 'aging' ? agingReport() : state.rpt === 'vat' ? vatReport() : state.rpt === 'tb' ? tbReport() : state.rpt === 'bs' ? bsReport() : plReport();
}
function tbl(r) {
  if (!r.rows.length) return none();
  const cell = (row, i) => { const v = row.c[i]; const txt = row.num.includes(i) && v !== '' && v != null ? fmt(v) : (v ?? ''); return `<td class="${row.num.includes(i) ? 'num' : ''}">${esc(txt)}</td>`; };
  return `<table><thead><tr>${r.heads.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>`
    + r.rows.map((row) => `<tr>${row.c.map((v, i) => cell(row, i)).join('')}</tr>`).join('')
    + (r.tots ? `<tr class="tot">${r.tots.c.map((v, i) => cell(r.tots, i)).join('')}</tr>` : '')
    + `</tbody></table>` + (r.note ? `<p class="muted">${esc(r.note)}</p>` : '');
}
const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
const csvQ = (v) => '"' + String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
function expCsv() { const r = currentReport(); const all = [r.heads, ...r.rows.map((x) => x.c), ...(r.tots ? [r.tots.c] : [])]; dl(r.title + '.csv', '\ufeff' + all.map((row) => row.map(csvQ).join(',')).join('\r\n'), 'text/csv;charset=utf-8'); }
function expXls() {
  const r = currentReport();
  const row = (cells) => '<tr>' + cells.map((v) => `<td>${esc(v ?? '')}</td>`).join('') + '</tr>';
  const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table><caption>${esc(r.title)}</caption><thead>${row(r.heads)}</thead><tbody>${r.rows.map((x) => row(x.c)).join('')}${r.tots ? row(r.tots.c) : ''}</tbody></table></body></html>`;
  dl(r.title + '.xls', html, 'application/vnd.ms-excel;charset=utf-8');
}
function expPdf() {
  const r = currentReport(), company = co() || {};
  const cell = (row, i) => { const v = row.c[i]; const txt = row.num.includes(i) && v !== '' && v != null ? fmt(v) : (v ?? ''); return `<td>${esc(txt)}</td>`; };
  const html = '<!DOCTYPE html><html lang="' + T('ar', 'en') + '" dir="' + document.documentElement.dir + '"><head><meta charset="utf-8"><title>' + esc(r.title) + '</title><style>body{font-family:Tahoma,Arial,sans-serif;margin:24px;color:#111}table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:8px;text-align:start}th{background:#f0f0f0}td:first-child{font-weight:bold}</style></head><body><h1>' + esc(r.title) + '</h1><p>' + esc(company.name || '') + '</p><table><thead><tr>' + r.heads.map((h) => `<th>${esc(h)}</th>`).join('') + '</tr></thead><tbody>' + r.rows.map((x) => '<tr>' + x.c.map((v, i) => cell(x, i)).join('') + '</tr>').join('') + (r.tots ? '<tr>' + r.tots.c.map((v, i) => cell(r.tots, i)).join('') + '</tr>' : '') + '</tbody></table><p>XAMİY Business Pro</p></body></html>';
  const w = window.open('', '_blank');
  if (!w) return;
  try { w.opener = null; } catch (e) {}
  w.document.write(html); w.document.close(); w.focus();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 400);
}
function stmts() {
  if (state.demo) return '';
  const r = currentReport();
  const { a, b } = stmtRange();
  const rpts = [['pl', T('الأرباح والخسائر', 'Profit & loss')], ['acct', T('كشف حساب', 'Account statement')], ['aging', T('أعمار المستحقات', 'Aging')], ['vat', T('ضريبة القيمة المضافة', 'VAT')], ['tb', T('ميزان المراجعة', 'Trial balance')], ['bs', T('المركز المالي', 'Balance sheet')]];
  let ctrl = `<label>${T('التقرير', 'Report')}<select data-stmt="rpt">${rpts.map(([v, l]) => `<option value="${v}"${state.rpt === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  if (state.rpt === 'pl' || state.rpt === 'vat') ctrl += `<label>${T('من', 'From')}<input type="date" data-stmt="from" value="${state.from || isoOf(a)}"></label><label>${T('إلى', 'To')}<input type="date" data-stmt="to" value="${state.to || isoOf(b)}"></label>`;
  if (state.rpt === 'acct') ctrl += `<label>${T('النوع', 'Type')}<select data-stmt="acctKind"><option value="client"${r.kind === 'client' ? ' selected' : ''}>${T('عميل', 'Client')}</option><option value="supplier"${r.kind === 'supplier' ? ' selected' : ''}>${T('مورد', 'Supplier')}</option></select></label><label>${T('الطرف', 'Party')}<select data-stmt="acctParty">${(r.parties || []).map((p) => `<option value="${esc(p)}"${state.acctParty === p ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></label>`;
  return `<section class="panel stat wide stmts"><h3>${T('القوائم والتقارير المالية', 'Financial statements & reports')}</h3><div class="stmtctrl">${ctrl}</div>${tbl(r)}<div class="actions">${btn(I('download', 15) + 'CSV', 'rptCsv', '', 'sm')}${btn(I('download', 15) + T('Excel', 'Excel'), 'rptXls', '', 'sm')}${btn(I('printer', 15) + T('طباعة / PDF', 'Print / PDF'), 'rptPdf', '', 'sm')}</div></section>`;
}
document.addEventListener('change', (e) => {
  const el = e.target.closest && e.target.closest('[data-stmt]');
  if (!el) return;
  const k = el.dataset.stmt;
  if (k === 'rpt') { state.rpt = el.value; saveStatFilter(); }
  else if (k === 'acctKind') { state.acctKind = el.value; state.acctParty = ''; }
  else if (k === 'acctParty') state.acctParty = el.value;
  else if (k === 'from') state.from = el.value;
  else if (k === 'to') state.to = el.value;
  render();
});

/* ---------- screens ---------- */
function view() {
  const d = state.demo ? sample() : real(), profit = d.income - d.spending;
  const head = pageHead(T('الإحصائيات والأرباح', 'Statistics & profit'), T('تُحسب من السجلات المعتمدة في أدوات شركتك.', 'Calculated from the approved records in your tools.'),
    btn(I('sliders', 17) + T('مصادر الأرباح والإنفاق', 'Money sources'), 'statSources')
    + btn(state.demo ? T('العودة لبياناتي', 'Back to my data') : I('eye', 17) + T('مثال توضيحي', 'Sample preview'), 'statDemo', '', state.demo ? 'primary' : ''));
  const filter = `<div class="actions chips">${PERIODS().map(([id, text]) => btn(text, 'statPeriod', id, 'chipbtn ' + (state.period === id ? 'on' : ''), state.demo ? 'disabled' : '')).join('')}</div>`;
  const notice = state.demo ? `<p class="notice demo">${I('eye', 18)}<span>${T('هذه أرقام توضيحية لترى شكل الصفحة، وليست بيانات شركتك.', 'These are sample numbers to show the layout; they are not your company data.')}</span></p>`
    : !d.operations ? `<p class="notice">${I('chart', 18)}<span>${T('لا توجد عمليات مالية معتمدة في هذه الفترة. سجّل المبيعات والمصاريف، أو اضغط «مثال توضيحي».', 'No approved financial records in this period. Record sales and expenses, or open the sample preview.')}</span></p>` : '' + (!state.demo && d.rateMissing ? `<p class="notice">${I('chart', 18)}<span>${T('تنبيه: ' + d.rateMissing + ' سجل بعملة مختلفة بلا سعر صرف — استُبعد من الإجماليات حتى تُحدَّد أسعار صرفها.', 'Heads up: ' + d.rateMissing + ' records in a different currency have no exchange rate — excluded from totals until rates are set.')}</span></p>` : '');
  const flows = [{ key: 'in', label: T('الأرباح الداخلة (الإيرادات)', 'Revenue'), color: '#22c55e' }, { key: 'out', label: T('الإنفاق', 'Spending'), color: '#f97316' }];
  const hasOps = state.demo || d.operations > 0; // v99: zero state shows only the 2x2 primary KPIs
  return head + filter + notice + `
  <div class="kpis">
    ${kpi(T('الإيرادات', 'Revenue'), fmt(d.income), 'good')}
    ${kpi(T('الإنفاق', 'Spending'), fmt(d.spending), 'warn')}
    ${kpi(T('صافي الربح', 'Net profit'), fmt(profit), profit < 0 ? 'bad' : 'good', profit < 0 ? T('خسارة في هذه الفترة', 'A loss in this period') : '')}
    ${kpi(T('هامش الربح', 'Profit margin'), margin(d))}
    ${hasOps ? kpi(T('عمليات البيع', 'Sales operations'), fmt(d.sales)) : ''}
    ${hasOps ? kpi(T('متوسط عملية البيع', 'Average sale'), fmt(d.sales ? d.income / d.sales : 0)) : ''}
    ${hasOps ? kpi(T('السجلات', 'Records'), fmt(d.records)) : ''}
    ${hasOps ? kpi(T('بانتظار التوقيع', 'Waiting signatures'), fmt(d.status[1].v)) : ''}
    ${hasOps ? kpi(T('الموظفون النشطون', 'Active employees'), fmt(d.employees)) : ''}
    ${d.payroll?.total ? kpi(T('رواتب شهرية', 'Monthly payroll'), fmt(d.payroll.total)) : ''}
    ${hasOps ? kpi(T('الأقسام', 'Departments'), fmt(d.departmentsCount)) : ''}
    ${hasOps ? kpi(T('الأدوات', 'Tools'), fmt(d.tools)) : ''}
    ${hasOps ? kpi(T('عمليات مالية', 'Money operations'), fmt(d.operations)) : ''}
  </div>
  <div class="statgrid">
    ${panel(T('الإيرادات والإنفاق حسب الشهر', 'Revenue and spending by month'), bars(d.months, flows), true)}
    ${panel(T('صافي الربح حسب الشهر', 'Net profit by month'), one(d.months.map((m) => ({ label: m.label, v: m.in - m.out }))), true)}
    ${panel(T('الإيرادات مقابل الإنفاق', 'Revenue vs spending'), donut([{ label: T('الإيرادات', 'Revenue'), v: d.income, color: '#22c55e' }, { label: T('الإنفاق', 'Spending'), v: d.spending, color: '#f97316' }], margin(d)))}
    ${panel(T('مصادر الإيرادات', 'Revenue sources'), donut(top(d.incomeBy)))}
    ${panel(T('أين يذهب الإنفاق', 'Where spending goes'), donut(top(d.spendingBy)))}
    ${panel(T('حالة السجلات', 'Record status'), donut(d.status))}
    ${panel(T('الأكثر مبيعاً (بالقيمة)', 'Best sellers by value'), one(d.items.slice(0, 8)))}
    ${panel(T('أهم العملاء', 'Top clients'), one(d.clients.slice(0, 8)))}
    ${panel(T('نصيب الأصناف من الإيرادات', 'Item share of revenue'), donut(top(d.items)))}
    ${panel(T('النشاط حسب القسم', 'Activity by department'), donut(top(d.departments)))}
    ${panel(T('عدد السجلات حسب الشهر', 'Records per month'), one(d.months.map((m) => ({ label: m.label, v: m.count }))))}
    ${panel(T('التواقيع حسب الموظف', 'Signatures by employee'), one(d.signers.slice(0, 8)))}
    ${panel(T('الموظفون حسب المسمى', 'Employees by job title'), donut(top(d.titles)))}
    ${d.payroll?.total ? panel(T('الرواتب حسب المسمى', 'Payroll by job title'), donut(top(d.payroll.byTitle))) : ''}
    ${d.payroll?.total ? panel(T('أعلى الرواتب', 'Top salaries'), one(d.payroll.top)) : ''}
    ${d.crm ? panel(T('خط المبيعات (CRM)', 'Sales pipeline (CRM)'), donut(top(d.crm.stages)) + `<div><div class="li"><span>${T('صفقات مفتوحة', 'Open deals')}</span><b>${fmt(d.crm.openN)}</b></div><div class="li"><span>${T('القيمة المتوقعة المرجحة', 'Weighted expected value')}</span><b>${fmt(d.crm.weighted)}</b></div><div class="li"><span>${T('متوقع إغلاقه هذا الشهر', 'Expected to close this month')}</span><b>${fmt(d.crm.closeMonth)}</b></div></div>`) : ''}
    ${d.hasStock ? panel(T('تنبيهات المخزون', 'Low-stock alerts'), d.stockAlerts.length ? `<div>${d.stockAlerts.slice(0, 12).map((a) => `<div class="li"><span>${esc(a.label)}<br><small>${esc(a.tool)}</small></span><b>${esc(a.qty)}</b></div>`).join('')}</div>` : `<p class="muted">${T('لا أصناف دون حد التنبيه.', 'No items below the alert threshold.')}</p>`) : ''}
    ${d.expiryAlerts?.length ? panel(T('دفعات قاربت على الانتهاء', 'Batches expiring soon'), `<div>${d.expiryAlerts.slice(0, 12).map((a) => `<div class="li"><span>${esc(a.label)}<br><small>${esc(a.tool)}</small></span><b>${esc(a.qty)}</b></div>`).join('')}</div>`) : ''}
    ${panel(T('رسائل XContact', 'XContact messages'), donut(d.messages))}
  </div>${stmts()}`;
}

// Short money summary for the owner's home page.
function summary() {
  const now = monthKey(new Date()), list = C.ledger(co()).filter((x) => monthKey(x.date) === now);
  const sum = (kind) => list.filter((x) => x.kind === kind).reduce((s, x) => s + (x.amount || 0), 0);
  const inn = sum('in'), out = sum('out');
  const missN = list.filter((x) => x.rateMissing).length;
  return `<h2 class="section">${T('مالية هذا الشهر', 'This month’s money')}</h2><div class="kpis three">
    ${kpi(T('الإيرادات', 'Revenue'), fmt(inn), 'good')}${kpi(T('الإنفاق', 'Spending'), fmt(out), 'warn')}${kpi(T('صافي الربح', 'Net profit'), fmt(inn - out), inn < out ? 'bad' : 'good')}</div>
    ${missN ? `<p class="muted">${T('تنبيه: ' + missN + ' سجل بلا سعر صرف هذا الشهر — مستبعد من الأرقام أعلاه.', 'Heads up: ' + missN + ' records this month have no exchange rate — excluded from the figures above.')}</p>` : ''}<div class="actions">${btn(I('chart', 17) + T('كل الإحصائيات والرسوم', 'All statistics and charts'), 'go', 'stats')}</div>`;
}

function sources() {
  const list = allTools().filter((t) => C.moneyField(co(), t));
  const kinds = [['in', T('إيرادات', 'Revenue')], ['out', T('إنفاق', 'Spending')], ['none', T('لا تُحتسب', 'Not counted')]];
  if (!list.length) return modal(T('مصادر الأرباح والإنفاق', 'Money sources'), `<p class="wide">${T('لا توجد أدوات فيها مبالغ مالية بعد.', 'No tool holds money amounts yet.')}</p>`, null);
  modal(T('مصادر الأرباح والإنفاق', 'Money sources'), `${select(T('عملة الشركة الأساسية', 'Company base currency'), 'coCur', [['', '—'], ...CURRS.map((c) => [c, c])], co().cur || '')}<p class="wide muted">${T('حدد كيف تُحتسب كل أداة. لا تحتسب العملية نفسها مرتين، مثل الفاتورة وتحصيلها.', 'Choose how each tool counts. Do not count one operation twice, such as an invoice and its payment.')}</p>`
    + list.map((t) => select(`${esc(t.name)} · ${esc(L(C.moneyField(co(), t)))}`, t.id, kinds, C.financeKind(co(), t))).join(''), (form) => {
    const chosen = data(form);
    if (chosen.coCur) co().cur = chosen.coCur; else delete co().cur;
    list.forEach((t) => { if (chosen[t.id] !== C.financeKind(co(), t)) t.money = chosen[t.id]; });
    save(); closeModal(); render();
  });
}

const actions = {
  statPeriod: (id) => { state.period = id; saveStatFilter(); render(); },
  statDemo: () => { state.demo = !state.demo; render(); },
  statSources: () => sources(),
  rptCsv: () => expCsv(),
  rptXls: () => expXls(),
  rptPdf: () => expPdf()
};
return { view, summary, actions, reset: () => Object.assign(state, { period: '6', demo: false, rpt: 'pl', from: '', to: '', acctKind: 'client', acctParty: '' }) };
};
