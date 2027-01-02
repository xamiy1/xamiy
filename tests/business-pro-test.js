/* End-to-end check of XAMİY Business Pro in jsdom. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { webcrypto, createHash } = require('crypto');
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
// jsdom has no canvas or speech: a recording stand-in runs the real drawing code and catches its errors.
const gradient = { addColorStop: () => {} };
const context = new Proxy({}, { get: (o, k) => (k in o ? o[k] : /Gradient$/.test(String(k)) ? () => gradient : () => {}), set: (o, k, v) => ((o[k] = v), true) });
w.HTMLCanvasElement.prototype.getContext = () => context;
const spoken = [];
w.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
w.speechSynthesis = { speak: (u) => spoken.push(u), cancel: () => {}, getVoices: () => [{ lang: 'en-GB' }] };
w.eval(read('assets/js/business-pro-catalog.js'));
w.eval(read('assets/js/business-pro-core.js'));
w.eval(read('assets/js/business-pro-templates.js'));
w.eval(read('assets/js/business-pro-editor.js'));
w.eval(read('assets/js/business-pro-stats.js'));
w.eval(read('assets/js/business-pro-contact.js'));
w.eval(read('assets/js/business-pro-scene.js'));
w.eval(read('assets/js/business-pro-office.js'));
w.eval(read('assets/js/business-pro-presentations.js'));
const create = w.BPOffice;
w.BPOffice = (ui) => {
  const office = create(ui);
  w.BPTestSeats = (ids) => {
    ids.forEach((id) => office.place(id, 0, 0));
    const seats = [...office.layout().seats.values()];
    assert(seats.every((a, i) => seats.every((b, j) => i === j || Math.abs(a.x - b.x) >= 1.8 || Math.abs(a.z - b.z) >= 1.3)), 'desks overlap');
  };
  return office;
};
w.localStorage.setItem('xamiy', JSON.stringify({ users: { 'a@b.co': { pw: createHash('sha256').update('Secret123!').digest('hex'), name: 'Ali', plan: 'free', cur: 'USD', secs: ['personal', 'businesspro'], setup: 1, sec: 'personal' } }, sess: 'a@b.co', d: {}, p: { lang: 'ar', theme: 'dark', color: '#6c8cff', font: 'Cairo', bg: 'aurora', mo: 'slide', speed: 1, hover: 1, sound: 1 } }));
w.eval(read('assets/js/business-pro.js'));

const $ = (s) => d.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what) { for (let i = 0; i < 200; i++) { if (fn()) return; await sleep(25); } throw new Error('timeout: ' + what + ' | ' + d.body.textContent.slice(0, 600)); }
const click = (a, id) => { const el = [...d.querySelectorAll(`[data-a="${a}"]`)].find((x) => id === undefined || x.dataset.id === id); assert(el, 'button ' + a + ' ' + (id || '')); el.click(); };
function submit(values, form = $('#bp-dlg form') || $('#bp form')) {
  for (const [k, v] of Object.entries(values)) { const el = form.elements[k]; assert(el, 'input ' + k); if (el.type === 'checkbox') el.checked = !!v; else el.value = v; }
  form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
}
const open = (id) => { click('dept', comp().depts.find((x) => x.tools.some((t) => t.id === id)).id); click('tool', id); };
const db = () => JSON.parse(w.localStorage.getItem('xamiy-business-pro-v1'));
const comp = () => db().companies[0];
const tools = () => comp().depts.flatMap((x) => x.tools);
const ok = (m) => console.log('  ok  ' + m);
const main = () => $('#bp main').textContent;

const noEmoji = () => assert(!/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2190-\u21FF\u2300-\u23FF\uFE0F]/u.test(d.body.textContent), 'emoji on screen');
const tool = (name) => tools().find((t) => t.name === name);
const key16 = () => $('#bp-dlg code.key').textContent;
const values = (t, obj) => Object.fromEntries(Object.entries(obj).map(([label, v]) => [t.fields.find((f) => f.ar === label).k, v]));
async function loginEmployee(key) { click('go', 'employee'); submit({ key }); await until(() => $('[data-a="logout"]'), 'employee login'); }
async function loginOwner() { click('go', 'owner'); submit({ email: 'A@B.co', code: 'Abcd123!x' }); await until(() => $('[data-id="builder"]'), 'owner login'); }

(async () => {
  const cat = w.BPCatalog;
  assert(cat.templates.length >= 2000);
  assert(cat.templates.every((t) => { const f = t.build(); return new Set(f.map((x) => x.k)).size === f.length; }));
  ok(cat.templates.length + ' templates');
  noEmoji();
  /* Batch U2: in-BP Supabase account screens (no supabase-js in jsdom ->
     bpSupabase() is null -> forms must fail gracefully with a field error) */
  assert(d.querySelector('[data-id="accountLogin"]'), 'home doors include XAMİY account login');
  click('go', 'accountLogin');
  await until(() => $('form[data-f="accountLogin"]'), 'account login form');
  submit({ email: 'a@b.co', password: 'Secret123!' });
  await sleep(300);
  assert(($('form[data-f="accountLogin"] .err') || {}).textContent?.length, 'account login shows graceful error without supabase client');
  click('go', 'account');
  await until(() => $('form[data-f="account"]'), 'account register form');
  for (const f of ['fullName', 'email', 'password', 'coName', 'coAddress', 'coEmail', 'coIndustry']) assert($(`form[data-f="account"] [name="${f}"]`), 'account form field ' + f);
  submit({ fullName: 'QA User', email: 'qa@xamiy.test', password: 'Secret123!', coName: 'شركة الاختبار', coIndustry: 'retail' });
  await sleep(300);
  assert(($('form[data-f="account"] .err') || {}).textContent?.length, 'account register shows graceful error without supabase client');
  ok('batch U2 account screens render + graceful no-client failures');
  click('go', 'home'); await sleep(150);
  w.eval("history.replaceState(null, '', location.pathname)"); await sleep(50); /* footer anchors set location.hash; boot would honor it over the saved view on reboot */

  click('go', 'register');
  submit({ name: '<img src=x>شركة', industry: 'retail', address: 'إسطنبول', size: '5' });
  await until(() => $('[name=phone]'), 'step 2');
  submit({ phone: '+90 555', email: 'a@b.co', about: 'نبذة' });
  await until(() => $('[name=code]'), 'step 3');
  submit({ owner: 'Ali', code: 'abcdef', code2: 'abcdef' });
  await until(() => $('.err').textContent, 'weak code');
  submit({ owner: 'Ali', code: 'Abcd123!x', code2: 'ABCD123!X', agree: true });
  await until(() => $('code.key'), 'welcome');
  const firstKey = $('code.key').textContent;
  assert(/^X[A-Z2-9]{3}(-[A-Z2-9]{4}){3}$/.test(firstKey));
  const raw = w.localStorage.getItem('xamiy-business-pro-v1');
  assert(!raw.includes(firstKey) && !/abcd123/i.test(raw));
  const firstEmp = comp().employees[0];
  assert.strictEqual(firstEmp.keyHashFast, createHash('sha256').update(comp().salt + ':' + firstKey.replace(/[^A-Z0-9]/gi, '').toUpperCase()).digest('hex'), 'cloud fast key hash stored');
  assert.strictEqual(firstEmp.keyHashGlobal, createHash('sha256').update(firstKey.replace(/[^A-Z0-9]/gi, '').toUpperCase()).digest('hex'), 'global uniqueness fingerprint stored');
  const firstSnap = w.BPCore.memberSnapshot(comp(), firstEmp.id);
  assert(!('codeHash' in firstSnap) && !firstSnap.employees[0].sealed && !firstSnap.employees[0].keyHashFast && !firstSnap.employees[0].keyHashGlobal && firstSnap.employees[0].keyHash, 'member snapshot sanitized');
  assert(!$('#bp img'));
  ok('registration, X key, no plaintext secrets, escaping');
  // uniqueness is enforced, not hoped for: a forced collision is rejected and regenerated
  const TT = w.BPCore;
  const fakeCo = { salt: 'saltuniq1', employees: [] };
  const fe1 = { id: 'fu1' };
  const fk1 = await TT.setEmployeeKey(fakeCo, fe1, 'Abcd123!x');
  fakeCo.employees.push(fe1);
  assert.strictEqual(fe1.keyHashGlobal, createHash('sha256').update(fk1.replace(/[^A-Z0-9]/gi, '').toUpperCase()).digest('hex'));
  const abcK = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const fk1Bytes = Uint8Array.from([...fk1.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(1)].map((ch) => abcK.indexOf(ch)));
  const origGRV = w.crypto.getRandomValues.bind(w.crypto);
  let grvCalls = 0;
  w.crypto.getRandomValues = (arr) => { grvCalls++; if (grvCalls === 1) { arr.set(fk1Bytes); return arr; } return origGRV(arr); };
  try {
    const fe2 = { id: 'fu2' };
    const fk2 = await TT.setEmployeeKey(fakeCo, fe2, 'Abcd123!x');
    assert.notStrictEqual(fk2, fk1, 'colliding candidate rejected');
    assert(grvCalls >= 2, 'generator retried after collision');
    assert(fe2.keyHashGlobal !== fe1.keyHashGlobal);
    grvCalls = 0;
    const otherCo = { salt: 'saltuniq2', employees: [] };
    const fe3 = { id: 'fu3' };
    const fk3 = await TT.setEmployeeKey(otherCo, fe3, 'Abcd123!x', [{ salt: fakeCo.salt, emp: fe1 }, { salt: fakeCo.salt, emp: fe2 }]);
    assert(fk3 !== fk1 && fk3 !== fk2, 'cross-company collision rejected');
    assert(grvCalls >= 2, 'cross-company generator retried after collision');
  } finally { w.crypto.getRandomValues = origGRV; }
  const loopCo = { salt: 'saltuniq3', employees: [] };
  const loopKeys = [];
  for (let i = 0; i < 25; i++) {
    const le = { id: 'lu' + i };
    loopKeys.push(await TT.setEmployeeKey(loopCo, le, 'Abcd123!x'));
    loopCo.employees.push(le);
  }
  assert.strictEqual(new Set(loopKeys).size, 25, 'issued keys all distinct');
  assert.strictEqual(new Set(loopCo.employees.map((x) => x.keyHashGlobal)).size, 25, 'global fingerprints all distinct');
  ok('key uniqueness: forced collisions (same + cross company) rejected and regenerated');


  click('go', 'dash');
  assert($('.side') && $('[data-id="builder"]') && $('.widgets .widget'));

  // multiple companies/stores under the same main account, with switcher
  const firstId = comp().id;
  const sessCo = () => JSON.parse(w.sessionStorage.getItem('xamiy-business-pro-session')).company;
  assert(comp().ownerEmail === 'a@b.co', 'company linked to main account');
  assert(comp().kind === 'company', 'company kind stored');
  click('coswitch');
  await until(() => $('[data-a="coreg"]'), 'company switcher');
  click('coreg');
  submit({ name: 'متجر ثانٍ', industry: 'retail', address: 'أزمير', size: '2', kind: 'store' });
  await until(() => $('[name=phone]'), 'store step 2');
  submit({ phone: '+90 556', email: 'a@b.co', about: 'متجر' });
  await until(() => $('[name=code]'), 'store step 3');
  submit({ owner: 'Ali', code: 'Abcd123!x', code2: 'Abcd123!x', agree: true });
  await until(() => $('code.key'), 'store welcome');
  assert(db().companies.length === 2, 'two businesses under one account');
  assert(db().companies[1].kind === 'store' && db().companies[1].ownerEmail === 'a@b.co', 'store linked to same account');
  click('go', 'dash');
  assert(sessCo() === db().companies[1].id, 'session on second business');
  click('coswitch');
  await until(() => $('[data-a="coset"]'), 'switcher list');
  click('coset', firstId);
  await until(() => sessCo() === firstId, 'back on first company');
  ok('multiple companies/stores, company switcher, main-account linking');
  click('coswitch');
  await until(() => $('[data-a="coquick"]'), 'quick create entry');
  click('coquick');
  await until(() => $('[name=pass]'), 'quick form');
  submit({ name: 'شركة سريعة', kind: 'company', industry: 'retail', pass: 'WrongPass1!' });
  await until(() => $('.err').textContent, 'wrong account password rejected');
  submit({ name: 'شركة سريعة', kind: 'company', industry: 'retail', pass: 'Secret123!' });
  await until(() => $('code.key'), 'quick welcome');
  assert(db().companies.length === 3, 'quick-created third business');
  const qc = db().companies[2];
  assert(qc.ownerEmail === 'a@b.co' && qc.email === 'a@b.co' && qc.kind === 'company', 'quick business linked to main account');
  click('go', 'dash');
  assert(sessCo() === qc.id, 'session on quick-created company');
  click('coswitch');
  await until(() => $('[data-a="coset"]'), 'switcher after quick');
  click('coset', firstId);
  await until(() => sessCo() === firstId, 'back to first company after quick');
  ok('quick create from main account (password-derived owner code)');
  // every business type builds three consistent, linked templates
  const tpl = w.BPTemplates; let seq = 0;
  assert(tpl.types.length >= 50);
  for (const type of tpl.types) {
    let previous = 0;
    for (const level of [1, 2, 3]) for (const lang of ['ar', 'en']) {
      const company = { depts: tpl.build(type.id, level, lang, () => 'a' + seq++), employees: [] };
      const all = w.BPCore.allTools(company);
      for (const t of all) {
        assert.strictEqual(new Set(t.fields.map((f) => f.ar)).size, t.fields.length, type.id + ' duplicate field ' + t.name);
        for (const f of t.fields) {
          if (f.type === 'link') assert(w.BPCore.toolById(company, f.target), type.id + ' link');
          if (f.type === 'lookup') assert(t.fields.some((x) => x.k === f.via), type.id + ' lookup');
          if (f.type === 'rollup') assert(w.BPCore.toolById(company, f.source).fields.some((x) => x.k === f.via), type.id + ' rollup');
          if (f.type === 'formula') for (const m of f.formula.matchAll(/\{([^}]*)\}/g)) assert(t.fields.some((x) => x.ar === m[1]), type.id + ' formula ' + m[1]);
        }
      }
      if (lang === 'ar') { assert(all.length > previous, type.id + ' level ' + level); previous = all.length; }
    }
  }
  ok(tpl.types.length + ' business types, ' + tpl.types.length * 3 + ' valid templates');

  click('go', 'templates');
  assert(d.querySelectorAll('.tplcard').length >= 50);
  noEmoji();
  click('tplView', 'clothing|2'); submit({});
  const inv = () => tool('فواتير البيع'), prod = () => tool('المنتجات');
  await until(() => inv() && d.querySelectorAll('.node').length === tools().length, 'editor with template');
  assert.strictEqual(inv().flow.length, 2);
  assert(d.querySelectorAll('.edge').length >= 4 && d.querySelectorAll('.frame').length === comp().depts.length);
  noEmoji();
  ok('template opens in the visual editor with cards and connection lines');

  // inspector, rules and the + menu
  const node = (id) => $(`[data-node="${id}"]`).dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  node(inv().id);
  assert($('.inspector'));
  click('addBlock', 'formula'); submit({ label: 'خطأ', formula: 'alert(1)' });
  await until(() => $('#bp-dlg .err').textContent, 'bad formula'); click('close');
  click('addBlock', 'formula'); click('insert', '{الإجمالي}'); click('insert', '*'); $('#bp-dlg [name=formula]').value += ' 0.2';
  submit({ label: 'الضريبة' });
  await until(() => inv().fields.some((f) => f.ar === 'الضريبة'), 'tax rule');
  const count = tools().length, deptCount = comp().depts.length;
  click('edAdd'); click('edSection', 'queue');
  assert(comp().depts.length === deptCount + 1 && tool('الدور').view === 'queue');
  click('edAdd'); click('edSection', 'stock');
  const items = () => tool('الأصناف');
  const supplierId = tool('الموردون').id;
  click('edConnect', items().id); node(supplierId);
  await until(() => $('#bp-dlg [name=name]'), 'connect dialog');
  submit({});
  await until(() => items().fields.some((f) => f.type === 'link'), 'connected');
  const totals = () => tool('الموردون').fields.filter((f) => f.type === 'rollup' && f.source === items().id).length;
  assert.strictEqual(totals(), 1);
  click('edUnlink', items().id + '|' + items().fields.find((f) => f.type === 'link').k); submit({}); await sleep(5);
  assert(!items().fields.some((f) => f.type === 'link') && totals() === 0);
  click('edUndo'); assert(items().fields.some((f) => f.type === 'link') && totals() === 1, 'undo restores the link');
  node(items().id); click('delTool', items().id); await sleep(5); submit({}); await sleep(5); assert(!items());
  click('edUndo'); assert(items() && totals() === 1);
  click('delDept', comp().depts.at(-1).id); submit({}); await sleep(5);
  assert.strictEqual(tools().length, count + 1);
  ok('+ adds sections; cards connect, disconnect, delete and undo');

  const newEmployee = async (name, title) => {
    click('go', 'staff'); click('newEmp'); submit({ name, title, code: 'Abcd123!x' });
    await until(() => $('#bp-dlg code.key'), 'key for ' + name);
    const key = key16(); click('close');
    return { key, id: comp().employees.at(-1).id };
  };
  const manager = await newEmployee('سارة', 'مدير المبيعات');
  const accountant = await newEmployee('عمر', 'المحاسب');
  const clerk = await newEmployee('ليلى', 'المخزن');
  click('perms', clerk.id); submit({ [prod().id]: '3' });
  await until(() => comp().employees.at(-1).perms[prod().id] === 3, 'perms');
  const [s1, s2] = inv().flow;
  click('go', 'flows');
  for (const [step, who] of [[s1, manager], [s2, accountant]]) {
    d.querySelector(`[data-a="step"][data-step="${step.id}"]`).click();
    submit({ ['who_' + who.id]: true });
    await until(() => inv().flow.find((x) => x.id === step.id).who[0] === who.id, 'signer');
  }
  ok('employees and signers assigned');

  click('logout'); await loginEmployee(clerk.key);
  open(prod().id); click('addRow'); submit(values(prod(), { 'الاسم': 'قميص', 'السعر': '100' }));
  await until(() => prod().rows.length === 1, 'product');
  assert(!$(`[data-a="dept"]`) || !d.body.textContent.includes('فواتير البيع'));
  ok('permitted employee adds a product and cannot see invoices');

  const productId = prod().rows[0].id;
  click('logout'); await loginEmployee(manager.key);
  open(inv().id); click('addRow');
  assert(!$(`#bp-dlg [name="${inv().fields.find((f) => f.ar === 'الخصم').k}"]`), 'discount belongs to the accountant');
  submit(values(inv(), { 'البيان': 'محمد', 'الصنف': productId, 'الكمية': '3' }));
  await until(() => inv().rows.length === 1, 'invoice');
  assert.strictEqual(inv().rows[0].done, false);
  assert(!$('[data-a="sign"]'), 'manager cannot sign the second step');
  ok('sales manager creates; record stays pending');

  click('logout'); await loginOwner();
  open(prod().id);
  assert($('[data-a="addRow"]') && $('[data-a="editRow"]') && $('[data-a="delRow"]'), 'owner has full permissions');
  const sold = () => [...d.querySelectorAll('#records tbody tr td')].find((x) => x.dataset.label === 'المباع').textContent;
  assert.strictEqual(sold(), '0', 'pending sales do not count');
  // a later price change must not rewrite the invoice
  const db1 = db(); db1.companies[0].depts[0].tools[0].rows[0].values[prod().fields[1].k] = '999'; w.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify(db1));
  click('logout'); await loginEmployee(accountant.key);
  click('go', 'inbox'); click('sign', inv().rows[0].id);
  submit(values(inv(), { 'الخصم': '50' }));
  await until(() => inv().rows[0].done === true, 'approval');
  assert.deepStrictEqual(inv().rows[0].signs.map((s) => s.name), ['سارة', 'عمر']);
  open(inv().id);
  const cells = Object.fromEntries([...d.querySelectorAll('#records tbody tr td')].map((x) => [x.dataset.label, x.textContent]));
  assert.strictEqual(cells['سعر الوحدة'], '100'); assert.strictEqual(cells['الإجمالي'], '250'); assert.strictEqual(cells['الضريبة'], '50');
  assert(!$('[data-a="editRow"]'), 'approved records are locked');
  ok('accountant signs; values frozen, approved and locked');

  click('logout'); await loginOwner();
  open(prod().id); assert.strictEqual(sold(), '3');
  ok('approved sales roll up into products');

  // rejection, then removing a step
  click('logout'); await loginEmployee(manager.key);
  for (const n of ['مرفوضة', 'معلقة']) { open(inv().id); click('addRow'); submit(values(inv(), { 'البيان': n, 'الصنف': productId, 'الكمية': '1' })); await until(() => inv().rows.at(-1).values[inv().fields[0].k] === n, n); }
  click('logout'); await loginEmployee(accountant.key);
  click('go', 'inbox'); click('detail', inv().rows[1].id); click('close');
  click('sign', inv().rows[1].id); click('reject', inv().rows[1].id); submit({ reason: 'سعر خاطئ' });
  await until(() => inv().rows[1].rejected, 'rejected');
  click('logout'); await loginOwner();
  click('go', 'flows'); d.querySelector(`[data-a="stepDel"][data-step="${s2.id}"]`).click(); submit({});
  await until(() => inv().flow.length === 1, 'step removed');
  assert.strictEqual(inv().rows[2].done, true); assert.strictEqual(inv().rows[1].done, false);
  ok('rejection, and owner removing a step finalises waiting records only');

  // queue screen: a permitted employee issues and calls tickets
  click('go', 'staff'); click('perms', clerk.id); submit({ [prod().id]: '3', [tool('الدور').id]: '2' });
  await until(() => comp().employees.at(-1).perms[tool('الدور').id] === 2, 'queue perms');
  click('logout'); await loginEmployee(clerk.key);
  open(tool('الدور').id);
  click('qNew'); click('qNew'); click('qNext');
  assert.strictEqual($('.now strong').textContent, '1');
  click('qNext'); assert.strictEqual($('.now strong').textContent, '2');
  assert.strictEqual(tool('الدور').rows.length, 2);
  noEmoji();
  ok('queue screen issues and calls tickets');
  click('logout'); await loginOwner();

  // dashboard customisation and appearance
  click('go', 'dash'); click('customize');
  const before = d.querySelectorAll('.widget').length;
  click('widget', '');
  const sel = (n, v) => { const el = $(`#bp-dlg [name=${n}]`); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };
  sel('type', 'bar'); sel('source', inv().id);
  submit({ metric: inv().fields.find((f) => f.ar === 'الإجمالي').k, size: '4' });
  await until(() => d.querySelectorAll('.widget').length === before + 1 && $('.widget.s4 .chart rect'), 'chart');
  const added = comp().prefs.owner.widgets.at(-1).id;
  click('wUp', added); assert.strictEqual(comp().prefs.owner.widgets.at(-2).id, added);
  click('wDel', added); submit({}); await until(() => !d.querySelector('#bp-dlg').open, 'widget delete confirmed'); assert.strictEqual(d.querySelectorAll('.widget').length, before);
  noEmoji();
  click('go', 'settings');
  click('ui', 'light'); click('ui', '#22c55e'); click('ui', 'Tajawal'); click('ui', 'mesh');
  const h = d.documentElement;
  assert(h.dataset.theme === 'light' && h.dataset.bg === 'mesh' && h.style.getPropertyValue('--a') === '#22c55e' && h.style.getPropertyValue('--f').includes('Tajawal'));
  click('drawer'); assert($('.shell.open'));
  // v74/v101: no language button directly in the BP top bar — it lives in the ⋮ overflow menu (delegated handler retained)
  assert(!d.querySelector('.bar > [data-a="lang"]'), 'no direct lang button in BP top bar (v74)');
  assert(d.querySelector('.bar .topmenu [data-a="lang"]'), 'v101: language inside the BP overflow menu');
  assert(d.querySelector('.bar #topMenuBtn') && !d.querySelector('.bar .bellwrap'), 'v101: BP top bar uses the overflow menu (bell folded in)');
  w.localStorage.setItem('xamiy-bp-lang', 'en');
  const lb = d.createElement('button'); lb.dataset.a = 'lang'; d.body.appendChild(lb); lb.click(); lb.remove();
  assert.strictEqual(h.dir, 'ltr'); noEmoji();
  ok('custom statistics, appearance, drawer and English');

  // statistics: many charts, sample preview never stored.
  // v99: empty-state KPIs/panels are hidden — a bare stats screen shows only the
  // core income/spending/balance cards and no empty charts.
  click('go', 'stats');
  assert(d.querySelectorAll('.kpi').length >= 10);
  click('statPeriod', '12');
  assert.strictEqual(JSON.parse(w.localStorage.getItem('xamiy-bp-stat-filter-v1') || '{}').period, '12', 'v99: stats period filter persisted');
  assert(w.BPCore && typeof w.BPCore.ensureFont === 'function', 'v99: lazy font loader exported');
  assert(!read('business-pro/index.html').includes('family=Amiri'), 'v99: decorative fonts are no longer loaded eagerly in the BP shell');
  const stored = w.localStorage.getItem('xamiy-business-pro-v1');
  click('statDemo');
  assert($('.notice.demo') && d.querySelectorAll('.big-donut circle').length > 10 && d.querySelectorAll('.stat .bar-v').length > 10 && d.querySelectorAll('.kpi').length >= 10);
  assert.strictEqual(w.localStorage.getItem('xamiy-business-pro-v1'), stored, 'sample data is not saved');
  click('statDemo'); click('statPeriod', '0');
  const books = w.BPCore.ledger(comp());
  assert(books.some((x) => x.kind === 'in' && x.amount > 0), 'revenue from approved records');
  assert(main().includes(books.filter((x) => x.kind === 'in').reduce((n, x) => n + x.amount, 0).toLocaleString('en-US')));
  // audit batch B / obs 20: a missing FX rate must never silently count as 1.
  assert(w.BPCore.rateToBase({ cur: 'USD' }, { cur: 'EUR' }) === null, 'obs20: missing rate is null, not 1');
  assert(w.BPCore.rateToBase({ cur: 'EUR' }, { cur: 'EUR' }) === 1, 'obs20: same currency stays 1');
  assert(w.BPCore.rateToBase({ cur: 'USD' }, { cur: 'EUR', rate: 1.2 }) === 1.2, 'obs20: present rate is used');
  {
    const c20 = comp();
    const bt = books.find((x) => x.kind === 'in' && x.amount > 0);
    const t20 = bt && c20.depts.flatMap((d2) => d2.tools).find((t) => t.id === bt.tool.id);
    assert(t20, 'obs20: found the revenue tool');
    const oldCur = t20.cur, oldRate = t20.rate, oldCoCur = c20.cur;
    c20.cur = 'USD'; t20.cur = 'EUR'; delete t20.rate;
    const l20 = w.BPCore.ledger(c20).filter((x) => x.tool === t20);
    assert(l20.length && l20.every((x) => x.amount === null && x.rateMissing === true), 'obs20: ledger excludes missing-rate rows');
    t20.rate = 2;
    const l21 = w.BPCore.ledger(c20).filter((x) => x.tool === t20);
    assert(l21.length && l21.every((x) => x.amount !== null && !x.rateMissing), 'obs20: ledger converts rows when a rate exists');
    if (oldCur == null) delete t20.cur; else t20.cur = oldCur;
    if (oldRate == null) delete t20.rate; else t20.rate = oldRate;
    if (oldCoCur == null) delete c20.cur; else c20.cur = oldCoCur;
  }
  click('statSources'); submit({ [books[0].tool.id]: 'none' });
  await until(() => tools().find((t) => t.id === books[0].tool.id).money === 'none', 'money source choice');
  click('statSources'); submit({ [books[0].tool.id]: 'in' });
  const shift = w.BPCore.shiftState({ start: '22:00', end: '06:00' }, new Date(2026, 0, 1, 2, 30));
  assert(shift.on && shift.left === 210);
  assert.strictEqual(w.BPCore.shiftState({ start: '09:00', end: '17:00' }, new Date(2026, 0, 1, 8, 0)).until, 60);
  noEmoji();
  ok('statistics, profit, money sources, night shifts');

  // XCompany 2D: angles, close-up with greeting, computer screen, offices, moving desks, brand, building
  click('go', 'office');
  const active = () => comp().employees.filter((e) => e.active);
  const person = () => comp().employees.find((e) => e.id === manager.id);
  const stage = () => $('#office-frame');
  assert(stage() && d.querySelectorAll('.roster .hud-chip').length === active().length);
  assert.strictEqual(d.querySelectorAll('.angles .hud-chip').length, 6);
  for (let i = 0; i < 6; i++) { click('officeAngle', String(i)); assert.strictEqual(stage().dataset.cam, String(i + 1)); await sleep(70); }
  click('officeAngle', '0'); await sleep(1600);
  const canvas = () => $('#office-canvas');
  const pointer = (type, x, y) => canvas().dispatchEvent(new w.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }));
  // find a figure or desk by tapping across the picture
  let spot = null;
  for (let y = 120; y < 520 && !spot; y += 14) for (let x = 80; x < 900 && !spot; x += 14) { pointer('click', x, y); if ($('.closeup')) spot = { x, y }; }
  assert(spot, 'tapping the scene reaches an employee');
  click('officeFocus', ''); click('officeFocus', manager.id);
  assert(stage().dataset.mode === 'focus' && $('#office-frame .closeup h2') && $('#office-frame .closeup .job') && $('#shift-left').textContent && $('#office-frame .closeup [data-a="msgNew"]'), 'card is inside the video frame');
  assert($('.greet b').textContent.includes('Ali') && spoken.at(-1).text.includes(person().name), 'spoken greeting');
  assert.strictEqual(spoken.at(-1).lang, 'en-GB');
  click('officeScreen', manager.id);
  assert($('#office-frame .pc') && $('.pcco').textContent === comp().name && /not a live feed|وليس بثاً/.test($('.pcnote').textContent));
  click('officeScreen', ''); assert(!$('.pc') && $('.closeup'));
  click('officeShift', manager.id); submit({ start: '00:00', end: '23:59', company: false });
  await until(() => person().shift?.end === '23:59', 'shift saved');
  click('officeLook', manager.id); submit({ hair: 'hijab', glasses: true });
  await until(() => person().look?.hair === 'hijab', 'character saved');
  // a second office, and moving people and desks
  click('officeFocus', '');
  click('officeAdd'); submit({ name: 'Design room' });
  await until(() => comp().offices.length === 2 && d.querySelectorAll('.offices [data-a="officeRoom"]').length === 2, 'office added');
  const [first, second] = comp().offices;
  click('officeRoom', first.id); click('officeFocus', manager.id);
  const select = $('.closeup select[data-move]'); select.value = second.id; select.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.strictEqual(person().seat.o, second.id);
  assert.strictEqual(d.querySelectorAll('.roster .hud-chip').length, 1);
  click('officeArrange'); await sleep(1600);
  let moved = false;
  for (let y = 100; y < 520 && !moved; y += 16) for (let x = 100; x < 880 && !moved; x += 16) {
    pointer('pointerdown', x, y); pointer('pointermove', x + 90, y + 30); pointer('pointerup', x + 90, y + 30);
    moved = Number.isFinite(person().seat.x) && Math.abs(person().seat.x) + Math.abs(person().seat.z) > 0.5;
  }
  assert(moved, 'a desk can be dragged to a new place');
  const before2 = person().seat.x;
  click('officeFocus', manager.id);
  stage().dispatchEvent(new w.KeyboardEvent('keydown', { key: before2 > 0 ? 'ArrowLeft' : 'ArrowRight', bubbles: true }));
  assert.notStrictEqual(person().seat.x, before2, 'arrow keys move the desk');
  click('officeArrange');
  click('officeEdit', second.id); submit({ remove: true });
  await until(() => comp().offices.length === 1, 'office removed');
  assert(person().seat?.o === first.id && !Number.isFinite(person().seat.x) && d.querySelectorAll('.roster .hud-chip').length === active().length, 'people of a deleted room move to a room with space');
  // two desks can never be placed on top of each other
  click('officeAngle', '0');
  w.BPTestSeats(active().map((e) => e.id));
  // full screen: falls back where the browser has no element full screen, and survives a data change
  const frameNode = stage();
  click('officeFull'); assert(frameNode.classList.contains('faux-full'));
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'xamiy-business-pro-v1' }));
  assert(stage() === frameNode && frameNode.classList.contains('faux-full'), 'the frame is kept in full screen');
  click('officeFull'); assert(!frameNode.classList.contains('faux-full'));
  click('officeBrand'); submit({ ar: 'أزياء', en: 'Modern <b>Fashion</b>', fontAr: 'Lalezar', fontEn: 'Bebas Neue' });
  await until(() => comp().brand?.en === 'Modern <b>Fashion</b>', 'brand saved');
  click('officeFocus', manager.id); click('officeScreen', manager.id);
  assert($('.pcco').textContent === 'Modern <b>Fashion</b>' && !$('.pcco b') && $('.pcco').style.fontFamily.includes('Bebas'));
  click('officeScreen', ''); click('officeVoice');
  noEmoji();
  // the company name plate stays professional in both tabs
  assert($('.brandtag b') && $('.brandtag b').textContent === 'Modern <b>Fashion</b>' && $('.brandtag b').style.fontFamily.includes('Bebas'), 'brand plate inside');
  click('officeTab', 'out');
  assert($('.brandtag b') && $('.brandtag b').textContent === 'Modern <b>Fashion</b>', 'brand plate outside');
  click('officeTab', 'in');
  // rooms: at most six, six employees each; a code-less employee is roster only
  const officeOfId = (e) => comp().offices.some((o) => o.id === e.seat?.o) ? e.seat.o : comp().offices[0].id;
  const inRoom = (rid) => active().filter((e) => officeOfId(e) === rid).length;
  for (let i = 2; i <= 8; i++) {
    click('officeAdd'); submit({ name: 'Room ' + i });
    await until(() => comp().offices.length === i, 'room ' + i);
  }
  assert.strictEqual(comp().offices.length, 8, 'eight rooms created beside the main room (no room cap)');
  assert(!!d.querySelector('[data-a="officeAdd"]'), 'add-room button still present beyond six rooms');
  const [mainRoom, room2] = comp().offices;
  const addNoCode = async (name) => {
    click('go', 'staff'); click('newEmp'); submit({ name, title: 'Clerk', nocode: true });
    await until(() => comp().employees.some((e) => e.name === name), 'code-less employee ' + name);
    return comp().employees.find((e) => e.name === name);
  };
  while (inRoom(mainRoom.id) < 30) await addNoCode('Filler ' + inRoom(mainRoom.id));
  const fillers = comp().employees.filter((e) => e.name.startsWith('Filler'));
  assert(fillers.length && fillers.every((e) => e.noKey && !e.keyHash && !e.sealed && !Object.keys(e.perms).length), 'code-less employees have no key and no permissions');
  const spill = await addNoCode('Spill');
  assert.strictEqual(spill.seat.o, room2.id, 'the 31st employee lands in the next room');
  assert(spill.noKey && !spill.keyHash && !spill.sealed);
  click('go', 'office'); click('officeRoom', room2.id); click('officeFocus', spill.id);
  const moveSel = $('.closeup select[data-move]');
  assert(moveSel && moveSel.querySelector(`option[value="${mainRoom.id}"]`).disabled, 'full room option disabled');
  moveSel.value = mainRoom.id; moveSel.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.strictEqual(comp().employees.find((e) => e.id === spill.id).seat.o, room2.id, 'move into a full room refused');
  click('go', 'staff');
  const coded = comp().employees.filter((e) => !e.noKey);
  assert.strictEqual(d.querySelectorAll('[data-a="reveal"]').length, coded.length, 'no reveal button without a key');
  assert.strictEqual(d.querySelectorAll('[data-a="perms"]').length, coded.length, 'no permissions without a code');
  assert(d.body.textContent.includes('No security code'), 'code-less badge on the card');
  click('rekey', spill.id); submit({ code: 'Abcd123!x' });
  await until(() => { const e = comp().employees.find((x) => x.id === spill.id); return e?.keyHash && !e.noKey; }, 'key issued later');
  const spillKey = key16();
  assert(/^X[A-Z2-9]{3}(-[A-Z2-9]{4}){3}$/.test(spillKey), 'issued key looks valid');
  click('logout'); await loginEmployee(spillKey);
  await until(() => $('[data-a="logout"]'), 'converted employee signs in');
  click('logout');
  // simulate pre-Phase-3 keys: owner login must upgrade them all automatically
  const preUpDb = db();
  preUpDb.companies[0].employees.forEach((x) => { if (x.sealed) delete x.keyHashFast; });
  w.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify(preUpDb));
  await loginOwner();
  for (const empId of [manager.id, clerk.id]) {
    const rec = comp().employees.find((x) => x.id === empId);
    assert(rec.keyHashFast && rec.keyHashFast.length === 64 && rec.keyHashGlobal && rec.keyHashGlobal.length === 64, 'owner login upgrades legacy sealed keys in bulk');
  }
  // a legacy key (no cloud fast hash) is upgraded when the owner reveals it
  const legacyDb = db(); const mgrLegacy = legacyDb.companies[0].employees.find((x) => x.id === manager.id);
  delete mgrLegacy.keyHashFast;
  w.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify(legacyDb));
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'xamiy-business-pro-v1' }));
  click('go', 'staff'); click('reveal', manager.id); submit({ code: 'Abcd123!x' });
  await until(() => $('#bp-dlg code.key'), 'legacy reveal');
  assert.strictEqual($('#bp-dlg code.key').textContent, manager.key);
  assert.strictEqual(comp().employees.find((x) => x.id === manager.id).keyHashFast,
    createHash('sha256').update(comp().salt + ':' + manager.key.replace(/[^A-Z0-9]/gi, '').toUpperCase()).digest('hex'), 'reveal upgrades legacy key to cloud hash');
  click('close');
  click('go', 'office');
  ok('rooms unlimited (30 per room); code-less employees have no key or permissions until one is issued');
  click('officeTab', 'out');
  assert.strictEqual(d.querySelectorAll('.angles .hud-chip').length, 6);
  for (const id of ['tower', 'modern', 'classic', 'factory', 'shop', 'campus']) { click('officeStyle', id); for (let i = 0; i < 6; i++) { click('officeAngle', String(i)); await sleep(60); } }
  click('officeColor', '#22c55e');
  assert(comp().exterior.style === 'campus' && comp().exterior.color === '#22c55e');
  // tampered values (e.g. from an edited backup) never reach the page as markup
  const evil = db(); evil.companies[0].exterior.color = '"><image href=x>'; evil.companies[0].employees[0].look = { shirt: '"><image href=y>', hair: 'constructor' }; evil.companies[0].brand.fontAr = '"><image href=z>';
  w.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify(evil));
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'xamiy-business-pro-v1' }));
  click('officeTab', 'in'); click('officeFocus', manager.id);
  assert(!$('#bp image'));
  await sleep(200);
  ok('office: 6 angles, in-frame card, greeting, computer screen, offices, dragging, full screen, brand, buildings');

  // XContact: normal and important messages
  const send = async (text, important) => { click('go', 'office'); if (!$('.closeup')) click('officeFocus', manager.id); click('msgNew', manager.id); submit({ text, important }); await until(() => comp().messages?.some((m) => m.text === text), 'message sent'); };
  await send('راجع <b>المخزون</b>', false);
  await send('اجتماع عاجل <img src=x>', true);
  click('logout'); await loginEmployee(manager.key);
  await until(() => $('#bp-alert') && $('.msgbar'), 'alerts on the employee side');
  assert($('.alerttext').textContent === 'اجتماع عاجل <img src=x>' && !$('#bp-alert img'));
  assert(!d.querySelector('[data-id="stats"], [data-id="office"], [data-id="presentations"]'), 'owner screens hidden from employees');
  const status = (text) => comp().messages.find((m) => m.text === text).status;
  assert.strictEqual(status('راجع <b>المخزون</b>'), 'seen');
  await sleep(3200);
  assert(!$('.msgbar'), 'bar leaves after three seconds');
  click('msgConfirm');
  assert(!$('#bp-alert') && status('اجتماع عاجل <img src=x>') === 'confirmed');
  click('logout'); await loginOwner();
  await until(() => $('#bp-notes article'), 'owner is told');
  assert(/read your message|قرأ/.test($('#bp-notes').textContent));
  await send('تجاهلني', true);
  click('logout'); await loginEmployee(manager.key);
  click('msgIgnore');
  assert.strictEqual(status('تجاهلني'), 'ignored');
  // a message written by another tab arrives while this one is open
  const other = db();
  other.companies[0].messages.push({ id: 'live1', to: manager.id, text: 'من تبويب آخر', important: true, at: new Date().toISOString(), status: 'sent' });
  w.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify(other));
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'xamiy-business-pro-v1' }));
  assert($('#bp-alert') && $('.alerttext').textContent === 'من تبويب آخر');
  click('msgConfirm');
  click('logout'); await loginOwner();
  noEmoji();
  ok('XContact: notification bar, full-screen alert, confirm, ignore, cross-tab delivery');
  // Presentations studio: template gallery, template deck, editing, player
  click('go', 'presentations');
  assert(d.querySelectorAll('[data-a="presUse"]').length >= 200, 'hundreds of presentation templates');
  click('presUse', d.querySelector('[data-a="presUse"]').dataset.id);
  await until(() => $('.pres-stage'), 'presentation editor stage');
  assert(comp().decks.length === 1 && comp().decks[0].slides.length >= 4, 'template deck created and saved');
  const bpCss4 = read('assets/css/business-pro.css');
  assert(bpCss4.includes('.pres-main{grid-template-columns:minmax(0,1fr)}') && bpCss4.includes('.pres-stagecol,.pres-insp{min-width:0}') && bpCss4.includes('.pres-toolbar>*{min-width:0}'), 'mobile editor grids cannot blow out horizontally');
  assert(bpCss4.includes('grid-template-columns:300px minmax(0,1fr)'), 'desktop pres-main cannot blow out horizontally');
  const uxCssTop = read('assets/css/ux-v99.css');
  assert(uxCssTop.includes('.bar .ib{width:44px;height:44px;min-width:44px;min-height:44px;flex:none}'), 'BP phone topbar buttons are fixed-size and cannot overflow horizontally');
  const presClips = d.querySelectorAll('[data-pres-clip]').length;
  click('slideAdd');
  assert(d.querySelector('[data-a="presAddType"][data-id="bullets"]'), 'slide type picker opens on add');
  click('presAddType', 'bullets');
  assert(comp().decks[0].slides.length === presClips + 1, 'slide added from timeline');
  const presTitle = d.querySelector('[data-pf="t"]');
  presTitle.value = 'عنوان <b>مخرب</b>';
  presTitle.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(600);
  assert(comp().decks[0].slides.some((x) => x.t === 'عنوان <b>مخرب</b>'), 'slide title saved (autosave)');
  assert(!$('.pres-stage').innerHTML.includes('<b>مخرب</b>'), 'slide text is escaped on stage');
  click('presPlay');
  assert($('.pres-play') && $('#presPlayStage'), 'fullscreen player opened');
  assert(!d.querySelector('#presPlayBar') && !d.querySelector('.pres-playbar'), 'no progress bar in fullscreen player');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert(!$('.pres-play'), 'Escape stops the player');
  const laySel = d.querySelector('[data-pfs="lay"]');
  laySel.value = 'split';
  laySel.dispatchEvent(new w.Event('change', { bubbles: true }));
  click('presImg', d.querySelector('[data-a="presImg"]').dataset.id);
  await sleep(600);
  assert(comp().decks[0].slides.some((x) => x.img), 'real slide image selected and saved');
  assert($('.pres-stage .ps-splitimg'), 'stage shows the real image');
  const laySel2 = d.querySelector('[data-pfs="lay"]');
  laySel2.value = 'donut';
  laySel2.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert($('.pres-stage .ps-donut'), 'donut chart rendered on stage');
  const stv0 = d.querySelector('[data-pf="stv0"]');
  stv0.value = '60';
  stv0.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(600);
  assert(comp().decks[0].slides.some((x) => x.lay === 'donut' && x.st[0].v === '60'), 'chart data saved');
  click('slideAdd');
  assert(d.querySelector('[data-a="presAddType"][data-id="line"]'), 'type picker offers line chart');
  click('presAddType', 'line');
  await sleep(500);
  assert(comp().decks[0].slides.some((x) => x.lay === 'line' && x.st[0].v === '20'), 'line chart slide added with sample data');
  assert($('.pres-stage .ps-linepath'), 'line chart rendered on stage');
  const csLine = d.querySelector('[data-pfs="cs"]');
  csLine.value = 'step';
  csLine.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert($('.pres-stage .ps-linepath') && !$('.pres-stage .ps-linedot'), 'stepped line style renders without dots');
  click('slideAdd');
  click('presAddType', 'photo');
  await sleep(500);
  assert(comp().decks[0].slides.some((x) => x.lay === 'photo' && x.img), 'photo slide added with a real image');
  assert($('.pres-stage .ps-bgimg'), 'fullscreen photo rendered on stage');
  const dIdx = comp().decks[0].slides.findIndex((x) => x.lay === 'donut' && x.st[0].v === '60');
  d.querySelectorAll('[data-pres-clip]')[dIdx].dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  await sleep(300);
  const stv1 = d.querySelector('[data-pf="stv1"]');
  stv1.value = '30';
  stv1.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(600);
  const csDonut = d.querySelector('[data-pfs="cs"]');
  csDonut.value = 'pie';
  csDonut.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert($('.pres-stage .ps-donut path'), 'filled pie style rendered');
  const fnSel = d.querySelector('[data-pfs="fn"]');
  fnSel.value = 'Cairo';
  fnSel.dispatchEvent(new w.Event('change', { bubbles: true }));
  await sleep(600);
  assert(comp().decks[0].slides[dIdx].cs === 'pie' && comp().decks[0].slides[dIdx].fn === 'Cairo', 'chart style and font saved');
  assert(($('.pres-stage .pres-slide')?.getAttribute('style') || '').includes('Cairo'), 'chosen font applied on stage');
  const dragT = d.querySelector('.pres-stage [data-el="t"]');
  assert(dragT, 'stage element is long-press draggable');
  dragT.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }));
  await sleep(450);
  w.document.dispatchEvent(new w.MouseEvent('pointermove', { bubbles: true, clientX: 210, clientY: 90 }));
  w.document.dispatchEvent(new w.MouseEvent('pointerup', { bubbles: true }));
  await sleep(600);
  const dragged = comp().decks[0].slides[dIdx];
  assert(dragged.pos && dragged.pos.t && dragged.pos.t.x > 0 && dragged.pos.t.x <= 48, 'long-press drag moved element and saved position');
  const dragT2 = d.querySelector('.pres-stage [data-el="t"]');
  dragT2.dispatchEvent(new w.MouseEvent('dblclick', { bubbles: true }));
  await sleep(600);
  const resetSlide = comp().decks[0].slides[dIdx];
  assert(!(resetSlide.pos && resetSlide.pos.t), 'double-click resets element position');
  assert(JSON.parse(w.sessionStorage.getItem('xamiy-bp-view') || 'null')?.name === 'presentations', 'BP view persisted so refresh restores the same screen');
  const presSv = JSON.parse(w.sessionStorage.getItem('xamiy-bp-pres') || 'null');
  assert(presSv && presSv.deckId === comp().decks[0].id && presSv.mode === 'editor' && typeof presSv.idx === 'number', 'open deck and slide persisted for refresh restore');
  ok('presentations: 240 templates, type picker (line/photo), chart styles, fonts, drag positions, add/edit/autosave escaped, player no progress bar, refresh restores same screen');

  // Phase 3: an employee with a key signs in on a fresh device (empty local DB) via the cloud RPC mock
  const savedRaw = w.localStorage.getItem('xamiy-business-pro-v1');
  const cloudBase = comp();
  const cloudSnap = JSON.parse(JSON.stringify(cloudBase)); // mock server returns secrets too; client must strip them
  const spillRec = cloudSnap.employees.find((x) => x.id === spill.id);
  assert(spillRec && spillRec.keyHashFast, 'spill key is cloud-ready');
  const normSpill = spillKey.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const syncCalls = [];
  let cloudOn = true;
  const serverUpdatedAt = '2026-12-28T00:00:00.000Z';
  let mockUser = null, mockFrom = null;
  w.XAM_SUPA = { url: 'https://example.invalid', anonKey: 'test-anon' };
  w.supabase = { createClient: () => ({
    rpc: async (fn, args) => {
      if (!cloudOn) return { data: null, error: { message: 'off' } };
      if (fn === 'bp_login_with_key' && args.p_key === normSpill) return { data: { company: cloudSnap, employeeId: spill.id, serverUpdatedAt }, error: null };
      if (fn === 'bp_sync_member_company') { syncCalls.push(args); return { data: { ok: true, event: 'saved', updated_at: '2026-12-28T00:01:00.000Z' }, error: null }; }
      return { data: null, error: { message: 'nf' } };
    },
    auth: { getSession: async () => ({ data: { session: mockUser ? { user: mockUser } : null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
    from: (t) => { if (mockFrom) return mockFrom(t); throw new Error('no owner table in mock'); }
  }) };
  w.localStorage.removeItem('xamiy-business-pro-v1');
  click('logout');
  await loginEmployee(spillKey);
  const freshComp = comp();
  assert.strictEqual(freshComp.id, cloudBase.id, 'cloud snapshot stored locally on the fresh device');
  assert(!('codeHash' in freshComp), 'owner code hash stripped from the member copy');
  const freshSpill = freshComp.employees.find((x) => x.id === spill.id);
  assert(freshSpill.keyHash && !freshSpill.sealed && !freshSpill.keyHashFast, 'own PBKDF2 hash kept for offline login, secrets stripped');
  assert(freshComp.employees.filter((x) => x.id !== spill.id).every((x) => !x.sealed && !x.keyHash && !x.keyHashFast), 'other employees key material stripped');
  assert.strictEqual(w.sessionStorage.getItem('xamiy-bp-member-key'), normSpill, 'member key kept for cloud sync');
  click('go', 'settings');
  click('ui', 'light');
  await until(() => syncCalls.length === 1, 'member cloud sync');
  assert.strictEqual(syncCalls[0].p_key, normSpill);
  assert.strictEqual(syncCalls[0].p_company_id, cloudBase.id);
  assert.strictEqual(syncCalls[0].p_base_updated_at, serverUpdatedAt);
  assert(!syncCalls[0].p_data.codeHash && !syncCalls[0].p_data.employees.find((x) => x.id === spill.id).sealed, 'sync payload sanitized');
  click('logout');
  cloudOn = false;
  w.localStorage.setItem('xamiy-business-pro-v1', savedRaw);
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'xamiy-business-pro-v1' }));
  await loginOwner();
  ok('Phase 3: fresh-device employee login from cloud, sanitized snapshot + sync');
  // cross-owner corner case: the server rejects the first sync with a global duplicate;
  // issuance must reissue silently and only reveal the accepted key
  mockUser = { id: 'owner-test', email: 'a@b.co' };
  let dupCalls = 0;
  mockFrom = (t) => {
    if (t === 'bp_companies') return { upsert: () => ({ select: () => ({ single: async () => { dupCalls++; return dupCalls === 1 ? { data: null, error: { message: 'duplicate employee key across companies (company x, employee y)' } } : { data: { updated_at: '2026-12-28T00:02:00.000Z' }, error: null }; } }) }) };
    if (t === 'bp_members') return { upsert: async () => ({ error: null }), select: () => ({ eq: async () => ({ data: [], error: null }) }), delete: () => ({ eq: async () => ({ error: null }) }) };
    throw new Error('unexpected table ' + t);
  };
  click('go', 'staff'); click('newEmp'); submit({ name: 'DupSync', title: 'Clerk', code: 'Abcd123!x' });
  await until(() => $('#bp-dlg code.key'), 'reissued key shown after server accept');
  const dupKey = $('#bp-dlg code.key').textContent;
  assert(/^X[A-Z2-9]{3}(-[A-Z2-9]{4}){3}$/.test(dupKey), 'reissued key looks valid');
  assert(dupCalls >= 2, 'duplicate rejected first, reissued key accepted');
  const dupEmp = comp().employees.find((x) => x.name === 'DupSync');
  assert(dupEmp && dupEmp.keyHashGlobal === createHash('sha256').update(dupKey.replace(/[^A-Z0-9]/gi, '').toUpperCase()).digest('hex'), 'shown key is the reissued, server-accepted key');
  click('close');
  mockUser = null; mockFrom = null;
  ok('cross-owner duplicate at issuance: reissued before reveal');


  click('go', 'staff'); click('toggleEmp', manager.id); click('logout');
  click('go', 'employee'); submit({ key: manager.key });
  await until(() => $('.err').textContent, 'disabled key');
  ok('disabled employee rejected');

  // owner login lockout: 3 wrong codes lock the account for 3 minutes
  click('go', 'home'); click('go', 'owner');
  for (let i = 0; i < 3; i++) { submit({ email: 'a@b.co', code: 'Wrong99!' }); await sleep(150); }
  await until(() => $('.err') && $('.err').textContent.includes('3 minutes'), 'owner locked for 3 minutes');
  submit({ email: 'a@b.co', code: 'Abcd123!x' });
  await until(() => $('.err').textContent.includes('Unlocks in'), 'correct code refused while locked');
  w.localStorage.removeItem('xamiy-bp-lock-v1');
  click('go', 'home'); await loginOwner();
  ok('owner login lockout after 3 wrong codes');

  // prototype-pollution guard: mergeInto must refuse __proto__/constructor keys from untrusted JSON
  const mergeCore = w.BPCore;
  const victim = {};
  mergeCore.mergeInto(victim, JSON.parse('{"__proto__":{"polluted":"x"},"nested":{"__proto__":{"polluted":"y"}},"a":1}'));
  assert.strictEqual(w.eval('Object.prototype.polluted'), undefined, 'prototype polluted via __proto__');
  assert.strictEqual(Object.getPrototypeOf(victim), Object.prototype, 'target prototype changed');
  assert.strictEqual(victim.a, 1);
  mergeCore.mergeInto({}, JSON.parse('{"constructor":{"prototype":{"polluted2":"z"}}}'));
  assert.strictEqual(w.eval('Object.prototype.polluted2'), undefined, 'prototype polluted via constructor.prototype');
  ok('mergeInto prototype-pollution guard');

  click('go', 'presentations');
  await until(() => $('.pres-stage'), 'presentations editor before reboot');
  w.eval(read('assets/js/business-pro.js'));
  assert($('.pres-stage') && d.querySelectorAll('[data-pres-clip]').length >= 4, 'refresh (reboot) restores presentations editor with the same deck');
  ok('refresh restores current BP screen and open presentation deck');

  assert.deepStrictEqual(errors, []);
  console.log('\nBUSINESS PRO TEST ALL PASSED');
  w.close();
})().catch((e) => { console.error(e); process.exit(1); });
