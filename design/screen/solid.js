'use strict';
// Объёмный Wagoneer: своя модель из плоских граней, свой растеризатор с z-буфером. Одна модель даёт все обзоры и три вида: объём, каркас, точки.
// Оси: x — вперёд, y — вверх, z — вправо; ноль под серединой базы, метры.
{
const V = window.VFD, { clamp, lerp, smooth, noise, noise2, hash, hash2, MAIN, FAR, WARM, HOT, SKY, WB, TIRE } = V;
const AX = WB / 2, PI = Math.PI, rad = d => d * PI / 180;

class R3 {
  constructor() { this.v = []; }
  cam(b, o) {
    this.b = b; const { az, el } = o, ce = Math.cos(el), se = Math.sin(el), sa = Math.sin(az), ca = Math.cos(az);
    this.o = o; this.f = [-sa * ce, -se, -ca * ce]; this.r = [ca, 0, -sa];
    this.u = [this.r[1] * this.f[2] - this.r[2] * this.f[1], this.r[2] * this.f[0] - this.r[0] * this.f[2], this.r[0] * this.f[1] - this.r[1] * this.f[0]];
    this.e = [o.tx + sa * ce * o.dist, o.ty + se * o.dist, ca * ce * o.dist + (o.tz || 0)];
    const L = [0, 1, 2].map(i => (i === 1 ? .72 : 0) + this.r[i] * .38 - this.f[i] * .42), n = Math.hypot(...L); this.L = L.map(x => x / n);
  }
  view(p) { const { e, r, u, f } = this, x = p[0] - e[0], y = p[1] - e[1], z = p[2] - e[2]; return [x * r[0] + y * r[1] + z * r[2], x * u[0] + y * u[1] + z * u[2], x * f[0] + y * f[1] + z * f[2]]; }
  scr(c, bias = 0) { const o = this.o; if (o.ortho) return [o.cx + c[0] * o.ortho, o.cy - c[1] * o.ortho, (300 - c[2] + bias) * .003]; const s = o.focal / c[2]; return [o.cx + c[0] * s, o.cy - c[1] * s, 1 / Math.max(.05, c[2] - bias)]; }
  /** mode: 0 — заливка, 1 — только глубина (чёрным) */
  poly(pts, c, v, bias = 0, black = false) {
    let q = pts.map(p => this.view(p));
    if (!this.o.ortho) { const N = .35; if (q.some(p => p[2] < N)) { const out = []; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; if (a[2] >= N) out.push(a); if ((a[2] < N) !== (b[2] < N)) { const t = (N - a[2]) / (b[2] - a[2]); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), N]); } } q = out; if (q.length < 3) return; } }
    const s = q.map(p => this.scr(p, bias)), B = this.b, W = B.w, H = B.h;
    // плоскость глубины по самому большому треугольнику веера
    let best = 0, A, C; for (let i = 1; i + 1 < s.length; i++) { const D = (s[i][0] - s[0][0]) * (s[i + 1][1] - s[0][1]) - (s[i + 1][0] - s[0][0]) * (s[i][1] - s[0][1]); if (Math.abs(D) > Math.abs(best)) { best = D; A = s[i]; C = s[i + 1]; } }
    if (Math.abs(best) < .02) return;
    const o = s[0], a1 = A[0] - o[0], b1 = A[1] - o[1], q1 = A[2] - o[2], a2 = C[0] - o[0], b2 = C[1] - o[1], q2 = C[2] - o[2];
    const gx = (q1 * b2 - q2 * b1) / best, gy = (a1 * q2 - a2 * q1) / best;
    let y0 = Infinity, y1 = -Infinity; for (const p of s) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    y0 = Math.max(0, Math.ceil(y0 - .5)); y1 = Math.min(H - 1, Math.floor(y1 - .5)); const xs = [];
    for (let y = y0; y <= y1; y++) {
      const sy = y + .5; xs.length = 0;
      for (let i = 0, j = s.length - 1; i < s.length; j = i++) { const p = s[i], r = s[j]; if ((p[1] <= sy) !== (r[1] <= sy)) xs.push(p[0] + (sy - p[1]) * (r[0] - p[0]) / (r[1] - p[1])); }
      xs.sort((m, n) => m - n);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xa = Math.max(0, Math.ceil(xs[k] - .5)), xb = Math.min(W - 1, Math.floor(xs[k + 1] - .5));
        let z = o[2] + (xa + .5 - o[0]) * gx + (sy - o[1]) * gy;
        for (let i = y * W + xa, e = y * W + xb; i <= e; i++, z += gx) if (z >= B.q[i]) { B.q[i] = z; if (black) { B.c[i] = 0; B.v[i] = 0; } else { B.c[i] = c; B.v[i] = v; } }
      }
    }
  }
  // освещённость грани
  lit(p) {
    const a = p[0], b = p[1], c = p[2], x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2];
    let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const n = Math.hypot(nx, ny, nz) || 1;
    const E = this.o.ortho ? [-this.f[0], -this.f[1], -this.f[2]] : [this.e[0] - a[0], this.e[1] - a[1], this.e[2] - a[2]];
    const s = nx * E[0] + ny * E[1] + nz * E[2] < 0 ? -1 : 1; return Math.max(0, (nx * this.L[0] + ny * this.L[1] + nz * this.L[2]) * s / n);
  }
  line(a, b, c, v, bias = .03) {
    let p = this.view(a), q = this.view(b); const N = .35;
    if (!this.o.ortho) { if (p[2] < N && q[2] < N) return; if (p[2] < N || q[2] < N) { const t = (N - p[2]) / (q[2] - p[2]), m = [lerp(p[0], q[0], t), lerp(p[1], q[1], t), N]; p[2] < N ? p = m : q = m; } }
    const s = this.scr(p, bias), e = this.scr(q, bias), B = this.b, n = Math.ceil(Math.max(Math.abs(s[0] - e[0]), Math.abs(s[1] - e[1]), 1)); if (n > 3000) return;
    for (let i = 0; i <= n; i++) { const t = i / n, x = Math.floor(lerp(s[0], e[0], t)), y = Math.floor(lerp(s[1], e[1], t)); if (x < 0 || y < 0 || x >= B.w || y >= B.h) continue; const k = y * B.w + x, z = lerp(s[2], e[2], t); if (z >= B.q[k]) { B.c[k] = c; B.v[k] = v; } }
  }
  dot(p, c, v, bias = .03, r = 0, sm = 0) {
    const q = this.view(p); if (!this.o.ortho && q[2] < .4) return; const s = this.scr(q, bias), B = this.b, R = r ? Math.min(B.w * .09, r * (this.o.ortho || this.o.focal / q[2])) : 0;
    if (R > .8) { for (let y = Math.floor(s[1] - R); y <= s[1] + R; y++) for (let x = Math.floor(s[0] - R); x <= s[0] + R; x++) { if (x < 0 || y < 0 || x >= B.w || y >= B.h || (x + .5 - s[0]) ** 2 + (y + .5 - s[1]) ** 2 > R * R) continue; const k = y * B.w + x; const w = sm ? v * V.cloud(x + .5 - s[0], y + .5 - s[1], R, sm) : v; if (s[2] >= B.q[k] && w > B.v[k]) { B.c[k] = c; B.v[k] = w; } } return; }
    const x = Math.floor(s[0]), y = Math.floor(s[1]); if (x < 0 || y < 0 || x >= B.w || y >= B.h) return; const k = y * B.w + x; if (s[2] >= B.q[k] && v > B.v[k]) { B.c[k] = c; B.v[k] = v; }
  }
}

