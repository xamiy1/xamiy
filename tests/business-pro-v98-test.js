/* End-to-end probe for BP v96-v98: document chain, recurring records, bulk import,
   batch(FEFO)+serial stock, stocktake, payroll payslips/advances, coupons+loyalty,
   double-entry journal (auto-post, reversal, manual, backfill), trial balance /
   balance sheet reports, CRM pipeline panel and notifications. Drives the real UI in jsdom. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { webcrypto } = require('crypto');
const { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const dom = new JSDOM(read('business-pro/index.html').replace(/<script[^>]*><\/script>/g, ''), { url: 'https://xamiy.com/business-pro/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window, d = w.document;
const errors = [];
w.addEventListener('error', (e) => errors.push(e.message));
Object.defineProperty(w, 'crypto', { value: webcrypto });
w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
w.scrollTo = () => {};
w.open = () => null; // print windows are stubbed in jsdom
const gradient = { addColorStop: () => {} };
const context = new Proxy({}, { get: (o, k) => (k in o ? o[k] : /Gradient$/.test(String(k)) ? () => gradient : () => {}), set: (o, k, v) => ((o[k] = v), true) });
w.HTMLCanvasElement.prototype.getContext = () => context;
w.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
w.speechSynthesis = { speak: () => {}, cancel: () => {}, getVoices: () => [{ lang: 'en-GB' }] };
['business-pro-catalog.js', 'business-pro-core.js', 'business-pro-templates.js', 'business-pro-editor.js', 'business-pro-stats.js', 'business-pro-contact.js', 'business-pro-scene.js', 'business-pro-office.js', 'business-pro-presentations.js'].forEach((f) => w.eval(read('assets/js/' + f)));

/* ---------- seed a company built from the retail level-3 template ---------- */
const pad = (n) => String(n).padStart(2, '0');
const iso = (dt) => dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
const plus = (days) => { const x = new Date(); x.setDate(x.getDate() + days); return iso(x); };
const todayS = iso(new Date()), monthS = todayS.slice(0, 7);
let idc = 0;
const depts = w.BPTemplates.build('general', 3, 'ar', () => 'u' + (++idc));
const allT = () => depts.flatMap((x) => x.tools);
const tBy = (pred) => allT().find(pred);
const itemsT = tBy((t) => t.name === 'المنتجات');
const clientsT = tBy((t) => t.name === 'العملاء');
const quoteT = tBy((t) => t.docStage === 'quote');
const orderT = tBy((t) => t.docStage === 'order');
const invT = tBy((t) => t.docStage === 'invoice');
const dealsT = tBy((t) => t.fields.some((f) => f.ar === 'المرحلة'));
const staffT = tBy((t) => t.name === 'سجل الموظفين');
const attT = tBy((t) => t.name === 'الحضور');
const fk = (t, ar) => t.fields.find((f) => f.ar === ar).k;
const openK = fk(itemsT, 'رصيد أول المدة');
const itemApple = { id: 'item-apple', values: { [fk(itemsT, 'الاسم')]: 'تفاحة', [fk(itemsT, 'السعر')]: '10', [openK]: '100' }, batches: [{ id: 'b-soon', code: 'S1', qty: 5, exp: plus(10) }, { id: 'b-late', code: 'L1', qty: 10, exp: plus(90) }] };
const itemPhone = { id: 'item-phone', values: { [fk(itemsT, 'الاسم')]: 'هاتف', [fk(itemsT, 'السعر')]: '500', [openK]: '3' }, serials: [{ id: 'sn1', code: 'SN-1', st: 'in' }, { id: 'sn2', code: 'SN-2', st: 'in' }, { id: 'sn3', code: 'SN-3', st: 'in' }] };
itemsT.rows = [itemApple, itemPhone];
itemsT.stockQty = openK;
const whatKF = invT.fields.find((f) => f.type === 'link' && f.target === itemsT.id).k;
invT.stockMove = { item: whatKF, qty: fk(invT, 'الكمية'), dir: 'out' };
invT.fields.push({ k: 'fcoupon98', ar: 'كوبون', en: 'Coupon', type: 'text' });
invT.fields.push({ k: 'fserial98', ar: 'الرقم التسلسلي', en: 'Serial', type: 'text' });
const client1 = { id: 'client-1', values: { [fk(clientsT, 'الاسم')]: 'عميل أول', [fk(clientsT, 'الهاتف')]: '111' } };
clientsT.rows = [client1];
const staff1 = { id: 'staff-1', values: { [fk(staffT, 'الاسم')]: 'سارة' } };
staffT.rows = [staff1];
attT.rows = [{ id: 'att-1', done: true, values: { [fk(attT, 'البيان')]: 'حضور', [fk(attT, 'الموظف')]: 'staff-1', [fk(attT, 'التاريخ')]: todayS, [fk(attT, 'الساعات')]: '208', [fk(attT, 'ساعات إضافية')]: '10', [fk(attT, 'مكافأة')]: '100', [fk(attT, 'خصومات')]: '50' } }];
dealsT.rows = [{ id: 'deal-1', done: true, values: { [dealsT.fields[0].k]: 'صفقة ألف', [fk(dealsT, 'العميل')]: 'client-1', [fk(dealsT, 'قيمة الصفقة')]: '10000', [fk(dealsT, 'احتمالية الإغلاق %')]: '40', [fk(dealsT, 'الإغلاق المتوقع')]: todayS, [fk(dealsT, 'المتابعة القادمة')]: plus(-2), [fk(dealsT, 'المرحلة')]: 'تفاوض' } }];
const emp = { id: 'emp98', name: 'سارة', title: 'محاسب', active: true, perms: {}, salary: 2080, advances: [{ id: 'adv98', at: monthS + '-05', amt: 300, note: '', repaid: 0 }] };
const company = { id: 'co98', name: 'شركة الاختبار', email: 'owner@test.co', ownerEmail: 'owner@test.co', owner: 'مالك', salt: 'salt98', industry: 'retail', kind: 'company', depts, employees: [emp], prefs: {}, created: todayS, coupons: [{ id: 'cp98', code: 'SAVE10', kind: 'pct', val: 10, exp: '', maxUses: 0, uses: 0, active: true }] };
w.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify({ companies: [company] }));
w.sessionStorage.setItem('xamiy-business-pro-session', JSON.stringify({ company: 'co98', role: 'owner' }));
w.eval(read('assets/js/business-pro.js'));

