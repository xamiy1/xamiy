/* XAMİY Business Pro — template catalog.
   Templates are generated as: record type (entity) × way of using it (variant). */
(function (root) {
'use strict';

// field: [key, Arabic, English, type, extra]
const F = (k, ar, en, type = 'text', extra) => Object.assign({ k, ar, en, type }, extra);
const BASE = {
  person: [F('name', 'الاسم', 'Name', 'text', { req: 1 }), F('phone', 'الهاتف', 'Phone', 'phone'), F('email', 'البريد', 'Email', 'email'), F('note', 'ملاحظات', 'Notes', 'long')],
  item:   [F('name', 'الاسم', 'Name', 'text', { req: 1 }), F('code', 'الرمز', 'Code'), F('unit', 'الوحدة', 'Unit'), F('price', 'السعر', 'Price', 'money')],
  doc:    [F('name', 'العنوان', 'Title', 'text', { req: 1 }), F('ref', 'الرقم المرجعي', 'Reference'), F('date', 'التاريخ', 'Date', 'date'), F('note', 'التفاصيل', 'Details', 'long')],
  work:   [F('name', 'العنوان', 'Title', 'text', { req: 1 }), F('owner', 'المسؤول', 'Assignee'), F('due', 'موعد التسليم', 'Due date', 'date'), F('note', 'التفاصيل', 'Details', 'long')],
  asset:  [F('name', 'الاسم', 'Name', 'text', { req: 1 }), F('serial', 'الرقم التسلسلي', 'Serial no.'), F('place', 'الموقع', 'Location'), F('value', 'القيمة', 'Value', 'money')]
};

// "Arabic|English|category"
const COMMON = [
  'العملاء|Customers|person', 'الموردون|Suppliers|person', 'الموظفون|Staff|person', 'المتقدمون للوظائف|Job applicants|person', 'الشركاء|Partners|person', 'العملاء المحتملون|Leads|person', 'جهات الاتصال|Contacts|person', 'المقاولون|Contractors|person',
  'المنتجات|Products|item', 'الخدمات|Services|item', 'المواد الخام|Raw materials|item', 'قطع الغيار|Spare parts|item', 'المستلزمات المكتبية|Office supplies|item', 'الباقات|Packages|item', 'العروض الترويجية|Promotions|item',
  'الفواتير|Invoices|doc', 'عروض الأسعار|Quotations|doc', 'العقود|Contracts|doc', 'أوامر الشراء|Purchase orders|doc', 'المبيعات|Sales|doc', 'المشتريات|Purchases|doc', 'المصاريف|Expenses|doc', 'الإيرادات|Revenues|doc', 'سندات القبض|Receipts|doc', 'سندات الصرف|Payment vouchers|doc', 'التقارير|Reports|doc', 'المحاضر|Meeting minutes|doc', 'السياسات|Policies|doc', 'الشكاوى|Complaints|doc', 'المرتجعات|Returns|doc', 'الإجازات|Leave requests|doc', 'الرواتب|Payroll|doc',
  'المهام|Tasks|work', 'المشاريع|Projects|work', 'المواعيد|Appointments|work', 'تذاكر الدعم|Support tickets|work', 'طلبات الصيانة|Maintenance requests|work', 'الحملات التسويقية|Marketing campaigns|work', 'الاجتماعات|Meetings|work', 'خطط التدريب|Training plans|work', 'التوصيلات|Deliveries|work', 'الأهداف|Goals|work',
  'الأجهزة|Devices|asset', 'المركبات|Vehicles|asset', 'الأثاث|Furniture|asset', 'المعدات|Equipment|asset', 'العقارات|Properties|asset', 'التراخيص|Licences|asset',
  'العملاء المميزون|VIP customers|person', 'المستشارون|Consultants|person', 'العهد|Custody items|asset', 'المفاتيح وبطاقات الدخول|Keys and access cards|asset', 'القروض والسلف|Loans and advances|doc', 'الضرائب|Taxes|doc', 'الاقتراحات|Suggestions|doc', 'المخاطر|Risks|work'
];

const INDUSTRIES = [
  ['retail', 'تجارة التجزئة', 'Retail', 'الفروع|Branches|asset;الأقسام|Aisles|item;أعضاء الولاء|Loyalty members|person;جرد الرفوف|Shelf counts|work;الكوبونات|Coupons|item;المناوبات|Shifts|work;صندوق النقد|Cash drawer|doc;التالف|Damaged goods|doc;الملصقات السعرية|Price labels|item;بطاقات الهدايا|Gift cards|item'],
  ['food', 'المطاعم والمقاهي', 'Restaurants & cafés', 'قائمة الطعام|Menu items|item;الوصفات|Recipes|doc;المكونات|Ingredients|item;الطاولات|Tables|asset;الحجوزات|Reservations|work;طلبات المطبخ|Kitchen orders|work;الهدر|Food waste|doc;سجل الحرارة|Temperature logs|doc;السائقون|Drivers|person;طلبات التموين|Catering orders|doc'],
  ['health', 'العيادات والصحة', 'Clinics & health', 'المرضى|Patients|person;الأطباء|Doctors|person;الزيارات|Visits|work;الوصفات الطبية|Prescriptions|doc;الأدوية|Medicines|item;الفحوصات|Lab tests|doc;غرف العلاج|Treatment rooms|asset;مطالبات التأمين|Insurance claims|doc;التعقيم|Sterilisation|work;التحويلات الطبية|Referrals|doc'],
  ['edu', 'التعليم والتدريب', 'Education', 'الطلاب|Students|person;المعلمون|Teachers|person;أولياء الأمور|Parents|person;الدورات|Courses|item;الحصص|Classes|work;الحضور|Attendance|doc;الدرجات|Grades|doc;الواجبات|Assignments|work;القاعات|Classrooms|asset;الرسوم الدراسية|Tuition fees|doc'],
  ['construct', 'المقاولات والبناء', 'Construction', 'المواقع|Sites|asset;المناقصات|Tenders|doc;مراحل التنفيذ|Milestones|work;يوميات الموقع|Daily logs|doc;مقاولو الباطن|Subcontractors|person;مواد البناء|Building materials|item;المعدات الثقيلة|Heavy machinery|asset;فحوص السلامة|Safety inspections|work;أوامر التغيير|Change orders|doc;المستخلصات|Progress claims|doc'],
  ['realestate', 'العقارات', 'Real estate', 'الوحدات|Units|asset;المستأجرون|Tenants|person;الملاك|Owners|person;عقود الإيجار|Leases|doc;الدفعات الإيجارية|Rent payments|doc;المعاينات|Viewings|work;العمولات|Commissions|doc;أعمال الوحدات|Unit repairs|work;الإعلانات العقارية|Listings|item;التأمينات|Deposits|doc'],
  ['logistics', 'النقل واللوجستيات', 'Transport & logistics', 'الشحنات|Shipments|work;الرحلات|Trips|work;سائقو الأسطول|Fleet drivers|person;المستودعات|Warehouses|asset;الوقود|Fuel logs|doc;المسارات|Routes|doc;البضائع المستلمة|Inbound goods|doc;البضائع الصادرة|Outbound goods|doc;الحاويات|Containers|asset;التخليص الجمركي|Customs files|doc'],
  ['factory', 'الصناعة والإنتاج', 'Manufacturing', 'أوامر الإنتاج|Production orders|work;خطوط الإنتاج|Production lines|asset;قوائم المواد|Bills of materials|doc;فحوص الجودة|Quality checks|work;الأعطال|Breakdowns|work;الدفعات المنتجة|Batches|item;المخلفات|Scrap|doc;الورديات|Work shifts|work;القوالب|Moulds|asset;عيوب المنتج|Defects|doc'],
  ['tech', 'التقنية والبرمجة', 'Software & IT', 'الأخطاء البرمجية|Bugs|work;الإصدارات|Releases|work;طلبات الميزات|Feature requests|work;الاشتراكات|Subscriptions|item;الخوادم|Servers|asset;النطاقات|Domains|asset;دورات العمل|Sprints|work;المستودعات البرمجية|Code repositories|asset;الحوادث التقنية|Incidents|doc;مقترحات العملاء|Proposals|doc'],
  ['beauty', 'الصالونات والتجميل', 'Salons & beauty', 'الزبائن|Clients|person;المختصون|Stylists|person;جلسات التجميل|Beauty sessions|work;مستحضرات التجميل|Cosmetics|item;كراسي العمل|Chairs|asset;العضويات|Memberships|item;بطاقات الحساسية|Allergy cards|doc;إكراميات|Tips|doc;صور قبل وبعد|Before/after files|doc;باقات العرائس|Bridal bookings|work'],
  ['auto', 'السيارات والورش', 'Automotive & workshops', 'سيارات العملاء|Customer cars|asset;أوامر الإصلاح|Repair orders|work;فحص المركبة|Vehicle inspections|work;الإطارات|Tyres|item;الزيوت|Oils|item;الفنيون|Technicians|person;الضمانات|Warranties|doc;الرافعات|Lifts|asset;سجل الخدمة|Service history|doc;سيارات للبيع|Cars for sale|asset'],
  ['farm', 'الزراعة والمواشي', 'Agriculture', 'الحقول|Fields|asset;المحاصيل|Crops|item;المواشي|Livestock|asset;الأعلاف|Feed|item;الأسمدة|Fertilisers|item;جدول الري|Irrigation|work;الحصاد|Harvests|doc;التطعيمات|Vaccinations|work;العمال الموسميون|Seasonal workers|person;إنتاج الألبان|Milk production|doc'],
  ['hotel', 'الفنادق والسياحة', 'Hotels & tourism', 'الغرف|Rooms|asset;النزلاء|Guests|person;حجوزات الإقامة|Bookings|work;تنظيف الغرف|Housekeeping|work;الجولات|Tours|item;المرشدون|Guides|person;تذاكر السفر|Travel tickets|doc;التأشيرات|Visa files|doc;المفقودات|Lost and found|doc;خدمة الغرف|Room service|work'],
  ['law', 'المحاماة والاستشارات', 'Legal & consulting', 'الموكلون|Legal clients|person;القضايا|Cases|work;الجلسات|Hearings|work;المذكرات|Memos|doc;التوكيلات|Powers of attorney|doc;ساعات العمل المفوترة|Billable hours|doc;الخصوم|Opposing parties|person;المحاكم|Courts|person;الأتعاب|Fees|doc;الأرشيف|Archive|doc'],
  ['events', 'تنظيم الفعاليات', 'Events', 'الفعاليات|Events|work;القاعات المستأجرة|Venues|asset;الضيوف|Attendees|person;الرعاة|Sponsors|person;التذاكر|Tickets|item;جدول الفقرات|Run sheets|work;التجهيزات|Rentals|asset;الميزانيات|Event budgets|doc;المتطوعون|Volunteers|person;الدعوات|Invitations|doc'],
  ['gym', 'الرياضة واللياقة', 'Sports & fitness', 'المشتركون|Members|person;المدربون|Coaches|person;خطط الاشتراك|Membership plans|item;الحصص التدريبية|Workout classes|work;برامج التمرين|Workout programs|doc;القياسات|Body measurements|doc;أجهزة الرياضة|Gym machines|asset;الدخول اليومي|Check-ins|doc;البطولات|Tournaments|work;المكملات|Supplements|item'],
  ['charity', 'الجمعيات الخيرية', 'Non-profit', 'المتبرعون|Donors|person;المستفيدون|Beneficiaries|person;التبرعات|Donations|doc;المبادرات|Initiatives|work;المنح|Grants|doc;التوزيعات|Distributions|work;الكفالات|Sponsorships|doc;أعضاء الجمعية|Association members|person;المساعدات العينية|In-kind aid|item;الزيارات الميدانية|Field visits|work'],
  ['media', 'الإعلام والتسويق', 'Media & marketing', 'المحتوى|Content pieces|work;جدول النشر|Publishing calendar|work;المؤثرون|Influencers|person;الإعلانات|Ads|work;جلسات التصوير|Photo shoots|work;التصاميم|Designs|doc;الهويات البصرية|Brand kits|doc;معدات التصوير|Camera gear|asset;الكلمات المفتاحية|Keywords|item;حسابات التواصل|Social accounts|asset'],
  ['trade', 'الاستيراد والتصدير', 'Import & export', 'الاعتمادات المستندية|Letters of credit|doc;بوالص الشحن|Bills of lading|doc;الوكلاء|Agents|person;العينات|Samples|item;أسعار الصرف|Exchange rates|doc;شهادات المنشأ|Certificates of origin|doc;طلبيات التصدير|Export orders|work;الرسوم الجمركية|Duties|doc;بوليصات التأمين|Insurance policies|doc;المصانع المورّدة|Source factories|person'],
  ['other', 'مجال آخر', 'Other', 'الطلبات|Orders|work;السجلات|Records|doc;الملفات|Files|doc;الأصول|Assets|asset;المستفيدون من الخدمة|Service users|person']
];

const status = (ar, en) => F('status', 'الحالة', 'Status', 'status', { options: ar, optionsEn: en });
const VARIANTS = [
  { id: 'register', ar: 'سجل', en: 'Register', view: 'table', fields: [] },
  { id: 'board', ar: 'لوحة متابعة', en: 'Board', view: 'board', fields: [status(['جديد', 'قيد التنفيذ', 'مكتمل'], ['New', 'In progress', 'Done'])] },
  { id: 'approval', ar: 'طلبات واعتمادات', en: 'Approvals', view: 'board', fields: [F('by', 'مقدم الطلب', 'Requested by'), status(['بانتظار الموافقة', 'مقبول', 'مرفوض'], ['Pending', 'Approved', 'Rejected'])] },
  { id: 'schedule', ar: 'جدول زمني', en: 'Schedule', view: 'table', fields: [F('start', 'البداية', 'Start', 'date'), F('end', 'النهاية', 'End', 'date'), F('done', 'تم', 'Done', 'check')] },
  { id: 'money', ar: 'متابعة مالية', en: 'Money tracker', view: 'table', fields: [F('amount', 'المبلغ', 'Amount', 'money'), F('paid', 'المدفوع', 'Paid', 'money'), F('rest', 'المتبقي', 'Remaining', 'formula', { formula: '{amount} - {paid}' })] },
  { id: 'stock', ar: 'كميات ومخزون', en: 'Stock', view: 'table', fields: [F('qty', 'الكمية', 'Quantity', 'number'), F('cost', 'تكلفة الوحدة', 'Unit cost', 'money'), F('total', 'القيمة الإجمالية', 'Total value', 'formula', { formula: '{qty} * {cost}' })] },
  { id: 'rating', ar: 'تقييم', en: 'Evaluation', view: 'table', fields: [F('quality', 'الجودة (من 10)', 'Quality (of 10)', 'number'), F('speed', 'السرعة (من 10)', 'Speed (of 10)', 'number'), F('score', 'المعدل', 'Average', 'formula', { formula: '({quality} + {speed}) / 2' })] },
  { id: 'checklist', ar: 'قائمة فحص', en: 'Checklist', view: 'table', fields: [F('checked', 'تم الفحص', 'Checked', 'check'), F('result', 'النتيجة', 'Result', 'select', { options: ['سليم', 'يحتاج متابعة', 'غير مطابق'], optionsEn: ['Passed', 'Needs follow-up', 'Failed'] })] }
];

const parse = (s) => { const [ar, en, cat] = s.split('|'); return { ar, en, cat }; };
const entities = COMMON.map((s) => Object.assign(parse(s), { ind: 'common' }));
INDUSTRIES.forEach(([id, , , list]) => list.split(';').forEach((s) => entities.push(Object.assign(parse(s), { ind: id }))));

const templates = [];
entities.forEach((e, i) => VARIANTS.forEach((v) => templates.push({
  id: i + ':' + v.id, ind: e.ind, variant: v.id, view: v.view,
  ar: v.ar + ' ' + e.ar, en: e.en + ' — ' + v.en,
  build(lang) {
    const keys = new Set(BASE[e.cat].map((f) => f.k));
    return BASE[e.cat].concat(v.fields.filter((f) => !keys.has(f.k))).map((f) => {
      const { optionsEn, ...copy } = JSON.parse(JSON.stringify(f));
      if (lang === 'en' && optionsEn) copy.options = optionsEn;
      return copy;
    });
  }
})));

const api = { industries: INDUSTRIES.map(([id, ar, en]) => ({ id, ar, en })), variants: VARIANTS, templates, entityCount: entities.length };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.BPCatalog = api;
})(typeof window !== 'undefined' ? window : globalThis);
