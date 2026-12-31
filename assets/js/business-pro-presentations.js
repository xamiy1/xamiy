/* XAMİY Business Pro — presentation studio: hundreds of generated templates,
   a slide editor with a video-editor style timeline, per-slide durations,
   custom themes/layouts, and a full-screen auto-playing presenter. */
window.BPPresentations = function (ui) {
'use strict';
const { T, L, getLang, esc, I, btn, confirmBox, modal, closeModal, save, render, go, pageHead, uid, co, isOwner, toast } = ui;

/* ---------- themes (20) ---------- */
const THEMES = [
  ['منتصف الليل', 'Midnight', 'linear-gradient(135deg,#0b1020,#16204a)', '#f2f4fb', '#9aa7c7', '#6c8cff'],
  ['محيط', 'Ocean', 'linear-gradient(135deg,#062a4d,#0a5c7a)', '#eaf6ff', '#9fd4e8', '#2dd4bf'],
  ['غابة', 'Forest', 'linear-gradient(135deg,#0c2318,#166534)', '#eafff2', '#a7d7bb', '#4ade80'],
  ['غروب', 'Sunset', 'linear-gradient(135deg,#3b0f2f,#9a3412)', '#fff3e8', '#f3c4a5', '#fb923c'],
  ['ملكي', 'Royal', 'linear-gradient(135deg,#2a1060,#5b21b6)', '#f3efff', '#c4b5fd', '#c084fc'],
  ['قرمزي', 'Crimson', 'linear-gradient(135deg,#2b060d,#7f1d1d)', '#fff1f1', '#f3b8b8', '#f87171'],
  ['رمال', 'Sand', 'linear-gradient(180deg,#f8f1e3,#f1e4cb)', '#2b2118', '#8a755a', '#b45309'],
  ['قطبي', 'Arctic', 'linear-gradient(180deg,#f2f7fd,#dfeaf7)', '#12283f', '#5f7896', '#2563eb'],
  ['كاكاو', 'Cocoa', 'linear-gradient(135deg,#1c110a,#432818)', '#fdf3e7', '#d3b48f', '#d97706'],
  ['زمردي', 'Emerald', 'linear-gradient(135deg,#022c22,#065f46)', '#eafff5', '#a7e8c8', '#34d399'],
  ['سماوي فاتح', 'Sky light', 'linear-gradient(180deg,#eef5ff,#dbeafe)', '#0f2a52', '#5b7aa8', '#0284c7'],
  ['وردي', 'Rose', 'linear-gradient(135deg,#2b0a1e,#9d174d)', '#ffeef6', '#f5b8d0', '#f472b6'],
  ['غرافيتي', 'Graphite', 'linear-gradient(135deg,#111318,#262b36)', '#f1f5f9', '#a3adbd', '#94a3b8'],
  ['ليموني', 'Citrus', 'linear-gradient(135deg,#33270a,#854d0e)', '#fffbe6', '#e8d9a0', '#facc15'],
  ['كحلي ذهبي', 'Navy gold', 'linear-gradient(135deg,#0a1226,#1e3260)', '#fdf6e3', '#b8c4dd', '#d4af37'],
  ['نعناعي فاتح', 'Mint light', 'linear-gradient(180deg,#eefaf4,#d9f2e4)', '#0b3d2c', '#5d8a76', '#059669'],
  ['نبيذي', 'Wine', 'linear-gradient(135deg,#26060f,#7f1d3a)', '#ffeef2', '#eda9bc', '#fb7185'],
  ['فولاذي', 'Steel', 'linear-gradient(135deg,#0f172a,#334155)', '#eef6ff', '#a5c4de', '#38bdf8'],
  ['خوخي فاتح', 'Peach light', 'linear-gradient(180deg,#fff4ea,#ffe4c7)', '#4a2b12', '#a5714a', '#ea580c'],
  ['أحادي', 'Mono', 'linear-gradient(135deg,#0a0a0a,#222222)', '#ffffff', '#a3a3a3', '#e5e5e5'],
].map(([ar, en, bg, fg, mu, ac], i) => ({ id: i, ar, en, bg, fg, mu, ac }));

const BG_PRESETS = () => [
  ['', T('ثيم العرض', 'Deck theme')],
  ['#10131f', T('داكن سادة', 'Plain dark')],
  ['#f6f7fb', T('فاتح سادة', 'Plain light')],
  ['radial-gradient(circle at 25% 20%,rgba(255,255,255,.14),transparent 45%),radial-gradient(circle at 80% 85%,rgba(255,255,255,.10),transparent 45%)', T('توهجات', 'Glow spots')],
  ['radial-gradient(rgba(255,255,255,.13) 1.2px,transparent 1.3px)', T('نقاط', 'Dots')],
  ['linear-gradient(rgba(255,255,255,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.07) 1px,transparent 1px)', T('شبكة', 'Grid')],
  ['linear-gradient(120deg,#0b1020,#312e81 55%,#0b1020)', T('بنفسجي عميق', 'Deep violet')],
  ['linear-gradient(120deg,#052e22,#14532d 55%,#052e22)', T('أخضر عميق', 'Deep green')],
];
const BG_TILE = 'background-size:26px 26px,26px 26px,auto';

const LAYOUTS = () => [
  ['title', T('شريحة عنوان', 'Title slide')],
  ['section', T('فاصل قسم', 'Section divider')],
  ['bullets', T('نقاط سردية', 'Bullets')],
  ['split', T('نص وصورة', 'Text + visual')],
  ['stats', T('أرقام ومؤشرات', 'Big numbers')],
  ['quote', T('اقتباس', 'Quote')],
  ['agenda', T('محاور العرض', 'Agenda')],
  ['closing', T('خاتمة وشكر', 'Closing')],
  ['photo', T('صورة بملء الشاشة', 'Fullscreen photo')],
  ['bars', T('رسم أعمدة', 'Bar chart')],
  ['donut', T('رسم دائري', 'Donut chart')],
  ['line', T('خط بياني', 'Line chart')],
];
const TRANSITIONS = () => [
  ['fade', T('تلاشي', 'Fade')],
  ['slide', T('انزلاق', 'Slide')],
  ['zoom', T('تكبير', 'Zoom')],
  ['none', T('بدون حركة', 'None')],
  ['wipe', T('مسح ستاري', 'Wipe')],
  ['rise', T('صعود', 'Rise')],
];
const FONTS = [
  ['', T('خط العرض الافتراضي', 'Deck default font')],
  ['Cairo', 'القاهرة (Cairo)'], ['Tajawal', 'تجول (Tajawal)'], ['Almarai', 'المراعي (Almarai)'],
  ['El Messiri', 'المسيري (El Messiri)'], ['Amiri', 'أميري (Amiri)'], ['Reem Kufi', 'ريم كوفي (Reem Kufi)'], ['Lalezar', 'لاله زار (Lalezar)'],
  ['Inter', 'Inter'], ['Poppins', 'Poppins'], ['Montserrat', 'Montserrat'], ['Playfair Display', 'Playfair Display'],
  ['Bebas Neue', 'Bebas Neue'], ['Lobster', 'Lobster'], ['Orbitron', 'Orbitron'],
];
const FONT_KEYS = FONTS.map((f) => f[0]);
const CS_KEYS = ['col', 'row', 'ring', 'pie', 'half', 'line', 'area', 'step', 'cards', 'rows', 'hero'];
const CS_OPTS = (lay) => ({
  bars: [['col', T('أعمدة عمودية', 'Vertical bars')], ['row', T('أعمدة أفقية', 'Horizontal bars')]],
  donut: [['ring', T('حلقة مجوفة', 'Hollow ring')], ['pie', T('دائرة ممتلئة', 'Filled pie')], ['half', T('نصف دائري', 'Semicircle')]],
  line: [['line', T('خط ونقاط', 'Line & dots')], ['area', T('منطقة مظللة', 'Filled area')], ['step', T('خط متدرج', 'Stepped line')]],
  stats: [['cards', T('بطاقات', 'Cards')], ['rows', T('صفوف', 'Rows')], ['hero', T('رقم رئيسي', 'Hero number')]],
}[lay] || []);
const cleanPos = (p) => {
  const o = {};
  if (p && typeof p === 'object' && !Array.isArray(p)) {
    for (const k of ['t', 's', 'b', 'c']) {
      const v = p[k];
      if (v && typeof v === 'object') {
        const x = Number(v.x), y = Number(v.y);
        if (Number.isFinite(x) && Number.isFinite(y)) o[k] = { x: Math.round(Math.min(48, Math.max(-48, x))), y: Math.round(Math.min(48, Math.max(-48, y))) };
      }
    }
  }
  return o;
};

/* ---------- archetypes: 12 ready deck outlines (x20 themes = 240 templates) ---------- */
const B = (ar, en) => ({ ar, en });
const S = (lay, t, dur, x) => Object.assign({ lay, dur: dur || 6, t }, x || {});
const ARCHETYPES = [
  { cat: 'pitch', name: B('عرض مشروع ناشئ', 'Startup pitch deck'), slides: [
    S('title', B('مشروعنا الجديد', 'Our new venture'), 6, { s: B('فكرة واضحة، فريق قوي، ونمو مدروس', 'A clear idea, a strong team, steady growth') }),
    S('agenda', B('محاور العرض', 'What we will cover'), 5, { bl: [B('المشكلة والفرصة', 'The problem'), B('الحل والمنتج', 'Solution'), B('الأرقام والسوق', 'Numbers & market'), B('الخطة القادمة', 'Next steps')] }),
    S('bullets', B('المشكلة التي نحلها', 'The problem we solve'), 8, { bl: [B('وقت طويل يضيع في مهام متكررة يدوية', 'Hours lost on manual repetitive work'), B('أخطاء مكلفة بسبب غياب التنظيم', 'Costly mistakes from disorganization'), B('حاجة السوق إلى حل واحد متكامل', 'The market needs one complete solution')] }),
    S('stats', B('السوق بالأرقام', 'Market in numbers'), 7, { st: [{ v: '120K+', l: B('عميل محتمل', 'Prospects') }, { v: '38%', l: B('نمو سنوي', 'Annual growth') }, { v: '4.9', l: B('رضا العملاء', 'Client rating') }] }),
    S('split', B('حلنا', 'Our solution'), 8, { b: B('منصة واحدة تجمع كل ما يحتاجه العمل: تنظيم، متابعة، وتقارير واضحة في دقائق.', 'One platform that brings everything together: organization, follow-up and clear reports in minutes.') }),
    S('closing', B('شكرًا لكم', 'Thank you'), 6, { s: B('يسعدنا الإجابة عن أسئلتكم', 'We are happy to take your questions') }),
  ] },
  { cat: 'profile', name: B('ملف الشركة', 'Company profile'), slides: [
    S('title', B('اسم الشركة', 'Company name'), 6, { s: B('شريكك الموثوق منذ اليوم الأول', 'Your trusted partner from day one') }),
    S('bullets', B('من نحن', 'Who we are'), 8, { b: B('شركة متخصصة في تقديم حلول متكاملة للأفراد والشركات بجودة عالية وخدمة مستمرة.', 'A company delivering complete solutions for individuals and businesses with quality and continuous service.') }),
    S('stats', B('إنجازاتنا', 'Our track record'), 7, { st: [{ v: '10+', l: B('سنوات خبرة', 'Years') }, { v: '850+', l: B('عميل سعيد', 'Happy clients') }, { v: '24/7', l: B('دعم متواصل', 'Support') }] }),
    S('split', B('خدماتنا', 'Our services'), 8, { bl: [B('استشارات متخصصة', 'Specialized consulting'), B('حلول تقنية متكاملة', 'Complete tech solutions'), B('متابعة ودعم مستمر', 'Ongoing support')] }),
    S('quote', B('«تعامل راقٍ ونتيجة فاقت توقعاتنا في كل مرة.»', '“Professional service that exceeded our expectations every time.”'), 6, { s: B('— أحد عملائنا', '— One of our clients') }),
    S('closing', B('لنتواصل', 'Let us talk'), 6, { s: B('يسعدنا خدمتك في أي وقت', 'We are glad to serve you anytime') }),
  ] },
  { cat: 'report', name: B('تقرير شهري', 'Monthly report'), slides: [
    S('title', B('تقرير هذا الشهر', 'This month report'), 5, { s: B('أبرز النتائج والمؤشرات', 'Highlights and key metrics') }),
    S('stats', B('أرقام الشهر', 'Month in numbers'), 7, { st: [{ v: '₺1.2M', l: B('الإيرادات', 'Revenue') }, { v: '+18%', l: B('نمو المبيعات', 'Sales growth') }, { v: '96%', l: B('رضا العملاء', 'Satisfaction') }] }),
    S('bullets', B('أهم الإنجازات', 'Key achievements'), 8, { bl: [B('إطلاق خط منتجات جديد كليًا', 'Launched a brand-new product line'), B('نمو المبيعات الإلكترونية بنسبة واضحة', 'Clear growth in online sales'), B('توسع الفريق بتوظيفات جديدة', 'Team grew with new hires')] }),
    S('split', B('ماذا بعد؟', 'What is next'), 8, { b: B('التركيز على تجربة العميل، وتوسعة قنوات البيع، وإطلاق النسخة الجديدة من الخدمة.', 'Focus on customer experience, wider sales channels, and the new service release.') }),
    S('closing', B('شكرًا للفريق', 'Thanks to the team'), 5, { s: B('نلتقي في تقرير الشهر القادم', 'See you in next month report') }),
  ] },
  { cat: 'product', name: B('إطلاق منتج', 'Product launch'), slides: [
    S('title', B('نقدم لكم منتجنا الجديد', 'Introducing our new product'), 6, { s: B('تجربة أبسط، نتيجة أسرع', 'Simpler experience, faster results') }),
    S('bullets', B('لماذا الآن؟', 'Why now?'), 7, { bl: [B('السوق جاهز لتغيير حقيقي', 'The market is ready for real change'), B('الطلب يتزايد كل شهر', 'Demand grows every month'), B('المنافسون ما زالوا بطيئين', 'Competitors are still slow')] }),
    S('split', B('المنتج', 'The product'), 9, { b: B('صُمم ليختصر ساعات من العمل إلى دقائق، بواجهة واضحة وتجربة استخدام سلسة على كل الأجهزة.', 'Designed to turn hours of work into minutes, with a clear interface on every device.') }),
    S('stats', B('ماذا يميزه؟', 'What makes it different'), 7, { st: [{ v: '3x', l: B('سرعة أسرع', 'Faster') }, { v: '60%', l: B('توفير بالوقت', 'Time saved') }, { v: '5/5', l: B('تقييم مبكر', 'Early rating') }] }),
    S('quote', B('«غيّر طريقة عملنا بالكامل من أول أسبوع.»', '“It changed how we work from the very first week.”'), 6, { s: B('— مدير عمليات', '— Operations manager') }),
    S('closing', B('جرّبه اليوم', 'Try it today'), 6, { s: B('متاح الآن لجميع العملاء', 'Available now for everyone') }),
  ] },
  { cat: 'report', name: B('نتائج المبيعات', 'Sales results'), slides: [
    S('title', B('نتائج المبيعات', 'Sales results'), 5, { s: B('ربع مميز وأرقام قياسية', 'A strong quarter with record numbers') }),
    S('section', B('الأداء العام', 'Overall performance'), 4),
    S('stats', B('أبرز المؤشرات', 'Key indicators'), 7, { st: [{ v: '₺3.8M', l: B('إجمالي المبيعات', 'Total sales') }, { v: '12,400', l: B('عملية بيع', 'Transactions') }, { v: '+24%', l: B('مقارنة بالربع السابق', 'Vs last quarter') }] }),
    S('bullets', B('ما الذي نجح؟', 'What worked'), 8, { bl: [B('حملات موسمية مدروسة', 'Well-planned seasonal campaigns'), B('تحسين تجربة الشراء', 'Better buying experience'), B('متابعة دقيقة للمخزون', 'Tight inventory follow-up')] }),
    S('split', B('الربع القادم', 'Next quarter'), 8, { b: B('هدفنا نمو إضافي بنسبة ١٥٪ عبر قنوات جديدة ومنتجات موسمية.', 'Targeting another 15% growth through new channels and seasonal products.') }),
    S('closing', B('شكرًا لكل الفريق', 'Thank you team'), 5),
  ] },
  { cat: 'training', name: B('عرض تدريبي', 'Training deck'), slides: [
    S('title', B('دورتنا التدريبية', 'Our training course'), 6, { s: B('خطوة بخطوة نحو الاحتراف', 'Step by step to mastery') }),
    S('agenda', B('خطة الدورة', 'Course plan'), 5, { bl: [B('أساسيات يجب إتقانها', 'Core fundamentals'), B('تطبيقات عملية', 'Hands-on practice'), B('دراسات حالة', 'Case studies'), B('تقييم نهائي', 'Final assessment')] }),
    S('bullets', B('أهداف التعلم', 'Learning goals'), 8, { bl: [B('فهم المبادئ الأساسية بعمق', 'Understand the core principles deeply'), B('تنفيذ المهام بثقة واستقلالية', 'Execute tasks with confidence'), B('تجنب الأخطاء الشائعة', 'Avoid common mistakes')] }),
    S('split', B('التطبيق العملي', 'Hands-on practice'), 9, { b: B('كل مفهوم يُشرح ثم يُطبَّق فورًا في تمرين عملي قصير، ليترسخ التعلم.', 'Every concept is explained then applied immediately in a short exercise.') }),
    S('bullets', B('نصائح للنجاح', 'Tips for success'), 7, { bl: [B('مارس قليلًا كل يوم', 'Practice a little every day'), B('اسأل ولا تتردد', 'Ask, do not hesitate'), B('راجع ملاحظاتك بانتظام', 'Review your notes regularly')] }),
    S('closing', B('بالتوفيق!', 'Good luck!'), 6, { s: B('نراكم في التمرين التالي', 'See you in the next exercise') }),
  ] },
  { cat: 'marketing', name: B('حملة تسويقية', 'Marketing campaign'), slides: [
    S('title', B('حملتنا الجديدة', 'Our new campaign'), 6, { s: B('رسالة واحدة تصل للجميع', 'One message that reaches everyone') }),
    S('section', B('الفكرة', 'The idea'), 4),
    S('bullets', B('جمهورنا', 'Our audience'), 8, { bl: [B('شباب مهتم بالتقنية والسرعة', 'Young, tech-savvy audience'), B('أصحاب أعمال صغيرة ومتوسطة', 'Small and medium business owners'), B('عائلات تبحث عن الراحة', 'Families seeking convenience')] }),
    S('split', B('القنوات', 'Channels'), 8, { b: B('منصات التواصل، البريد، والشراكات المحلية — برسالة موحدة وتصميم واحد مميز.', 'Social platforms, email and local partnerships — one message, one distinctive design.') }),
    S('stats', B('أهداف الحملة', 'Campaign goals'), 7, { st: [{ v: '1M+', l: B('وصول مستهدف', 'Target reach') }, { v: '×3', l: B('تفاعل أكثر', 'More engagement') }, { v: '30', l: B('يومًا مدة الحملة', 'Campaign days') }] }),
    S('closing', B('لننطلق!', 'Let us launch!'), 6, { s: B('الحملة تبدأ هذا الأسبوع', 'The campaign starts this week') }),
  ] },
  { cat: 'event', name: B('عرض فعالية', 'Event deck'), slides: [
    S('title', B('فعاليتنا السنوية', 'Our annual event'), 6, { s: B('يوم واحد يجمع كل الفريق', 'One day that brings the whole team together') }),
    S('agenda', B('برنامج اليوم', 'Today schedule'), 5, { bl: [B('كلمات الافتتاح', 'Opening words'), B('ورشات تفاعلية', 'Interactive workshops'), B('تكريم المتميزين', 'Honoring standouts'), B('عشاء ختامي', 'Closing dinner')] }),
    S('split', B('لماذا هذه الفعالية؟', 'Why this event'), 8, { b: B('لأن فرقنا تعمل على مدار العام، وهذه المناسبة للاحتفاء بالإنجاز وبناء روح الفريق.', 'Because our teams work all year, this is a moment to celebrate and build team spirit.') }),
    S('quote', B('«أفضل يوم في السنة كلها!»', '“The best day of the whole year!”'), 6, { s: B('— مشارك في النسخة الماضية', '— Last year attendee') }),
    S('closing', B('نراكم هناك', 'See you there'), 6, { s: B('التسجيل مفتوح الآن', 'Registration is now open') }),
  ] },
  { cat: 'report', name: B('مراجعة سنوية', 'Annual review'), slides: [
    S('title', B('عامنا بالأرقام', 'Our year in numbers'), 6, { s: B('رحلة من التحدي إلى الإنجاز', 'A journey from challenge to achievement') }),
    S('stats', B('حصيلة العام', 'Year totals'), 8, { st: [{ v: '₺24M', l: B('إيرادات', 'Revenue') }, { v: '180+', l: B('مشروع منجز', 'Projects done') }, { v: '98%', l: B('نسبة رضا', 'Satisfaction') }] }),
    S('bullets', B('أبرز محطات العام', 'Year highlights'), 8, { bl: [B('إطلاق ثلاثة منتجات جديدة', 'Launched three new products'), B('التوسع في مدينتين جديدتين', 'Expanded to two new cities'), B('جائزة أفضل خدمة عملاء', 'Best customer service award')] }),
    S('split', B('دروس تعلمناها', 'Lessons learned'), 8, { b: B('الاستثمار في الفريق والجودة هو ما يصنع النتائج المستدامة.', 'Investing in people and quality is what creates lasting results.') }),
    S('stats', B('أهداف العام القادم', 'Next year goals'), 7, { st: [{ v: '+30%', l: B('نمو مستهدف', 'Target growth') }, { v: '5', l: B('مدن جديدة', 'New cities') }, { v: '2', l: B('منتجان جديدان', 'New products') }] }),
    S('closing', B('شكرًا لثقتكم', 'Thank you for your trust'), 6, { s: B('عام جديد، طموح أكبر', 'A new year, bigger ambition') }),
  ] },
  { cat: 'pitch', name: B('عرض استثماري', 'Investment deck'), slides: [
    S('title', B('فرصة استثمار واعدة', 'A promising investment opportunity'), 6, { s: B('نمو حقيقي في سوق متنامٍ', 'Real growth in a growing market') }),
    S('bullets', B('الفرصة', 'The opportunity'), 8, { bl: [B('سوق ينمو بسرعة ملحوظة', 'A visibly fast-growing market'), B('حاجة واضحة غير مشبعة بعد', 'A clear unmet need'), B('فريق بخبرة مجمعة تتجاوز ٢٠ عامًا', 'Team with 20+ years combined experience')] }),
    S('stats', B('أرقام مقنعة', 'Compelling numbers'), 7, { st: [{ v: '₺9M', l: B('إيرادات متوقعة', 'Projected revenue') }, { v: '72%', l: B('هامش إجمالي', 'Gross margin') }, { v: '18', l: B('شهرًا لنقطة التعادل', 'Months to break-even') }] }),
    S('split', B('نموذج العمل', 'Business model'), 9, { b: B('اشتراكات شهرية واضحة مع خدمات إضافية اختيارية، ودخل متنوع ومستقر.', 'Clear monthly subscriptions with optional add-ons and diversified stable income.') }),
    S('section', B('الخطة القادمة', 'The road ahead'), 4),
    S('closing', B('لنبنِ معًا', 'Let us build together'), 6, { s: B('جولة الاستثمار مفتوحة الآن', 'The funding round is open now') }),
  ] },
  { cat: 'profile', name: B('تعريف بالفريق', 'Meet the team'), slides: [
    S('title', B('تعرف على فريقنا', 'Meet our team'), 6, { s: B('أشخاص شغوفون خلف كل نجاح', 'Passionate people behind every success') }),
    S('split', B('قيادتنا', 'Our leadership'), 8, { b: B('قيادة بخبرة طويلة في السوق، تؤمن بأن نجاح الشركة يبدأ من نجاح أفرادها.', 'Leadership with deep market experience, believing company success starts with its people.') }),
    S('bullets', B('قيمنا', 'Our values'), 8, { bl: [B('الصدق أولًا في كل تعامل', 'Honesty first in every dealing'), B('الجودة بلا مساومة', 'No compromise on quality'), B('العميل شريك لا رقم', 'The client is a partner, not a number')] }),
    S('quote', B('«فريق واحد، هدف واحد: رضا عملائنا.»', '“One team, one goal: our clients satisfaction.”'), 6, { s: B('— الإدارة', '— Management') }),
    S('closing', B('انضم إلينا', 'Join us'), 6, { s: B('نوظف الآن في عدة مناصب', 'We are hiring for several roles') }),
  ] },
  { cat: 'pitch', name: B('عرض بسيط', 'Minimal deck'), slides: [
    S('title', B('عرضي الأول', 'My first deck'), 6, { s: B('ابدأ من هنا وعدّل كل شيء', 'Start here and edit everything') }),
    S('bullets', B('ثلاث نقاط أساسية', 'Three key points'), 7, { bl: [B('النقطة الأولى', 'First point'), B('النقطة الثانية', 'Second point'), B('النقطة الثالثة', 'Third point')] }),
    S('stats', B('بالأرقام', 'In numbers'), 7, { st: [{ v: '100%', l: B('قابل للتخصيص', 'Customizable') }, { v: '8', l: B('تخطيطات جاهزة', 'Ready layouts') }, { v: '240', l: B('قالبًا للبدء', 'Starter templates') }] }),
    S('closing', B('انتهى العرض', 'End of deck'), 6, { s: B('شكرًا لحسن متابعتكم', 'Thanks for watching') }),
  ] },
];
const CATS = () => [['all', T('الكل', 'All')], ['pitch', T('عروض مشاريع', 'Pitches')], ['profile', T('ملفات تعريف', 'Profiles')], ['report', T('تقارير', 'Reports')], ['product', T('منتجات', 'Products')], ['training', T('تدريب', 'Training')], ['marketing', T('تسويق', 'Marketing')], ['event', T('فعاليات', 'Events')]];
const POOL = ['1464822759023-fed622ff2c3b', '1519608487953-e999c86e7455', '1448375240586-882707db888b', '1462331940025-496dfbfc7564', '1500375592092-40eb2168fd21', '1486406146926-c627a92ad1ab', '1509316785289-025f5b846b35', '1470252649378-9c29740c9fa8', '1497366216548-37526070297c', '1522071820081-009f0129c71c', '1460925895917-afdab827c52f', '1441986300917-64674bd600d8', '1517248135467-4c7edcad34c4', '1505373877841-8d25f7d46678'];
const AR_IMG = { 0: POOL[8], 1: POOL[5], 3: POOL[10], 5: POOL[9], 7: POOL[13], 10: POOL[9] };
ARCHETYPES.forEach((a, ai) => { const im = AR_IMG[ai]; if (!im) return; a.slides.forEach((sp, si) => { if (sp.lay === 'split') sp.img = im; if (si === 0 && (ai === 3 || ai === 7)) sp.img = im; }); });
const CL = (v, ar, en) => ({ v: String(v), l: B(ar, en) });
ARCHETYPES[2].slides.splice(4, 0, { lay: 'bars', dur: 8, t: B('المبيعات الشهرية', 'Monthly sales'), st: [CL(42, 'يناير', 'Jan'), CL(58, 'فبراير', 'Feb'), CL(51, 'مارس', 'Mar'), CL(74, 'أبريل', 'Apr'), CL(96, 'مايو', 'May')] });
ARCHETYPES[2].slides.splice(5, 0, { lay: 'line', dur: 8, t: B('منحنى النمو الشهري', 'Monthly growth curve'), st: [CL(42, 'يناير', 'Jan'), CL(58, 'فبراير', 'Feb'), CL(51, 'مارس', 'Mar'), CL(74, 'أبريل', 'Apr'), CL(96, 'مايو', 'May')] });
ARCHETYPES[8].slides.splice(5, 0, { lay: 'donut', dur: 8, t: B('إيراداتنا حسب القناة', 'Revenue by channel'), st: [CL(45, 'المتجر الإلكتروني', 'Online store'), CL(30, 'الفروع', 'Branches'), CL(25, 'الشركات', 'B2B')] });
ARCHETYPES[4].slides.splice(4, 0, { lay: 'bars', dur: 8, t: B('المبيعات حسب القناة', 'Sales by channel'), st: [CL(72, 'إلكتروني', 'Online'), CL(54, 'فروع', 'Branches'), CL(38, 'جملة', 'Wholesale'), CL(25, 'شركات', 'B2B')] });
ARCHETYPES[0].slides.splice(4, 0, { lay: 'donut', dur: 8, t: B('شرائح السوق', 'Market segments'), st: [CL(40, 'شركات صغيرة', 'Small business'), CL(35, 'أفراد', 'Individuals'), CL(25, 'شركات كبيرة', 'Enterprises')] });
ARCHETYPES[7].slides.splice(2, 0, { lay: 'photo', dur: 7, t: B('أجواء الفعالية', 'Event vibes'), s: B('لحظات من النسخة الماضية', 'Moments from last year'), img: POOL[13] });
const TEMPLATES = [];
ARCHETYPES.forEach((a, ai) => THEMES.forEach((th) => TEMPLATES.push({ id: 'tpl' + ai + '-' + th.id, ai, th: th.id, cat: a.cat })));
const tplName = (tpl) => L(ARCHETYPES[tpl.ai].name) + ' — ' + L(THEMES[tpl.th]);

/* ---------- state & data ---------- */
const Sstate = { mode: 'gallery', deckId: null, idx: 0, q: '', cat: 'all', playing: false, pIdx: 0, pTimer: null, pRaf: 0, saveT: null, dragFrom: -1 };
const PRES_KEY = 'xamiy-bp-pres';
function savePresState() { try { sessionStorage.setItem(PRES_KEY, JSON.stringify({ mode: Sstate.mode, deckId: Sstate.deckId, idx: Sstate.idx })); } catch (e) {} }
function loadPresState() {
  try {
    const v = JSON.parse(sessionStorage.getItem(PRES_KEY) || 'null');
    if (!v) return;
    const dk = v.deckId ? decks().find((d) => d.id === v.deckId) : null;
    if (dk) { Sstate.deckId = dk.id; Sstate.mode = 'editor'; Sstate.idx = Math.max(0, Math.min(dk.slides.length - 1, +v.idx || 0)); }
    else if (v.mode === 'gallery') Sstate.mode = 'gallery';
  } catch (e) {}
}
const decks = () => (co().decks ||= []);
const deck = () => decks().find((d) => d.id === Sstate.deckId) || null;
const curSlide = () => { const d = deck(); return d ? d.slides[Math.min(Sstate.idx, d.slides.length - 1)] : null; };
const clampNum = (v, lo, hi, dflt) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
const fmtDur = (sec) => { sec = Math.round(sec); const m = Math.floor(sec / 60), s = sec % 60; return m ? m + ':' + String(s).padStart(2, '0') : s + 's'; };
const totalDur = (d) => (d ? d.slides.reduce((a, s) => a + (Number(s.dur) || 6), 0) : 0);
function blankSlide(dk) {
  return { id: uid(), lay: 'bullets', t: '', s: '', b: '', bl: [], st: [{ v: '', l: '' }, { v: '', l: '' }, { v: '', l: '' }, { v: '', l: '' }, { v: '', l: '' }], dur: dk?.defDur || 6, th: -1, bg2: '', ac: '', al: 'start', fs: 1, n: '', img: '', tr: '', cs: '', fn: '', pos: {} };
}
function cleanSlide(s) {
  const str = (v, n) => String(v || '').slice(0, n);
  return {
    id: s.id || uid(), lay: String(s.lay || 'bullets').slice(0, 20), t: str(s.t, 300), s: str(s.s, 300), b: str(s.b, 1500),
    bl: (Array.isArray(s.bl) ? s.bl : []).slice(0, 14).map((x) => str(x, 220)),
    st: (Array.isArray(s.st) ? s.st : []).slice(0, 5).map((x) => ({ v: str(x?.v, 40), l: str(x?.l, 80) })),
    dur: clampNum(s.dur, 1, 600, 6), th: clampNum(s.th, -1, THEMES.length - 1, -1), bg2: str(s.bg2, 400), img: String(s.img || '').slice(0, 600000), tr: ['', 'fade', 'slide', 'zoom', 'wipe', 'rise'].includes(s.tr) ? s.tr : '',
    ac: /^#[0-9a-f]{6}$/i.test(s.ac || '') ? s.ac : '', al: s.al === 'center' ? 'center' : 'start', fs: clampNum(s.fs, 0.6, 1.8, 1), n: str(s.n, 800),
    cs: CS_KEYS.includes(s.cs) ? s.cs : '', fn: FONT_KEYS.includes(s.fn) ? s.fn : '', pos: cleanPos(s.pos),
  };
}
function cleanDeck(d) {
  return { id: d.id || uid(), name: String(d.name || '').slice(0, 120), tr: ['fade', 'slide', 'zoom', 'none', 'wipe', 'rise'].includes(d.tr) ? d.tr : 'fade', fn: FONT_KEYS.includes(d.fn) ? d.fn : '', defDur: clampNum(d.defDur, 1, 120, 6), th: clampNum(d.th, 0, THEMES.length - 1, 0), slides: (Array.isArray(d.slides) && d.slides.length ? d.slides : [blankSlide(d)]).slice(0, 60).map(cleanSlide) };
}
function queueSave() { clearTimeout(Sstate.saveT); Sstate.saveT = setTimeout(() => { const d = deck(); if (d) { const i = decks().indexOf(d); if (i >= 0) decks()[i] = cleanDeck(d); } save(); }, 350); }

/* ---------- slide rendering ---------- */
function themeOf(sl, dk) { const t = sl.th >= 0 ? THEMES[sl.th] : THEMES[dk.th] || THEMES[0]; return t; }
function photoURL(img, w) {
  if (!img) return '';
  if (String(img).startsWith('data:')) return img;
  return 'https://images.unsplash.com/photo-' + img + '?auto=format&fit=crop&w=' + (w || 1600) + '&q=80';
}
const DONUT_PAL = ['#6c8cff', '#22c55e', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];
const numVal = (v) => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? Math.max(0, n) : 0; };
function slideHTML(sl, dk) {
  const th = themeOf(sl, dk);
  const bg = sl.bg2 || th.bg;
  const ac = sl.ac || th.ac;
  const photo = sl.img ? photoURL(sl.img) : '';
  const photoLay = !!photo && ['title', 'section', 'closing', 'photo'].includes(sl.lay);
  const fg = photoLay ? '#ffffff' : th.fg;
  const mu = photoLay ? 'rgba(255,255,255,.85)' : th.mu;
  const fnK = FONT_KEYS.includes(sl.fn) ? sl.fn : (FONT_KEYS.includes(dk.fn) ? dk.fn : '');
  if (fnK && window.BPCore?.ensureFont) window.BPCore.ensureFont(fnK); // v99: decorative fonts load lazily
  const vars = `--ps-fg:${fg};--ps-mu:${mu};--ps-ac:${ac};--ps-fs:${clampNum(sl.fs, 0.6, 1.8, 1)};--ps-fn:${fnK ? "'" + fnK + "',sans-serif" : 'inherit'}`;
  const posS = (k) => { const p = sl.pos && sl.pos[k]; return p && (p.x || p.y) ? ` style="position:relative;left:${p.x}%;top:${p.y}%"` : ''; };
  const bullets = (list) => (list || []).filter(Boolean).map((x) => `<li>${esc(x)}</li>`).join('');
  const stList = (sl.st || []).slice(0, 5);
  let inner = '';
  if (sl.lay === 'title') {
    inner = `<div class="ps-center" data-el="t"${posS('t')}><h3 class="ps-big">${esc(sl.t) || '…'}</h3>${sl.s ? `<p class="ps-sub" data-el="s"${posS('s')}>${esc(sl.s)}</p>` : ''}<span class="ps-rule"></span></div>`;
  } else if (sl.lay === 'section') {
    inner = `<div class="ps-center" data-el="t"${posS('t')}><span class="ps-kicker">XAMİY</span><h3 class="ps-huge">${esc(sl.t) || '…'}</h3><span class="ps-rule"></span></div>`;
  } else if (sl.lay === 'agenda') {
    inner = `<h3 class="ps-h" data-el="t"${posS('t')}>${esc(sl.t) || '…'}</h3><ol class="ps-agenda" data-el="b"${posS('b')}>${bullets(sl.bl)}</ol>`;
  } else if (sl.lay === 'stats') {
    const statItem = (x) => `<div class="ps-stat"><b>${esc(x.v) || '—'}</b><span>${esc(x.l)}</span></div>`;
    let box;
    if (sl.cs === 'rows') box = `<div class="ps-statrows" data-el="c"${posS('c')}>${stList.map((x) => `<div class="ps-strow"><b>${esc(x.v) || '—'}</b><span>${esc(x.l)}</span></div>`).join('')}</div>`;
    else if (sl.cs === 'hero') box = `<div class="ps-hero" data-el="c"${posS('c')}><div class="ps-heronum">${esc(stList[0]?.v) || '—'}</div><div class="ps-herosub">${esc(stList[0]?.l || '')}</div><div class="ps-stats">${stList.slice(1).map(statItem).join('')}</div></div>`;
    else box = `<div class="ps-stats" data-el="c"${posS('c')}>${stList.map(statItem).join('')}</div>`;
    inner = `<h3 class="ps-h" data-el="t"${posS('t')}>${esc(sl.t) || '…'}</h3>${box}`;
  } else if (sl.lay === 'bars') {
    const vals = stList.map((x) => numVal(x.v));
    const mx = Math.max(...vals, 1);
    const head = `<h3 class="ps-h" data-el="t"${posS('t')}>${esc(sl.t) || '…'}</h3>`;
    if (sl.cs === 'row') {
      inner = head + `<div class="ps-hbars" data-el="c"${posS('c')}>${stList.map((x, i) => `<div class="ps-hbrow"><span class="ps-hblab">${esc(x.l)}</span><div class="ps-hbtr"><i class="ps-hb" style="width:${Math.max(3, Math.round(vals[i] / mx * 100))}%;animation-delay:${(i * 0.09).toFixed(2)}s"></i></div><b class="ps-hbval">${esc(x.v) || '—'}</b></div>`).join('')}</div>`;
    } else {
      inner = head + `<div class="ps-bars" data-el="c"${posS('c')}>${stList.map((x, i) => `<div class="ps-col"><b>${esc(x.v) || '—'}</b><div class="ps-barwrap"><i class="ps-bar" style="height:${Math.max(4, Math.round(vals[i] / mx * 100))}%;animation-delay:${(i * 0.09).toFixed(2)}s"></i></div><span>${esc(x.l)}</span></div>`).join('')}</div>`;
    }
  } else if (sl.lay === 'donut') {
    const vals = stList.map((x) => numVal(x.v));
    const tot = vals.reduce((a, b) => a + b, 0);
    const cols = DONUT_PAL.map((c, i) => (i === 0 ? ac : c));
    let chart = '';
    if (sl.cs === 'pie') {
      let ang = -Math.PI / 2;
      const wedges = stList.map((x, i) => {
        const f = tot > 0 ? vals[i] / tot : 0;
        if (f <= 0) return '';
        if (f >= 0.999) return `<circle cx="50" cy="50" r="36" fill="${cols[i % cols.length]}"/>`;
        const a1 = ang + f * 2 * Math.PI;
        const P = (a) => (50 + 36 * Math.cos(a)).toFixed(2) + ',' + (50 + 36 * Math.sin(a)).toFixed(2);
        const d = `M50,50 L${P(ang)} A36,36 0 ${f > 0.5 ? 1 : 0} 1 ${P(a1)} Z`;
        ang = a1;
        return `<path d="${d}" fill="${cols[i % cols.length]}"/>`;
      }).join('');
      chart = `<svg viewBox="0 0 100 100" class="ps-donut" aria-hidden="true">${wedges}</svg>`;
    } else if (sl.cs === 'half') {
      let offH = 0;
      const segsH = stList.map((x, i) => {
        const len = tot > 0 ? vals[i] / tot * 100 : 0;
        const seg = `<path d="M14,84 A36,36 0 0 1 86,84" pathLength="100" fill="none" stroke="${cols[i % cols.length]}" stroke-width="13" stroke-dasharray="${len.toFixed(1)} ${(100 - len).toFixed(1)}" stroke-dashoffset="${(-offH).toFixed(1)}"/>`;
        offH += len;
        return seg;
      }).join('');
      chart = `<svg viewBox="0 0 100 100" class="ps-donut" aria-hidden="true"><path d="M14,84 A36,36 0 0 1 86,84" pathLength="100" fill="none" stroke="color-mix(in srgb,var(--ps-fg) 12%,transparent)" stroke-width="13"/>${segsH}</svg>`;
    } else {
      const C = 2 * Math.PI * 34;
      let off = 0;
      const segs = stList.map((x, i) => {
        const len = tot > 0 ? vals[i] / tot * C : 0;
        const seg = `<circle cx="50" cy="50" r="34" fill="none" stroke="${cols[i % cols.length]}" stroke-width="13" stroke-dasharray="${len.toFixed(1)} ${(C - len).toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" transform="rotate(-90 50 50)"/>`;
        off += len;
        return seg;
      }).join('');
      chart = `<svg viewBox="0 0 100 100" class="ps-donut" aria-hidden="true"><circle cx="50" cy="50" r="34" fill="none" stroke="color-mix(in srgb,var(--ps-fg) 12%,transparent)" stroke-width="13"/>${segs}</svg>`;
    }
    const legend = stList.map((x, i) => `<li><i style="background:${cols[i % cols.length]}"></i><span>${esc(x.l)}</span><b>${tot > 0 ? Math.round(vals[i] / tot * 100) : 0}%</b></li>`).join('');
    inner = `<h3 class="ps-h" data-el="t"${posS('t')}>${esc(sl.t) || '…'}</h3><div class="ps-donutrow" data-el="c"${posS('c')}><div class="ps-donutbox${sl.cs === 'half' ? ' ps-halfbox' : ''}">${chart}<div class="ps-donutc"><b>${tot > 0 ? esc(String(Math.round(tot))) : '—'}</b><span>${T('المجموع', 'Total')}</span></div></div><ul class="ps-legend">${legend}</ul></div>`;
  } else if (sl.lay === 'line') {
    const vals = stList.map((x) => numVal(x.v));
    const mx = Math.max(...vals, 1);
    const W = 100, H = 56, PAD = 7, BASE = H - 9;
    const pts = stList.map((x, i) => {
      const px = stList.length < 2 ? 50 : PAD + i * (W - 2 * PAD) / (stList.length - 1);
      const py = BASE - (vals[i] / mx) * (H - 24);
      return [px, py];
    });
    const ptStr = pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    let lineD;
    if (sl.cs === 'step') {
      lineD = 'M' + pts.map((p, i) => (i === 0 ? p[0].toFixed(1) + ',' + p[1].toFixed(1) : 'H' + p[0].toFixed(1) + 'V' + p[1].toFixed(1))).join(' ');
    } else {
      lineD = 'M' + ptStr.replace(/ /g, ' L');
    }
    const areaD = lineD + ` L${pts.length ? pts[pts.length - 1][0].toFixed(1) : W - PAD},${BASE} L${pts.length ? pts[0][0].toFixed(1) : PAD},${BASE} Z`;
    const dots = sl.cs === 'step' || sl.cs === 'area' ? '' : pts.map((p, i) => `<circle class="ps-linedot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="0.62" style="animation-delay:${(0.25 + i * 0.12).toFixed(2)}s"/><text class="ps-lineval" x="${p[0].toFixed(1)}" y="${(p[1] - 1.7).toFixed(1)}">${esc(stList[i].v) || '—'}</text>`).join('');
    inner = `<h3 class="ps-h" data-el="t"${posS('t')}>${esc(sl.t) || '…'}</h3><div class="ps-linewrap" data-el="c"${posS('c')}><svg viewBox="0 0 100 56" class="ps-line" aria-hidden="true"><line class="ps-lineaxis" x1="${PAD}" y1="${BASE}" x2="${W - PAD}" y2="${BASE}"/>${sl.cs === 'step' ? '' : `<path class="ps-areafill" d="${areaD}"/>`}<path class="ps-linepath" pathLength="100" d="${lineD}"/>${dots}</svg><div class="ps-linelabels">${stList.map((x) => `<span>${esc(x.l)}</span>`).join('')}</div></div>`;
  } else if (sl.lay === 'quote') {
    inner = `<div class="ps-center" data-el="t"${posS('t')}><div class="ps-qmark">“</div><p class="ps-quote">${esc(sl.t) || '…'}</p>${sl.s ? `<p class="ps-sub">${esc(sl.s)}</p>` : ''}</div>`;
  } else if (sl.lay === 'split') {
    const art = photo
      ? `<div class="ps-art"><img class="ps-splitimg" src="${esc(photo)}" alt=""></div>`
      : `<div class="ps-art"><span class="ps-art-ring"></span><span class="ps-art-dot"></span></div>`;
    inner = `<div class="ps-split"><div class="ps-split-txt" data-el="t"${posS('t')}><h3 class="ps-h">${esc(sl.t) || '…'}</h3>${sl.b ? `<p class="ps-p">${esc(sl.b)}</p>` : ''}${sl.bl?.length ? `<ul class="ps-ul">${bullets(sl.bl)}</ul>` : ''}</div>${art}</div>`;
  } else if (sl.lay === 'photo') {
    inner = `<div class="ps-caption"><h3 class="ps-h" data-el="t"${posS('t')}>${esc(sl.t) || '…'}</h3>${sl.s ? `<p class="ps-sub" data-el="s"${posS('s')}>${esc(sl.s)}</p>` : ''}</div>`;
  } else if (sl.lay === 'closing') {
    inner = `<div class="ps-center" data-el="t"${posS('t')}><h3 class="ps-big">${esc(sl.t) || T('شكرًا لكم', 'Thank you')}</h3>${sl.s ? `<p class="ps-sub" data-el="s"${posS('s')}>${esc(sl.s)}</p>` : ''}${sl.b ? `<p class="ps-p" data-el="b"${posS('b')}>${esc(sl.b)}</p>` : ''}<span class="ps-rule"></span></div>`;
  } else {
    inner = `<h3 class="ps-h" data-el="t"${posS('t')}>${esc(sl.t) || '…'}</h3>${sl.b ? `<p class="ps-p" data-el="b"${posS('b')}>${esc(sl.b)}</p>` : ''}${sl.bl?.length ? `<ul class="ps-ul" data-el="b"${posS('b')}>${bullets(sl.bl)}</ul>` : ''}`;
  }
  const bgLayer = photoLay ? `<img class="ps-bgimg" src="${esc(photo)}" alt="">${sl.lay !== 'photo' ? '<span class="ps-scrim"></span>' : ''}` : '';
  return `<div class="pres-slide lay-${esc(sl.lay)} al-${esc(sl.al)}" style="background:${esc(bg)};${vars}">${bgLayer}${inner}<span class="ps-brand">XAMİY</span></div>`;
}

