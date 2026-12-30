/* XAMİY Business Pro — visual system editor and ready-template gallery (owner only). */
(function () {
'use strict';

const W = 232, H = 138, GX = 96, GY = 30, PAD = 18, HEAD = 44;

window.BPEditor = function (ui) {
  const { T, L, esc, I, btn, ibtn, modal, closeModal, fail, data, field, select, check, confirmBox, toast, save, render, COLORS, uid, C } = ui;
  const TPL = window.BPTemplates;
  const co = ui.co;
  const allTools = () => C.allTools(co());
  const tool = (id) => C.toolById(co(), id);
  const dept = (id) => co().depts.find((d) => d.id === id);
  const deptOf = (id) => co().depts.find((d) => d.tools.some((t) => t.id === id));

  const state = { company: '', sel: '', from: '', zoom: 0, scroll: null, history: [], last: '', rows: {}, q: '', group: '' };
const CURRS = ['USD', 'EUR', 'GBP', 'SAR', 'AED', 'QAR', 'KWD', 'EGP', 'TRY', 'JOD', 'IQD', 'SYP', 'LBP', 'LYD', 'MAD', 'TND', 'DZD', 'OMR', 'BHD'];
  function reset() {
    if (state.company === co().id) return;
    Object.assign(state, { company: co().id, sel: '', from: '', zoom: 0, scroll: null, history: [], last: '', rows: {} });
  }

  /* ---------- layout ---------- */
  const rtl = () => document.documentElement.dir === 'rtl';
  function arrange(force) {
    const depts = co().depts;
    let changed = false;
    const columnX = (i) => 40 + (rtl() ? depts.length - 1 - i : i) * (W + GX);
    depts.forEach((d, i) => {
      if (!d.tools.length && (force || !d.pos)) { d.pos = { x: columnX(i), y: 40 + HEAD }; changed = true; }
      d.tools.forEach((t, j) => {
        if (!force && t.pos) return;
        const siblings = d.tools.filter((x) => x !== t && x.pos);
        t.pos = !force && siblings.length ? { x: siblings[0].pos.x, y: Math.max(...siblings.map((x) => x.pos.y)) + H + GY }
          : { x: !force && d.pos ? d.pos.x : freeColumn(force, i, columnX), y: 40 + HEAD + j * (H + GY) };
        changed = true;
      });
    });
    return changed;
  }
  function freeColumn(force, i, columnX) {
    if (force) return columnX(i);
    const used = allTools().filter((t) => t.pos).map((t) => t.pos.x);
    return used.length ? Math.max(...used) + W + GX : 40;
  }
  const at = (t) => ({ x: Math.max(0, +t.pos?.x || 0), y: Math.max(0, +t.pos?.y || 0) });
  const colorOf = (t) => (COLORS.includes(t.color) ? t.color : 'var(--a)');
  function frameOf(d) {
    const pts = d.tools.length ? d.tools.map(at) : [{ x: +d.pos?.x || 40, y: +d.pos?.y || 84 }];
    const x = Math.min(...pts.map((p) => p.x)) - PAD, y = Math.min(...pts.map((p) => p.y)) - HEAD;
    return { x, y, w: Math.max(...pts.map((p) => p.x)) + W + PAD - x, h: d.tools.length ? Math.max(...pts.map((p) => p.y)) + H + PAD - y : HEAD + 74 };
  }
  function worldSize() {
    const frames = co().depts.map(frameOf);
    return { w: Math.max(640, ...frames.map((f) => f.x + f.w + 140)), h: Math.max(480, ...frames.map((f) => f.y + f.h + 80)) };
  }
  function curve(a, b) {
    const right = b.x >= a.x, same = Math.abs(a.x - b.x) < W;
    const x1 = a.x + (same || right ? W : 0), y1 = a.y + H / 2;
    const x2 = b.x + (same ? W : right ? 0 : W), y2 = b.y + H / 2;
    const bend = same ? 60 : Math.max(50, Math.abs(x2 - x1) / 2);
    const c1 = x1 + (same || right ? bend : -bend), c2 = x2 + (same ? bend : right ? -bend : bend);
    return { d: `M${x1} ${y1} C${c1} ${y1} ${c2} ${y2} ${x2} ${y2}`, mx: (x1 + 3 * c1 + 3 * c2 + x2) / 8, my: (y1 + y2) / 2 };
  }
  const links = () => allTools().flatMap((t) => t.fields.filter((f) => f.type === 'link' && tool(f.target)).map((f) => ({ from: t, to: tool(f.target), f })));

  function edgesSvg() {
    const seen = {};
    return links().map(({ from, to, f }) => {
      const pair = [from.id, to.id].sort().join('|'), n = (seen[pair] = (seen[pair] || 0) + 1) - 1;
      const c = curve(at(from), at(to));
      const fetch = from.fields.filter((x) => x.type === 'lookup' && x.via === f.k).length;
      const totals = to.fields.filter((x) => x.type === 'rollup' && x.source === from.id && x.via === f.k).length;
      const label = L(f) + (fetch ? ` · ${T('جلب', 'fetch')} ${fetch}` : '') + (totals ? ` · ${T('تجميع', 'totals')} ${totals}` : '');
      const hot = state.sel === from.id || state.sel === to.id;
      return `<g class="edge ${hot ? 'hot' : ''}" data-edge="${from.id}|${f.k}" tabindex="0" role="button" aria-label="${esc(label)}">
        <path class="hit" d="${c.d}"/><path class="line" d="${c.d}" style="stroke:${colorOf(from)}" marker-end="url(#arrow)"/>
        <foreignObject x="${c.mx - 90}" y="${c.my - 13 + n * 26}" width="180" height="26"><div class="elabel" dir="${rtl() ? 'rtl' : 'ltr'}"><span>${esc(label)}</span></div></foreignObject></g>`;
    }).join('');
  }
  function nodeHtml(t) {
    const p = at(t), shown = t.fields.slice(0, 3), steps = C.flowOf(t).length;
    return `<div class="node ${state.sel === t.id ? 'sel' : ''} ${state.from === t.id ? 'source' : ''}" data-node="${t.id}" tabindex="0" role="button" aria-label="${esc(t.name)}" style="left:${p.x}px;top:${p.y}px;--nc:${colorOf(t)}" dir="${rtl() ? 'rtl' : 'ltr'}">
      <header>${I(t.view === 'queue' ? 'screen' : t.view === 'board' ? 'board' : 'table', 17)}<b>${esc(t.name)}</b></header>
      <div class="chips">${shown.map((f) => `<span>${esc(L(f))}</span>`).join('')}${t.fields.length > 3 ? `<span>+${t.fields.length - 3}</span>` : ''}</div>
      <footer><span>${C.doneRows(t).length} ${T('سجل', 'records')}</span>${steps ? `<span class="sig">${I('flow', 13)}${steps} ${T('توقيع', 'signatures')}</span>` : ''}</footer>
      <button type="button" class="port" data-port="${t.id}" aria-label="${esc(T('اربط', 'Connect') + ' ' + t.name)}" title="${T('اسحب إلى أداة أخرى للربط', 'Drag onto another tool to connect')}">${I('link', 15)}</button></div>`;
  }

  /* ---------- editor view ---------- */
  function view() {
    reset();
    if (arrange(false)) save();
    if (state.sel && !tool(state.sel)) state.sel = '';
    if (state.from && !tool(state.from)) state.from = '';
    const size = worldSize(), z = state.zoom || 1, empty = !co().depts.length;
    const bar = `<div class="edbar" role="toolbar" aria-label="${T('أدوات المحرر', 'Editor tools')}">
      ${btn(I('plus', 18) + `<span>${T('إضافة', 'Add')}</span>`, 'edAdd', '', 'primary')}
      ${btn(I('grid', 17) + `<span>${T('القوالب', 'Templates')}</span>`, 'go', 'templates')}
      <span class="sepv"></span>
      ${ibtn('wand', T('ترتيب تلقائي', 'Auto arrange'), 'edArrange')}
      ${ibtn('undo', T('تراجع', 'Undo'), 'edUndo', '', '', state.history.length ? '' : 'disabled')}
      ${ibtn('code', T('برنامج الربط', 'Connection program'), 'edProgram')}
      <span class="grow"></span>
      ${ibtn('minus', T('تصغير', 'Zoom out'), 'edZoom', 'out')}<output class="zoomv">${Math.round(z * 100)}%</output>${ibtn('plus', T('تكبير', 'Zoom in'), 'edZoom', 'in')}
      ${ibtn('fit', T('ملاءمة الشاشة', 'Fit to screen'), 'edZoom', 'fit')}</div>`;
    const frames = co().depts.map((d) => { const f = frameOf(d); return `<section class="frame" style="left:${f.x}px;top:${f.y}px;width:${f.w}px;height:${f.h}px"><header data-frame="${d.id}" dir="${rtl() ? 'rtl' : 'ltr'}">${I('folder', 16)}<b>${esc(d.name)}</b>${ibtn('plus', T('أداة في هذا القسم', 'Tool in this section'), 'edAddTool', d.id)}${ibtn('edit', T('تسمية', 'Rename'), 'renameDept', d.id)}${ibtn('trash', T('حذف القسم', 'Delete section'), 'delDept', d.id, 'danger')}</header>${d.tools.length ? '' : `<p>${T('قسم فارغ', 'Empty section')}</p>`}</section>`; }).join('');
    const canvas = empty
      ? `<div class="canvas blank"><div class="empty">${I('grid', 46)}<h3>${T('اللوحة فارغة', 'The canvas is empty')}</h3><p>${T('ابدأ من قالب جاهز لنشاطك، أو أضف قسماً بزر الإضافة.', 'Start from a ready template, or add a section with the Add button.')}</p><div class="actions center">${btn(I('grid', 17) + T('اختيار قالب', 'Choose a template'), 'go', 'templates', 'primary')}${btn(I('plus', 17) + T('إضافة قسم', 'Add section'), 'edAdd')}</div></div></div>`
      : `<div class="canvas" dir="ltr"><div class="sizer" style="width:${size.w * z}px;height:${size.h * z}px"><div class="world ${state.from ? 'connecting' : ''}" style="width:${size.w}px;height:${size.h}px;transform:scale(${z})">
          ${frames}<svg class="edges" width="${size.w}" height="${size.h}"><defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>${edgesSvg()}<path class="ghost" d=""/></svg>${allTools().map(nodeHtml).join('')}</div></div></div>`;
    const banner = state.from ? `<div class="connectbar">${I('link', 17)}<span>${T('اضغط على الأداة التي تريد ربط', 'Tap the tool to connect')} <b>${esc(tool(state.from).name)}</b> ${T('بها', 'to')}</span>${btn(T('إلغاء', 'Cancel'), 'edCancel', '', 'sm')}</div>` : '';
    return `<div class="editor ${state.sel ? 'inspecting' : ''}">${bar}${banner}<div class="edbody">${canvas}${state.sel ? inspector(tool(state.sel)) : ''}</div>
      <p class="muted edhelp">${T('اسحب البطاقة لنقلها، واضغط عليها لتخصيصها، واسحب زر الربط إلى بطاقة أخرى لوصلهما. اضغط على خط الربط لفكه.', 'Drag a card to move it, tap it to customize, drag its link button onto another card to connect. Tap a line to remove it.')}</p></div>`;
  }

  function inspector(t) {
    const out = links().filter((x) => x.from === t), inc = links().filter((x) => x.to === t);
    const linkRow = (x, other) => `<li><span>${I('link', 14)}${esc(other.name)} <small>${esc(L(x.f))}</small></span>${ibtn('unlink', T('فك الربط', 'Disconnect'), 'edUnlink', x.from.id + '|' + x.f.k, 'danger')}</li>`;
    const kinds = [['field', 'plus', T('حقل', 'Field')], ['formula', 'sliders', T('حساب', 'Calculate')], ['lookup', 'download', T('جلب', 'Fetch')], ['rollup', 'chart', T('تجميع', 'Total')]];
    return `<aside class="inspector" aria-label="${T('تخصيص الأداة', 'Customize tool')}">
      <div class="panelhead"><h3>${T('تخصيص الأداة', 'Customize tool')}</h3>${ibtn('x', T('إغلاق', 'Close'), 'edClose')}</div>
      <div class="stack">
        <label><span>${T('الاسم', 'Name')}</span><input data-insp="name" maxlength="80" value="${esc(t.name)}"></label>
        ${select(T('طريقة العرض', 'View'), 'view', [['table', T('جدول', 'Table')], ['board', T('لوحة أعمدة', 'Board')], ['queue', T('شاشة دور', 'Queue screen')]], t.view, 'data-insp="view"')}
        ${select(T('القسم', 'Section'), 'dept', co().depts.map((d) => [d.id, d.name]), deptOf(t.id).id, 'data-insp="dept"')}
        ${select(T('النوع المالي', 'Financial type'), 'money', [['', T('تلقائي حسب الاسم', 'Auto by name')], ['in', T('إيراد', 'Income')], ['out', T('مصروف', 'Expense')], ['none', T('لا يُحسب', 'Ignore')]], t.money || '', 'data-insp="money"')}
        ${select(T('العملة', 'Currency'), 'cur', [['', T('عملة الشركة', 'Company currency')], ...CURRS.map((c) => [c, c])], t.cur || '', 'data-insp="cur"')}
        <label><span>${T('سعر الصرف إلى عملة الشركة', 'Rate to company currency')}</span><input type="number" step="any" min="0" data-insp="rate" value="${esc(t.rate ?? '')}" placeholder="1"></label>
        <label><span>${T('نسبة الضريبة %', 'VAT rate %')}</span><input type="number" step="any" min="0" max="100" data-insp="vat" value="${esc(t.vat ?? '')}" placeholder="0"></label>
        <h4>${T('المخزون', 'Stock')}</h4>
        ${select(T('حركة مخزون — الصنف المرتبط', 'Stock movement — linked item'), 'stkItem', [['', '—'], ...t.fields.filter((f) => f.type === 'link').map((f) => [f.k, L(f)])], t.stockMove?.item || '', 'data-insp="stkItem"')}
        ${select(T('حقل الكمية في هذه الأداة', 'Quantity field in this tool'), 'stkQty', [['', '—'], ...t.fields.filter((f) => ['number', 'money'].includes(f.type)).map((f) => [f.k, L(f)])], t.stockMove?.qty || '', 'data-insp="stkQty"')}
        ${select(T('اتجاه الحركة', 'Movement direction'), 'stkDir', [['in', T('إدخال إلى المخزون', 'Into stock')], ['out', T('إخراج من المخزون', 'Out of stock')]], t.stockMove?.dir || 'in', 'data-insp="stkDir"')}
        ${select(T('حقل كمية المخزون (عندما تكون هذه الأداة أصنافاً)', 'Stock quantity field (when this tool holds items)'), 'stockQty', [['', '—'], ...t.fields.filter((f) => ['number', 'money'].includes(f.type)).map((f) => [f.k, L(f)])], t.stockQty || '', 'data-insp="stockQty"')}
        <label><span>${T('حد تنبيه انخفاض المخزون', 'Low-stock alert threshold')}</span><input type="number" step="any" min="0" data-insp="lowAt" value="${esc(t.lowAt ?? '')}" placeholder="0"></label>
        <h4>${T('سلسلة المستندات', 'Document chain')}</h4>
        ${select(T('مرحلة المستند', 'Document stage'), 'docStage', [['', '—'], ['quote', T('عرض سعر', 'Quotation')], ['order', T('أمر', 'Order')], ['invoice', T('فاتورة', 'Invoice')], ['purchase', T('طلب شراء', 'Purchase order')], ['return', T('مرتجع', 'Return')], ['receipt', T('سند قبض/تسوية', 'Receipt/adjustment')]], t.docStage || '', 'data-insp="docStage"')}
        ${select(T('يُحوَّل إلى الأداة التالية', 'Converts to next tool'), 'chainNext', [['', '—'], ...allTools().filter((x) => x.id !== t.id).map((x) => [x.id, x.name])], t.chainNext || '', 'data-insp="chainNext"')}
        <label><span>${T('بادئة الرقم', 'Number prefix')}</span><input data-insp="docPrefix" maxlength="8" value="${esc(t.docPrefix || '')}" placeholder="INV"></label>
        <p class="muted">${T('مع مرحلة مستند وبادئة يُرقَّم كل سجل تلقائياً (مثل INV-0001)، وزر التحويل ينشئ السجل التالي بنفس القيم.', 'With a stage and prefix each record is numbered automatically (e.g. INV-0001), and the convert button creates the next document with the same values.')}</p>
        <p class="muted">${T('عند اعتماد سجل حركة مرتبط يُعدَّل مخزون الصنف مرة واحدة، ويُعكَس عند الإبطال أو الحذف. تعديل كمية سجل معتمد لاحقاً لا يعيد الضبط.', 'When a linked movement record is approved, item stock adjusts once, and reverses on void or delete. Editing an approved record later does not re-adjust.')}</p>
        <div><span class="lbl">${T('لون البطاقة', 'Card color')}</span><div class="actions">${COLORS.map((c, i) => `<button type="button" class="swatch sm ${t.color === c ? 'on' : ''}" style="background:${c}" data-a="edColor" data-id="${c}" aria-label="${T('لون', 'Color')} ${i + 1}"></button>`).join('')}</div></div>
      </div>
      <h4>${T('الحقول', 'Fields')}</h4>
      <ul class="ilist">${t.fields.map((f, i) => `<li><span>${esc(L(f))} <small>${esc(ui.typeName(f.type))}</small></span><label class="check sm"><input type="checkbox" data-insp="req" data-k="${f.k}"${f.req || i === 0 ? ' checked' : ''}${i === 0 ? ' disabled' : ''}><span>${T('إلزامي', 'Required')}</span></label><span class="actions">${i > 1 ? ibtn('up', T('للأعلى', 'Move up'), 'edFieldUp', f.k) : ''}${ibtn('edit', T('تسمية', 'Rename'), 'edFieldName', f.k)}${i ? ibtn('trash', T('حذف', 'Delete'), 'delField', f.k, 'danger') : ''}</span></li>`).join('')}</ul>
      <div class="kinds">${kinds.map(([k, icon, name]) => btn(I(icon, 15) + name, 'addBlock', k, 'sm')).join('')}</div>
      <h4>${T('الروابط', 'Connections')}</h4>
      <ul class="ilist">${out.map((x) => linkRow(x, x.to)).join('')}${inc.map((x) => linkRow(x, x.from)).join('') || (out.length ? '' : `<li class="muted">${T('غير مربوطة بعد', 'Not connected yet')}</li>`)}</ul>
      ${btn(I('link', 16) + T('ربط بأداة أخرى', 'Connect to another tool'), 'edConnect', t.id, 'block primary')}
      <h4>${T('التواقيع قبل الاعتماد', 'Signatures before approval')}</h4>
      <ul class="ilist">${C.flowOf(t).map((s, i) => `<li><span>${i + 1}. ${esc(s.name)} <small>${esc(ui.signers(s))}</small></span><span class="actions">${ibtn('edit', T('تعديل', 'Edit'), 'step', t.id, '', `data-step="${s.id}"`)}${ibtn('trash', T('إزالة', 'Remove'), 'stepDel', t.id, 'danger', `data-step="${s.id}"`)}</span></li>`).join('') || `<li class="muted">${T('اعتماد فوري', 'Instant approval')}</li>`}</ul>
      ${btn(I('plus', 15) + T('خطوة توقيع', 'Signature step'), 'step', t.id, 'sm', 'data-step=""')}
      <div class="actions ifoot">${btn(I('eye', 15) + T('السجلات', 'Records'), 'tool', t.id, 'sm')}${btn(I('copy', 15) + T('نسخ', 'Duplicate'), 'edCopy', t.id, 'sm')}${btn(I('trash', 15) + T('حذف', 'Delete'), 'delTool', t.id, 'sm danger')}</div></aside>`;
  }

  /* ---------- history ---------- */
  const structure = () => JSON.stringify({ depts: co().depts.map((d) => ({ ...d, tools: d.tools.map(({ rows, ...t }) => t) })), perms: co().employees.map((e) => [e.id, e.perms]) });
  function track() {
    const now = structure();
    if (state.last && now !== state.last) { state.history.push(state.last); if (state.history.length > 40) state.history.shift(); }
    state.last = now;
    allTools().forEach((t) => (state.rows[t.id] = t.rows));
  }
  function undo() {
    const prev = state.history.pop();
    if (!prev) return;
    const snap = JSON.parse(prev);
    const rows = Object.assign({}, state.rows);
    allTools().forEach((t) => (rows[t.id] = t.rows)); // never roll back records entered meanwhile
    co().depts = snap.depts.map((d) => ({ ...d, tools: d.tools.map((t) => ({ ...t, rows: rows[t.id] || [] })) }));
    co().employees.forEach((e) => { const p = snap.perms.find((x) => x[0] === e.id); if (p) e.perms = p[1]; });
    state.last = prev;
    save(); render();
  }

  /* ---------- connecting ---------- */
  function connectModal(fromId, toId) {
    const from = tool(fromId), to = tool(toId);
    state.from = '';
    if (!from || !to || from === to) return render();
    render();
    const fetchable = to.fields.filter((f, i) => i && !['long', 'link', 'rollup'].includes(f.type));
    const sums = from.fields.filter((f) => ui.isNum(from, f));
    modal(T('ربط أداتين', 'Connect two tools'), `
      <div class="wide pairing"><b>${esc(from.name)}</b>${I('arrow', 20)}<b>${esc(to.name)}</b>${btn(I('swap', 15) + T('عكس الاتجاه', 'Swap'), 'edSwap', from.id + '|' + to.id, 'sm')}</div>
      <p class="wide muted">${T('كل سجل في', 'Each record in')} «${esc(from.name)}» ${T('سيختار سجلاً من', 'will pick a record from')} «${esc(to.name)}».</p>
      ${field(T('اسم حقل الربط', 'Link field name'), 'name', 'required maxlength="40"', to.name)}
      <fieldset class="wide"><legend>${T('اجلب تلقائياً من السجل المختار', 'Fetch automatically from the picked record')}</legend>${fetchable.map((f) => check(esc(L(f)), 'get_' + f.k, f.type === 'money')).join('') || `<p class="muted">${T('لا توجد حقول قابلة للجلب', 'Nothing to fetch')}</p>`}</fieldset>
      <fieldset class="wide"><legend>${T('اعرض في', 'Show back in')} «${esc(to.name)}»</legend>${check(T('عدد السجلات المرتبطة', 'Number of linked records'), 'count', true)}${sums.map((f) => check(T('مجموع ', 'Sum of ') + esc(L(f)), 'sum_' + f.k, false)).join('')}</fieldset>`,
    (form) => {
      const d = data(form);
      if (/[{}]/.test(d.name)) return fail(form, T('لا تستخدم الأقواس في الاسم', 'Do not use braces in the name'));
      C.connect(co(), from, to, { name: d.name, fetch: fetchable.filter((f) => d['get_' + f.k]).map((f) => f.k), sums: sums.filter((f) => d['sum_' + f.k]).map((f) => f.k), count: !!d.count, countLabel: T('عدد ', 'Count of ') + from.name });
      state.sel = from.id; save(); closeModal(); render(); toast(T('تم الربط', 'Connected'));
    }, T('ربط', 'Connect'));
  }
  function unlink(ref) {
    const [id, key] = ref.split('|'), t = tool(id), f = t?.fields.find((x) => x.k === key);
    if (!f) return;
    const lost = C.dependents(co(), t, [key]).filter((x) => x.k !== key).map((x) => { const s = tool(x.tool); return `${s.name}: ${L(s.fields.find((y) => y.k === x.k))}`; });
    confirmBox(`${T('فك الربط بين', 'Disconnect')} «${esc(t.name)}» ${T('و', 'and')} «${esc(tool(f.target)?.name)}»?${lost.length ? `<br><small>${T('ستُحذف أيضاً', 'Also removes')}: ${lost.map(esc).join(T('، ', ', '))}</small>` : ''}`,
      () => { C.removeFields(co(), tool(id), [key]); save(); render(); });
  }

  /* ---------- adding sections and tools ---------- */
  const F = (ar, en, type = 'text', extra) => Object.assign({ k: 'f' + uid(), ar, en, type }, extra);
  const choices = (ar, en) => (document.documentElement.lang === 'en' ? en : ar);
  const status = () => F('الحالة', 'Status', 'status', { options: choices(['جديد', 'قيد التنفيذ', 'مكتمل'], ['New', 'In progress', 'Done']) });
  const SECTIONS = [
    ['sales', 'cart', 'المبيعات', 'Sales', () => [['فواتير المبيعات', 'Sales invoices', [F('العميل', 'Customer'), F('المبلغ', 'Amount', 'money'), F('التاريخ', 'Date', 'date')]]]],
    ['stock', 'box', 'المخزون', 'Inventory', () => [['الأصناف', 'Items', [F('الصنف', 'Item'), F('الكمية', 'Quantity', 'number'), F('حد الطلب', 'Reorder level', 'number'), F('السعر', 'Price', 'money')]]]],
    ['buy', 'download', 'المشتريات', 'Purchasing', () => [['الموردون', 'Suppliers', [F('المورد', 'Supplier'), F('الهاتف', 'Phone', 'phone')]], ['أوامر الشراء', 'Purchase orders', [F('البيان', 'Order'), F('المبلغ', 'Amount', 'money'), status()], 'board']]],
    ['crm', 'users', 'العملاء', 'Customers', () => [['سجل العملاء', 'Customers', [F('الاسم', 'Name'), F('الهاتف', 'Phone', 'phone'), F('البريد', 'Email', 'email')]]]],
    ['acc', 'chart', 'المحاسبة', 'Accounting', () => [['المقبوضات', 'Receipts', [F('البيان', 'Description'), F('المبلغ', 'Amount', 'money'), F('التاريخ', 'Date', 'date')]], ['المصاريف', 'Expenses', [F('البيان', 'Description'), F('المبلغ', 'Amount', 'money'), F('التاريخ', 'Date', 'date')]]]],
    ['hr', 'user', 'الموارد البشرية', 'People', () => [['الموظفون', 'Staff', [F('الاسم', 'Name'), F('المسمى', 'Job title'), F('الراتب', 'Salary', 'money')]]]],
    ['queue', 'screen', 'شاشة دور', 'Queue screen', () => [['الدور', 'Queue', [F('رقم الدور', 'Ticket', 'number'), F('الاسم', 'Name'), F('الحالة', 'Status', 'status', { options: choices(['بالانتظار', 'يُخدم الآن', 'انتهى'], ['Waiting', 'Serving', 'Done']) })], 'queue']]],
    ['tasks', 'board', 'المهام والمتابعة', 'Tasks', () => [['المهام', 'Tasks', [F('المهمة', 'Task'), F('المسؤول', 'Assignee'), F('الموعد', 'Due', 'date'), status()], 'board']]],
    ['empty', 'folder', 'قسم فارغ', 'Empty section', () => []]
  ];
  const newTool = (d, name, fields, viewType = 'table') => { const t = { id: uid(), name, view: viewType, fields, rows: [], flow: [] }; d.tools.push(t); return t; };
  function addSection(key) {
    const s = SECTIONS.find((x) => x[0] === key);
    const name = choices(s[2], s[3]);
    const d = { id: uid(), name: key === 'empty' ? choices('قسم جديد', 'New section') : name, tools: [] };
    co().depts.push(d);
    s[4]().forEach(([ar, en, fields, v]) => newTool(d, choices(ar, en), fields, v));
    state.sel = d.tools[0]?.id || '';
    save(); closeModal(); render(); reveal(d);
    toast(T('أضيف القسم: ', 'Section added: ') + d.name);
    if (key === 'empty') ui.renameDept(d.id);
  }
  function addMenu() {
    modal(T('إضافة قسم أو أداة', 'Add a section or tool'), `
      <div class="wide tiles">${SECTIONS.map(([k, icon, ar, en]) => `<button type="button" class="tileb" data-a="edSection" data-id="${k}">${I(icon, 24)}<span>${esc(T(ar, en))}</span></button>`).join('')}</div>
      ${co().depts.length ? `<div class="wide">${btn(I('plus', 16) + T('أداة داخل قسم موجود', 'Tool inside an existing section'), 'edAddTool', co().depts[0].id, 'block')}</div>` : ''}`, null);
  }
  function addToolMenu(deptId) {
    modal(T('أداة جديدة', 'New tool'), `${select(T('القسم', 'Section'), 'dept', co().depts.map((d) => [d.id, d.name]), deptId)}
      ${field(T('اسم الأداة الفارغة', 'Blank tool name'), 'name', 'maxlength="80"')}
      <div class="wide">${btn(I('grid', 16) + T('أو اختر من فهرس القوالب', 'Or pick from the catalog'), 'edCatalog', '', 'block')}</div>`, (form) => {
      const d = data(form);
      if (!d.name) return fail(form, T('اكتب اسم الأداة أو اختر من الفهرس', 'Type a name or pick from the catalog'));
      const t = newTool(dept(d.dept), d.name, [F('الاسم', 'Name')]);
      state.sel = t.id; save(); closeModal(); render(); reveal(dept(d.dept));
    }, T('إنشاء', 'Create'));
  }
  // Scroll the canvas to something that was just added.
  function reveal(d) {
    const c = document.querySelector('.canvas'), f = frameOf(d), z = state.zoom || 1;
    if (c && c.scrollTo) c.scrollTo({ left: c.querySelector('.sizer')?.offsetLeft + f.x * z - 20, top: f.y * z - 20 });
  }

  function program() {
    const rules = allTools().flatMap((x) => x.fields.filter((f) => ['link', 'lookup', 'rollup', 'formula'].includes(f.type)).map((f) => ui.ruleText(x, f)));
    modal(T('برنامج الربط', 'Connection program'), `<div class="wide code">${rules.map((r, i) => `<div><span>${i + 1}</span><code>${esc(r)}</code></div>`).join('') || `<p class="muted">${T('لا توجد قواعد بعد.', 'No rules yet.')}</p>`}</div>`, null);
  }
  function fit() {
    const c = document.querySelector('.canvas'), size = worldSize();
    if (!c?.clientWidth) return 1;
    return Math.max(c.clientWidth < 600 ? 0.6 : 0.45, Math.min(1, (c.clientWidth - 8) / size.w));
  }
  const clampZoom = (z) => Math.round(Math.max(0.35, Math.min(1.6, z)) * 100) / 100;

  /* ---------- pointer and field events (bound after each render) ---------- */
  function mount(root) {
    const editor = root.querySelector('.editor');
    if (!editor) return;
    track();
    const canvas = editor.querySelector('.canvas:not(.blank)');
    if (canvas) {
      if (!state.zoom) { state.zoom = clampZoom(fit()); if (state.zoom !== 1) return render(); }
      if (state.scroll) { canvas.scrollLeft = state.scroll.x; canvas.scrollTop = state.scroll.y; }
      else if (rtl() && co().depts.length) canvas.scrollLeft = Math.max(0, (Math.max(...co().depts.map((d) => { const f = frameOf(d); return f.x + f.w; })) + 24) * state.zoom - canvas.clientWidth);
      canvas.addEventListener('scroll', () => (state.scroll = { x: canvas.scrollLeft, y: canvas.scrollTop }));
      bind(canvas);
    }
    editor.querySelectorAll('[data-insp]').forEach((el) => el.addEventListener('change', () => {
      const t = tool(state.sel), v = el.value.trim();
      if (!t) return render();
      if (el.dataset.insp === 'money') { if (v) t.money = v; else delete t.money; save(); return render(); }
      if (el.dataset.insp === 'cur') { if (v) t.cur = v; else delete t.cur; save(); return render(); }
      if (el.dataset.insp === 'rate') { const r = parseFloat(v); if (r > 0) t.rate = r; else delete t.rate; save(); return render(); }
      if (el.dataset.insp === 'vat') { const r = parseFloat(v); if (r > 0 && r <= 100) t.vat = r; else delete t.vat; save(); return render(); }
      if (el.dataset.insp === 'stkItem' || el.dataset.insp === 'stkQty' || el.dataset.insp === 'stkDir') { t.stockMove = t.stockMove || {}; if (el.dataset.insp === 'stkItem') { if (v) t.stockMove.item = v; else delete t.stockMove.item; } else if (el.dataset.insp === 'stkQty') { if (v) t.stockMove.qty = v; else delete t.stockMove.qty; } else t.stockMove.dir = v || 'in'; if (!t.stockMove.item || !t.stockMove.qty) delete t.stockMove; save(); return render(); }
      if (el.dataset.insp === 'stockQty') { if (v) t.stockQty = v; else delete t.stockQty; save(); return render(); }
      if (el.dataset.insp === 'lowAt') { const r = parseFloat(v); if (r > 0) t.lowAt = r; else delete t.lowAt; save(); return render(); }
      if (el.dataset.insp === 'docStage') { if (v) t.docStage = v; else { delete t.docStage; delete t.docPrefix; delete t.chainNext; } save(); return render(); }
      if (el.dataset.insp === 'chainNext') { if (v) t.chainNext = v; else delete t.chainNext; save(); return render(); }
      if (el.dataset.insp === 'docPrefix') { const px = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); if (px) t.docPrefix = px; else delete t.docPrefix; save(); return render(); }
      if (el.dataset.insp === 'req') { const f = t.fields.find((x) => x.k === el.dataset.k); if (f) { if (el.checked) f.req = 1; else delete f.req; } save(); return render(); }
      if (!v) return render();
      if (el.dataset.insp === 'name') t.name = v;
      if (el.dataset.insp === 'view') {
        if (v === 'queue') C.ensureQueue(t, { ticket: T('رقم الدور', 'Ticket'), status: T('حالة الدور', 'Queue status'), states: choices(['بالانتظار', 'يُخدم الآن', 'انتهى'], ['Waiting', 'Serving', 'Done']) });
        else {
          if (v === 'board' && !t.fields.some((f) => f.type === 'status')) t.fields.push({ ...status(), k: 'f' + uid() });
          t.view = v;
        }
      }
      if (el.dataset.insp === 'dept') {
        const from = deptOf(t.id), to = dept(v);
        if (from !== to) { from.tools = from.tools.filter((x) => x !== t); delete t.pos; to.tools.push(t); }
      }
      save(); render();
    }));
  }
  function bind(canvas) {
    const world = canvas.querySelector('.world'), ghost = world.querySelector('.ghost');
    let moved = false;
    const redraw = () => { const svg = world.querySelector('.edges'); svg.querySelectorAll('.edge').forEach((e) => e.remove()); ghost.insertAdjacentHTML('beforebegin', edgesSvg()); };
    canvas.addEventListener('pointerdown', (e) => {
      moved = false;
      const port = e.target.closest('[data-port]'), node = e.target.closest('[data-node]'), head = e.target.closest('[data-frame]');
      if (e.button > 0 || (!port && !node && (!head || e.target.closest('button')))) return;
      const z = state.zoom || 1, sx = e.clientX, sy = e.clientY;
      const items = port ? [] : (node ? [tool(node.dataset.node)] : dept(head.dataset.frame).tools.length ? dept(head.dataset.frame).tools : [dept(head.dataset.frame)])
        .map((x) => ({ x, p: { x: +x.pos.x, y: +x.pos.y } }));
      // Keep dragged items on the canvas without squashing a group together.
      const minDx = items.length ? PAD - Math.min(...items.map((i) => i.p.x)) : 0, minDy = items.length ? HEAD - Math.min(...items.map((i) => i.p.y)) : 0;
      const move = (ev) => {
        if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        moved = true;
        if (port) {
          const a = at(tool(port.dataset.port)), r = world.getBoundingClientRect();
          ghost.setAttribute('d', `M${a.x + W / 2} ${a.y + H} L${(ev.clientX - r.left) / z} ${(ev.clientY - r.top) / z}`);
          return;
        }
        const dx = Math.max(minDx, (ev.clientX - sx) / z), dy = Math.max(minDy, (ev.clientY - sy) / z);
        items.forEach(({ x, p }) => {
          x.pos = { x: Math.round(p.x + dx), y: Math.round(p.y + dy) };
          const el = world.querySelector(`[data-node="${x.id}"]`);
          if (el) { el.style.left = x.pos.x + 'px'; el.style.top = x.pos.y + 'px'; }
        });
        redraw();
      };
      const up = (ev) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        ghost.setAttribute('d', '');
        if (!moved) return;
        if (port) {
          const target = ev.type === 'pointerup' && document.elementFromPoint?.(ev.clientX, ev.clientY)?.closest('[data-node]');
          if (target) connectModal(port.dataset.port, target.dataset.node);
        } else { save(); render(); }
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
    const activate = (target) => {
      const port = target.closest('[data-port]'), node = target.closest('[data-node]'), edge = target.closest('[data-edge]');
      if (port) { state.from = state.from === port.dataset.port ? '' : port.dataset.port; return render(); }
      if (node) {
        if (state.from && state.from !== node.dataset.node) return connectModal(state.from, node.dataset.node);
        state.sel = node.dataset.node; return render();
      }
      if (edge) return unlink(edge.dataset.edge);
    };
    canvas.addEventListener('click', (e) => { if (moved) { moved = false; return; } if (!e.target.closest('[data-a]')) activate(e.target); });
    canvas.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) { e.preventDefault(); activate(e.target); } });
  }

  /* ---------- template gallery ---------- */
  const SUGGEST = { retail: ['clothing', 'grocery', 'electronics'], food: ['restaurant', 'cafe', 'bakery'], health: ['clinic', 'dental', 'pharmacy'], edu: ['school', 'institute', 'nursery'], construct: ['contracting', 'maintenance'], realestate: ['realestate'], logistics: ['logistics', 'delivery'], factory: ['factory', 'workshop'], tech: ['software'], beauty: ['salon'], auto: ['garage', 'carrental', 'carwash'], farm: ['farm', 'livestock'], hotel: ['hotel', 'travel'], law: ['law', 'consulting', 'accounting'], events: ['events', 'photo'], gym: ['gym'], charity: ['charity'], media: ['marketing', 'photo'], trade: ['importer', 'wholesale'], other: ['general', 'office'] };
  const counts = {};
  const toolCount = (type, level) => (counts[type + level] ||= TPL.build(type, level, 'ar', uid).reduce((s, d) => s + d.tools.length, 0));
  const card = (x) => `<article class="panel tplcard"><h3>${esc(L(x))}</h3><small>${esc(L(x.op))} · ${esc(L(x.item))}${x.queue ? ' · ' + T('شاشة دور', 'queue screen') : ''}</small>
    <div class="levels">${TPL.levels.map((l) => `<button type="button" class="level" data-a="tplView" data-id="${x.id}|${l.id}"><span>${esc(L(l))}</span><small>${toolCount(x.id, l.id)} ${T('أدوات', 'tools')}</small></button>`).join('')}</div></article>`;
  function galleryList() {
    const q = state.q.toLowerCase();
    const found = TPL.types.filter((x) => (!state.group || x.group === state.group) && (!q || [x.ar, x.en, x.item.ar, x.item.en].join(' ').toLowerCase().includes(q)));
    const suggested = !q && !state.group ? (SUGGEST[co().industry] || []).map((id) => TPL.types.find((x) => x.id === id)).filter(Boolean) : [];
    if (!found.length) return `<p class="muted">${T('لا يوجد نوع بهذا الاسم. اختر «نشاط عام» ثم عدّله في المحرر.', 'No such type. Pick "General business" and adjust it in the editor.')}</p>${`<div class="cards">${card(TPL.types[0])}</div>`}`;
    return (suggested.length ? `<h2 class="section">${T('مقترحة لمجال شركتك', 'Suggested for your industry')}</h2><div class="cards">${suggested.map(card).join('')}</div>` : '')
      + TPL.groups.map((g) => { const list = found.filter((x) => x.group === g.id); return list.length ? `<h2 class="section">${esc(L(g))}</h2><div class="cards">${list.map(card).join('')}</div>` : ''; }).join('');
  }
  function gallery() {
    reset();
    return ui.pageHead(T('القوالب الجاهزة', 'Ready templates'), `${TPL.types.length} ${T('نوع نشاط، لكل نوع ثلاثة قوالب تعدّلها في المحرر.', 'business types, three templates each, all editable.')}`, btn(I('tool', 17) + T('المحرر', 'Editor'), 'go', 'builder'))
      + `<label class="search">${I('search', 17)}<input data-tplsearch placeholder="${T('ابحث عن نشاطك…', 'Search your business…')}" value="${esc(state.q)}"></label>
      <div class="actions filters">${[{ id: '', ar: 'الكل', en: 'All' }, ...TPL.groups].map((g) => btn(esc(L(g)), 'tplGroup', g.id, 'sm chipbtn ' + (state.group === g.id ? 'on' : ''))).join('')}</div><div id="gallery">${galleryList()}</div>`;
  }
  function preview(ref) {
    const [id, level] = ref.split('|'), type = TPL.types.find((x) => x.id === id), info = TPL.levels.find((l) => l.id === +level);
    const lang = document.documentElement.lang === 'en' ? 'en' : 'ar';
    const depts = TPL.build(id, +level, lang, uid);
    const has = co().depts.length;
    modal(esc(L(type)) + ' — ' + esc(L(info)), `<p class="wide muted">${esc(lang === 'en' ? info.den : info.dar)}</p>
      <div class="wide preview">${depts.map((d) => `<section><b>${I('folder', 15)}${esc(d.name)}</b><ul>${d.tools.map((t) => `<li>${esc(t.name)}${t.flow.length ? ` <span class="badge wait">${t.flow.length} ${T('توقيع', 'signatures')}</span>` : ''}</li>`).join('')}</ul></section>`).join('')}</div>
      ${has ? `<div class="wide">${check(T('احذف أقسامي الحالية وسجلاتها أولاً', 'Delete my current sections and their records first'), 'replace', false)}</div>` : ''}`,
    (form) => {
      const apply = (replace) => {
        if (replace) { C.removeTools(co(), allTools().map((t) => t.id)); co().depts = []; }
        const taken = new Set(co().depts.map((d) => d.name));
        depts.forEach((d) => { let n = d.name, i = 2; while (taken.has(n)) n = d.name + ' ' + i++; d.name = n; });
        const hadTools = co().depts.length;
        co().depts.push(...depts);
        if (!hadTools) arrange(true);
        state.zoom = 0; state.scroll = null; state.sel = ''; save(); ui.go('builder');
        toast(T('القالب جاهز. حدّد الموقّعين من البطاقات أو من «مسارات التوقيع».', 'Template ready. Choose signers on the cards or in Signature flows.'));
      };
      const replace = !!data(form).replace;
      closeModal();
      if (replace) confirmBox(T('سيُحذف كل ما في أقسامك الحالية نهائياً. متابعة؟', 'Everything in your current sections will be deleted. Continue?'), () => apply(true));
      else apply(false);
    }, T('استخدام القالب', 'Use template'));
  }

  const actions = {
    edAdd: () => addMenu(),
    edSection: (k) => addSection(k),
    edAddTool: (id) => addToolMenu(id),
    edCatalog: () => { const id = document.querySelector('#bp-dlg [name=dept]').value; closeModal(); ui.catalogModal(id); },
    edArrange: () => { arrange(true); state.scroll = null; save(); render(); },
    edUndo: () => undo(),
    edProgram: () => program(),
    edZoom: (dir) => { state.zoom = clampZoom(dir === 'fit' ? fit() : (state.zoom || 1) + (dir === 'in' ? 0.15 : -0.15)); if (dir === 'fit') state.scroll = null; render(); },
    edClose: () => { state.sel = ''; render(); },
    edCancel: () => { state.from = ''; render(); },
    edConnect: (id) => { state.from = id; state.sel = ''; render(); },
    edSwap: (ref) => { const [a, b] = ref.split('|'); closeModal(); connectModal(b, a); },
    edUnlink: (ref) => unlink(ref),
    edColor: (c) => { const t = tool(state.sel); if (t) { t.color = c; save(); render(); } },
    edFieldUp: (k) => { const list = tool(state.sel).fields, i = list.findIndex((f) => f.k === k); if (i > 1) { list.splice(i - 1, 0, list.splice(i, 1)[0]); save(); render(); } },
    edFieldName: (k) => {
      const t = tool(state.sel), f = t.fields.find((x) => x.k === k);
      ui.nameModal(T('اسم الحقل', 'Field name'), L(f), (name) => {
        if (/[{}]/.test(name) || t.fields.some((x) => x !== f && [x.ar, x.en].includes(name))) return toast(T('الاسم مكرر أو فيه أقواس', 'Name is duplicated or has braces'), true);
        // Keep formulas working when a referenced field is renamed.
        t.fields.filter((x) => x.type === 'formula').forEach((x) => [f.ar, f.en].forEach((old) => (x.formula = x.formula.split('{' + old + '}').join('{' + name + '}'))));
        f.ar = f.en = name; save(); render();
      });
    },
    edCopy: (id) => {
      const t = tool(id), d = deptOf(id);
      const { rows, pos, ...rest } = t;
      const copy = JSON.parse(JSON.stringify(rest));
      copy.id = uid(); copy.name = t.name + T(' (نسخة)', ' (copy)'); copy.rows = []; copy.flow = (copy.flow || []).map((s) => ({ ...s, id: uid() }));
      copy.fields = copy.fields.filter((f) => f.type !== 'rollup'); // totals belong to tools that point at the original
      d.tools.push(copy); state.sel = copy.id; save(); render();
    },
    tplView: (ref) => preview(ref),
    tplGroup: (id) => { state.group = id; render(); }
  };

  return { view, gallery, mount, actions, select: (id) => (state.sel = id), selected: () => state.sel, search: (q) => { state.q = q; document.getElementById('gallery').innerHTML = galleryList(); } };
};
})();
