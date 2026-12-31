/* XAMİY standalone support admin.
   Deliberately independent from the user app (assets/js/app.js and
   cloud-sync.js are not loaded here). It talks to the same Supabase project
   through the public anon key + the admin's own user JWT; Row Level
   Security (public.is_xamiy_admin) is the real access gate. */
(function () {
  'use strict';
  if (window.top !== window.self) {
    try { window.top.location.href = window.self.location.href; } catch (e) {}
  }

  var CFG = window.XAM_SUPA || {};
  var SESSION_KEY = 'xamiy-support-admin-session-v1';
  var LANG_KEY = 'xamiy-support-admin-lang';
  var state = {
    lang: 'ar',
    session: null,
    tickets: [],
    filter: '',
    query: '',
    expanded: new Set(),
    drafts: new Map(),
    busy: false,
    tab: 'support',
    users: [],
    usersLoaded: false,
    queryUsers: '',
    codes: [],
    codesLoaded: false,
    newCodes: []
  };

  var SUBJECTS = {
    account: { ar: 'الحساب والاشتراكات', en: 'Account & subscriptions' },
    personal: { ar: 'القسم الشخصي', en: 'Personal section' },
    bp: { ar: 'القسم المتقدم (Business Pro)', en: 'Advanced section (Business Pro)' },
    tech: { ar: 'مشكلة تقنية', en: 'Technical issue' },
    other: { ar: 'أخرى', en: 'Other' },
    general: { ar: 'عام', en: 'General' }
  };

  var I18N = {
    ar: {
      title: 'إدارة خدمة العملاء — XAMİY',
      adminBadge: 'إدارة الدعم',
      skip: 'تخطَّ إلى المحتوى',
      logout: 'تسجيل الخروج',
      loginTitle: 'تسجيل دخول الإدارة',
      loginDesc: 'صفحة مستقلة لفريق دعم XAMİY. سجّل الدخول بحساب الأدمن المعتمد لعرض رسائل نموذج الموقع والرد عليها.',
      email: 'البريد الإلكتروني',
      password: 'كلمة المرور',
      signIn: 'دخول',
      signingIn: 'جارٍ الدخول…',
      loginHint: 'الدخول مقصور على حساب الأدمن المعتمد. لا تُعرض أي رسالة قبل التحقق من الصلاحية.',
      invalidCredentials: 'البريد أو كلمة المرور غير صحيحة.',
      emailNotConfirmed: 'البريد الإلكتروني غير مفعّل بعد. فعّله من Supabase (Authentication) ثم حاول مجددًا.',
      loginFailed: 'تعذّر تسجيل الدخول حاليًا. تحقق من الاتصال وحاول مجددًا.',
      unauthorized: 'هذا الحساب ليس من إدارة الدعم المعتمدة.',
      sessionExpired: 'انتهت الجلسة. سجّل الدخول مجددًا.',
      configMissing: 'إعدادات الاتصال غير مكتملة حاليًا.',
      inboxTitle: 'رسائل خدمة العملاء',
      inboxDesc: 'رسائل نموذج دعم الموقع. يُحفظ الرد هنا ويُرسل إلى بريد العميل. ردود العملاء على البريد الإلكتروني تصل إلى بريدك الشخصي كالمعتاد.',
      searchLabel: 'بحث في الرسائل',
      searchPh: 'ابحث بالاسم أو البريد أو نص الرسالة…',
      filterLabel: 'تصفية الرسائل',
      all: 'الكل',
      open: 'مفتوحة',
      answered: 'تم الرد',
      closed: 'مغلقة',
      refresh: 'تحديث',
      loading: 'جارٍ التحميل…',
      empty: 'لا توجد رسائل دعم بعد.',
      emptyFilter: 'لا رسائل مطابقة للبحث أو الفئة الحالية.',
      noConn: 'تعذّر تحميل الرسائل. تحقق من الاتصال ثم حدّث الصفحة.',
      replyLabel: 'رد العميل',
      replyPlaceholder: 'اكتب ردك للعميل…',
      sendReply: 'إرسال الرد',
      sending: 'جارٍ الإرسال…',
      closeTicket: 'إغلاق التذكرة',
      reopenTicket: 'إعادة فتح',
      mailApp: 'فتح في تطبيق البريد',
      previousReply: 'ردّك السابق',
      sentAt: 'أُرسل الرد',
      replySent: 'تم إرسال الرد إلى العميل بنجاح',
      replySaved: 'حُفظ الرد هنا، لكن تعذّر إرسال البريد — استخدم زر فتح في تطبيق البريد',
      replyEmpty: 'اكتب نص الرد أولاً',
      saveFailed: 'تعذّر حفظ العملية. تحقق من الاتصال وحاول مجددًا.',
      statusDone: 'تم تحديث حالة التذكرة',
      tabSupport: 'خدمة العملاء',
      tabSubs: 'الاشتراكات',
      subsTitle: 'إدارة الاشتراكات',
      subsDesc: 'ابحث عن حساب مستخدم لمنحه أو إلغاء اشتراك Premium أو قفل حسابه، ثم ولّد أكواد الاسترداد للعملاء.',
      userSearchLabel: 'بحث عن مستخدم',
      userSearchPh: 'user@email.com',
      userSearch: 'بحث',
      usersIdle: 'ابحث بالبريد الإلكتروني أو اضغط تحديث لعرض أحدث الحسابات.',
      usersEmpty: 'لا حسابات مطابقة.',
      usersNoConn: 'تعذّر تحميل الحسابات. تحقق من الاتصال ثم حدّث الصفحة.',
      subsForbidden: 'صلاحية إدارة الاشتراكات غير مفعّلة بعد في قاعدة البيانات. شغّل ملف supabase/admin_console.sql مرة واحدة من Supabase SQL Editor ثم حدّث الصفحة.',
      planUntil: 'Premium حتى',
      freePlan: 'مجاني',
      noExpiry: 'بدون انتهاء',
      lockedBadge: 'مقفل',
      grant30: '+30 يوم Premium',
      grant365: '+365 يوم Premium',
      permanent: 'Premium دائم',
      makeFree: 'إلغاء Premium',
      lockUser: 'قفل الحساب',
      unlockUser: 'فتح الحساب',
      userSaved: 'تم حفظ اشتراك المستخدم',
      codesTitle: 'أكواد الاسترداد',
      codePlan: 'الخطة',
      codeDays: 'المدة (أيام)',
      codeCount: 'العدد',
      genCodes: 'توليد الأكواد',
      generatingCodes: 'جارٍ التوليد…',
      codesGenerated: 'تم توليد الأكواد بنجاح',
      codesEmpty: 'لا أكواد بعد. ولّد أول كود أعلاه.',
      codesNoConn: 'تعذّر تحميل الأكواد. تحقق من الاتصال ثم حدّث الصفحة.',
      codeUnused: 'غير مستخدم',
      codeUsed: 'مستخدم',
      deleteCode: 'حذف',
      copyCode: 'نسخ',
      copied: 'تم النسخ',
      genFailed: 'تعذّر توليد الأكواد. تحقق من الاتصال وصلاحية الأدمن.',
      codeDeleted: 'تم حذف الكود'
    },
    en: {
      title: 'Customer Service Admin — XAMİY',
      adminBadge: 'Support Admin',
      skip: 'Skip to content',
      logout: 'Sign out',
      loginTitle: 'Admin sign in',
      loginDesc: 'A standalone page for the XAMİY support team. Sign in with the approved admin account to view and reply to website support messages.',
      email: 'Email',
      password: 'Password',
      signIn: 'Sign in',
      signingIn: 'Signing in…',
      loginHint: 'Access is limited to the approved admin account. No message is shown before permission is verified.',
      invalidCredentials: 'Incorrect email or password.',
      emailNotConfirmed: 'Email not confirmed yet. Confirm it in Supabase (Authentication), then try again.',
      loginFailed: 'Sign-in is unavailable right now. Check your connection and try again.',
      unauthorized: 'This account is not an approved support admin.',
      sessionExpired: 'Your session has expired. Please sign in again.',
      configMissing: 'Connection settings are incomplete right now.',
      inboxTitle: 'Customer service messages',
      inboxDesc: 'Messages from the website support form. Your reply is saved here and emailed to the customer. Email replies from customers still land in your personal inbox.',
      searchLabel: 'Search messages',
      searchPh: 'Search by name, email or message text…',
      filterLabel: 'Filter messages',
      all: 'All',
      open: 'Open',
      answered: 'Answered',
      closed: 'Closed',
      refresh: 'Refresh',
      loading: 'Loading…',
      empty: 'No support messages yet.',
      emptyFilter: 'No messages match the current search or filter.',
      noConn: 'Could not load messages. Check your connection, then refresh the page.',
      replyLabel: 'Reply to customer',
      replyPlaceholder: 'Write your reply to the customer…',
      sendReply: 'Send reply',
      sending: 'Sending…',
      closeTicket: 'Close ticket',
      reopenTicket: 'Reopen',
      mailApp: 'Open in mail app',
      previousReply: 'Your previous reply',
      sentAt: 'Reply emailed',
      replySent: 'Reply sent to the customer',
      replySaved: 'Reply saved here, but the email could not be sent — use the open-in-mail-app button',
      replyEmpty: 'Write the reply text first',
      saveFailed: 'Could not save. Check your connection and try again.',
      statusDone: 'Ticket status updated',
      tabSupport: 'Customer service',
      tabSubs: 'Subscriptions',
      subsTitle: 'Subscription management',
      subsDesc: 'Find a user account to grant or remove Premium, lock the account, and generate redeem codes for customers.',
      userSearchLabel: 'Find a user',
      userSearchPh: 'user@email.com',
      userSearch: 'Search',
      usersIdle: 'Search by email, or press Refresh to see the newest accounts.',
      usersEmpty: 'No matching accounts.',
      usersNoConn: 'Could not load accounts. Check your connection, then refresh the page.',
      subsForbidden: 'Subscription management permission is not enabled in the database yet. Run supabase/admin_console.sql once from the Supabase SQL Editor, then refresh.',
      planUntil: 'Premium until',
      freePlan: 'Free',
      noExpiry: 'No expiry',
      lockedBadge: 'Locked',
      grant30: 'Premium +30 days',
      grant365: 'Premium +365 days',
      permanent: 'Permanent Premium',
      makeFree: 'Remove Premium',
      lockUser: 'Lock account',
      unlockUser: 'Unlock',
      userSaved: 'User subscription saved',
      codesTitle: 'Redeem codes',
      codePlan: 'Plan',
      codeDays: 'Duration (days)',
      codeCount: 'Count',
      genCodes: 'Generate codes',
      generatingCodes: 'Generating…',
      codesGenerated: 'Codes generated',
      codesEmpty: 'No codes yet. Generate the first one above.',
      codesNoConn: 'Could not load codes. Check your connection, then refresh the page.',
      codeUnused: 'Unused',
      codeUsed: 'Used',
      deleteCode: 'Delete',
      copyCode: 'Copy',
      copied: 'Copied',
      genFailed: 'Could not generate codes. Check your connection and admin permission.',
      codeDeleted: 'Code deleted'
    }
  };

  var els = {};
  function cacheEls() {
    ['loginView', 'adminView', 'loginForm', 'loginEmail', 'loginPassword', 'loginBtn', 'loginMsg',
      'logoutBtn', 'langToggle', 'searchInput', 'refreshBtn', 'ticketList', 'toast',
      'countOpen', 'countAnswered', 'countClosed', 'filtersGroup',
      'tabSupportBtn', 'tabSubsBtn', 'supportTab', 'subsTab', 'userSearch', 'userSearchBtn',
      'usersRefreshBtn', 'userList', 'codePlan', 'codeDays', 'codeCount', 'genCodesBtn', 'newCodes', 'codeList'].forEach(function (id) {
      els[id] = document.getElementById(id);
    });
  }
  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
  }
  function storeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
  }
  function storeDel(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }
  function setLang(lang, render) {
    state.lang = lang === 'en' ? 'en' : 'ar';
    storeSet(LANG_KEY, state.lang);
    nativeCall('setLang', { lang: state.lang });
    document.documentElement.lang = state.lang;
    document.documentElement.dir = state.lang === 'en' ? 'ltr' : 'rtl';
    document.title = t('title');
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph')));
    });
    if (els.langToggle) {
      els.langToggle.textContent = state.lang === 'en' ? 'العربية' : 'English';
      els.langToggle.setAttribute('aria-label', state.lang === 'en' ? 'Switch to Arabic' : 'Switch to English');
    }
    if (els.filtersGroup) els.filtersGroup.setAttribute('aria-label', t('filterLabel'));
    if (render && !els.adminView.hidden) {
      renderTickets();
      if (state.tab === 'subs') { renderUsers(false); renderCodes(false); renderNewCodes(); }
    }
  }
  function toast(message, isError) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.toggle('is-error', !!isError);
    els.toast.hidden = false;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () { els.toast.hidden = true; }, 4200);
  }
  function setLoginMsg(message, isError) {
    if (!els.loginMsg) return;
    els.loginMsg.textContent = message || '';
    els.loginMsg.style.color = isError ? 'var(--bad)' : 'var(--a)';
  }

  function loadSession() {
    try {
      var raw = storeGet(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      return s && s.access_token && s.refresh_token ? s : null;
    } catch (e) { return null; }
  }
  function saveSession(data, emailHint) {
    if (!data || !data.access_token) return null;
    var s = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || (state.session && state.session.refresh_token) || '',
      expires_at: Date.now() + Number(data.expires_in || 3600) * 1000,
      email: (data.user && data.user.email) || emailHint || (state.session && state.session.email) || ''
    };
    state.session = s;
    storeSet(SESSION_KEY, JSON.stringify(s));
    nativeSyncSession();
    return s;
  }
  function clearSession() {
    state.session = null;
    state.tickets = [];
    state.users = [];
    state.usersLoaded = false;
    state.codes = [];
    state.codesLoaded = false;
    state.newCodes = [];
    state.expanded = new Set();
    state.drafts = new Map();
    storeDel(SESSION_KEY);
    nativeCall('clearSession', {});
  }
  function readJson(res) {
    return res.text().then(function (text) {
      if (!text) return {};
      try { return JSON.parse(text); } catch (e) { return {}; }
    }).catch(function () { return {}; });
  }
  function baseHeaders(withAuth) {
    var h = { apikey: CFG.anonKey || '' };
    if (withAuth && state.session && state.session.access_token) {
      h.Authorization = 'Bearer ' + state.session.access_token;
    }
    return h;
  }
  function jsonHeaders(withAuth) {
    var h = baseHeaders(withAuth);
    h['Content-Type'] = 'application/json';
    return h;
  }
  function doFetch(path, opts) {
    opts = opts || {};
    var headers = baseHeaders(!!state.session);
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (opts.prefer) headers.Prefer = opts.prefer;
    return fetch((CFG.url || '') + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body
    });
  }
  function adminNative() {
    try { return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdminSession) || null; } catch (e) { return null; }
  }
  function nativeCall(method, opts) {
    var n = adminNative();
    if (!n || typeof n[method] !== 'function') return;
    try {
      var p = n[method](opts || {});
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  function nativeSyncSession() {
    if (!state.session) return;
    nativeCall('saveSession', {
      url: CFG.url || '', anonKey: CFG.anonKey || '',
      refreshToken: state.session.refresh_token || '',
      email: state.session.email || '', lang: state.lang
    });
  }
  function nativeStartAlerts() {
    nativeSyncSession();
    nativeCall('ensureAlertPermission', {});
    nativeCall('scheduleAlerts', {});
  }
  async function refreshSession() {
    if (!state.session || !state.session.refresh_token || !CFG.url || !CFG.anonKey) return false;
    try {
      var res = await fetch(CFG.url + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: jsonHeaders(false),
        body: JSON.stringify({ refresh_token: state.session.refresh_token })
      });
      var data = await readJson(res);
      if (!res.ok || !data.access_token) return false;
      saveSession(data);
      return true;
    } catch (e) { return false; }
  }
  async function authFetch(path, opts) {
    if (!CFG.url || !CFG.anonKey) throw new Error('config');
    if (state.session && state.session.expires_at - Date.now() < 30000) await refreshSession();
    var res = await doFetch(path, opts);
    if (res.status === 401 && await refreshSession()) {
      res = await doFetch(path, opts);
    }
    return res;
  }
  async function verifyAdmin() {
    try {
      var res = await authFetch('/rest/v1/rpc/is_xamiy_admin', { method: 'POST', body: '{}' });
      var data = await readJson(res);
      if (res.ok) return data === true;
      if (res.status === 401 || res.status === 403) return false;
      return null;
    } catch (e) { return null; }
  }
  function showLogin(message, isError) {
    els.loginView.hidden = false;
    els.adminView.hidden = true;
    els.logoutBtn.hidden = true;
    setLoginMsg(message || '', !!isError);
  }
  function showAdmin() {
    els.loginView.hidden = true;
    els.adminView.hidden = false;
    els.logoutBtn.hidden = false;
    setLoginMsg('', false);
  }
  async function enterAdmin() {
    showAdmin();
    switchTab('support');
    nativeStartAlerts();
    els.ticketList.innerHTML = '';
    var p = document.createElement('p');
    p.className = 'empty';
    p.textContent = t('loading');
    els.ticketList.appendChild(p);
    await loadTickets();
  }
  async function signOut(silent) {
    if (state.session) {
      try {
        await fetch((CFG.url || '') + '/auth/v1/logout', {
          method: 'POST',
          headers: jsonHeaders(true),
          body: '{}'
        });
      } catch (e) {}
    }
    clearSession();
    if (els.ticketList) els.ticketList.innerHTML = '';
    if (els.countOpen) els.countOpen.textContent = '0';
    if (els.countAnswered) els.countAnswered.textContent = '0';
    if (els.countClosed) els.countClosed.textContent = '0';
    showLogin(silent ? '' : t('sessionExpired'), !silent);
  }
  async function handleLogin(ev) {
    ev.preventDefault();
    if (state.busy) return;
    var email = els.loginEmail.value.trim().toLowerCase();
    var password = els.loginPassword.value.trim();
    if (!email || !password) { setLoginMsg(t('invalidCredentials'), true); return; }
    state.busy = true;
    els.loginBtn.disabled = true;
    els.loginBtn.textContent = t('signingIn');
    setLoginMsg(t('signingIn'), false);
    try {
      var res = await fetch((CFG.url || '') + '/auth/v1/token?grant_type=password', {
        method: 'POST',
        headers: jsonHeaders(false),
        body: JSON.stringify({ email: email, password: password })
      });
      var data = await readJson(res);
      if (!res.ok || !data.access_token) {
        var msg = String((data && (data.error_description || data.message || data.error)) || '');
        if (/not confirmed|unconfirmed/i.test(msg)) setLoginMsg(t('emailNotConfirmed'), true);
        else if (/invalid|credentials|password/i.test(msg)) setLoginMsg(t('invalidCredentials'), true);
        else setLoginMsg(t('loginFailed') + (msg ? ' (' + msg.slice(0, 90) + ')' : ''), true);
        return;
      }
      saveSession(data, email);
      var verdict = await verifyAdmin();
      if (verdict === false) {
        clearSession();
        setLoginMsg(t('unauthorized'), true);
        return;
      }
      els.loginPassword.value = '';
      await enterAdmin();
    } catch (e) {
      setLoginMsg(t('loginFailed'), true);
    } finally {
      state.busy = false;
      els.loginBtn.disabled = false;
      els.loginBtn.textContent = t('signIn');
    }
  }

  function ticketStatus(ticket) {
    return ticket && ['open', 'answered', 'closed'].indexOf(ticket.status) >= 0 ? ticket.status : 'open';
  }
  function subjectLabel(code) {
    var map = SUBJECTS[code] || SUBJECTS.general;
    return map[state.lang] || map.en;
  }
  function formatDate(value) {
    try {
      var d = new Date(value);
      if (isNaN(d.getTime())) return String(value || '');
      return new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-u-nu-latn' : 'en', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(d);
    } catch (e) { return String(value || ''); }
  }
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function filteredTickets() {
    var q = state.query.trim().toLowerCase();
    return state.tickets.filter(function (ticket) {
      if (state.filter && ticketStatus(ticket) !== state.filter) return false;
      if (!q) return true;
      var hay = [ticket.name, ticket.email, ticket.subject, ticket.message, ticket.reply].join('\n').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function renderTickets() {
    if (!els.ticketList) return;
    var counts = { open: 0, answered: 0, closed: 0 };
    state.tickets.forEach(function (ticket) { counts[ticketStatus(ticket)]++; });
    els.countOpen.textContent = String(counts.open);
    els.countAnswered.textContent = String(counts.answered);
    els.countClosed.textContent = String(counts.closed);

    var list = filteredTickets();
    els.ticketList.replaceChildren();
    if (!list.length) {
      els.ticketList.appendChild(el('p', 'empty', t(state.tickets.length ? 'emptyFilter' : 'empty')));
      return;
    }

    list.forEach(function (ticket) {
      var id = String(ticket.id || '');
      var status = ticketStatus(ticket);
      var card = el('article', 'ticket-card');
      var top = el('div', 'ticket-top');

      var toggle = el('button', 'ticket-toggle');
      toggle.type = 'button';
      var name = el('strong', null, ticket.name || '');
      var email = el('span', 'ticket-email', ticket.email || '');
      email.dir = 'ltr';
      toggle.appendChild(name);
      toggle.appendChild(document.createTextNode(' '));
      toggle.appendChild(email);
      var expanded = state.expanded.has(id);
      toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      toggle.addEventListener('click', function () {
        if (state.expanded.has(id)) state.expanded.delete(id); else state.expanded.add(id);
        body.hidden = !state.expanded.has(id);
        toggle.setAttribute('aria-expanded', body.hidden ? 'false' : 'true');
      });

      var pill = el('span', 'pill pill-' + status, t(status));
      top.appendChild(toggle);
      top.appendChild(pill);
      card.appendChild(top);

      var body = el('div', 'ticket-body');
      body.hidden = !expanded;
      var metaText = subjectLabel(ticket.subject) + ' · ' + formatDate(ticket.created_at);
      if (ticket.lang) metaText += ' · ' + String(ticket.lang).toUpperCase();
      body.appendChild(el('p', 'ticket-meta', metaText));
      body.appendChild(el('div', 'message-box', ticket.message || ''));

      if (ticket.reply) {
        var prev = el('div', 'reply-box');
        prev.appendChild(el('small', null, t('previousReply')));
        prev.appendChild(el('div', null, ticket.reply));
        body.appendChild(prev);
      }

      var label = el('label', 'reply-form');
      var labelText = el('span', null, t('replyLabel'));
      var textarea = document.createElement('textarea');
      textarea.id = 'reply-' + id;
      textarea.dir = 'auto';
      textarea.rows = 4;
      textarea.placeholder = t('replyPlaceholder');
      textarea.value = state.drafts.has(id) ? state.drafts.get(id) : '';
      textarea.addEventListener('input', function () { state.drafts.set(id, textarea.value); });
      label.appendChild(labelText);
      label.appendChild(textarea);
      body.appendChild(label);

      var actions = el('div', 'actions');
      var sendBtn = el('button', 'btn btn-primary', t('sendReply'));
      sendBtn.type = 'button';
      sendBtn.addEventListener('click', function () { sendReply(ticket, sendBtn, textarea); });
      actions.appendChild(sendBtn);

      var statusBtn = el('button', 'btn btn-ghost', status === 'closed' ? t('reopenTicket') : t('closeTicket'));
      statusBtn.type = 'button';
      statusBtn.addEventListener('click', function () {
        setTicketStatus(ticket, statusBtn, status === 'closed' ? (ticket.reply ? 'answered' : 'open') : 'closed');
      });
      actions.appendChild(statusBtn);

      var mail = document.createElement('a');
      mail.className = 'btn btn-ghost';
      mail.href = 'mailto:' + (ticket.email || '') + '?subject=' + encodeURIComponent('Re: ' + subjectLabel(ticket.subject));
      mail.textContent = t('mailApp');
      actions.appendChild(mail);
      body.appendChild(actions);

      if (ticket.emailed_at) {
        body.appendChild(el('p', 'ticket-meta', t('sentAt') + ': ' + formatDate(ticket.emailed_at)));
      }
      card.appendChild(body);
      els.ticketList.appendChild(card);
    });
  }
  async function loadTickets() {
    if (!state.session || !els.ticketList) return;
    try {
      var res = await authFetch('/rest/v1/support_tickets?select=*&order=created_at.desc&limit=100');
      var data = await readJson(res);
      if (!res.ok || !Array.isArray(data)) throw new Error('load failed');
      state.tickets = data;
      renderTickets();
    } catch (e) {
      els.ticketList.replaceChildren(el('p', 'empty', t('noConn')));
    }
  }
  async function sendReply(ticket, button, textarea) {
    if (state.busy) return;
    var reply = textarea.value.trim();
    if (!reply) {
      toast(t('replyEmpty'), true);
      textarea.focus();
      return;
    }
    state.busy = true;
    button.disabled = true;
    button.textContent = t('sending');
    try {
      var patchRes = await authFetch('/rest/v1/support_tickets?id=eq.' + encodeURIComponent(ticket.id), {
        method: 'PATCH',
        body: JSON.stringify({
          reply: reply.slice(0, 5000),
          status: 'answered',
          replied_at: new Date().toISOString()
        }),
        prefer: 'return=representation'
      });
      if (!patchRes.ok) throw new Error('save failed');
      var emailed = false;
      try {
        var fnRes = await authFetch('/functions/v1/support-reply', {
          method: 'POST',
          body: JSON.stringify({ ticket_id: ticket.id })
        });
        var fnData = await readJson(fnRes);
        emailed = !!(fnRes.ok && fnData && fnData.sent);
      } catch (e) {}
      state.drafts.delete(String(ticket.id));
      toast(emailed ? t('replySent') : t('replySaved'), !emailed);
      await loadTickets();
    } catch (e) {
      toast(t('saveFailed'), true);
    } finally {
      state.busy = false;
      button.disabled = false;
      button.textContent = t('sendReply');
    }
  }
  async function setTicketStatus(ticket, button, nextStatus) {
    if (state.busy) return;
    state.busy = true;
    button.disabled = true;
    try {
      var res = await authFetch('/rest/v1/support_tickets?id=eq.' + encodeURIComponent(ticket.id), {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
        prefer: 'return=representation'
      });
      var data = await readJson(res);
      if (!res.ok) throw new Error('save failed');
      if (Array.isArray(data) && data[0]) {
        state.tickets = state.tickets.map(function (x) { return String(x.id) === String(ticket.id) ? data[0] : x; });
      } else {
        state.tickets = state.tickets.map(function (x) {
          return String(x.id) === String(ticket.id) ? Object.assign({}, x, { status: nextStatus }) : x;
        });
      }
      renderTickets();
      toast(t('statusDone'), false);
    } catch (e) {
      toast(t('saveFailed'), true);
    } finally {
      state.busy = false;
      button.disabled = false;
    }
  }

  /* ---------- subscriptions tab (v112 admin app) ---------- */
  function switchTab(name) {
    state.tab = name === 'subs' ? 'subs' : 'support';
    var sup = state.tab === 'support';
    if (els.supportTab) els.supportTab.hidden = !sup;
    if (els.subsTab) els.subsTab.hidden = sup;
    [els.tabSupportBtn, els.tabSubsBtn].forEach(function (b) {
      if (!b) return;
      var on = b.getAttribute('data-tab') === state.tab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (!sup && !state.usersLoaded) loadUsers();
    if (!sup && !state.codesLoaded) loadCodes();
  }
  function copyText(txt) {
    function done() { toast(t('copied'), false); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done).catch(function () { fallback(); done(); });
    } else { fallback(); done(); }
  }
  function planMeta(user) {
    var plan = String(user.plan || 'free');
    var until = user.pro_until ? new Date(user.pro_until) : null;
    var activePremium = plan === 'premium' && (!until || until > new Date());
    var text;
    if (activePremium) text = t('planUntil') + ' ' + (user.pro_until ? formatDate(user.pro_until) : t('noExpiry'));
    else if (plan === 'free') text = t('freePlan');
    else text = plan + (user.pro_until ? ' · ' + formatDate(user.pro_until) : '');
    return { plan: plan, activePremium: activePremium, text: text };
  }
  function renderUsers(forbidden) {
    if (!els.userList) return;
    els.userList.replaceChildren();
    if (forbidden) { els.userList.appendChild(el('p', 'empty', t('subsForbidden'))); return; }
    if (!state.usersLoaded) { els.userList.appendChild(el('p', 'empty', t('usersIdle'))); return; }
    if (!state.users.length) { els.userList.appendChild(el('p', 'empty', t('usersEmpty'))); return; }
    state.users.forEach(function (user) {
      var meta = planMeta(user);
      var card = el('article', 'ticket-card');
      var top = el('div', 'ticket-top');
      var title = el('div', 'ticket-toggle');
      var email = el('strong', null, user.email || '');
      email.dir = 'ltr';
      title.appendChild(email);
      if (user.name) title.appendChild(el('span', 'ticket-email', ' · ' + user.name));
      top.appendChild(title);
      top.appendChild(el('span', 'pill ' + (meta.activePremium ? 'pill-premium' : meta.plan === 'free' ? 'pill-free' : 'pill-open'), meta.plan));
      if (user.locked) top.appendChild(el('span', 'pill pill-locked', t('lockedBadge')));
      card.appendChild(top);
      card.appendChild(el('p', 'ticket-meta', meta.text));
      var actions = el('div', 'actions');
      [['grant30', t('grant30')], ['grant365', t('grant365')], ['permanent', t('permanent')],
       ['free', t('makeFree')], ['locktoggle', user.locked ? t('unlockUser') : t('lockUser')]].forEach(function (pair) {
        var b = el('button', 'btn btn-ghost btn-mini', pair[1]);
        b.type = 'button';
        b.setAttribute('data-act', pair[0]);
        b.setAttribute('data-uid', String(user.id));
        actions.appendChild(b);
      });
      card.appendChild(actions);
      els.userList.appendChild(card);
    });
  }
  async function loadUsers() {
    if (!state.session || !els.userList) return;
    els.userList.replaceChildren(el('p', 'empty', t('loading')));
    var q = state.queryUsers.trim().replace(/[%*(),]/g, ' ').trim();
    var path = '/rest/v1/profiles?select=id,email,name,plan,pro_until,plan_since,locked,updated_at&order=updated_at.desc&limit=50';
    if (q) path += '&or=' + encodeURIComponent('(email.ilike.*' + q + '*,name.ilike.*' + q + '*)');
    try {
      var res = await authFetch(path);
      var data = await readJson(res);
      if (res.status === 401 || res.status === 403) { state.users = []; state.usersLoaded = true; renderUsers(true); return; }
      if (!res.ok || !Array.isArray(data)) throw new Error('users');
      state.users = data;
      state.usersLoaded = true;
      renderUsers(false);
    } catch (e) {
      els.userList.replaceChildren(el('p', 'empty', t('usersNoConn')));
    }
  }
  async function userAction(user, act, button) {
    if (state.busy) return;
    var now = new Date();
    function addDays(base, d) { var x = new Date(base); x.setDate(x.getDate() + d); return x.toISOString(); }
    var cur = user.pro_until && new Date(user.pro_until) > now ? new Date(user.pro_until) : now;
    var payload = null;
    if (act === 'grant30') payload = { plan: 'premium', pro_until: addDays(cur, 30), plan_since: user.plan_since || now.toISOString() };
    else if (act === 'grant365') payload = { plan: 'premium', pro_until: addDays(cur, 365), plan_since: user.plan_since || now.toISOString() };
    else if (act === 'permanent') payload = { plan: 'premium', pro_until: '2099-12-31T00:00:00Z', plan_since: user.plan_since || now.toISOString() };
    else if (act === 'free') payload = { plan: 'free', pro_until: null };
    else if (act === 'locktoggle') payload = { locked: !user.locked };
    if (!payload) return;
    state.busy = true;
    if (button) button.disabled = true;
    try {
      var res = await authFetch('/rest/v1/profiles?id=eq.' + encodeURIComponent(user.id), {
        method: 'PATCH',
        body: JSON.stringify(payload),
        prefer: 'return=representation'
      });
      var data = await readJson(res);
      if (res.status === 401 || res.status === 403) { toast(t('subsForbidden'), true); return; }
      if (!res.ok || !Array.isArray(data) || !data[0]) throw new Error('save user');
      state.users = state.users.map(function (x) { return String(x.id) === String(user.id) ? data[0] : x; });
      renderUsers(false);
      toast(t('userSaved'), false);
    } catch (e) {
      toast(t('saveFailed'), true);
    } finally {
      state.busy = false;
      if (button) button.disabled = false;
    }
  }
  function codeValue(row) { return String(row.code || row.c || ''); }
  function renderCodes(forbidden) {
    if (!els.codeList) return;
    els.codeList.replaceChildren();
    if (forbidden) { els.codeList.appendChild(el('p', 'empty', t('subsForbidden'))); return; }
    if (!state.codesLoaded) return;
    if (!state.codes.length) { els.codeList.appendChild(el('p', 'empty', t('codesEmpty'))); return; }
    state.codes.forEach(function (row) {
      var code = codeValue(row);
      var used = !!(row.used_by || row.used_at);
      var r = el('div', 'code-row');
      var val = el('span', 'code-val', code);
      val.dir = 'ltr';
      r.appendChild(val);
      var metaParts = [];
      if (row.plan) metaParts.push(String(row.plan));
      if (row.days) metaParts.push(String(row.days) + 'd');
      if (row.created_at) metaParts.push(formatDate(row.created_at));
      if (metaParts.length) r.appendChild(el('span', 'code-meta', metaParts.join(' · ')));
      r.appendChild(el('span', 'pill ' + (used ? 'pill-closed' : 'pill-open'), used ? t('codeUsed') : t('codeUnused')));
      var copyBtn = el('button', 'btn btn-ghost btn-mini', t('copyCode'));
      copyBtn.type = 'button';
      copyBtn.setAttribute('data-cact', 'copy');
      copyBtn.setAttribute('data-code', code);
      r.appendChild(copyBtn);
      if (!used && code) {
        var delBtn = el('button', 'btn btn-ghost btn-mini', t('deleteCode'));
        delBtn.type = 'button';
        delBtn.setAttribute('data-cact', 'del');
        delBtn.setAttribute('data-code', code);
        r.appendChild(delBtn);
      }
      els.codeList.appendChild(r);
    });
  }
  async function loadCodes() {
    if (!state.session || !els.codeList) return;
    try {
      var res = await authFetch('/rest/v1/redeem_codes?select=*&order=created_at.desc&limit=50');
      var data = await readJson(res);
      if (!res.ok && res.status !== 401 && res.status !== 403) {
        res = await authFetch('/rest/v1/redeem_codes?select=*&limit=50');
        data = await readJson(res);
      }
      if (res.status === 401 || res.status === 403) { state.codes = []; state.codesLoaded = true; renderCodes(true); return; }
      if (!res.ok || !Array.isArray(data)) throw new Error('codes');
      state.codes = data;
      state.codesLoaded = true;
      renderCodes(false);
    } catch (e) {
      if (els.codeList) els.codeList.replaceChildren(el('p', 'empty', t('codesNoConn')));
    }
  }
  function randCode() {
    var alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var a = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a);
    else for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
    var chars = '';
    for (var j = 0; j < 16; j++) chars += alpha[a[j] % alpha.length];
    return 'XAMY-' + chars.slice(0, 4) + '-' + chars.slice(4, 8) + '-' + chars.slice(8, 12) + '-' + chars.slice(12, 16);
  }
  function renderNewCodes() {
    if (!els.newCodes) return;
    els.newCodes.replaceChildren();
    (state.newCodes || []).forEach(function (code) {
      var chip = el('span', 'new-code');
      var val = el('span', null, code);
      val.dir = 'ltr';
      chip.appendChild(val);
      var b = el('button', 'btn btn-ghost btn-mini', t('copyCode'));
      b.type = 'button';
      b.setAttribute('data-ncopy', code);
      chip.appendChild(b);
      els.newCodes.appendChild(chip);
    });
  }
  async function generateCodes() {
    if (state.busy) return;
    var plan = els.codePlan.value;
    var days = Math.max(1, Math.min(3650, parseInt(els.codeDays.value, 10) || 0));
    var count = Math.max(1, Math.min(20, parseInt(els.codeCount.value, 10) || 0));
    if (!days || !count) { toast(t('genFailed'), true); return; }
    var rows = [];
    for (var i = 0; i < count; i++) rows.push({ code: randCode(), plan: plan, days: days });
    state.busy = true;
    els.genCodesBtn.disabled = true;
    els.genCodesBtn.textContent = t('generatingCodes');
    try {
      var res = await authFetch('/rest/v1/redeem_codes', {
        method: 'POST',
        body: JSON.stringify(rows),
        prefer: 'return=representation'
      });
      var data = await readJson(res);
      if (res.status === 401 || res.status === 403) { toast(t('subsForbidden'), true); return; }
      if (!res.ok) throw new Error('gen codes');
      state.newCodes = (Array.isArray(data) && data.length ? data.map(codeValue).filter(Boolean) : rows.map(function (r) { return r.code; }));
      renderNewCodes();
      toast(t('codesGenerated'), false);
      await loadCodes();
    } catch (e) {
      toast(t('genFailed'), true);
    } finally {
      state.busy = false;
      els.genCodesBtn.disabled = false;
      els.genCodesBtn.textContent = t('genCodes');
    }
  }
  async function deleteCode(code, button) {
    if (state.busy || !code) return;
    state.busy = true;
    if (button) button.disabled = true;
    try {
      var res = await authFetch('/rest/v1/redeem_codes?code=eq.' + encodeURIComponent(code), { method: 'DELETE' });
      if (!res.ok) throw new Error('delete code');
      state.codes = state.codes.filter(function (r) { return codeValue(r) !== code; });
      state.newCodes = (state.newCodes || []).filter(function (c) { return c !== code; });
      renderCodes(false);
      renderNewCodes();
      toast(t('codeDeleted'), false);
    } catch (e) {
      toast(t('saveFailed'), true);
    } finally {
      state.busy = false;
      if (button) button.disabled = false;
    }
  }

  function bindEvents() {
    els.loginForm.addEventListener('submit', handleLogin);
    els.logoutBtn.addEventListener('click', function () { signOut(false); });
    els.langToggle.addEventListener('click', function () {
      setLang(state.lang === 'en' ? 'ar' : 'en', true);
    });
    els.refreshBtn.addEventListener('click', function () { loadTickets(); });
    els.tabSupportBtn.addEventListener('click', function () { switchTab('support'); });
    els.tabSubsBtn.addEventListener('click', function () { switchTab('subs'); });
    els.userSearchBtn.addEventListener('click', function () {
      state.queryUsers = els.userSearch.value;
      state.usersLoaded = false;
      loadUsers();
    });
    els.usersRefreshBtn.addEventListener('click', function () {
      state.queryUsers = els.userSearch.value;
      loadUsers();
    });
    els.userSearch.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        state.queryUsers = els.userSearch.value;
        state.usersLoaded = false;
        loadUsers();
      }
    });
    els.userList.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!b) return;
      var uid = b.getAttribute('data-uid');
      var user = state.users.find(function (x) { return String(x.id) === uid; });
      if (user) userAction(user, b.getAttribute('data-act'), b);
    });
    els.genCodesBtn.addEventListener('click', generateCodes);
    els.codeList.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-cact]') : null;
      if (!b) return;
      var code = b.getAttribute('data-code');
      if (b.getAttribute('data-cact') === 'copy') copyText(code);
      else deleteCode(code, b);
    });
    els.newCodes.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-ncopy]') : null;
      if (b) copyText(b.getAttribute('data-ncopy'));
    });
    els.searchInput.addEventListener('input', function () {
      state.query = els.searchInput.value;
      renderTickets();
    });
    document.querySelectorAll('.filter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.filter = btn.getAttribute('data-filter') || '';
        document.querySelectorAll('.filter-btn').forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        renderTickets();
      });
    });
  }
  async function init() {
    cacheEls();
    bindEvents();
    setLang(storeGet(LANG_KEY) === 'en' ? 'en' : 'ar', false);
    if (!CFG.url || !CFG.anonKey) {
      showLogin(t('configMissing'), true);
      return;
    }
    state.session = loadSession();
    if (!state.session) {
      showLogin('', false);
      return;
    }
    showAdmin();
    els.ticketList.replaceChildren(el('p', 'empty', t('loading')));
    var verdict = await verifyAdmin();
    if (verdict === false) {
      clearSession();
      showLogin(t('unauthorized'), true);
      return;
    }
    nativeStartAlerts();
    await loadTickets();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
