package com.xamiy.admin;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Minimal Supabase client for the native admin app: email/password auth,
 * is_xamiy_admin gate, support tickets, profiles, redeem codes.
 * All callbacks are delivered on the main thread. Error strings are
 * machine codes mapped to localized text by the UI.
 */
public class ApiClient {
    static final String BASE = "https://xpjrqwyqmgphjrgbtaro.supabase.co";
    static final String ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhwanJxd3lxbWdwaGpyZ2J0YXJvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxNTU4MjMsImV4cCI6MjExMzczMTgyM30.BSEsqhQ2WQUypc-JWfN5SFZLmAcpvx1jVnlzHoAHxvQ";

    public interface Cb<T> {
        void ok(T v);
        void err(String code);
    }

    private static class Resp {
        int code;
        String body;
    }

    private final Context ctx;
    private final Handler main = new Handler(Looper.getMainLooper());
    private String access = "";
    private String refresh = "";
    private String email = "";
    private long expiresAt = 0;

    public ApiClient(Context context) {
        ctx = context.getApplicationContext();
        load();
    }

    private SharedPreferences sp() {
        return ctx.getSharedPreferences("admin_session", Context.MODE_PRIVATE);
    }

    private void load() {
        SharedPreferences p = sp();
        access = SecureTokenStore.decryptOrLegacy(p.getString("access", ""));
        refresh = SecureTokenStore.decryptOrLegacy(p.getString("refresh", ""));
        email = p.getString("email", "");
        expiresAt = p.getLong("exp", 0);
    }

    public boolean hasSession() {
        return !refresh.isEmpty();
    }

    public String getEmail() {
        return email;
    }

    private void saveSession(String acc, String ref, long exp, String em) {
        access = acc;
        if (!ref.isEmpty()) refresh = ref;
        expiresAt = exp;
        if (em != null && !em.isEmpty()) email = em;
        // Tokens encrypted at rest (Keystore AES-GCM, obs 39); the unified
        // credential store is admin_session — the alerts prefs file keeps
        // only non-secret config for the background worker.
        sp().edit()
                .putString("access", SecureTokenStore.encrypt(access))
                .putString("refresh", SecureTokenStore.encrypt(refresh))
                .putLong("exp", expiresAt)
                .putString("email", email)
                .apply();
        ctx.getSharedPreferences("xamiy_admin_alerts", Context.MODE_PRIVATE).edit()
                .putString("url", BASE)
                .putString("anon_key", ANON)
                .remove("refresh_token")
                .putString("email", email)
                .apply();
    }

    public void clearSession() {
        access = "";
        refresh = "";
        email = "";
        expiresAt = 0;
        sp().edit().clear().apply();
        ctx.getSharedPreferences("xamiy_admin_alerts", Context.MODE_PRIVATE).edit().clear().apply();
    }

    public void saveLang(String lang) {
        sp().edit().putString("lang", lang).apply();
        ctx.getSharedPreferences("xamiy_admin_alerts", Context.MODE_PRIVATE).edit()
                .putString("lang", lang).apply();
    }

    private void deliverOk(final Cb cb, final Object v) {
        main.post(new Runnable() {
            @Override
            public void run() {
                cb.ok(v);
            }
        });
    }

    private void deliverErr(final Cb cb, final String code) {
        main.post(new Runnable() {
            @Override
            public void run() {
                cb.err(code);
            }
        });
    }

    private Resp http(String method, String path, String jsonBody, String prefer, boolean withAuth) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(BASE + path).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setRequestProperty("apikey", ANON);
        if (withAuth && !access.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + access);
        if (prefer != null) c.setRequestProperty("Prefer", prefer);
        if (jsonBody != null) {
            c.setRequestProperty("Content-Type", "application/json");
            c.setDoOutput(true);
            OutputStream out = c.getOutputStream();
            out.write(jsonBody.getBytes(StandardCharsets.UTF_8));
            out.close();
        }
        int code = c.getResponseCode();
        InputStream in = code >= 200 && code < 400 ? c.getInputStream() : c.getErrorStream();
        Resp r = new Resp();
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

