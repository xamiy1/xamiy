package com.xamiy.admin;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.animation.DecelerateInterpolator;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ArrayAdapter;
import android.widget.Spinner;
import android.content.ClipData;
import android.content.ClipboardManager;
import java.security.SecureRandom;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.TimeZone;

/**
 * XAMİY Admin — fully native Android app (no WebView).
 * Immersive top bar + side drawer (Customer Service + expandable Admin
 * section), support inbox, subscriptions/codes, statistics, active users.
 */
public class MainActivity extends Activity {

    private ApiClient api;
    private FrameLayout root;
    private FrameLayout screenHost;
    private LinearLayout contentCol;
    private LinearLayout topBarView;
    private View menuBtn;
    private ValueAnimator drawerAnim;
    private int drawerToken = 0;
    private TextView screenTitleTv;
    private LinearLayout drawer;
    private View scrim;
    private LinearLayout drawerNav;
    private TextView drawerEmailTv;
    private boolean drawerOpen = false;
    private boolean loggedIn = false;
    private boolean adminExpanded = true;
    private String currentScreen = "login";

    // inbox state
    private JSONArray ticketsArr = new JSONArray();
    private String ticketFilter = "";
    private String ticketQuery = "";
    private TextView cntOpen, cntAnswered, cntClosed;
    private LinearLayout ticketsBox;
    private final HashMap<String, EditText> replyFields = new HashMap<>();
    private final HashSet<String> openTickets = new HashSet<>();
    private final ArrayList<Button> filterChips = new ArrayList<>();
    private final ArrayList<String> filterChipVals = new ArrayList<>();

    // manage state
    private JSONArray usersArr = new JSONArray();
    private JSONArray codesArr = new JSONArray();
    private EditText userSearchEt;
    private LinearLayout usersBox;
    private LinearLayout codesBox;
    private LinearLayout newCodesBox;
    private android.widget.Spinner planSpinner;
    private EditText daysEt;
    private EditText countEt;
    private Button genBtn;

    @Override
    protected void attachBaseContext(Context base) {
        SharedPreferences p = base.getSharedPreferences("admin_session", Context.MODE_PRIVATE);
        String lang = p.getString("lang", "ar");
        Locale loc = new Locale("en".equals(lang) ? "en" : "ar");
        Configuration cfg = new Configuration(base.getResources().getConfiguration());
        cfg.setLocale(loc);
        super.attachBaseContext(base.createConfigurationContext(cfg));
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        SharedPreferences p = getSharedPreferences("admin_session", Context.MODE_PRIVATE);
        Strings.en = "en".equals(p.getString("lang", "ar"));
        api = new ApiClient(this);
        buildRoot();
        hideSystemBars();
        if (api.hasSession()) {
            loggedIn = true;
            AdminAlertWorker.schedule(this);
            ensureNotifPermission();
            showInbox();
            api.verifyAdmin(new ApiClient.Cb<Boolean>() {
                @Override
                public void ok(Boolean v) {
                    if (!v) {
                        api.clearSession();
                        loggedIn = false;
                        showLogin();
                    }
                }

                @Override
                public void err(String code) {
                    // offline or transient: stay in inbox, load will surface errors
                }
            });
        } else {
            showLogin();
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @Override
    protected void onResume() {
        super.onResume();
        hideSystemBars();
    }

    private void hideSystemBars() {
        Window w = getWindow();
        w.setStatusBarColor(0xFF0E1D13);
        w.setNavigationBarColor(0xFF040605);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            w.getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    private void ensureNotifPermission() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 7001);
        }
    }

    // ---------- shell: top bar + content + drawer ----------

    private void buildRoot() {
        root = new FrameLayout(this);
        root.setBackgroundColor(Ui.BG);

        contentCol = new LinearLayout(this);
        contentCol.setOrientation(LinearLayout.VERTICAL);
        contentCol.setBackgroundColor(Ui.BG);

        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);
        topBar.setBackground(Ui.gradientBg(this, new int[]{0xFF0E1D13, 0xFF0A0F0B}));
        topBarView = topBar;
        topBar.setElevation(Ui.dp(this, 4));
        int padH = Ui.dp(this, 10);
        topBar.setPadding(padH, Ui.dp(this, 8), padH, Ui.dp(this, 8));

