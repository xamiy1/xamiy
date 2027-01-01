package com.xamiy.admin;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Background checker (runs every ~15 min via WorkManager, even when the app
 * is closed): refreshes the admin Supabase session, looks for support tickets
 * and customer profiles it has never seen, and posts a local notification
 * for the newest one of each kind. The first run only records the baseline
 * so existing tickets/customers do not alert.
 */
public class AdminAlertWorker extends Worker {

    static final String PREFS = "xamiy_admin_alerts";
    private static final String WORK_NAME = "xamiy-admin-alerts";
    private static final String CHANNEL_ID = "xamiy_admin_alerts";

    public static void schedule(Context ctx) {
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();
        PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(
                AdminAlertWorker.class, 15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .setInitialDelay(15, TimeUnit.SECONDS)
                .build();
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(
                WORK_NAME, ExistingPeriodicWorkPolicy.UPDATE, req);
    }

    public static void cancel(Context ctx) {
        try {
            WorkManager.getInstance(ctx).cancelUniqueWork(WORK_NAME);
        } catch (Exception ignored) {
        }
    }
    private static final int NOTIF_TICKET = 1001;
    private static final int NOTIF_CUSTOMER = 1002;
    private static final int MAX_SEEN = 250;

    public AdminAlertWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String base = trimSlash(p.getString("url", ""));
        String anon = p.getString("anon_key", "");
        // Unified encrypted credential store (obs 39); legacy alerts-plaintext
        // token is only a one-time migration fallback.
        SharedPreferences session = ctx.getSharedPreferences("admin_session", Context.MODE_PRIVATE);
        String refresh = SecureTokenStore.decryptOrLegacy(session.getString("refresh", ""));
        if (refresh.isEmpty()) refresh = p.getString("refresh_token", "");
        if (base.isEmpty() || anon.isEmpty() || refresh.isEmpty()) return Result.success();

        String token = refreshAccessToken(ctx, p, base, anon, refresh);
        if (token == null || token.isEmpty()) return Result.success();

        try {
            checkArray(ctx, p, base, anon, token,
                    "/rest/v1/support_tickets?select=id,name,email,subject,created_at&order=created_at.desc&limit=20",
                    "seen_tickets", "tickets_init", true);
        } catch (Exception ignored) {
        }
        try {
            checkArray(ctx, p, base, anon, token,
                    "/rest/v1/profiles?select=id,email,updated_at&order=updated_at.desc&limit=20",
                    "seen_profiles", "profiles_init", false);
        } catch (Exception ignored) {
        }
        return Result.success();
    }