// ---------- модель ----------
const F = [], E = []; // грани и рёбра
const f = (p, c, v, b = 0, tag) => F.push({ p, c, v, b, tag }), e = (p, v = 1, c = MAIN) => { for (let i = 0; i + 1 < p.length; i++) E.push({ a: p[i], b: p[i + 1], v, c }); };
const sz = y => .84 - Math.max(0, y - 1.06) * .42, cube = (x0, x1, y0, y1, z0, z1, c, v, tag) => {
  f([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], c, v, 0, tag); f([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], c, v, 0, tag);
  f([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], c, v, 0, tag); f([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], c, v * .4, 0, tag);
  f([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], c, v, 0, tag); f([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], c, v, 0, tag);
};
const archP = [[-.5, .5], [-.44, .72], [-.32, .87], [.32, .87], [.44, .72], [.5, .5]];
const win = V.SIDE.WIN, glass = .10, paint = .92;
for (const s of [1, -1]) {
  const S = pts => pts.map(([x, y]) => [x, y, sz(y) * s]);
  f(S([[1.97, .95], [.86, 1.06], [-2.05, 1.06], [-2.09, .98], [-2.09, .55], ...archP.map(([x, y]) => [x - AX, y]), ...archP.map(([x, y]) => [x + AX, y]), [1.98, .55]]), MAIN, paint, 0, 'side');
  f(S([[.86, 1.06], [.22, 1.55], [-1.80, 1.55], [-2.05, 1.06]]), MAIN, paint);
  for (const w of win) { f(S(w), MAIN, glass, .02, 'glass'); e([...S(w), S(w)[0]], .55); }
  for (const cx of [-AX, AX]) {
    const o = [[-.57, .48], [-.49, .75], [-.35, .93], [.35, .93], [.49, .75], [.57, .48]].map(([x, y]) => [x + cx, y]), i = archP.map(([x, y]) => [x + cx, y]);
    for (let j = 0; j < 5; j++) { f([[...o[j], .84 * s], [...o[j + 1], .84 * s], [...o[j + 1], .9 * s], [...o[j], .9 * s]], MAIN, .55); f([[...o[j], .9 * s], [...o[j + 1], .9 * s], [...i[j + 1], .9 * s], [...i[j], .9 * s]], MAIN, .42); f([[...i[j], .55 * s], [...i[j + 1], .55 * s], [...i[j + 1], .9 * s], [...i[j], .9 * s]], MAIN, .04); }
    e(o.map(p => [...p, .9 * s]), .9);
    f([[cx - .55, .45, .54 * s], [cx + .55, .45, .54 * s], [cx + .55, .95, .54 * s], [cx - .55, .95, .54 * s]], MAIN, .03);
  }
  // двери, молдинг, пинстрайп, фонари, поворотники, зеркала
  e(S([[.66, 1.06], [.66, .5]]), .35); e(S([[-.315, 1.55], [-.315, .5]]), .35); e(S([[-1.03, 1.06], [-.93, .9]]), .35);
  e(S([[.76, .655], [-.8, .655]]), .95); e(S([[1.95, .955], [-2.07, .985]]), .8);
  e(S([[-.05, .9], [-.2, .9]])); e(S([[-.76, .9], [-.9, .9]]));
  f([[1.99, .66, .845 * s], [1.86, .66, .845 * s], [1.86, .92, .845 * s], [1.985, .92, .845 * s]], WARM, .8, .02, 'turn'); f([[1.995, .66, .74 * s], [1.995, .66, .84 * s], [1.985, .92, .84 * s], [1.985, .92, .74 * s]], WARM, .8, .03, 'turn');
  f([[-2.095, .68, .845 * s], [-2.0, .68, .845 * s], [-2.0, .98, .845 * s], [-2.09, .98, .845 * s]], HOT, .55, .02, 'tail'); f([[-2.1, .68, .66 * s], [-2.1, .68, .84 * s], [-2.095, .98, .84 * s], [-2.095, .98, .66 * s]], HOT, .55, .03, 'tail');
  cube(.52, .64, 1.1, 1.24, .86 * s, 1.03 * s, MAIN, .95);
  for (const [y0, y1] of [[.665, .775], [.80, .91]]) { f([[2.0, y0, .53 * s], [2.0, y0, .72 * s], [1.995, y1, .72 * s], [1.995, y1, .53 * s]], WARM, .5, .03, 'lamp'); }
  e([[1.97, .95, .84 * s], [1.98, .6, .84 * s]], .9); e([[-2.05, 1.06, .84 * s], [-2.09, .98, .84 * s], [-2.09, .6, .84 * s]], .8);
  e([[.86, 1.06, .84 * s], [.22, 1.55, .634 * s], [-1.8, 1.55, .634 * s], [-2.05, 1.06, .84 * s]]); e([[1.97, .95, .84 * s], [.86, 1.06, .84 * s], [-2.05, 1.06, .84 * s]], .85);
  e([[-2.09, .5, .84 * s], [-1.86, .5, .84 * s]], .5); e([[-.78, .48, .84 * s], [.78, .48, .84 * s]], .7);
  e([[-.05, 1.66, .5 * s], [-1.65, 1.66, .5 * s]], .8);
}
const zz = (x, y, z) => [[x, y, -z], [x, y, z]];
f([...zz(1.97, .95, .84), ...zz(.86, 1.075, .84).reverse()], MAIN, paint);                                   // капот
f([...zz(.86, 1.07, .84), ...zz(.22, 1.55, .634).reverse()], MAIN, paint * .8);                                // рамка лобового
f([...zz(.80, 1.115, .74), ...zz(.27, 1.52, .59).reverse()], MAIN, glass, .02, 'glass');
f([...zz(.22, 1.55, .634), ...zz(-.6, 1.59, .62).reverse()], MAIN, paint); f([...zz(-.6, 1.59, .62), ...zz(-1.80, 1.55, .634).reverse()], MAIN, paint);
f([...zz(-1.80, 1.55, .634), ...zz(-2.05, 1.06, .84).reverse()], MAIN, paint * .8); f([...zz(-1.84, 1.5, .57), ...zz(-2.02, 1.14, .72).reverse()], MAIN, glass, .02, 'glass');
f([...zz(-2.05, 1.06, .84), ...zz(-2.09, .55, .84).reverse()], MAIN, paint); f([...zz(1.97, .95, .84), ...zz(1.985, .55, .84).reverse()], MAIN, paint);
f([[1.8, .46, -.8], [1.8, .46, .8], [-1.9, .46, .8], [-1.9, .46, -.8]], MAIN, .03);
// морда: решётка, хромированные рамки; корма: номер
f([[2.0, .665, -.5], [2.0, .665, .5], [1.99, .91, .5], [1.99, .91, -.5]], MAIN, .06, .02, 'dark');
e([[2.0, .66, -.52], [2.0, .66, .52], [1.995, .915, .52], [1.995, .915, -.52], [2.0, .66, -.52]], .95); e(zz(2.0, .79, .5), 1); for (const y of [.725, .85]) e(zz(2.0, y, .5), .4);
e(zz(1.97, .955, .84), 1); e(zz(.86, 1.07, .84), .6); e(zz(.22, 1.55, .634), 1); e(zz(-1.8, 1.55, .634), 1); e(zz(-2.05, 1.06, .84), .7);
e([[1.95, .965, -.42], [.86, 1.08, -.5]], .45); e([[1.95, .965, .42], [.86, 1.08, .5]], .45);
f([[-2.1, .74, -.18], [-2.1, .74, .18], [-2.095, .87, .18], [-2.095, .87, -.18]], MAIN, 1, .03); e(zz(-2.1, .92, .3), .9);
for (const [x, y0, y1] of [[2.13, .5, .635], [-2.23, .52, .66]]) e([[x, y0, -.88], [x, y0, .88], [x, y1, .88], [x, y1, -.88], [x, y0, -.88]], .9);
cube(1.98, 2.13, .5, .635, -.88, .88, MAIN, 1); cube(-2.23, -2.08, .52, .66, -.88, .88, MAIN, 1);
for (const z of [-.46, .46]) { cube(2.12, 2.17, .47, .67, z - .06, z + .06, MAIN, .12); cube(-2.27, -2.22, .5, .69, z - .06, z + .06, MAIN, .12); }
for (const x of [-.1, -1.6]) { e([[x, 1.58, -.55], [x, 1.68, -.55], [x, 1.68, .55], [x, 1.58, .55]], .9); }

