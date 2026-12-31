package com.xamiy.admin;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.PluginMethod;

import java.util.concurrent.TimeUnit;

/**
 * Bridge between the admin web UI and the native background-alert worker.
 * The web UI mirrors its Supabase session (refresh token) here so
 * AdminAlertWorker can check for new support tickets / new customers
 * while the app is closed.
 */
@CapacitorPlugin(name = "AdminSession")
public class AdminSessionPlugin extends Plugin {

    static final String PREFS = "xamiy_admin_alerts";
    static final String WORK_NAME = "xamiy-admin-alerts";

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private void put(SharedPreferences.Editor e, String key, String value) {
        if (value != null) e.putString(key, value);
    }

    @PluginMethod
    public void saveSession(PluginCall call) {
        SharedPreferences.Editor e = prefs().edit();
        put(e, "url", call.getString("url"));
        put(e, "anon_key", call.getString("anonKey"));
        put(e, "refresh_token", call.getString("refreshToken"));
        put(e, "email", call.getString("email"));
        put(e, "lang", call.getString("lang"));
        e.apply();
        call.resolve();
    }

    @PluginMethod
    public void setLang(PluginCall call) {
        String lang = call.getString("lang");
        if (lang != null) prefs().edit().putString("lang", lang).apply();
        call.resolve();
    }

    @PluginMethod
    public void ensureAlertPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getActivity() != null) {
            if (getActivity().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                getActivity().requestPermissions(
                        new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7001);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void scheduleAlerts(PluginCall call) {
        schedule(getContext());
        call.resolve();
    }

    static void schedule(Context ctx) {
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

    static void cancel(Context ctx) {
        try {
            WorkManager.getInstance(ctx).cancelUniqueWork(WORK_NAME);
        } catch (Exception ignored) {
        }
    }

    @PluginMethod
    public void clearSession(PluginCall call) {
        prefs().edit().clear().apply();
        cancel(getContext());
        call.resolve();
    }
}
