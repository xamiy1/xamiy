# ربط XAMİY بـ Supabase — دليل إعداد مشروع جديد

> **آخر مراجعة:** 22 ديسمبر 2026 (على commit ‏`2f0af13` — بعد دفعات M/N/P/Q/R/S). هذا الدليل لمشروع Supabase **جديد فارغ**.
> المشروع الحي الحالي (`xpjrqwyqmgphjrgbtaro`) تم إعداده فعليًا وجاهز — لا تعيد تشغيل هذه الخطوات عليه.
> لا تضع أي مفتاح سري في المستودع؛ المفاتيح العامة (anon) فقط توضع في `assets/js/supabase-config.js` كما هو حالي اليوم.

الموقع يعمل محليًا بالكامل دون أي إعداد. عند إدخال بيانات مشروع Supabase تُفعَّل المزامنة السحابية: حسابات حقيقية (بريد مؤكد واستعادة كلمة مرور)، ونسخ سحابية لبيانات كل مستخدم على أجهزته، مع بقاء النسخة المحلية في المتصفح كذاكرة دون اتصال.

## ترتيب تشغيل ملفات SQL (إلزامي على مشروع جديد)

من لوحة المشروع: **SQL Editor ← New query**، والصق كل ملف ثم **Run**، بهذا الترتيب:

| # | الملف | ما ينشئه |
|---|---|---|
| 1 | `supabase/schema.sql` | الجداول الأساسية والدوال وRLS والسياسات والفهارس والمحفزات — يشمل دوال BP المُصلّبة (Batch A) ودوال العدّادات الذرية `otp_bump_attempt`/`ai_bump_usage` (Batch C). آمن لإعادة التشغيل (DROP-guarded للمحفزات والسياسات، IF NOT EXISTS للجداول). يشمل أيضًا نتائج دفعات F/G/I/J/M/N/P/Q/R/S — المرآة مطابقة للمشروع الحي وتتحقق منها بوابة سكيما PG16 في CI (تُطبَّق السلسلة مرتين + تأكيدات سلوكية للـRPCs) قبل أي دمج. |
| 2 | `supabase/support_tickets.sql` | جدول تذاكر الدعم + سياساته + قيود التحقق + محفز حد المعدل |
| 3 | `supabase/profiles_autocreate.sql` | دالة `handle_new_user` + محفز إنشاء ملف تعريف تلقائيًا عند التسجيل + تعبئة أولية |
| 4 | `supabase/admin_console.sql` | سياسات الأدمن على `profiles` و`redeem_codes` (تتطلب وجود صفوف في `xamiy_admins`) |
| 5 | `supabase/storage_receipts.sql` | bucket الإيصالات الخاص (`receipts`, **غير عام**) وسياسات المالك الأربع على ‏`storage.objects` — يجب تطبيقه قبل أي رفع إيصالات |

بعد الخطوة 4 أضف بريد المالك كمسؤول (مرة واحدة):

```sql
insert into public.xamiy_admins(email) values ('owner@example.com')
on conflict do nothing;
```

### ملفات لا تُشغَّل على مشروع جديد

- `supabase/bp_security_hardening.sql` و`supabase/batch_c_security.sql`: ترحيلات **الترقية** لمشروع قائم قبل الدفعتين A/C — التعريفات المُصلّبة موجودة أصلًا داخل `schema.sql` و`support_tickets.sql` أعلاه. تشغيلها على مشروع جديد غير ضروري (وهي idempotent غالبًا لكنها بلا فائدة).
- `supabase/bp_security_rollback.sql`: نسخة تاريخية للتراجع عن Batch A فقط — **لا تُشغَّل** إلا ضمن خطة استعادة معتمدة.
- ترحيلات `supabase/batch_*.sql` ‏(F، G، I، J، M، N) وملفات التراجع `*_rollback.sql`: مطبّقة أصلًا على المشروع الحي — **لا تُعاد** على مشروع قائم. عند ترقية مشروع قائم تُشغَّل ملفات الميغريشن بالترتيب الزمني **قبل** نشر أي Edge Function تعتمد عليها (مثال: ‏`password-reset-otp` v13 يحتاج `otp_source_bump` من دفعة N؛ و`send-push`/`email-report` تحتاج جداول/دوال دفعة J).

## إعدادات المصادقة

Dashboard ← **Authentication ← Providers ← Email**: أوقف **Confirm email** إن أردت تسجيل دخول فوري دون رسالة تأكيد، أو اتركه مفعّلًا وسيصل المستخدمون رابط تفعيل (الموقع يرشد مستخدميه لذلك). ملاحظة: البريد الافتراضي لدى Supabase محدود المعدل — عند نمو المستخدمين يلزم SMTP مخصص لرسائل التأكيد والاستعادة.

## المفاتيح العامة والدوال الحافة

1. انسخ من **Settings ← API**: ‏Project URL وanon public key، وضعهما في `assets/js/supabase-config.js`، ثم commit وpush كالمعتاد (يُنشر عبر GitHub Pages تلقائيًا).
2. الدوال الحافة موجودة في `supabase/functions/` (12 دالة: `api`, `assistant`, `bp-api`, `geo-info`, `invoice-og`, `password-reset-otp`, `reminders`, `admin-notify`, `send-push`, `shared-view`, `support-reply`, `email-report`) وتُنشر عبر أداة Supabase. المتغيرات البيئية التلقائية (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) متوفرة داخل الدوال.
3. متغيرات اختيارية/مطلوبة إضافية (تُضبط من لوحة Supabase ← Edge Functions ← Secrets، **دون كتابة قيمها هنا**):
   - `OTP_PEPPER` — سرّ بصمة رموز استعادة كلمة المرور (HMAC). **مطلوب**: بدونه ترفض الدالة إصدار رموز جديدة (التحقق من الرموز القديمة بالبصمة العادية يبقى حتى انتهائها).
   - `RESEND_API_KEY` (+ اختياري `MAIL_FROM`) — إرسال بريد الاستعادة والتقارير.
   - `OPENAI_API_KEY` (+ اختياري `AI_MODEL`) — المساعد الذكي؛ بدونه يجيب التطبيق محليًا.

## تحقق سريع بعد الإعداد

- الجداول العامة: 21 (`ai_usage, auth_throttle, bp_companies, bp_members, email_reports, email_sends, geo_cache, inbox_messages, otp_rate, password_reset_codes, profiles, push_subscriptions, redeem_codes, referrals, report_snapshots, shared_snapshots, support_tickets, sync_rows, user_data, workspace_members, xamiy_admins`) وRLS مفعّل عليها كلها.
- سجّل مستخدمًا جديدًا من الموقع: يجب أن يظهر صف في `profiles` فورًا (محفز `handle_new_user`).
- فعّل المزامنة السحابية من إعدادات التطبيق وتأكد من ظهور صفوف في `sync_rows`.
- بوابة السكيما في CI ‏(*Schema gate*) تطبّق سلسلة الملفات الأربع كاملة مرتين على PostgreSQL 16 فارغ ثم تأكيدات سلوكية — أي انحراف بين هذه الملفات والقاعدة الحية يُفشل الـPR قبل الدمج.
