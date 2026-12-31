package com.xamiy.admin;

import java.util.HashMap;
import java.util.Map;

/** Tiny ar/en string table for the native admin app. */
public final class Strings {
    public static boolean en = false;

    private static final Map<String, String> AR = new HashMap<>();
    private static final Map<String, String> EN = new HashMap<>();

    private static void p(String k, String ar, String enVal) {
        AR.put(k, ar);
        EN.put(k, enVal);
    }

    static {
        p("appName", "XAMİY", "XAMİY");
        p("adminPanel", "لوحة الإدارة", "Admin Panel");
        p("support", "خدمة العملاء", "Customer Service");
        p("adminSection", "قسم الإدارة", "Admin Section");
        p("subsUsers", "الأكواد والاشتراكات", "Codes & Subscriptions");
        p("stats", "إحصائيات المستخدمين", "User Statistics");
        p("activeUsers", "المستخدمون النشطون", "Active Users");
        p("language", "اللغة", "Language");
        p("logout", "تسجيل الخروج", "Sign out");
        p("loginTitle", "تسجيل دخول الإدارة", "Admin sign in");
        p("loginDesc", "تطبيق مستقل لفريق دعم XAMİY. سجّل الدخول بحساب الأدمن المعتمد لعرض رسائل نموذج الموقع والرد عليها.", "Standalone app for the XAMİY support team. Sign in with the approved admin account.");
        p("email", "البريد الإلكتروني", "Email");
        p("password", "كلمة المرور", "Password");
        p("signIn", "دخول", "Sign in");
        p("signingIn", "جارٍ الدخول…", "Signing in…");
        p("loginFailed", "تعذّر تسجيل الدخول حاليًا. تحقق من الاتصال وحاول مجددًا.", "Sign-in is unavailable right now. Check your connection and try again.");
        p("invalidCredentials", "البريد أو كلمة المرور غير صحيحة.", "Incorrect email or password.");
        p("emailNotConfirmed", "البريد الإلكتروني غير مفعّل بعد.", "Email not confirmed yet.");
        p("unauthorized", "هذا الحساب ليس من إدارة الدعم المعتمدة.", "This account is not an approved support admin.");
        p("inboxTitle", "الرسائل الواردة", "Incoming messages");
        p("inboxDesc", "رسائل نموذج دعم الموقع. يُحفظ الرد هنا ويُرسل إلى بريد العميل.", "Messages from the website support form. Your reply is saved here and emailed to the customer.");
        p("all", "الكل", "All");
        p("open", "مفتوحة", "Open");
        p("answered", "تم الرد", "Answered");
        p("closed", "مغلقة", "Closed");
        p("searchPh", "ابحث بالاسم أو البريد أو نص الرسالة…", "Search by name, email or message…");
        p("refresh", "تحديث", "Refresh");
        p("loading", "جارٍ التحميل…", "Loading…");
        p("emptyTickets", "لا توجد رسائل دعم بعد.", "No support messages yet.");
        p("emptyFilter", "لا رسائل مطابقة للبحث أو الفئة الحالية.", "No messages match the current search or filter.");
        p("noConn", "تعذّر تحميل الرسائل. تحقق من الاتصال ثم حدّث الصفحة.", "Could not load messages. Check your connection, then refresh.");
        p("replyPh", "اكتب ردك للعميل…", "Write your reply to the customer…");
        p("sendReply", "إرسال الرد", "Send reply");
        p("sending", "جارٍ الإرسال…", "Sending…");
        p("closeTicket", "إغلاق التذكرة", "Close ticket");
        p("reopenTicket", "إعادة فتح", "Reopen");
        p("mailApp", "فتح في البريد", "Open in mail app");
        p("previousReply", "ردّك السابق", "Your previous reply");
        p("sentAt", "أُرسل الرد", "Reply emailed");
        p("replySent", "تم إرسال الرد إلى العميل بنجاح", "Reply sent to the customer");
        p("replySaved", "حُفظ الرد هنا، لكن تعذّر إرسال البريد", "Reply saved, but the email could not be sent");
        p("replyEmpty", "اكتب نص الرد أولاً", "Write the reply text first");
        p("saveFailed", "تعذّر حفظ العملية. تحقق من الاتصال وحاول مجددًا.", "Could not save. Check your connection and try again.");
        p("statusDone", "تم تحديث حالة التذكرة", "Ticket status updated");
        p("retentionNote", "تُحذف الرسائل الأقدم من أسبوع تلقائيًا ونهائيًا", "Messages older than a week are deleted automatically and permanently");
        p("subject_account", "الحساب والاشتراكات", "Account & subscriptions");
        p("subject_personal", "القسم الشخصي", "Personal section");
        p("subject_bp", "القسم المتقدم (Business Pro)", "Advanced section (Business Pro)");
        p("subject_tech", "مشكلة تقنية", "Technical issue");
        p("subject_other", "أخرى", "Other");
        p("subject_general", "عام", "General");
        p("subsTitle", "الأكواد والاشتراكات", "Codes & subscriptions");
        p("subsDesc", "ابحث عن مستخدم بالاسم أو البريد لمنحه أو إلغاء اشتراكه، وولّد أكواد الاسترداد للعملاء.", "Find a user by name or email to grant or remove Premium, and generate redeem codes.");
        p("userSearchPh", "الاسم أو البريد الإلكتروني…", "Name or email…");
        p("search", "بحث", "Search");
        p("usersIdle", "ابحث بالاسم أو البريد أو اضغط تحديث لعرض أحدث الحسابات.", "Search by name or email, or press Refresh for newest accounts.");
        p("usersEmpty", "لا حسابات مطابقة.", "No matching accounts.");
        p("usersNoConn", "تعذّر تحميل الحسابات. تحقق من الاتصال ثم حدّث الصفحة.", "Could not load accounts. Check your connection, then refresh.");
        p("subsForbidden", "صلاحية إدارة الاشتراكات غير مفعّلة بعد في قاعدة البيانات. شغّل supabase/admin_console.sql مرة واحدة من Supabase SQL Editor ثم حدّث الصفحة.", "Subscription permission is not enabled yet. Run supabase/admin_console.sql once from the Supabase SQL Editor, then refresh.");
        p("planUntil", "Premium حتى", "Premium until");
        p("freePlan", "مجاني", "Free");
        p("noExpiry", "بدون انتهاء", "No expiry");
        p("lockedBadge", "مقفل", "Locked");
        p("grant30", "+30 يوم", "+30 days");
        p("grant365", "+365 يوم", "+365 days");
        p("permanent", "دائم", "Permanent");
        p("makeFree", "إلغاء Premium", "Remove Premium");
        p("lockUser", "قفل", "Lock");
        p("unlockUser", "فتح", "Unlock");
        p("userSaved", "تم حفظ الاشتراك", "Subscription saved");
        p("codesTitle", "توليد أكواد الاسترداد", "Generate redeem codes");
        p("codePlan", "الخطة", "Plan");
        p("codeDays", "الأيام", "Days");
        p("codeCount", "العدد", "Count");
        p("genCodes", "توليد الأكواد", "Generate codes");
        p("codesGenerated", "تم توليد الأكواد بنجاح", "Codes generated");
        p("codesEmpty", "لا أكواد بعد.", "No codes yet.");
        p("codeUnused", "غير مستخدم", "Unused");
        p("codeUsed", "مستخدم", "Used");
        p("deleteCode", "حذف", "Delete");
        p("copyCode", "نسخ", "Copy");
        p("copied", "تم النسخ", "Copied");
        p("genFailed", "تعذّر توليد الأكواد. تحقق من الاتصال وصلاحية الأدمن.", "Could not generate codes. Check your connection and admin permission.");
        p("codeDeleted", "تم حذف الكود", "Code deleted");
        p("statsTitle", "إحصائيات المستخدمين", "User statistics");
        p("statsDesc", "نظرة سريعة على قاعدة المستخدمين وحالتهم الآن.", "A quick view of the user base right now.");
        p("totalUsers", "إجمالي المستخدمين", "Total users");
        p("premiumActive", "Premium نشط", "Active Premium");
        p("freeUsers", "مجاني", "Free");
        p("lockedUsers", "مقفل", "Locked");
        p("active7", "نشط آخر 7 أيام", "Active last 7 days");
        p("active30", "نشط آخر 30 يوم", "Active last 30 days");
        p("activeTitle", "المستخدمون النشطون", "Active users");
        p("activeDesc", "آخر نشاط خلال 7 أيام (حسب آخر تحديث للحساب)", "Active within the last 7 days (last account update)");
        p("lastActive", "آخر نشاط", "Last active");
        p("noActive", "لا مستخدمين نشطين حاليًا.", "No active users right now.");
        p("menuOpen", "فتح القائمة", "Open menu");
        p("members", "الأعضاء", "Members");
        p("membersDesc", "ابحث عن أي مستخدم بالاسم أو البريد لمنحه أو إلغاء اشتراكه أو قفله.", "Find any user by name or email to grant, remove or lock their account.");
        p("codesDesc", "ولّد أكواد استرداد للعملاء، ثم انسخ الكود أو أهدِه مباشرة لأي مستخدم.", "Generate redeem codes for customers, then copy a code or gift it directly to any user.");
        p("gift", "إهداء", "Gift");
        p("giftTo", "إهداء الكود إلى مستخدم", "Gift this code to a user");
        p("recipientSearchPh", "اسم المستخدم أو بريده الإلكتروني…", "Username or email…");
        p("giftedOk", "تم إهداء الكود وتفعيل الاشتراك بنجاح", "Code gifted and subscription activated");
        p("cancel", "إلغاء", "Cancel");
        p("filter", "تصفية", "Filter");
        p("fPremium", "بريميوم نشط", "Active Premium");
    }

    private Strings() {
    }

    public static String t(String key) {
        Map<String, String> m = en ? EN : AR;
        String v = m.get(key);
        if (v == null) v = EN.get(key);
        return v == null ? key : v;
    }
}