// точки на поверхности — для «лидара»
const PTS = []; { let n = 0; for (const q of F) { if (q.tag === 'dark' || (q.v < .08 && q.tag !== 'glass')) continue; const a = q.p, m = a.length; if (q.tag === 'side') { for (let x = -2.06; x < 1.96; x += .085) for (let y = .55; y < 1.06; y += .085) { if (Math.hypot(Math.abs(x) - AX, y - .4) < .52) continue; if (y > .95 && x > .86 + (1.06 - y) * 9) continue; PTS.push([x + hash(n++) * .05, y + hash(n++) * .05, a[0][2], MAIN, .5, hash(n)]); } continue; }
  const cnt = m === 4 ? clamp(Math.round(Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1], a[1][2] - a[0][2]) * Math.hypot(a[3][0] - a[0][0], a[3][1] - a[0][1], a[3][2] - a[0][2]) * (q.tag === 'glass' ? 26 : 170)), 2, 360) : 0;
  for (let i = 0; i < cnt; i++) { const u = hash(n++), w = hash(n++), P = k => lerp(lerp(a[0][k], a[1][k], u), lerp(a[3][k], a[2][k], u), w); PTS.push([P(0), P(1), P(2), q.c, q.tag === 'glass' ? .2 : q.c === MAIN ? .45 : 1, hash(n)]); } } }

// рёбра точками погуще: по ним читается силуэт
for (const q of E) { const n = Math.ceil(Math.hypot(q.a[0] - q.b[0], q.a[1] - q.b[1], q.a[2] - q.b[2]) / .045); for (let i = 0; i <= n; i++) PTS.push([lerp(q.a[0], q.b[0], i / n), lerp(q.a[1], q.b[1], i / n), lerp(q.a[2], q.b[2], i / n), q.c, .35 + .65 * q.v, hash(i + n * 31)]); }

// ---------- рельеф вокруг дороги ----------
const curve = x => (noise(x / 55 + 20) - .5) * 26, HILL = { mount: 5, desert: 1.6, forest: 2.2, city: 0, coast: 1.2, fields: 1.4, moon: 2.4, none: .0 };
function ground(S, car, k, mini) {
  const amp = HILL[S.biome] * (mini ? .32 : 1), C0 = curve(car.dist), D0 = (curve(car.dist + 1) - curve(car.dist - 1)) / 2, w0 = mini ? 1.5 : 3.4, w1 = mini ? 4.5 : 17;
  const zr = mini ? () => 0 : x => curve(car.dist + x) - C0 - D0 * x;
  return { zr, h: (x, z) => { const a = Math.abs(z), side = smooth(w0, w1, a); return car.h(x) * k * (1 - side * .6) + amp * side * (noise2((car.dist + x) * .075, z * .09 + (z > 0 ? 30 : 0)) * 1.3 - .1); } };
}

