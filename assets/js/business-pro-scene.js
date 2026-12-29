/* XAMİY Business Pro — a small 3D painter on a 2D canvas: camera, office room, people and buildings.
   World units are roughly metres; y points up; people face +z. */
window.BPScene = (function () {
'use strict';
const { sin, cos, PI, max, min, abs, atan2, hypot } = Math;

/* ---------- camera ---------- */
// cam = { tx, ty, tz, yaw, pitch, dist, f, cx, cy }
function basis(cam) {
  const sy = sin(cam.yaw), cyw = cos(cam.yaw), sp = sin(cam.pitch), cp = cos(cam.pitch);
  return {
    pos: [cam.tx + cam.dist * sy * cp, cam.ty + cam.dist * sp, cam.tz + cam.dist * cyw * cp],
    right: [cyw, 0, -sy], up: [-sy * sp, cp, -cyw * sp], fwd: [-sy * cp, -sp, -cyw * cp]
  };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function view(cam) {
  const b = basis(cam);
  const local = (p) => { const v = [p[0] - b.pos[0], p[1] - b.pos[1], p[2] - b.pos[2]]; return [dot(v, b.right), dot(v, b.up), dot(v, b.fwd)]; };
  const screen = (l) => { const z = max(0.15, l[2]); return { x: cam.cx + cam.f * l[0] / z, y: cam.cy - cam.f * l[1] / z, z: l[2], s: cam.f / z }; };
  const P = (p) => screen(local(p));
  // Point on the horizontal plane y = h under a screen position.
  const floorAt = (x, y, h = 0) => {
    const dx = (x - cam.cx) / cam.f, dy = -(y - cam.cy) / cam.f;
    const d = [0, 1, 2].map((i) => b.fwd[i] + b.right[i] * dx + b.up[i] * dy);
    if (abs(d[1]) < 1e-6) return null;
    const t = (h - b.pos[1]) / d[1];
    return t > 0 ? { x: b.pos[0] + d[0] * t, z: b.pos[2] + d[2] * t } : null;
  };
  return { cam, b, local, screen, P, floorAt };
}
// Focal length and centre that fit a list of points into a screen rectangle.
function fit(cam, points, rect) {
  const v = view(Object.assign({}, cam, { f: 1, cx: 0, cy: 0 }));
  const ps = points.map(v.P);
  const x0 = min(...ps.map((p) => p.x)), x1 = max(...ps.map((p) => p.x)), y0 = min(...ps.map((p) => p.y)), y1 = max(...ps.map((p) => p.y));
  const f = min(rect.w / (x1 - x0 || 1), rect.h / (y1 - y0 || 1));
  return Object.assign({}, cam, { f, cx: rect.x + rect.w / 2 - f * (x0 + x1) / 2, cy: rect.y + rect.h / 2 - f * (y0 + y1) / 2 });
}

/* ---------- drawing helpers ---------- */
function shade(color, k) { // k < 0 darker, k > 0 lighter
  const n = parseInt(color.slice(1), 16), t = k < 0 ? 0 : 255, a = abs(k);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((x) => Math.round(x + (t - x) * a));
  return '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('');
}
function path(ctx, pts, close = true) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  if (close) ctx.closePath();
}
// A filled polygon given in world points, clipped against the near plane.
function poly(ctx, v, pts, fill, stroke, lw = 1) {
  const loc = pts.map(v.local), out = [], NEAR = 0.3;
  loc.forEach((a, i) => {
    const b = loc[(i + 1) % loc.length];
    if (a[2] >= NEAR) out.push(a);
    if ((a[2] >= NEAR) !== (b[2] >= NEAR)) { const t = (NEAR - a[2]) / (b[2] - a[2]); out.push([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t)); }
  });
  if (out.length < 3) return null;
  const s = out.map(v.screen);
  path(ctx, s);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  return s;
}
function line(ctx, v, a, b, color, width) {
  const p = v.P(a), q = v.P(b);
  if (p.z < 0.3 || q.z < 0.3) return;
  ctx.strokeStyle = color; ctx.lineWidth = max(0.5, width * (p.s + q.s) / 2); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
}
// Draws 2D content (text, a mini screen) on a flat surface in the world. 100 local px = 1 unit.
function onPlane(ctx, v, origin, right, down, w, h, draw) {
  const o = v.P(origin), r = v.P([0, 1, 2].map((i) => origin[i] + right[i] * w)), d = v.P([0, 1, 2].map((i) => origin[i] + down[i] * h));
  if (o.z < 0.3 || r.z < 0.3 || d.z < 0.3) return false;
  const a = (r.x - o.x) / (w * 100), b = (r.y - o.y) / (w * 100), c = (d.x - o.x) / (h * 100), e = (d.y - o.y) / (h * 100);
  if (a * e - b * c <= 0.0001) return false; // seen from behind
  ctx.save(); ctx.transform(a, b, c, e, o.x, o.y); draw(ctx, w * 100, h * 100); ctx.restore();
  return true;
}
// A box standing on the floor plan, with only the faces that look at the camera.
function box(ctx, v, x, y, z, w, h, d, color, opts = {}) {
  const x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2, c = v.b.pos;
  const faces = [
    { n: 'front', see: c[2] > z1, k: 0, pts: [[x0, y1, z1], [x1, y1, z1], [x1, y, z1], [x0, y, z1]] },
    { n: 'back', see: c[2] < z0, k: -0.22, pts: [[x1, y1, z0], [x0, y1, z0], [x0, y, z0], [x1, y, z0]] },
    { n: 'right', see: c[0] > x1, k: -0.3, pts: [[x1, y1, z1], [x1, y1, z0], [x1, y, z0], [x1, y, z1]] },
    { n: 'left', see: c[0] < x0, k: -0.14, pts: [[x0, y1, z0], [x0, y1, z1], [x0, y, z1], [x0, y, z0]] },
    { n: 'top', see: c[1] > y1, k: 0.16, pts: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]] }
  ];
  faces.forEach((f) => {
    if (!f.see) return;
    poly(ctx, v, f.pts, opts.flat || shade(color, f.k), opts.edge || null, 1);
    opts.face?.(f.n, f.pts);
  });
}
function circle(ctx, x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, max(0.1, r), 0, PI * 2); ctx.fillStyle = fill; ctx.fill(); }
function ellipse(ctx, x, y, rx, ry, fill, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, max(0.1, rx), max(0.1, ry), rot, 0, PI * 2); ctx.fillStyle = fill; ctx.fill(); }
function radial(ctx, x, y, r, inner, outer) { const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.15); g.addColorStop(0, inner); g.addColorStop(1, outer); return g; }
function linear(ctx, x0, y0, x1, y1, stops) { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }
const softShadow = (ctx, v, x, z, rx, rz, alpha = 0.28) => {
  const ring = (k) => Array.from({ length: 16 }, (_, i) => [x + cos(i / 16 * PI * 2) * rx * k, 0.005, z + sin(i / 16 * PI * 2) * rz * k]);
  [[1.25, alpha * 0.3], [1, alpha * 0.45], [0.7, alpha * 0.55]].forEach(([k, a]) => poly(ctx, v, ring(k), `rgba(0,0,0,${a})`));
};

/* ---------- head ---------- */
// A head is a sphere; features are points on it, so every camera angle shows the right side of the face.
function headDrawer(ctx, v, c, r, yaw = 0) {
  const n = (phi, lat) => [sin(phi) * cos(lat), sin(lat), cos(phi) * cos(lat)];
  const P = (phi, lat, k = 1) => {
    const d = n(phi + yaw, lat), sx = dot(d, v.b.right), sy = dot(d, v.b.up), facing = -dot(d, v.b.fwd);
    return { x: c.x + sx * r * k, y: c.y - sy * r * k * 1.08, see: facing };
  };
  // Outline of a patch on the sphere; parts turned away are pushed to the silhouette.
  const patch = (points, fill) => {
    const ps = points.map(([phi, lat, k]) => {
      const p = P(phi, lat, k);
      if (p.see < 0) { const dx = p.x - c.x, dy = p.y - c.y, len = hypot(dx, dy) || 1; return { x: c.x + dx / len * r, y: c.y + dy / len * r, see: p.see }; }
      return p;
    });
    if (ps.filter((p) => p.see > 0).length < ps.length * 0.12) return false;
    path(ctx, ps); ctx.fillStyle = fill; ctx.fill();
    return true;
  };
  return { P, patch };
}
const ring = (cphi, clat, wphi, hlat, n = 28) => Array.from({ length: n }, (_, i) => { const t = i / n * PI * 2; return [cphi + cos(t) * wphi, clat + sin(t) * hlat]; });