    private void checkArray(Context ctx, SharedPreferences p, String base, String anon, String token,
                            String path, String seenKey, String initKey, boolean isTicket) throws Exception {
        JSONArray arr = getArray(base + path, anon, token);
        if (arr == null) return;
        LinkedHashSet<String> seen = loadSeen(p, seenKey);
        boolean initialized = p.getBoolean(initKey, false);
        JSONObject newestNew = null;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            String id = String.valueOf(o.opt("id"));
            if (id.isEmpty() || "null".equals(id)) continue;
            if (initialized && newestNew == null && !seen.contains(id)) newestNew = o;
            seen.add(id);
        }
        while (seen.size() > MAX_SEEN) {
            Iterator<String> it = seen.iterator();
            if (!it.hasNext()) break;
            it.next();
            it.remove();
        }
        saveSeen(p, seenKey, seen);
        if (!initialized) {
            p.edit().putBoolean(initKey, true).apply();
            return;
        }
        if (newestNew != null) {
            if (isTicket) notifyTicket(ctx, p, newestNew);
            else notifyCustomer(ctx, p, newestNew);
        }
    }

    private String refreshAccessToken(Context ctx, SharedPreferences alerts, String base, String anon, String refresh) {
        try {
            HttpResult r = http("POST", base + "/auth/v1/token?grant_type=refresh_token",
                    anon, null, "{\"refresh_token\":" + JSONObject.quote(refresh) + "}");
            if (r.code < 200 || r.code >= 300) return null;
            JSONObject o = new JSONObject(r.body);
            String access = o.optString("access_token", "");
            String newRefresh = o.optString("refresh_token", "");
            if (!newRefresh.isEmpty() && !newRefresh.equals(refresh)) {
                // Persist rotated token encrypted in the unified store and
                // purge any legacy plaintext copy from the alerts prefs.
                ctx.getSharedPreferences("admin_session", Context.MODE_PRIVATE).edit()
                        .putString("refresh", SecureTokenStore.encrypt(newRefresh)).apply();
                alerts.edit().remove("refresh_token").apply();
            }
            return access;
        } catch (Exception e) {
            return null;
        }
    }

    private JSONArray getArray(String fullUrl, String anon, String token) {
        try {
            HttpResult r = http("GET", fullUrl, anon, token, null);
            if (r.code < 200 || r.code >= 300) return null;
            return new JSONArray(r.body);
        } catch (Exception e) {
            return null;
        }
    }

    private static class HttpResult {
        int code;
        String body;
    }

    private HttpResult http(String method, String fullUrl, String anon, String token, String jsonBody) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(fullUrl).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setRequestProperty("apikey", anon);
        if (token != null && !token.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + token);
        if (jsonBody != null) {
            c.setRequestProperty("Content-Type", "application/json");
            c.setDoOutput(true);
            OutputStream out = c.getOutputStream();
            out.write(jsonBody.getBytes(StandardCharsets.UTF_8));
            out.close();
        }
        int code = c.getResponseCode();
        InputStream in = code >= 200 && code < 400 ? c.getInputStream() : c.getErrorStream();
        HttpResult r = new HttpResult();
        r.code = code;
        r.body = in == null ? "" : readAll(in);
        c.disconnect();
        return r;
    }

    private String readAll(InputStream in) throws Exception {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        int n;
        while ((n = in.read(chunk)) > 0) buf.write(chunk, 0, n);
        in.close();
        return new String(buf.toByteArray(), StandardCharsets.UTF_8);
    }

    private LinkedHashSet<String> loadSeen(SharedPreferences p, String key) {
        LinkedHashSet<String> set = new LinkedHashSet<>();
        try {
            JSONArray a = new JSONArray(p.getString(key, "[]"));
            for (int i = 0; i < a.length(); i++) set.add(String.valueOf(a.opt(i)));
        } catch (Exception ignored) {
        }
        return set;
    }

    private void saveSeen(SharedPreferences p, String key, LinkedHashSet<String> set) {
        List<String> list = new ArrayList<>(set);
        JSONArray a = new JSONArray(list);
        p.edit().putString(key, a.toString()).apply();
    }

    private boolean isEn(SharedPreferences p) {
        return "en".equals(p.getString("lang", "ar"));
    }

    private String subjectLabel(String code, boolean en) {
        if ("account".equals(code)) return en ? "Account & subscriptions" : "الحساب والاشتراكات";
        if ("personal".equals(code)) return en ? "Personal section" : "القسم الشخصي";
        if ("bp".equals(code)) return en ? "Advanced section (Business Pro)" : "القسم المتقدم (Business Pro)";
        if ("tech".equals(code)) return en ? "Technical issue" : "مشكلة تقنية";
        if ("other".equals(code)) return en ? "Other" : "أخرى";
        return en ? "General" : "عام";
    }

    private void notifyTicket(Context ctx, SharedPreferences p, JSONObject t) {
        boolean en = isEn(p);
        String who = t.optString("name", "").trim();
        if (who.isEmpty()) who = t.optString("email", "");
        String subject = subjectLabel(t.optString("subject", ""), en);
        String title = en ? "XAMİY Admin — Support" : "XAMİY Admin — خدمة العملاء";
        String body = en
                ? "New support message from " + who + " (" + subject + ")"
                : "رسالة دعم جديدة من " + who + " (" + subject + ")";
        notify(ctx, NOTIF_TICKET, title, body);
    }

    private void notifyCustomer(Context ctx, SharedPreferences p, JSONObject u) {
        boolean en = isEn(p);
        String email = u.optString("email", "");
        String title = en ? "XAMİY Admin — New customer" : "XAMİY Admin — عميل جديد";
        String body = en ? "New customer joined: " + email : "انضم عميل جديد: " + email;
        notify(ctx, NOTIF_CUSTOMER, title, body);
    }

    private void notify(Context ctx, int id, String title, String body) {
        NotificationManager mgr = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (mgr == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "XAMİY Admin alerts", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("New support messages and new customers");
            mgr.createNotificationChannel(ch);
        }
        Intent launch = new Intent(ctx, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, launch, piFlags);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(ctx, CHANNEL_ID)
                : new Notification.Builder(ctx);
        Notification n = b
                .setSmallIcon(R.drawable.ic_stat_admin)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build();
        mgr.notify(id, n);
    }

    private String trimSlash(String s) {
        if (s == null) return "";
        String out = s.trim();
        while (out.endsWith("/")) out = out.substring(0, out.length() - 1);
        return out;
    }
}
