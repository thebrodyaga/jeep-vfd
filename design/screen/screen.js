'use strict';
// Сцена «игра на VFD» из готовых сегментов, приборы сверху, футер и сборка всего экрана.
{
const V = window.VFD, { Buf, Display, clamp, lerp, hash, MAIN, FAR, WARM, HOT, SKY, WB, TIRE } = V;
const AX = WB / 2, box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// ---------- сегменты: фигуры неподвижны, движение — перескоками, погашенные видны ----------
const CAR = [
  [SKY, box(-1.72, 1.67, -.02, 1.715)], [MAIN, [[.2, 1.555], [.08, 1.62], [-1.68, 1.62], [-1.84, 1.555]]],
  [MAIN, [[.80, 1.10], [.93, 1.09], [.31, 1.54], [.2, 1.54]]], [MAIN, box(-.36, 1.09, -.27, 1.53)], [MAIN, [[-1.1, 1.09], [-1.0, 1.09], [-.95, 1.53], [-1.05, 1.53]]], [MAIN, [[-2.05, 1.09], [-1.92, 1.09], [-1.74, 1.53], [-1.85, 1.53]]],
  [MAIN, [[1.98, .935], [1.88, 1.0], [.9, 1.07], [.71, 1.07], [.71, 1.0], [1.9, .92]]], [MAIN, [[.71, .97], [1.84, .90], [1.84, .87], [1.66, .93], [.95, .945], [.84, .8], [.76, .52], [.71, .52]]],
  [MAIN, box(-.28, .69, .665, 1.05)], [MAIN, box(-.28, .50, .665, .65)], [MAIN, [[-.35, 1.05], [-1.02, 1.05], [-.95, .93], [-.83, .76], [-.8, .69], [-.35, .69]]], [MAIN, [[-.35, .65], [-.79, .65], [-.74, .5], [-.35, .5]]],
  [MAIN, [[-1.09, 1.05], [-2.05, 1.05], [-2.0, .97], [-1.03, .97]]], [MAIN, [[-1.74, .94], [-1.99, .94], [-1.99, .67], [-1.84, .67]]],
  [HOT, box(-2.12, .69, -2.03, .98), 'tail'], [WARM, box(-2.26, .5, -1.9, .63)], [WARM, box(1.86, .48, 2.16, .62)], [WARM, box(1.99, .66, 2.06, .91), 'lamp'], [HOT, box(1.87, .66, 1.95, .84), 'turn'],
  ...[AX, -AX].map(c => [SKY, [[-.56, .5], [-.48, .76], [-.34, .93], [.34, .93], [.48, .76], [.56, .5], [.49, .5], [.41, .72], [.3, .86], [-.3, .86], [-.41, .72], [-.49, .5]].map(([x, y]) => [x + c, y])]), [SKY, box(-.68, .41, .68, .46)],
];
// та же машина сзади: x — вправо
const both = (c, p, t) => [[c, p, t], [c, p.map(([x, y]) => [-x, y]), t]];
const CARR = [
  [SKY, box(-.5, 1.68, .5, 1.725)], ...both(SKY, box(.44, 1.625, .5, 1.665)), [MAIN, [[-.64, 1.545], [-.56, 1.605], [.56, 1.605], [.64, 1.545]]],
  ...both(MAIN, [[.74, 1.1], [.845, 1.1], [.655, 1.525], [.575, 1.525]]), ...both(MAIN, box(.89, 1.1, 1.04, 1.24)), [MAIN, box(-.84, .995, .84, 1.075)],
  ...both(MAIN, box(.24, .69, .63, .965)), [MAIN, box(-.2, .9, .2, .965)], [WARM, box(-.2, .7, .2, .86)], ...both(HOT, box(.67, .69, .845, .965), 'tail'),
  [WARM, box(-.4, .5, .4, .645)], ...both(WARM, box(.44, .5, .92, .645)), ...both(SKY, [[.88, .69], [.94, .69], [.94, .86], [.88, .94]]), [SKY, box(-.56, .3, -.14, .35)], [SKY, box(.14, .3, .56, .35)],
];
const inset = (p, g) => { let x = 0, y = 0; for (const q of p) { x += q[0]; y += q[1]; } x /= p.length; y /= p.length; return p.map(q => { const d = Math.hypot(q[0] - x, q[1] - y) || 1; return [q[0] + (x - q[0]) / d * g, q[1] + (y - q[1]) / d * g]; }); };

// вид сзади: дорога рядами сегментов бежит к зрителю
function segRear(b, S, car, st, Q, seg, bar, { u, hb, GH, lights, Y }) {
  const { w: W, h: H, F } = b, s = W * Math.min(.8, S.size) * .262, gx = W / 2, gy = Y(.86), top = hb + 7 * u, n = 9, row = j => top + (H - top) * Math.pow(j / n, 1.75), hw = y => (y - hb) / (gy - hb) * 2.3 * s, step = Math.floor(Q.d * 1.5);
  const on = (j, m) => (((j - step) % m) + m) % m !== 0;
  for (let j = 0; j < n; j++) {
    const y0 = row(j) + 1.5 * u, y1 = row(j + 1) - 2.5 * u, a = hw(y0), c = hw(y1), e = .16, q = car.puddles.some(p => { const y = hb + (gy - hb) / (1 + (p - Q.d + AX) / 6.5); return p - Q.d > -5 && y >= y0 - 3 * u && y < y1 + 3 * u; });
    for (const m of [-1, 1]) {
      seg([[gx + m * a, y0], [gx + m * a * (1 + e), y0], [gx + m * c * (1 + e), y1], [gx + m * c, y1]], WARM, on(j, 3));
      for (let i = 0; i < 4; i++) { const p = 1.26 + i * .95, r = p + .85; if (a * p < W * .55) seg([[gx + m * a * p, y0], [gx + m * a * r, y0], [gx + m * c * r, y1], [gx + m * c * p, y1]], FAR, on(j + i, 2), .42); }
    }
    for (let i = -2; i < 2; i++) { const p = i * .44 + .03, r = p + .38; if (q) seg([[gx + a * p, y0], [gx + a * r, y0], [gx + c * r, y1], [gx + c * p, y1]], SKY, true); }
    if (!q) seg([[gx - a * .05, y0], [gx + a * .05, y0], [gx + c * .05, y1], [gx - c * .05, y1]], WARM, on(j, 2));
  }
  // машина: под ней гасим всё, сегменты на стекле не накладываются
  const roll = clamp(Math.round(car.roll / .03), -2, 2) * .03, P = (x, y, h = Q.h, r = roll) => [gx + x * s, gy - (y + r * x) * s - h];
  b.poly([[-.97, -.02], [-.97, 1.06], [-1.07, 1.08], [-1.07, 1.27], [-.82, 1.27], [-.68, 1.76], [.68, 1.76], [.82, 1.27], [1.07, 1.27], [1.07, 1.08], [.97, 1.06], [.97, -.02]].map(([x, y]) => P(x, y, 0, 0)), 0, 0);
  const wink = car.evt('wink'), eye = wink >= 0 ? (wink * 5 | 0) % 2 === 0 : lights, brake = car.brake > .1;
  for (const [c, p] of CARR) b.poly(inset(p.map(([x, y]) => P(x, y, 0, 0)), 1.2 * u), c, GH);
  for (const m of [-1, 1]) for (let i = 0; i < 5; i++) { const y = .02 + i * .092, p = box(m > 0 ? .66 : -.9, y, m > 0 ? .9 : -.66, y + .07), w = Q.w[1]; b.poly(p.map(([a, c]) => P(a, c, 0, 0)), SKY, GH); b.poly(p.map(([a, c]) => P(a, c, 0, 0)).map(([a, c]) => [a, c - clamp(w, -10 * u, 10 * u) * .5]), SKY, ((i + Q.spin) % 3 + 3) % 3 ? 1 : .35); }
  for (const [c, p, t] of CARR) if (t !== 'tail' || eye || brake) b.poly(inset(p.map(([x, y]) => P(x, y)), 1.2 * u), c, t === 'tail' && !brake && wink < 0 ? .6 : 1);
  // выхлоп справа, пар и дым выше
  const ex = car.on ? Math.floor(st.t * (4 + car.rpm / 700)) % 4 : -1, hi = car.state === 'warmup' ? 1 + Math.floor(st.t * 1.6) % 4 : car.state === 'rev' && car.gas > .1 ? 3 : 0;
  [[1.12, .3, .06], [1.3, .4, .085], [1.53, .54, .11]].forEach(([x, y, r], i) => { const q = P(x, y, 0, 0); b.disc(q[0], q[1], r * s, MAIN, i < ex ? .7 : GH); });
  [[1.32, .78, .1], [1.52, 1.0, .13], [1.4, 1.32, .16]].forEach(([x, y, r], i) => { const q = P(x, y, 0, 0); b.disc(q[0], q[1], r * s, SKY, i < hi ? .7 : GH); });
  const z = Math.round(4 * u) || 1, t12 = t => Math.floor(t * 12) / 11, hare = car.evt('hare'), bird = car.evt('bird'), uf = car.evt('ufo'), sr = car.evt('star'), wd = car.evt('weed');
  if (hare >= 0) { const i = Math.floor(hare * 12); b.spr(V.SPR.hare[i & 1], W * (1 - i / 11), gy + (i & 1 ? 2 : 12) * u, z, WARM, 1, true); }
  if (bird >= 0) { const q = P(-.2, 1.76); b.spr(V.SPR.bird[Math.floor(bird * 14) & 1], q[0], q[1] - 20 * u, z, WARM, 1); }
  if (uf >= 0) b.spr(V.SPR.ufo[0], W * (1 - t12(uf)), Y(.2), z, HOT, 1);
  if (sr >= 0) for (let i = 0; i < 4; i++) { const x = W * (.9 - t12(sr) * .6), y = Y(.06 + t12(sr) * .16); bar(x + i * 16 * u, y - i * 7 * u, x + (i * 16 + 11) * u, y - (i * 7 + 5) * u, true, WARM, 1 - i * .22); }
  if (wd >= 0) V.weed(b, W * (1.1 - t12(wd) * 1.2), gy + 26 * u, 30 * u, Math.floor(wd * 12) / 12 + .02);
  if (car.cts > 108) for (let i = 0; i < 4; i++) { const q = P(-.5 + (i & 1) * .3, 1.86 + i * .13, 0, 0); b.disc(q[0], q[1], (5 + i * 2) * u, HOT, (i + Math.floor(st.t * 5)) % 4 ? .9 : GH); }
  if (!car.on && !car.crank && car.v < .1) { const i = Math.floor(st.t * 1.5) % 4; for (let j = 0; j < 3; j++) { const q = P(.72 + j * .24, 1.62 + j * .17, 0, 0); b.spr(V.SPR.z[0], q[0], q[1], Math.round((3 + j) * u) || 1, SKY, j < i ? 1 : GH); } }
}

V.drawSeg = (b, S, car, st, dt, k, lights) => {
  const { w: W, h: H, F } = b, Y = q => b.T + F * q, s = W * Math.min(.8, S.size) / 4.5, gx = W / 2, gy = Y(.83), u = W / 400, GH = .02 + .11 * S.ghost;
  // такт перескоков
  st.tick = (st.tick || 0) + dt; if (st.tick > .085 || !st.pose) { st.tick = 0; const p = car.pose(k); st.pose = { h: clamp(Math.round(p.heave * s / (6 * u)), -1, 4) * 6 * u, p: clamp(Math.round(p.pitch / .03), -3, 3) * .03, spin: Math.floor(p.spin * 1.6), d: car.dist, w: [Math.round((p.wF - p.heave) * s / (5 * u)) * 5 * u, Math.round((p.wR - p.heave) * s / (5 * u)) * 5 * u] }; }
  const Q = st.pose, seg = (p, c, on, v = 1) => { b.poly(p, c, GH); if (on) b.poly(p, c, v); };
  // небо: все значки «напечатаны», горит нужный
  const night = S.time === 'night', dry = S.wx === 'clear' || S.wx === 'cloud', sun = [W * .84, Y(.12)], r = 20 * u;
  b.disc(...sun, r, WARM, GH); if (!night) b.disc(...sun, r, WARM, 1);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), d = Math.sin(a), n = 3 * u; seg([[sun[0] + c * r * 1.3 - d * n, sun[1] + d * r * 1.3 + c * n], [sun[0] + c * r * 1.7 - d * n, sun[1] + d * r * 1.7 + c * n], [sun[0] + c * r * 1.7 + d * n, sun[1] + d * r * 1.7 - c * n], [sun[0] + c * r * 1.3 + d * n, sun[1] + d * r * 1.3 - c * n]], WARM, dry && !night && S.time === 'day'); }
  { const m = [W * .66, Y(.11)]; for (const [on, v] of [[1, GH], [night, 1]]) if (on) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y < r * r && (x - r * .5) ** 2 + (y + r * .15) ** 2 > r * r * .72) b.set(m[0] + x, m[1] + y, MAIN, v); }
  for (const [i, x] of [[0, .14], [1, .40]]) { const on = S.wx !== 'clear' && (i === 0 || S.wx !== 'cloud' || true), y = Y(.1), c = W * x, z = 17 * u; const draw = v => { for (const [dx, dy, q] of [[-1.3, .2, .8], [-.3, -.2, 1.15], [.9, .1, .9]]) b.disc(c + dx * z, y + dy * z, q * z, SKY, v); b.rect(c - 2 * z, y + z * .35, 4.1 * z, z * .62, SKY, v); }; draw(GH); if (on) draw(.9);
    const rain = S.wx === 'rain' || S.wx === 'storm', ph = Math.floor(st.t * 5) + i; for (let j = 0; j < 8; j++) { const xx = c + (j % 4 - 1.5) * z * .95, yy = y + z * (1.5 + (j >> 2) * .95), on = (j + ph) % 3 !== 0; seg([[xx + 3 * u, yy], [xx + 6 * u, yy], [xx + 1 * u, yy + z * .7], [xx - 2 * u, yy + z * .7]], SKY, rain && on); } }
  { const on = S.wx === 'snow', ph = Math.floor(st.t * 2.4); for (let j = 0; j < 12; j++) { const x = W * (.07 + .078 * j), y = Y(.25 + .05 * (j % 3)), z = 4 * u; const f = v => { b.rect(x - z, y - u, 2 * z, 2 * u, MAIN, v); b.rect(x - u, y - z, 2 * u, 2 * z, MAIN, v); }; f(GH * .8); if (on && (j + ph) % 3) f(1); } }
  // горизонт: у каждого места свои фигуры, два набора горят по очереди
  const hb = gy - 1.76 * s, ph = Math.floor(Q.d / 7) % 2, tk = 5 * u;
  const bar = (x0, y0, x1, y1, on, c = FAR, v = .85, w = tk) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, a = (y1 - y0) / l * w / 2, d = (x1 - x0) / l * w / 2; seg([[x0 + a, y0 - d], [x1 + a, y1 - d], [x1 - a, y1 + d], [x0 - a, y0 + d]], c, on, v); };
  const peak = (x, w, h, on) => { const t = tk; seg([[x - w, hb], [x, hb - h], [x, hb - h + t * 2], [x - w + t * 2, hb]], FAR, on, .85); seg([[x + t * .4, hb - h + t * .6], [x + w, hb], [x + w - t * 2, hb], [x + t * .4, hb - h + t * 2.6]], FAR, on, .85); seg([[x - w * .2, hb - h * .66], [x + w * .2, hb - h * .66], [x + w * .1, hb - h * .54], [x, hb - h * .62], [x - w * .1, hb - h * .54]], FAR, on, .85); };
  const hill = (x, w, h, on) => { const P = [[-1, 0], [-.62, .72], [0, 1], [.62, .72], [1, 0]].map(([a, c]) => [x + a * w, hb - c * h]); for (let i = 0; i < 4; i++) bar(P[i][0] + 2 * u, P[i][1], P[i + 1][0] - 2 * u, P[i + 1][1], on); };
  const pine = (x, w, h, on) => { for (let i = 0; i < 3; i++) { const a = w * (.62 - i * .16), y = hb - h * (.12 + i * .27), z = h * .3; seg([[x - a, y], [x, y - z], [x, y - z + tk * 1.7], [x - a + tk * 1.6, y]], FAR, on, .85); seg([[x + tk * .4, y - z + tk * .3], [x + a, y], [x + a - tk * 1.6, y], [x + tk * .4, y - z + tk * 1.9]], FAR, on, .85); } };
  const MOTIF = {
    mount: (x, w, h, on) => peak(x, w, h, on), forest: (x, w, h, on, i) => { pine(x - w * .45, w * .8, h * (.9 + .4 * hash(i)), on); pine(x + w * .5, w * .7, h * .8, on); },
    fields: (x, w, h, on, i) => { if (i % 2) return hill(x, w, h * .45, on); const a = w * .5, c = h * .42; bar(x - a, hb, x - a, hb - c, on); bar(x + a, hb, x + a, hb - c, on); bar(x - a * 1.25, hb - c - tk, x - tk * .4, hb - c * 1.9, on); bar(x + a * 1.25, hb - c - tk, x + tk * .4, hb - c * 1.9, on); seg(box(x - a * .5, hb - c * .8, x + a * .5, hb - c * .25), WARM, on); },
    desert: (x, w, h, on, i) => { if (i % 2) { bar(x - w, hb, x - w * .7, hb - h * .8, on); bar(x - w * .64, hb - h * .84, x + w * .64, hb - h * .84, on); bar(x + w * .7, hb - h * .8, x + w, hb, on); return; } const z = h * .95; bar(x, hb, x, hb - z, on, FAR, .85, tk * 1.6); bar(x - w * .1, hb - z * .4, x - w * .38, hb - z * .4, on); bar(x - w * .38, hb - z * .46, x - w * .38, hb - z * .76, on); bar(x + w * .1, hb - z * .3, x + w * .38, hb - z * .3, on); bar(x + w * .38, hb - z * .36, x + w * .38, hb - z * .62, on); },
    city: (x, w, h, on, i) => { const a = w * (.45 + .2 * hash(i + 3)), z = h * (.8 + .75 * hash(i + 21)); bar(x - a, hb, x - a, hb - z, on); bar(x + a, hb, x + a, hb - z, on); bar(x - a, hb - z - 2 * u, x + a, hb - z - 2 * u, on); const n = Math.max(2, Math.floor(z / (15 * u))); for (let r = 0; r < n; r++) for (let q = 0; q < 2; q++) { const X = x + (q ? .12 : -.62) * a, Y = hb - z + (r + .45) * z / n; seg(box(X, Y, X + a * .5, Y + 7 * u), WARM, on && hash(i * 31 + r * 5 + q) > (S.time === 'day' ? .85 : .3)); } },
    coast: (x, w, h, on, i) => { if (i % 2) { for (let r = 0; r < 3; r++) for (let q = -2; q <= 2; q++) seg(box(x + (q + (r & 1) * .5) * w * .42, hb - (r * 11 + 6) * u, x + (q + (r & 1) * .5) * w * .42 + w * .3, hb - (r * 11 + 2) * u), SKY, on && (q + r + Math.floor(st.t * 1.5)) % 3 !== 0); return; } const z = h * 1.05, X = x + w * .18; bar(x, hb, X, hb - z * .74, on, FAR, .85, tk * 1.3); for (const [a, c] of [[-.75, .62], [-.5, .98], [.42, 1.02], [.8, .66]]) bar(X + a * w * .12, hb - z * .78, X + a * w * .8, hb - z * c, on, FAR, .85, tk * 1.2); },
    moon: (x, w, h, on, i) => { hill(x, w, h * (i % 2 ? .3 : .5), on); for (let q = 0; q < 3; q++) bar(x + (hash(i * 5 + q) - .5) * w * 2, hb - h * (.8 + q * .3), x + (hash(i * 5 + q) - .5) * w * 2 + tk, hb - h * (.8 + q * .3), on, MAIN); },
  }[S.biome];
  if (MOTIF) for (let i = 0; i < 4; i++) { MOTIF(W * (.08 + i * .30), W * .13, F * (.13 + .04 * hash(i)), ph === 0, i * 2); MOTIF(W * (-.06 + i * .30), W * .11, F * (.11 + .05 * hash(i + 9)), ph === 1, i * 2 + 1); }
  if (S.view === 'rear') return segRear(b, S, car, st, Q, seg, bar, { u, hb, GH, lights, Y });
  // земля: столбики-уровни и бегущая разметка
  const n = 20, cw = W / n; for (let i = 0; i < n; i++) { const dx = ((i + .5) * cw - gx) / s, lv = Math.round(clamp(car.h(dx) * k * 9 + 1.2, 0, 3)); for (let j = 0; j < 4; j++) seg(box(i * cw + 1.5 * u, gy + (15 - j * 7) * u, (i + 1) * cw - 1.5 * u, gy + (20 - j * 7) * u).map(([x, y]) => [x + 2 * u, y]), FAR, j <= lv && j < 3, j === lv ? 1 : .55); }
  const st2 = Math.floor(Q.d * 2.2); for (let i = 0; i < 14; i++) { const x = i * W / 14, y = gy + 34 * u; seg([[x + 6 * u, y], [x + 24 * u, y], [x + 20 * u, y + 9 * u], [x + 2 * u, y + 9 * u]], WARM, (i + st2) % 3 !== 0); }
  // до краёв экрана: ближняя обочина крупными плитками, наверху звёзды
  for (let r = 0; gy + (56 + r * 24) * u < H; r++) { const m = Math.max(3, 9 - r * 2), sh = Math.floor(Q.d * (3 + r)) % 2, y = gy + (56 + r * 24) * u; for (let i = -1; i <= m; i++) { const x = (i + (r & 1) * .5) * W / m; seg([[x + 7 * u, y], [x + W / m - 5 * u, y], [x + W / m - 9 * u, y + 15 * u], [x + 3 * u, y + 15 * u]], FAR, (i + sh) % 2 === 0, .34); } }
  for (let i = 0; i < 9; i++) { const x = W * (.06 + i * .11), y = b.T * (.25 + .5 * hash(i + 3)), z = 5 * u; if (b.T) for (const v of [GH, ...(night && dry ? [.8] : [])]) { b.rect(x - z, y - u, 2 * z, 2 * u, MAIN, v); b.rect(x - u, y - z, 2 * u, 2 * z, MAIN, v); } }
  // машина
  const P = (x, y, h = Q.h, p = Q.p) => [gx + x * s, gy - (y + p * x) * s - h], wink = car.evt('wink'), eye = wink >= 0 ? (wink * 5 | 0) % 2 === 0 : lights;
  for (const [c, p] of CAR) b.poly(inset(p.map(([x, y]) => P(x, y, 0, 0)), 1.2 * u), c, GH);
  for (const [c, p, t] of CAR) { const on = t === 'lamp' ? eye : t === 'tail' ? lights || car.brake > .1 : t === 'turn' ? lights : true; if (on) b.poly(inset(p.map(([x, y]) => P(x, y)), 1.2 * u), c, t === 'tail' && car.brake < .1 ? .6 : 1); }
  for (const [j, ax] of [AX, -AX].entries()) {
    const [cx, cy0] = P(ax, TIRE), arcs = (cy, on) => { const R = TIRE * s, m = 12; for (let i = 0; i < m; i++) { const a = i / m * 2 * Math.PI, e = 2 * Math.PI / m - .09, q = [0, .5, 1].map(t => a + e * t), p = [...q.map(t => [cx + Math.cos(t) * R, cy + Math.sin(t) * R]), ...q.reverse().map(t => [cx + Math.cos(t) * R * .74, cy + Math.sin(t) * R * .74])]; if (!on) b.poly(p, SKY, GH); else b.poly(p, SKY, (i + 400000 - Q.spin) % 3 ? 1 : .35); }
      for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * Math.PI, d = .2, p = [[a - d, .62], [a + d, .62], [a + d * .8, .24], [a - d * .8, .24]].map(([t, r]) => [cx + Math.cos(t) * R * r, cy + Math.sin(t) * R * r]); if (!on) b.poly(p, MAIN, GH); else if (((i - Q.spin) % 2 + 2) % 2) b.poly(p, MAIN, 1); } b.disc(cx, cy, R * .15, MAIN, on ? 1 : GH); };
    arcs(gy - TIRE * s, 0); arcs(cy0 - Q.w[j], 1);
  }
  // выхлоп и луч
  const ex = car.on ? Math.floor(st.t * (4 + car.rpm / 700)) % 4 : -1; [[-2.42, .42, .06], [-2.6, .5, .085], [-2.8, .62, .11]].forEach(([x, y, r], i) => { const q = P(x, y, 0, 0); if (q[0] < -10) return; b.disc(q[0], q[1], r * s, MAIN, GH); if (i < ex) b.disc(q[0], q[1], r * s, MAIN, .7); });
  // пар на прогреве и дым от газа: второй ряд клубов, поднимается
  const hi = car.state === 'warmup' ? 1 + Math.floor(st.t * 1.6) % 4 : car.state === 'rev' && car.gas > .1 ? 3 : 0; [[-2.5, .78, .1], [-2.36, 1.02, .13], [-2.5, 1.3, .16]].forEach(([x, y, r], i) => { const q = P(x, y, 0, 0); b.disc(q[0], q[1], r * s, SKY, i < hi ? .7 : GH); });
  for (let i = 0; i < 3; i++) { const x0 = 2.13 + i * .26, x1 = x0 + .2, y = .8, q = [[x0, y + .03 + i * .05], [x1, y + .07 + i * .05], [x1, y - .12 - i * .1], [x0, y - .06 - i * .1]].map(([a, c]) => P(a, c, 0, 0)); seg(q, WARM, eye, 1 - i * .2); }
  const hare = car.evt('hare'), bird = car.evt('bird'); if (hare >= 0) { const i = Math.floor(hare * 12); b.spr(V.SPR.hare[i & 1], W * (1 - i / 11), gy + (i & 1 ? 4 : 14) * u, Math.round(4 * u) || 1, WARM, 1, true); } if (bird >= 0) b.spr(V.SPR.bird[Math.floor(bird * 14) & 1], P(-.7, 1.74)[0], P(-.7, 1.74)[1] - 20 * u, Math.round(4 * u) || 1, WARM, 1);
  { const uf = car.evt('ufo'), sr = car.evt('star'), wd = car.evt('weed'), z = Math.round(4 * u) || 1, qx = t => Math.floor(t * 12) / 11;
    if (uf >= 0) b.spr(V.SPR.ufo[0], W * (1 - qx(uf)), Y(.2), z, HOT, 1); if (sr >= 0) for (let i = 0; i < 4; i++) bar(W * (.9 - qx(sr) * .6) + i * 16 * u, Y(.06 + qx(sr) * .16) - i * 7 * u, W * (.9 - qx(sr) * .6) + (i * 16 + 11) * u, Y(.06 + qx(sr) * .16) - (i * 7 + 5) * u, true, WARM, 1 - i * .22);
    if (wd >= 0) V.weed(b, W * (1.1 - qx(wd) * 1.2), gy + 22 * u, 30 * u, Math.floor(wd * 12) / 12 + .02);
    for (const q of car.puddles) { const d = q - Q.d, x = gx + d * s; if (Math.abs(x - gx) > W) continue; for (let i = -2; i < 2; i++) seg(box(x + i * 13 * u, gy - 7 * u, x + (i * 13 + 10) * u, gy - u), SKY, true); if (Math.abs(d) < 1.9 && car.v > 1) for (let i = 0; i < 6; i++) bar(gx + (i < 3 ? -AX : AX) * s + (i % 3 - 1) * 22 * u, gy - 18 * u, gx + (i < 3 ? -AX : AX) * s + (i % 3 - 1) * 36 * u, gy - 40 * u, (i + Math.floor(st.t * 12)) % 2, SKY, 1); }
    if (car.cts > 108) for (let i = 0; i < 4; i++) { const q = P(1.45 + (i & 1) * .3, 1.2 + i * .17, 0, 0); b.disc(q[0], q[1], (5 + i * 2) * u, HOT, (i + Math.floor(st.t * 5)) % 4 ? .9 : GH); } }
  if (!car.on && !car.crank && car.v < .1) { const i = Math.floor(st.t * 1.5) % 4; for (let j = 0; j < 3; j++) { const q = P(1.15 + j * .28, 1.28 + j * .2, 0, 0); b.spr(V.SPR.z[0], q[0], q[1], Math.round((3 + j) * u) || 1, SKY, j < i ? 1 : GH); } }
};

