/* XAMİY Business Pro — ready-made company setups: every business type gets three working, linked templates. */
(function (root) {
'use strict';

// "id | name ar | name en | catalog items ar/en | customers ar/en | operation ar/en | flags | special records ar/en"
// flags: s = keeps stock, q = serves people in turn (queue screen)
const RAW = {
  'التجارة|Retail & trade': `
general|نشاط عام|General business|المنتجات/Products|العملاء/Customers|المبيعات/Sales|s|العروض/Offers
clothing|متجر ملابس|Clothing store|المنتجات/Products|العملاء/Customers|فواتير البيع/Sales invoices|s|المقاسات والألوان/Sizes and colors
grocery|سوبرماركت وبقالة|Supermarket|الأصناف/Items|الزبائن/Shoppers|المبيعات/Sales|s|تواريخ الصلاحية/Expiry dates
electronics|إلكترونيات وهواتف|Electronics & phones|الأجهزة/Devices|العملاء/Customers|المبيعات/Sales|s|الضمانات/Warranties
furniture|أثاث ومفروشات|Furniture|قطع الأثاث/Furniture|العملاء/Customers|طلبات البيع/Sales orders|s|طلبات التفصيل/Custom orders
jewelry|ذهب ومجوهرات|Jewellery|المشغولات/Pieces|العملاء/Customers|المبيعات/Sales|s|أسعار الغرام/Gram prices
bookstore|مكتبة وقرطاسية|Bookshop & stationery|الكتب والأدوات/Books and supplies|العملاء/Customers|المبيعات/Sales|s|طلبيات خاصة/Special orders
wholesale|تجارة الجملة|Wholesale|البضائع/Goods|التجار/Merchants|طلبيات الجملة/Wholesale orders|s|مناطق التوزيع/Delivery zones
ecommerce|متجر إلكتروني|Online store|المنتجات/Products|المشترون/Buyers|الطلبات الإلكترونية/Online orders|s|المرتجعات/Returns
importer|استيراد وتصدير|Import & export|البضائع/Goods|العملاء/Customers|الصفقات/Deals|s|التخليص الجمركي/Customs files`,
  'المطاعم والضيافة|Food & hospitality': `
restaurant|مطعم|Restaurant|قائمة الطعام/Menu|الزبائن/Guests|طلبات الطعام/Food orders|sq|حجوزات الطاولات/Table bookings
cafe|مقهى|Cafe|المشروبات/Drinks|الزبائن/Guests|الطلبات/Orders|sq|برنامج الولاء/Loyalty
bakery|مخبز وحلويات|Bakery|المخبوزات/Baked goods|الزبائن/Customers|الطلبيات/Orders|sq|خطة الإنتاج/Production plan
hotel|فندق وشقق|Hotel & apartments|الغرف/Rooms|النزلاء/Guests|الحجوزات/Bookings||تنظيف الغرف/Housekeeping
travel|سفر وسياحة|Travel agency|البرامج السياحية/Tour packages|المسافرون/Travellers|الحجوزات/Bookings|q|التأشيرات/Visas
catering|تموين وحفلات|Catering|قوائم التموين/Catering menus|العملاء/Clients|طلبات الحفلات/Event orders|s|جدول التسليم/Delivery schedule`,
  'الصحة والعناية|Health & care': `
clinic|عيادة طبية|Medical clinic|الخدمات الطبية/Medical services|المرضى/Patients|الزيارات/Visits|q|الوصفات/Prescriptions
dental|عيادة أسنان|Dental clinic|العلاجات/Treatments|المرضى/Patients|الجلسات/Sessions|q|مختبر الأسنان/Dental lab
pharmacy|صيدلية|Pharmacy|الأدوية/Medicines|المرضى/Patients|المبيعات/Sales|sq|تواريخ الصلاحية/Expiry dates
lab|مختبر تحاليل|Medical laboratory|الفحوصات/Tests|المراجعون/Patients|طلبات الفحص/Test requests|q|النتائج/Results
vet|عيادة بيطرية|Veterinary clinic|الخدمات البيطرية/Vet services|أصحاب الحيوانات/Pet owners|الزيارات/Visits|sq|سجل التطعيم/Vaccinations
salon|صالون وتجميل|Salon & beauty|خدمات التجميل/Beauty services|الزبائن/Clients|المواعيد/Appointments|q|مستحضرات مستخدمة/Products used
gym|نادي رياضي|Gym|خطط الاشتراك/Membership plans|المشتركون/Members|الاشتراكات/Subscriptions||الحصص التدريبية/Classes`,
  'التعليم|Education': `
school|مدرسة|School|الصفوف والرسوم/Grades and fees|الطلاب/Students|تسجيل الطلاب/Enrolments||الدرجات/Grades
institute|معهد ومركز تدريب|Training centre|الدورات/Courses|المتدربون/Trainees|التسجيلات/Registrations|q|الشهادات/Certificates
nursery|حضانة أطفال|Nursery|الباقات/Packages|الأطفال/Children|الاشتراكات/Subscriptions||التقارير اليومية/Daily reports
driving|مدرسة قيادة|Driving school|برامج التدريب/Driving courses|المتدربون/Learners|التسجيلات/Registrations|q|مواعيد الاختبار/Test dates`,
  'البناء والعقار|Construction & property': `
contracting|مقاولات وبناء|Construction|بنود الأعمال/Work items|أصحاب المشاريع/Project owners|عقود المشاريع/Contracts|s|يوميات الموقع/Site diary
realestate|مكتب عقاري|Real estate|العقارات/Properties|العملاء/Clients|العقود/Deals||المعاينات/Viewings
maintenance|صيانة وخدمات منزلية|Home services|الخدمات/Services|العملاء/Customers|أوامر العمل/Work orders|s|زيارات الفنيين/Technician visits
design|هندسة وديكور|Design & interiors|الخدمات التصميمية/Design services|العملاء/Clients|المشاريع/Projects||المخططات/Drawings`,
  'الصناعة والزراعة|Industry & farming': `
factory|مصنع وإنتاج|Factory|المنتجات المصنعة/Manufactured goods|الموزعون/Distributors|أوامر البيع/Sales orders|s|فحوص الجودة/Quality checks
workshop|ورشة حرفية|Craft workshop|المشغولات/Crafted items|العملاء/Customers|الطلبيات/Orders|s|مراحل التنفيذ/Work stages
farm|مزرعة|Farm|المحاصيل/Crops|المشترون/Buyers|المبيعات/Sales|s|جدول الري والتسميد/Irrigation
livestock|تربية مواشي ودواجن|Livestock|المنتجات الحيوانية/Animal products|المشترون/Buyers|المبيعات/Sales|s|التطعيمات/Vaccinations`,
  'النقل والسيارات|Transport & automotive': `
logistics|نقل وشحن|Freight & logistics|خدمات الشحن/Shipping services|المرسلون/Shippers|الشحنات/Shipments||الأسطول/Fleet
delivery|توصيل طلبات|Delivery|مناطق التوصيل/Delivery areas|العملاء/Customers|طلبات التوصيل/Deliveries|q|السائقون/Drivers
carrental|تأجير سيارات|Car rental|السيارات/Cars|المستأجرون/Renters|عقود التأجير/Rentals||فحص السيارة/Inspections
garage|ورشة سيارات|Auto repair|قطع الغيار/Spare parts|العملاء/Customers|أوامر الإصلاح/Repair orders|sq|سجل المركبات/Vehicles
carwash|مغسلة سيارات|Car wash|باقات الغسيل/Wash packages|العملاء/Customers|طلبات الغسيل/Wash jobs|q|الاشتراكات/Memberships`,
  'الخدمات المهنية|Professional services': `
software|برمجة وتقنية|Software & IT|الخدمات التقنية/IT services|العملاء/Clients|المشاريع/Projects||تذاكر الدعم/Support tickets
marketing|تسويق وإعلان|Marketing agency|الباقات الإعلانية/Ad packages|العملاء/Clients|الحملات/Campaigns||جدول المحتوى/Content calendar
law|مكتب محاماة|Law firm|الخدمات القانونية/Legal services|الموكلون/Clients|القضايا/Cases|q|الجلسات/Hearings
accounting|مكتب محاسبة|Accounting firm|خدمات المحاسبة/Accounting services|العملاء/Clients|الملفات/Engagements||مواعيد الإقرارات/Filing dates
consulting|استشارات|Consulting|الخدمات الاستشارية/Consulting services|العملاء/Clients|العقود/Engagements||محاضر الجلسات/Meeting notes
photo|تصوير وإنتاج|Photography studio|باقات التصوير/Photo packages|العملاء/Clients|الحجوزات/Bookings||تسليم الملفات/File delivery
events|تنظيم فعاليات|Event planning|خدمات الفعاليات/Event services|العملاء/Clients|الفعاليات/Events||الموردون المشاركون/Vendors
laundry|مغسلة ملابس|Laundry|خدمات الغسيل/Laundry services|العملاء/Customers|طلبات الغسيل/Laundry orders|q|التوصيل/Deliveries
print|مطبعة|Print shop|خدمات الطباعة/Print services|العملاء/Customers|طلبات الطباعة/Print jobs|sq|التصاميم/Designs
security|حراسة ونظافة|Security & cleaning|خدمات العقود/Contract services|الجهات المتعاقدة/Client sites|العقود/Contracts||المناوبات/Shifts`,
  'المؤسسات|Organisations': `
charity|جمعية خيرية|Charity|البرامج/Programmes|المتبرعون/Donors|التبرعات/Donations||المستفيدون/Beneficiaries
office|مكتب خدمات ومعاملات|Service office|المعاملات المتاحة/Services|المراجعون/Visitors|طلبات المعاملات/Applications|q|المتابعة/Follow-ups
association|نادي أو اتحاد|Club or association|الأنشطة/Activities|الأعضاء/Members|الاشتراكات/Dues||الفعاليات/Events`
};

const pair = (s) => { const [ar, en] = s.split('/'); return { ar, en }; };
const groups = Object.keys(RAW).map((g) => { const [ar, en] = g.split('|'); return { id: en, ar, en }; });
const types = Object.entries(RAW).flatMap(([g, block]) => block.trim().split('\n').map((line) => {
  const [id, ar, en, item, client, op, flags, extra] = line.split('|');
  return { id, ar, en, group: g.split('|')[1], item: pair(item), client: pair(client), op: pair(op), stock: flags.includes('s'), queue: flags.includes('q'), extra: pair(extra) };
}));

const LEVELS = [
  { id: 1, ar: 'البداية السريعة', en: 'Quick start', dar: 'المنتجات أو الخدمات والعملاء والعمليات والمصاريف، مترابطة وجاهزة.', den: 'Catalog, customers, operations and expenses, already linked.' },
  { id: 2, ar: 'التشغيل والاعتمادات', en: 'Operations & approvals', dar: 'يضيف التحصيل والمتابعة والمخزون، مع توقيع المدير ثم المحاسب.', den: 'Adds collections, follow-up and stock, with manager then accountant signatures.' },
  { id: 3, ar: 'النظام المتكامل', en: 'Complete system', dar: 'كل ما سبق مع الموظفين والحضور والإجازات والمهام والشكاوى.', den: 'Everything above plus staff, attendance, leave, tasks and complaints.' }
];

// Builds fresh departments and tools; `id` supplies unique ids.
function build(typeId, level, lang, id) {
  const type = types.find((t) => t.id === typeId);
  const T = (ar, en) => (lang === 'en' ? en : ar);
  const depts = [];
  const F = (ar, en, kind = 'text', extra) => Object.assign({ k: 'f' + id(), ar, en, type: kind }, extra);
  const dept = (ar, en) => { const d = { id: id(), name: T(ar, en), tools: [] }; depts.push(d); return d; };
  const tool = (d, ar, en, fields, view = 'table') => { const t = { id: id(), name: T(ar, en), view, fields, rows: [], flow: [] }; d.tools.push(t); return t; };
  const choice = (ar, en, arList, enList, kind = 'select') => F(ar, en, kind, { options: T(arList, enList) });
  const link = (ar, en, target) => F(ar, en, 'link', { target: target.id });
  const lookup = (ar, en, via, target) => F(ar, en, 'lookup', { via: via.k, target: target.k });
  const rollup = (ar, en, source, via, target) => F(ar, en, 'rollup', { source: source.id, via: via.k, target: target ? target.k : '' });
  const formula = (ar, en, make) => F(ar, en, 'formula', { formula: make((f) => '{' + f.ar + '}') });
  const board = (d, ar, en, more = []) => tool(d, ar, en, [F('العنوان', 'Title'), ...more, F('الموعد', 'Due', 'date'), choice('الحالة', 'Status', ['جديد', 'قيد التنفيذ', 'مكتمل'], ['New', 'In progress', 'Done'], 'status')], 'board');

  const sales = dept('المبيعات والعملاء', 'Sales & customers');
  const itemName = F('الاسم', 'Name'), itemPrice = F('السعر', 'Price', 'money');
  const items = tool(sales, type.item.ar, type.item.en, [itemName, itemPrice]);
  const clientName = F('الاسم', 'Name');
  const clients = tool(sales, type.client.ar, type.client.en, [clientName, F('الهاتف', 'Phone', 'phone'), F('ملاحظات', 'Notes', 'long')]);
  const ref = F('البيان', 'Reference'), who = link('العميل', 'Customer', clients), what = link('الصنف', 'Item', items);
  const qty = F('الكمية', 'Quantity', 'number'), price = lookup('سعر الوحدة', 'Unit price', what, itemPrice), discount = F('الخصم', 'Discount', 'money');
  const total = formula('الإجمالي', 'Total', (r) => `${r(price)} * ${r(qty)} - ${r(discount)}`);
  const date = F('التاريخ', 'Date', 'date');
  const ops = tool(sales, type.op.ar, type.op.en, [ref, date, who, what, qty, price, discount, total]);
  items.fields.push(rollup('المباع', 'Sold', ops, what, qty));
  clients.fields.push(rollup('إجمالي تعاملاته', 'Lifetime value', ops, who, total));

  const finance = dept('المالية', 'Finance');
  tool(finance, 'المصاريف', 'Expenses', [F('البيان', 'Description'), F('المبلغ', 'Amount', 'money'), choice('التصنيف', 'Category', ['إيجار', 'رواتب', 'فواتير', 'مشتريات', 'أخرى'], ['Rent', 'Salaries', 'Bills', 'Purchases', 'Other']), F('التاريخ', 'Date', 'date')]);

  if (level >= 2) {
    // v96: document chain sharing the same fields: quotation -> order -> invoice (ops) -> return.
    const baseFields = [ref, date, who, what, qty, price, discount, total];
    const quote = tool(sales, 'عروض الأسعار', 'Quotations', baseFields.slice());
    const order = tool(sales, 'الأوامر', 'Orders', baseFields.slice());
    const returns = tool(sales, 'المرتجعات', 'Returns', baseFields.slice());
    quote.docStage = 'quote'; quote.docPrefix = 'QT'; quote.chainNext = order.id; quote.money = 'none';
    order.docStage = 'order'; order.docPrefix = 'SO'; order.chainNext = ops.id; order.money = 'none';
    ops.docStage = 'invoice'; ops.docPrefix = 'INV'; ops.chainNext = returns.id;
    returns.docStage = 'return'; returns.docPrefix = 'RT'; returns.money = 'out';
    // v98: CRM deals pipeline (board by stage, expected value = value x probability).
    const dealValue = F('قيمة الصفقة', 'Deal value', 'money'), prob = F('احتمالية الإغلاق %', 'Win probability %', 'number');
    const expected = formula('القيمة المتوقعة', 'Expected value', (r) => `${r(dealValue)} * ${r(prob)} / 100`);
    const dealStage = choice('المرحلة', 'Stage', ['جديد', 'قيد التواصل', 'تفاوض', 'عرض مقدم', 'فاز', 'خسر'], ['New', 'Contacted', 'Negotiation', 'Proposal sent', 'Won', 'Lost'], 'status');
    const deals = tool(sales, 'الصفقات', 'Deals', [ref, who, dealValue, prob, expected, F('الإغلاق المتوقع', 'Expected close', 'date'), F('المتابعة القادمة', 'Next follow-up', 'date'), dealStage], 'board');
    deals.money = 'none';
    sales.tools = [items, clients, quote, order, ops, deals, returns];
    const receipt = F('رقم السند', 'Receipt no.'), forOp = link('العملية', 'Operation', ops), paid = F('المبلغ', 'Amount', 'money');
    const payments = tool(finance, 'التحصيل', 'Collections', [receipt, forOp, paid, choice('طريقة الدفع', 'Method', ['نقدي', 'بطاقة', 'تحويل'], ['Cash', 'Card', 'Transfer']), F('التاريخ', 'Date', 'date')]);
    const collected = rollup('المحصّل', 'Collected', payments, forOp, paid);
    ops.fields.push(collected, formula('المتبقي', 'Remaining', (r) => `${r(total)} - ${r(collected)}`));
    ops.flow = [{ id: id(), name: T('إنشاء العملية (المدير)', 'Create (manager)'), who: [], fields: [ref.k, date.k, who.k, what.k, qty.k] },
      { id: id(), name: T('احتساب القيمة (المحاسب)', 'Price it (accountant)'), who: [], fields: [discount.k] }];

    const work = dept('التشغيل', 'Operations');
    board(work, type.extra.ar, type.extra.en, [F('المسؤول', 'Assignee')]);
    if (type.stock) {
      const supplierName = F('الاسم', 'Name');
      const suppliers = tool(work, 'الموردون', 'Suppliers', [supplierName, F('الهاتف', 'Phone', 'phone')]);
      const order = F('رقم الشراء', 'Purchase no.'), from = link('المورد', 'Supplier', suppliers), bought = link('الصنف', 'Item', items), amount = F('الكمية', 'Quantity', 'number'), cost = F('تكلفة الوحدة', 'Unit cost', 'money');
      const purchases = tool(work, 'المشتريات', 'Purchases', [order, from, bought, amount, cost, formula('التكلفة', 'Cost', (r) => `${r(amount)} * ${r(cost)}`)]);
      const opening = F('رصيد أول المدة', 'Opening stock', 'number');
      const incoming = rollup('الوارد', 'Received', purchases, bought, amount);
      const sold = items.fields.find((f) => f.type === 'rollup');
      items.fields.push(opening, incoming, formula('المخزون الحالي', 'In stock', (r) => `${r(opening)} + ${r(incoming)} - ${r(sold)}`));
    }
  }

  if (level >= 3) {
    const hr = dept('الموارد البشرية', 'People');
    const staffName = F('الاسم', 'Name');
    const staff = tool(hr, 'سجل الموظفين', 'Staff records', [staffName, F('المسمى', 'Job title'), F('الهاتف', 'Phone', 'phone'), F('الراتب', 'Salary', 'money')]);
    const day = F('البيان', 'Entry'), person = link('الموظف', 'Employee', staff), hours = F('الساعات', 'Hours', 'number');
    const attendance = tool(hr, 'الحضور', 'Attendance', [day, person, F('التاريخ', 'Date', 'date'), hours, choice('الوردية', 'Shift', ['صباحي', 'مسائي', 'ليلي'], ['Morning', 'Evening', 'Night']), F('ساعات إضافية', 'Overtime hours', 'number'), F('مكافأة', 'Bonus', 'money'), F('خصومات', 'Deductions', 'money')]);
    staff.fields.push(rollup('ساعات العمل', 'Hours worked', attendance, person, hours));
    const leave = tool(hr, 'طلبات الإجازة', 'Leave requests', [F('البيان', 'Request'), link('الموظف', 'Employee', staff), F('من', 'From', 'date'), F('إلى', 'To', 'date'), F('السبب', 'Reason', 'long')]);
    leave.flow = [{ id: id(), name: T('تقديم الطلب', 'Submit'), who: [], fields: [] }, { id: id(), name: T('موافقة المدير', 'Manager approval'), who: [], fields: [] }];
    const admin = dept('الإدارة', 'Management');
    board(admin, 'المهام', 'Tasks', [F('المسؤول', 'Assignee')]);
    board(admin, 'الشكاوى والمقترحات', 'Complaints', [F('مقدمها', 'From')]);
  }

  if (type.queue) {
    const front = dept('شاشة الدور', 'Queue screen');
    tool(front, 'الدور', 'Queue', [F('رقم الدور', 'Ticket', 'number'), F('الاسم', 'Name'), link('الخدمة', 'Service', items), choice('الحالة', 'Status', ['بالانتظار', 'يُخدم الآن', 'انتهى'], ['Waiting', 'Serving', 'Done'], 'status')], 'queue');
  }
  return depts;
}

const api = { groups, types, levels: LEVELS, build };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.BPTemplates = api;
})(typeof window !== 'undefined' ? window : globalThis);
