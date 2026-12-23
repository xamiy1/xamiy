/* XAMİY Business Pro — XContact: messages from the owner to employees.
   Delivery is between tabs of the same browser; other devices need a server. */
window.BPContact = function (ui) {
'use strict';
const { T, esc, I, btn, ibtn, modal, closeModal, fail, data, area, select, save, render, pageHead, empty, when, uid, co, me, isOwner, toast, lang } = ui;
const list = () => (co().messages ||= []);
const emp = (id) => co().employees.find((e) => e.id === id);
const find = (id) => list().find((m) => m.id === id);
const mine = () => list().filter((m) => m.to === me()?.id).reverse();
const unread = () => (co() && !isOwner() && me() ? mine().filter((m) => m.status === 'sent' || (m.important && m.status === 'seen')).length : 0);

const STATUS = () => ({
  sent: ['wait', T('أُرسلت، لم تُقرأ', 'Sent, not read')], seen: ['', T('وصلت وقُرئ الإشعار', 'Delivered')],
  confirmed: ['ok', T('قرأها وسينفذ', 'Read, will act')], ignored: ['bad', T('تجاهلها', 'Ignored')]
});
const badge = (m) => { const [tone, text] = STATUS()[m.status] || STATUS().sent; return `<span class="badge ${tone}">${text}</span>`; };

/* ---------- sending ---------- */
function compose(to) {
  if (!isOwner()) return;
  const people = co().employees.filter((e) => e.active);
  if (!people.length) return modal('XContact', `<p class="wide">${T('أضف موظفاً أولاً.', 'Add an employee first.')}</p>`, null);
  modal('XContact', select(T('إلى', 'To'), 'to', people.map((e) => [e.id, e.name]), to || people[0].id)
    + area(T('الرسالة', 'Message'), 'text', '', 'required maxlength="500"')
    + `<label class="switch wide"><input type="checkbox" name="important" value="1"><i></i><span><b>${T('رسالة مهمة', 'Important')}</b><small>${T('تظهر فوراً على كامل شاشة الموظف وتطلب رده.', 'Fills the employee’s screen at once and asks for a reply.')}</small></span></label>`,
  (form) => {
    const d = data(form);
    if (!d.text) return fail(form, T('اكتب الرسالة', 'Write the message'));
    if (!emp(d.to)?.active) return fail(form, T('هذا الموظف غير نشط', 'This employee is not active'));
    list().push({ id: uid(), to: d.to, text: d.text, important: !!d.important, at: new Date().toISOString(), status: 'sent' });
    if (list().length > 300) list().splice(0, list().length - 300);
    if (!save()) return;
    closeModal(); render(); toast(T('أُرسلت الرسالة', 'Message sent'));
  }, T('إرسال', 'Send'));
}

function reply(id, status) {
  const m = find(id);
  if (!m || isOwner() || m.to !== me()?.id || !['sent', 'seen'].includes(m.status)) return;
  m.status = status; m.answeredAt = new Date().toISOString();
  save(); closeAlert(); render();
}

/* ---------- alerts ---------- */
let alertBox = null, bar = null, barTimer = null;
function closeAlert() {
  if (!alertBox) return;
  if (alertBox.open && alertBox.close) alertBox.close();
  alertBox.remove(); alertBox = null;
}
function showAlert(m) {
  if (alertBox?.dataset.id === m.id && alertBox.isConnected) return;
  closeAlert();
  alertBox = document.createElement('dialog');
  alertBox.id = 'bp-alert';
  alertBox.dataset.id = m.id;
  alertBox.setAttribute('aria-labelledby', 'bp-alert-title');
  alertBox.innerHTML = `<div class="alertbox"><span class="bigicon">${I('mail', 34)}</span><h2 id="bp-alert-title">${T('رسالة مهمة من المدير', 'Important message from your manager')}</h2>
    <small>${when(m.at)}</small><p class="alerttext">${esc(m.text)}</p>
    <div class="actions center">${btn(I('check', 18) + T('تأكيد', 'Confirm'), 'msgConfirm', m.id, 'primary lg')}${btn(T('تجاهل', 'Ignore'), 'msgIgnore', m.id, 'lg')}</div></div>`;
  alertBox.addEventListener('cancel', (e) => e.preventDefault()); // Escape must not dismiss it
  document.body.appendChild(alertBox);
  alertBox.showModal ? alertBox.showModal() : alertBox.setAttribute('open', '');
}
function hideBar() { clearTimeout(barTimer); bar?.remove(); bar = null; }
function showBar(count) {
  hideBar();
  bar = document.createElement('button');
  bar.type = 'button'; bar.className = 'msgbar'; bar.dataset.a = 'go'; bar.dataset.id = 'contact';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `${I('mail', 20)}<span>${count > 1 ? T(`أرسل المدير ${count} رسائل`, `Your manager sent ${count} messages`) : T('أرسل المدير رسالة', 'Your manager sent a message')}</span>`;
  // An open form lives above the page, so the bar has to sit inside it to be seen.
  (document.querySelector('#bp-dlg[open]') || document.body).appendChild(bar);
  barTimer = setTimeout(hideBar, 3000);
}
function browserNote(text) {
  try { if (document.hidden && window.Notification?.permission === 'granted') new window.Notification('XContact', { body: text, tag: 'xcontact' }); } catch (e) {}
}
function ownerNotes() {
  const fresh = list().filter((m) => m.status === 'confirmed' && !m.ownerSaw);
  if (!fresh.length) return;
  let box = document.getElementById('bp-notes');
  if (!box) { box = document.createElement('div'); box.id = 'bp-notes'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
  fresh.forEach((m) => {
    m.ownerSaw = true;
    const name = emp(m.to)?.name || T('الموظف', 'The employee');
    const text = T(`قرأ ${name} رسالتك وسيقوم بالتنفيذ في أقرب وقت ممكن.`, `${name} read your message and will act on it as soon as possible.`);
    const card = document.createElement('article');
    card.innerHTML = `${I('check', 20)}<div><b>${esc(text)}</b><small>${esc(m.text.slice(0, 80))}</small></div><button type="button" class="btn icon" aria-label="${T('إغلاق', 'Close')}">${I('x', 16)}</button>`;
    card.querySelector('button').onclick = () => card.remove();
    box.appendChild(card);
    browserNote(text);
  });
  save();
}
function clear() { closeAlert(); hideBar(); document.getElementById('bp-notes')?.remove(); }

// Run after every render and whenever another tab changes the data.
function check() {
  if (!co() || (!isOwner() && !me()?.active)) return clear();
  if (isOwner()) { closeAlert(); hideBar(); return ownerNotes(); }
  const waiting = mine().filter((m) => m.status === 'sent');
  const urgent = waiting.filter((m) => m.important).pop(); // oldest first
  if (urgent) { browserNote(urgent.text); showAlert(urgent); } else closeAlert();
  const normal = waiting.filter((m) => !m.important);
  if (!normal.length) return;
  if (document.hidden) return browserNote(T('أرسل المدير رسالة', 'Your manager sent a message'));
  normal.forEach((m) => (m.status = 'seen'));
  save(); showBar(normal.length);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });

/* ---------- screen ---------- */
function view() {
  if (isOwner()) {
    const sent = [...list()].reverse();
    return pageHead('XContact', T('رسائلك إلى الموظفين وحالة كل رسالة.', 'Your messages to employees and their status.'), btn(I('mail', 17) + T('رسالة جديدة', 'New message'), 'msgNew', '', 'primary'))
      + (sent.length ? `<ul class="messages">${sent.map((m) => `<li class="panel"><header><b>${esc(emp(m.to)?.name || T('موظف محذوف', 'Removed employee'))}</b>${m.important ? `<span class="badge bad">${T('مهمة', 'Important')}</span>` : ''}${badge(m)}<span class="grow"></span><small>${when(m.at)}</small>${ibtn('trash', T('حذف', 'Delete'), 'msgDel', m.id)}</header><p>${esc(m.text)}</p></li>`).join('')}</ul>`
        : empty('mail', T('لم ترسل أي رسالة بعد.', 'No messages sent yet.')))
      + `<p class="muted small">${T('تصل الرسائل مباشرة إلى تبويب الموظف المفتوح في هذا المتصفح، أو عند دخوله منه. الوصول إلى جهاز آخر يحتاج خادماً.', 'Messages reach an employee tab open in this browser, or the next sign-in here. Reaching another device needs a server.')}</p>`;
  }
  const items = mine();
  const canAsk = 'Notification' in window && window.Notification.permission === 'default';
  return pageHead('XContact', T('الرسائل الواردة من المدير.', 'Messages from your manager.'), canAsk ? btn(T('تفعيل إشعارات المتصفح', 'Enable browser notifications'), 'msgAllow') : '')
    + (items.length ? `<ul class="messages">${items.map((m) => `<li class="panel"><header><b>${T('المدير', 'Manager')}</b>${m.important ? `<span class="badge bad">${T('مهمة', 'Important')}</span>` : ''}${badge(m)}<span class="grow"></span><small>${when(m.at)}</small></header><p>${esc(m.text)}</p>${['sent', 'seen'].includes(m.status) ? `<div class="actions">${btn(T('تأكيد القراءة والتنفيذ', 'Confirm and act'), 'msgConfirm', m.id, 'primary sm')}</div>` : ''}</li>`).join('')}</ul>`
      : empty('mail', T('لا توجد رسائل.', 'No messages.')));
}

const actions = {
  msgNew: (id) => compose(id),
  msgDel: (id) => { if (!isOwner()) return; co().messages = list().filter((m) => m.id !== id); save(); render(); },
  msgConfirm: (id) => reply(id, 'confirmed'),
  msgIgnore: (id) => reply(id, 'ignored'),
  msgAllow: () => { window.Notification?.requestPermission?.().then(() => render()).catch(() => {}); }
};
const summary = () => {
  const count = (s) => list().filter((m) => m.status === s).length;
  return [{ label: T('مؤكدة', 'Confirmed'), v: count('confirmed'), color: '#22c55e' }, { label: T('مقروءة', 'Seen'), v: count('seen') }, { label: T('لم تُقرأ', 'Unread'), v: count('sent'), color: '#eab308' }, { label: T('متجاهلة', 'Ignored'), v: count('ignored'), color: '#ef4444' }];
};
return { view, check, clear, compose, actions, unread, summary };
};
