# XAMİY Admin — تطبيق APK مستقل للإدارة

تطبيق أندرويد مستقل (Capacitor) يدير منه الأدمن وحده:

- **خدمة العملاء**: رسائل نموذج دعم الموقع — عرض، رد يُرسل لبريد العميل، إغلاق/إعادة فتح.
- **الاشتراكات**: بحث المستخدمين بالبريد، منح/إلغاء Premium (30/365 يوم أو دائم)، قفل الحساب، وتوليد أكواد الاسترداد وحذف غير المستخدم منها.

التطبيق منفصل تمامًا عن تطبيق المستخدمين (PWA) وعن صفحات الموقع العامة: لا توجد أي صفحة إدارة على الموقع، والدخول بحساب الأدمن `support@xamiy.com` فقط، مع تحقق إضافي من صلاحية `is_xamiy_admin()` في قاعدة البيانات قبل عرض أي بيانات.

## أول مرة: تفعيل صلاحيات الاشتراكات

شغّل ملف [`supabase/admin_console.sql`](../supabase/admin_console.sql) مرة واحدة في Supabase Dashboard → SQL Editor. آمن وقابل لإعادة التشغيل، ويضيف فقط سياسات قراءة/تحديث للأدمن على `profiles` و`redeem_codes`.

## بناء الـ APK

- **تلقائيًا**: كل push يمسّ `admin-app/` (أو تشغيل يدوي من تبويب Actions) يبني APK عبر GitHub Actions workflow ‏`Build Admin APK` — نزّله من Artifact باسم `xamiy-admin-apk` وثبّته على الهاتف (بناء Debug موقّع، قابل للتثبيت مباشرة).
- **محليًا**: ثبّت Node وAndroid Studio، ثم من هذا المجلد: `npm install && npx cap sync && cd android && ./gradlew assembleDebug` — يظهر الـ APK في `android/app/build/outputs/apk/debug/`.

واجهة التطبيق في `www/` (HTML/CSS/JS بحتة تتصل بـ Supabase مباشرة بمفتاح anon العام وجلسة الأدمن؛ الأمان الحقيقي في Row Level Security).
