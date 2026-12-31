package com.xamiy.admin;

import android.content.Context;
import android.graphics.Typeface;
import android.content.res.ColorStateList;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Brand palette + small themed widget factories for the native admin app. */
public final class Ui {
    public static final int GREEN = 0xFF1D9E57;
    public static final int GREEN2 = 0xFF3ECF7A;
    public static final int BG = 0xFF040605;
    public static final int CARD = 0xFF0B100C;
    public static final int BORDER = 0xFF223128;
    public static final int TEXT = 0xFFEDF5EE;
    public static final int MUTED = 0xFF93A796;
    public static final int RED = 0xFFF87171;
    public static final int WHITE = 0xFFFFFFFF;
    public static final int INSET = 0xFF070B08;

    private Ui() {
    }

    public static int dp(Context c, float v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    /** @deprecated kept for outlineBg delegate; prefer bg(Context,int,float,Context). */
    public static GradientDrawable bg(int color, float radiusDp, Context c) {
        return bg(c, color, radiusDp, c);
    }

    public static GradientDrawable bg(Context c, int color, float radiusDp, Context ignored) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(c, radiusDp));
        return g;
    }

    public static GradientDrawable outlineBg(int color, int strokeColor, float radiusDp, Context c) {
        GradientDrawable g = bg(color, radiusDp, c);
        g.setStroke(dp(c, 1), strokeColor);
        return g;
    }

    /** Vertical gradient fill (top color first). */
    public static GradientDrawable gradientBg(Context c, int[] colors) {
        return new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, colors);
    }

    /** Native press ripple clipped to a rounded rect mask. */
    public static RippleDrawable rippleBg(Context c, GradientDrawable content, float radiusDp, int rippleColor) {
        GradientDrawable mask = new GradientDrawable();
        mask.setColor(0xFFFFFFFF);
        mask.setCornerRadius(dp(c, radiusDp));
        return new RippleDrawable(ColorStateList.valueOf(rippleColor), content, mask);
    }

    public static TextView text(Context c, String s, float sizeSp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(sizeSp);
        t.setTextColor(color);
        t.setTypeface(Typeface.create("sans-serif", bold ? Typeface.BOLD : Typeface.NORMAL));
        t.setLineSpacing(0, 1.15f);
        return t;
    }

    public static TextView pill(Context c, String s, int bgColor, int textColor) {
        TextView t = text(c, s, 12, textColor, true);
        t.setPadding(dp(c, 10), dp(c, 4), dp(c, 10), dp(c, 4));
        t.setBackground(bg(c, bgColor, 99, c));
        t.setSingleLine(true);
        return t;
    }

    public static Button button(Context c, String label, boolean primary) {
        Button b = new Button(c);
        b.setText(label);
        b.setTextSize(15);
        b.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        b.setAllCaps(false);
        b.setMinHeight(dp(c, 48));
        b.setMinimumHeight(dp(c, 48));
        b.setPadding(dp(c, 16), dp(c, 10), dp(c, 16), dp(c, 10));
        if (primary) {
            b.setBackground(rippleBg(c, bg(c, GREEN, 13, c), 13, 0x33FFFFFF));
            b.setTextColor(WHITE);
        } else {
            b.setBackground(rippleBg(c, outlineBg(0x00000000, GREEN, 13, c), 13, 0x261D9E57));
            b.setTextColor(GREEN2);
        }
        if (Build.VERSION.SDK_INT >= 21) b.setStateListAnimator(null);
        return b;
    }

    public static Button smallButton(Context c, String label, boolean primary) {
        Button b = button(c, label, primary);
        b.setTextSize(13);
        b.setMinHeight(dp(c, 40));
        b.setMinimumHeight(dp(c, 40));
        b.setPadding(dp(c, 12), dp(c, 7), dp(c, 12), dp(c, 7));
        return b;
    }

    public static EditText input(Context c, String hint, boolean multiline, boolean password) {
        EditText e = new EditText(c);
        e.setHint(hint);
        e.setTextSize(15);
        e.setTextColor(TEXT);
        e.setHintTextColor(MUTED);
        e.setBackground(outlineBg(INSET, BORDER, 13, c));
        e.setPadding(dp(c, 14), dp(c, 12), dp(c, 14), dp(c, 12));
        e.setSingleLine(!multiline);
        e.setMinHeight(dp(c, 50));
        if (!multiline) e.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_FULLSCREEN);
        if (password) e.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        else if (multiline) e.setInputType(android.text.InputType.TYPE_CLASS_TEXT
                | android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        if (multiline) e.setGravity(Gravity.TOP | Gravity.START);
        return e;
    }

    public static LinearLayout card(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setBackground(bg(c, CARD, 18, c));
        l.setElevation(dp(c, 2));
        int p = dp(c, 16);
        l.setPadding(p, p, p, p);
        return l;
    }

    public static View gap(Context c, int hDp) {
        View v = new View(c);
        v.setLayoutParams(new LinearLayout.LayoutParams(1, dp(c, hDp)));
        return v;
    }

    public static LinearLayout.LayoutParams margins(Context c, int topDp, int bottomDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(c, topDp);
        lp.bottomMargin = dp(c, bottomDp);
        return lp;
    }

    public static LinearLayout.LayoutParams weightLp(float w) {
        return new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, w);
    }
}