function head(ctx, v, c, r, look, t, seed, talking, expr) {
  const { skin, hair, hairColor, shirt } = look;
  const h = headDrawer(ctx, v, c, r, expr && expr.yaw ? expr.yaw : 0);
  const skinFill = radial(ctx, c.x, c.y, r * 1.1, shade(skin, 0.18), shade(skin, -0.2));
  const hairFill = radial(ctx, c.x, c.y - r * 0.2, r * 1.3, shade(hairColor, 0.25), shade(hairColor, -0.3));
  const cloth = radial(ctx, c.x, c.y, r * 1.6, shade(shirt, 0.12), shade(shirt, -0.45));
  const ear = (side) => {
    if (hair === 'hijab' || hair === 'long') return;
    const p = h.P(side * PI / 2, -0.04, 1.02);
    if (p.see > -0.25) { ellipse(ctx, p.x, p.y, r * (0.09 + 0.08 * max(0, p.see)), r * 0.2, shade(skin, -0.12)); ellipse(ctx, p.x, p.y, r * 0.05, r * 0.1, shade(skin, -0.3)); }
  };
  [-1, 1].forEach((s) => { if (h.P(s * PI / 2, 0).see <= 0.15) ear(s); });
  // skull
  const covered = hair !== 'bald';
  ctx.beginPath(); ctx.ellipse(c.x, c.y - (covered ? r * 0.04 : 0), r * (covered ? 1.05 : 1), r * (covered ? 1.14 : 1.08), 0, 0, PI * 2);
  ctx.fillStyle = hair === 'hijab' ? cloth : covered ? hairFill : skinFill; ctx.fill();
  // face (with a slightly narrower chin)
  const small = hair === 'hijab';
  const face = Array.from({ length: 36 }, (_, i) => {
    const a = i / 36 * PI * 2, s = sin(a);
    const lat = s > 0 ? s * (small ? 0.5 : hair === 'bald' ? 1.0 : 0.6) : s * (small ? 0.95 : 1.12);
    const wide = s > 0 ? (small ? 0.82 : 1.12) : (small ? 0.82 : 1.12) * (1 + s * 0.38);
    return [cos(a) * wide, lat];
  });
  const hasFace = h.patch(face, skinFill);
  if (covered && !small && hasFace) { // hairline
    const fringe = hair === 'side' ? [[-1.2, 0.25], [-0.7, 0.55], [0.1, 0.5], [0.75, 0.28], [1.15, 0.05], [1.2, 0.8], [0, 1.2], [-1.2, 0.8]]
      : [[-1.15, 0.1], [-0.9, 0.45], [-0.3, 0.6], [0.3, 0.58], [0.9, 0.45], [1.15, 0.1], [1.25, 0.8], [0, 1.25], [-1.25, 0.8]];
    h.patch(fringe, hairFill);
  }
  if (hair === 'curly') {
    for (let i = 0; i < 34; i++) {
      const phi = (i * 2.4) % (PI * 2) - PI, lat = 0.5 + ((i * 7) % 10) / 12;
      const p = h.P(phi, lat, 1.07);
      if (p.see > -0.35) circle(ctx, p.x, p.y, r * 0.2, radial(ctx, p.x, p.y, r * 0.2, shade(hairColor, 0.2), shade(hairColor, -0.25)));
    }
  }
  if (hair === 'bun') { const p = h.P(PI, 0.85, 1.25); circle(ctx, p.x, p.y, r * 0.38, radial(ctx, p.x, p.y, r * 0.38, shade(hairColor, 0.2), shade(hairColor, -0.3))); }
  [-1, 1].forEach((s) => { if (h.P(s * PI / 2, 0).see > 0.15) ear(s); });

  const blink = ((t / 1000 + seed) % 4.3) < 0.13;
  if (look.beard) {
    h.patch([[-1.05, -0.2], [-0.75, -0.75], [-0.3, -1.05], [0.3, -1.05], [0.75, -0.75], [1.05, -0.2], [0.55, -0.44], [0.24, -0.34], [-0.24, -0.34], [-0.55, -0.44]], shade(hairColor, -0.05));
  }
  [-1, 1].forEach((s) => {
    const p = h.P(s * 0.4, 0.04);
    if (p.see < 0.12) return;
    const w = r * 0.155 * min(1, p.see + 0.25);
    ellipse(ctx, p.x, p.y, w, r * 0.115, shade(skin, -0.14)); // socket
    if (blink) { ctx.strokeStyle = shade(skin, -0.5); ctx.lineWidth = r * 0.035; ctx.beginPath(); ctx.moveTo(p.x - w, p.y); ctx.lineTo(p.x + w, p.y); ctx.stroke(); }
    else {
      ellipse(ctx, p.x, p.y, w * 0.92, r * 0.075, '#f7f4ef');
      circle(ctx, p.x, p.y, min(w * 0.6, r * 0.068), '#4a3224'); circle(ctx, p.x, p.y, min(w * 0.3, r * 0.033), '#120c0a'); circle(ctx, p.x - r * 0.022, p.y - r * 0.024, r * 0.018, '#fff');
      ctx.strokeStyle = shade(skin, -0.62); ctx.lineWidth = r * 0.038; ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.012, w, r * 0.093, 0, PI * 1.08, PI * 1.92); ctx.stroke();
    }
    const a = h.P(s * 0.2, 0.21), m = h.P(s * 0.4, 0.27), b = h.P(s * 0.62, 0.21);
    const browUp = ((expr && expr.cheer ? expr.cheer : 0) + (expr && expr.yawn ? expr.yawn * 0.6 : 0)) * r * 0.07;
    if (m.see > 0.1) { ctx.strokeStyle = shade(hair === 'bald' || small ? '#4a372c' : hairColor, -0.1); ctx.lineWidth = r * 0.062; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a.x, a.y - browUp); ctx.quadraticCurveTo(m.x, m.y - r * 0.02 - browUp, b.x, b.y - browUp); ctx.stroke(); }
  });
  const nose = h.P(0, -0.22, 1.13), bridge = h.P(0, 0.06, 1.01), left = h.P(-0.14, -0.25, 1.02), right = h.P(0.14, -0.25, 1.02);
  if (nose.see > 0) {
    ctx.strokeStyle = shade(skin, -0.28); ctx.lineWidth = r * 0.038; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bridge.x, bridge.y); ctx.quadraticCurveTo((bridge.x + nose.x) / 2 + (nose.x - c.x) * 0.1, (bridge.y + nose.y) / 2, nose.x, nose.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(left.x, left.y); ctx.quadraticCurveTo(nose.x, nose.y + r * 0.08, right.x, right.y); ctx.stroke();
    ellipse(ctx, nose.x, nose.y - r * 0.03, r * 0.04, r * 0.035, 'rgba(255,255,255,.22)');
  }
  const ml = h.P(-0.28, -0.5), mc = h.P(0, -0.5, 1.02), mr = h.P(0.28, -0.5);
  if (mc.see > 0.1) {
    const open = talking ? abs(sin(t / 85)) * r * 0.09 + r * 0.015 : (expr && expr.yawn ? expr.yawn * r * 0.17 : 0);
    if (open) { ctx.fillStyle = '#4c1d1f'; ctx.beginPath(); ctx.moveTo(ml.x, ml.y); ctx.quadraticCurveTo(mc.x, mc.y - r * 0.03, mr.x, mr.y); ctx.quadraticCurveTo(mc.x, mc.y + open * 2 + r * 0.06, ml.x, ml.y); ctx.fill(); }
    ctx.lineWidth = r * 0.055; ctx.strokeStyle = '#9d4f4a'; ctx.beginPath(); ctx.moveTo(ml.x, ml.y); ctx.quadraticCurveTo(mc.x, mc.y + r * 0.035, mr.x, mr.y); ctx.stroke();
    ctx.lineWidth = r * 0.06; ctx.strokeStyle = '#bd6a63'; ctx.beginPath(); ctx.moveTo(ml.x, ml.y + r * 0.01); ctx.quadraticCurveTo(mc.x, mc.y + r * 0.14 + open * 1.7, mr.x, mr.y + r * 0.01); ctx.stroke();
  }
  if (h.P(0, -0.1).see > 0.35) [-1, 1].forEach((s) => { const p = h.P(s * 0.58, -0.34, 1.03); if (p.see > 0.15) ellipse(ctx, p.x, p.y, r * 0.15 * min(1, p.see + 0.2), r * 0.09, 'rgba(232,122,106,.26)'); });
  if (look.glasses) {
    ctx.strokeStyle = '#1b2030'; ctx.lineWidth = r * 0.042;
    const eyes = [-1, 1].map((s) => h.P(s * 0.4, 0.04, 1.07));
    eyes.forEach((p) => { if (p.see > 0.1) { ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.2 * min(1, p.see + 0.2), r * 0.155, 0, 0, PI * 2); ctx.stroke(); ctx.fillStyle = 'rgba(190,220,255,.14)'; ctx.fill(); } });
    [-1, 1].forEach((s, i) => { const a = h.P(s * 0.62, 0.07, 1.07), b = h.P(s * PI / 2, 0.02, 1.04); if (a.see > 0 && b.see > -0.3) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); } });
    if (eyes[0].see > 0.1 && eyes[1].see > 0.1) { const a = h.P(-0.18, 0.07, 1.08), b = h.P(0.18, 0.07, 1.08); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
}

