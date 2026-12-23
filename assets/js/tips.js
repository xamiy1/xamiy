/* XAMİY rotating tips shown under "add" forms.
   Each sentence stays 0.5 s per word, fades, then another random one appears. */
(function () {
'use strict';
const PER_WORD = 500, FADE = 300;
const lines = (s) => (s || '').trim().split('\n').map((l) => l.split('|'));
const n = (v) => Math.round(v).toLocaleString('en-US');
let cache = null;
const yAr = (y) => (y === 1 ? 'سنة واحدة' : y === 2 ? 'سنتين' : y <= 10 ? y + ' سنوات' : y + ' سنة');
const yEn = (y) => y + (y === 1 ? ' year' : ' years');

/* Arithmetic facts computed here, so every number is exact for its stated assumptions. */
function computed() {
  const out = [], add = (ar, en) => out.push([ar, en]);
  [50, 100, 150, 200, 250, 300, 500, 750, 1000].forEach((m) => [1, 3, 5, 10, 20].forEach((y) =>
    add(`ادخار ${n(m)} شهرياً لمدة ${yAr(y)} يجمع ${n(m * 12 * y)} دون أي عائد.`, `Saving ${n(m)} monthly for ${yEn(y)} collects ${n(m * 12 * y)} with no return.`)));
  [100, 200, 500, 1000].forEach((m) => [4, 6, 8].forEach((r) => [5, 10, 20, 30].forEach((y) => {
    const i = r / 1200, v = n(m * (Math.pow(1 + i, y * 12) - 1) / i);
    add(`بافتراض عائد ${r}% سنوياً، ادخار ${n(m)} شهرياً ${yAr(y)} يبلغ نحو ${v}.`, `At an assumed ${r}% a year, ${n(m)} monthly for ${yEn(y)} reaches about ${v}.`);
  })));
  for (let r = 2; r <= 18; r++) add(`قاعدة 72: عند عائد ${r}% يتضاعف المبلغ خلال ${(72 / r).toFixed(1)} سنة تقريباً.`, `Rule of 72: at ${r}% money roughly doubles in ${(72 / r).toFixed(1)} years.`);
  for (let q = 1; q <= 40; q++) add(`مصروف يومي قدره ${q} يساوي ${n(q * 365)} في السنة.`, `A daily spend of ${q} equals ${n(q * 365)} a year.`);
  [2, 3, 5, 8, 10, 15, 20].forEach((i) => [3, 5, 10, 20].forEach((y) => {
    const v = n(1000 / Math.pow(1 + i / 100, y));
    add(`مع تضخم ${i}% سنوياً، تصبح قوة 1,000 بعد ${yAr(y)} نحو ${v}.`, `With ${i}% inflation, 1,000 buys about ${v} worth after ${yEn(y)}.`);
  }));
  [5000, 10000, 20000, 50000, 100000].forEach((p) => [5, 8, 12, 18].forEach((r) => [1, 3, 5].forEach((y) => {
    const i = r / 1200, pay = n(p * i / (1 - Math.pow(1 + i, -y * 12)));
    add(`قرض ${n(p)} بفائدة ${r}% لمدة ${yAr(y)} قسطه نحو ${pay} شهرياً.`, `A ${n(p)} loan at ${r}% over ${yEn(y)} costs about ${pay} monthly.`);
  })));
  for (let m = 10; m <= 200; m += 5) add(`إضافة ${m}% على التكلفة تعطي هامشاً قدره ${(m / (100 + m) * 100).toFixed(1)}% من سعر البيع.`, `A ${m}% markup equals a ${(m / (100 + m) * 100).toFixed(1)}% margin on price.`);
  [20, 30, 40, 50, 60].forEach((g) => [5, 10, 15].forEach((d) => {
    const more = Math.round(d / (g - d) * 100);
    add(`بهامش ${g}%، خصم ${d}% يحتاج مبيعات أكثر بنسبة ${more}% للحفاظ على الربح.`, `With a ${g}% margin, a ${d}% discount needs ${more}% more sales.`);
  }));
  [5, 7, 8, 10, 15, 18, 20].forEach((v) => [100, 500, 1000, 5000].forEach((p) =>
    add(`سعر ${n(p)} شامل ضريبة ${v}% يحتوي ضريبة قدرها ${(p * v / (100 + v)).toFixed(2)}.`, `A price of ${n(p)} including ${v}% tax contains ${(p * v / (100 + v)).toFixed(2)} tax.`)));
  for (let e = 500; e <= 10000; e += 500) add(`مصروف شهري ${n(e)} يقابله صندوق طوارئ من ${n(e * 3)} إلى ${n(e * 6)}.`, `Monthly spending of ${n(e)} suggests an emergency fund of ${n(e * 3)} to ${n(e * 6)}.`);
  [1000, 5000, 10000, 20000, 50000].forEach((f) => [[20, 12], [50, 30], [100, 60], [200, 150], [25, 10]].forEach(([p, c]) =>
    add(`تكاليف ثابتة ${n(f)} وسعر ${p} وكلفة وحدة ${c} تتطلب بيع ${n(Math.ceil(f / (p - c)))} وحدة للتعادل.`, `Fixed costs ${n(f)}, price ${p}, unit cost ${c}: break even at ${n(Math.ceil(f / (p - c)))} units.`)));
  for (let c = 1000; c <= 20000; c += 1000) add(`قاعدة 50/30/20 لدخل ${n(c)} تعني ادخار ${n(c * 0.2)} شهرياً.`, `The 50/30/20 rule on ${n(c)} income means saving ${n(c * 0.2)} monthly.`);
  for (let y = 2; y <= 30; y++) add(`اشتراك شهري قدره 15 يكلف ${n(15 * 12 * y)} خلال ${yAr(y)}.`, `A monthly subscription of 15 costs ${n(15 * 12 * y)} over ${yEn(y)}.`);
  for (let m = 10; m <= 500; m += 10) add(`ادخار ${n(m)} كل أسبوع يصبح ${n(m * 52)} خلال سنة.`, `Saving ${n(m)} every week becomes ${n(m * 52)} in a year.`);
  for (let q = 1; q <= 50; q++) add(`توفير ${q} يومياً يعني نحو ${n(q * 30)} في الشهر.`, `Saving ${q} a day means about ${n(q * 30)} a month.`);
  return out;
}

function all() {
  if (cache) return cache;
  const d = window.XTipsData || {};
  const tag = (kind, list) => list.map(([ar, en]) => ({ kind, ar, en }));
  const companies = [];
  lines(d.companies).forEach(([ar, en, year, fa, fe, pa, pe]) => {
    companies.push([`تعود بداية ${ar} إلى عام ${year} في ${pa}.`, `${en} dates back to ${year}, starting in ${pe}.`]);
    companies.push([`ارتبط تأسيس ${ar} عام ${year} باسم: ${fa}.`, `The ${year} founding of ${en} is linked to ${fe}.`]);
  });
  cache = [...tag('tool', lines(d.tools)), ...tag('tip', lines(d.tips)), ...tag('company', companies),
    ...tag('person', lines(d.people)), ...tag('number', computed())].filter((x) => x.ar && x.en);
  return cache;
}

// Weighted by kind, so the many computed examples do not crowd out the rest.
const WEIGHTS = [['tool', 0.3], ['tip', 0.3], ['company', 0.15], ['person', 0.05], ['number', 0.2]];
const bags = {};
function next() {
  let r = Math.random(), kind = WEIGHTS[0][0];
  for (const [k, w] of WEIGHTS) { kind = k; if ((r -= w) < 0) break; }
  if (!bags[kind]?.length) bags[kind] = all().filter((x) => x.kind === kind);
  const bag = bags[kind];
  return bag.splice(Math.floor(Math.random() * bag.length), 1)[0];
}

const duration = (text) => text.trim().split(/\s+/).length * PER_WORD;
const LABELS = {
  tool: ['عن أدوات الموقع', 'About the tools'], tip: ['نصيحة مالية', 'Money tip'], company: ['من تاريخ الشركات', 'Company history'],
  person: ['أعلام المال والأعمال', 'Business people'], number: ['بالأرقام', 'By the numbers']
};

/* Puts a tip box at the end of `host`; it stops by itself once the form is closed. */
function attach(host, lang) {
  if (!host || !window.XTipsData) return null;
  host.querySelector(':scope > .xtip')?.remove();
  const i = lang === 'en' ? 1 : 0;
  const box = document.createElement('aside');
  box.className = 'xtip';
  box.dir = i ? 'ltr' : 'rtl';
  box.innerHTML = '<b></b><p></p><small></small>';
  box.querySelector('small').textContent = i ? 'General information, not financial advice.' : 'معلومة عامة وليست نصيحة مالية.';
  host.appendChild(box);
  const gone = () => !box.isConnected || box.closest('[hidden]') || box.closest('dialog:not([open])');
  const show = () => {
    if (gone()) return box.remove();
    const item = next(), text = i ? item.en : item.ar;
    box.querySelector('b').textContent = LABELS[item.kind][i];
    box.querySelector('p').textContent = text;
    box.classList.remove('out');
    setTimeout(() => {
      if (gone()) return box.remove();
      box.classList.add('out');
      setTimeout(show, FADE);
    }, duration(text));
  };
  // Wait until the caller has made the form visible.
  setTimeout(show, 0);
  return box;
}

window.XTips = { all, attach, duration };
})();
