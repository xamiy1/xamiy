/* XAMİY Business Pro — owner statistics: revenue, spending, profit and activity charts. */
window.BPStats = function (ui) {
'use strict';
const { T, L, esc, I, btn, modal, closeModal, data, select, save, render, pageHead, fmt, C, co, allTools, plain, COLORS } = ui;
const PERIODS = () => [['1', T('هذا الشهر', 'This month')], ['6', T('6 أشهر', '6 months')], ['12', T('12 شهراً', '12 months')], ['0', T('الكل', 'All time')]];
const state = { period: '6', demo: false };

/* ---------- data ---------- */
const monthKey = (d) => d.getFullYear() * 12 + d.getMonth();
const monthName = (key) => new Date(Math.floor(key / 12), key % 12, 1).toLocaleDateString(T('ar-EG-u-nu-latn', 'en-GB'), { month: 'short' });
const since = () => (state.period === '0' ? -Infinity : monthKey(new Date()) - Number(state.period) + 1);
const inPeriod = (date) => { const k = monthKey(date); return k >= since() && k <= monthKey(new Date()); };
const group = (items, label, amount) => {
  const out = new Map();
  items.forEach((x) => { const k = label(x); if (k) out.set(k, (out.get(k) || 0) + amount(x)); });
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
  const sum = (list) => list.reduce((s, x) => s + x.amount, 0);
  const first = state.period === '0' ? Math.min(monthKey(new Date()) - 5, ...ledger.map((x) => monthKey(x.date))) : monthKey(new Date()) - Math.max(5, Number(state.period) - 1);
  const months = [];
  for (let k = Math.max(first, monthKey(new Date()) - 23); k <= monthKey(new Date()); k++) {
    const of = (list) => list.filter((x) => monthKey(x.date) === k);
    months.push({ label: monthName(k), in: sum(of(income)), out: sum(of(spending)), count: rows.filter((x) => monthKey(C.rowDate(x.t, x.r)) === k).length });
  }
  const signs = allTools().flatMap((t) => t.rows.flatMap((r) => r.signs || [])).filter((s) => inPeriod(new Date(s.at)));
  return {
    income: sum(income), spending: sum(spending), operations: income.length + spending.length, sales: income.length, months,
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
    messages: list([T('مؤكدة', 'Confirmed'), T('مقروءة', 'Seen'), T('لم تُقرأ', 'Unread')], [14, 9, 3])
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
const panel = (title, body, wide) => `<article class="panel stat ${wide ? 'wide' : ''}"><h3>${title}</h3>${body}</article>`;
const kpi = (label, value, tone = '', note = '') => `<article class="panel kpi ${tone}"><span>${label}</span><strong>${value}</strong>${note ? `<small>${note}</small>` : ''}</article>`;
const margin = (d) => (d.income ? Math.round((d.income - d.spending) / d.income * 100) + '%' : '—');

/* ---------- screens ---------- */
function view() {
  const d = state.demo ? sample() : real(), profit = d.income - d.spending;
  const head = pageHead(T('الإحصائيات والأرباح', 'Statistics & profit'), T('تُحسب من السجلات المعتمدة في أدوات شركتك.', 'Calculated from the approved records in your tools.'),
    btn(I('sliders', 17) + T('مصادر الأرباح والإنفاق', 'Money sources'), 'statSources')
    + btn(state.demo ? T('العودة لبياناتي', 'Back to my data') : I('eye', 17) + T('مثال توضيحي', 'Sample preview'), 'statDemo', '', state.demo ? 'primary' : ''));
  const filter = `<div class="actions chips">${PERIODS().map(([id, text]) => btn(text, 'statPeriod', id, 'chipbtn ' + (state.period === id ? 'on' : ''), state.demo ? 'disabled' : '')).join('')}</div>`;
  const notice = state.demo ? `<p class="notice demo">${I('eye', 18)}<span>${T('هذه أرقام توضيحية لترى شكل الصفحة، وليست بيانات شركتك.', 'These are sample numbers to show the layout; they are not your company data.')}</span></p>`
    : !d.operations ? `<p class="notice">${I('chart', 18)}<span>${T('لا توجد عمليات مالية معتمدة في هذه الفترة. سجّل المبيعات والمصاريف، أو اضغط «مثال توضيحي».', 'No approved financial records in this period. Record sales and expenses, or open the sample preview.')}</span></p>` : '';
  const flows = [{ key: 'in', label: T('الأرباح الداخلة (الإيرادات)', 'Revenue'), color: '#22c55e' }, { key: 'out', label: T('الإنفاق', 'Spending'), color: '#f97316' }];
  return head + filter + notice + `
  <div class="kpis">
    ${kpi(T('الإيرادات', 'Revenue'), fmt(d.income), 'good')}
    ${kpi(T('الإنفاق', 'Spending'), fmt(d.spending), 'warn')}
    ${kpi(T('صافي الربح', 'Net profit'), fmt(profit), profit < 0 ? 'bad' : 'good', profit < 0 ? T('خسارة في هذه الفترة', 'A loss in this period') : '')}
    ${kpi(T('هامش الربح', 'Profit margin'), margin(d))}
    ${kpi(T('عمليات البيع', 'Sales operations'), fmt(d.sales))}
    ${kpi(T('متوسط عملية البيع', 'Average sale'), fmt(d.sales ? d.income / d.sales : 0))}
    ${kpi(T('السجلات', 'Records'), fmt(d.records))}
    ${kpi(T('بانتظار التوقيع', 'Waiting signatures'), fmt(d.status[1].v))}
    ${kpi(T('الموظفون النشطون', 'Active employees'), fmt(d.employees))}
    ${kpi(T('الأقسام', 'Departments'), fmt(d.departmentsCount))}
    ${kpi(T('الأدوات', 'Tools'), fmt(d.tools))}
    ${kpi(T('عمليات مالية', 'Money operations'), fmt(d.operations))}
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
    ${panel(T('رسائل XContact', 'XContact messages'), donut(d.messages))}
  </div>`;
}

// Short money summary for the owner's home page.
function summary() {
  const now = monthKey(new Date()), list = C.ledger(co()).filter((x) => monthKey(x.date) === now);
  const sum = (kind) => list.filter((x) => x.kind === kind).reduce((s, x) => s + x.amount, 0);
  const inn = sum('in'), out = sum('out');
  return `<h2 class="section">${T('مالية هذا الشهر', 'This month’s money')}</h2><div class="kpis three">
    ${kpi(T('الإيرادات', 'Revenue'), fmt(inn), 'good')}${kpi(T('الإنفاق', 'Spending'), fmt(out), 'warn')}${kpi(T('صافي الربح', 'Net profit'), fmt(inn - out), inn < out ? 'bad' : 'good')}</div>
    <div class="actions">${btn(I('chart', 17) + T('كل الإحصائيات والرسوم', 'All statistics and charts'), 'go', 'stats')}</div>`;
}

function sources() {
  const list = allTools().filter((t) => C.moneyField(co(), t));
  const kinds = [['in', T('إيرادات', 'Revenue')], ['out', T('إنفاق', 'Spending')], ['none', T('لا تُحتسب', 'Not counted')]];
  if (!list.length) return modal(T('مصادر الأرباح والإنفاق', 'Money sources'), `<p class="wide">${T('لا توجد أدوات فيها مبالغ مالية بعد.', 'No tool holds money amounts yet.')}</p>`, null);
  modal(T('مصادر الأرباح والإنفاق', 'Money sources'), `<p class="wide muted">${T('حدد كيف تُحتسب كل أداة. لا تحتسب العملية نفسها مرتين، مثل الفاتورة وتحصيلها.', 'Choose how each tool counts. Do not count one operation twice, such as an invoice and its payment.')}</p>`
    + list.map((t) => select(`${esc(t.name)} · ${esc(L(C.moneyField(co(), t)))}`, t.id, kinds, C.financeKind(co(), t))).join(''), (form) => {
    const chosen = data(form);
    list.forEach((t) => { if (chosen[t.id] !== C.financeKind(co(), t)) t.money = chosen[t.id]; });
    save(); closeModal(); render();
  });
}

const actions = {
  statPeriod: (id) => { state.period = id; render(); },
  statDemo: () => { state.demo = !state.demo; render(); },
  statSources: () => sources()
};
return { view, summary, actions, reset: () => Object.assign(state, { period: '6', demo: false }) };
};