    private boolean refreshNow() {
        if (refresh.isEmpty()) return false;
        try {
            Resp r = http("POST", "/auth/v1/token?grant_type=refresh_token",
                    "{\"refresh_token\":" + JSONObject.quote(refresh) + "}", null, false);
            if (r.code == 400 || r.code == 401) {
                // Refresh token definitively rejected — drop the session
                // (obs 39) instead of retrying a dead credential forever.
                clearSession();
                return false;
            }
            if (r.code < 200 || r.code >= 300) return false;
            JSONObject o = new JSONObject(r.body);
            String acc = o.optString("access_token", "");
            if (acc.isEmpty()) return false;
            long exp = System.currentTimeMillis() + (long) o.optInt("expires_in", 3600) * 1000L;
            saveSession(acc, o.optString("refresh_token", ""), exp, null);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean ensureFresh() {
        if (access.isEmpty() || expiresAt - System.currentTimeMillis() < 30000) return refreshNow();
        return true;
    }

    private String serverMsg(String body) {
        try {
            JSONObject o = new JSONObject(body);
            String m = o.optString("error_description", "");
            if (m.isEmpty()) m = o.optString("message", "");
            if (m.isEmpty()) m = o.optString("error", "");
            if (m.isEmpty()) m = o.optString("msg", "");
            return m;
        } catch (Exception e) {
            return "";
        }
    }

    public void login(final String em, final String pw, final Cb<Boolean> cb) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String body = new JSONObject()
                            .put("email", em)
                            .put("password", pw)
                            .toString();
                    Resp r = http("POST", "/auth/v1/token?grant_type=password", body, null, false);
                    if (r.code < 200 || r.code >= 300) {
                        String m = serverMsg(r.body).toLowerCase(Locale.US);
                        if (m.contains("not confirmed") || m.contains("unconfirmed")) deliverErr(cb, "notconfirmed");
                        else if (m.contains("invalid") || m.contains("credential") || m.contains("password")) deliverErr(cb, "invalid");
                        else deliverErr(cb, "failed");
                        return;
                    }
                    JSONObject o = new JSONObject(r.body);
                    String acc = o.optString("access_token", "");
                    if (acc.isEmpty()) {
                        deliverErr(cb, "failed");
                        return;
                    }
                    long exp = System.currentTimeMillis() + (long) o.optInt("expires_in", 3600) * 1000L;
                    String userEmail = o.optJSONObject("user") != null ? o.optJSONObject("user").optString("email", em) : em;
                    saveSession(acc, o.optString("refresh_token", ""), exp, userEmail);
                    Boolean admin = verifyAdminSync();
                    if (admin == null) {
                        deliverErr(cb, "failed");
                        return;
                    }
                    if (!admin) {
                        clearSession();
                        deliverErr(cb, "unauthorized");
                        return;
                    }
                    deliverOk(cb, Boolean.TRUE);
                } catch (Exception e) {
                    deliverErr(cb, "failed");
                }
            }
        }).start();
    }

    private Boolean verifyAdminSync() {
        try {
            if (!ensureFresh()) return null;
            Resp r = http("POST", "/rest/v1/rpc/is_xamiy_admin", "{}", null, true);
            if (r.code == 401 || r.code == 403) return Boolean.FALSE;
            if (r.code < 200 || r.code >= 300) return null;
            return Boolean.valueOf("true".equals(r.body.trim()));
        } catch (Exception e) {
            return null;
        }
    }

    public void verifyAdmin(final Cb<Boolean> cb) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                Boolean v = verifyAdminSync();
                if (v == null) deliverErr(cb, "failed");
                else deliverOk(cb, v);
            }
        }).start();
    }

    public void logout(final Cb<Boolean> cb) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (!access.isEmpty()) http("POST", "/auth/v1/logout", "{}", null, true);
                } catch (Exception ignored) {
                }
                clearSession();
                AdminAlertWorker.cancel(ctx);
                deliverOk(cb, Boolean.TRUE);
            }
        }).start();
    }

    private void requestArray(final String path, final Cb<JSONArray> cb) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (!ensureFresh()) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    Resp r = http("GET", path, null, null, true);
                    if (r.code == 401 && refreshNow()) r = http("GET", path, null, null, true);
                    if (r.code == 401 || r.code == 403) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    if (r.code < 200 || r.code >= 300) {
                        deliverErr(cb, "failed");
                        return;
                    }
                    deliverOk(cb, new JSONArray(r.body));
                } catch (Exception e) {
                    deliverErr(cb, "failed");
                }
            }
        }).start();
    }

    private void requestPatchArray(final String path, final String body, final String prefer, final Cb<JSONArray> cb) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (!ensureFresh()) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    Resp r = http("PATCH", path, body, prefer, true);
                    if (r.code == 401 && refreshNow()) r = http("PATCH", path, body, prefer, true);
                    if (r.code == 401 || r.code == 403) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    if (r.code < 200 || r.code >= 300) {
                        deliverErr(cb, "failed");
                        return;
                    }
                    deliverOk(cb, new JSONArray(r.body.isEmpty() ? "[]" : r.body));
                } catch (Exception e) {
                    deliverErr(cb, "failed");
                }
            }
        }).start();
    }

    public void fetchTickets(Cb<JSONArray> cb) {
        requestArray("/rest/v1/support_tickets?select=*&order=created_at.desc&limit=100", cb);
    }

    /** 7-day retention: permanently delete tickets older than a week. */
    public void deleteOldTickets() {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (!ensureFresh()) return;
                    String cutoff = isoMinusDays(7);
                    String path = "/rest/v1/support_tickets?created_at=lt." + URLEncoder.encode(cutoff, "UTF-8");
                    http("DELETE", path, null, null, true);
                } catch (Exception ignored) {
                }
            }
        }).start();
    }

    public void patchTicketStatus(final String id, final String status, final Cb<Boolean> cb) {
        String body;
        try {
            body = new JSONObject().put("status", status).toString();
        } catch (Exception e) {
            deliverErr(cb, "failed");
            return;
        }
        requestPatchArray("/rest/v1/support_tickets?id=eq." + enc(id), body, "return=representation", new Cb<JSONArray>() {
            @Override
            public void ok(JSONArray v) {
                if (v.length() > 0) deliverOk(cb, Boolean.TRUE);
                else deliverErr(cb, "failed");
            }

            @Override
            public void err(String code) {
                deliverErr(cb, code);
            }
        });
    }

    public void replyTicket(final String id, final String reply, final Cb<Boolean> cb) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (!ensureFresh()) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    String body = new JSONObject()
                            .put("reply", reply.length() > 5000 ? reply.substring(0, 5000) : reply)
                            .put("status", "answered")
                            .put("replied_at", isoNow())
                            .toString();
                    Resp r = http("PATCH", "/rest/v1/support_tickets?id=eq." + enc(id), body, "return=representation", true);
                    if (r.code == 401 && refreshNow()) {
                        r = http("PATCH", "/rest/v1/support_tickets?id=eq." + enc(id), body, "return=representation", true);
                    }
                    if (r.code == 401 || r.code == 403) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    if (r.code < 200 || r.code >= 300 || r.body.isEmpty() || "[]".equals(r.body.trim())) {
                        deliverErr(cb, "failed");
                        return;
                    }
                    boolean emailed = false;
                    try {
                        Resp f = http("POST", "/functions/v1/support-reply",
                                new JSONObject().put("ticket_id", id).toString(), null, true);
                        if (f.code >= 200 && f.code < 300) {
                            emailed = new JSONObject(f.body).optBoolean("sent", false);
                        }
                    } catch (Exception ignored) {
                    }
                    deliverOk(cb, Boolean.valueOf(emailed));
                } catch (Exception e) {
                    deliverErr(cb, "failed");
                }
            }
        }).start();
    }

    public void fetchProfiles(final String query, Cb<JSONArray> cb) {
        String path = "/rest/v1/profiles?select=id,email,name,plan,pro_until,plan_since,locked,updated_at&order=updated_at.desc&limit=50";
        String q = query == null ? "" : query.trim().replaceAll("[%*(),]", " ").trim();
        if (!q.isEmpty()) {
            String or = "(email.ilike.*" + q + "*,name.ilike.*" + q + "*)";
            path += "&or=" + enc(or);
        }
        requestArray(path, cb);
    }

    public void fetchAllProfiles(Cb<JSONArray> cb) {
        requestArray("/rest/v1/profiles?select=id,email,name,plan,pro_until,locked,updated_at&order=updated_at.desc&limit=1000", cb);
    }

    public void patchProfile(final String id, JSONObject payload, Cb<JSONArray> cb) {
        requestPatchArray("/rest/v1/profiles?id=eq." + enc(id), payload.toString(), "return=representation", cb);
    }

    public void fetchCodes(final Cb<JSONArray> cb) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (!ensureFresh()) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    Resp r = http("GET", "/rest/v1/redeem_codes?select=*&order=created_at.desc&limit=50", null, null, true);
                    if ((r.code < 200 || r.code >= 300) && r.code != 401 && r.code != 403) {
                        r = http("GET", "/rest/v1/redeem_codes?select=*&limit=50", null, null, true);
                    }
                    if (r.code == 401 || r.code == 403) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    if (r.code < 200 || r.code >= 300) {
                        deliverErr(cb, "failed");
                        return;
                    }
                    deliverOk(cb, new JSONArray(r.body));
                } catch (Exception e) {
                    deliverErr(cb, "failed");
                }
            }
        }).start();
    }

    public void createCodes(final JSONArray rows, final Cb<JSONArray> cb) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (!ensureFresh()) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    Resp r = http("POST", "/rest/v1/redeem_codes", rows.toString(), "return=representation", true);
                    if (r.code == 401 && refreshNow()) {
                        r = http("POST", "/rest/v1/redeem_codes", rows.toString(), "return=representation", true);
                    }
                    if (r.code == 401 || r.code == 403) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    if (r.code < 200 || r.code >= 300) {
                        deliverErr(cb, "failed");
                        return;
                    }
                    deliverOk(cb, new JSONArray(r.body.isEmpty() ? "[]" : r.body));
                } catch (Exception e) {
                    deliverErr(cb, "failed");
                }
            }
        }).start();
    }

    public void deleteCode(final String code, final Cb<Boolean> cb) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (!ensureFresh()) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    Resp r = http("DELETE", "/rest/v1/redeem_codes?code=eq." + enc(code), null, null, true);
                    if (r.code >= 200 && r.code < 300) deliverOk(cb, Boolean.TRUE);
                    else deliverErr(cb, r.code == 401 || r.code == 403 ? "forbidden" : "failed");
                } catch (Exception e) {
                    deliverErr(cb, "failed");
                }
            }
        }).start();
    }

    /** Mark a redeem code as used by a specific user (gift flow): used_by + used_at, same as redeem_code RPC. */
    public void markCodeUsed(final String code, final String userId, final Cb<Boolean> cb) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (!ensureFresh()) {
                        deliverErr(cb, "forbidden");
                        return;
                    }
                    String body = new JSONObject()
                            .put("used_by", userId)
                            .put("used_at", isoNow())
                            .toString();
                    Resp r = http("PATCH", "/rest/v1/redeem_codes?code=eq." + enc(code), body, "return=representation", true);
                    if (r.code == 401 && refreshNow()) {
                        r = http("PATCH", "/rest/v1/redeem_codes?code=eq." + enc(code), body, "return=representation", true);
                    }
                    if (r.code >= 200 && r.code < 300) deliverOk(cb, Boolean.TRUE);
                    else deliverErr(cb, r.code == 401 || r.code == 403 ? "forbidden" : "failed");
                } catch (Exception e) {
                    deliverErr(cb, "failed");
                }
            }
        }).start();
    }

    private String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8");
        } catch (Exception e) {
            return s;
        }
    }

    static String isoNow() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date());
    }

    static String isoMinusDays(int days) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(System.currentTimeMillis() - days * 24L * 3600L * 1000L));
    }
}