const VIEWS = {
  side: { name: 'Сбоку', az: 0, el: 5, m: 1 }, f34: { name: '¾ спереди', az: 46, el: 13, m: .98 }, r34: { name: '¾ сзади', az: -50, el: 15, m: .95 },
  front: { name: 'Спереди', az: 90, el: 7, m: .74 }, rear: { name: 'Сзади', az: -90, el: 9, m: .52 }, top: { name: 'Сверху', az: -90, el: 82, m: .95 },
  iso: { name: 'Изометрия', az: 40, el: 30, m: .66, ortho: 1 }, orbit: { name: 'Крутится', az: 46, el: 13, m: .96 },
};
V.VIEWS = VIEWS;
// рисунок и сегменты плоские только сбоку и сзади, в остальных обзорах машина объёмная
V.flat = S => /paint|seg/.test(S.art) && /^(side|rear)$/.test(S.view);
// полный круг: у каждого ракурса свои высота камеры и крупность, у восьми главных камера почти замирает, между ними идёт быстрее
const RING = [['rear', -90], ['r34', -50], ['side', 0], ['f34', 46], ['front', 90]].map(([k, a]) => [a, VIEWS[k].el, VIEWS[k].m]);
const ring = az => { let a = ((az + 90) % 360 + 360) % 360 - 90; if (a > 90) a = 180 - a; let i = 0; while (i < RING.length - 2 && a > RING[i + 1][0]) i++; const p = RING[i], q = RING[i + 1], t = smooth(0, 1, (a - p[0]) / (q[0] - p[0])); return { az, el: lerp(p[1], q[1], t), m: lerp(p[2], q[2], t) }; };

function camera(b, S, car, st, dt) {
  const name = S.view, ortho = S.mini || name === 'iso', calm = S.calm !== 'live' && car.v > .4; let v = VIEWS[name] || VIEWS.f34;
  if (name === 'orbit') {
    if (st.orb == null || st.vw !== 'orbit') st.orb = (VIEWS[st.vw] ? VIEWS[st.vw].az : 34) + 12; // поворот начинается с того обзора, что был
    st.orb = (st.orb + dt * (11.5 - 8.5 * Math.cos(rad(st.orb * 8))) * (calm ? .5 : 1)) % 360; v = ring(st.orb);
  }
  if (ortho) v = { az: v.az, el: name === 'side' || name === 'rear' ? 22 : 30, m: 1 };
  const from = st.vw && st.vw !== name && VIEWS[st.vw], c = st.cam || (st.cam = from && !ortho ? { az: from.az, el: from.el, m: from.m } : { az: v.az, el: v.el, m: v.m }), K = Math.min(1, dt * 2.2);
  const d = ((v.az - c.az) % 360 + 540) % 360 - 180; c.az += d * K; c.el += (v.el - c.el) * K; c.m += (v.m - c.m) * K;
  const W = b.w, H = b.F, a = rad(c.az), ext = Math.abs(Math.cos(a)) * 4.5 + Math.abs(Math.sin(a)) * 2.15, wide = c.el > 60 ? 2.9 : ext;
  let sc = ortho ? W * S.size * .137 : W * Math.min(S.size * c.m, .92 + .4 * Math.sin(a) ** 2) / wide; // сбоку машина не шире экрана
  if (c.el > 60) sc = Math.min(sc, H * .72 / 4.6); sc = Math.min(sc, H * .56 / 1.7);
  const focal = W * 1.15, dist = Math.max(3.4, focal / sc + Math.sin(a) ** 4 * 1.5 + Math.cos(a) ** 4 * .85);
  return { az: a, el: rad(c.el), dist: ortho ? 40 : dist, focal, ortho: ortho ? sc : 0, cx: W / 2, cy: b.T + H * (ortho ? .5 : c.el > 60 ? .52 : lerp(.64, .6, smooth(5, 9, c.el))), tx: 0, ty: ortho ? .5 : .78, tz: 0, sc };
}

/** Кузов и колёса. mode: shade | wire | points */
function jeep(R, S, car, k, st, mode, lights, yaw = 0) {
  const p = car.pose(k), cy = Math.cos(yaw), sy = Math.sin(yaw), T = q => { const x = q[0], z = q[2]; return [x * cy - z * sy, q[1] + p.heave + p.pitch * x + p.roll * z, x * sy + z * cy]; };
  const wink = car.evt('wink'), eye = wink >= 0 ? (wink * 5 | 0) % 2 === 0 : lights, wire = mode === 'wire', brake = car.brake > .1;
  if (mode === 'points') {
    for (const q of F) R.poly(q.p.map(T), 0, 0, -.05, true);
    const B = st.burst || 0; for (const q of PTS) { let w = T(q); if (B > 0) { const a = q[5] * 40, r = B * B * 4 * (.3 + q[5]); w = [w[0] + Math.cos(a) * r, w[1] + Math.abs(Math.sin(a * 1.7)) * r * .8, w[2] + Math.sin(a) * r]; } R.dot(w, q[3], q[3] === HOT ? brake ? 1 : lights ? .75 : .3 : q[3] === WARM ? eye ? 1 : .22 : q[4], .05); }
  } else {
    for (const q of F) {
      const w = q.p.map(T); let v = q.v, c = q.c;
      if (q.tag === 'lamp') v = eye ? 1 : .4; else if (q.tag === 'tail') v = brake || wink >= 0 && eye ? 1 : lights && wink < 0 ? .8 : wink < 0 ? .5 : .1;
      if (wire) { const on = q.tag === 'lamp' && eye || q.tag === 'tail' && (brake || (wink >= 0 ? eye : lights)) || q.tag === 'turn'; R.poly(w, c, on ? v : 0, q.b, !on); }
      else if (q.tag === 'side' && S.wood) { R.poly(w, c, v * (.34 + .72 * R.lit(w)), q.b); const s = Math.sign(q.p[0][2]), P = (x0, x1) => [[x0, .67, .845 * s], [x1, .67, .845 * s], [x1, .955, .845 * s], [x0, .955, .845 * s]].map(T); R.poly(P(-.76, .76), WARM, .3, .015); }
      else R.poly(w, c, q.tag && q.tag !== 'side' ? v : v * (.34 + .72 * R.lit(w)), q.b);
    }
  }
  // колёса
  const N = mode === 'points' ? 14 : 12, steer = car.steer * .35;
  for (const [ax, wy] of [[AX, p.wF], [-AX, p.wR]]) for (const s of [1, -1]) {
    const a0 = ax > 0 ? steer : 0, c1 = Math.cos(a0), s1 = Math.sin(a0), y0 = TIRE + wy + p.roll * s * .4;
    const P = (r, a, z) => { const lx = Math.cos(a) * r, lz = z - .79 * s, X = ax + lx * c1 - lz * s1, Z = .79 * s + lx * s1 + lz * c1; return [X * cy - Z * sy, y0 + Math.sin(a) * r, X * sy + Z * cy]; };
    const zo = .90 * s, zi = .67 * s, spin = -p.spin;
    if (mode === 'points') { for (let i = 0; i < 30; i++) { const a = spin + i * PI / 15; R.dot(P(TIRE, a, zo), MAIN, .8, .06); if (i % 2) R.dot(P(TIRE, a, (zo + zi) / 2), MAIN, .5, .06); if (i % 3 === 0) R.dot(P(.2, a, zo), MAIN, 1, .06); } continue; }
    const rim = [], out = [];
    for (let i = 0; i < N; i++) { const a = spin + i * 2 * PI / N, b = a + 2 * PI / N; out.push(P(TIRE, a, zo)); rim.push(P(.235, a, zo)); const t = [P(TIRE, a, zo), P(TIRE, b, zo), P(TIRE, b, zi), P(TIRE, a, zi)]; R.poly(t, MAIN, i & 1 ? .2 : .34, 0, wire); if (wire) { R.line(t[2], t[3], MAIN, .6); if (i % 2 === 0) R.line(t[0], t[3], MAIN, .5); } }
    R.poly(out, MAIN, .12, 0, wire); R.poly(rim, MAIN, .85, .01, wire);
    if (wire) { for (let i = 0; i < N; i++) { R.line(out[i], out[(i + 1) % N], MAIN, .9); R.line(rim[i], rim[(i + 1) % N], MAIN, .7); } for (let i = 0; i < 5; i++) R.line(P(.03, spin + i * PI * .4, zo), P(.235, spin + i * PI * .4, zo), MAIN, .8); }
    else for (let i = 0; i < 5; i++) { const a = spin + i * PI * .4; R.poly([P(.21, a - .34, zo), P(.21, a + .34, zo), P(.09, a + .26, zo), P(.09, a - .26, zo)], MAIN, .05, .02); }
  }
  if (mode !== 'points') for (const q of E) R.line(T(q.a), T(q.b), q.c, wire ? q.v : q.v * .95, .03);
  return { p, eye, T };
}