/* ---------- gallery ---------- */
function tplSlides(tpl) {
  const a = ARCHETYPES[tpl.ai];
  return a.slides.map((sp) => {
    const bl = sp.bl ? sp.bl.map((x) => L(x)) : [];
    const st = sp.st ? sp.st.map((x) => ({ v: x.v, l: L(x.l) })) : [{ v: '', l: '' }, { v: '', l: '' }, { v: '', l: '' }, { v: '', l: '' }, { v: '', l: '' }];
    return cleanSlide({ id: uid(), lay: sp.lay, dur: sp.dur || 6, img: sp.img || '', t: L(sp.t), s: sp.s ? L(sp.s) : '', b: sp.b ? L(sp.b) : '', bl, st, th: -1, bg2: '', ac: '', al: 'start', fs: 1, n: '' });
  });
}
function galleryHTML() {
  const list = decks();
  const myDecks = list.length ? `<h3 class="pres-h3">${T('عروضي', 'My presentations')}</h3><div class="pres-decks">${list.map((d) => `<div class="panel pres-deckcard"><b>${esc(d.name) || T('بدون اسم', 'Untitled')}</b><small>${d.slides.length} ${T('شرائح', 'slides')} · ${fmtDur(totalDur(d))}</small><div class="pres-row">${btn(T('فتح', 'Open'), 'presOpen', d.id, 'primary')}${btn(T('حذف', 'Delete'), 'presDelDeck', d.id, 'danger')}</div></div>`).join('')}</div>` : '';
  return `<div class="pres-gal">${myDecks}
    <h3 class="pres-h3">${T('مكتبة القوالب', 'Template library')} <small>(${TEMPLATES.length} ${T('قالبًا جاهزًا', 'ready templates')})</small></h3>
    <div class="pres-tools"><input type="search" data-pres-q value="${esc(Sstate.q)}" placeholder="${T('ابحث في القوالب…', 'Search templates…')}" aria-label="${T('بحث', 'Search')}"><div class="pres-cats" id="presCats">${catsHTML()}</div></div>
    <div class="pres-tpls" id="presTplGrid">${tplsHTML()}</div></div>`;
}
function catsHTML() {
  return CATS().map(([id, label]) => `<button type="button" class="chipbtn${Sstate.cat === id ? ' on' : ''}" data-a="presCat" data-id="${esc(id)}">${esc(label)}</button>`).join('');
}
function filteredTpls() {
  const q = Sstate.q.trim().toLowerCase();
  return TEMPLATES.filter((tpl) => {
    if (Sstate.cat !== 'all' && tpl.cat !== Sstate.cat) return false;
    if (!q) return true;
    const hay = (tplName(tpl) + ' ' + THEMES[tpl.th].ar + ' ' + THEMES[tpl.th].en).toLowerCase();
    return hay.includes(q);
  });
}
function tplsHTML() {
  const list = filteredTpls();
  if (!list.length) return `<p class="muted wide">${T('لا نتائج مطابقة', 'No matches')}</p>`;
  const demoDeck = { th: 0, tr: 'fade', defDur: 6, slides: [] };
  return list.map((tpl) => {
    const a = ARCHETYPES[tpl.ai];
    const first = cleanSlide({ lay: a.slides[0].lay, t: L(a.slides[0].t), s: a.slides[0].s ? L(a.slides[0].s) : '', dur: 6, th: tpl.th });
    const dk = { ...demoDeck, th: tpl.th };
    const tot = a.slides.reduce((x, s) => x + (s.dur || 6), 0);
    return `<div class="panel pres-tpl"><div class="pres-thumb">${slideHTML(first, dk)}</div><b>${esc(tplName(tpl))}</b><small>${a.slides.length} ${T('شرائح', 'slides')} · ${fmtDur(tot)} · ${esc(L(THEMES[tpl.th]))}</small><div class="pres-row">${btn(T('استخدم القالب', 'Use template'), 'presUse', tpl.id, 'primary')}</div></div>`;
  }).join('');
}