const $ = (s) => d.querySelector(s);
const $$ = (s) => [...d.querySelectorAll(s)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what) { for (let i = 0; i < 240; i++) { if (fn()) return; await sleep(25); } throw new Error('timeout: ' + what + ' | ' + d.body.textContent.slice(0, 700)); }
const click = (a, id) => { const el = $$('[data-a="' + a + '"]').find((x) => id === undefined || x.dataset.id === id); assert(el, 'button ' + a + ' ' + (id || '')); el.click(); };
function submit(values, form = $('#bp-dlg form')) {
  assert(form, 'dialog form');
  for (const [k, v] of Object.entries(values)) { const el = form.elements[k]; assert(el, 'input ' + k); if (el.type === 'checkbox') el.checked = !!v; else el.value = v; }
  form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
}
const db = () => JSON.parse(w.localStorage.getItem('xamiy-business-pro-v1'));
const comp = () => db().companies[0];
const tools = () => comp().depts.flatMap((x) => x.tools);
const toolNow = (name) => tools().find((t) => t.name === name);
const salesDept = () => comp().depts.find((x) => x.tools.some((t) => t.docStage === 'invoice'));
function openTool(t) { click('dept', comp().depts.find((x) => x.tools.some((y) => y.id === t.id)).id); click('tool', t.id); }
async function addRow(t, values) {
  openTool(t); click('addRow');
  const form = $('#bp-dlg form'); assert(form, 'row form for ' + t.name);
  submit(values, form);
  await sleep(30);
}
const ok = (m) => console.log('  ok  ' + m);
/* Sign whatever step is next using the values already stored (plus extras). */
async function signNext(t, extra = {}, rowId) {
  openTool(t);
  const freshT = toolNow(t.name);
  const pendingRow = (rowId && freshT.rows.find((r) => r.id === rowId)) || freshT.rows.find((r) => !r.done && !r.rejected && !r.voided) || freshT.rows[freshT.rows.length - 1];
  click('sign', pendingRow.id);
  const form = $('#bp-dlg form'); assert(form, 'sign form');
  const values = { ...extra };
  [...form.elements].forEach((el) => { if (el.name && !(el.name in values)) values[el.name] = el.type === 'checkbox' ? !!el.checked : el.value; });
  submit(values, form);
  await sleep(30);
}
const rowOf = (t, pred) => t.rows.find(pred);
const itemRow = (id) => toolNow('المنتجات').rows.find((r) => r.id === id);