/* ---------- person at a desk ---------- */
function person(ctx, v, x, z, look, opts) {
  const { t, seed, still, talking } = opts, breathe = still ? 0 : sin(t / 900 + seed) * 0.006;
  const G = opts.gesture || null, gp = G ? sin(min(1, max(0, G.p)) * PI) : 0;
  const toCam = atan2(v.b.pos[0] - x, v.b.pos[2] - z), face = cos(toCam), turn = sin(toCam);
  const front = face > -0.1;
  const gKind = G ? G.kind : '', gP = G ? G.p : 0;
  const bounce = gKind === 'cheer' ? -abs(sin(gP * PI * 2.5)) * 0.055 : 0;
  const leanZ = gKind === 'stretch' ? -0.055 * gp : gKind === 'yawn' ? -0.04 * gp : 0;
  const headDy = (gKind === 'nod' ? sin(gP * PI * 3) * 0.022 : 0) + (gKind === 'think' ? -0.012 * gp : 0);
  const headDx = (gKind === 'think' ? 0.03 * gp : 0) + (gKind === 'wave' ? sin(t / 170) * 0.012 * gp : 0);
  const c = v.P([x + headDx, 1.43 + breathe + bounce - headDy + (gKind === 'stretch' ? 0.02 * gp : 0), z + leanZ]), neck = v.P([x + headDx * 0.5, 1.2 + breathe + bounce + (gKind === 'stretch' ? 0.012 * gp : 0), z + leanZ * 0.6]), waist = v.P([x, 0.66 + bounce, z + leanZ * 0.3]), s = neck.s;
  if (c.z < 0.3) return null;
  const half = s * (0.19 + 0.09 * abs(face)), r = c.s * 0.158;
  const cloth = look.shirt, skin = look.skin;
  const longHair = () => {
    if (look.hair !== 'long' && look.hair !== 'hijab') return;
    const color = look.hair === 'long' ? look.hairColor : shade(look.shirt, -0.12);
    const w = r * (look.hair === 'long' ? 1.25 : 1.3), low = neck.y + s * (look.hair === 'long' ? 0.14 : 0.2);
    ctx.fillStyle = linear(ctx, c.x - w, 0, c.x + w, 0, [[0, shade(color, -0.3)], [0.4, shade(color, 0.1)], [1, shade(color, -0.35)]]);
    ctx.beginPath(); ctx.moveTo(c.x - w, c.y);
    ctx.bezierCurveTo(c.x - w, c.y - r * 1.6, c.x + w, c.y - r * 1.6, c.x + w, c.y);
    ctx.bezierCurveTo(c.x + w * 1.05, c.y + r, c.x + w * 1.3, low, c.x + w * 0.7, low + r * 0.2);
    ctx.quadraticCurveTo(c.x, low - r * 0.1, c.x - w * 0.7, low + r * 0.2);
    ctx.bezierCurveTo(c.x - w * 1.3, low, c.x - w * 1.05, c.y + r, c.x - w, c.y);
    ctx.fill();
  };
  const torso = () => {
    ctx.fillStyle = linear(ctx, neck.x - half, 0, neck.x + half, 0, [[0, shade(cloth, -0.28)], [0.38, shade(cloth, 0.1)], [1, shade(cloth, -0.42)]]);
    ctx.beginPath();
    ctx.moveTo(waist.x - half * 0.74, waist.y);
    ctx.bezierCurveTo(waist.x - half * 0.8, (waist.y + neck.y) / 2, neck.x - half * 1.08, neck.y + s * 0.2, neck.x - half * 0.92, neck.y + s * 0.085);
    ctx.quadraticCurveTo(neck.x - half * 0.75, neck.y - s * 0.005, neck.x - s * 0.07, neck.y - s * 0.02);
    ctx.lineTo(neck.x + s * 0.07, neck.y - s * 0.02);
    ctx.quadraticCurveTo(neck.x + half * 0.75, neck.y - s * 0.005, neck.x + half * 0.92, neck.y + s * 0.085);
    ctx.bezierCurveTo(neck.x + half * 1.08, neck.y + s * 0.2, waist.x + half * 0.8, (waist.y + neck.y) / 2, waist.x + half * 0.74, waist.y);
    ctx.closePath(); ctx.fill();
  };
  const collar = () => {
    if (face < 0.25 || look.hair === 'hijab') return;
    const ox = neck.x - turn * s * 0.05, w = s * 0.085 * face, top = neck.y - s * 0.015, low = neck.y + s * 0.3;
    path(ctx, [{ x: ox - w, y: top }, { x: ox + w, y: top }, { x: ox, y: low }]); ctx.fillStyle = '#f4f6fb'; ctx.fill();
    path(ctx, [{ x: ox - s * 0.014, y: top + s * 0.05 }, { x: ox + s * 0.014, y: top + s * 0.05 }, { x: ox + s * 0.026, y: low - s * 0.06 }, { x: ox, y: low - s * 0.015 }, { x: ox - s * 0.026, y: low - s * 0.06 }]); ctx.fillStyle = shade(cloth, -0.55); ctx.fill();
    [-1, 1].forEach((k) => { // lapels
      path(ctx, [{ x: ox + k * w, y: top }, { x: ox + k * w * 2.1, y: top + s * 0.07 }, { x: ox + k * w * 1.25, y: top + s * 0.12 }, { x: ox, y: low + s * 0.02 }]);
      ctx.fillStyle = shade(cloth, -0.16); ctx.fill(); ctx.strokeStyle = shade(cloth, -0.5); ctx.lineWidth = max(0.5, s * 0.004); ctx.stroke();
    });
  };
  const badge = () => {
    if (face < 0.3 || look.hair === 'hijab') return;
    const bp = v.P([x + (turn >= 0 ? 0.13 : -0.13), 0.98 + bounce, z + leanZ + 0.17]);
    if (bp.z < 0.3) return;
    const bw = s * 0.1, bh = s * 0.065;
    ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = shade(cloth, -0.5); ctx.lineWidth = max(0.6, s * 0.004);
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bp.x - bw / 2, bp.y - bh / 2, bw, bh, bh * 0.3) : ctx.rect(bp.x - bw / 2, bp.y - bh / 2, bw, bh); ctx.fill(); ctx.stroke();
    ctx.fillStyle = shade(cloth, 0.05); ctx.fillRect(bp.x - bw * 0.32, bp.y - bh * 0.18, bw * 0.64, bh * 0.14);
    ctx.fillStyle = 'rgba(30,35,60,.35)'; ctx.fillRect(bp.x - bw * 0.32, bp.y + bh * 0.08, bw * 0.45, bh * 0.1);
  };
  const neckShape = () => {
    const w = s * 0.062;
    ctx.fillStyle = look.hair === 'hijab' ? shade(cloth, -0.1) : linear(ctx, neck.x, c.y, neck.x, neck.y + s * 0.02, [[0, shade(skin, -0.38)], [1, shade(skin, -0.1)]]);
    ctx.beginPath(); ctx.moveTo(c.x - w, c.y + r * 0.6); ctx.lineTo(neck.x - w * 1.15, neck.y); ctx.quadraticCurveTo(neck.x, neck.y + s * 0.035, neck.x + w * 1.15, neck.y); ctx.lineTo(c.x + w, c.y + r * 0.6); ctx.closePath(); ctx.fill();
  };
  return {
    body() {
      if (front) longHair();
      torso(); neckShape(); collar(); badge();
      head(ctx, v, c, r, look, t, seed, talking, { yawn: gKind === 'yawn' ? gp : 0, cheer: gKind === 'cheer' ? gp : 0 });
      if (!front) longHair();
    },
    arms() {
      const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
      [-1, 1].forEach((k, i) => {
        const tap = still || !opts.working ? 0 : max(0, sin(t / 130 + seed + i * 2.4)) * 0.022;
        const shoulder = [x + k * 0.235, 1.11 + breathe + bounce, z + leanZ * 0.4];
        let elbow = [x + k * 0.33, 0.84 + bounce, z + 0.13], wrist = [x + k * 0.17, 0.81 + tap + bounce, z + 0.34], hand = [x + k * 0.13, 0.795 + tap + bounce, z + 0.42];
        const pose = (e2, w2, h2) => { elbow = lerp3(elbow, e2, gp); wrist = lerp3(wrist, w2, gp); hand = lerp3(hand, h2, gp); };
        if (G) {
          if (gKind === 'wave' && k > 0) pose([x + 0.4, 1.4 + bounce, z + 0.02], [x + 0.37 + sin(t / 95) * 0.07, 1.66 + bounce, z + 0.07], [x + 0.37 + sin(t / 95) * 0.09, 1.78 + bounce, z + 0.09]);
          else if (gKind === 'stretch') pose([x + k * 0.44, 1.28 + bounce, z - 0.04], [x + k * 0.52, 1.56 + bounce, z - 0.08], [x + k * 0.54, 1.66 + bounce, z - 0.09]);
          else if (gKind === 'cheer') pose([x + k * 0.38, 1.38 + bounce, z], [x + k * 0.4, 1.62 + bounce, z + 0.04], [x + k * 0.42, 1.72 + bounce, z + 0.05]);
          else if (gKind === 'think' && k > 0) pose([x + 0.32, 0.98 + bounce, z + 0.18], [x + 0.1, 1.22 + bounce, z + 0.24], [x + 0.08, 1.3 + bounce, z + 0.22]);
          else if (gKind === 'sip' && k < 0) { const lift = sin(min(1, gP) * PI); pose([x - 0.34, 0.92 + bounce, z + 0.3], [x - 0.6 + lift * 0.42, 0.95 + lift * 0.3 + bounce, z + 0.45 - lift * 0.12], [x - 0.6 + lift * 0.44, 0.98 + lift * 0.32 + bounce, z + 0.45 - lift * 0.12]); }
        }
        line(ctx, v, shoulder, elbow, shade(cloth, -0.2), 0.11);
        line(ctx, v, elbow, wrist, shade(cloth, -0.08), 0.088);
        line(ctx, v, [wrist[0] - k * 0.015, wrist[1], wrist[2] - 0.02], wrist, '#eef1f8', 0.078);
        line(ctx, v, wrist, hand, shade(skin, -0.05), 0.068);
        const hd = [hand[0] - wrist[0], hand[1] - wrist[1], hand[2] - wrist[2]], hl = hypot(hd[0], hd[1], hd[2]) || 1, hn = [hd[0] / hl, hd[1] / hl, hd[2] / hl];
        [-0.022, 0, 0.022].forEach((o) => line(ctx, v, [hand[0] + o, hand[1], hand[2]], [hand[0] + hn[0] * 0.055 + o * 1.2, hand[1] + hn[1] * 0.055 - 0.012, hand[2] + hn[2] * 0.055 + 0.02], shade(skin, -0.08), 0.019));
      });
    },
    head: { x: c.x, y: c.y, r: r * 1.25 }, chest: { x: neck.x - half, y: neck.y, w: half * 2, h: max(1, waist.y - neck.y) }
  };
}