function sky3(b, S, st, car, o) {
  const { w: W, h: H } = b, hz = o.cy - o.focal * Math.tan(o.el), kind = V.BIOME[S.biome].far, foc = o.focal / Math.cos(o.el), day = S.time === 'day' ? 1.3 : 1, bad = S.wx !== 'clear' && S.wx !== 'cloud';
  const base = PI / 2 - o.az + PI; // азимут взгляда относительно направления движения
  const dir = (a, up) => { let d = ((a - base) % (2 * PI) + 3 * PI) % (2 * PI) - PI; if (Math.abs(d) > 1.2) return null; return [W / 2 + Math.tan(d) * foc, hz - up * foc]; };
  if (S.time === 'night' && !bad || S.biome === 'moon') for (let i = 0; i < 160; i++) { const p = dir(hash(i) * 2 * PI, .03 + hash(i + 50) * .9); if (p) b.set(p[0], p[1], MAIN, .3 + .6 * hash(i + 9) ** 2); }
  if (!bad) for (const flip of S.time === 'dusk' ? [0, PI] : [.34, PI + .34]) {
    if (S.time === 'dusk') { const p = dir(flip, 0); if (p) { const r = W * .22, cy = hz - r * .25; b.disc(p[0], cy, r, WARM, .95); for (let j = 0; j < 7; j++) { const y = cy - r * .3 + j * r * .2; b.rect(p[0] - r, y, r * 2, Math.max(1, r * (.03 + j * .02)), 0, 0); } } }
    else { const p = dir(flip, .33); if (p) { const r = W * .06; p[1] = Math.max(b.T + r * 1.4, p[1]); b.disc(p[0], p[1], r, S.biome === 'moon' ? SKY : WARM, 1); if (S.time === 'night') b.disc(p[0] - r * .45, p[1] - r * .2, r * .85, 0, 0); } }
  }
  if (bad || S.time === 'dusk' && !dir(0, 0) && !dir(PI, 0)) V.haze(b, S, hz);
  V.clouds(b, S, st, base * 26);
  if (kind !== 'none') for (let x = 0; x < W; x++) {
    let a = ((base + Math.atan((x - W / 2) / foc)) % (2 * PI) + 3 * PI) % (2 * PI) - PI; const h = V.ridge(kind, Math.abs(a) * 1.15 + (kind === 'city' ? 2 : 0)) * foc * .34;
    for (let y = Math.max(0, Math.floor(hz - h)); y < Math.min(H, hz + 1); y++) { const d = y - (hz - h); let c = FAR, v = d < 1 ? .75 : .14 * day; if (kind === 'peaks' && d >= 1 && d < (h - foc * .15) * .8) v = .5; if (kind === 'city' && d > 2 && hash2(Math.floor(a * 60), Math.floor((hz - y) / Math.max(2, W * .02))) > .72 && (hz - y) % Math.max(2, W * .02) > 1) { c = WARM; v = .75; } if (kind === 'sea') { c = SKY; v = d < 1 ? .8 : .12 + .3 * (noise(x * .2 + y * 5 + st.t) > .72); } b.set(x, y, c, v); }
  }
  b.rect(0, hz + 1, W, H, 0, 0); if (S.art !== 'wire' && S.art !== 'points') for (let i = 0; i < H * .12; i++) b.rect(0, hz + 1 + i, W, 1, FAR, .1);
  const uf = car.evt('ufo'); if (uf >= 0) { const u = Math.max(1, Math.round(W / 110)); b.spr(V.SPR.ufo[0], W * (1.1 - uf * 1.3), b.T + Math.max(4, (hz - b.T) * .4) + Math.sin(st.t * 3) * 3, u, SKY, 1); }
  const s0 = car.evt('star'); if (s0 >= 0) V.star(b, W * (.9 - s0 * .7), b.T + (hz - b.T) * (.1 + s0 * .5), Math.max(1, Math.round(W / 110)));
  return hz;
}