/* ---------- editor ---------- */
function inspHTML(sl, dk) {
  const layOpts = LAYOUTS().map(([v, t]) => `<option value="${v}"${sl.lay === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const thOpts = `<option value="-1"${sl.th < 0 ? ' selected' : ''}>${T('ثيم العرض كاملًا', 'Whole deck theme')}</option>` + THEMES.map((th) => `<option value="${th.id}"${sl.th === th.id ? ' selected' : ''}>${esc(L(th))}</option>`).join('');
  const bgOpts = BG_PRESETS().map(([v, t]) => `<option value="${esc(v)}"${(sl.bg2 || '') === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const alOpts = [['start', T('من البداية', 'Start')], ['center', T('توسيط', 'Center')]].map(([v, t]) => `<option value="${v}"${sl.al === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const trOpts = `<option value=""${!sl.tr ? ' selected' : ''}>${T('انتقال العرض الافتراضي', 'Deck default transition')}</option>` + TRANSITIONS().map(([v, t]) => `<option value="${v}"${sl.tr === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const fnOpts = FONTS.map(([v, t]) => `<option value="${esc(v)}"${(sl.fn || '') === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const csList = CS_OPTS(sl.lay);
  const csField = csList.length ? `<label>${T('أسلوب الرسم البياني', 'Chart style')}<select data-pfs="cs">${csList.map(([v, t]) => `<option value="${v}"${(sl.cs || csList[0][0]) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>` : '';
  const imgPicker = `<div><span class="pres-flabel">${T('صورة الشريحة', 'Slide image')}</span><div class="pres-imgs">${POOL.map((pid) => `<button type="button" class="pres-imgsel${sl.img === pid ? ' on' : ''}" data-a="presImg" data-id="${pid}" title="${pid}"><img loading="lazy" src="${photoURL(pid, 300)}" alt=""></button>`).join('')}<button type="button" class="pres-imgsel none${!sl.img ? ' on' : ''}" data-a="presImg" data-id="">${T('بدون صورة', 'No image')}</button><label class="pres-upload">${I('upload', 15)} ${T('رفع من الجهاز', 'Upload')}<input type="file" accept="image/*" data-pres-upload hidden></label></div></div>`;
  const statsFields = [0, 1, 2, 3, 4].map((i) => `<div class="pres-statrow"><input data-pf="stv${i}" value="${esc(sl.st?.[i]?.v || '')}" placeholder="${T('القيمة', 'Value')}"><input data-pf="stl${i}" value="${esc(sl.st?.[i]?.l || '')}" placeholder="${T('العنوان', 'Label')}"></div>`).join('');
  return `
  <div class="pres-sec"><h4>${T('النصوص', 'Text')}</h4>
    <label>${T('العنوان', 'Title')}<input data-pf="t" value="${esc(sl.t)}"></label>
    <label>${T('عنوان فرعي', 'Subtitle')}<input data-pf="s" value="${esc(sl.s)}"></label>
    <label>${T('النص', 'Body')}<textarea data-pf="b" rows="3">${esc(sl.b)}</textarea></label>
    <label>${T('النقاط (سطر لكل نقطة)', 'Bullets (one per line)')}<textarea data-pf="bl" rows="4">${esc((sl.bl || []).join('\n'))}</textarea></label>
    <div><span class="pres-flabel">${T('بيانات الأرقام والرسوم البيانية', 'Numbers & chart data')}</span>${statsFields}</div>
    <label>${T('ملاحظات المقدم', 'Presenter notes')}<textarea data-pf="n" rows="2">${esc(sl.n)}</textarea></label>
  </div>
  <div class="pres-sec"><h4>${T('التصميم والتخطيط', 'Layout & design')}</h4>
    <label>${T('التخطيط', 'Layout')}<select data-pfs="lay">${layOpts}</select></label>
    ${csField}
    <label>${T('ثيم الشريحة', 'Slide theme')}<select data-pfs="th">${thOpts}</select></label>
    <label>${T('خلفية الشريحة', 'Background')}<select data-pfs="bg2">${bgOpts}</select></label>
    <label>${T('لون التمييز', 'Accent color')}<input type="color" data-pf="ac" value="${esc(sl.ac || themeOf(sl, dk).ac)}"></label>
    <label>${T('انتقال هذه الشريحة', 'This slide transition')}<select data-pfs="tr">${trOpts}</select></label>
    <label>${T('خط الشريحة', 'Slide font')}<select data-pfs="fn">${fnOpts}</select></label>
    ${imgPicker}
    <label>${T('محاذاة النص', 'Text align')}<select data-pfs="al">${alOpts}</select></label>
    <div>${btn(I('x', 15) + ' ' + T('إعادة مواضع العناصر', 'Reset element positions'), 'presResetPos', '', 'ghost')}</div>
    <label>${T('حجم النص', 'Text size')} <b id="presFsVal">${clampNum(sl.fs, 0.6, 1.8, 1).toFixed(2)}</b><input type="range" data-pf="fs" min="0.6" max="1.8" step="0.05" value="${sl.fs || 1}"></label>
  </div>
  <div class="pres-sec"><h4>${T('الشريحة والعرض', 'Slide & timing')}</h4>
    <label>${T('مدة الشريحة (ثوانٍ)', 'Slide duration (sec)')} <b id="presDurVal">${sl.dur}</b><input type="range" data-pf="dur" min="1" max="120" step="1" value="${sl.dur}"></label>
    <label>${T('مدة مخصصة')}<input type="number" data-pf="durNum" min="1" max="600" value="${sl.dur}"></label>
    <div class="pres-row wrap">${btn(I('plus', 16) + T('شريحة جديدة', 'New slide'), 'slideAdd', '', 'primary')}${btn(I('copy', 16) + T('تكرار', 'Duplicate'), 'slideDup')}${btn(I('up', 16), 'slideUp')}${btn(I('down', 16), 'slideDown')}${btn(I('trash', 16) + T('حذف الشريحة', 'Delete slide'), 'slideDel', '', 'danger')}</div>
  </div>`;
}
function tlHTML(dk) {
  return dk.slides.map((s, i) => `<button type="button" class="pres-clip${i === Sstate.idx ? ' on' : ''}" draggable="true" data-pres-clip="${i}" style="width:${Math.max(58, (Number(s.dur) || 6) * 13)}px" title="${esc(s.t || '')}"><b>${i + 1}</b><span>${esc(s.t || LAYOUTS().find((l) => l[0] === s.lay)?.[1] || '')}</span><small>${fmtDur(s.dur)}</small></button>`).join('') +
    `<button type="button" class="pres-clip add" data-a="slideAdd">${I('plus', 18)}<span>${T('شريحة', 'Slide')}</span></button>`;
}
function editorHTML() {
  const dk = deck();
  if (!dk) { Sstate.mode = 'gallery'; return galleryHTML(); }
  Sstate.idx = Math.min(Sstate.idx, dk.slides.length - 1);
  const sl = curSlide();
  const trOpts = TRANSITIONS().map(([v, t]) => `<option value="${v}"${dk.tr === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const fnDeckOpts = FONTS.map(([v, t]) => `<option value="${esc(v)}"${(dk.fn || '') === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const thOpts = THEMES.map((th) => `<option value="${th.id}"${dk.th === th.id ? ' selected' : ''}>${esc(L(th))}</option>`).join('');
  return `<div class="pres-ed">
    <div class="pres-toolbar panel">
      <input class="pres-name" data-pf-deck="name" value="${esc(dk.name)}" placeholder="${T('اسم العرض', 'Deck name')}">
      <label>${T('ثيم العرض', 'Deck theme')}<select data-pfs-deck="th">${thOpts}</select></label>
      <label>${T('الانتقال بين الشرائح', 'Transition')}<select data-pfs-deck="tr">${trOpts}</select></label>
      <label>${T('خط العرض', 'Deck font')}<select data-pfs-deck="fn">${fnDeckOpts}</select></label>
      <label>${T('المدة الافتراضية للجديد', 'Default new-slide duration')}<input type="number" data-pf-deck="defDur" min="1" max="120" value="${dk.defDur || 6}"></label>
      <span class="pres-total badge">${T('المدة الكلية', 'Total')} ${fmtDur(totalDur(dk))} · ${dk.slides.length} ${T('شرائح', 'slides')}</span>
      <span class="grow"></span>
      ${btn(I('screen', 17) + T('عرض ملء الشاشة', 'Present fullscreen'), 'presPlay', '', 'primary')}
      ${btn(I('grid', 17) + T('القوالب', 'Templates'), 'presTpl')}
      ${btn(I('download', 17) + T('تصدير', 'Export'), 'presExport')}${btn(T('تصدير PDF', 'Export PDF'), 'presPdf')}${btn(T('مشاركة الرابط', 'Share link'), 'presShare')}
      ${btn(I('trash', 17) + T('حذف العرض', 'Delete deck'), 'presDelDeck', dk.id, 'danger')}
    </div>
    <div class="pres-fitrow panel">
      <span>${T('ضبط كل المدد على هدف إجمالي:‏', 'Fit all durations to a total target:')}</span>
      <input type="number" data-pf-deck="target" placeholder="${T('ثوانٍ', 'seconds')}" min="5" max="7200"><span>${fmtDur(totalDur(dk))}</span>
      ${btn(T('تطبيق على المدد', 'Apply to durations'), 'presFit')}
      <span class="muted">${T('الحفظ تلقائي.', 'Auto-saved.')}</span>
    </div>
    <div class="pres-main">
      <aside class="panel pres-insp" id="presInsp">${inspHTML(sl, dk)}</aside>
      <div class="pres-stagecol">
        <div class="pres-stage" id="presStage">${slideHTML(sl, dk)}</div>
        <p class="muted pres-draghint">${T('اضغط مطولًا على أي عنصر في الشريحة ثم اسحبه لوضعه في أي مكان — ونقر مزدوج على العنصر يعيده لمكانه الأصلي.', 'Long-press any element on the slide and drag it anywhere — double-click an element to reset it.')}</p>
        <div class="pres-tl panel" id="presTl">${tlHTML(dk)}</div>
      </div>
    </div>
  </div>`;
}
function paintStage(anim) {
  const el = document.getElementById('presStage'); const dk = deck(); const sl = curSlide();
  if (el && dk && sl) {
    el.innerHTML = slideHTML(sl, dk);
    if (anim) {
      const n = el.firstElementChild; const tr = sl.tr || dk.tr;
      if (n && tr && tr !== 'none') n.classList.add('enter-' + tr);
      if (n && sl.img) n.classList.add('kb');
    }
  }
}
function paintInsp() {
  const el = document.getElementById('presInsp'); const dk = deck(); const sl = curSlide();
  if (el && dk && sl) el.innerHTML = inspHTML(sl, dk);
}
function paintTl() {
  const el = document.getElementById('presTl'); const dk = deck();
  if (el && dk) el.innerHTML = tlHTML(dk);
  const badge = document.querySelector('.pres-total');
  if (badge && dk) badge.textContent = T('المدة الكلية', 'Total') + ' ' + fmtDur(totalDur(dk)) + ' · ' + dk.slides.length + ' ' + T('شرائح', 'slides');
}
function paintGallery() {
  const g = document.getElementById('presTplGrid'); if (g) g.innerHTML = tplsHTML();
  const c = document.getElementById('presCats'); if (c) c.innerHTML = catsHTML();
}
function selectSlide(i) {
  const dk = deck(); if (!dk) return;
  Sstate.idx = Math.max(0, Math.min(i, dk.slides.length - 1));
  paintStage(true); paintInsp();
  document.querySelectorAll('.pres-clip[data-pres-clip]').forEach((el) => el.classList.toggle('on', Number(el.dataset.presClip) === Sstate.idx));
  const on = document.querySelector('.pres-clip.on'); on?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
function newDeck(name, th, slides, tr) {
  const dk = cleanDeck({ id: uid(), name: name || T('عرض جديد', 'New presentation'), th, tr: tr || 'fade', defDur: 6, slides });
  decks().unshift(dk);
  Sstate.deckId = dk.id; Sstate.idx = 0; Sstate.mode = 'editor';
  save(); render();
  return dk;
}

/* ---------- playback ---------- */
function stopPlayer() {
  if (!Sstate.playing) return;
  Sstate.playing = false;
  clearTimeout(Sstate.pTimer); cancelAnimationFrame(Sstate.pRaf);
  const ov = document.getElementById('presPlayOverlay'); if (ov) ov.remove();
  if (document.fullscreenElement) { try { document.exitFullscreen().catch(() => {}); } catch (e) {} }
  document.removeEventListener('keydown', playKeys, true);
}
function playKeys(e) {
  if (!Sstate.playing) return;
  const dk = deck(); if (!dk) return stopPlayer();
  const rtl = document.documentElement.dir === 'rtl';
  if (e.key === 'Escape') { e.preventDefault(); stopPlayer(); }
  else if (e.key === ' ' || (rtl ? e.key === 'ArrowLeft' : e.key === 'ArrowRight')) { e.preventDefault(); playGo(Sstate.pIdx + 1); }
  else if (rtl ? e.key === 'ArrowRight' : e.key === 'ArrowLeft') { e.preventDefault(); playGo(Sstate.pIdx - 1); }
}
function playGo(i) {
  const dk = deck(); if (!dk) return stopPlayer();
  clearTimeout(Sstate.pTimer); cancelAnimationFrame(Sstate.pRaf);
  Sstate.pIdx = Math.max(0, Math.min(i, dk.slides.length - 1));
  const sl = dk.slides[Sstate.pIdx];
  const stage = document.getElementById('presPlayStage'); const cnt = document.getElementById('presPlayCount');
  if (!stage) return stopPlayer();
  stage.innerHTML = slideHTML(sl, dk);
  const slideEl = stage.firstElementChild;
  const trv = sl.tr || dk.tr; if (slideEl && trv && trv !== 'none') slideEl.classList.add('enter-' + trv); if (slideEl && sl.img) slideEl.classList.add('kb');
  if (cnt) cnt.textContent = (Sstate.pIdx + 1) + ' / ' + dk.slides.length + ' · ' + fmtDur(totalDur(dk));
  const dur = (Number(sl.dur) || 6) * 1000;
  Sstate.pTimer = setTimeout(() => playGo(Sstate.pIdx + 1 <= dk.slides.length - 1 ? Sstate.pIdx + 1 : Sstate.pIdx), dur);
  if (Sstate.pIdx >= dk.slides.length - 1) { clearTimeout(Sstate.pTimer); Sstate.pTimer = setTimeout(stopPlayer, dur); }
}
function startPlayer() {
  const dk = deck(); if (!dk) return;
  stopPlayer();
  const ov = document.createElement('div');
  ov.id = 'presPlayOverlay'; ov.className = 'pres-play';
  ov.innerHTML = `<div class="pres-playstage" id="presPlayStage"></div>
    <div class="pres-playui"><span id="presPlayCount" class="badge"></span><span class="grow"></span>
    <button type="button" class="btn ghost" id="presPlayPrev">‹</button>
    <button type="button" class="btn ghost" id="presPlayNext">›</button>
    <button type="button" class="btn primary" id="presPlayStop">${esc(T('إيقاف العرض', 'Stop'))}</button></div>`;
  document.body.appendChild(ov);
  Sstate.playing = true; Sstate.pIdx = Sstate.idx || 0;
  ov.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    const r = ov.getBoundingClientRect();
    playGo(Sstate.pIdx + (e.clientX > r.left + r.width / 2 ? 1 : -1) * (document.documentElement.dir === 'rtl' ? -1 : 1));
  });
  ov.querySelector('#presPlayStop').addEventListener('click', stopPlayer);
  ov.querySelector('#presPlayNext').addEventListener('click', () => playGo(Sstate.pIdx + 1));
  ov.querySelector('#presPlayPrev').addEventListener('click', () => playGo(Sstate.pIdx - 1));
  document.addEventListener('keydown', playKeys, true);
  try { const p = ov.requestFullscreen?.(); if (p?.catch) p.catch(() => {}); } catch (e) {}
  playGo(Sstate.pIdx);
}

/* ---------- slide type picker + typed blank slides ---------- */
const tpGlyph = (v) => ({
  title: '<i class="tp-t"></i>',
  section: '<i class="tp-s"></i>',
  bullets: '<i class="tp-b"></i><i class="tp-b sh"></i><i class="tp-b sh"></i>',
  split: '<i class="tp-sp"></i><i class="tp-im"></i>',
  stats: '<i class="tp-n"></i><i class="tp-n"></i><i class="tp-n"></i>',
  quote: '<i class="tp-q"></i>',
  agenda: '<i class="tp-a"></i><i class="tp-a"></i><i class="tp-a"></i>',
  closing: '<i class="tp-t"></i>',
  photo: '<i class="tp-ph"></i>',
  bars: '<i class="tp-bar" style="height:55%"></i><i class="tp-bar" style="height:88%"></i><i class="tp-bar" style="height:70%"></i>',
  donut: '<i class="tp-do"></i>',
  line: '<i class="tp-ln"><svg viewBox="0 0 100 40" preserveAspectRatio="none"><polyline points="4,34 30,18 55,26 80,8 96,14" fill="none" stroke="var(--a,#6c8cff)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/></svg></i>',
}[v] || '<i class="tp-b"></i>');
function blankForType(lay, dk) {
  const sl = blankSlide(dk);
  sl.lay = lay;
  const st = (arr) => { sl.st = arr.map(([v, l]) => ({ v, l })); while (sl.st.length < 5) sl.st.push({ v: '', l: '' }); };
  if (lay === 'title') { sl.t = T('عنوان العرض', 'Presentation title'); sl.s = T('عنوان فرعي يصف الفكرة باختصار', 'A short subtitle describing the idea'); }
  else if (lay === 'section') { sl.t = T('عنوان القسم', 'Section title'); }
  else if (lay === 'bullets') { sl.t = T('عنوان الشريحة', 'Slide title'); sl.bl = [T('نقطة أولى', 'First point'), T('نقطة ثانية', 'Second point'), T('نقطة ثالثة', 'Third point')]; }
  else if (lay === 'split') { sl.t = T('عنوان الشريحة', 'Slide title'); sl.b = T('اكتب هنا نص الشريحة الذي تريد عرضه بجانب الصورة.', 'Write the slide text you want to show beside the image here.'); sl.img = POOL[3]; }
  else if (lay === 'stats') { sl.t = T('أرقام مهمة', 'Key numbers'); st([['120+', T('عميل', 'Clients')], ['95%', T('رضا العملاء', 'Satisfaction')], ['24/7', T('دعم متواصل', 'Support')]]); }
  else if (lay === 'bars') { sl.t = T('المبيعات الشهرية', 'Monthly sales'); st([['40', T('يناير', 'Jan')], ['65', T('فبراير', 'Feb')], ['52', T('مارس', 'Mar')], ['80', T('أبريل', 'Apr')]]); }
  else if (lay === 'donut') { sl.t = T('توزيع القنوات', 'Channel mix'); st([['45', T('المتجر الإلكتروني', 'Online store')], ['30', T('الفروع', 'Branches')], ['25', T('الشركات', 'B2B')]]); }
  else if (lay === 'line') { sl.t = T('النمو عبر الأشهر', 'Growth over months'); st([['20', T('يناير', 'Jan')], ['38', T('فبراير', 'Feb')], ['31', T('مارس', 'Mar')], ['55', T('أبريل', 'Apr')], ['72', T('مايو', 'May')]]); }
  else if (lay === 'quote') { sl.t = T('اكتب الاقتباس هنا', 'Write the quote here'); sl.s = T('— صاحب الاقتباس', '— Quote author'); }
  else if (lay === 'agenda') { sl.t = T('محاور العرض', 'Agenda'); sl.bl = [T('المحور الأول', 'First'), T('المحور الثاني', 'Second'), T('المحور الثالث', 'Third'), T('المحور الرابع', 'Fourth')]; }
  else if (lay === 'photo') { sl.t = T('عنوان الصورة', 'Photo title'); sl.s = T('نص قصير يظهر فوق الصورة', 'Short text over the photo'); sl.img = POOL[5]; }
  else if (lay === 'closing') { sl.t = T('شكرًا لكم', 'Thank you'); sl.s = T('يسعدنا الإجابة عن أسئلتكم', 'We are happy to take your questions'); }
  return sl;
}

/* ---------- actions ---------- */
const actions = {
  presTpl: () => { Sstate.mode = 'gallery'; render(); },
  presNew: () => { newDeck(T('عرض جديد', 'New presentation'), 0, [blankSlide({ defDur: 6 })]); },
  presUse: (id) => {
    const tpl = TEMPLATES.find((t) => t.id === id); if (!tpl) return;
    const dk = newDeck(tplName(tpl), tpl.th, tplSlides(tpl));
    toast(T('تم إنشاء العرض من القالب', 'Deck created from template'));
    return dk.id;
  },
  presOpen: (id) => { Sstate.deckId = id; Sstate.idx = 0; Sstate.mode = 'editor'; render(); },
  presDelDeck: (id) => {
    const target = id || Sstate.deckId; const d = decks().find((x) => x.id === target); if (!d) return;
    confirmBox(T('حذف هذا العرض نهائيًا؟', 'Delete this presentation permanently?'), () => {
      const i = decks().indexOf(d); if (i >= 0) decks().splice(i, 1);
      Sstate.deckId = null; Sstate.mode = 'gallery'; save(); render();
    });
  },
  slideAdd: () => {
    const dk = deck(); if (!dk) return;
    if (dk.slides.length >= 60) return toast(T('الحد الأقصى ٦٠ شريحة', 'Maximum 60 slides'), true);
    modal(T('اختر نوع الشريحة الجديدة', 'Choose the new slide type'), `<div class="pres-typegrid wide">${LAYOUTS().map(([v, t]) => `<button type="button" class="pres-typecard" data-a="presAddType" data-id="${v}"><span class="pres-tp tp-${v}">${tpGlyph(v)}</span><b>${esc(t)}</b></button>`).join('')}</div><p class="wide muted">${T('بعد الإضافة يمكنك تغيير كل شيء من محرر الشريحة على اليمين.', 'After adding, you can change everything from the slide editor.')}</p>`, null);
  },
  presAddType: (id) => {
    const dk = deck(); if (!dk) return;
    if (dk.slides.length >= 60) return toast(T('الحد الأقصى ٦٠ شريحة', 'Maximum 60 slides'), true);
    dk.slides.splice(Sstate.idx + 1, 0, blankForType(id, dk)); Sstate.idx++;
    closeModal(); save(); render();
  },
  presResetPos: () => { const sl = curSlide(); if (!sl) return; sl.pos = {}; paintStage(); queueSave(); toast(T('أعيدت مواضع عناصر الشريحة', 'Slide element positions reset')); },
  slideDup: () => {
    const dk = deck(); const sl = curSlide(); if (!dk || !sl) return;
    if (dk.slides.length >= 60) return toast(T('الحد الأقصى ٦٠ شريحة', 'Maximum 60 slides'), true);
    const copy = cleanSlide(JSON.parse(JSON.stringify(sl))); copy.id = uid();
    dk.slides.splice(Sstate.idx + 1, 0, copy); Sstate.idx++; save(); render();
  },
  slideDel: () => {
    const dk = deck(); if (!dk || dk.slides.length <= 1) return toast(T('يجب بقاء شريحة واحدة على الأقل', 'At least one slide must remain'), true);
    confirmBox(T('حذف الشريحة الحالية؟', 'Delete the current slide?'), () => {
      dk.slides.splice(Sstate.idx, 1); Sstate.idx = Math.max(0, Sstate.idx - 1); save(); render();
    });
  },
  slideUp: () => { const dk = deck(); if (!dk || Sstate.idx <= 0) return; [dk.slides[Sstate.idx - 1], dk.slides[Sstate.idx]] = [dk.slides[Sstate.idx], dk.slides[Sstate.idx - 1]]; Sstate.idx--; save(); render(); },
  slideDown: () => { const dk = deck(); if (!dk || Sstate.idx >= dk.slides.length - 1) return; [dk.slides[Sstate.idx + 1], dk.slides[Sstate.idx]] = [dk.slides[Sstate.idx], dk.slides[Sstate.idx + 1]]; Sstate.idx++; save(); render(); },
  presPlay: () => startPlayer(),
  presStop: () => stopPlayer(),
  presExport: () => {
    const dk = deck(); if (!dk) return;
    const blob = new Blob([JSON.stringify(cleanDeck(dk), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'presentation-' + dk.id.slice(0, 8) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  presPdf: () => {
    const dk = deck(); if (!dk) return;
    const pages = dk.slides.map((sl) => '<div class="pres-page">' + slideHTML(sl, dk) + '</div>').join('');
    const w = window.open('', '_blank'); if (!w) return toast(T('فعّل النوافذ المنبثقة لتصدير PDF', 'Allow pop-ups to export PDF'), true);
    let css = '';
    try { for (const sh of document.styleSheets) { try { css += [...sh.cssRules].map((r) => r.cssText).join('\n'); } catch (e) {} } } catch (e) {}
    try{w.opener=null}catch(e){}w.document.write('<!doctype html><html dir="' + ((typeof getLang === 'function' ? getLang() : 'ar') === 'ar' ? 'rtl' : 'ltr') + '"><head><meta charset="utf-8"><title>' + esc(dk.name) + '</title><style>' + css + 'body{background:#fff;margin:0}.pres-page{page-break-after:always;width:100%;height:97vh;overflow:hidden}.pres-page:last-child{page-break-after:auto}</style></head><body>' + pages + '</body></html>');
    w.document.close(); w.focus();
    setTimeout(() => { try { w.print(); } catch (e) {} }, 700);
  },
  presShare: async () => {
    const dk = deck(); if (!dk) return;
    const payload = { v: 1, name: dk.name, th: dk.th, tr: dk.tr, fn: dk.fn, slides: dk.slides };
    let code = '';
    try { code = btoa(unescape(encodeURIComponent(JSON.stringify(payload)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } catch (e) {}
    if (!code || code.length > 24000) return toast(T('العرض كبير جداً على رابط مشاركة — صدّر JSON بدلاً من ذلك', 'Deck too large for a share link — export JSON instead'), true);
    const url = location.origin + location.pathname.replace(/[^/]*$/, '') + '#share=' + code;
    try { await navigator.clipboard.writeText(url); toast(T('تم نسخ رابط مشاركة العرض', 'Presentation share link copied')); }
    catch (e) { try { window.prompt(T('رابط المشاركة', 'Share link'), url); } catch (_) {} }
  },
  presFit: (id, el) => {
    const dk = deck(); if (!dk) return;
    const inp = document.querySelector('[data-pf-deck="target"]');
    const target = clampNum(inp?.value, 5, 7200, 0);
    if (!target) return toast(T('أدخل المدة المستهدفة بالثواني', 'Enter the target duration in seconds'), true);
    const cur = totalDur(dk); if (!cur) return;
    const k = target / cur;
    dk.slides.forEach((s) => { s.dur = Math.max(1, Math.round((Number(s.dur) || 6) * k * 2) / 2); });
    save(); render();
    toast(T('تم ضبط المدد على الهدف', 'Durations fitted to target'));
  },
  presCat: (id) => { Sstate.cat = id; paintGallery(); },
  presImg: (id) => { const sl = curSlide(); if (!sl) return; sl.img = id || ''; paintStage(); paintInsp(); queueSave(); },
};

/* ---------- editor events (bound once in mount) ---------- */
function applyField(name, val) {
  const dk = deck(); const sl = curSlide(); if (!dk || !sl) return;
  if (/^st[vl][0-4]$/.test(name)) {
    const i = Number(name[3]); const key = name[2] === 'v' ? 'v' : 'l';
    sl.st = sl.st || [{ v: '', l: '' }, { v: '', l: '' }, { v: '', l: '' }, { v: '', l: '' }, { v: '', l: '' }];
    while (sl.st.length < 5) sl.st.push({ v: '', l: '' });
    sl.st[i][key] = String(val).slice(0, key === 'v' ? 40 : 80);
  } else if (name === 'bl') {
    sl.bl = String(val).split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 14);
  } else if (name === 'dur' || name === 'durNum') {
    sl.dur = clampNum(val, 1, 600, 6);
    const r = document.querySelector('[data-pf="dur"]'); if (r && name !== 'dur') r.value = Math.min(120, sl.dur);
    const n = document.querySelector('[data-pf="durNum"]'); if (n && name !== 'durNum') n.value = sl.dur;
    const dv = document.getElementById('presDurVal'); if (dv) dv.textContent = sl.dur;
    paintTl();
  } else if (name === 'fs') {
    sl.fs = clampNum(val, 0.6, 1.8, 1);
    const fv = document.getElementById('presFsVal'); if (fv) fv.textContent = sl.fs.toFixed(2);
  } else if (name === 'ac') {
    sl.ac = /^#[0-9a-f]{6}$/i.test(val) ? val : '';
  } else if (['t', 's', 'b', 'n'].includes(name)) {
    sl[name] = String(val).slice(0, name === 'b' || name === 'n' ? 1500 : 300);
  }
  paintStage(); queueSave();
}
function mountShareView(app, code) {
  let dk = null;
  try {
    const json = decodeURIComponent(escape(atob(code.replace(/-/g, '+').replace(/_/g, '/'))));
    dk = JSON.parse(json);
  } catch (e) { dk = null; }
  if (!dk || !Array.isArray(dk.slides) || !dk.slides.length) { app.innerHTML = '<div class="panel"><p>' + esc(T('رابط مشاركة غير صالح', 'Invalid share link')) + '</p></div>'; return; }
  let idx = 0;
  const render = () => {
    app.innerHTML = '<div class="pres-shareview"><div class="panel" style="display:flex;gap:.6rem;align-items:center"><b>' + esc(dk.name || '') + '</b><span class="muted">' + (idx + 1) + ' / ' + dk.slides.length + '</span><span style="flex:1"></span><span class="muted">XAMİY</span></div><div style="margin:.8rem 0">' + slideHTML(dk.slides[idx], dk) + '</div><div class="actions center"><button class="chipbtn" id="psvPrev"' + (idx === 0 ? ' disabled' : '') + '>' + esc(T('السابق', 'Previous')) + '</button><button class="chipbtn" id="psvNext"' + (idx === dk.slides.length - 1 ? ' disabled' : '') + '>' + esc(T('التالي', 'Next')) + '</button></div></div>';
    const p = app.querySelector('#psvPrev'), n = app.querySelector('#psvNext');
    if (p) p.addEventListener('click', () => { idx = Math.max(0, idx - 1); render(); });
    if (n) n.addEventListener('click', () => { idx = Math.min(dk.slides.length - 1, idx + 1); render(); });
  };
  render();
}
function mount(app) {
  try { const h = location.hash || ''; if (h.indexOf('#share=') === 0) { mountShareView(app, h.slice(7)); return; } } catch (e) {}
  if (!app || app._presBound) return;
  app._presBound = true;
  app.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches('[data-pres-q]')) { Sstate.q = t.value; paintGallery(); return; }
    if (t.matches('[data-pf]')) { applyField(t.dataset.pf, t.value); return; }
    if (t.matches('[data-pf-deck]')) {
      const dk = deck(); if (!dk) return;
      const k = t.dataset.pfDeck;
      if (k === 'name') dk.name = String(t.value).slice(0, 120);
      else if (k === 'defDur') dk.defDur = clampNum(t.value, 1, 120, 6);
      queueSave();
    }
  });
  app.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-pres-upload]')) {
      const f = t.files && t.files[0]; t.value = '';
      const sl0 = curSlide();
      if (f && sl0) {
        const url = URL.createObjectURL(f);
        const im = new Image();
        im.onload = () => {
          let out = '';
          for (const [mw, q] of [[1280, .82], [1000, .7], [800, .6]]) {
            const sc = Math.min(1, mw / Math.max(1, im.naturalWidth));
            const cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(im.naturalWidth * sc)); cv.height = Math.max(1, Math.round(im.naturalHeight * sc));
            cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
            out = cv.toDataURL('image/jpeg', q);
            if (out.length <= 450000) break;
          }
          URL.revokeObjectURL(url);
          if (!out || out.length > 450000) return toast(T('الصورة كبيرة جدًا بعد الضغط', 'Image too large after compression'), true);
          sl0.img = out; paintStage(); paintInsp(); queueSave();
        };
        im.onerror = () => { URL.revokeObjectURL(url); toast(T('تعذر قراءة الصورة', 'Could not read image'), true); };
        im.src = url;
      }
      return;
    }
    if (t.matches('[data-pfs]')) {
      const sl = curSlide(); const dk = deck(); if (!sl || !dk) return;
      const k = t.dataset.pfs;
      if (k === 'lay') { sl.lay = t.value; paintInsp(); }
      else if (k === 'th') sl.th = clampNum(t.value, -1, THEMES.length - 1, -1);
      else if (k === 'bg2') sl.bg2 = t.value;
      else if (k === 'al') sl.al = t.value;
      else if (k === 'tr') sl.tr = t.value;
      else if (k === 'cs') sl.cs = t.value;
      else if (k === 'fn') sl.fn = t.value;
      paintStage(); queueSave();
    }
    if (t.matches('[data-pfs-deck]')) {
      const dk = deck(); if (!dk) return;
      if (t.dataset.pfsDeck === 'th') { dk.th = clampNum(t.value, 0, THEMES.length - 1, 0); }
      else if (t.dataset.pfsDeck === 'tr') { dk.tr = t.value; }
      else if (t.dataset.pfsDeck === 'fn') { dk.fn = t.value; }
      paintStage(); queueSave();
    }
  });
  app.addEventListener('click', (e) => {
    if (e.target.closest('[data-a]')) return;
    const clip = e.target.closest('[data-pres-clip]');
    if (clip) selectSlide(Number(clip.dataset.presClip));
  });
  app.addEventListener('dragstart', (e) => {
    const clip = e.target.closest?.('[data-pres-clip]');
    if (clip) { Sstate.dragFrom = Number(clip.dataset.presClip); try { e.dataTransfer.effectAllowed = 'move'; } catch (err) {} }
  });
  app.addEventListener('dragover', (e) => {
    const tl = e.target.closest?.('#presTl'); if (!tl || Sstate.dragFrom < 0) return;
    e.preventDefault();
    const over = e.target.closest?.('[data-pres-clip]');
    document.querySelectorAll('.pres-clip.dropbefore').forEach((x) => x.classList.remove('dropbefore'));
    if (over) over.classList.add('dropbefore');
  });
  app.addEventListener('drop', (e) => {
    const tl = e.target.closest?.('#presTl'); if (!tl || Sstate.dragFrom < 0) return;
    e.preventDefault();
    const dk = deck(); if (!dk) return;
    const over = e.target.closest?.('[data-pres-clip]');
    const to = over ? Number(over.dataset.presClip) : dk.slides.length - 1;
    const from = Sstate.dragFrom;
    if (from !== to && from >= 0 && from < dk.slides.length) {
      const [moved] = dk.slides.splice(from, 1);
      dk.slides.splice(Math.max(0, Math.min(to, dk.slides.length)), 0, moved);
      Sstate.idx = Math.max(0, Math.min(to, dk.slides.length - 1));
      save(); render();
    }
    Sstate.dragFrom = -1;
  });
  /* long-press drag: hold an element on the stage, then move it anywhere */
  const drag = { el: null, key: '', timer: null, sx: 0, sy: 0, bx: 0, by: 0, x: 0, y: 0, on: false };
  function dragMove(ev) {
    if (!drag.el) return;
    if (!drag.on) { if (Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) > 8) { clearTimeout(drag.timer); drag.timer = null; drag.el = null; } return; }
    const st = document.getElementById('presStage');
    const r = st ? st.getBoundingClientRect() : { width: 1000, height: 562 };
    drag.x = Math.round(Math.max(-48, Math.min(48, drag.bx + (ev.clientX - drag.sx) / Math.max(1, r.width) * 100)));
    drag.y = Math.round(Math.max(-48, Math.min(48, drag.by + (ev.clientY - drag.sy) / Math.max(1, r.height) * 100)));
    drag.el.style.position = 'relative'; drag.el.style.left = drag.x + '%'; drag.el.style.top = drag.y + '%';
  }
  function dragEnd(commit) {
    clearTimeout(drag.timer); drag.timer = null;
    document.removeEventListener('pointermove', dragMove);
    document.removeEventListener('pointerup', dragUp);
    document.removeEventListener('pointercancel', dragUp);
    if (drag.el) {
      drag.el.classList.remove('drag-on');
      if (commit && drag.on) {
        const sl = curSlide();
        if (sl) { sl.pos = sl.pos || {}; sl.pos[drag.key] = { x: drag.x, y: drag.y }; queueSave(); }
      }
      if (drag.on) paintStage();
    }
    drag.el = null; drag.on = false;
  }
  function dragUp() { dragEnd(true); }
  app.addEventListener('pointerdown', (e) => {
    dragEnd(false);
    const el = e.target.closest?.('#presStage [data-el]');
    if (!el) return;
    const sl = curSlide(); if (!sl) return;
    drag.el = el; drag.key = el.dataset.el; drag.sx = e.clientX; drag.sy = e.clientY;
    drag.bx = (sl.pos && sl.pos[drag.key]?.x) || 0; drag.by = (sl.pos && sl.pos[drag.key]?.y) || 0;
    drag.x = drag.bx; drag.y = drag.by; drag.on = false;
    drag.timer = setTimeout(() => {
      if (!drag.el || drag.el !== el) return;
      drag.on = true; el.classList.add('drag-on');
      try { el.setPointerCapture?.(e.pointerId); } catch (err) {}
      if (!Sstate.dragHinted) { Sstate.dragHinted = true; toast(T('اسحب العنصر لوضعه في أي مكان ثم اتركه — نقر مزدوج يعيده لمكانه', 'Drag it anywhere and release — double-click resets it')); }
    }, 320);
    document.addEventListener('pointermove', dragMove);
    document.addEventListener('pointerup', dragUp);
    document.addEventListener('pointercancel', dragUp);
  });
  app.addEventListener('dblclick', (e) => {
    const el = e.target.closest?.('#presStage [data-el]');
    if (!el) return;
    const sl = curSlide(); if (!sl || !sl.pos) return;
    delete sl.pos[el.dataset.el];
    paintStage(); queueSave();
  });
  app.addEventListener('contextmenu', (e) => { if (e.target.closest?.('#presStage [data-el]')) e.preventDefault(); });
  document.addEventListener('fullscreenchange', () => {
    if (Sstate.playing && !document.fullscreenElement && document.getElementById('presPlayOverlay')) stopPlayer();
  });
}

/* ---------- view ---------- */
function view() {
  if (!Sstate._loaded) { Sstate._loaded = true; loadPresState(); }
  if (!isOwner()) return pageHead(T('العروض التقديمية', 'Presentations')) + `<div class="panel">${T('هذه الشاشة للمالك فقط.', 'This screen is for the owner only.')}</div>`;
  savePresState();
  if (Sstate.mode === 'editor' && deck()) return pageHead(T('محرر العروض', 'Presentation editor'), T('حرّر النصوص والألوان والمدد، ثم اعرض بملء الشاشة.', 'Edit text, colors and timings, then present fullscreen.')) + editorHTML();
  return pageHead(T('العروض التقديمية', 'Presentations'), T('مئات القوالب الجاهزة: اختر قالبًا وابدأ التخصيص.', 'Hundreds of ready templates: pick one and start customizing.'),
    btn(I('plus', 17) + T('عرض جديد فارغ', 'New blank deck'), 'presNew', '', 'primary')) + galleryHTML();
}

return { view, actions, mount };
};