/* ---------- desk station ---------- */
const MONITOR = { dx: 0.56, dz: 0.5, a: 0.62, w: 0.62, h: 0.37, y: 0.93 };
function monitorFrame(x, z) {
  const n = [-sin(MONITOR.a), 0, -cos(MONITOR.a)], right = [n[2], 0, -n[0]]; // viewer's right when looking at the screen
  const c = [x + MONITOR.dx, MONITOR.y + MONITOR.h / 2, z + MONITOR.dz];
  return { n, right, c, origin: [c[0] - right[0] * MONITOR.w / 2, c[1] + MONITOR.h / 2, c[2] - right[2] * MONITOR.w / 2] };
}
function station(ctx, v, s, opts) {
  const { x, z, look } = s, { t } = opts;
  const camSide = v.b.pos[2] >= z + 0.2 ? 'front' : 'back';
  if (opts.highlight) {
    const pts = Array.from({ length: 28 }, (_, i) => [x + cos(i / 28 * PI * 2) * 1.05, 0.012, z + 0.3 + sin(i / 28 * PI * 2) * 0.85]);
    poly(ctx, v, pts, 'rgba(108,140,255,.2)', opts.highlight, 2.5);
  }
  softShadow(ctx, v, x, z + 0.3, 0.95, 0.66);
  const figure = opts.hidePerson ? null : person(ctx, v, x, z, look, opts);
  const chairBase = () => {
    [0, 1, 2, 3, 4].forEach((i) => { const a = i / 5 * PI * 2; line(ctx, v, [x, 0.09, z - 0.12], [x + sin(a) * 0.34, 0.05, z - 0.12 + cos(a) * 0.34], '#1b1f2e', 0.055); });
    line(ctx, v, [x, 0.08, z - 0.12], [x, 0.5, z - 0.12], '#555d75', 0.07);
    box(ctx, v, x, 0.5, z - 0.08, 0.56, 0.09, 0.48, '#232a40');
  };
  const chairBack = () => {
    const y0 = 0.62, y1 = 1.33, zz = z - 0.27, w = 0.29;
    const shape = (d) => [[x - w * 0.82, y1, zz + d], [x + w * 0.82, y1, zz + d], [x + w, y1 - 0.12, zz + d], [x + w * 0.9, y0, zz + d], [x - w * 0.9, y0, zz + d], [x - w, y1 - 0.12, zz + d]];
    poly(ctx, v, shape(-0.05), '#161b2c');
    const pts = poly(ctx, v, shape(0.02), '#2c3450', '#3d476a', 1);
    if (pts) line(ctx, v, [x, y0, zz - 0.04], [x, 0.55, z - 0.12], '#555d75', 0.06);
  };
  const desk = () => {
    const wood = s.wood || '#a7764e';
    const legs = () => [[-0.8, 0.12], [0.8, 0.12], [-0.8, 0.82], [0.8, 0.82]].forEach(([dx, dz]) => line(ctx, v, [x + dx, 0, z + dz], [x + dx, 0.72, z + dz], '#2e3447', 0.06));
    const panel = () => {
      box(ctx, v, x, 0.2, z + 0.82, 1.62, 0.5, 0.04, shade(wood, -0.25));
      if (camSide === 'front') onPlane(ctx, v, [x - 0.5, 0.62, z + 0.845], [1, 0, 0], [0, -1, 0], 1, 0.32, (g, w, h) => {
        g.fillStyle = '#f8fafc'; g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, h, 7) : g.rect(0, 0, w, h); g.fill();
        g.textAlign = 'center'; g.direction = opts.dir; g.fillStyle = '#1d2440'; g.font = '700 14px ' + opts.font; g.fillText(s.name, w / 2, 15, w - 8);
        g.fillStyle = '#5b6580'; g.font = '10px ' + opts.font; g.fillText(s.title, w / 2, 27, w - 8);
      });
    };
    const top = () => {
      box(ctx, v, x, 0.72, z + 0.47, 1.76, 0.055, 0.82, wood);
      for (let i = 1; i < 4; i++) line(ctx, v, [x - 0.86, 0.777, z + 0.06 + i * 0.2], [x + 0.86, 0.777, z + 0.06 + i * 0.2], 'rgba(60,35,20,.18)', 0.006);
    };
    legs();
    if (camSide === 'front') { top(); panel(); } else { panel(); top(); }
  };
  const items = () => {
    box(ctx, v, x, 0.776, z + 0.36, 0.5, 0.018, 0.17, '#242a3d');
    for (let i = 0; i < 3; i++) line(ctx, v, [x - 0.22, 0.797, z + 0.31 + i * 0.05], [x + 0.22, 0.797, z + 0.31 + i * 0.05], 'rgba(255,255,255,.22)', 0.012);
    box(ctx, v, x - 0.6, 0.776, z + 0.45, 0.11, 0.13, 0.11, look.shirt);
    if (opts.working && !opts.still) {
      const k = (t / 1400 + opts.seed) % 1, p = v.P([x - 0.6, 0.93 + k * 0.2, z + 0.45]);
      if (p.z > 0.3) circle(ctx, p.x + sin(k * 7) * p.s * 0.02, p.y, p.s * (0.018 + k * 0.02), `rgba(255,255,255,${0.3 * (1 - k)})`);
    }
    box(ctx, v, x + 0.62, 0.776, z + 0.22, 0.22, 0.03, 0.28, '#e8ebf4');
  };
  let screenQuad = null;
  const monitor = () => {
    const m = monitorFrame(x, z);
    line(ctx, v, [m.c[0], 0.78, m.c[2] + 0.03], [m.c[0], 0.95, m.c[2] + 0.03], '#6b7390', 0.045);
    box(ctx, v, m.c[0], 0.776, m.c[2] + 0.02, 0.22, 0.015, 0.16, '#6b7390');
    const corner = (u, w, d = 0) => [m.c[0] + m.right[0] * u - m.n[0] * d, m.c[1] + w, m.c[2] + m.right[2] * u - m.n[2] * d];
    const W = MONITOR.w / 2, H = MONITOR.h / 2;
    const seesScreen = dot([v.b.pos[0] - m.c[0], 0, v.b.pos[2] - m.c[2]], m.n) > 0;
    const body = [corner(-W - 0.02, H + 0.02), corner(W + 0.02, H + 0.02), corner(W + 0.02, -H - 0.035), corner(-W - 0.02, -H - 0.035)];
    const pts = poly(ctx, v, body, seesScreen ? '#0e1220' : '#3b4360', '#6b7390', 1);
    screenQuad = pts;
    if (seesScreen) onPlane(ctx, v, m.origin, m.right, [0, -1, 0], MONITOR.w, MONITOR.h, (g, w, h) => miniScreen(g, w, h, s, opts));
    else { const p = v.P(corner(0, 0, 0.001)); if (p.z > 0.3) circle(ctx, p.x, p.y, p.s * 0.035, s.accent); }
  };
  if (camSide === 'front') { chairBase(); chairBack(); figure?.body(); desk(); items(); figure?.arms(); monitor(); }
  else { desk(); monitor(); items(); figure?.arms(); chairBase(); figure?.body(); chairBack(); }
  const dot3 = v.P([x + 0.34, 1.67, z]);
  if (dot3.z > 0.3 && !opts.hidePerson) {
    circle(ctx, dot3.x, dot3.y, max(3.5, dot3.s * 0.045), '#fff');
    circle(ctx, dot3.x, dot3.y, max(2.5, dot3.s * 0.03), s.online ? '#22c55e' : '#8b93a7');
  }
  if (!figure) return { screen: screenQuad };
  const deskPts = [[x - 0.88, 0.78, z + 0.06], [x + 0.88, 0.78, z + 0.06], [x + 0.88, 0.2, z + 0.85], [x - 0.88, 0.2, z + 0.85]].map(v.P);
  return { head: figure.head, chest: figure.chest, desk: deskPts, screen: screenQuad };
}
// The tiny Business Pro screen shown on a monitor in the room.
function miniScreen(g, w, h, s, opts) {
  g.fillStyle = '#0b0e1a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#151a2c'; g.fillRect(opts.dir === 'rtl' ? w - 15 : 0, 0, 15, h);
  g.fillStyle = s.accent; g.fillRect(4, 4, w - 24, 6);
  g.textAlign = 'center'; g.direction = opts.dir; g.fillStyle = '#fff'; g.font = '700 6px ' + opts.font; g.fillText(opts.brand, w / 2, 9, w - 30);
  for (let i = 0; i < 4; i++) { g.fillStyle = '#1b2136'; g.fillRect(4 + (i % 2) * 20, 13 + Math.floor(i / 2) * 10, 17, 8); g.fillStyle = s.accent; g.fillRect(6 + (i % 2) * 20, 15 + Math.floor(i / 2) * 10, 7, 2); }
  g.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 0; i < 4; i++) g.fillRect(4, 34 + i * 0.1 + i * 0.9, 30 - i * 4, 0.5);
}

