package com.xamiy.admin;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.View;
import android.widget.LinearLayout;

/**
 * Hand-drawn vector icons (Canvas paths) — no emoji / symbol glyphs.
 * Every icon draws inside an 16% inset box so a fixed-size view looks optical-centered.
 */
public final class Icons {
    public static final int MENU = 1;
    public static final int CHEVRON = 2;
    public static final int MAIL = 3;
    public static final int SLIDERS = 4;
    public static final int BARCODE = 5;
    public static final int CHART = 6;
    public static final int PERSON = 7;
    public static final int GLOBE = 8;
    public static final int POWER = 9;
    public static final int CLOCK = 10;
    public static final int LOGOX = 11;
    public static final int FILTER = 12;

    private Icons() {
    }

    public static IconView create(Context c, int type, int color, int sizeDp) {
        IconView v = new IconView(c, type, color);
        int px = Ui.dp(c, sizeDp);
        v.desiredPx = px;
        v.setLayoutParams(new LinearLayout.LayoutParams(px, px));
        return v;
    }

    public static class IconView extends View {
        private final int type;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private int desiredPx = 0;

        public IconView(Context context, int type, int color) {
            super(context);
            this.type = type;
            paint.setColor(color);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeJoin(Paint.Join.ROUND);
        }

        @Override
        protected void onMeasure(int widthSpec, int heightSpec) {
            int w = resolveSize(desiredPx, widthSpec);
            int h = resolveSize(desiredPx, heightSpec);
            setMeasuredDimension(w, h);
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float w = getWidth();
            float h = getHeight();
            if (w <= 0 || h <= 0) return;
            float x0 = w * 0.16f, x1 = w * 0.84f;
            float y0 = h * 0.16f, y1 = h * 0.84f;
            float cx = (x0 + x1) / 2f;
            float cy = (y0 + y1) / 2f;
            float bw = x1 - x0;
            float bh = y1 - y0;
            float unit = Math.min(bw, bh);
            paint.setStrokeWidth(type == LOGOX ? unit * 0.20f : unit * 0.115f);
            paint.setStyle(Paint.Style.STROKE);

            switch (type) {
                case MENU: {
                    float[] ys = {0.26f, 0.50f, 0.74f};
                    for (float f : ys) {
                        float y = y0 + bh * f;
                        canvas.drawLine(x0, y, x1, y, paint);
                    }
                    break;
                }
                case CHEVRON: {
                    Path p = new Path();
                    p.moveTo(x0 + bw * 0.08f, y0 + bh * 0.30f);
                    p.lineTo(cx, y0 + bh * 0.72f);
                    p.lineTo(x1 - bw * 0.08f, y0 + bh * 0.30f);
                    canvas.drawPath(p, paint);
                    break;
                }
                case MAIL: {
                    canvas.drawRect(x0, y0 + bh * 0.14f, x1, y1 - bh * 0.14f, paint);
                    Path p = new Path();
                    p.moveTo(x0, y0 + bh * 0.18f);
                    p.lineTo(cx, y0 + bh * 0.56f);
                    p.lineTo(x1, y0 + bh * 0.18f);
                    canvas.drawPath(p, paint);
                    break;
                }
                case SLIDERS: {
                    float[] ys = {0.28f, 0.50f, 0.72f};
                    float[] knobX = {0.36f, 0.66f, 0.48f};
                    paint.setStyle(Paint.Style.STROKE);
                    for (float f : ys) {
                        float y = y0 + bh * f;
                        canvas.drawLine(x0, y, x1, y, paint);
                    }
                    paint.setStyle(Paint.Style.FILL);
                    for (int i = 0; i < 3; i++) {
                        float y = y0 + bh * ys[i];
                        float kx = x0 + bw * knobX[i];
                        canvas.drawCircle(kx, y, unit * 0.105f, paint);
                    }
                    paint.setStyle(Paint.Style.STROKE);
                    break;
                }
                case BARCODE: {
                    float[] bars = {0.10f, 0.045f, 0.13f, 0.05f, 0.09f, 0.045f, 0.14f, 0.05f};
                    float total = 0;
                    for (float b : bars) total += b;
                    float gap = 0.035f;
                    float scale = bw / (total + gap * (bars.length - 1));
                    float x = x0;
                    paint.setStyle(Paint.Style.FILL);
                    for (float b : bars) {
                        float barW = b * scale;
                        canvas.drawRect(x, y0 + bh * 0.06f, x + barW, y1 - bh * 0.06f, paint);
                        x += barW + gap * scale;
                    }
                    paint.setStyle(Paint.Style.STROKE);
                    break;
                }
                case CHART: {
                    paint.setStyle(Paint.Style.FILL);
                    float base = y1;
                    canvas.drawRect(x0 + bw * 0.06f, base - bh * 0.34f, x0 + bw * 0.26f, base, paint);
                    canvas.drawRect(x0 + bw * 0.40f, base - bh * 0.58f, x0 + bw * 0.60f, base, paint);
                    canvas.drawRect(x0 + bw * 0.74f, base - bh * 0.82f, x0 + bw * 0.94f, base, paint);
                    paint.setStyle(Paint.Style.STROKE);
                    canvas.drawLine(x0 - bw * 0.04f, base, x1 + bw * 0.04f, base, paint);
                    break;
                }
                case PERSON: {
                    paint.setStyle(Paint.Style.FILL);
                    canvas.drawCircle(cx, y0 + bh * 0.24f, unit * 0.17f, paint);
                    paint.setStyle(Paint.Style.STROKE);
                    RectF r = new RectF(x0 + bw * 0.04f, y0 + bh * 0.30f, x1 - bw * 0.04f, y1 + bh * 0.34f);
                    canvas.drawArc(r, 180f, 180f, false, paint);
                    break;
                }
                case GLOBE: {
                    float rad = unit * 0.46f;
                    canvas.drawCircle(cx, cy, rad, paint);
                    canvas.drawOval(cx - rad * 0.48f, cy - rad, cx + rad * 0.48f, cy + rad, paint);
                    canvas.drawLine(cx - rad, cy, cx + rad, cy, paint);
                    break;
                }
                case POWER: {
                    RectF r = new RectF(cx - rad(unit), cy - rad(unit) * 0.82f,
                            cx + rad(unit), cy + rad(unit) * 1.08f);
                    canvas.drawArc(r, -52f, 284f, false, paint);
                    canvas.drawLine(cx, y0 - bh * 0.02f, cx, y0 + bh * 0.34f, paint);
                    break;
                }
                case CLOCK: {
                    float rad = unit * 0.46f;
                    canvas.drawCircle(cx, cy, rad, paint);
                    canvas.drawLine(cx, cy, cx, cy - rad * 0.62f, paint);
                    canvas.drawLine(cx, cy, cx + rad * 0.48f, cy + rad * 0.28f, paint);
                    break;
                }
                case LOGOX: {
                    canvas.drawLine(x0 + bw * 0.10f, y0 + bh * 0.10f, x1 - bw * 0.10f, y1 - bh * 0.10f, paint);
                    canvas.drawLine(x1 - bw * 0.10f, y0 + bh * 0.10f, x0 + bw * 0.10f, y1 - bh * 0.10f, paint);
                    break;
                }
                case FILTER: {
                    Path p = new Path();
                    p.moveTo(x0, y0 + bh * 0.10f);
                    p.lineTo(x1, y0 + bh * 0.10f);
                    p.lineTo(cx + bw * 0.11f, y0 + bh * 0.50f);
                    p.lineTo(cx + bw * 0.11f, y1 - bh * 0.06f);
                    p.lineTo(cx - bw * 0.11f, y1 - bh * 0.06f);
                    p.lineTo(cx - bw * 0.11f, y0 + bh * 0.50f);
                    p.close();
                    canvas.drawPath(p, paint);
                    break;
                }
                default:
                    break;
            }
        }

        private float rad(float unit) {
            return unit * 0.44f;
        }
    }
}