const ZS = [-26, -17, -11, -7.5, -5, -3.3, -2.3, 0, 2.3, 3.3, 5, 7.5, 11, 17, 26];
function world(R, S, car, k, st, mode, lights, o) {
  const mini = !!o.ortho, G = ground(S, car, k, mini), B = V.BIOME[S.biome], wire = mode === 'wire', road = car.surf === 'asphalt' ? 1 : .55;
  const cone = (x, z) => lights && x > 1.5 && x < 17 && Math.abs(z) < 1 + (x - 2) * .42 ? .42 * (1 - (x - 2) / 16) : 0;
  if (mode === 'points') {
    const sw = (st.t * 1.6) % (2 * PI);
    for (let i = 0; i < 15; i++) { const r = 2.7 * 1.17 ** i, n = Math.min(150, 46 + i * 9); for (let j = 0; j < n; j++) { const a = j / n * 2 * PI, x = Math.cos(a) * r, z = Math.sin(a) * r, d = ((sw - a) % (2 * PI) + 2 * PI) % (2 * PI); const zz = z - G.zr(x); R.dot([x, G.h(x, zz) * 1.25, z], Math.abs(zz) < 2.3 ? MAIN : FAR, Math.min(1, (.5 + .5 * Math.max(0, 1 - d * .8)) * (1 - i * .035) + cone(x, zz) * 1.2), 0); } }
  } else {
    // полотно квадратами: линии привязаны к земле и едут назад
    const step = mini ? .7 : 2, x0 = mini ? -3.2 : -14, x1 = mini ? 3.2 : 52, zs = mini ? [-2.7, -2.1, -1.6, -1.25, 0, 1.25, 1.6, 2.1, 2.7] : ZS, off = car.dist % step, xs = [];
    for (let x = x0 - off; x < x1 + step; x += step) { const c = clamp(x, x0, x1); if (!xs.length || c > xs[xs.length - 1] + 1e-3) xs.push(c); }
    const P = (x, z) => [x, G.h(x, z), z + G.zr(x)];
    for (let i = 0; i + 1 < xs.length; i++) {
      const xa = xs[i], xb = xs[i + 1], n = Math.floor((car.dist + (xa + xb) / 2) / step), fade = mini ? 1 : Math.exp(-Math.max(0, xa) / 34);
      for (let j = 0; j + 1 < zs.length; j++) {
        const za = zs[j], zb = zs[j + 1], q = [P(xa, za), P(xb, za), P(xb, zb), P(xa, zb)], mz = (za + zb) / 2, tod = S.time === 'day' ? 1.35 : S.time === 'dusk' ? 1.12 : 1, on = Math.abs(mz) < (mini ? 1.3 : 2.3);
        if (wire) { R.poly(q, 0, 0, -.04, true); continue; }
        const l = R.lit(q); let v = on ? (n & 1 ? .13 : .2) * road : (.10 + .3 * l * l) * (n + j & 1 ? 1 : .78); v = v * tod * fade + cone((xa + xb) / 2, mz);
        R.poly(q, on ? MAIN : FAR, mini ? v * 1.25 : v, -.02);
      }
    }
    const lineV = d => mini ? .7 : clamp(.95 - d / 34, .05, .8);
    if (wire) { for (const x of xs) for (let j = 0; j + 1 < zs.length; j++) R.line(P(x, zs[j]), P(x, zs[j + 1]), FAR, lineV(Math.abs(x)) * .75, .02); for (const z of zs) for (let i = 0; i + 1 < xs.length; i++) R.line(P(xs[i], z), P(xs[i + 1], z), FAR, lineV(Math.abs(xs[i])) * .75, .02); }
    const edge = mini ? 1.25 : 2.3; for (let i = 0; i + 1 < xs.length; i++) for (const z of [-edge, edge]) R.line(P(xs[i], z), P(xs[i + 1], z), MAIN, lineV(Math.max(0, xs[i])) * (road < 1 ? .5 : .95), .05);
    if (road === 1 && !mini) for (let i = Math.floor((car.dist + x0) / 4); i < (car.dist + x1) / 4; i++) { const a = i * 4 - car.dist; if (a > 2.3 || a < -4) R.line(P(a, 0), P(a + 1.6, 0), MAIN, lineV(Math.max(0, a)), .05); }
    if (mini) { // борта макета
      const D = -1.15, wall = (pts, v) => { for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], q = [a, b, [b[0], D, b[2]], [a[0], D, a[2]]]; R.poly(q, FAR, wire ? 0 : v, 0, wire); R.line(a, b, MAIN, .95, .05); R.line([a[0], D, a[2]], [b[0], D, b[2]], FAR, .8, .05); if (!wire) R.line([a[0], a[1] - .3, a[2]], [b[0], b[1] - .3, b[2]], FAR, .7, .04); } for (const p of [pts[0], pts[pts.length - 1]]) R.line(p, [p[0], D, p[2]], MAIN, .8, .05); };
      for (const z of [zs[0], zs[zs.length - 1]]) wall(xs.map(x => P(x, z)), .3); for (const x of [x0, x1]) wall(zs.map(z => P(x, z)), .2);
    }
  }
  // предметы
  const cell = mini ? 1.5 : 3.4, flat = o.el > .95 ? R.u : [0, 1, 0], far = mini ? 3.3 : 48;
  for (let i = Math.floor((car.dist - (mini ? 3.3 : 14)) / cell); i <= (car.dist + far) / cell; i++) for (const s of [-1, 1]) {
    const id = i * 2 + (s > 0 ? 1 : 0); if (hash(id * 5 + 1) > B.dens * (mini ? .9 : 1.25)) continue;
    const r = hash(id * 5 + 2), t = B.near.find(q => r <= q[2]), x = (i + .5 * hash(id)) * cell - car.dist, z = s * (mini ? 1.6 + .85 * hash(id + 7) : t[0] === 'lamp' || t[0] === 'sign' ? 3.2 : 4 + 13 * hash(id + 7) ** 1.6);
    if (mini && Math.abs(x) > 3) continue;
    const h = t[1] * (.8 + .4 * hash(id + 3)) * (mini ? Math.min(.36, 1.5 / t[1]) * (1 - smooth(2.4, 3, Math.abs(x))) : 1), P0 = [x, G.h(x, z), z + G.zr(x)], fade = mini ? 1 : clamp(1.15 - Math.max(0, x) / 50); if (h < .05) continue;
    const mir = s > 0 ? -1 : 1, at = (px, py) => [P0[0] + R.r[0] * px * h * mir + flat[0] * py * h, P0[1] + R.r[1] * px * h * mir + flat[1] * py * h, P0[2] + R.r[2] * px * h * mir + flat[2] * py * h];
    for (const [c, v, pts] of V.SHAPES[t[0]]) {
      const w = pts.map(q => at(q[0], q[1]));
      if (mode === 'points') { for (let j = 0; j < 9; j++) { const a = w[j % w.length], b = w[(j + 1) % w.length], u = hash(id + j * 7); R.dot([lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], c, .75 * fade, .02); } continue; }
      R.poly(w, c, v * fade * .8, 0, wire && c !== WARM); if (wire) for (let j = 0; j < w.length; j++) R.line(w[j], w[(j + 1) % w.length], c, .75 * fade, .02);
    }
  }
  return G;
}
let R = new R3();
// звери и прочее поверх объёма: бегут поперёк экрана по земле перед машиной; bird — точка крыши, gy — земля
function critters(b, car, bird, gy, sc) {
  const { w: W, h: H } = b, u = Math.max(1, Math.round(W / 110)), y0 = Math.min(b.T + b.F - u, gy);
  const n = car.evt('bird'); if (n >= 0 && car.v < .5) { const t = n * 9, fly = t < 1.4 || t > 7.4, a = t < 1.4 ? 1 - t / 1.4 : t > 7.4 ? (t - 7.4) / 1.6 : 0, g = t < 3 ? 1 : -1; b.spr((fly ? V.SPR.fly : V.SPR.bird)[fly ? Math.floor(t * 9) & 1 : Math.floor(t * 1.7) % 3 === 0 ? 1 : 0], bird[0] + g * a * W * .5, bird[1] - 4.6 * u - a * b.F * .4, u, WARM, 1); }
  const h = car.evt('hare'); if (h >= 0) { const hop = Math.abs(Math.sin(h * 26)), q = V.SPR.hare[hop > .5 ? 1 : 0]; b.spr(q, W * 1.05 - h * W * 1.25, y0 - q.length * u - hop * 4 * u, u, WARM, 1, true); }
  const d = car.evt('weed'); if (d >= 0) V.weed(b, W * (1.12 - d * 1.34), y0, clamp(.42 * sc, 5 * u, W * .11), d);
}
V.critters = critters; V.curve = curve;
V.draw3D = (b, S, car, st, dt, k, lights) => {
  const mode = S.art === 'wire' ? 'wire' : S.art === 'points' ? 'points' : 'shade', o = camera(b, S, car, st, dt);
  st.burst = car.crank ? clamp(car.crank / 1.5) : Math.max(0, (st.burst ?? 1) - dt * .8);
  R.cam(b, o); if (o.ortho) V.sky(b, S, st, car, b.T + b.F * .47, car.dist * .02); else if (o.el < 1) sky3(b, S, st, car, o);
  const wk = car.evt('wink'), G = world(R, S, car, k, st, mode, wk >= 0 ? (wk * 5 | 0) % 2 === 0 : lights, o);
  if (mode === 'shade') { const s = [[1.9, -.86], [1.9, .86], [-2.0, .86], [-2.0, -.86]].map(([x, z]) => [x, G.h(x, z) + .02, z]); R.poly(s, 0, 0, 0, true); }
  const J = jeep(R, S, car, k, st, mode, lights);
  V.particles(st, car, dt, k > 0);
  for (const p of st.parts) { if (p.z == null) p.z = p.vx < 0 && p.y > .2 && p.x < -2 ? .5 : (Math.random() < .5 ? -1 : 1) * .78; const a = 1 - p.t / p.L; const at = [p.x, p.y + (p.grav ? 0 : G.h(p.x, p.z) * .6), p.z]; if (mode === 'shade') R.dot(at, p.c, p.v * (p.sm ? Math.sqrt(a) : a * .85), .1, p.r, p.sm);
    else for (let i = 0, n = p.sm ? 16 : 7; i < n; i++) { const q = i * 2.4 + p.L * 90, r = p.r * (.4 + .6 * hash(i + Math.floor(p.L * 999))); R.dot([at[0] + Math.cos(q) * r, at[1] + Math.sin(q) * r, at[2]], p.c, a, .1); } }
  for (const q of car.puddles) { const d = q - car.dist; R.poly([0, 1, 2, 3, 4, 5].map(i => [d + Math.cos(i * 1.047) * .9, G.h(d, 0) + .02, Math.sin(i * 1.047) * 1.5 + G.zr(d)]), SKY, .8, .05); }
  if (!car.on && !car.crank && car.v < .1) for (let i = 0; i < 3; i++) { const a = (st.t * .28 + i / 3) % 1, q = R.scr(R.view([1.1 + a * .3, 1.35 + a * 1.0, 0])), u = Math.max(1, Math.round(b.w / 110)); b.spr(V.SPR.z[0], q[0] + a * 9 * u, q[1], u, SKY, Math.sin(a * PI)); }
  { const s = Math.abs(Math.sin(o.az)), n = lerp(1.5, 2.6, s), x = Math.sin(o.az) * n, z = Math.cos(o.az) * n, c = R.view([x, G.h(x, z), z]), t = R.scr(R.view(J.T([-.6, 1.72, 0]))); critters(b, car, t, o.ortho || c[2] > .5 ? R.scr(c)[1] : b.h, o.ortho || o.focal / Math.max(1, c[2])); }
  V.weather(b, S, st, car, dt, .2 + Math.min(.5, car.v * .02));
  void J;
};