/* ---------- office room ---------- */
function sky(night, dusk) { return night ? ['#0a1028', '#2a3766'] : dusk ? ['#6668a8', '#f4ae85'] : ['#63b2ee', '#dcf1ff']; }
function room(ctx, v, o) {
  const { W, D, night, dusk, brand, sub, fontBrand, fontSub, dir, accent, t, still, rooms } = o, x = W / 2, z = D / 2, H = 3.1, cam = v.b.pos;
  poly(ctx, v, [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]], '#8d6c52');
  const planks = Math.ceil(W / 0.55);
  for (let i = 0; i < planks; i++) {
    const a = -x + i * (W / planks), b = a + W / planks;
    poly(ctx, v, [[a, 0.001, -z], [b, 0.001, -z], [b, 0.001, z], [a, 0.001, z]], i % 3 === 0 ? '#96755a' : i % 3 === 1 ? '#8a6950' : '#917056', 'rgba(40,22,10,.25)', 0.6);
    for (let k = -z + ((i * 1.7) % 2.4); k < z; k += 2.4) line(ctx, v, [a, 0.002, k], [b, 0.002, k], 'rgba(40,22,10,.3)', 0.008);
  }
  poly(ctx, v, [[-1.9, 0.004, z - 2.4], [1.9, 0.004, z - 2.4], [1.9, 0.004, z - 0.5], [-1.9, 0.004, z - 0.5]], 'rgba(52,66,120,.55)', 'rgba(255,255,255,.18)', 1.5);
  const [skyTop, skyLow] = sky(night, dusk);
  // Each wall is drawn only when the camera is on its inner side.
  const walls = [
    { see: cam[2] > -z, at: (u, y) => [-x + u, y, -z], len: W, right: [1, 0, 0], color: '#dfe5f3' },
    { see: cam[0] > -x, at: (u, y) => [-x, y, z - u], len: D, right: [0, 0, -1], color: '#cdd5ea' },
    { see: cam[0] < x, at: (u, y) => [x, y, -z + u], len: D, right: [0, 0, 1], color: '#c3cbe2' },
    { see: cam[2] < z, at: (u, y) => [x - u, y, z], len: W, right: [-1, 0, 0], color: '#d5dcef', door: true }
  ];
  walls.forEach((w, index) => {
    if (!w.see) return;
    const quad = (u0, u1, y0, y1, fill, stroke, lw) => poly(ctx, v, [w.at(u0, y1), w.at(u1, y1), w.at(u1, y0), w.at(u0, y0)], fill, stroke, lw);
    quad(0, w.len, 0, H, w.color, '#9aa4c4', 1);
    quad(0, w.len, 0, 0.14, '#6d7694');
    quad(0, w.len, H - 0.1, H, '#f4f6fc');
    const signWall = index === 0, count = Math.floor((w.len - 0.6) / 2.3);
    const gap = (w.len - count * 1.7) / (count + 1);
    for (let i = 0; i < count; i++) {
      const u = gap + i * (1.7 + gap), mid = u + 0.85;
      if (signWall && abs(mid - w.len / 2) < 2.4) continue;
      if (w.door && abs(mid - w.len / 2) < 1.6) continue;
      if (index === 2 && (rooms || 1) > 1 && abs(mid - w.len / 2) < 1.5) continue; // the doorway to the next room replaces a window here
      const s = quad(u, u + 1.7, 0.95, 2.6, skyLow);
      if (s) {
        quad(u, u + 1.7, 1.8, 2.6, skyTop);
        [[0.1, 0.28, 0.55], [0.42, 0.22, 0.85], [0.7, 0.2, 0.42], [1.02, 0.3, 0.7], [1.38, 0.24, 0.5]].forEach(([a, bw, bh], k) => {
          quad(u + a, u + a + bw, 0.95, 0.95 + bh, night ? '#141b36' : '#7f93bd');
          if (night) for (let j = 0; j < 3; j++) if ((i + k + j) % 3) quad(u + a + 0.05, u + a + 0.11, 1.02 + j * 0.16, 1.09 + j * 0.16, '#ffd970');
        });
        quad(u, u + 1.7, 0.95, 2.6, null, '#f6f8ff', 3);
        line(ctx, v, w.at(mid, 0.95), w.at(mid, 2.6), '#f6f8ff', 0.04);
        line(ctx, v, w.at(u, 1.8), w.at(u + 1.7, 1.8), '#f6f8ff', 0.04);
        quad(u - 0.08, u + 1.78, 0.87, 0.95, '#aab3cf');
      }
    }
    if (w.door) { quad(w.len / 2 - 0.75, w.len / 2 + 0.75, 0, 2.35, '#3a4468', '#8a94b8', 2); line(ctx, v, w.at(w.len / 2, 0), w.at(w.len / 2, 2.35), '#8a94b8', 0.03); }
    if (index === 2 && (rooms || 1) > 1) { // glass doorway into the adjoining room, with its name plate
      quad(w.len / 2 - 0.85, w.len / 2 + 0.85, 0, 2.35, '#26315c', accent, 3);
      quad(w.len / 2 - 0.62, w.len / 2 + 0.62, 0.12, 2.12, '#4a5fa8', null);
      quad(w.len / 2 - 0.62, w.len / 2 + 0.62, 0.12, 1.15, 'rgba(255,255,255,.16)', null);
      line(ctx, v, w.at(w.len / 2, 0.12), w.at(w.len / 2, 2.12), '#cfd9ff', 0.035);
      line(ctx, v, w.at(w.len / 2 - 0.62, 1.15), w.at(w.len / 2 + 0.62, 1.15), 'rgba(255,255,255,.35)', 0.03);
      if (o.nextRoom) onPlane(ctx, v, w.at(w.len / 2 - 1.05, 2.8), w.right, [0, -1, 0], 2.1, 0.52, (g, gw, gh) => {
        g.fillStyle = '#141a30'; g.beginPath(); g.roundRect ? g.roundRect(0, 0, gw, gh, 10) : g.rect(0, 0, gw, gh); g.fill();
        g.fillStyle = accent; g.fillRect(gw * 0.35, gh - 6, gw * 0.3, 3);
        g.textAlign = 'center'; g.direction = dir; g.fillStyle = '#fff'; g.font = `700 ${gh * 0.42}px ${fontBrand}`; g.fillText(o.nextRoom, gw / 2, gh * 0.6, gw - 16);
      });
    }
    if (signWall) {
      onPlane(ctx, v, w.at(w.len / 2 - 2.1, 2.5), w.right, [0, -1, 0], 4.2, 1.15, (g, gw, gh) => {
        g.fillStyle = '#141a30'; g.beginPath(); g.roundRect ? g.roundRect(0, 0, gw, gh, 16) : g.rect(0, 0, gw, gh); g.fill();
        g.fillStyle = accent; g.fillRect(gw * 0.3, gh - 8, gw * 0.4, 3);
        g.textAlign = 'center'; g.direction = dir; g.fillStyle = '#fff'; g.font = `700 46px ${fontBrand}`; g.fillText(brand, gw / 2, sub ? 62 : 72, gw - 30);
        if (sub) { g.direction = dir === 'rtl' ? 'ltr' : 'rtl'; g.fillStyle = '#aeb8da'; g.font = `600 22px ${fontSub}`; g.fillText(sub, gw / 2, 92, gw - 30); }
      });
      const clock = v.P(w.at(w.len / 2, 2.78));
      if (clock.z > 0.3) {
        const r = clock.s * 0.17, now = new Date();
        circle(ctx, clock.x, clock.y, r * 1.12, '#2b3350'); circle(ctx, clock.x, clock.y, r, '#fff');
        [[(now.getHours() % 12 + now.getMinutes() / 60) / 12, 0.55, 0.12], [now.getMinutes() / 60, 0.8, 0.08], [now.getSeconds() / 60, 0.85, 0.035]].forEach(([k, len, lw], i) => {
          ctx.strokeStyle = i === 2 ? '#ef4444' : '#1d2440'; ctx.lineWidth = r * lw; ctx.beginPath(); ctx.moveTo(clock.x, clock.y); ctx.lineTo(clock.x + sin(k * PI * 2) * r * len, clock.y - cos(k * PI * 2) * r * len); ctx.stroke();
        });
      }
    }
  });
}
/* Loose furniture: they are sorted with the desks. */
function plant(ctx, v, x, z, t, wiggle) {
  softShadow(ctx, v, x, z, 0.32, 0.32);
  box(ctx, v, x, 0, z, 0.36, 0.42, 0.36, '#b9664a');
  const sway = sin(t / 1100 + x) * 0.02 + (wiggle ? sin(t / 45) * 0.12 : 0);
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * PI * 2 + i, lift = 0.55 + (i % 4) * 0.17, p = v.P([x + sin(a) * 0.2 + sway * lift, 0.42 + lift * 0.7, z + cos(a) * 0.2]), q = v.P([x, 0.42, z]);
    if (p.z < 0.3) continue;
    ellipse(ctx, p.x, p.y, p.s * 0.09, p.s * 0.2, i % 2 ? '#2f9461' : '#3caf74', atan2(p.x - q.x, q.y - p.y));
  }
}
function coffee(ctx, v, x, z, t, state) {
  const on = state === false ? false : !state || state.on !== false, brewing = !!(state && state.brewing);
  softShadow(ctx, v, x, z, 0.5, 0.42);
  box(ctx, v, x, 0, z, 0.8, 0.9, 0.6, on ? '#475072' : '#313850');
  box(ctx, v, x, 0.9, z, 0.46, 0.55, 0.4, on ? '#222940' : '#1b2136');
  box(ctx, v, x, 1.0, z + 0.22, 0.14, 0.14, 0.1, on ? '#f4f6fb' : '#9aa3b8');
  const led = v.P([x + 0.13, 1.34, z + 0.21]);
  if (led.z > 0.3) circle(ctx, led.x, led.y, led.s * 0.025, brewing ? '#f59e0b' : on ? '#22c55e' : '#8a2432');
  if (on) for (let i = 0; i < (brewing ? 6 : 2); i++) {
    const k = (t / (brewing ? 600 : 1800) + i / (brewing ? 6 : 2)) % 1, p = v.P([x + sin(k * 8 + i) * 0.04, 1.16 + k * 0.45, z + 0.24]);
    if (p.z > 0.3) circle(ctx, p.x, p.y, p.s * (0.02 + k * 0.035), `rgba(255,255,255,${0.4 * (1 - k)})`);
  }
}
function cat(ctx, v, x, z, t, hop) {
  const y = hop >= 0 && hop < 1 ? sin(hop * PI) * 0.85 : 0;
  softShadow(ctx, v, x, z, 0.3 - y * 0.15, 0.2);
  const body = v.P([x, 0.17 + y, z]), hd = v.P([x + 0.25, 0.32 + y, z]);
  if (body.z < 0.3) return null;
  const s = body.s;
  line(ctx, v, [x - 0.2, 0.18 + y, z], [x - 0.36, 0.3 + y + sin(t / 500) * 0.07, z], '#d98a3d', 0.07);
  ellipse(ctx, body.x, body.y, s * 0.25, s * 0.15, radial(ctx, body.x, body.y, s * 0.25, '#f2ab62', '#b96d2a'));
  circle(ctx, hd.x, hd.y, s * 0.12, radial(ctx, hd.x, hd.y, s * 0.12, '#f4b36d', '#c4752f'));
  [-1, 1].forEach((k) => { path(ctx, [{ x: hd.x + k * s * 0.11, y: hd.y - s * 0.04 }, { x: hd.x + k * s * 0.1, y: hd.y - s * 0.19 }, { x: hd.x + k * s * 0.02, y: hd.y - s * 0.11 }]); ctx.fillStyle = '#c4752f'; ctx.fill(); circle(ctx, hd.x + k * s * 0.042, hd.y - s * 0.015, s * 0.016, '#1d1410'); });
  return { x: body.x - s * 0.35, y: body.y - s * 0.35, w: s * 0.75, h: s * 0.55 };
}

