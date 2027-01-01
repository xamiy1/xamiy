# حماية فرع main — الحالة والمرجع (Batch D / obs 9)

## الحالة الحالية (موثقة عبر GitHub API في 22 ديسمبر 2026)

القاعدة **منشأة ومفعّلة** على فرع `main`:

| الحقل | القيمة |
|---|---|
| الاسم | `protect-main` |
| المعرّف (id) | `31028821` |
| حالة الإنفاذ | `active` |
| الهدف | `refs/heads/main` |
| القواعد | منع الحذف، منع الدفع القسري، طلب Pull Request قبل الدمج، فحص حالة إلزامي |
| فحص الحالة المطلوب | `Workflow fuzzer` (integration_id ‏15368) |
| مراجعات مطلوبة | 0 (لا اشتراط اعتماد بشري؛ طرق الدمج المسموحة: merge/squash/rebase) |
| سياسة صارمة (فرع محدّث) | غير مفعّلة — لا يُشترط أن يكون الفرع محدّثًا قبل الدمج |

أُنشئت القاعدة يدويًا من إعدادات المستودع لأن واجهة GitHub البرمجية المتاحة للبيئة الآلية لا تملك صلاحية Administration (إنشاء القاعدة عبر API أعاد 403 ‏«Resource not accessible by integration» رغم نجاح القراءة).

## كيفية إنشائها (مرجع لإعادة الإنشاء عند الحاجة)

1. افتح https://github.com/xamiy1/xamiy/settings/rules
2. **New ruleset ← New branch ruleset**، الاسم: `protect-main`، حالة الإنفاذ: **Active**.
3. **Target branches:** أضف هدفًا بنمط `main`.
4. فعّل: **Restrict deletions**، **Block force pushes**، **Require a pull request before merging**.
5. فعّل **Require status checks to pass before merging** ثم أضف الفحص **`Workflow fuzzer`** من صندوق «Required status checks» بزر **Add checks** (انتبه: **Add tool** السفلي خاص بأدوات الفحص الأمني CodeQL ولا يُستخدم هنا).
6. **لا** تشترط نتائج Code scanning ما لم يكن CodeQL مفعّلًا في المستودع فعلًا (اشتراط أداة لا تعمل يجمّد الدمج).
7. اترك قائمة التجاوز (Bypass list) فارغة، ثم **Create**.

## التحقق

```bash
gh api repos/xamiy1/xamiy/rulesets            # listing: protect-main, active
gh api repos/xamiy1/xamiy/rulesets/<id>       # تفاصيل القواعد والفحوصات
```

## التراجع

احذف قاعدة `protect-main` من https://github.com/xamiy1/xamiy/settings/rules (اسم القاعدة ← Delete)؛ لا يؤثر الحذف بأي بيانات.