// ---------- шапка и подвал: поверх живой картинки, на полупрозрачной подложке ----------
const calendar = {
  ru: ['ВС ПН ВТ СР ЧТ ПТ СБ', 'ВОСКРЕСЕНЬЕ ПОНЕДЕЛЬНИК ВТОРНИК СРЕДА ЧЕТВЕРГ ПЯТНИЦА СУББОТА', 'ЯНВ ФЕВ МАР АПР МАЯ ИЮН ИЮЛ АВГ СЕН ОКТ НОЯ ДЕК', 'КМ/Ч'],
  en: ['SUN MON TUE WED THU FRI SAT', 'SUNDAY MONDAY TUESDAY WEDNESDAY THURSDAY FRIDAY SATURDAY', 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC', 'KM/H'],
  ka: ['კვი ორშ სამ ოთხ ხუთ პარ შაბ', 'კვირა ორშაბათი სამშაბათი ოთხშაბათი ხუთშაბათი პარასკევი შაბათი', 'იან თებ მარ აპრ მაი ივნ ივლ აგვ სექ ოქტ ნოე დეკ', 'კმ/სთ'],
};
const [shortDays, days, months, unit] = calendar[window.i18n.lang];
const WDS = shortDays.split(' '), WD = days.split(' '), MO = months.split(' ');
V.media = { play: true, title: 'Фрегат', artist: 'Порез на Собаке', pos: 74, len: 280 };
// градусы по погоде, пока не заданы руками
V.temp = S => V.tempFix ?? (S.biome === 'moon' ? -60 : S.wx === 'snow' ? -6 : S.biome === 'desert' ? 33 : S.biome === 'coast' ? 24 : S.time === 'day' ? 16 : 7);
const TRACK = 14, TURN = 22; // секунды: сколько видно трек и через сколько всё повторяется
// Размеры в точках надписи. big — масштаб строки, spd — скорости, m — отступ от края, eq — высота широкого эквалайзера.
// Высота складывается из строк, поэтому крупная и мелкая точка стоят одинаково плотно.
const lay = (fc, hot, wide) => {
  const L = hot ? { big: 1, spd: 1, pad: 1, gap: 1, bar: 1, eq: 5, m: 2 } : fc <= 2 ? { big: 2, spd: 3, pad: 5, gap: 4, bar: 2, eq: 12, m: 7 } : fc === 3 ? { big: 1, spd: 2, pad: 3, gap: 3, bar: 2, eq: 8, m: 4 } : { big: 1, spd: 1, pad: 2, gap: 2, bar: 1, eq: 6, m: 3 };
  L.txt = 7 * L.big + L.gap + 7; L.head = 2 * L.pad + 7 * L.spd; L.foot = L.pad + L.txt + L.pad + (wide ? L.eq + 1 : 0) + L.bar; return L;
};
// число точками или сегментами; возвращает ширину
const num = (b, S, s, x, y, k, c, v, measure) => {
  const h = 7 * k; if (S.fstyle !== 'seg' || h < 14) { if (!measure) b.text(s, x, y, k, c, v); return V.textW(s, k); }
  const w = Math.round(h * .54), t = Math.max(1, Math.round(h * .14)), g = Math.max(2, Math.round(t * .8)); if (!measure) V.seg(b, s, x + h * .05, y, w, h, t, g, c, v, S.ghost > .3 ? (.02 + .1 * S.ghost) * v : 0, .08); return V.segW(s, w, t, g) + h * .1;
};
// шапка: слева скорость, справа передача. Мотор перегрет — между ними его градусы. A — видимость: без зажигания шапки нет
function head(b, S, car, L, A) {
  const { w: W } = b, d = car.data(), k = L.spd, q = Math.max(1, k - 1), y = L.pad, yq = y + 7 * (k - q), y1 = y + 7 * (k - 1);
  if (S.rev) { const n = Math.floor(W / (W >= 190 ? 5 : 3)), w = W / n; for (let i = 0; i < n; i++) b.rect(Math.round(i * w), 0, Math.max(1, Math.round(w) - 1), L.bar, i > n * .86 ? HOT : MAIN, (i / n < d.rpm / 5500 ? 1 : .16) * A); }
  const seg = S.fstyle === 'seg' && k > 1, ghost = seg && S.ghost > .3, spd = String(d.kmh), full = num(b, S, '100', 0, 0, k, 0, 0, true), sw = num(b, S, ghost ? spd.padStart(3) : spd, L.m, y, k, MAIN, A), un = unit, gap = q + (seg ? 3 : 2), gx = W - L.m - V.textW(d.gear, k);
  b.text(un, L.m + sw + gap, y1, 1, SKY, .85 * A); b.text(d.gear, gx, y, k, WARM, A);
  if (d.cts > 105) { const t = `${d.cts}°`, a = L.m + full + gap + V.textW(un), z = W - L.m - V.textW('D4', k), x = Math.round((a + z - num(b, S, t, 0, 0, q, 0, 0, true) - 7 * q) / 2); b.spr(V.ICON.heat, x, yq, q, HOT, A); num(b, S, t, x + 7 * q, yq, q, HOT, A); }
}
// подвал: трек и погода с датой сменяют друг друга, полоска трека всегда по самому низу
function foot(b, S, car, st, now, L, dt) {
  const { w: W, h: H } = b, M = V.media, T = V.temp(S), wide = S.eq === 'wide', stay = S.calm !== 'live' && car.v > .4, y0 = L.pad, y2 = y0 + 7 * L.big + L.gap, m = L.m;
  const want = M.play && M.pos % TURN < TRACK ? 'track' : 'world'; st.page ||= want; st.pa ??= 1;
  if (st.page !== want) { st.pa -= dt / .4; if (st.pa <= 0) { st.pa = 0; st.page = want; } } else st.pa = Math.min(1, st.pa + dt / .4);
  const A = st.pa;
  const run = (s, y, w, k, c) => { // длинная строка едет, короткая стоит
    const len = V.textW(s, k); if (len <= w) return b.text(s, m, y, k, c, A);
    const span = len + 30 * k, o = stay ? 0 : Math.floor(Math.max(0, st.ft % (span / (W * .16) + 2) - 2) * W * .16), t = st.tmp && st.tmp.w === w && st.tmp.h === 7 * k ? st.tmp : (st.tmp = new Buf(w, 7 * k)); t.clear(); t.text(s, -o, 0, k, c, A); t.text(s, span - o, 0, k, c, A);
    for (let j = 0; j < t.h; j++) for (let i = 0; i < w; i++) if (t.v[j * w + i]) b.set(m + i, y + j, c, t.v[j * w + i]);
  };
  const eq = (x, y, w, h, a) => { // столбики, у широкого ниже к краям
    const st1 = W >= 190 ? 5 : 3, n = Math.max(4, Math.floor((w + 1) / st1)), x0 = x + ((w + 1 - n * st1) >> 1);
    for (let i = 0; i < n; i++) { const q = stay ? .35 : .5 + .5 * Math.sin(st.ft * (3 + hash(i) * 5) + i * 1.7), f = M.play ? clamp(.12 + .88 * q * (.45 + .55 * V.noise(st.ft * 2 + i * .6)) * (wide ? 1 - Math.abs(i / n - .4) * .7 : 1)) : 0, hh = Math.round(h * f); for (let j = 0; j < h; j++) { if (W >= 190 && j % 3 === 2) continue; b.rect(x0 + i * st1, y + h - 1 - j, st1 - 1, 1, j > h * .72 ? HOT : MAIN, (j < hh ? .95 : .1) * a); } }
  };
  if (M.play) { const f = clamp(M.pos / M.len), y = H - L.bar; if (S.fstyle === 'seg') { const n = Math.floor(W / (W >= 190 ? 6 : 4)), w = W / n; for (let i = 0; i < n; i++) b.rect(Math.round(i * w), y, Math.round(w) - 1, L.bar, WARM, i / n < f ? 1 : .22); } else { b.rect(0, y, W, L.bar, WARM, .22); b.rect(0, y, W * f, L.bar, WARM, 1); } }
  if (wide) eq(m, H - L.bar - 1 - L.eq, W - 2 * m, L.eq, 1);
  if (st.page === 'track') {
    const ew = wide ? 0 : Math.round(W * .23), w = W - 2 * m - (ew ? ew + m : 0); run(M.title.toUpperCase(), y0, w, L.big, MAIN); run(M.artist.toUpperCase(), y2, W < 130 ? W - 2 * m : w, 1, SKY); if (ew) eq(W - m - ew, y0, ew, W < 130 ? 7 : L.txt, A); // крупной точке исполнитель нужен во всю ширину
    return;
  }
  const date = `${now.getDate()} ${MO[now.getMonth()]}`, ic = V.ICON[S.wx === 'clear' && S.time === 'night' ? 'night' : S.wx], t = `${T > 0 ? '+' : T < 0 ? '-' : ''}${Math.abs(T)}°`, ik = Math.max(1, Math.floor(L.txt / 11)), iw = 11 * ik;
  const over = (wd, k) => Math.max(V.textW(date, L.big), V.textW(wd)) + iw + num(b, S, t, 0, 0, k, 0, 0, true) + 4 * m > W;
  let k = Math.floor(L.txt / 7), wd = WD[now.getDay()]; while (k > 1 && over(wd, k)) k--; if (over(wd, k)) wd = WDS[now.getDay()]; // длинный день крупными точками не влезает
  const tw = num(b, S, t, 0, 0, k, 0, 0, true), tx = W - m - tw; b.text(date, m, y0, L.big, MAIN, A); b.text(wd, m, y2, 1, SKY, A);
  num(b, S, t.replace('+', S.fstyle === 'seg' && k > 1 ? '' : '+'), S.fstyle === 'seg' && k > 1 ? tx + (T > 0 ? tw - num(b, S, t.slice(1), 0, 0, k, 0, 0, true) : 0) : tx, y0 + Math.floor((L.txt - 7 * k) / 2), k, WARM, A); b.spr(ic, tx - iw - m, y0 + Math.floor((L.txt - iw) / 2), ik, SKY, A);
}

// ---------- весь экран ----------
// Newhaven, docs/display.md. В окне шириной 61 мм видна часть активной области 71,86 мм.
const NHD_WIDTH = Math.round(480 * 61 / 71.86);
class Screen {
  constructor(canvas, S) { this.S = S; this.d = new Display(canvas); this.st = { parts: [], t: Math.random() * 20 }; this.last = 0; }
  buf(key, w, h) { const b = this[key]; return b && b.w === w && b.h === h ? b : (this[key] = new Buf(w, h)); }
  draw(car, dt, panel, lightsMode, now) {
    const S = this.S, st = this.st, hot = panel === 'hot', PW = hot ? 100 : NHD_WIDTH, PH = hot ? 160 : 480, cx = hot ? 7 : 1, cy = hot ? 6 : 1;
    this.d.size(PW * cx, PH * cy);
    const moving = car.v > .4, still = S.calm === 'still' && moving, k = S.bounce * (still ? 0 : S.calm === 'calm' && moving ? .35 : 1);
    const wet = S.wx === 'rain' || S.wx === 'snow' || S.wx === 'fog' || S.wx === 'storm', lights = lightsMode === 'on' || lightsMode === 'auto' && (S.time !== 'day' || wet) && (car.on || car.crank > 0 || moving); car.lightsOn = lights;
    // «замирает»: на ходу картинка сцены не меняется
    const c = still ? st.frozen || (st.frozen = Object.assign(Object.create(Object.getPrototypeOf(car)), car, { v: .6, acc: 0, roll: 0, yF: 0, yR: 0, wF: 0, wR: 0, ev: [], on: true, crank: 0, brake: 0, gas: 0, state: 'cruise' })) : car; if (!still) st.frozen = null; const sdt = still ? 0 : dt;
    if (still) { c.brake = car.brake; } st.t += still ? 0 : dt; st.ft = (st.ft || 0) + dt;
    // сцена занимает весь экран; b.T и b.F — свободная середина между шапкой и подвалом
    const segs = S.art === 'seg' && V.flat(S), fc = hot ? 1 : S.fcell, L = lay(fc, hot, S.eq === 'wide'), hh = L.head * fc, fh = L.foot * fc, light = S.bar === 'light' && !hot, cell = hot || segs ? 1 : S.cell, W = Math.floor(PW / cell), H = Math.ceil(PH / cell), tone = segs ? 'smooth' : hot && S.tone === 'smooth' ? 'four' : S.tone;
    const run = car.on || car.crank > 0 || moving; st.ha = st.ha == null ? +run : clamp(st.ha + (run ? dt : -dt) / .6); const A = st.ha; // место под шапкой остаётся, чтобы машина не прыгала
    const b = this.buf('scene', W, H); b.clear(); b.T = hh / cell; b.F = (PH - hh - fh) / cell;
    (S.art === 'map' ? V.drawMap : !V.flat(S) ? V.draw3D : S.art === 'seg' ? V.drawSeg : S.view === 'rear' ? V.drawRear : V.drawSide)(b, S, c, st, sdt, k, lights); st.vw = S.view;
    if (S.persist > 0) b.persist(Math.pow(S.persist * .985, dt * 60)); else b.pv.fill(0);
    if (st.cut > 0) { st.cut -= dt / .55; for (let i = 0, q = 1 - st.cut; i < b.v.length; i++) if (V.hash2(i % W, (i / W) | 0) > q) b.v[i] = 0; }
    const R = [{ buf: b, x: ((PW - W * cell) >> 1) * cx, y: 0, cell: cell * cx, cellH: cell * cy, shape: hot ? 'square' : S.shape, tone, ghost: !segs }];
    // на ЖК HOTHMI полупрозрачности нет: сцена под надписями редеет узором, а сами надписи одного тона
    if (hot) { for (let y = 0; y < H; y++) if (y < hh || y >= PH - fh) for (let i = y * W; i < y * W + W; i++) b.v[i] *= y < hh ? 1 - .84 * A : .16; }
    else for (const top of [true, false]) { const h = top ? hh : fh, f = top ? A : 1, a = (S.bar === 'fade' ? .9 : light ? .84 : .74) * f; if (a) R.push(S.bar === 'fade' ? { plate: 1, top, h: h + 26, a, b: 0, line: 0 } : { plate: 1, top, h, a, b: a, line: light ? 0 : 1, edge: .75 * f, light }); }
    const FW = Math.floor(PW / fc), x = ((PW - FW * fc) >> 1) * cx, put = (key, h, y, f) => { const q = this.buf(key, FW, h); q.clear(); f(q); if (hot) q.c.fill(MAIN); R.push({ over: 1, ink: light, buf: q, x, y: y * cy, cell: fc * cx, cellH: fc * cy, shape: hot ? 'square' : S.shape }); };
    if (A) put('hb', L.head, 0, q => head(q, S, car, L, A)); put('fb', L.foot, PH - fh, q => foot(q, S, car, st, now, L, dt));
    this.d.render(R, hot ? { ...S, glow: 0, bloom: 0, mesh: 'none', scan: 0, vig: 0, jitter: 0, bright: 1, pal: V.PAL[S.pal].lcd ? S.pal : 'lcd' } : S);
  }
}
V.Screen = Screen;
}