(async () => {
  await until(() => $('[data-id="acct"]'), 'accounting nav');
  ok('boot as owner, accounting nav present');

  /* ----- v96: document chain quote -> order -> invoice ----- */
  const T = { quote: quoteT, order: orderT, inv: invT };
  const vals = (t) => Object.fromEntries(t.fields.filter((f) => !['formula', 'rollup', 'lookup'].includes(f.type)).map((f) => [f.k, '']));
  const qv = vals(T.quote);
  qv[fk(T.quote, 'البيان')] = 'عرض 1'; qv[fk(T.quote, 'التاريخ')] = todayS; qv[fk(T.quote, 'العميل')] = 'client-1'; qv[fk(T.quote, 'الصنف')] = 'item-apple'; qv[fk(T.quote, 'الكمية')] = '2';
  await addRow(T.quote, qv);
  let q = rowOf(toolNow(T.quote.name), (r) => r.values[fk(T.quote, 'البيان')] === 'عرض 1');
  assert(q && q.docNo === 'QT-0001', 'quote doc number QT-0001, got ' + (q && q.docNo));
  openTool(T.quote); click('convertDoc', q.id);
  let ord = rowOf(toolNow(T.order.name), (r) => r._fromRecur === undefined && r.values[fk(T.order, 'الكمية')] === '2');
  assert(ord && ord.docNo === 'SO-0001' && ord.values[fk(T.order, 'العميل')] === 'client-1', 'order SO-0001 copied customer/qty');
  openTool(T.quote);
  assert(!$$('[data-a="convertDoc"]').some((x) => x.dataset.id === q.id), 'convert button disappears after conversion (double-convert impossible)');
  assert(toolNow(T.order.name).rows.length === 1, 'exactly one order created');
  openTool(T.order); click('convertDoc', ord.id);
  const invs = toolNow(T.inv.name);
  const chainInv = invs.rows.find((r) => r.docNo === 'INV-0001');
  assert(chainInv && !chainInv.done, 'invoice INV-0001 created pending signatures');
  ok('v96 chain: QT-0001 -> SO-0001 -> INV-0001, double-convert refused');

  /* ----- v98 approval: coupon + loyalty + serials + journal ----- */
  const iv = vals(T.inv);
  iv[fk(T.inv, 'البيان')] = 'بيع هاتف'; iv[fk(T.inv, 'التاريخ')] = todayS; iv[fk(T.inv, 'العميل')] = 'client-1'; iv[fk(T.inv, 'الصنف')] = 'item-phone'; iv[fk(T.inv, 'الكمية')] = '2'; iv['fcoupon98'] = 'SAVE10'; iv['fserial98'] = 'SN-1, SN-2'; delete iv[fk(T.inv, 'الخصم')];
  await addRow(T.inv, iv);
  const phoneId = toolNow(T.inv.name).rows.find((r) => r.values[fk(T.inv, 'البيان')] === 'بيع هاتف').id;
  await signNext(T.inv, {}, phoneId); // addRow already signed step 1
  let c = comp();
  const phoneSale = c.depts.flatMap((x) => x.tools).find((t) => t.id === T.inv.id).rows.find((r) => r.values[fk(T.inv, 'البيان')] === 'بيع هاتف');
  assert(phoneSale.done, 'phone sale fully approved');
  assert(phoneSale._coupon && phoneSale._coupon.disc === 100, 'coupon 10% of 1000 = 100, got ' + JSON.stringify(phoneSale._coupon));
  assert(phoneSale.values[fk(T.inv, 'الخصم')] === '100', 'discount field increased by coupon');
  assert(c.coupons[0].uses === 1, 'coupon uses incremented');
  const cl = c.depts.flatMap((x) => x.tools).find((t) => t.name === 'العملاء').rows[0];
  assert(cl.points === '90', 'loyalty points floor(900/10)=90, got ' + cl.points);
  const phone = itemRow('item-phone');
  const openKF = phone.values; // values are strings
  assert(Number(openKF[openK]) === 1, 'phone stock 3-2=1, got ' + openKF[openK]);
  assert(phone.serials.find((s) => s.code === 'SN-1').st === 'out' && phone.serials.find((s) => s.code === 'SN-3').st === 'in', 'serials SN-1 out / SN-3 in');
  const je = (c.journal || []).filter((e) => e.src && e.src.rowId === phoneSale.id);
  assert(je.length === 1 && je[0].lines.reduce((s, l) => s + l.d, 0) === 900 && je[0].lines.reduce((s, l) => s + l.c, 0) === 900, 'journal Dr=Cr=900 for phone sale: ' + JSON.stringify(je));
  ok('v98 approve: coupon 100, points 90, serials consumed, journal balanced 900');

  /* ----- v97: FEFO batches + void reversal ----- */
  const av = vals(T.inv);
  av[fk(T.inv, 'البيان')] = 'بيع تفاح'; av[fk(T.inv, 'التاريخ')] = todayS; av[fk(T.inv, 'العميل')] = 'client-1'; av[fk(T.inv, 'الصنف')] = 'item-apple'; av[fk(T.inv, 'الكمية')] = '7'; delete av[fk(T.inv, 'الخصم')];
  await addRow(T.inv, av);
  const appleId = toolNow(T.inv.name).rows.find((r) => r.values[fk(T.inv, 'البيان')] === 'بيع تفاح').id;
  await signNext(T.inv, {}, appleId);
  c = comp();
  const appleSale = c.depts.flatMap((x) => x.tools).find((t) => t.id === T.inv.id).rows.find((r) => r.values[fk(T.inv, 'البيان')] === 'بيع تفاح');
  assert(appleSale.done, 'apple sale approved');
  let apple = itemRow('item-apple');
  assert(Number(apple.values[openK]) === 93, 'apple stock 100-7=93, got ' + apple.values[openK]);
  assert(apple.batches.find((b) => b.code === 'S1').qty === 0 && apple.batches.find((b) => b.code === 'L1').qty === 8, 'FEFO consumed soonest batch first');
  assert(appleSale._batchAlloc.length === 2 && appleSale._batchAlloc[0].qty === 5 && appleSale._batchAlloc[1].qty === 2, 'batch allocation recorded');
  openTool(T.inv); click('voidRow', appleSale.id);
  submit({ reason: 'اختبار الإبطال' }); await sleep(40);
  c = comp();
  apple = itemRow('item-apple');
  assert(Number(apple.values[openK]) === 100, 'stock restored on void');
  assert(apple.batches.find((b) => b.code === 'S1').qty === 5 && apple.batches.find((b) => b.code === 'L1').qty === 10, 'batches restored exactly on void');
  const jAll = c.journal || [];
  const orig = jAll.find((e) => e.src && e.src.rowId === appleSale.id && !e.reversalOf);
  const rev = jAll.find((e) => e.reversalOf === (orig && orig.id));
  assert(orig && orig.reversed && rev, 'journal reversal created on void, original not deleted');
  ok('v97 FEFO + void: batches and journal reversed exactly');

  /* ----- v96: recurring generation ----- */
  const rv = vals(T.inv);
  rv[fk(T.inv, 'البيان')] = 'فاتورة شهرية'; rv[fk(T.inv, 'التاريخ')] = plus(-40); rv[fk(T.inv, 'العميل')] = 'client-1'; rv[fk(T.inv, 'الصنف')] = 'item-apple'; rv[fk(T.inv, 'الكمية')] = '1'; delete rv[fk(T.inv, 'الخصم')]; rv['recurPer'] = 'month'; rv['recurEvery'] = '1'; rv['recurUntil'] = '';
  await addRow(T.inv, rv);
  await sleep(300);
  c = comp();
  const invNow = c.depts.flatMap((x) => x.tools).find((t) => t.id === T.inv.id);
  const tpl = invNow.rows.find((r) => r.values[fk(T.inv, 'البيان')] === 'فاتورة شهرية');
  const clones = invNow.rows.filter((r) => r._fromRecur === tpl.id);
  assert(tpl.recur && tpl.recur.next > todayS, 'template next advanced past today: ' + (tpl.recur && tpl.recur.next));
  assert(clones.length >= 1, 'recurring clones generated: ' + clones.length);
  assert(clones.every((r) => r.values[fk(T.inv, 'الكمية')] === '1' && !r._journalId), 'clones are clean pending copies');
  ok('v96 recurring: ' + clones.length + ' clone(s) generated, template rolled forward');

  /* ----- v96: bulk import ----- */
  const clientsTool = toolNow('العملاء');
  openTool(clientsTool); click('importOpen');
  const ta = $('[data-imptext]'); assert(ta, 'import textarea');
  ta.value = 'الاسم,الهاتف\nعميل مستورد,0555\n,بدون اسم\nعميل ثانٍ,0777';
  click('impPreview');
  assert($('[data-impmap]'), 'mapping rendered');
  submit({}); await sleep(40);
  c = comp();
  const names = c.depts.flatMap((x) => x.tools).find((t) => t.name === 'العملاء').rows.map((r) => r.values[fk(clientsTool, 'الاسم')]);
  assert(names.includes('عميل مستورد') && names.includes('عميل ثانٍ') && !names.includes(''), 'import added 2 valid rows, skipped nameless: ' + JSON.stringify(names));
  ok('v96 import: 2 rows added, invalid row skipped');

  /* ----- v97: stocktake ----- */
  openTool(toolNow('المنتجات'));
  click('stocktakeOpen');
  const cnt = $('[data-count="item-apple"]'); assert(cnt, 'stocktake input for apple');
  cnt.value = '97';
  submit({}); await sleep(40);
  c = comp();
  apple = c.depts.flatMap((x) => x.tools).find((t) => t.name === 'المنتجات').rows.find((r) => r.id === 'item-apple');
  assert(Number(apple.values[openK]) === 97, 'stocktake corrected apple to 97, got ' + apple.values[openK]);
  const adjT = c.depts.flatMap((x) => x.tools).find((t) => t.stockAdjTool === toolNow('المنتجات').stockAdjTool && t.id !== toolNow('المنتجات').id) || c.depts.flatMap((x) => x.tools).find((t) => t.name === 'تسويات المخزون');
  assert(adjT && adjT.rows.length === 4 - 3 && adjT.rows[0].values[adjT.adjDeltaK] === '-3', 'one adjustment row of -3: ' + JSON.stringify(adjT && adjT.rows));
  ok('v97 stocktake: diff -3 posted as adjustment, stock corrected');

  /* ----- v97: payroll payslip + advances ----- */
  click('go', 'staff');
  click('payslip', 'emp98');
  submit({});
  await sleep(200);
  c = comp();
  let e1 = c.employees.find((e) => e.id === 'emp98');
  assert(e1.payslips.length === 1 && e1.payslips[0].month === monthS, 'payslip generated for current month');
  const slip = e1.payslips[0];
  assert(slip.base === 2080 && slip.otAmt === 150 && slip.gross === 2330 && slip.deduction === 50 && slip.advTake === 300 && slip.net === 1980, 'payslip math 2330-50-300=1980: ' + JSON.stringify(slip));
  assert(e1.advances[0].repaid === 300, 'advance marked repaid');
  click('payslip', 'emp98'); submit({}); await sleep(150);
  c = comp(); e1 = c.employees.find((e) => e.id === 'emp98');
  assert(e1.payslips.length === 1 && e1.advances[0].repaid === 300, 'regenerating same month is idempotent');
  click('adv', 'emp98');
  submit({ amt: '200', note: 'سلفة ثانية' }); await sleep(40);
  c = comp(); e1 = c.employees.find((e) => e.id === 'emp98');
  assert(e1.advances.length === 2, 'second advance recorded');
  click('payslip', 'emp98'); submit({}); await sleep(150);
  c = comp(); e1 = c.employees.find((e) => e.id === 'emp98');
  assert(e1.payslips[0].advTake === 500 && e1.payslips[0].net === 1780 && e1.advances[0].repaid === 300 && e1.advances[1].repaid === 200, 'regeneration rolls back then recovers both advances (300+200): ' + JSON.stringify(e1.payslips[0]));
  ok('v97 payroll: payslip 1980, idempotent regeneration, advance recovery');

  /* ----- v98: accounting screens ----- */
  click('go', 'acct');
  assert($('#bp main').textContent.includes('ميزان المراجعة'), 'trial balance shown');
  assert($('#bp main').textContent.includes('دفتر اليومية'), 'journal shown');
  click('acctManual');
  const accts = comp().accounts;
  const linesA = $$('[data-al-acct]');
  linesA[0].value = accts.find((a) => a.code === '1310').id;
  linesA[1].value = accts.find((a) => a.code === '4100').id;
  const ds = $$('[data-al-d]'), cs = $$('[data-al-c]');
  ds[0].value = '250'; cs[0].value = ''; ds[1].value = ''; cs[1].value = '250';
  submit({ ref: 'JE-TEST-1', desc: 'قيد اختبار', date: todayS });
  c = comp();
  assert((c.journal || []).some((e) => e.ref === 'JE-TEST-1'), 'balanced manual entry posted');
  click('acctManual');
  const la = $$('[data-al-acct]');
  la[0].value = accts.find((a) => a.code === '1310').id; la[1].value = accts.find((a) => a.code === '4100').id;
  const ds2 = $$('[data-al-d]'), cs2 = $$('[data-al-c]');
  ds2[0].value = '100'; cs2[0].value = ''; ds2[1].value = ''; cs2[1].value = '90';
  const before = (comp().journal || []).length;
  submit({ ref: 'JE-BAD', desc: 'غير متوازن', date: todayS });
  assert($('#bp-dlg .err'), 'unbalanced entry rejected with error');
  assert((comp().journal || []).length === before, 'no entry stored for unbalanced manual entry');
  click('close');
  click('acctBackfill'); await sleep(200);
  c = comp();
  const phoneEntries = (c.journal || []).filter((e) => e.src && e.src.rowId === phoneSale.id && !e.reversalOf);
  assert(phoneEntries.length === 1, 'backfill does not duplicate existing posting');
  let totD = 0, totC = 0;
  (c.journal || []).forEach((e) => (e.lines || []).forEach((l) => { totD += +l.d; totC += +l.c; }));
  assert(Math.abs(totD - totC) < 0.01, 'journal totals balance: ' + totD + ' vs ' + totC);
  ok('v98 accounting: manual balanced posted, unbalanced rejected, backfill idempotent, totals balance');

  /* ----- stats: balance sheet + CRM panel; notifications ----- */
  click('go', 'stats');
  const sel = $('[data-stmt="rpt"]'); assert(sel, 'statement selector');
  sel.value = 'bs';
  sel.dispatchEvent(new w.Event('change', { bubbles: true }));
  await sleep(150);
  const statTxt = $('#bp main').textContent;
  assert(statTxt.includes('مجموع الأصول'), 'balance sheet rendered in stats');
  assert(statTxt.includes('خط المبيعات'), 'CRM pipeline panel rendered');
  assert(statTxt.includes('4,000') || statTxt.includes('4000'), 'CRM weighted value 4000 shown');
  click('notifs');
  const nt = $('#bp-dlg').textContent;
  assert(nt.includes('دفعات قاربت على الانتهاء'), 'expiry section in notifications');
  assert(nt.includes('متابعات صفقات متأخرة'), 'follow-up section in notifications');
  ok('stats CRM + balance sheet; notifications carry expiry and follow-ups');

  assert(!/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/u.test(d.body.textContent), 'emoji on screen');
  assert(errors.length === 0, 'page errors: ' + errors.join(' | '));
  console.log('\nBUSINESS PRO v96-v98 PROBE ALL PASSED');
  process.exit(0);
})().catch((e) => { console.error('FAIL', e.message); console.error(d.body.textContent.slice(0, 900)); process.exit(1); });