// ---------- карта: горизонтали сверху, машина настоящей моделью ----------
V.drawMap = (b, S, car, st, dt, k, lights) => {
  const { w: W, h: H } = b, sc = W * S.size * .44 / 4.4, cx = W / 2, cy = b.T + b.F * .6, C = x => (noise(x / 38 + 20) - .5) * 34, z0 = C(car.dist), yaw = Math.atan((C(car.dist + 1.2) - C(car.dist - 1.2)) / 2.4);
  const sy = st.mz = lerp(st.mz ?? z0, z0, 1), rowF = st.rowF && st.rowF.length === (W + 1) * 2 ? st.rowF : (st.rowF = new Int16Array((W + 1) * 2)), amp = S.biome === 'city' || S.biome === 'none' ? 6 : S.biome === 'mount' ? 26 : 17;
  const fld = (x, z) => noise2(x * .07, z * .07 + 80) * .72 + noise2(x * .19 + 9, z * .19) * .28;
  for (let y = 0; y <= H; y++) {
    const xw = car.dist + (cy - y) / sc, rz = C(xw) - sy, a = (y & 1) * (W + 1), p = ((y + 1) & 1) * (W + 1);
    for (let x = 0; x <= W; x++) {
      const z = (x - cx) / sc, n = Math.floor(fld(xw, z + sy) * amp); rowF[a + x] = n; if (!y || !x) continue;
      const m = rowF[p + x - 1], d = Math.abs(z - rz), X = x - 1, Y = y - 1;
      const zz = z + sy, sea = S.biome === 'coast' ? z - rz - 3.2 - noise(xw * .35) * 1.6 : -1;
      if (sea > 0) { b.set(X, Y, SKY, sea < 1.4 / sc ? 1 : noise(zz * 1.1 + st.t * .25 + Math.sin(xw * 2.2) * .3) > .66 ? .42 : .07); continue; }
      if (S.biome === 'fields' && d > 2.3 && hash2(Math.floor(xw / 5.5), Math.floor(zz / 4.2)) > .38 && ((hash2(Math.floor(xw / 5.5) + 9, Math.floor(zz / 4.2)) > .5 ? xw : zz) * 2.1 % 1 + 1) % 1 < .22) { b.set(X, Y, FAR, .5); continue; }
      if (d < 1.7) { const dash = d < .5 / sc + .06 && ((xw % 4) + 4) % 4 < 1.8; b.set(X, Y, MAIN, d > 1.7 - 1.1 / sc ? .95 : dash ? .8 : .03); }
      else if (d > 1.7 + 1 / sc && (n !== m || n !== rowF[p + x] || n !== rowF[a + x - 1])) { const mx = Math.max(n, m, rowF[p + x], rowF[a + x - 1]); b.set(X, Y, FAR, mx % 4 === 0 ? .95 : .42); }
      else if (n > amp * .62 && hash2(Math.floor(xw * 1.1), Math.floor((z + sy) * 1.1)) > .93 && d > 3) b.set(X, Y, FAR, .55);
    }
  }
  { // значки, как на старых картах; в городе дома
    const g = 3.3, B = V.BIOME[S.biome], up = cy / sc + 3, dn = (H - cy) / sc + 3, wd = cx / sc + 3;
    if (B.near.length) for (let i = Math.floor((car.dist - dn) / g); i <= (car.dist + up) / g; i++) for (let j = Math.floor((sy - wd) / g); j <= (sy + wd) / g; j++) {
      const q = hash2(i, j), xw = (i + .4 * hash2(j, i + 40)) * g, zw = (j + .4 * hash2(i + 70, j)) * g, side = zw - C(xw), X = cx + (zw - sy) * sc, Y = cy - (xw - car.dist) * sc; if (Math.abs(side) < 2.9 || S.biome === 'coast' && side > 2) continue;
      if (S.biome === 'city') { if (q < .12) continue; const w = (1.5 + q * .9) * sc, h = (1.5 + hash2(i + 5, j) * .9) * sc, t = Math.max(1, Math.round(W / 200)); b.rect(X - w / 2, Y - h / 2, w, h, FAR, 1); b.rect(X - w / 2 + t, Y - h / 2 + t, w - 2 * t, h - 2 * t, FAR, .16); for (let m = 0; m < 6; m++) if (hash2(i * 7 + m, j) > (S.time === 'day' ? .8 : .4)) b.rect(X - w * .3 + (m % 3) * w * .24, Y - h * .22 + (m >> 1 & 1) * h * .3, Math.max(1, w * .1), Math.max(1, h * .1), WARM, .95); continue; }
      if (q > B.dens * 1.1 + .1) continue; const r = hash2(i + 3, j + 8), o = B.near.find(n => r <= n[2]), z = Math.min(1.7, o[1] * .6) * sc;
      for (const [c, v, pts] of V.SHAPES[o[0]]) b.poly(pts.map(([x, y]) => [X + x * z, Y + z / 2 - y * z]), c, v);
    }
  }
  const wk = car.evt('wink'); if (wk >= 0 ? (wk * 5 | 0) % 2 === 0 : lights) { const f = (r, a) => [cx + Math.sin(a + yaw) * r * sc, cy - Math.cos(a + yaw) * r * sc]; for (const [w, v] of [[.42, .16], [.26, .26]]) b.poly([f(2, -.3), f(2, .3), f(11, w), f(11, -w)], WARM, v, true); }
  const MP = car.pose(k); b.q.fill(0); R.cam(b, { az: -PI / 2, el: rad(89.5), dist: 40, ortho: sc * (1 + clamp(MP.heave * .5 + Math.abs(MP.pitch) * .7, -.04, .3)), focal: 1, cx, cy, tx: 0, ty: .6, tz: 0 });
  b.poly([[2.5, -1.2], [2.5, 1.2], [-2.5, 1.2], [-2.5, -1.2]].map(([x, z]) => [cx + (z * Math.cos(yaw) + x * Math.sin(yaw)) * sc, cy - (x * Math.cos(yaw) - z * Math.sin(yaw)) * sc]), 0, 0);
  jeep(R, S, car, k, st, S.tone === 'bit' ? 'shade' : 'shade', lights, yaw);
  V.particles(st, car, dt, k > 0); for (const o of st.parts) { const z = o.z ?? (o.z = (Math.random() - .5) * 1.7), a = 1 - o.t / o.L; { const x = cx + (z * Math.cos(yaw) + o.x * Math.sin(yaw)) * sc, y = cy - (o.x * Math.cos(yaw) - z * Math.sin(yaw)) * sc, r = Math.max(.7, o.r * sc); if (o.sm && r > 1.5) b.puff(x, y, r, o.c, o.v * Math.sqrt(a), o.sm); else b.disc(x, y, r, o.c, o.v * a * .7, true); } }
  { // время суток и погода значками, вставки
    V.clouds(b, S, st, car.dist * .25);
    const u = Math.max(1, Math.round(W / 110)), r = W * .05, X = W - r * 1.7, Y = b.T + r * 1.7, T = S.time; b.disc(X, Y, r * 1.45, 0, 0);
    if (T === 'night') { b.disc(X, Y, r, WARM, 1); b.disc(X - r * .5, Y - r * .2, r * .85, 0, 0); } else { b.disc(X, Y, r * (T === 'day' ? .7 : 1), WARM, 1); if (T === 'dusk') { b.rect(X - r - 1, Y + 1, 2 * r + 3, r + 2, 0, 0); b.rect(X - r * 1.3, Y + 1, r * 2.6, u, WARM, 1); } else for (let i = 0; i < 8; i++) { const a = i * PI / 4; b.line(X + Math.cos(a) * r, Y + Math.sin(a) * r, X + Math.cos(a) * r * 1.35, Y + Math.sin(a) * r * 1.35, WARM, .9); } }
    critters(b, car, [cx, cy + sc * .4], cy - 2.9 * sc, sc);
    const f = car.evt('ufo'), s0 = car.evt('star'); if (f >= 0) b.spr(V.SPR.ufo[0], W * (1.1 - f * 1.3), b.T + b.F * .2 + Math.sin(st.t * 3) * 3, u, SKY, 1); if (s0 >= 0) V.star(b, W * (.9 - s0 * .7), b.T + b.F * (.05 + s0 * .3), u);
    if (!car.on && !car.crank && car.v < .1) for (let i = 0; i < 3; i++) { const a = (st.t * .28 + i / 3) % 1; b.spr(V.SPR.z[0], cx + sc * (1 + a), cy - sc * (1.2 + a * 1.6), u, SKY, Math.sin(a * PI)); }
  }
  V.weather(b, S, st, car, dt, .15);
};
}
