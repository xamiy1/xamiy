# حماية فرع main — خطوات المالك (Batch D / obs 9)

> الحالة عند الفحص (22 ديسمبر 2026): لا توجد قواعد حماية على `main`، وواجهة GitHub البرمجية لا تملك صلاحية إدارية لتفعيلها من البيئة الآلية (HTTP 403). التفعيل التالي بيد مالك المستودع حصرًا.

## الخطوات (GitHub → Settings)

1. افتح https://github.com/xamiy1/xamiy/settings/rules
2. اضغط **New ruleset** ← اختر **New branch ruleset**.
3. الاسم: `protect-main`، و**Enforcement status**: Active.
4. في **Target branches**: اضغط **Add target** ← **Include by pattern** واكتب `main`.
5. فعّل القواعد التالية:
   - **Require a pull request before merging** (لا دمج مباشر إلى main).
   - **Require status checks to pass before merging** ← أضف فحص **`Workflow fuzzer`** (من سير عمل QA). ملاحظة: فحص Visual يعمل الآن على PRs أيضًا لكنه أبطأ؛ أضِفه فقط إن رغبت ببوابة بصرية كاملة.
   - **Block force pushes** (مدمج افتراضيًا في القواعد؛ تأكد من عدم تعطيله).
   - **Restrict deletions** إن ظهر خيارها.
6. **لا** تفعّل «Include administrators» في البداية حتى لا تُقفل على نفسك مسار الطوارئ، ثم راجعه لاحقًا إن رغبت.
7. اضغط **Create**.

## تحقق بعد التفعيل

- محاولة دمج PR بدون نجاح فحص `Workflow fuzzer` يجب أن تُحظر.
- الدفع المباشر إلى `main` يجب أن يُرفض من GitHub.

## التراجع

احذف قاعدة `protect-main` من نفس الصفحة (Rulesets ← اسم القاعدة ← Delete)؛ لا يؤثر ذلك بأي بيانات.
