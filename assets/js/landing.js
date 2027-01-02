/* XAMİY landing — service worker registration + AR/EN toggle (shared pref with Business Pro). */
(function () {
  'use strict';
  if ('serviceWorker' in navigator) {
    try { navigator.serviceWorker.register('./sw.js'); } catch (e) { /* private mode: landing still works */ }
  }

  var STR = {
    ar: {
      nav_features: 'الميزات', nav_how: 'كيف يعمل', nav_pricing: 'الأسعار', nav_support: 'الدعم',
      nav_faq: 'الأسئلة الشائعة', nav_privacy: 'الخصوصية', nav_security: 'الأمان',
      login: 'تسجيل الدخول', cta_start: 'إنشاء حساب شركتك', cta_explore: 'اكتشف الميزات',
      badge: 'منظومة إدارة الشركات من الجيل الجديد',
      hero_title: 'كل شركتك… منظمة في مكان واحد',
      hero_sub: 'موظفون ودوام ورواتب وفواتير ومخزون وتقارير — نظام واحد أنيق يعمل من المتصفح، يزامن بيانات شركتك سحابيًا، ويمنح كل موظف دخوله الآمن بمفتاحه الخاص.',
      hero_note: 'تسجيل سريع — بيانات شركتك اختيارية ويمكن إضافتها عند إنشاء حسابك أو لاحقًا.',
      m_sales: 'مبيعات اليوم', m_staff: 'الفريق', m_tasks: 'مهام مفتوحة',
      m_row1: 'تمت الموافقة على إجازة أحمد', m_row2: 'فاتورة #1042 مُسددة',
      feat_title: 'ميزات مصممة للشركات والفرق', feat_sub: 'كل ما تحتاجه إدارتك اليومية — دون فوضى الجداول والملفات المتناثرة.',
      f1t: 'الموظفون والأقسام', f1d: 'هيكل شركتك وأقسامها وصلاحيات كل موظف بدقة — من العرض وحتى الحذف والتوقيع.',
      f2t: 'الحضور والدوام والإجازات', f2d: 'تتبع الحضور والانصراف والإجازات وساعات العمل الإضافية لكل موظف في سجل واحد واضح.',
      f3t: 'الرواتب والضرائب والمحاسبة', f3d: 'رواتب شهرية منظمة، مستحقات ضريبية محسوبة تلقائيًا، وقيود محاسبية جاهزة للمراجعة.',
      f4t: 'الفواتير ونقطة البيع', f4d: 'فواتير احترافية مع الضريبة، ونقطة بيع سريعة للمتاجر — من إنشاء الفاتورة حتى إغلاق اليوم.',
      f5t: 'المخزون والمشتريات', f5d: 'منتجات وموردين وحركات مخزون وتنبيهات انخفاض — صورة حية لما يدخل ويخرج من مستودعك.',
      f6t: 'تقارير وسير توقيع آمنة', f6d: 'إحصائيات وأرباح لحظية، واعتمادات متسلسلة بتوقيع رقمي لكل خطوة حساسة في شركتك.',
      how_title: 'ابدأ في ثلاث خطوات',
      s1t: 'أنشئ حسابك', s1d: 'الاسم الكامل والبريد وكلمة المرور — وبيانات شركتك اختيارية عند التسجيل.',
      s2t: 'جهّز شركتك', s2d: 'أضف أقسامك وفريقك وأدواتك من محرر النظام الجاهز والقوالب المعدة مسبقًا.',
      s3t: 'اعمل من أي مكان', s3d: 'الموظفون يدخلون بمفاتيح مرورهم من أجهزتهم، وتتزامن بياناتكم فورًا تحت حساب المالك.',
      r1t: 'للمالك', r1d: 'تحكم كامل: إنشاء الشركات والمتاجر، إدارة الموظفين والصلاحيات، ومراجعة كل العمليات المعلقة قبل اعتمادها.',
      r2t: 'للموظف', r2d: 'دخول سريع بمفتاح مرور شخصي، وواجهة نظيفة بأدواته فقط — مع توقيع رقمي على الخطوات التي تخصه.',
      cta_title: 'جاهز تنظم شركتك؟', cta_sub: 'أنشئ حسابك الآن، وسجّل شركتك في دقائق.',
      rights: 'جميع الحقوق محفوظة', langBtn: 'EN'
    },
    en: {
      nav_features: 'Features', nav_how: 'How it works', nav_pricing: 'Pricing', nav_support: 'Support',
      nav_faq: 'FAQ', nav_privacy: 'Privacy', nav_security: 'Security',
      login: 'Log in', cta_start: 'Create your company account', cta_explore: 'Explore features',
      badge: 'The next-generation company management suite',
      hero_title: 'Your whole company, organized in one place',
      hero_sub: 'Employees, attendance, payroll, invoices, inventory and reports — one elegant browser-based system that syncs your company data to the cloud and gives every employee secure access with their own key.',
      hero_note: 'Quick sign-up — company details are optional and can be added at registration or later.',
      m_sales: "Today's sales", m_staff: 'Team', m_tasks: 'Open tasks',
      m_row1: "Ahmad's leave was approved", m_row2: 'Invoice #1042 paid',
      feat_title: 'Built for companies and teams', feat_sub: 'Everything your daily management needs — without the chaos of scattered spreadsheets and files.',
      f1t: 'Employees & departments', f1d: 'Your company structure, departments and precise per-employee permissions — from viewing to deleting and signing.',
      f2t: 'Attendance, shifts & leave', f2d: 'Track check-ins, departures, leave and overtime for every employee in one clear record.',
      f3t: 'Payroll, taxes & accounting', f3d: 'Organized monthly payroll, automatically computed tax dues, and accounting entries ready for review.',
      f4t: 'Invoices & point of sale', f4d: 'Professional invoices with tax, and a fast POS for stores — from issuing an invoice to closing the day.',
      f5t: 'Inventory & purchasing', f5d: 'Products, suppliers, stock movements and low-stock alerts — a live picture of what enters and leaves your warehouse.',
      f6t: 'Reports & secure signature flows', f6d: 'Real-time statistics and profits, with chained approvals and a digital signature on every sensitive step.',
      how_title: 'Get started in three steps',
      s1t: 'Create your account', s1d: 'Full name, email and password — company details are optional at sign-up.',
      s2t: 'Set up your company', s2d: 'Add your departments, team and tools with the ready system editor and templates.',
      s3t: 'Work from anywhere', s3d: "Employees sign in with their own access keys on their devices, and your data syncs instantly under the owner's account.",
      r1t: 'For the owner', r1d: 'Full control: create companies and stores, manage employees and permissions, and review every pending operation before approving it.',
      r2t: 'For the employee', r2d: 'Fast sign-in with a personal access key and a clean interface with only their tools — plus a digital signature on their own steps.',
      cta_title: 'Ready to organize your company?', cta_sub: 'Create your account now and register your company in minutes.',
      rights: 'All rights reserved', langBtn: 'عربي'
    }
  };

  function store(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) { return null; }
  }

  function apply(lang) {
    var dict = STR[lang] || STR.ar;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (dict[key]) el.textContent = dict[key];
    });
    document.title = lang === 'ar' ? 'XAMİY — نظام إدارة الشركات المتكامل' : 'XAMİY — Integrated Company Management';
    var btn = document.getElementById('langToggle');
    if (btn) btn.textContent = dict.langBtn;
  }

  var lang = store('xamiy-bp-lang');
  if (lang !== 'ar' && lang !== 'en') lang = 'ar';
  apply(lang);

  var toggle = document.getElementById('langToggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      lang = lang === 'ar' ? 'en' : 'ar';
      store('xamiy-bp-lang', lang);
      apply(lang);
    });
  }

  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