function water(ctx, v, x, z, t, using) {
  softShadow(ctx, v, x, z, 0.42, 0.36);
  box(ctx, v, x, 0, z, 0.62, 0.95, 0.5, '#e6ebf4');
  box(ctx, v, x, 0.95, z, 0.68, 0.09, 0.56, '#b9c4da');
  box(ctx, v, x, 1.04, z, 0.44, 0.58, 0.4, '#7fb2e8', { flat: 'rgba(96,165,250,.55)' });
  box(ctx, v, x, 1.62, z, 0.28, 0.12, 0.26, '#60a5fa', { flat: 'rgba(147,197,253,.75)' });
  const front = v.b.pos[2] >= z ? 1 : -1, fz = z + front * 0.27;
  box(ctx, v, x, 0.5, fz, 0.42, 0.4, 0.05, '#8fa3c8');
  [['#3b82f6', -0.1], ['#ef4444', 0.1]].forEach(([col, dx]) => { const p = v.P([x + dx, 0.82, fz + front * 0.03]); if (p.z > 0.3) circle(ctx, p.x, p.y, p.s * 0.032, col); });
  box(ctx, v, x - 0.1, 0.52, fz + front * 0.04, 0.09, 0.14, 0.09, '#f8fafc');
  if (using) { for (let i = 0; i < 3; i++) { const k = (t / 520 + i / 3) % 1, p = v.P([x - 0.1, 0.8 - k * 0.2, fz + front * 0.04]); if (p.z > 0.3) ellipse(ctx, p.x, p.y, p.s * 0.032, p.s * (0.055 + k * 0.035), `rgba(56,189,248,${0.9 * (1 - k * 0.35)})`); } const sp = v.P([x - 0.1, 0.6, fz + front * 0.04]); if (sp.z > 0.3) ellipse(ctx, sp.x, sp.y, sp.s * (0.07 + 0.02 * sin(t / 180)), sp.s * 0.03, 'rgba(56,189,248,.35)'); }
}
/* A standing figure walking between desk and machine. */
function walker(ctx, v, x, z, look, opts) {
  const { t, seed, still } = opts;
  const dl = hypot(opts.dirx || 0, opts.dirz === undefined ? 1 : opts.dirz) || 1, dx = (opts.dirx || 0) / dl, dz = (opts.dirz === undefined ? 1 : opts.dirz) / dl;
  const moving = !!opts.moving && !still, phase = opts.phase || 0, drink = opts.drink || 0;
  const bob = moving ? abs(sin(phase)) * 0.035 : (still ? 0 : sin(t / 950 + seed) * 0.008);
  softShadow(ctx, v, x, z, 0.34, 0.27);
  const lean = moving ? 0.05 : 0;
  const c = v.P([x + dx * lean, 1.64 + bob - drink * 0.04, z + dz * lean]);
  if (c.z < 0.3) return null;
  const s = c.s, r = s * 0.158, hip = v.P([x, 0.94 + bob, z]), neck = v.P([x + dx * lean * 0.7, 1.4 + bob, z + dz * lean * 0.7]);
  const half = s * 0.21, px = dz, pz = -dx, ph = moving ? phase : 0;
  [-1, 1].forEach((k) => {
    const sw = moving ? sin(ph + (k > 0 ? 0 : PI)) * 0.24 : 0, lift = moving ? max(0, cos(ph + (k > 0 ? 0 : PI))) * 0.09 : 0;
    const hipPt = [x + px * k * 0.09, 0.94 + bob, z + pz * k * 0.09];
    const foot = [x + px * k * 0.1 + dx * sw, 0.03 + lift, z + pz * k * 0.1 + dz * sw];
    line(ctx, v, hipPt, foot, '#39415c', 0.135);
    line(ctx, v, foot, [foot[0] + dx * 0.1, max(0.02, foot[1] - 0.01), foot[2] + dz * 0.1], '#222838', 0.09);
  });
  ctx.fillStyle = linear(ctx, neck.x - half, 0, neck.x + half, 0, [[0, shade(look.shirt, -0.28)], [0.38, shade(look.shirt, 0.1)], [1, shade(look.shirt, -0.42)]]);
  ctx.beginPath();
  ctx.moveTo(hip.x - half * 0.78, hip.y);
  ctx.bezierCurveTo(hip.x - half * 0.82, (hip.y + neck.y) / 2, neck.x - half * 1.05, neck.y + s * 0.2, neck.x - half * 0.9, neck.y + s * 0.085);
  ctx.quadraticCurveTo(neck.x - half * 0.72, neck.y - s * 0.005, neck.x - s * 0.07, neck.y - s * 0.02);
  ctx.lineTo(neck.x + s * 0.07, neck.y - s * 0.02);
  ctx.quadraticCurveTo(neck.x + half * 0.72, neck.y - s * 0.005, neck.x + half * 0.9, neck.y + s * 0.085);
  ctx.bezierCurveTo(neck.x + half * 1.05, neck.y + s * 0.2, hip.x + half * 0.82, (hip.y + neck.y) / 2, hip.x + half * 0.78, hip.y);
  ctx.closePath(); ctx.fill();
  [-1, 1].forEach((k) => {
    const sw = moving ? sin(ph + (k > 0 ? PI : 0)) * 0.17 : 0;
    const sh = [x + px * k * 0.23, 1.34 + bob, z + pz * k * 0.23];
    let el = [sh[0] + dx * sw * 0.5, 1.08 + bob, sh[2] + dz * sw * 0.5];
    let wr = [sh[0] + dx * sw, 0.9 + bob, sh[2] + dz * sw];
    if (opts.annoyed) { el = [x + px * k * 0.42, 1.1 + bob, z + pz * k * 0.42]; wr = [x + px * k * 0.17 + dx * 0.12, 0.97 + bob, z + pz * k * 0.17 + dz * 0.12]; }
    else if (drink && k > 0) { el = [sh[0] + px * 0.15 + dx * 0.1, 1.16 + bob, sh[2] + pz * 0.15 + dz * 0.1]; wr = [x + px * 0.3 + dx * 0.17, 1.5 + bob, z + pz * 0.3 + dz * 0.17]; }
    const hand = [wr[0] + dx * 0.06, wr[1] - 0.05, wr[2] + dz * 0.06];
    line(ctx, v, sh, el, shade(look.shirt, -0.2), 0.105);
    line(ctx, v, el, wr, shade(look.shirt, -0.08), 0.085);
    line(ctx, v, wr, hand, shade(look.skin, -0.05), 0.065);
  });
  if (drink > 0.4 && !opts.annoyed) {
    const cup = [x + px * 0.3 + dx * 0.17, 1.5 + bob, z + pz * 0.3 + dz * 0.17];
    box(ctx, v, cup[0], cup[1], cup[2], 0.09, 0.1, 0.09, '#f8fafc');
    for (let i = 0; i < 2; i++) { const k2 = (t / 650 + i / 2) % 1, p = v.P([cup[0] + sin(k2 * 6 + i) * 0.02, cup[1] + 0.14 + k2 * 0.15, cup[2] + dz * 0.02]); if (p.z > 0.3) circle(ctx, p.x, p.y, p.s * (0.016 + k2 * 0.02), `rgba(255,255,255,${0.55 * (1 - k2)})`); }
  }
  const yaw = atan2(dx, dz) + (opts.annoyed && !moving ? sin(t / 160) * 0.3 : 0);
  head(ctx, v, c, r, look, t, seed, false, { yaw });
  return { head: { x: c.x, y: c.y, r: r * 1.35 } };
}
/* Speech bubble with an emoji above a screen point. */
function bubble(ctx, p, emoji, scale = 1) {
  if (!p || !emoji) return;
  const bw0 = Math.max(58, p.r * 3.3), bw = bw0 * scale, bh = bw0 * 0.8 * scale, bx = p.x - bw / 2, by = p.y - p.r * 1.65 - bh;
  ctx.save(); ctx.shadowColor = 'rgba(10,14,30,.25)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, bh * 0.32) : ctx.rect(bx, by, bw, bh);
  ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fill();
  ctx.strokeStyle = 'rgba(35,42,70,.3)'; ctx.lineWidth = max(1, p.r * 0.055); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(p.x - bw * 0.14, by + bh - 1); ctx.lineTo(p.x + bw * 0.06, by + bh - 1); ctx.lineTo(p.x + p.r * 0.12, by + bh + p.r * 0.6); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fill();
  ctx.font = `${bh * 0.68}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#1d2440';
  ctx.fillText(emoji, p.x, by + bh * 0.54);
  ctx.restore();
}

/* ---------- building exterior ---------- */
function facade(ctx, v, night, spec) {
  const { x, y = 0, z = 0, w, h, d, color, cols = 0, rows = 0, style = 'glass', base = 0.25, seed = 1 } = spec;
  box(ctx, v, x, y, z, w, h, d, color, {
    face: (name, pts) => {
      if (name === 'top') { const inset = pts.map(([px, py, pz]) => [x + (px - x) * 0.88, py + 0.002, z + (pz - z) * 0.88]); poly(ctx, v, inset, shade(color, -0.25)); return; }
      if (!cols) return;
      const [tl, tr, , bl] = pts, lerp = (a, b, k) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k);
      const at = (u, k) => lerp(lerp(tl, tr, u), lerp(bl, pts[2], u), k);
      const across = name === 'front' || name === 'back' ? cols : max(2, Math.round(cols * d / w));
      const mx = style === 'glass' ? 0.06 : 0.22, my = style === 'glass' ? 0.07 : 0.2, usable = 1 - base / h - 0.04;
      for (let r = 0; r < rows; r++) for (let c = 0; c < across; c++) {
        const u0 = 0.03 + (c + mx) / across * 0.94, u1 = 0.03 + (c + 1 - mx) / across * 0.94, k0 = 0.04 + (r + my) / rows * usable, k1 = 0.04 + (r + 1 - my) / rows * usable;
        const lit = night && (c * 7 + r * 13 + seed) % 5 > 1;
        const s = poly(ctx, v, [at(u0, k0), at(u1, k0), at(u1, k1), at(u0, k1)], lit ? '#ffd87a' : night ? '#1c2545' : (c + r * 2) % 7 === 0 ? '#bfe3ff' : (c + r) % 2 ? '#6fa6d8' : '#7fb4e2', style === 'glass' ? 'rgba(235,245,255,.5)' : '#f2efe8', style === 'glass' ? 0.8 : 1.6);
        if (s && !lit) { poly(ctx, v, [at(u0, k0), at(u0 + (u1 - u0) * 0.55, k0), at(u0, k0 + (k1 - k0) * 0.75)], 'rgba(255,255,255,.22)'); }
      }
    }
  });
}
function tree(ctx, v, x, z, t) {
  softShadow(ctx, v, x, z, 0.7, 0.7, 0.3);
  line(ctx, v, [x, 0, z], [x, 1, z], '#6f4a31', 0.18);
  [[0, 1.5, 0, 0.62], [-0.38, 1.2, 0.1, 0.45], [0.4, 1.22, -0.1, 0.46], [0.08, 1.92, 0, 0.42]].forEach(([dx, y, dz, r], i) => {
    const p = v.P([x + dx + sin(t / 1300 + x + i) * 0.025, y, z + dz]);
    if (p.z > 0.3) circle(ctx, p.x, p.y, p.s * r, radial(ctx, p.x, p.y, p.s * r, '#5ac98a', '#1d6b46'));
  });
}
function signOn(ctx, v, o, cx, y, z, w, h) {
  onPlane(ctx, v, [cx - w / 2, y + h / 2, z], [1, 0, 0], [0, -1, 0], w, h, (g, gw, gh) => {
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect ? g.roundRect(0, 0, gw, gh, 12) : g.rect(0, 0, gw, gh); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = o.dir; g.fillStyle = '#17203c'; g.font = `700 ${gh * (o.sub ? 0.46 : 0.58)}px ${o.fontBrand}`;
    g.fillText(o.brand, gw / 2, gh * (o.sub ? 0.34 : 0.52), gw - 20);
    if (o.sub) { g.direction = o.dir === 'rtl' ? 'ltr' : 'rtl'; g.fillStyle = '#59648a'; g.font = `600 ${gh * 0.24}px ${o.fontSub}`; g.fillText(o.sub, gw / 2, gh * 0.76, gw - 20); }
  });
}
function door(ctx, v, x, z, w, h) {
  const q = (x0, x1, y0, y1, fill, stroke) => poly(ctx, v, [[x0, y1, z], [x1, y1, z], [x1, y0, z], [x0, y0, z]], fill, stroke, 1.5);
  if (v.b.pos[2] <= z) return;
  q(x - w / 2 - 0.1, x + w / 2 + 0.1, 0, h + 0.1, '#dfe4f0'); q(x - w / 2, x - 0.03, 0, h, '#27406b', '#bcd0f5'); q(x + 0.03, x + w / 2, 0, h, '#2b4674', '#bcd0f5');
  [-0.14, 0.14].forEach((k) => line(ctx, v, [x + k, h * 0.35, z + 0.02], [x + k, h * 0.62, z + 0.02], '#fff', 0.04));
}
function building(ctx, v, o) {
  const { style, color, night, t } = o, front = () => v.b.pos[2];
  const F = (s) => facade(ctx, v, night, s);
  const sorted = (list) => list.map((item) => ({ item, z: v.local(item.at)[2] })).sort((a, b) => b.z - a.z).forEach((x) => x.item.draw());
  softShadow(ctx, v, 0, 0, style === 'campus' ? 8 : 6, 3.6, 0.4);
  const part = (at, draw) => ({ at, draw });
  const parts = {
    tower: () => [part([0, 5, 0], () => {
      F({ x: 0, w: 7.2, h: 1.6, d: 4.6, color: '#d8deec', cols: 8, rows: 1, base: 0.1 });
      F({ x: 0, y: 1.6, w: 4.4, h: 8.4, d: 3.2, color, cols: 7, rows: 13, base: 0.1, seed: 3 });
      F({ x: 0, y: 10, w: 3.2, h: 0.55, d: 2.4, color: shade(color, -0.2) });
      line(ctx, v, [0, 10.55, 0], [0, 12, 0], '#c5cce0', 0.07);
      const p = v.P([0, 12, 0]); if (p.z > 0.3) circle(ctx, p.x, p.y, p.s * 0.09, t % 1400 < 700 ? '#ff4d4d' : '#7a1f1f');
      door(ctx, v, 0, 2.31, 1.3, 1.05); if (front() > 1.6) signOn(ctx, v, o, 0, 2.3, 1.62, 3.8, 0.95);
    })],
    modern: () => [
      part([-2.2, 2, 0], () => { F({ x: -2.3, w: 4.8, h: 3.4, d: 3.8, color: '#eef1f7', cols: 6, rows: 3, base: 0.7 }); if (front() > 1.9) signOn(ctx, v, o, -2.3, 3.85, 1.9, 3.8, 0.8); F({ x: -2.3, y: 3.35, w: 5.1, h: 0.12, d: 4.1, color: '#3c4563' }); }),
      part([2, 3, 0], () => { F({ x: 2.2, w: 3.8, h: 6.4, d: 3.4, color, cols: 5, rows: 8, base: 0.9, seed: 2 }); F({ x: 1.2, y: 6.4, w: 5.2, h: 1.1, d: 3.9, color: '#343d5c', cols: 9, rows: 1, base: 0.05 }); door(ctx, v, 2.2, 1.71, 1.2, 1.15); })
    ],
    classic: () => [part([0, 2, 0], () => {
      box(ctx, v, 0, 0, 0.35, 9.4, 0.22, 4.6, '#cfc4ad'); box(ctx, v, 0, 0.22, 0.2, 9, 0.2, 4.1, '#dcd2bd');
      F({ x: 0, y: 0.42, z: -0.2, w: 8.4, h: 3.9, d: 3, color: '#efe6d2', cols: 7, rows: 3, style: 'stone', base: 0.2 });
      door(ctx, v, 0, 1.32, 1.2, 1.9);
      if (front() > 1.5) [-3.9, -2.75, -1.6, 1.6, 2.75, 3.9].forEach((x) => { box(ctx, v, x, 0.42, 1.65, 0.46, 0.16, 0.46, '#e2d8c2'); line(ctx, v, [x, 0.55, 1.65], [x, 4.05, 1.65], '#fbf7ee', 0.3); line(ctx, v, [x - 0.07, 0.6, 1.8], [x - 0.07, 4, 1.8], '#ded3bd', 0.04); line(ctx, v, [x + 0.07, 0.6, 1.8], [x + 0.07, 4, 1.8], '#ded3bd', 0.04); box(ctx, v, x, 4.05, 1.65, 0.5, 0.2, 0.5, '#e2d8c2'); });
      box(ctx, v, 0, 4.3, 0.25, 8.9, 0.75, 3.9, '#eadfc7');
      const tri = (z) => [[-4.6, 5.05, z], [0, 6.7, z], [4.6, 5.05, z]];
      poly(ctx, v, tri(-1.7), '#cdbf9f');
      poly(ctx, v, [[-4.6, 5.05, 2.2], [0, 6.7, 2.2], [0, 6.7, -1.7], [-4.6, 5.05, -1.7]], shade(color, -0.1));
      poly(ctx, v, [[4.6, 5.05, 2.2], [0, 6.7, 2.2], [0, 6.7, -1.7], [4.6, 5.05, -1.7]], shade(color, -0.3));
      if (front() > 2.2) { poly(ctx, v, tri(2.2), '#efe5cd', '#c9ba97', 2); poly(ctx, v, [[-3.3, 5.25, 2.21], [0, 6.35, 2.21], [3.3, 5.25, 2.21]], shade(color, 0.15)); signOn(ctx, v, o, 0, 4.66, 2.21, 4.4, 0.66); }
    })],
    factory: () => [
      part([0, 2, 0], () => {
        F({ x: -0.6, w: 8.6, h: 2.9, d: 3.8, color, cols: 9, rows: 2, style: 'stone', base: 0.7 });
        [0, 1, 2, 3].forEach((i) => { const x0 = -4.9 + i * 2.15, x1 = x0 + 2.15; poly(ctx, v, [[x0, 2.9, 1.9], [x1, 4.1, 1.9], [x1, 2.9, 1.9]], shade(color, -0.08)); poly(ctx, v, [[x0, 2.9, 1.9], [x1, 4.1, 1.9], [x1, 4.1, -1.9], [x0, 2.9, -1.9]], '#8992ad', '#6c7590'); if (v.b.pos[0] > x1) poly(ctx, v, [[x1, 4.1, 1.9], [x1, 4.1, -1.9], [x1, 2.9, -1.9], [x1, 2.9, 1.9]], night ? '#ffd87a' : '#9cc8ef', '#e8eef8'); });
        door(ctx, v, -0.6, 1.91, 1.7, 1.15); if (front() > 1.9) signOn(ctx, v, o, -0.6, 2.62, 1.92, 4.2, 0.55);
      }),
      part([4.6, 3, -1], () => [[4.5, -1.1, 6.2], [5.6, -0.3, 5]].forEach(([x, z, h], i) => {
        box(ctx, v, x, 0, z, 0.7, h, 0.7, '#a4604c'); box(ctx, v, x, h - 0.35, z, 0.82, 0.3, 0.82, '#e8e1dd');
        for (let k = 0; k < 6; k++) { const a = (t / 3800 + k / 6 + i * 0.3) % 1, p = v.P([x + a * 1.4, h + 0.2 + a * 2.6, z]); if (p.z > 0.3) circle(ctx, p.x, p.y, p.s * (0.2 + a * 0.55), `rgba(225,230,240,${0.5 * (1 - a)})`); }
      }))
    ],
    shop: () => [part([0, 2, 0], () => {
      F({ x: 0, w: 8.2, h: 4.4, d: 3.6, color: '#eef1f8' });
      box(ctx, v, 0, 3.35, 0, 8.4, 1.15, 3.8, color);
      if (front() > 1.9) {
        [-2.55, 2.55].forEach((x, k) => {
          poly(ctx, v, [[x - 1.3, 2.4, 1.81], [x + 1.3, 2.4, 1.81], [x + 1.3, 0.35, 1.81], [x - 1.3, 0.35, 1.81]], night ? '#ffd87a' : '#a9d4f5', '#3c4563', 3);
          [0, 1, 2].forEach((i) => box(ctx, v, x - 0.75 + i * 0.75, 0.36, 1.78, 0.42, 0.6 + ((i + k) % 3) * 0.3, 0.02, shade(color, -0.25 + i * 0.2)));
          poly(ctx, v, [[x - 1.25, 2.35, 1.82], [x - 0.3, 2.35, 1.82], [x - 1.25, 0.8, 1.82]], 'rgba(255,255,255,.25)');
        });
        door(ctx, v, 0, 1.82, 1.4, 2.2); signOn(ctx, v, o, 0, 3.92, 1.92, 4.8, 0.9);
      }
      for (let i = 0; i < 12; i++) { const x0 = -4.2 + i * 0.7, x1 = x0 + 0.7, fill = i % 2 ? '#fdfdff' : shade(color, -0.05); poly(ctx, v, [[x0, 3.3, 1.9], [x1, 3.3, 1.9], [x1, 2.62, 2.75], [x0, 2.62, 2.75]], fill); poly(ctx, v, [[x0, 2.62, 2.75], [x1, 2.62, 2.75], [(x0 + x1) / 2, 2.34, 2.76]], fill); }
    })],
    campus: () => [
      part([-4.6, 2, 0.3], () => { F({ x: -4.6, z: 0.3, w: 3.4, h: 3.6, d: 3, color: '#eef1f7', cols: 5, rows: 4, base: 0.4, seed: 4 }); }),
      part([4.6, 2, 0.3], () => { F({ x: 4.6, z: 0.3, w: 3.4, h: 3.6, d: 3, color: '#eef1f7', cols: 5, rows: 4, base: 0.4, seed: 1 }); }),
      part([0, 3, -0.2], () => { F({ x: 0, z: -0.2, w: 4.6, h: 6, d: 3.6, color, cols: 8, rows: 8, base: 1 }); box(ctx, v, 0, 6, -0.2, 5, 0.25, 4, '#e8edf8'); [-2.6, 2.6].forEach((x) => F({ x, z: 0, y: 2, w: 0.8, h: 0.8, d: 1.2, color: '#cfe4ff', cols: 2, rows: 1, base: 0.05 })); door(ctx, v, 0, 1.61, 1.5, 1.2); if (front() > 1.6) signOn(ctx, v, o, 0, 6.55, 1.62, 4.2, 0.85); })
    ]
  };
  const list = (parts[style] || parts.tower)();
  const extra = Math.max(0, (o.rooms || 1) - 1);
  if (extra) { // one annex segment per extra room, attached beside the main building
    const start = { tower: 3.9, modern: 4.4, classic: 4.6, factory: 6.3, shop: 4.4, campus: 6.6 }[style] || 4.4;
    const segW = 2.4, cx = start + extra * segW / 2;
    list.push(part([cx, 1.4, 0.2], () => {
      box(ctx, v, start - 0.1, 0, 0.2, 0.9, 1.7, 2.2, shade(color, -0.12)); // connector to the main building
      for (let i = 0; i < extra; i++) {
        const sx = start + segW * (i + 0.5), sh = 2.5 + (i % 2) * 0.35;
        F({ x: sx, z: 0.2, w: segW - 0.25, h: sh, d: 3, color: i % 2 ? shade(color, -0.08) : shade(color, 0.06), cols: 2, rows: 2, base: 0.55, seed: 5 + i });
        box(ctx, v, sx, sh + 0.04, 0.2, segW - 0.15, 0.09, 3.15, (o.currentRoom || 0) === i + 1 ? (o.accent || color) : shade(color, -0.2));
      }
      door(ctx, v, start + segW * 0.5, 1.71, 0.9, 1.05);
    }));
  }
  sorted(list);
}
function exterior(ctx, v, o, size) {
  const { night, dusk, t, still } = o, [top, low] = sky(night, dusk), { w, h } = size;
  ctx.fillStyle = linear(ctx, 0, 0, 0, h * 0.8, [[0, top], [1, low]]); ctx.fillRect(0, 0, w, h);
  if (night) for (let i = 0; i < 70; i++) circle(ctx, (i * 137.5) % w, (i * 59.3) % (h * 0.55), 0.6 + (i % 3) * 0.4, `rgba(255,255,255,${0.35 + 0.4 * abs(sin(t / 900 + i))})`);
  circle(ctx, w * 0.84, h * 0.14, 26, night ? '#f7f2c6' : '#ffd96a');
  [[0.12, 0.16, 1], [0.55, 0.09, 0.7]].forEach(([x, y, k]) => {
    const px = ((x * w + (still ? 0 : t / 120)) % (w + 200)) - 100;
    [[0, 0, 34], [30, -10, 26], [56, 2, 24], [-28, 5, 20]].forEach(([dx, dy, r]) => ellipse(ctx, px + dx * k, y * h + dy * k, r * 1.5 * k, r * 0.7 * k, night ? 'rgba(160,170,210,.14)' : 'rgba(255,255,255,.75)'));
  });
  const G = 30, flat = (x0, x1, z0, z1, fill, y = 0) => poly(ctx, v, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], fill);
  flat(-G, G, -G, G, night ? '#24332f' : '#6fae72');
  flat(-9, 9, -4, 6, night ? '#4a5069' : '#c8ccd8', 0.001);
  for (let x = -9; x < 9; x += 1.5) line(ctx, v, [x, 0.003, -4], [x, 0.003, 6], 'rgba(60,66,90,.18)', 0.02);
  flat(-G, G, 6, 6.6, '#aab0c0', 0.002);
  flat(-G, G, 6.6, 10, '#30364a', 0.003);
  for (let x = -24; x < 24; x += 2) flat(x, x + 1.1, 8.25, 8.37, '#eef0f6', 0.004);
  const items = [
    { at: [0, 2, 0], draw: () => building(ctx, v, o) },
    ...[[-8.4, 2.8], [8.4, 2.8], [-8.6, -2.8], [8.6, -2.8], [-6.9, 5.1], [6.9, 5.1]].map(([x, z]) => ({ at: [x, 1, z], draw: () => tree(ctx, v, x, z, still ? 0 : t) }))
  ];
  [[1, 7.45, '#d93d45', 9000, 0], [-1, 9.15, '#2f6fd6', 12500, 0.45]].forEach(([dir, z, paint, period, phase]) => {
    const k = still ? 0.3 + phase : (t / period + phase) % 1, x = dir * (-16 + k * 32);
    items.push({ at: [x, 0.5, z], draw: () => {
      softShadow(ctx, v, x, z, 1.1, 0.55, 0.35);
      [-0.6, 0.6].forEach((dx) => { const p = v.P([x + dx, 0.22, z + 0.46]); if (p.z > 0.3) circle(ctx, p.x, p.y, p.s * 0.22, '#10131d'); });
      box(ctx, v, x, 0.22, z, 1.9, 0.38, 0.9, paint);
      box(ctx, v, x - dir * 0.15, 0.6, z, 1.05, 0.34, 0.84, '#bfe0fb', { edge: paint });
      box(ctx, v, x - dir * 0.15, 0.94, z, 0.95, 0.06, 0.86, paint);
      [-0.6, 0.6].forEach((dx) => { const p = v.P([x + dx, 0.22, z + (v.b.pos[2] > z ? 0.47 : -0.47)]); if (p.z > 0.3) { circle(ctx, p.x, p.y, p.s * 0.2, '#161a26'); circle(ctx, p.x, p.y, p.s * 0.09, '#aab2c8'); } });
    } });
  });
  items.map((i) => ({ i, z: v.local(i.at)[2] })).sort((a, b) => b.z - a.z).forEach((x) => x.i.draw());
}

/* ---------- head-and-shoulders preview ---------- */
function portrait(ctx, w, h, look) {
  ctx.clearRect(0, 0, w, h);
  const cam = fit({ tx: 0, ty: 1.3, tz: 0, yaw: 0, pitch: 0.04, dist: 5, f: 1, cx: 0, cy: 0 }, [[-0.34, 1.68, 0], [0.34, 0.95, 0]], { x: 0, y: 6, w, h: h - 6 });
  person(ctx, view(cam), 0, 0, look, { t: 1000, seed: 1, still: true })?.body();
}

return { view, fit, shade, room, station, plant, coffee, water, walker, bubble, cat, exterior, portrait, monitorFrame, MONITOR, circle };
})();