        menuBtn = Icons.create(this, Icons.MENU, Ui.TEXT, 44);
        menuBtn.setContentDescription(Strings.t("menuOpen"));
        menuBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openDrawer();
            }
        });

        LinearLayout titleBox = new LinearLayout(this);
        titleBox.setOrientation(LinearLayout.VERTICAL);
        TextView nameTv = Ui.text(this, "XAMİY", 19, Ui.TEXT, true);
        screenTitleTv = Ui.text(this, "", 12, Ui.MUTED, false);
        titleBox.addView(nameTv);
        titleBox.addView(screenTitleTv);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        titleLp.setMarginStart(Ui.dp(this, 6));

        topBar.addView(menuBtn);
        topBar.addView(titleBox, titleLp);

        View divider = new View(this);
        divider.setBackgroundColor(Ui.BORDER);
        divider.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(this, 1)));

        screenHost = new FrameLayout(this);
        screenHost.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));

        contentCol.addView(topBar);
        contentCol.addView(divider);
        contentCol.addView(screenHost);
        root.addView(contentCol, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        scrim = new View(this);
        scrim.setBackgroundColor(0xFF000000);
        scrim.setAlpha(0f);
        scrim.setVisibility(View.GONE);
        scrim.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                closeDrawer();
            }
        });
        root.addView(scrim, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        drawer = buildDrawer();
        FrameLayout.LayoutParams dlp = new FrameLayout.LayoutParams(
                Ui.dp(this, 292), ViewGroup.LayoutParams.MATCH_PARENT);
        dlp.gravity = Gravity.START;
        drawer.setLayoutParams(dlp);
        drawer.setTranslationX(hiddenOffset());
        drawer.setVisibility(View.GONE);
        root.addView(drawer);

        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                    if (insets.isVisible(WindowInsets.Type.ime())
                            && insets.isVisible(WindowInsets.Type.navigationBars())) {
                        hideSystemBars();
                    }
                    return insets;
                }
            });
        }
    }

    private LinearLayout buildDrawer() {
        LinearLayout d = new LinearLayout(this);
        d.setOrientation(LinearLayout.VERTICAL);
        d.setBackground(Ui.gradientBg(this, new int[]{0xFF0E1D13, 0xFF070B08}));
        d.setElevation(Ui.dp(this, 8));
        int p = Ui.dp(this, 18);
        d.setPadding(p, p, p, Ui.dp(this, 14));
        d.setOnTouchListener(new View.OnTouchListener() {
            @Override
            public boolean onTouch(View v, android.view.MotionEvent event) {
                return true;
            }
        });

        d.addView(Ui.text(this, "XAMİY", 24, Ui.GREEN2, true));
        d.addView(Ui.text(this, Strings.t("adminPanel"), 13, Ui.MUTED, false));
        drawerEmailTv = Ui.text(this, api.getEmail(), 13, Ui.TEXT, false);
        drawerEmailTv.setPadding(0, Ui.dp(this, 6), 0, 0);
        d.addView(drawerEmailTv);

        View div = new View(this);
        div.setBackgroundColor(Ui.BORDER);
        LinearLayout.LayoutParams divLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(this, 1));
        divLp.topMargin = Ui.dp(this, 14);
        divLp.bottomMargin = Ui.dp(this, 10);
        d.addView(div, divLp);

        drawerNav = new LinearLayout(this);
        drawerNav.setOrientation(LinearLayout.VERTICAL);
        d.addView(drawerNav);
        return d;
    }

    private void buildDrawerNav() {
        if (drawerNav == null) return;
        drawerNav.removeAllViews();
        if (drawerEmailTv != null) drawerEmailTv.setText(api.getEmail());

        drawerNav.addView(navItem(Icons.MAIL, Strings.t("support"), "inbox".equals(currentScreen), false,
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        closeDrawer();
                        showInbox();
                    }
                }));

        // Admin section with light expand/collapse arrow
        LinearLayout adminHead = navRowBase(false);
        View admIcon = Icons.create(this, Icons.SLIDERS, Ui.MUTED, 34);
        TextView admLabel = Ui.text(this, Strings.t("adminSection"), 16, Ui.TEXT, true);
        LinearLayout.LayoutParams grow = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        grow.setMarginStart(Ui.dp(this, 4));
        final Icons.IconView arrow = Icons.create(this, Icons.CHEVRON, Ui.MUTED, 20);
        arrow.setRotation(adminExpanded ? 0f : -90f);
        adminHead.addView(admIcon);
        adminHead.addView(admLabel, grow);
        adminHead.addView(arrow);
        final LinearLayout subBox = new LinearLayout(this);
        subBox.setOrientation(LinearLayout.VERTICAL);
        subBox.setPadding(Ui.dp(this, 22), 0, 0, 0);
        subBox.setVisibility(adminExpanded ? View.VISIBLE : View.GONE);
        subBox.addView(navItem(Icons.PERSON, Strings.t("members"), "members".equals(currentScreen), true,
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        closeDrawer();
                        showMembers();
                    }
                }));
        subBox.addView(navItem(Icons.BARCODE, Strings.t("codesTitle"), "codes".equals(currentScreen), true,
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        closeDrawer();
                        showCodes();
                    }
                }));
        subBox.addView(navItem(Icons.CHART, Strings.t("stats"), "stats".equals(currentScreen), true,
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        closeDrawer();
                        showStats();
                    }
                }));
        subBox.addView(navItem(Icons.PERSON, Strings.t("activeUsers"), "active".equals(currentScreen), true,
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        closeDrawer();
                        showActive();
                    }
                }));
        adminHead.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                adminExpanded = !adminExpanded;
                arrow.animate().rotation(adminExpanded ? 0f : -90f).setDuration(180).start();
                if (adminExpanded) expandView(subBox);
                else collapseView(subBox);
            }
        });
        drawerNav.addView(adminHead);
        drawerNav.addView(subBox);

        View spacer = new View(this);
        spacer.setLayoutParams(new LinearLayout.LayoutParams(1, 0, 1));
        drawerNav.addView(spacer);

        drawerNav.addView(navItem(Icons.GLOBE, Strings.en ? "العربية" : "English", false, false,
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        String nl = Strings.en ? "ar" : "en";
                        api.saveLang(nl);
                        recreate();
                    }
                }));
        LinearLayout logout = navItem(Icons.POWER, Strings.t("logout"), false, false,
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        doLogout();
                    }
                });
        drawerNav.addView(logout);
    }

    private LinearLayout navRowBase(boolean activeBg) {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        l.setMinimumHeight(Ui.dp(this, 52));
        l.setPadding(Ui.dp(this, 10), Ui.dp(this, 8), Ui.dp(this, 10), Ui.dp(this, 8));
        l.setBackground(Ui.rippleBg(this,
                activeBg ? Ui.bg(this, 0x1A1D9E57, 12, this) : Ui.bg(this, 0x00000000, 12, this),
                12, 0x261D9E57));
        return l;
    }

    private LinearLayout navItem(int iconType, String label, boolean active, boolean indent,
                                 View.OnClickListener click) {
        LinearLayout l = navRowBase(active);
        View ic = Icons.create(this, iconType, active ? Ui.GREEN2 : Ui.MUTED, 34);
        TextView lb = Ui.text(this, label, indent ? 15 : 16, active ? Ui.GREEN2 : Ui.TEXT, active);
        LinearLayout.LayoutParams grow = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        grow.setMarginStart(Ui.dp(this, 4));
        l.addView(ic);
        l.addView(lb, grow);
        l.setOnClickListener(click);
        return l;
    }

    private boolean isRtlLayout() {
        return getResources().getConfiguration().getLayoutDirection() == View.LAYOUT_DIRECTION_RTL;
    }

    private int hiddenOffset() {
        int w = Ui.dp(this, 292);
        return isRtlLayout() ? w : -w;
    }

    private void openDrawer() {
        if (!loggedIn || drawerOpen) return;
        buildDrawerNav();
        hideKeyboard();
        drawerOpen = true;
        final int token = ++drawerToken;
        if (drawerAnim != null) drawerAnim.cancel();
        final float hideX = hiddenOffset();
        final float shift = isRtlLayout() ? -Ui.dp(this, 44) : Ui.dp(this, 44);
        drawer.setVisibility(View.VISIBLE);
        scrim.setVisibility(View.VISIBLE);
        drawer.bringToFront();
        scrim.bringToFront();
        drawer.bringToFront();
        drawer.setTranslationX(hideX);
        contentCol.setTranslationX(0f);
        scrim.setAlpha(0f);
        drawerAnim = ValueAnimator.ofFloat(0f, 1f);
        drawerAnim.setDuration(280);
        drawerAnim.setInterpolator(new DecelerateInterpolator(1.4f));
        drawerAnim.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() {
            @Override
            public void onAnimationUpdate(ValueAnimator a) {
                float p = (Float) a.getAnimatedValue();
                drawer.setTranslationX(hideX * (1f - p));
                contentCol.setTranslationX(shift * p);
                scrim.setAlpha(0.6f * p);
            }
        });
        drawerAnim.addListener(new AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(Animator a) {
                if (token == drawerToken) {
                    drawer.setTranslationX(0f);
                    contentCol.setTranslationX(shift);
                    scrim.setAlpha(0.6f);
                }
            }
        });
        drawerAnim.start();
    }

    private void closeDrawer() {
        if (!drawerOpen) return;
        drawerOpen = false;
        final int token = ++drawerToken;
        if (drawerAnim != null) drawerAnim.cancel();
        final float fromX = drawer.getTranslationX();
        final float hideX = hiddenOffset();
        final float fromShift = contentCol.getTranslationX();
        final float fromAlpha = scrim.getAlpha();
        drawerAnim = ValueAnimator.ofFloat(0f, 1f);
        drawerAnim.setDuration(240);
        drawerAnim.setInterpolator(new DecelerateInterpolator(1.4f));
        drawerAnim.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() {
            @Override
            public void onAnimationUpdate(ValueAnimator a) {
                float p = (Float) a.getAnimatedValue();
                drawer.setTranslationX(fromX + (hideX - fromX) * p);
                contentCol.setTranslationX(fromShift * (1f - p));
                scrim.setAlpha(fromAlpha * (1f - p));
            }
        });
        drawerAnim.addListener(new AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(Animator a) {
                if (token == drawerToken) {
                    drawer.setVisibility(View.GONE);
                    scrim.setVisibility(View.GONE);
                    contentCol.setTranslationX(0f);
                }
            }
        });
        drawerAnim.start();
    }

    private void expandView(final View v) {
        v.setVisibility(View.VISIBLE);
        int parentW = screenHost.getWidth() > 0 ? screenHost.getWidth() : Ui.dp(this, 360);
        v.measure(View.MeasureSpec.makeMeasureSpec(parentW, View.MeasureSpec.AT_MOST),
                View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED));
        final int target = v.getMeasuredHeight();
        final ViewGroup.LayoutParams lp = v.getLayoutParams();
        if (lp == null) return;
        ValueAnimator a = ValueAnimator.ofInt(0, target);
        a.setDuration(250);
        a.setInterpolator(new DecelerateInterpolator(1.5f));
        a.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() {
            @Override
            public void onAnimationUpdate(ValueAnimator anim) {
                lp.height = (Integer) anim.getAnimatedValue();
                v.setLayoutParams(lp);
            }
        });
        a.addListener(new AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(Animator anim) {
                lp.height = ViewGroup.LayoutParams.WRAP_CONTENT;
                v.setLayoutParams(lp);
            }
        });
        a.start();
    }

    private void collapseView(final View v) {
        final int from = v.getHeight();
        final ViewGroup.LayoutParams lp = v.getLayoutParams();
        if (lp == null) return;
        ValueAnimator a = ValueAnimator.ofInt(from, 0);
        a.setDuration(220);
        a.setInterpolator(new DecelerateInterpolator(1.5f));
        a.addUpdateListener(new ValueAnimator.AnimatorUpdateListener() {
            @Override
            public void onAnimationUpdate(ValueAnimator anim) {
                lp.height = (Integer) anim.getAnimatedValue();
                v.setLayoutParams(lp);
            }
        });
        a.addListener(new AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(Animator anim) {
                lp.height = ViewGroup.LayoutParams.WRAP_CONTENT;
                v.setLayoutParams(lp);
                v.setVisibility(View.GONE);
            }
        });
        a.start();
    }

    private void showScreen(String name, View v, String titleKey) {
        currentScreen = name;
        screenHost.removeAllViews();
        v.setAlpha(0f);
        v.setTranslationY(Ui.dp(this, 10));
        v.setScaleX(0.985f);
        v.setScaleY(0.985f);
        screenHost.addView(v, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        v.animate().alpha(1f).translationY(0f).scaleX(1f).scaleY(1f).setDuration(260)
                .setInterpolator(new DecelerateInterpolator(1.4f)).start();
        screenTitleTv.setText(titleKey == null ? "" : Strings.t(titleKey));
        menuBtn.setVisibility(loggedIn ? View.VISIBLE : View.GONE);
        buildDrawerNav();
    }

    @Override
    public void onBackPressed() {
        if (drawerOpen) {
            closeDrawer();
            return;
        }
        if (loggedIn && !"inbox".equals(currentScreen)) {
            showInbox();
            return;
        }
        super.onBackPressed();
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_LONG).show();
    }

    private void localizeInput(EditText et, String lang) {
        if (Build.VERSION.SDK_INT >= 24 && et != null) {
            try {
                et.setTextLocales(android.os.LocaleList.forLanguageTags(lang));
            } catch (Exception ignored) {
            }
        }
    }

    private void hideKeyboard() {
        try {
            android.view.inputmethod.InputMethodManager imm =
                    (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            View f = getCurrentFocus();
            if (imm != null && f != null) imm.hideSoftInputFromWindow(f.getWindowToken(), 0);
        } catch (Exception ignored) {
        }
    }

    private void animateIn(View v, int index) {
        v.setAlpha(0f);
        v.setTranslationY(Ui.dp(this, 12));
        v.animate().alpha(1f).translationY(0f)
                .setStartDelay(Math.min(index, 10) * 45L)
                .setDuration(240)
                .setInterpolator(new DecelerateInterpolator(1.4f))
                .start();
    }

    private LinearLayout.LayoutParams avatarLp() {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(Ui.dp(this, 38), Ui.dp(this, 38));
        lp.setMarginEnd(Ui.dp(this, 10));
        return lp;
    }

    private TextView avatarView(String name) {
        String safe = name == null ? "" : name.trim();
        String letter = safe.isEmpty() ? "?" : safe.substring(0, 1).toUpperCase(Locale.getDefault());
        TextView t = Ui.text(this, letter, 16, Ui.WHITE, true);
        t.setGravity(Gravity.CENTER);
        int[] palette = {0xFF1D9E57, 0xFF2F7D4F, 0xFF0E7A5F, 0xFF3E9B6B, 0xFF256B6B, 0xFF57A05A};
        int color = palette[Math.abs(safe.hashCode()) % palette.length];
        android.graphics.drawable.GradientDrawable g = new android.graphics.drawable.GradientDrawable();
        g.setShape(android.graphics.drawable.GradientDrawable.OVAL);
        g.setColor(color);
        t.setBackground(g);
        return t;
    }

    // ---------- login ----------

    private void showLogin() {
        loggedIn = false;
        drawerOpen = false;
        if (drawer != null) drawer.setVisibility(View.GONE);
        if (contentCol != null) contentCol.setTranslationX(0f);
        if (scrim != null) scrim.setVisibility(View.GONE);
        showScreen("login", buildLogin(), "appName");
    }

    private View buildLogin() {
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(Ui.dp(this, 20), Ui.dp(this, 24), Ui.dp(this, 20), Ui.dp(this, 24));
        col.setBackground(Ui.gradientBg(this, new int[]{0xFF0C2013, Ui.BG, Ui.BG}));
        col.addView(Ui.gap(this, 20));
        FrameLayout logo = new FrameLayout(this);
        logo.setBackground(Ui.bg(this, Ui.GREEN, 20, this));
        logo.setElevation(Ui.dp(this, 6));
        LinearLayout.LayoutParams logoLp = new LinearLayout.LayoutParams(Ui.dp(this, 68), Ui.dp(this, 68));
        logoLp.gravity = Gravity.CENTER_HORIZONTAL;
        col.addView(logo, logoLp);
        Icons.IconView logoIcon = Icons.create(this, Icons.LOGOX, Ui.WHITE, 40);
        FrameLayout.LayoutParams liLp = new FrameLayout.LayoutParams(Ui.dp(this, 40), Ui.dp(this, 40));
        liLp.gravity = Gravity.CENTER;
        logo.addView(logoIcon, liLp);
        TextView brandTv = Ui.text(this, "XAMİY", 26, Ui.TEXT, true);
        brandTv.setGravity(Gravity.CENTER_HORIZONTAL);
        brandTv.setPadding(0, Ui.dp(this, 12), 0, 0);
        col.addView(brandTv, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        col.addView(Ui.gap(this, 18));

        LinearLayout card = Ui.card(this);
        card.addView(Ui.text(this, Strings.t("loginTitle"), 24, Ui.TEXT, true));
        TextView desc = Ui.text(this, Strings.t("loginDesc"), 14, Ui.MUTED, false);
        desc.setPadding(0, Ui.dp(this, 6), 0, 0);
        card.addView(desc);

        TextView emLbl = Ui.text(this, Strings.t("email"), 13, Ui.MUTED, true);
        emLbl.setPadding(0, Ui.dp(this, 16), 0, Ui.dp(this, 5));
        card.addView(emLbl);
        final EditText emailEt = Ui.input(this, "support@xamiy.com", false, false);
        emailEt.setText(api.getEmail().isEmpty() ? "support@xamiy.com" : api.getEmail());
        emailEt.setTextDirection(View.TEXT_DIRECTION_LTR);
        localizeInput(emailEt, "en");
        emailEt.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        card.addView(emailEt);

        TextView pwLbl = Ui.text(this, Strings.t("password"), 13, Ui.MUTED, true);
        pwLbl.setPadding(0, Ui.dp(this, 12), 0, Ui.dp(this, 5));
        card.addView(pwLbl);
        final EditText pwEt = Ui.input(this, "••••••••", false, true);
        pwEt.setTextDirection(View.TEXT_DIRECTION_LTR);
        localizeInput(pwEt, "en");
        card.addView(pwEt);

        final TextView errTv = Ui.text(this, "", 14, Ui.RED, true);
        errTv.setPadding(0, Ui.dp(this, 10), 0, 0);
        errTv.setVisibility(View.GONE);
        card.addView(errTv);

        final Button signBtn = Ui.button(this, Strings.t("signIn"), true);
        LinearLayout.LayoutParams btnLp = Ui.margins(this, 16, 0);
        card.addView(signBtn, btnLp);
        emailEt.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_NEXT | android.view.inputmethod.EditorInfo.IME_FLAG_NO_FULLSCREEN);
        pwEt.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE | android.view.inputmethod.EditorInfo.IME_FLAG_NO_FULLSCREEN);
        pwEt.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override
            public boolean onEditorAction(TextView v, int actionId, android.view.KeyEvent event) {
                if (actionId == android.view.inputmethod.EditorInfo.IME_ACTION_DONE
                        || actionId == android.view.inputmethod.EditorInfo.IME_ACTION_GO
                        || (event != null && event.getAction() == android.view.KeyEvent.ACTION_DOWN
                        && event.getKeyCode() == android.view.KeyEvent.KEYCODE_ENTER)) {
                    signBtn.performClick();
                    return true;
                }
                return false;
            }
        });
        signBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                final String em = emailEt.getText().toString().trim().toLowerCase(Locale.US);
                final String pw = pwEt.getText().toString().trim();
                if (em.isEmpty() || pw.isEmpty()) {
                    errTv.setText(Strings.t("invalidCredentials"));
                    errTv.setVisibility(View.VISIBLE);
                    return;
                }
                signBtn.setEnabled(false);
                signBtn.setText(Strings.t("signingIn"));
                errTv.setVisibility(View.GONE);
                api.login(em, pw, new ApiClient.Cb<Boolean>() {
                    @Override
                    public void ok(Boolean val) {
                        signBtn.setEnabled(true);
                        signBtn.setText(Strings.t("signIn"));
                        onLoggedIn();
                    }

                    @Override
                    public void err(String code) {
                        signBtn.setEnabled(true);
                        signBtn.setText(Strings.t("signIn"));
                        String msg;
                        if ("invalid".equals(code)) msg = Strings.t("invalidCredentials");
                        else if ("notconfirmed".equals(code)) msg = Strings.t("emailNotConfirmed");
                        else if ("unauthorized".equals(code)) msg = Strings.t("unauthorized");
                        else msg = Strings.t("loginFailed");
                        errTv.setText(msg);
                        errTv.setVisibility(View.VISIBLE);
                    }
                });
            }
        });
        col.addView(card);
        sv.addView(col);
        return sv;
    }

    private void onLoggedIn() {
        loggedIn = true;
        api.saveLang(Strings.en ? "en" : "ar");
        AdminAlertWorker.schedule(this);
        ensureNotifPermission();
        showInbox();
    }

    private void doLogout() {
        closeDrawer();
        api.logout(new ApiClient.Cb<Boolean>() {
            @Override
            public void ok(Boolean v) {
                loggedIn = false;
                showLogin();
            }

            @Override
            public void err(String code) {
                loggedIn = false;
                showLogin();
            }
        });
    }

    // ---------- support inbox ----------

    private void showInbox() {
        showScreen("inbox", buildInbox(), "inboxTitle");
        loadInbox();
    }

    private View buildInbox() {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 16);
        col.setPadding(pad, pad, pad, Ui.dp(this, 6));

        col.addView(Ui.text(this, Strings.t("inboxTitle"), 22, Ui.TEXT, true));
        TextView desc = Ui.text(this, Strings.t("inboxDesc"), 13, Ui.MUTED, false);
        desc.setPadding(0, Ui.dp(this, 3), 0, 0);
        col.addView(desc);

        LinearLayout statsRow = new LinearLayout(this);
        statsRow.setOrientation(LinearLayout.HORIZONTAL);
        statsRow.setLayoutParams(Ui.margins(this, 12, 0));
        cntOpen = statMini(statsRow, Strings.t("open"));
        cntAnswered = statMini(statsRow, Strings.t("answered"));
        cntClosed = statMini(statsRow, Strings.t("closed"));
        col.addView(statsRow);

        LinearLayout retentionRow = new LinearLayout(this);
        retentionRow.setOrientation(LinearLayout.HORIZONTAL);
        retentionRow.setGravity(Gravity.CENTER_VERTICAL);
        retentionRow.setLayoutParams(Ui.margins(this, 8, 0));
        retentionRow.addView(Icons.create(this, Icons.CLOCK, Ui.MUTED, 15));
        TextView retention = Ui.text(this, Strings.t("retentionNote"), 12, Ui.MUTED, false);
        LinearLayout.LayoutParams retLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        retLp.setMarginStart(Ui.dp(this, 6));
        retentionRow.addView(retention, retLp);
        col.addView(retentionRow);

        final EditText searchEt = Ui.input(this, Strings.t("searchPh"), false, false);
        localizeInput(searchEt, Strings.en ? "en" : "ar");
        searchEt.setLayoutParams(Ui.margins(this, 10, 0));
        searchEt.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {
            }

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {
            }

            @Override
            public void afterTextChanged(Editable s) {
                ticketQuery = s.toString();
                renderTickets();
            }
        });
        col.addView(searchEt);

        HorizontalScrollView chipsScroll = new HorizontalScrollView(this);
        chipsScroll.setLayoutParams(Ui.margins(this, 8, 0));
        chipsScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout chipsRow = new LinearLayout(this);
        chipsRow.setOrientation(LinearLayout.HORIZONTAL);
        filterChips.clear();
        filterChipVals.clear();
        final String[] vals = {"", "open", "answered", "closed"};
        for (int i = 0; i < vals.length; i++) {
            final String val = vals[i];
            Button chip = Ui.smallButton(this, Strings.t(val.isEmpty() ? "all" : val), false);
            LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            clp.setMarginEnd(Ui.dp(this, 8));
            chip.setLayoutParams(clp);
            chip.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    ticketFilter = val;
                    refreshChips();
                    renderTickets();
                }
            });
            filterChips.add(chip);
            filterChipVals.add(val);
            chipsRow.addView(chip);
        }
        chipsScroll.addView(chipsRow);
        col.addView(chipsScroll);
        refreshChips();

        final Button refreshBtn = Ui.smallButton(this, Strings.t("refresh"), false);
        refreshBtn.setLayoutParams(Ui.margins(this, 10, 0));
        refreshBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                loadInbox();
            }
        });
        col.addView(refreshBtn);

        ScrollView scroll = new ScrollView(this);
        LinearLayout.LayoutParams scrollLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1);
        scrollLp.topMargin = Ui.dp(this, 10);
        ticketsBox = new LinearLayout(this);
        ticketsBox.setOrientation(LinearLayout.VERTICAL);
        ticketsBox.setPadding(0, 0, 0, Ui.dp(this, 20));
        scroll.addView(ticketsBox);
        col.addView(scroll, scrollLp);
        return col;
    }

    private TextView statMini(LinearLayout parent, String label) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.setBackground(Ui.bg(this, Ui.CARD, 14, this));
        box.setPadding(Ui.dp(this, 8), Ui.dp(this, 10), Ui.dp(this, 8), Ui.dp(this, 10));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        lp.leftMargin = Ui.dp(this, 4);
        lp.rightMargin = Ui.dp(this, 4);
        TextView value = Ui.text(this, "0", 20, Ui.GREEN2, true);
        value.setGravity(Gravity.CENTER_HORIZONTAL);
        TextView lab = Ui.text(this, label, 12, Ui.MUTED, false);
        lab.setGravity(Gravity.CENTER_HORIZONTAL);
        box.addView(value);
        box.addView(lab);
        parent.addView(box, lp);
        return value;
    }

    private void refreshChips() {
        for (int i = 0; i < filterChips.size(); i++) {
            Button b = filterChips.get(i);
            boolean sel = filterChipVals.get(i).equals(ticketFilter);
            if (sel) {
                b.setBackground(Ui.bg(this, Ui.GREEN, 99, this));
                b.setTextColor(Ui.WHITE);
            } else {
                b.setBackground(Ui.outlineBg(0x00000000, Ui.GREEN, 99, this));
                b.setTextColor(Ui.GREEN2);
            }
        }
    }

    private void loadInbox() {
        if (ticketsBox == null) return;
        ticketsBox.removeAllViews();
        ticketsBox.addView(emptyText(Strings.t("loading")));
        api.deleteOldTickets();
        api.fetchTickets(new ApiClient.Cb<JSONArray>() {
            @Override
            public void ok(JSONArray arr) {
                ticketsArr = filterRecent(arr);
                renderTickets();
            }

            @Override
            public void err(String code) {
                if ("forbidden".equals(code)) {
                    toast(Strings.t("unauthorized"));
                    api.clearSession();
                    loggedIn = false;
                    showLogin();
                } else if (ticketsBox != null) {
                    ticketsBox.removeAllViews();
                    ticketsBox.addView(emptyText(Strings.t("noConn")));
                }
            }
        });
    }

    private JSONArray filterRecent(JSONArray arr) {
        JSONArray out = new JSONArray();
        long cutoff = System.currentTimeMillis() - 7L * 24 * 3600 * 1000;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            long ts = parseIsoMillis(o.optString("created_at", ""));
            if (ts < 0 || ts >= cutoff) out.put(o);
        }
        return out;
    }

    private void renderTickets() {
        if (ticketsBox == null) return;
        int co = 0, ca = 0, cc = 0;
        for (int i = 0; i < ticketsArr.length(); i++) {
            JSONObject o = ticketsArr.optJSONObject(i);
            if (o == null) continue;
            String st = o.optString("status", "open");
            if ("answered".equals(st)) ca++;
            else if ("closed".equals(st)) cc++;
            else co++;
        }
        if (cntOpen != null) cntOpen.setText(String.valueOf(co));
        if (cntAnswered != null) cntAnswered.setText(String.valueOf(ca));
        if (cntClosed != null) cntClosed.setText(String.valueOf(cc));

        ticketsBox.removeAllViews();
        String q = ticketQuery.trim().toLowerCase(Locale.getDefault());
        int shown = 0;
        for (int i = 0; i < ticketsArr.length(); i++) {
            final JSONObject o = ticketsArr.optJSONObject(i);
            if (o == null) continue;
            String st = o.optString("status", "open");
            if (!ticketFilter.isEmpty() && !ticketFilter.equals(st)) continue;
            if (!q.isEmpty()) {
                String hay = (o.optString("name", "") + "\n" + o.optString("email", "") + "\n"
                        + o.optString("message", "") + "\n" + o.optString("reply", ""))
                        .toLowerCase(Locale.getDefault());
                if (!hay.contains(q)) continue;
            }
            View tc = buildTicketCard(o);
            ticketsBox.addView(tc, Ui.margins(this, 0, 10));
            animateIn(tc, shown);
            shown++;
        }
        if (shown == 0) {
            ticketsBox.addView(emptyText(Strings.t(ticketsArr.length() == 0 ? "emptyTickets" : "emptyFilter")));
        }
    }

    private TextView statusPill(String status) {
        TextView p = Ui.text(this, Strings.t(status), 12, Ui.WHITE, true);
        p.setPadding(Ui.dp(this, 10), Ui.dp(this, 4), Ui.dp(this, 10), Ui.dp(this, 5));
        p.setSingleLine(true);
        if ("answered".equals(status)) {
            p.setBackground(Ui.bg(this, Ui.GREEN, 99, this));
            p.setTextColor(Ui.WHITE);
        } else if ("closed".equals(status)) {
            p.setBackground(Ui.bg(this, Ui.BORDER, 99, this));
            p.setTextColor(Ui.MUTED);
        } else {
            p.setBackground(Ui.outlineBg(0x00000000, Ui.GREEN, 99, this));
            p.setTextColor(Ui.GREEN2);
        }
        return p;
    }

    private View buildTicketCard(final JSONObject o) {
        final String id = String.valueOf(o.opt("id"));
        final String status = o.optString("status", "open");
        final String email = o.optString("email", "");
        final String subject = o.optString("subject", "general");
        final String replyText = o.optString("reply", "");

        LinearLayout card = Ui.card(this);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.TOP);
        header.setBackground(Ui.rippleBg(this, Ui.bg(this, 0x00000000, 12, this), 12, 0x141D9E57));

        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        LinearLayout nameLine = new LinearLayout(this);
        nameLine.setOrientation(LinearLayout.HORIZONTAL);
        TextView nameTv = Ui.text(this, o.optString("name", ""), 15, Ui.TEXT, true);
        TextView emailTv = Ui.text(this, email, 13, Ui.MUTED, false);
        emailTv.setTextDirection(View.TEXT_DIRECTION_LTR);
        LinearLayout.LayoutParams emLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        emLp.setMarginStart(Ui.dp(this, 6));
        nameLine.addView(nameTv);
        nameLine.addView(emailTv, emLp);
        texts.addView(nameLine);
        String meta = subjectLabel(subject) + " · " + fmtDateTime(o.optString("created_at", ""));
        String lang = o.optString("lang", "");
        if (!lang.isEmpty()) meta += " · " + lang.toUpperCase(Locale.US);
        TextView metaTv = Ui.text(this, meta, 12, Ui.MUTED, false);
        metaTv.setPadding(0, Ui.dp(this, 3), 0, 0);
        texts.addView(metaTv);
        LinearLayout.LayoutParams textsLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        header.addView(avatarView(o.optString("name", "")), avatarLp());
        header.addView(texts, textsLp);
        header.addView(statusPill(status));
        final Icons.IconView arrow = Icons.create(this, Icons.CHEVRON, Ui.MUTED, 20);
        arrow.setRotation(openTickets.contains(id) ? 0f : -90f);
        LinearLayout.LayoutParams arrowLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        arrowLp.setMarginStart(Ui.dp(this, 6));
        header.addView(arrow, arrowLp);
        card.addView(header);

        final LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(0, Ui.dp(this, 10), 0, 0);
        body.setVisibility(openTickets.contains(id) ? View.VISIBLE : View.GONE);

        TextView msgTv = Ui.text(this, o.optString("message", ""), 15, Ui.TEXT, false);
        msgTv.setBackground(Ui.bg(this, Ui.INSET, 12, this));
        msgTv.setPadding(Ui.dp(this, 12), Ui.dp(this, 10), Ui.dp(this, 12), Ui.dp(this, 10));
        msgTv.setTextIsSelectable(true);
        body.addView(msgTv);

        if (!replyText.isEmpty()) {
            LinearLayout prev = new LinearLayout(this);
            prev.setOrientation(LinearLayout.VERTICAL);
            prev.setBackground(Ui.bg(this, 0x141D9E57, 12, this));
            prev.setPadding(Ui.dp(this, 12), Ui.dp(this, 10), Ui.dp(this, 12), Ui.dp(this, 10));
            prev.setLayoutParams(Ui.margins(this, 10, 0));
            prev.addView(Ui.text(this, Strings.t("previousReply"), 12, Ui.GREEN2, true));
            TextView prevTv = Ui.text(this, replyText, 15, Ui.TEXT, false);
            prevTv.setPadding(0, Ui.dp(this, 3), 0, 0);
            prevTv.setTextIsSelectable(true);
            prev.addView(prevTv);
            body.addView(prev);
        }

        TextView rLbl = Ui.text(this, Strings.t("replyPh"), 12, Ui.MUTED, true);
        rLbl.setPadding(0, Ui.dp(this, 12), 0, Ui.dp(this, 5));
        body.addView(rLbl);
        final EditText replyEt = Ui.input(this, Strings.t("replyPh"), true, false);
        localizeInput(replyEt, Strings.en ? "en" : "ar");
        replyEt.setMinHeight(Ui.dp(this, 86));
        replyEt.setGravity(Gravity.TOP | Gravity.START);
        if (replyDrafts.containsKey(id)) replyEt.setText(replyDrafts.get(id));
        replyEt.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s2, int a, int b, int c) {
            }

            @Override
            public void onTextChanged(CharSequence s2, int a, int b, int c) {
            }

            @Override
            public void afterTextChanged(Editable s2) {
                replyDrafts.put(id, s2.toString());
            }
        });
        replyFields.put(id, replyEt);
        body.addView(replyEt);

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setLayoutParams(Ui.margins(this, 12, 0));

        final Button sendBtn = Ui.button(this, Strings.t("sendReply"), true);
        sendBtn.setLayoutParams(btnLp());
        sendBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                EditText et = replyFields.get(id);
                String txt = et == null ? "" : et.getText().toString().trim();
                if (txt.isEmpty()) {
                    toast(Strings.t("replyEmpty"));
                    return;
                }
                replyDrafts.put(id, txt);
                sendBtn.setEnabled(false);
                sendBtn.setText(Strings.t("sending"));
                api.replyTicket(id, txt, new ApiClient.Cb<Boolean>() {
                    @Override
                    public void ok(Boolean emailed) {
                        hideKeyboard();
                        replyDrafts.remove(id);
                        replyFields.remove(id);
                        toast(Boolean.TRUE.equals(emailed) ? Strings.t("replySent") : Strings.t("replySaved"));
                        loadInbox();
                    }

                    @Override
                    public void err(String code) {
                        sendBtn.setEnabled(true);
                        sendBtn.setText(Strings.t("sendReply"));
                        toast(Strings.t("saveFailed"));
                    }
                });
            }
        });
        actions.addView(sendBtn);

        final String targetStatus = "closed".equals(status)
                ? (replyText.isEmpty() ? "open" : "answered") : "closed";
        Button statusBtn = Ui.button(this, Strings.t("closed".equals(status) ? "reopenTicket" : "closeTicket"), false);
        statusBtn.setLayoutParams(btnLp());
        statusBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                api.patchTicketStatus(id, targetStatus, new ApiClient.Cb<Boolean>() {
                    @Override
                    public void ok(Boolean val) {
                        toast(Strings.t("statusDone"));
                        loadInbox();
                    }

                    @Override
                    public void err(String code) {
                        toast(Strings.t("saveFailed"));
                    }
                });
            }
        });
        actions.addView(statusBtn);

        Button mailBtn = Ui.button(this, Strings.t("mailApp"), false);
        mailBtn.setLayoutParams(btnLp());
        mailBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Intent intent = new Intent(Intent.ACTION_SENDTO);
                intent.setData(Uri.parse("mailto:" + email));
                intent.putExtra(Intent.EXTRA_SUBJECT, "Re: " + subjectLabel(subject));
                try {
                    startActivity(intent);
                } catch (Exception e) {
                    toast(Strings.t("saveFailed"));
                }
            }
        });
        actions.addView(mailBtn);
        body.addView(actions);

        String emailedAt = o.optString("emailed_at", "");
        if (!emailedAt.isEmpty()) {
            TextView emTv = Ui.text(this, Strings.t("sentAt") + ": " + fmtDateTime(emailedAt), 12, Ui.MUTED, false);
            emTv.setPadding(0, Ui.dp(this, 8), 0, 0);
            body.addView(emTv);
        }
        card.addView(body);

        header.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (body.getVisibility() == View.VISIBLE) {
                    openTickets.remove(id);
                    arrow.animate().rotation(-90f).setDuration(180).start();
                    collapseView(body);
                } else {
                    openTickets.add(id);
                    arrow.animate().rotation(0f).setDuration(180).start();
                    expandView(body);
                }
            }
        });
        return card;
    }

    // ---------- subscriptions & codes ----------

    private final HashMap<String, String> replyDrafts = new HashMap<>();
    private String userQuery = "";
    private String userFilter = "";
    private LinearLayout giftBox;
    private EditText giftSearchEt;
    private JSONObject giftingCode;
    private ScrollView codesScroll;
    private LinearLayout memberFilterRow;
    private final ArrayList<Button> memberChips = new ArrayList<>();
    private final ArrayList<String> memberChipVals = new ArrayList<>();
    private TextView stTotal, stPremium, stFree, stLocked, stA7, stA30;
    private LinearLayout activeBox;

    private LinearLayout.LayoutParams btnLp() {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        lp.setMarginEnd(Ui.dp(this, 8));
        return lp;
    }

    private TextView emptyText(String s) {
        TextView t = Ui.text(this, s, 14, Ui.MUTED, false);
        t.setPadding(Ui.dp(this, 6), Ui.dp(this, 10), Ui.dp(this, 6), Ui.dp(this, 10));
        return t;
    }

    private String subjectLabel(String subj) {
        if (subj == null || subj.isEmpty()) return Strings.t("subject_general");
        String key = "subject_" + subj;
        String v = Strings.t(key);
        return v.equals(key) ? subj : v;
    }

    private long parseIsoMillis(String s) {
        if (s == null || s.length() < 19) return -1;
        try {
            int y = Integer.parseInt(s.substring(0, 4));
            int mo = Integer.parseInt(s.substring(5, 7));
            int d = Integer.parseInt(s.substring(8, 10));
            int hh = Integer.parseInt(s.substring(11, 13));
            int mm = Integer.parseInt(s.substring(14, 16));
            int ss = Integer.parseInt(s.substring(17, 19));
            int idx = 19;
            int ms = 0;
            if (idx < s.length() && s.charAt(idx) == '.') {
                int j = idx + 1;
                StringBuilder f = new StringBuilder();
                while (j < s.length() && Character.isDigit(s.charAt(j))) {
                    f.append(s.charAt(j));
                    j++;
                }
                String fs = f.toString();
                if (fs.length() > 3) fs = fs.substring(0, 3);
                while (fs.length() < 3) fs += "0";
                ms = fs.isEmpty() ? 0 : Integer.parseInt(fs);
                idx = j;
            }
            long offsetMs = 0;
            if (idx < s.length()) {
                char c = s.charAt(idx);
                if (c == '+' || c == '-') {
                    String off = s.substring(idx + 1).replace(":", "");
                    int oh = Integer.parseInt(off.substring(0, 2));
                    int om = off.length() >= 4 ? Integer.parseInt(off.substring(2, 4)) : 0;
                    offsetMs = (oh * 60L + om) * 60000L;
                    if (c == '-') offsetMs = -offsetMs;
                }
            }
            Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
            cal.setLenient(false);
            cal.set(y, mo - 1, d, hh, mm, ss);
            cal.set(Calendar.MILLISECOND, ms);
            return cal.getTimeInMillis() - offsetMs;
        } catch (Exception e) {
            return -1;
        }
    }

    private String fmtDateTime(String iso) {
        long ms = parseIsoMillis(iso);
        if (ms < 0) return iso == null ? "" : iso;
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.getDefault());
        return f.format(new Date(ms));
    }

    private String isoFromMillis(long ms) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(ms));
    }

    private long parseLong(String s, long def) {
        try {
            return Long.parseLong(s.trim());
        } catch (Exception e) {
            return def;
        }
    }

    private boolean isPremiumActive(JSONObject o) {
        if (!"premium".equals(o.optString("plan", "free"))) return false;
        String until = o.optString("pro_until", "");
        if (until == null || until.isEmpty()) return true;
        long ms = parseIsoMillis(until);
        return ms < 0 || ms > System.currentTimeMillis();
    }

    private TextView planPill(JSONObject o) {
        boolean prem = isPremiumActive(o);
        TextView p = Ui.text(this, prem ? "Premium" : Strings.t("freePlan"), 12, Ui.WHITE, true);
        p.setPadding(Ui.dp(this, 10), Ui.dp(this, 4), Ui.dp(this, 10), Ui.dp(this, 5));
        p.setSingleLine(true);
        if (prem) {
            p.setBackground(Ui.bg(this, Ui.GREEN, 99, this));
            p.setTextColor(Ui.WHITE);
        } else {
            p.setBackground(Ui.outlineBg(0x00000000, Ui.BORDER, 99, this));
            p.setTextColor(Ui.MUTED);
        }
        return p;
    }

    private String planStatusLine(JSONObject o) {
        String plan = o.optString("plan", "free");
        String until = o.optString("pro_until", "");
        if ("premium".equals(plan)) {
            if (until == null || until.isEmpty()) return "Premium · " + Strings.t("permanent");
            return "Premium · " + Strings.t("planUntil") + " " + fmtDateTime(until);
        }
        return Strings.t("freePlan");
    }

    private void showMembers() {
        showScreen("members", buildMembers(), "members");
        loadUsers("");
    }

    private View buildMembers() {
        ScrollView sv = new ScrollView(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 16);
        col.setPadding(pad, pad, pad, Ui.dp(this, 24));

        col.addView(Ui.text(this, Strings.t("members"), 22, Ui.TEXT, true));
        TextView desc = Ui.text(this, Strings.t("membersDesc"), 13, Ui.MUTED, false);
        desc.setPadding(0, Ui.dp(this, 3), 0, 0);
        col.addView(desc);

        LinearLayout card = Ui.card(this);
        card.setLayoutParams(Ui.margins(this, 14, 0));
        userSearchEt = Ui.input(this, Strings.t("userSearchPh"), false, false);
        localizeInput(userSearchEt, Strings.en ? "en" : "ar");
        userSearchEt.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH | android.view.inputmethod.EditorInfo.IME_FLAG_NO_FULLSCREEN);
        userSearchEt.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            @Override
            public boolean onEditorAction(TextView v, int actionId, android.view.KeyEvent event) {
                if (actionId == android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH
                        || actionId == android.view.inputmethod.EditorInfo.IME_ACTION_DONE) {
                    loadUsers(userSearchEt.getText().toString());
                    hideKeyboard();
                    return true;
                }
                return false;
            }
        });
        card.addView(userSearchEt);

        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        btnRow.setLayoutParams(Ui.margins(this, 10, 0));
        Button searchBtn = Ui.button(this, Strings.t("search"), true);
        searchBtn.setLayoutParams(btnLp());
        searchBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                loadUsers(userSearchEt.getText().toString());
            }
        });
        Button refreshUsersBtn = Ui.button(this, Strings.t("refresh"), false);
        refreshUsersBtn.setLayoutParams(btnLp());
        refreshUsersBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                userSearchEt.setText("");
                loadUsers("");
            }
        });
        LinearLayout filterPill = new LinearLayout(this);
        filterPill.setOrientation(LinearLayout.HORIZONTAL);
        filterPill.setGravity(Gravity.CENTER);
        filterPill.setBackground(Ui.outlineBg(0x00000000, Ui.GREEN, 13, this));
        filterPill.setPadding(Ui.dp(this, 12), Ui.dp(this, 10), Ui.dp(this, 12), Ui.dp(this, 10));
        filterPill.setMinimumHeight(Ui.dp(this, 48));
        filterPill.setLayoutParams(btnLp());
        filterPill.addView(Icons.create(this, Icons.FILTER, Ui.GREEN2, 20));
        TextView filterLbl = Ui.text(this, Strings.t("filter"), 15, Ui.GREEN2, true);
        LinearLayout.LayoutParams flp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        flp.setMarginStart(Ui.dp(this, 6));
        filterPill.addView(filterLbl, flp);
        filterPill.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                toggleMemberFilters();
            }
        });
        btnRow.addView(searchBtn);
        btnRow.addView(refreshUsersBtn);
        btnRow.addView(filterPill);
        card.addView(btnRow);

        memberFilterRow = new LinearLayout(this);
        memberFilterRow.setOrientation(LinearLayout.VERTICAL);
        memberFilterRow.setVisibility(View.GONE);
        HorizontalScrollView chipsScroll = new HorizontalScrollView(this);
        chipsScroll.setLayoutParams(Ui.margins(this, 10, 0));
        chipsScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout chipsRow = new LinearLayout(this);
        chipsRow.setOrientation(LinearLayout.HORIZONTAL);
        memberChips.clear();
        memberChipVals.clear();
        final String[] vals = {"", "premium", "free", "locked", "active7"};
        final String[] labels = {Strings.t("all"), Strings.t("fPremium"), Strings.t("freePlan"), Strings.t("lockedBadge"), Strings.t("active7")};
        for (int i = 0; i < vals.length; i++) {
            final String val = vals[i];
            Button chip = Ui.smallButton(this, labels[i], false);
            LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            clp.setMarginEnd(Ui.dp(this, 8));
            chip.setLayoutParams(clp);
            chip.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    userFilter = val;
                    refreshMemberChips();
                    renderUsers(usersArr);
                }
            });
            memberChips.add(chip);
            memberChipVals.add(val);
            chipsRow.addView(chip);
        }
        chipsScroll.addView(chipsRow);
        memberFilterRow.addView(chipsScroll);
        card.addView(memberFilterRow);
        refreshMemberChips();

        usersBox = new LinearLayout(this);
        usersBox.setOrientation(LinearLayout.VERTICAL);
        usersBox.setPadding(0, Ui.dp(this, 8), 0, 0);
        card.addView(usersBox);
        col.addView(card);

        sv.addView(col);
        return sv;
    }

    private void toggleMemberFilters() {
        if (memberFilterRow == null) return;
        if (memberFilterRow.getVisibility() == View.VISIBLE) collapseView(memberFilterRow);
        else expandView(memberFilterRow);
    }

    private void refreshMemberChips() {
        for (int i = 0; i < memberChips.size(); i++) {
            Button b = memberChips.get(i);
            boolean sel = memberChipVals.get(i).equals(userFilter);
            if (sel) {
                b.setBackground(Ui.bg(this, Ui.GREEN, 99, this));
                b.setTextColor(Ui.WHITE);
            } else {
                b.setBackground(Ui.outlineBg(0x00000000, Ui.GREEN, 99, this));
                b.setTextColor(Ui.GREEN2);
            }
        }
    }

    private void showCodes() {
        showScreen("codes", buildCodes(), "codesTitle");
        loadCodes();
    }

    private View buildCodes() {
        codesScroll = new ScrollView(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 16);
        col.setPadding(pad, pad, pad, Ui.dp(this, 24));

        col.addView(Ui.text(this, Strings.t("codesTitle"), 22, Ui.TEXT, true));
        TextView desc = Ui.text(this, Strings.t("codesDesc"), 13, Ui.MUTED, false);
        desc.setPadding(0, Ui.dp(this, 3), 0, 0);
        col.addView(desc);

        LinearLayout codesCard = Ui.card(this);
        codesCard.setLayoutParams(Ui.margins(this, 14, 0));
        codesCard.addView(Ui.text(this, Strings.t("codesTitle"), 17, Ui.TEXT, true));

        TextView planLbl = Ui.text(this, Strings.t("codePlan"), 13, Ui.MUTED, true);
        planLbl.setPadding(0, Ui.dp(this, 12), 0, Ui.dp(this, 5));
        codesCard.addView(planLbl);
        planSpinner = new Spinner(this);
        String[] planLabels = new String[]{
                Strings.en ? "Month · 30 days" : "شهر · 30 يوم",
                Strings.en ? "Year · 365 days" : "سنة · 365 يوم",
                Strings.en ? "Lifetime" : "مدى الحياة"
        };
        ArrayAdapter<String> adapter = new ArrayAdapter<String>(this, android.R.layout.simple_spinner_item, planLabels) {
            @Override
            public View getView(int position, View convertView, ViewGroup parent) {
                TextView tv = (TextView) super.getView(position, convertView, parent);
                tv.setTextColor(Ui.TEXT);
                tv.setTextSize(15);
                return tv;
            }

            @Override
            public View getDropDownView(int position, View convertView, ViewGroup parent) {
                TextView tv = (TextView) super.getDropDownView(position, convertView, parent);
                tv.setTextColor(Ui.TEXT);
                tv.setBackgroundColor(Ui.CARD);
                tv.setTextSize(15);
                return tv;
            }
        };
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        planSpinner.setAdapter(adapter);
        planSpinner.setBackground(Ui.outlineBg(Ui.INSET, Ui.BORDER, 13, this));
        planSpinner.setPadding(Ui.dp(this, 10), Ui.dp(this, 8), Ui.dp(this, 10), Ui.dp(this, 8));
        codesCard.addView(planSpinner);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setLayoutParams(Ui.margins(this, 12, 0));
        LinearLayout daysCol = fieldCol(Strings.t("codeDays"));
        daysEt = Ui.input(this, "30", false, false);
        daysEt.setInputType(InputType.TYPE_CLASS_NUMBER);
        daysEt.setTextDirection(View.TEXT_DIRECTION_LTR);
        daysEt.setText("30");
        daysCol.addView(daysEt);
        LinearLayout countCol = fieldCol(Strings.t("codeCount"));
        countEt = Ui.input(this, "5", false, false);
        countEt.setInputType(InputType.TYPE_CLASS_NUMBER);
        countEt.setTextDirection(View.TEXT_DIRECTION_LTR);
        countEt.setText("5");
        countCol.addView(countEt);
        row.addView(daysCol);
        row.addView(countCol);
        codesCard.addView(row);

        genBtn = Ui.button(this, Strings.t("genCodes"), true);
        genBtn.setLayoutParams(Ui.margins(this, 14, 0));
        genBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                generateCodes();
            }
        });
        codesCard.addView(genBtn);

        newCodesBox = new LinearLayout(this);
        newCodesBox.setOrientation(LinearLayout.VERTICAL);
        newCodesBox.setPadding(0, Ui.dp(this, 10), 0, 0);
        codesCard.addView(newCodesBox);

        giftBox = new LinearLayout(this);
        giftBox.setOrientation(LinearLayout.VERTICAL);
        giftBox.setPadding(0, Ui.dp(this, 10), 0, 0);
        codesCard.addView(giftBox);

        TextView latestLbl = Ui.text(this, Strings.en ? "Latest codes" : "أحدث الأكواد", 15, Ui.TEXT, true);
        latestLbl.setPadding(0, Ui.dp(this, 12), 0, Ui.dp(this, 4));
        codesCard.addView(latestLbl);
        codesBox = new LinearLayout(this);
        codesBox.setOrientation(LinearLayout.VERTICAL);
        codesCard.addView(codesBox);
        col.addView(codesCard);

        codesScroll.addView(col);
        return codesScroll;
    }

    private void openGiftPanel(final JSONObject codeObj) {
        if (giftBox == null) return;
        giftingCode = codeObj;
        giftBox.removeAllViews();
        final LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackground(Ui.outlineBg(0xFF0E1D13, Ui.GREEN, 14, this));
        int p = Ui.dp(this, 14);
        panel.setPadding(p, p, p, p);
        panel.addView(Ui.text(this, Strings.t("giftTo"), 16, Ui.TEXT, true));
        TextView codeTv = Ui.text(this, codeObj.optString("code", "") + " · " + codeMeta(codeObj), 13, Ui.GREEN2, true);
        codeTv.setPadding(0, Ui.dp(this, 4), 0, 0);
        codeTv.setTextDirection(View.TEXT_DIRECTION_LTR);
        panel.addView(codeTv);
        giftSearchEt = Ui.input(this, Strings.t("recipientSearchPh"), false, false);
        localizeInput(giftSearchEt, Strings.en ? "en" : "ar");
        giftSearchEt.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH | android.view.inputmethod.EditorInfo.IME_FLAG_NO_FULLSCREEN);
        giftSearchEt.setLayoutParams(Ui.margins(this, 10, 0));
        panel.addView(giftSearchEt);
        final LinearLayout results = new LinearLayout(this);
        results.setOrientation(LinearLayout.VERTICAL);
        results.setPadding(0, Ui.dp(this, 6), 0, 0);
        panel.addView(results);
        giftSearchEt.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s2, int a, int b, int c) {
            }

            @Override
            public void onTextChanged(CharSequence s2, int a, int b, int c) {
            }

            @Override
            public void afterTextChanged(Editable s2) {
                String q = s2.toString().trim();
                if (q.length() < 2) {
                    results.removeAllViews();
                    return;
                }
                searchGiftRecipients(q, results);
            }
        });
        Button cancelBtn = Ui.smallButton(this, Strings.t("cancel"), false);
        cancelBtn.setLayoutParams(Ui.margins(this, 10, 0));
        cancelBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                closeGiftPanel();
            }
        });
        panel.addView(cancelBtn);
        giftBox.addView(panel);
        expandView(panel);
        if (codesScroll != null) {
            final int[] y = {giftBox.getTop()};
            android.view.ViewParent parent = giftBox.getParent();
            while (parent instanceof View && parent != codesScroll) {
                y[0] += ((View) parent).getTop();
                parent = parent.getParent();
            }
            codesScroll.post(new Runnable() {
                @Override
                public void run() {
                    codesScroll.smoothScrollTo(0, Math.max(0, y[0] - Ui.dp(MainActivity.this, 12)));
                }
            });
        }
    }

    private void closeGiftPanel() {
        giftingCode = null;
        giftSearchEt = null;
        if (giftBox != null) giftBox.removeAllViews();
    }

    private void searchGiftRecipients(final String q, final LinearLayout results) {
        results.removeAllViews();
        results.addView(emptyText(Strings.t("loading")));
        api.fetchProfiles(q, new ApiClient.Cb<JSONArray>() {
            @Override
            public void ok(JSONArray arr) {
                results.removeAllViews();
                if (arr.length() == 0) {
                    results.addView(emptyText(Strings.t("usersEmpty")));
                    return;
                }
                for (int i = 0; i < arr.length(); i++) {
                    final JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    results.addView(recipientRow(o), Ui.margins(MainActivity.this, 0, 8));
                }
            }

            @Override
            public void err(String code) {
                results.removeAllViews();
                results.addView(emptyText("forbidden".equals(code) ? Strings.t("subsForbidden") : Strings.t("usersNoConn")));
            }
        });
    }

    private View recipientRow(final JSONObject o) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(Ui.rippleBg(this, Ui.bg(this, Ui.INSET, 12, this), 12, 0x261D9E57));
        int p = Ui.dp(this, 10);
        row.setPadding(p, p, p, p);
        row.addView(avatarView(o.optString("name", "")), avatarLp());
        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.addView(Ui.text(this, o.optString("name", ""), 15, Ui.TEXT, true));
        TextView em = Ui.text(this, o.optString("email", ""), 13, Ui.MUTED, false);
        em.setTextDirection(View.TEXT_DIRECTION_LTR);
        texts.addView(em);
        LinearLayout.LayoutParams grow = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        row.addView(texts, grow);
        row.addView(planPill(o));
        row.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                applyGift(o);
            }
        });
        return row;
    }

    private void applyGift(final JSONObject userObj) {
        if (giftingCode == null) return;
        final String code = giftingCode.optString("code", "");
        final String userId = String.valueOf(userObj.opt("id"));
        long days = giftingCode.optLong("days", 0);
        final String until;
        if (days <= 0 || days >= 36500) {
            until = "2099-12-31T00:00:00Z";
        } else {
            long now = System.currentTimeMillis();
            long cur = parseIsoMillis(userObj.optString("pro_until", ""));
            long base = Math.max(now, cur);
            until = isoFromMillis(base + days * 24L * 3600L * 1000L);
        }
        try {
            JSONObject payload = new JSONObject()
                    .put("plan", "premium")
                    .put("pro_until", until)
                    .put("locked", userObj.optBoolean("locked", false));
            api.patchProfile(userId, payload, new ApiClient.Cb<JSONArray>() {
                @Override
                public void ok(JSONArray arr) {
                    api.markCodeUsed(code, userId, new ApiClient.Cb<Boolean>() {
                        @Override
                        public void ok(Boolean v) {
                            toast(Strings.t("giftedOk"));
                            closeGiftPanel();
                            loadCodes();
                        }

                        @Override
                        public void err(String code2) {
                            toast(Strings.t("saveFailed"));
                        }
                    });
                }

                @Override
                public void err(String code2) {
                    toast("forbidden".equals(code2) ? Strings.t("subsForbidden") : Strings.t("saveFailed"));
                }
            });
        } catch (Exception e) {
            toast(Strings.t("saveFailed"));
        }
    }


    private LinearLayout fieldCol(String label) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        lp.setMarginEnd(Ui.dp(this, 8));
        c.setLayoutParams(lp);
        TextView l = Ui.text(this, label, 13, Ui.MUTED, true);
        l.setPadding(0, 0, 0, Ui.dp(this, 5));
        c.addView(l);
        return c;
    }

    private String randCode24() {
        final String alpha = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        SecureRandom rnd = new SecureRandom();
        StringBuilder sb = new StringBuilder(24);
        for (int i = 0; i < 24; i++) sb.append(alpha.charAt(rnd.nextInt(alpha.length())));
        return sb.toString();
    }

    private void generateCodes() {
        int idx = planSpinner == null ? 0 : Math.max(0, planSpinner.getSelectedItemPosition());
        String[] planKeys = {"month", "year", "lifetime"};
        String plan = planKeys[Math.min(idx, planKeys.length - 1)];
        long days = parseLong(daysEt == null ? "" : daysEt.getText().toString(), 30);
        long count = parseLong(countEt == null ? "" : countEt.getText().toString(), 1);
        if ("month".equals(plan)) days = 30;
        else if ("year".equals(plan)) days = 365;
        else days = 36500;
        if (days < 0) days = 0;
        if (days > 36500) days = 36500;
        if (count < 1) count = 1;
        if (count > 50) count = 50;
        JSONArray rows = new JSONArray();
        try {
            for (int i = 0; i < count; i++) {
                rows.put(new JSONObject()
                        .put("code", randCode24())
                        .put("tier", "premium")
                        .put("days", days));
            }
        } catch (Exception e) {
            toast(Strings.t("genFailed"));
            return;
        }
        genBtn.setEnabled(false);
        genBtn.setText(Strings.t("loading"));
        api.createCodes(rows, new ApiClient.Cb<JSONArray>() {
            @Override
            public void ok(JSONArray arr) {
                genBtn.setEnabled(true);
                genBtn.setText(Strings.t("genCodes"));
                toast(Strings.t("codesGenerated"));
                renderNewCodes(arr);
                loadCodes();
            }

            @Override
            public void err(String code) {
                genBtn.setEnabled(true);
                genBtn.setText(Strings.t("genCodes"));
                toast("forbidden".equals(code) ? Strings.t("subsForbidden") : Strings.t("genFailed"));
            }
        });
    }

    private void renderNewCodes(JSONArray arr) {
        if (newCodesBox == null) return;
        newCodesBox.removeAllViews();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            newCodesBox.addView(codeRow(o, true), Ui.margins(this, 0, 8));
        }
    }

    private void loadUsers(final String query) {
        userQuery = query;
        if (usersBox == null) return;
        usersBox.removeAllViews();
        usersBox.addView(emptyText(Strings.t("loading")));
        api.fetchProfiles(query, new ApiClient.Cb<JSONArray>() {
            @Override
            public void ok(JSONArray arr) {
                renderUsers(arr);
            }

            @Override
            public void err(String code) {
                if (usersBox == null) return;
                usersBox.removeAllViews();
                usersBox.addView(emptyText("forbidden".equals(code) ? Strings.t("subsForbidden") : Strings.t("usersNoConn")));
            }
        });
    }

    private void renderUsers(JSONArray arr) {
        if (usersBox == null) return;
        usersArr = arr;
        if (userFilter != null && !userFilter.isEmpty()) {
            JSONArray filtered = new JSONArray();
            long cutoff7 = System.currentTimeMillis() - 7L * 24 * 3600 * 1000;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                boolean match;
                if ("premium".equals(userFilter)) match = isPremiumActive(o);
                else if ("free".equals(userFilter)) match = !isPremiumActive(o);
                else if ("locked".equals(userFilter)) match = o.optBoolean("locked", false);
                else if ("active7".equals(userFilter)) match = parseIsoMillis(o.optString("updated_at", "")) >= cutoff7;
                else match = true;
                if (match) filtered.put(o);
            }
            arr = filtered;
        }
        usersBox.removeAllViews();
        if (arr.length() == 0) {
            usersBox.addView(emptyText(Strings.t("usersEmpty")));
            return;
        }
        int idx = 0;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            View uc = buildUserCard(o);
            usersBox.addView(uc);
            animateIn(uc, idx++);
        }
    }

    private Button actionBtn(String label, boolean primary, View.OnClickListener click) {
        Button b = Ui.smallButton(this, label, primary);
        b.setLayoutParams(btnLp());
        b.setOnClickListener(click);
        return b;
    }

    private View buildUserCard(final JSONObject o) {
        final String id = String.valueOf(o.opt("id"));
        final boolean locked = o.optBoolean("locked", false);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(Ui.bg(this, Ui.INSET, 14, this));
        int p = Ui.dp(this, 12);
        card.setPadding(p, p, p, p);
        card.setLayoutParams(Ui.margins(this, 0, 10));

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.addView(Ui.text(this, o.optString("name", ""), 15, Ui.TEXT, true));
        TextView emailTv = Ui.text(this, o.optString("email", ""), 13, Ui.MUTED, false);
        emailTv.setTextDirection(View.TEXT_DIRECTION_LTR);
        texts.addView(emailTv);
        LinearLayout.LayoutParams grow = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        head.addView(avatarView(o.optString("name", "")), avatarLp());
        head.addView(texts, grow);
        head.addView(planPill(o));
        if (locked) {
            TextView lk = Ui.pill(this, Strings.t("lockedBadge"), Ui.BORDER, Ui.RED);
            LinearLayout.LayoutParams ll = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            ll.setMarginStart(Ui.dp(this, 6));
            head.addView(lk, ll);
        }
        card.addView(head);

        TextView untilTv = Ui.text(this, planStatusLine(o), 13, Ui.MUTED, false);
        untilTv.setPadding(0, Ui.dp(this, 6), 0, 0);
        card.addView(untilTv);

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setLayoutParams(Ui.margins(this, 10, 0));
        actions.addView(actionBtn(Strings.t("grant30"), true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                grantDays(id, o, 30);
            }
        }));
        actions.addView(actionBtn(Strings.t("grant365"), true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                grantDays(id, o, 365);
            }
        }));
        actions.addView(actionBtn(Strings.t("permanent"), true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                patchUser(id, "premium", "2099-12-31T00:00:00Z", locked);
            }
        }));
        card.addView(actions);

        LinearLayout actions2 = new LinearLayout(this);
        actions2.setOrientation(LinearLayout.HORIZONTAL);
        actions2.setLayoutParams(Ui.margins(this, 8, 0));
        actions2.addView(actionBtn(Strings.t("makeFree"), false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                patchUser(id, "free", null, locked);
            }
        }));
        actions2.addView(actionBtn(locked ? Strings.t("unlockUser") : Strings.t("lockUser"), false,
                new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        String until = o.optString("pro_until", "");
                        patchUser(id, o.optString("plan", "free"),
                                (until == null || until.isEmpty()) ? null : until, !locked);
                    }
                }));
        card.addView(actions2);
        return card;
    }

    private void grantDays(final String id, final JSONObject profile, final int days) {
        long now = System.currentTimeMillis();
        long cur = parseIsoMillis(profile.optString("pro_until", ""));
        long base = Math.max(now, cur);
        String until = isoFromMillis(base + days * 24L * 3600L * 1000L);
        patchUser(id, "premium", until, profile.optBoolean("locked", false));
    }

    private void patchUser(final String id, String plan, String untilIso, boolean locked) {
        try {
            JSONObject payload = new JSONObject()
                    .put("plan", plan)
                    .put("pro_until", untilIso == null ? JSONObject.NULL : untilIso)
                    .put("locked", locked);
            api.patchProfile(id, payload, new ApiClient.Cb<JSONArray>() {
                @Override
                public void ok(JSONArray arr) {
                    toast(Strings.t("userSaved"));
                    loadUsers(userQuery);
                }

                @Override
                public void err(String code) {
                    toast("forbidden".equals(code) ? Strings.t("subsForbidden") : Strings.t("saveFailed"));
                }
            });
        } catch (Exception e) {
            toast(Strings.t("saveFailed"));
        }
    }

    private void loadCodes() {
        if (codesBox == null) return;
        api.fetchCodes(new ApiClient.Cb<JSONArray>() {
            @Override
            public void ok(JSONArray arr) {
                renderCodes(arr);
            }

            @Override
            public void err(String code) {
                if (codesBox == null) return;
                codesBox.removeAllViews();
                codesBox.addView(emptyText("forbidden".equals(code) ? Strings.t("subsForbidden") : Strings.t("usersNoConn")));
            }
        });
    }

    private void renderCodes(JSONArray arr) {
        if (codesBox == null) return;
        codesArr = arr;
        codesBox.removeAllViews();
        if (arr.length() == 0) {
            codesBox.addView(emptyText(Strings.t("codesEmpty")));
            return;
        }
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            View crow = codeRow(o, true);
            codesBox.addView(crow, Ui.margins(this, 0, 8));
            animateIn(crow, i);
        }
    }

    private String codeMeta(JSONObject o) {
        long days = o.optLong("days", 0);
        if (days <= 0 || days >= 36500) return Strings.t("permanent");
        String lbl = days >= 365 ? (Strings.en ? "Year" : "سنة") : (Strings.en ? "Month" : "شهر");
        return lbl + " · " + days + " " + Strings.t("codeDays");
    }

    private View codeRow(final JSONObject o, final boolean deletable) {
        final String code = o.optString("code", "");
        String usedBy = o.optString("used_by", "");
        String usedAt = o.optString("used_at", "");
        boolean used = (!usedBy.isEmpty() && !"null".equals(usedBy)) || (!usedAt.isEmpty() && !"null".equals(usedAt));
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.VERTICAL);
        row.setBackground(Ui.bg(this, Ui.INSET, 14, this));
        int p = Ui.dp(this, 12);
        row.setPadding(p, p, p, p);
        TextView codeTv = Ui.text(this, code, 16, Ui.TEXT, true);
        codeTv.setTypeface(android.graphics.Typeface.create("monospace", android.graphics.Typeface.BOLD));
        codeTv.setTextDirection(View.TEXT_DIRECTION_LTR);
        codeTv.setTextIsSelectable(true);
        row.addView(codeTv);
        TextView meta = Ui.text(this, codeMeta(o) + " · " + (used ? Strings.t("codeUsed") : Strings.t("codeUnused")),
                12, used ? Ui.MUTED : Ui.GREEN2, false);
        meta.setPadding(0, Ui.dp(this, 3), 0, 0);
        row.addView(meta);
        LinearLayout acts = new LinearLayout(this);
        acts.setOrientation(LinearLayout.HORIZONTAL);
        acts.setLayoutParams(Ui.margins(this, 8, 0));
        Button copyBtn = Ui.smallButton(this, Strings.t("copyCode"), false);
        copyBtn.setLayoutParams(btnLp());
        copyBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                copyText(code);
            }
        });
        acts.addView(copyBtn);
        if (!used) {
            Button giftBtn = Ui.smallButton(this, Strings.t("gift"), true);
            giftBtn.setLayoutParams(btnLp());
            giftBtn.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    openGiftPanel(o);
                }
            });
            acts.addView(giftBtn);
        }
        if (deletable && !used) {
            Button delBtn = Ui.smallButton(this, Strings.t("deleteCode"), false);
            delBtn.setLayoutParams(btnLp());
            delBtn.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    api.deleteCode(code, new ApiClient.Cb<Boolean>() {
                        @Override
                        public void ok(Boolean val) {
                            toast(Strings.t("codeDeleted"));
                            loadCodes();
                        }

                        @Override
                        public void err(String code2) {
                            toast(Strings.t("saveFailed"));
                        }
                    });
                }
            });
            acts.addView(delBtn);
        }
        row.addView(acts);
        return row;
    }

    private void copyText(String s) {
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("code", s));
        toast(Strings.t("copied"));
    }

    // ---------- statistics & active users ----------

    private void showStats() {
        showScreen("stats", buildStats(), "statsTitle");
        loadStats();
    }

    private View buildStats() {
        ScrollView sv = new ScrollView(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 16);
        col.setPadding(pad, pad, pad, Ui.dp(this, 24));
        col.addView(Ui.text(this, Strings.t("statsTitle"), 22, Ui.TEXT, true));
        TextView desc = Ui.text(this, Strings.t("statsDesc"), 13, Ui.MUTED, false);
        desc.setPadding(0, Ui.dp(this, 3), 0, 0);
        col.addView(desc);

        LinearLayout row1 = statRow(col);
        stTotal = statBox(row1, Strings.t("totalUsers"));
        stPremium = statBox(row1, Strings.t("premiumActive"));
        LinearLayout row2 = statRow(col);
        stFree = statBox(row2, Strings.t("freeUsers"));
        stLocked = statBox(row2, Strings.t("lockedUsers"));
        LinearLayout row3 = statRow(col);
        stA7 = statBox(row3, Strings.t("active7"));
        stA30 = statBox(row3, Strings.t("active30"));

        Button refreshBtn = Ui.button(this, Strings.t("refresh"), false);
        refreshBtn.setLayoutParams(Ui.margins(this, 16, 0));
        refreshBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                loadStats();
            }
        });
        col.addView(refreshBtn);
        sv.addView(col);
        return sv;
    }

    private LinearLayout statRow(LinearLayout parent) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setLayoutParams(Ui.margins(this, 12, 0));
        parent.addView(r);
        return r;
    }

    private TextView statBox(LinearLayout parent, String label) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.setBackground(Ui.bg(this, Ui.CARD, 16, this));
        box.setPadding(Ui.dp(this, 8), Ui.dp(this, 14), Ui.dp(this, 8), Ui.dp(this, 14));
        TextView value = Ui.text(this, "—", 26, Ui.GREEN2, true);
        value.setGravity(Gravity.CENTER_HORIZONTAL);
        TextView lab = Ui.text(this, label, 13, Ui.MUTED, false);
        lab.setGravity(Gravity.CENTER_HORIZONTAL);
        box.addView(value);
        box.addView(lab);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        lp.setMarginEnd(Ui.dp(this, 8));
        parent.addView(box, lp);
        return value;
    }

    private void setCount(TextView tv, int v) {
        if (tv != null) tv.setText(String.valueOf(v));
    }

    private void loadStats() {
        api.fetchAllProfiles(new ApiClient.Cb<JSONArray>() {
            @Override
            public void ok(JSONArray arr) {
                long now = System.currentTimeMillis();
                long d7 = now - 7L * 24 * 3600 * 1000;
                long d30 = now - 30L * 24 * 3600 * 1000;
                int premium = 0, free = 0, locked = 0, a7 = 0, a30 = 0;
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    if (isPremiumActive(o)) premium++;
                    else free++;
                    if (o.optBoolean("locked", false)) locked++;
                    long ua = parseIsoMillis(o.optString("updated_at", ""));
                    if (ua >= d7) a7++;
                    if (ua >= d30) a30++;
                }
                setCount(stTotal, arr.length());
                setCount(stPremium, premium);
                setCount(stFree, free);
                setCount(stLocked, locked);
                setCount(stA7, a7);
                setCount(stA30, a30);
            }

            @Override
            public void err(String code) {
                toast("forbidden".equals(code) ? Strings.t("subsForbidden") : Strings.t("usersNoConn"));
            }
        });
    }

    private void showActive() {
        showScreen("active", buildActive(), "activeTitle");
        loadActive();
    }

    private View buildActive() {
        ScrollView sv = new ScrollView(this);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 16);
        col.setPadding(pad, pad, pad, Ui.dp(this, 24));
        col.addView(Ui.text(this, Strings.t("activeTitle"), 22, Ui.TEXT, true));
        TextView desc = Ui.text(this, Strings.t("activeDesc"), 13, Ui.MUTED, false);
        desc.setPadding(0, Ui.dp(this, 3), 0, 0);
        col.addView(desc);
        Button refreshBtn = Ui.button(this, Strings.t("refresh"), false);
        refreshBtn.setLayoutParams(Ui.margins(this, 12, 0));
        refreshBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                loadActive();
            }
        });
        col.addView(refreshBtn);
        activeBox = new LinearLayout(this);
        activeBox.setOrientation(LinearLayout.VERTICAL);
        activeBox.setLayoutParams(Ui.margins(this, 12, 0));
        col.addView(activeBox);
        sv.addView(col);
        return sv;
    }

    private void loadActive() {
        if (activeBox == null) return;
        activeBox.removeAllViews();
        activeBox.addView(emptyText(Strings.t("loading")));
        api.fetchAllProfiles(new ApiClient.Cb<JSONArray>() {
            @Override
            public void ok(JSONArray arr) {
                renderActive(arr);
            }

            @Override
            public void err(String code) {
                if (activeBox == null) return;
                activeBox.removeAllViews();
                activeBox.addView(emptyText("forbidden".equals(code) ? Strings.t("subsForbidden") : Strings.t("usersNoConn")));
            }
        });
    }

    private void renderActive(JSONArray arr) {
        if (activeBox == null) return;
        activeBox.removeAllViews();
        long cutoff = System.currentTimeMillis() - 7L * 24 * 3600 * 1000;
        int shown = 0;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            long ua = parseIsoMillis(o.optString("updated_at", ""));
            if (ua < cutoff) continue;
            View ac = activeCard(o);
            activeBox.addView(ac, Ui.margins(this, 0, 10));
            animateIn(ac, shown);
            shown++;
        }
        if (shown == 0) activeBox.addView(emptyText(Strings.t("noActive")));
    }

    private View activeCard(JSONObject o) {
        LinearLayout card = Ui.card(this);
        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.addView(Ui.text(this, o.optString("name", ""), 15, Ui.TEXT, true));
        TextView em = Ui.text(this, o.optString("email", ""), 13, Ui.MUTED, false);
        em.setTextDirection(View.TEXT_DIRECTION_LTR);
        texts.addView(em);
        LinearLayout.LayoutParams grow = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        head.addView(avatarView(o.optString("name", "")), avatarLp());
        head.addView(texts, grow);
        head.addView(planPill(o));
        card.addView(head);
        TextView la = Ui.text(this, Strings.t("lastActive") + ": " + fmtDateTime(o.optString("updated_at", "")), 12, Ui.MUTED, false);
        la.setPadding(0, Ui.dp(this, 6), 0, 0);
        card.addView(la);
        return card;
    }
}
