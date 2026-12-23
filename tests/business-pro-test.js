/* End-to-end check of XAMİY Business Pro in jsdom. */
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
w.eval(read('assets/js/business-pro-catalog.js'));
w.eval(read('assets/js/business-pro-core.js'));
w.eval(read('assets/js/business-pro-templates.js'));
w.eval(read('assets/js/business-pro-editor.js'));
w.eval(read('assets/js/business-pro-stats.js'));
w.eval(read('assets/js/business-pro-contact.js'));
w.eval(read('assets/js/business-pro-office.js'));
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
async function loginOwner() { click('go', 'owner'); submit({ email: 'A@B.co', code: 'AB12CD' }); await until(() => $('[data-id="builder"]'), 'owner login'); }

(async () => {
  const cat = w.BPCatalog;
  assert(cat.templates.length >= 2000);
  assert(cat.templates.every((t) => { const f = t.build(); return new Set(f.map((x) => x.k)).size === f.length; }));
  ok(cat.templates.length + ' templates');
  noEmoji();

  click('go', 'register');
  submit({ name: '<img src=x>شركة', industry: 'retail', address: 'إسطنبول', size: '5' });
  await until(() => $('[name=phone]'), 'step 2');
  submit({ phone: '+90 555', email: 'a@b.co', about: 'نبذة' });
  await until(() => $('[name=code]'), 'step 3');
  submit({ owner: 'Ali', code: 'abcdef', code2: 'abcdef' });
  await until(() => $('.err').textContent, 'weak code');
  submit({ owner: 'Ali', code: 'ab12cd', code2: 'AB12CD' });
  await until(() => $('code.key'), 'welcome');
  const firstKey = $('code.key').textContent;
  assert(/^X[A-Z2-9]{3}(-[A-Z2-9]{4}){3}$/.test(firstKey));
  const raw = w.localStorage.getItem('xamiy-business-pro-v1');
  assert(!raw.includes(firstKey) && !/ab12cd/i.test(raw));
  assert(!$('#bp img'));
  ok('registration, X key, no plaintext secrets, escaping');

  click('go', 'dash');
  assert($('.side') && $('[data-id="builder"]') && $('.widgets .widget'));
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
    click('go', 'staff'); click('newEmp'); submit({ name, title, code: 'ab12cd' });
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
  assert(!$('[data-a="addRow"]') && !$('[data-a="editRow"]') && !$('[data-a="delRow"]'), 'owner is view only');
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
  click('wDel', added); assert.strictEqual(d.querySelectorAll('.widget').length, before);
  noEmoji();
  click('go', 'settings');
  click('ui', 'light'); click('ui', '#22c55e'); click('ui', 'Tajawal'); click('ui', 'mesh');
  const h = d.documentElement;
  assert(h.dataset.theme === 'light' && h.dataset.bg === 'mesh' && h.style.getPropertyValue('--a') === '#22c55e' && h.style.getPropertyValue('--f').includes('Tajawal'));
  click('drawer'); assert($('.shell.open'));
  click('lang'); assert.strictEqual(h.dir, 'ltr'); noEmoji();
  ok('custom statistics, appearance, drawer and English');

  // statistics: many charts, sample preview never stored
  click('go', 'stats');
  assert(d.querySelectorAll('.statgrid .stat').length >= 12 && d.querySelectorAll('.kpi').length >= 10);
  const stored = w.localStorage.getItem('xamiy-business-pro-v1');
  click('statDemo');
  assert($('.notice.demo') && d.querySelectorAll('.big-donut circle').length > 10 && d.querySelectorAll('.stat .bar-v').length > 10);
  assert.strictEqual(w.localStorage.getItem('xamiy-business-pro-v1'), stored, 'sample data is not saved');
  click('statDemo'); click('statPeriod', '0');
  const books = w.BPCore.ledger(comp());
  assert(books.some((x) => x.kind === 'in' && x.amount > 0), 'revenue from approved records');
  assert(main().includes(books.filter((x) => x.kind === 'in').reduce((n, x) => n + x.amount, 0).toLocaleString('en-US')));
  click('statSources'); submit({ [books[0].tool.id]: 'none' });
  await until(() => tools().find((t) => t.id === books[0].tool.id).money === 'none', 'money source choice');
  click('statSources'); submit({ [books[0].tool.id]: 'in' });
  const shift = w.BPCore.shiftState({ start: '22:00', end: '06:00' }, new Date(2026, 0, 1, 2, 30));
  assert(shift.on && shift.left === 210);
  assert.strictEqual(w.BPCore.shiftState({ start: '09:00', end: '17:00' }, new Date(2026, 0, 1, 8, 0)).until, 60);
  noEmoji();
  ok('statistics, profit, money sources, night shifts');

  // XCompany 2D: exterior, desks, camera close-up, shift and character
  click('go', 'office');
  const active = () => comp().employees.filter((e) => e.active);
  assert.strictEqual(d.querySelectorAll('#office .desk').length, active().length);
  const wide = $('#office').getAttribute('viewBox');
  $(`#office .desk[data-id="${manager.id}"]`).dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  assert($('.closeup h2') && $('.closeup .job') && $('#shift-left').textContent && $('.closeup [data-a="msgNew"]'));
  await until(() => $('#office').getAttribute('viewBox') !== wide && $('#office').getAttribute('viewBox').endsWith('304 266'), 'camera reaches the desk');
  click('officeShift', manager.id); submit({ start: '00:00', end: '23:59', company: false });
  await until(() => comp().employees.find((e) => e.id === manager.id).shift?.end === '23:59', 'shift saved');
  click('officeLook', manager.id); submit({ hair: 'hijab', glasses: true });
  await until(() => comp().employees.find((e) => e.id === manager.id).look?.hair === 'hijab', 'character saved');
  noEmoji();
  click('officeTab', 'out'); click('officeStyle', 'factory'); click('officeColor', '#22c55e');
  assert($('.street') && comp().exterior.style === 'factory' && comp().exterior.color === '#22c55e');
  for (const id of ['tower', 'modern', 'classic', 'shop', 'campus']) { click('officeStyle', id); assert($('.street text')); }
  // a tampered colour (e.g. from an edited backup) never reaches the page as markup
  const evil = db(); evil.companies[0].exterior.color = '"><image href=x>'; evil.companies[0].employees[0].look = { shirt: '"><image href=y>', hair: 'constructor' };
  w.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify(evil));
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'xamiy-business-pro-v1' }));
  assert(!$('#bp image'));
  click('officeTab', 'in');
  assert(!$('#bp image'));
  ok('office view, cinematic close-up, hours left, building styles');

  // XContact: normal and important messages
  const send = async (text, important) => { click('go', 'office'); if (!$('.closeup')) $(`#office .desk[data-id="${manager.id}"]`).dispatchEvent(new w.MouseEvent('click', { bubbles: true })); click('msgNew', manager.id); submit({ text, important }); await until(() => comp().messages?.some((m) => m.text === text), 'message sent'); };
  await send('راجع <b>المخزون</b>', false);
  await send('اجتماع عاجل <img src=x>', true);
  click('logout'); await loginEmployee(manager.key);
  await until(() => $('#bp-alert') && $('.msgbar'), 'alerts on the employee side');
  assert($('.alerttext').textContent === 'اجتماع عاجل <img src=x>' && !$('#bp-alert img'));
  assert(!d.querySelector('[data-id="stats"], [data-id="office"]'), 'owner screens hidden from employees');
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

  click('go', 'staff'); click('toggleEmp', manager.id); click('logout');
  click('go', 'employee'); submit({ key: manager.key });
  await until(() => $('.err').textContent, 'disabled key');
  ok('disabled employee rejected');

  assert.deepStrictEqual(errors, []);
  console.log('\nBUSINESS PRO TEST ALL PASSED');
  w.close();
})().catch((e) => { console.error(e); process.exit(1); });
