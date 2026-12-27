'use strict';
// Рисованные виды сбоку и сзади: силуэт Wagoneer XJ 1988 в метрах (база 2.576, длина 4.2, высота 1.61), фон слоями, погода, вставки.
// Пропорции — по габаритам XJ и фото Wagoneer Limited, нарисовано с нуля.
{
const V = window.VFD, { Buf, clamp, lerp, smooth, noise, hash, hash2, MAIN, FAR, WARM, HOT, SKY, WB, TIRE } = V;
const AX = WB / 2;

// ---------- предметы вдоль дороги: единичная высота, основание в (0,0) ----------
const tri = (w, a, b) => [[-w, a], [w, a], [0, b]], box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
V.SHAPES = {
  pine:   [[FAR, .5, box(-.035, 0, .035, .16)], [FAR, .62, tri(.27, .14, .56)], [FAR, .7, tri(.22, .36, .8)], [FAR, .8, tri(.15, .6, 1)]],
  cactus: [[FAR, .8, box(-.09, 0, .09, 1)], [FAR, .8, box(-.34, .38, .34, .5)], [FAR, .8, box(-.34, .4, -.2, .78)], [FAR, .8, box(.2, .4, .34, .68)]],
  rock:   [[FAR, .55, [[-.7, 0], [-.55, .5], [-.1, 1], [.35, .8], [.7, .2], [.75, 0]]], [FAR, .85, [[-.55, .5], [-.1, 1], [.35, .8], [0, .62]]]],
  bush:   [[FAR, .5, [[-.8, 0], [-.7, .5], [-.3, .9], [.1, 1], [.5, .75], [.8, .3], [.8, 0]]]],
  pole:   [[FAR, .7, box(-.018, 0, .018, 1)], [FAR, .7, box(-.12, .88, .12, .91)], [FAR, .7, box(-.09, .78, .09, .81)]],
  lamp:   [[FAR, .7, box(-.016, 0, .016, 1)], [FAR, .7, box(-.016, .97, .2, 1)], [WARM, 1, box(.12, .93, .24, .97)]],
  palm:   [[FAR, .6, [[-.035, 0], [.045, 0], [.115, .8], [.075, .8]]], ...[[-.42, .66, .97], [-.3, .5, .9], [.6, .68, .98], [.5, .5, .92], [-.12, .98, 1.02], [.34, .97, 1.03]].map(([x, y, m]) => [FAR, .85, [[.095, .8], [(x + .095) / 2, m], [x, y], [(x + .095) / 2 + (x < 0 ? .03 : -.03), m - .09]]])],
  trunk:  [[FAR, .45, box(-.06, 0, .06, 1)], [FAR, .65, box(-.06, 0, -.03, 1)]],
  sign:   [[FAR, .7, box(-.03, 0, .03, .62)], [WARM, .8, [[0, .56], [.22, .78], [0, 1], [-.22, .78]]]],
  house:  [[FAR, .4, box(-.6, 0, .6, .55)], [FAR, .7, [[-.72, .55], [0, 1], [.72, .55]]], [WARM, .9, box(-.3, .2, -.08, .4)], [WARM, .9, box(.12, .2, .34, .4)]],
  crater: [[FAR, .6, [[-1, 0], [-.7, .5], [.7, .5], [1, 0]]]],
};
// место: что растёт у дороги [вид, высота м, доля], какой горизонт
V.BIOME = {
  mount:  { name: 'Горы',     far: 'peaks', near: [['pine', 4.2, .5], ['pine', 3, .7], ['rock', .7, .9], ['sign', 1.7, 1]], dens: .5 },
  desert: { name: 'Пустыня',  far: 'mesa',  near: [['cactus', 2.3, .55], ['rock', .6, .8], ['bush', .5, .95], ['sign', 1.7, 1]], dens: .34 },
  forest: { name: 'Лес',      far: 'trees', near: [['pine', 5, .4], ['trunk', 9, .72], ['bush', .8, .92], ['rock', .6, 1]], dens: .8 },
  city:   { name: 'Город',    far: 'city',  near: [['lamp', 4.2, .75], ['sign', 1.8, .85], ['bush', .8, 1]], dens: .26 },
  coast:  { name: 'Берег',    far: 'sea',   near: [['palm', 4.4, .7], ['bush', .6, .85], ['rock', .6, 1]], dens: .3 },
  fields: { name: 'Поля',     far: 'hills', near: [['pole', 4.6, .55], ['bush', .7, .8], ['house', 3, .9], ['pine', 3.4, 1]], dens: .28 },
  moon:   { name: 'Луна',     far: 'crater', near: [['rock', .8, .6], ['crater', .4, 1]], dens: .3 },
  none:   { name: 'Пусто',    far: 'none',  near: [], dens: 0 },
};
V.TIME = { day: { name: 'День' }, dusk: { name: 'Закат' }, night: { name: 'Ночь' } };
V.WX = { clear: { name: 'Ясно' }, cloud: { name: 'Облака' }, rain: { name: 'Дождь' }, snow: { name: 'Снег' }, fog: { name: 'Туман' }, storm: { name: 'Гроза' } };

/** Высота горизонта 0…1 в точке u (доли ширины экрана). */
V.ridge = (kind, u) => {
  const r = x => 1 - Math.abs(2 * noise(x) - 1);
  switch (kind) {
    case 'peaks': return .25 + .5 * r(u * 2.1) * (.55 + .45 * noise(u * 1.1 + 40)) + .13 * r(u * 6.3 + 9) + .05 * noise(u * 19);
    case 'mesa': { const n = noise(u * 1.7 + 5); return .12 + .36 * smooth(.52, .6, n) + .1 * smooth(.7, .74, n) + .04 * noise(u * 9); }
    case 'trees': { const c = u * 15, i = Math.floor(c), f = Math.abs(c - i - .5) * 2; return .22 + .3 * hash(i) * (1 - f) + .16 * (1 - f) + .1 * noise(u * 2); }
    case 'city': { const i = Math.floor(u * 11), e = hash(i + 300); return .16 + .62 * e * e + (hash(i) > .8 && (u * 11 - i) > .45 && (u * 11 - i) < .55 ? .14 : 0); }
    case 'hills': return .14 + .26 * noise(u * 1.5 + 3) + .08 * noise(u * 4);
    case 'crater': return .1 + .22 * noise(u * 2.2) + .05 * noise(u * 8);
    case 'sea': return .16;
  }
  return 0;
};

// ---------- машина: силуэт ----------
const arch = (cx, w = 1) => [[-.53, .44], [-.45, .72], [-.33, .87], [.33, .87], [.45, .72], [.53, .44]].map(([x, y]) => [cx + x * w, y]);
const BODY = [[2.0, .52], [1.99, .965], [1.93, 1.0], [.86, 1.085], [-2.05, 1.07], [-2.09, .98], [-2.1, .55], ...arch(-AX).slice(0), ...arch(AX), [1.8, .5]];
const CABIN = [[.88, 1.07], [.24, 1.55], [.1, 1.59], [-1.68, 1.58], [-1.84, 1.54], [-2.06, 1.06]];
const WIN = [
  [[.70, 1.11], [.235, 1.49], [-.27, 1.50], [-.27, 1.11]],
  [[-.36, 1.11], [-.36, 1.50], [-.94, 1.50], [-1.02, 1.11]],
  [[-1.12, 1.11], [-1.05, 1.50], [-1.68, 1.49], [-1.88, 1.11]],
];
V.SIDE = { BODY, CABIN, WIN, arch, AX };

const cache = new Map();
function sprite(s, wood, lcd) {
  const key = s.toFixed(2) + wood + lcd; let b = cache.get(key); if (b) return b;
  const w = Math.ceil(4.7 * s), h = Math.ceil(1.95 * s); b = new Buf(w, h); b.ox = Math.round(2.3 * s); b.oy = h;
  const P = pts => pts.map(([x, y]) => [b.ox + x * s, b.oy - y * s]);
  const L = (x0, y0, x1, y1, c, v) => b.line(b.ox + x0 * s, b.oy - y0 * s, b.ox + x1 * s, b.oy - y1 * s, c, v);
  const fine = s > 28; b.c.fill(255); // 255 — прозрачно
  b.poly([[2.0, .56], [-2.05, .56], [-2.0, .42], [1.8, .42]].map(p => P([p])[0]), MAIN, .04);  // тень под днищем
  b.poly(P(BODY), MAIN, .667); b.poly(P(CABIN), MAIN, .667);
  if (wood) { const p = P(BODY), y0 = b.oy - .98 * s, y1 = b.oy - .66 * s; for (let y = Math.round(y0); y < y1; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (b.c[i] === MAIN && Math.abs(b.v[i] - .667) < .01) { b.c[i] = WARM; b.v[i] = .2 + .22 * noise(x * .12 + y * 3.7); } } void p; }
  // капот и крыша — светлая грань, свет сверху
  b.poly(P([[1.93, 1.0], [.86, 1.085], [.86, 1.03], [1.98, .955]]), MAIN, 1);
  b.poly(P([[.2, 1.59], [-1.8, 1.58], [-1.84, 1.53], [.25, 1.54]]), MAIN, 1);
  // стёкла
  for (const q of WIN) { b.poly(P(q), MAIN, .03); }
  if (fine) for (const [x, y] of [[.05, 1.13], [-.6, 1.13], [-1.35, 1.13]]) { L(x, y, x + .26, y + .34, MAIN, .3); if (s > 45) L(x + .07, y, x + .33, y + .34, MAIN, .3); }
  L(.80, 1.10, .22, 1.545, MAIN, 1);                     // стойка лобового
  L(-1.92, 1.10, -1.76, 1.50, MAIN, .9);
  // линии кузова: пинстрайп, молдинг, двери
  L(1.97, .93, -2.08, .975, MAIN, 1);
  if (fine) { L(1.9, .64, .8, .64, MAIN, .9); }
  L(.76, .655, -.8, .655, MAIN, .95); L(-1.84, .655, -2.09, .655, MAIN, .95);
  L(.66, 1.05, .66, .5, MAIN, .12); L(-.315, 1.52, -.315, .47, MAIN, .12); L(-1.03, 1.05, -.93, .88, MAIN, .12); if (fine) L(-.93, .88, -.86, .74, MAIN, .12);
  if (fine) { L(-.05, .905, -.2, .905, MAIN, 1); L(-.76, .905, -.9, .905, MAIN, 1); } else { b.rect(b.ox - .2 * s, b.oy - .92 * s, 2, 1, MAIN, 1); b.rect(b.ox - .9 * s, b.oy - .92 * s, 2, 1, MAIN, 1); }
  // арки: тёмная ниша, светлый расширитель
  for (const cx of [-AX, AX]) {
    b.poly(P(arch(cx, .92)), MAIN, .02);
    const a = [[-.57, .46], [-.49, .75], [-.35, .92], [.35, .92], [.49, .75], [.57, .46]], z = [[-.49, .46], [-.41, .71], [-.3, .85], [.3, .85], [.41, .71], [.49, .46]];
    b.poly(P([...a, ...z.reverse()].map(([x, y]) => [cx + x, y])), MAIN, .333);
    for (let i = 0; i < 5; i++) L(cx + a[i][0], a[i][1], cx + a[i + 1][0], a[i + 1][1], MAIN, .85);
  }
  // бамперы, решётка, поворотник, фонарь
  b.poly(P(box(1.84, .47, 2.13, .63)), MAIN, .333); b.poly(P(box(1.98, .52, 2.15, .62)), MAIN, 1);
  b.poly(P(box(-2.24, .5, -1.95, .66)), MAIN, .333); b.poly(P(box(-2.25, .55, -2.12, .65)), MAIN, 1);
  b.poly(P(box(1.985, .66, 2.03, .92)), MAIN, .85);
  b.poly(P(box(1.87, .67, 1.98, .92)), WARM, .75);
  b.poly(P(box(-2.11, .69, -2.02, .97)), HOT, .5);
  // зеркало, рейлинги
  b.poly(P(box(.5, 1.12, .66, 1.24)), MAIN, 1);
  L(.02, 1.68, -1.72, 1.67, MAIN, .8); for (const x of [-.02, -.75, -1.55]) L(x, 1.6, x, 1.67, MAIN, .7);
  cache.set(key, b); return b;
}

function wheel(b, cx, cy, s, spin, v, big) {
  const r = TIRE * s, fast = V.smooth(11, 24, v);
  b.disc(cx, cy, r, MAIN, .1); b.ring(cx, cy, r, Math.max(1, r * .1), MAIN, .667);
  if (r > 9) for (let i = 0; i < 14; i++) { const a = spin + i * Math.PI / 7; b.set(Math.floor(cx + Math.cos(a) * r * .97), Math.floor(cy + Math.sin(a) * r * .97), MAIN, .12); }
  const ri = r * .66; b.disc(cx, cy, ri, MAIN, .667); if (r > 8) b.ring(cx, cy, r * .74, Math.max(1, r * .06), MAIN, 1);
  // пять окон между спицами
  for (let i = 0; i < 5; i++) {
    const a = spin + i * Math.PI * .4, dark = lerp(.02, .34, fast);
    if (r < 9) { b.set(Math.floor(cx + Math.cos(a) * ri * .72), Math.floor(cy + Math.sin(a) * ri * .72), MAIN, dark); if (r > 5.5) b.set(Math.floor(cx + Math.cos(a + .32) * ri * .72), Math.floor(cy + Math.sin(a + .32) * ri * .72), MAIN, dark); }
    else b.poly([[-.36, .9], [.36, .9], [.24, .42], [-.24, .42]].map(([q, d]) => [cx + Math.cos(a + q) * ri * d, cy + Math.sin(a + q) * ri * d]), MAIN, dark);
  }
  if (r > 6) b.disc(cx, cy, Math.max(1, r * .13), MAIN, 1);
}

/** Рисует машину; at — точка под серединой базы на уровне нуля дороги. Возвращает перевод метров в точки. */
V.drawJeep = (b, at, s, car, S, k, lights) => {
  const p = car.pose(k), sp = sprite(s, S.wood, false), [gx, gy] = at;
  // на стоянке холостой ход виден как подрагивание на точку
  const bob = /stand|warmup|rev/.test(car.state) && Math.sin(car.t * 9) > .55 ? 1 : 0, still = Math.max(1, s / 22);
  const at2 = (x, y) => [gx + x * s, gy - (y + p.heave + p.pitch * x) * s];
  const wheelsY = [[-AX, p.wR], [AX, p.wF]];
  // дальние колёса тенью
  for (const [x, w] of wheelsY) b.disc(gx + (x + .07) * s, gy - (TIRE + w) * s, TIRE * s * .96, MAIN, .06);
  for (let i = 0; i < sp.w; i++) {
    const x = (i + .5 - sp.ox) / s, dy = Math.round((p.heave + p.pitch * x) * s) + (bob ? Math.round(still) : 0), X = Math.round(gx) + i - sp.ox;
    if (X < 0 || X >= b.w) continue;
    for (let j = 0; j < sp.h; j++) { const c = sp.c[j * sp.w + i]; if (c === 255) continue; const Y = Math.round(gy) + j - sp.oy - dy; if (Y >= 0 && Y < b.h) { const q = Y * b.w + X; b.c[q] = c; b.v[q] = sp.v[j * sp.w + i]; } }
  }
  // водитель и пёс
  const u = Math.max(1, Math.round(s / 19));
  if (S.driver) { const [hx, hy] = at2(.02, 1.36); b.disc(hx, hy, .115 * s, MAIN, .42); b.poly([at2(-.2, 1.12), at2(.18, 1.12), at2(.1, 1.26), at2(-.12, 1.26)], MAIN, .32); }
  if (S.dog) { const [dx, dy] = at2(-.5, 1.42), f = V.SPR.dog[car.v > 3 ? Math.floor(car.t * 7) & 1 : car.t % 5 < .4 ? 1 : 0]; b.spr(f, dx - u, dy - u * 2, u, WARM, .95); }
  for (const [x, w] of wheelsY) wheel(b, gx + x * s, gy - (TIRE + w) * s, s, p.spin, car.v);
  // свет
  const wink = car.evt('wink'), eye = wink >= 0 ? (wink * 5 | 0) % 2 === 0 : lights;
  if (eye) { b.poly([at2(1.985, .67), at2(2.04, .67), at2(2.04, .92), at2(1.985, .92)], WARM, 1); }
  if (car.brake > .1 || lights) b.poly([at2(-2.12, .69), at2(-2.02, .69), at2(-2.02, .97), at2(-2.12, .97)], HOT, car.brake > .1 ? 1 : .75);
  return { at: at2, p, eye };
};

// ---------- частицы: дым, пыль, брызги, осадки ----------
V.emit = (st, o) => { if (st.parts.length < 260) st.parts.push(o); };
function particles(st, car, dt, live) {
  const s = car.state, cold = Math.max(clamp((55 - car.cts) / 50), s === 'warmup' ? .75 : 0), puff = s === 'rev' ? car.gas : 0, R = Math.random;
  st.acc = (st.acc || 0) + dt * (car.on ? 3 + car.rpm / 600 + cold * 7 + puff * 16 : car.crank ? 8 : 0);
  // на ходу дым стелется назад; на стоянке в мороз пар поднимается выше крыши, от газа валит клубами
  const up = s === 'warmup' ? 1 : s === 'rev' ? .45 + puff * .55 : 0;
  while (st.acc > 1) { st.acc--; V.emit(st, { x: -2.1, y: .36, z: .5, vz: (R() - .5) * (.7 + up * .7), vx: up ? -.05 - R() * .35 - puff * .5 : -.5 - R() * .5 - car.gas, vy: .12 + R() * .25 + up * (.4 + R() * .6), r: .05 + puff * .05, g: .16 + cold * .14 + puff * .22, t: 0, L: .7 + cold * .8 + up * .9 + R() * .4, c: up ? SKY : FAR, v: up ? .8 : .5 + cold * .35, sm: R() + .01 }); }
  if (live && car.surf !== 'asphalt' && car.v > 2) { st.dust = (st.dust || 0) + dt * car.v * 2.2; while (st.dust > 1) { st.dust--; const f = R() < .35 ? AX : -AX; V.emit(st, { x: f - .3, y: .08, vx: car.v * (.35 + .3 * R()), vy: .3 + R() * .9, r: .08, g: .34, t: 0, L: .5 + R() * .7, c: FAR, v: .42 }); } }
  if (live && car.surf === 'rocks' && car.v > 2 && R() < dt * 6) V.emit(st, { x: -AX - .3, y: .1, vx: -.6 - R(), vy: 1.6 + R() * 1.6, r: .035, g: 0, t: 0, L: .8, c: MAIN, v: .9, grav: 1 });
  for (const q of car.puddles) { const d = q - car.dist; for (const f of [AX, -AX]) if (Math.abs(d - f) < .5 && car.v > 1) for (let i = 0; i < 14; i++) V.emit(st, { x: f, y: .05, vx: car.v * .55 + (R() - .5) * 7, vy: 1.6 + R() * 3.2, r: .06, g: 0, t: 0, L: .8, c: SKY, v: 1, grav: 1 }); }
  const hot = car.cts > 108; if (hot) { st.st = (st.st || 0) + dt * 14; while (st.st > 1) { st.st--; V.emit(st, { x: 1.5 + R() * .4, y: 1.02, vx: car.v * .8 - .1, vy: .7 + R() * .5, r: .06, g: .3, t: 0, L: 1.2, c: HOT, v: .7 }); } }
  for (const o of st.parts) { o.t += dt; if (o.grav) o.vy -= 6.5 * dt; o.x += (o.vx - car.v) * dt; if (o.vz) o.z += o.vz * dt; o.y += o.vy * dt; o.r += o.g * dt; }
  st.parts = st.parts.filter(o => o.t < o.L && o.y > -.1);
}
V.particles = particles;

// ---------- небо ----------
// в ненастье солнца не видно: днём небо светлеет, на закате полосы у горизонта
V.haze = (b, S, hz) => { if (S.time === 'night') return; const W = b.w; if (S.time === 'day') for (let y = 0; y < hz; y++) b.rect(0, y, W, 1, SKY, .05 + .13 * y / hz); else for (let i = 0; i < 6; i++) b.rect(0, hz - hz * .045 * (i * 1.7 + 1), W, Math.max(1, hz * (.03 - i * .004)), WARM, .5 - i * .075); };
V.clouds = (b, S, st, scroll) => {
  const { w: W, T, F } = b;
  if (S.wx !== 'clear') for (let i = 0; i < (S.wx === 'cloud' ? 4 : S.wx === 'storm' ? 9 : 6); i++) {
    const k = .5 + .5 * hash(i + 40), cw = W * (.16 + .14 * k), x = ((hash(i + 11) * W * 1.6 - scroll * W * .05 * k - st.t * k * W * .008) % (W * 1.6) + W * 1.6) % (W * 1.6) - W * .3, y = T * .6 + F * (.05 + .16 * hash(i + 60)), v = S.wx === 'cloud' ? .34 : S.wx === 'storm' ? .42 : .26;
    // облако с плоским низом
    for (const [dx, r] of [[-.5, .24], [-.18, .42], [.2, .34], [.52, .2]]) { const R = r * cw * .55, X = x + dx * cw; for (let j = -Math.ceil(R); j <= 1; j++) for (let q = -Math.ceil(R); q <= R; q++) if (q * q + j * j <= R * R) b.set(X + q, y + j, SKY, j > -1 ? v + .3 : v); }
  }
};
// mid — едем на солнце: на закате оно посередине
V.sky = (b, S, st, car, hz, scroll, mid) => {
  const { w: W } = b, Y = q => b.T + b.F * q, night = S.time === 'night', dusk = S.time === 'dusk', u = Math.max(1, Math.round(W / 110)), bad = S.wx !== 'clear' && S.wx !== 'cloud';
  if ((night || S.biome === 'moon') && !bad) for (let i = 0; i < 46; i++) { const x = (hash(i) * W * 1.1 - scroll * W * .02) % (W * 1.1), y = hash(i + 99) * hz * .92; const tw = S.calm === 'live' && car.v < .1 ? .75 + .25 * Math.sin(st.t * (.6 + hash(i + 5)) + i) : .85; b.set(x < 0 ? x + W * 1.1 : x, y, MAIN, (.35 + .6 * hash(i + 7) ** 2) * tw); }
  const sx = W * .76, sr = W * .085;
  if (S.biome === 'moon') { b.disc(W * .74, Y(.2), sr * .95, SKY, .75); b.disc(W * .70, Y(.18), sr * .4, MAIN, .7); b.disc(W * .78, Y(.235), sr * .3, MAIN, .7); }
  else if (night && !bad) { b.disc(sx, Y(.17), sr * .72, WARM, .92); b.disc(sx - sr * .34, Y(.155), sr * .62, 0, 0); }
  else if (dusk && !bad) { const r = W * .23, cy = hz - r * (mid ? .25 : .8); b.disc(W * (mid ? .5 : .64), cy, r, WARM, .95); for (let j = 0; j < 6; j++) { const y = cy - r * .15 + j * r * .22; b.rect(0, y, W, Math.max(1, r * (.03 + j * .022)), 0, 0); } }
  else if (!bad) { b.disc(sx, Y(.16), sr * .72, WARM, 1); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .2, r0 = sr * 1.0, r1 = sr * 1.35; b.line(sx + Math.cos(a) * r0, Y(.16) + Math.sin(a) * r0, sx + Math.cos(a) * r1, Y(.16) + Math.sin(a) * r1, WARM, .8); } }
  if (bad) V.haze(b, S, hz);
  V.clouds(b, S, st, scroll);
  const s0 = car.evt('star'); if (s0 >= 0) { const x = W * (.9 - s0 * .7), y = Y(.05 + s0 * .28); V.star(b, x, y, u); }
  const uf = car.evt('ufo'); if (uf >= 0) { const x = W * (1.1 - uf * 1.3), y = Y(.18 + .03 * Math.sin(st.t * 3)), r = V.SPR.ufo[0]; b.spr(r, x, y, u, SKY, 1); if (uf > .35 && uf < .6) b.poly([[x + 4 * u, y + 6 * u], [x + 7 * u, y + 6 * u], [x + 13 * u, hz], [x - 2 * u, hz]], SKY, .28, true); }
};
// перекати-поле: спутанный клубок, петли веток мимо центра и торчащие концы; катится, подпрыгивает и мнётся о землю. gy — земля
V.weed = (b, x, gy, r, t, c = WARM) => {
  const hop = Math.abs(Math.sin(t * 15)), sq = 1 - .2 * Math.max(0, 1 - hop * 3), cy = gy - r * sq * .92 - hop * r * .9, rot = -t * 15, ln = Math.max(1, Math.round(b.w / 200));
  const P = (a, d) => { const X = Math.cos(a + rot) * d * r, Y = Math.sin(a + rot) * d * r * .94; return [x + X * (2 - sq), cy + Y * sq]; };
  const seg = (p, q, v) => { for (let k = 0; k < ln; k++) b.line(p[0] + k, p[1], q[0] + k, q[1], c, v); };
  for (let i = 0; i < 9; i++) { // петли: смещённые овалы разного размера, не замкнуты
    const a0 = i * 2.4 + hash(i) * 1.2, off = .3 + .28 * hash(i + 20), R = .34 + .3 * hash(i + 40), e = .55 + .45 * hash(i + 60), n = 10, len = 3.6 + 1.8 * hash(i + 80); let p = null;
    for (let k = 0; k <= n; k++) { const f = i + k / n * len, lx = Math.cos(a0) * off + Math.cos(f) * R, ly = Math.sin(a0) * off + Math.sin(f) * R * e, q = P(Math.atan2(ly, lx), Math.min(1, Math.hypot(lx, ly))); if (p) seg(p, q, .45 + .5 * hash(i + 7)); p = q; }
  }
  for (let i = 0; i < 13; i++) { const a = i * .483 + hash(i + 100) * .4, d = .7 + .2 * hash(i + 120); seg(P(a, d), P(a + (hash(i + 140) - .5) * .7, d + .16 + .26 * hash(i + 160)), .8); }
};
V.star = (b, x, y, u) => { for (let i = 0; i < 16; i++) { b.lit(x + i * u, y - i * u * .4, WARM, 1 - i / 17); if (i < 5) b.lit(x + i * u, y - i * u * .4 + u, WARM, .8 - i / 7); } b.rect(x - u, y - u, 2 * u, 2 * u, WARM, 1); };
V.weather = (b, S, st, car, dt, slant) => {
  const { w: W, h: H } = b, n = S.calm === 'live' || car.v < .1 ? 1 : .5;
  if (S.wx === 'rain' || S.wx === 'storm') for (let i = 0; i < (S.wx === 'storm' ? 90 : 46) * n; i++) { const sp = 1.3 + hash(i) * .5, y = ((hash(i + 3) + st.t * sp) % 1) * H * 1.1, x = (((hash(i + 8) - (st.t * sp + 1) * slant * .5) % 1) + 1) % 1 * W * 1.1, l = Math.max(2, H * .05); b.line(x, y, x - l * slant, y + l, SKY, .55 + .35 * hash(i + 5)); }
  if (S.wx === 'snow') for (let i = 0; i < 60 * n; i++) { const sp = .10 + hash(i) * .12, y = ((hash(i + 3) + st.t * sp) % 1) * H, x = (((hash(i + 8) + .03 * Math.sin(st.t + i) - st.t * slant * .22 * (.5 + hash(i))) % 1) + 1) % 1 * W; const k = hash(i + 2) > .7 && W > 120 ? 2 : 1; b.rect(x, y, k, k, MAIN, .9); }
  if (S.wx === 'fog') for (let y = 0; y < H; y++) { const f = .55 * smooth(H * .25, H * .7, y) * (.6 + .4 * noise(y * .09 + 3)); for (let x = 0; x < W; x++) { const i = y * W + x, m = noise(x * .03 + st.t * .15 + Math.floor(y / 5) * 3.1); const a = f * m; b.v[i] = b.v[i] * (1 - a * 1.1) + a * .32; if (!b.c[i]) b.c[i] = SKY; } }
  // молния — только на стоянке
  if (S.wx === 'storm' && car.v < .1 && S.flash) { const c = st.t % 7; if (c < .28) { let x = W * (.2 + .6 * hash(Math.floor(st.t / 7))), y = 0; for (let i = 0; i < 9; i++) { const nx = x + (hash(i * 7 + Math.floor(st.t / 7)) - .5) * W * .16, ny = y + H * .055; b.line(x, y, nx, ny, WARM, c < .16 ? 1 : .5); x = nx; y = ny; } } }
};

// горизонт; sh — насколько он уехал, в ширинах экрана
V.horizon = (b, S, st, hz, sh, high = .66) => {
  const { w: W, T, F } = b, B = V.BIOME[S.biome];
  const day = S.time === 'day' ? 1.25 : 1, HH = (hz - T) * high;
  if (B.far === 'sea') { const y0 = Math.round(hz - F * .13); for (let y = y0; y < hz + 2; y++) for (let x = 0; x < W; x++) { const d = (y - y0) / (F * .13); if (noise(x * .11 / (.3 + d) + y * 7.3 + st.t * .5) > .7 - d * .12) b.set(x, y, SKY, .28 + .4 * d); else b.set(x, y, SKY, .05); } b.line(0, y0, W, y0, SKY, .7); }
  else if (B.far !== 'none') {
    for (let x = 0; x < W; x++) {
      const uu = x / W, y = hz - V.ridge(B.far, uu + sh * .05) * HH; let snow = B.far === 'peaks';
      for (let yy = Math.floor(y); yy < hz + 3; yy++) {
        const d = yy - y; let v = (.17 - .06 * (yy - y) / HH) * day;
        if (d < 1) v = .75; else if (snow && y < hz - HH * .52 && d < HH * (.1 + .07 * noise(uu * 26 + sh * 1.3))) v = .55;
        if (B.far === 'city') { const q = uu + sh * .05, wx = Math.floor(q * 11 * 5), wy = Math.floor((hz - yy) / Math.max(2, F * .028)); if ((q * 55 - wx) > .35 && (hz - yy) % Math.max(2, F * .028) > 1 && d > 2 && hash2(wx, wy) > (S.time === 'day' ? .95 : .66)) { b.set(x, yy, WARM, .8); continue; } }
        b.set(x, yy, FAR, v);
      }
    }
    if (B.far === 'peaks' || B.far === 'hills') for (let x = 0; x < W; x++) { const y = hz - V.ridge(B.far === 'peaks' ? 'trees' : 'hills', x / W * 1.6 + sh * .16 + 7) * HH * (B.far === 'peaks' ? .42 : .55); for (let yy = Math.floor(y); yy < hz + 3; yy++) b.set(x, yy, FAR, yy - y < 1 ? .6 : .1 * day); }
  }
};

// ---------- сцена сбоку ----------
V.drawSide = (b, S, car, st, dt, k, lights) => {
  const { w: W, h: H, T, F } = b, s = W * S.size / 4.4, u = Math.max(1, Math.round(s / 19)), B = V.BIOME[S.biome];
  st.lean = lerp(st.lean || 0, (clamp(car.acc * .012, -.05, .05) + (/warmup|rev/.test(car.state) ? .045 : 0)) * W, Math.min(1, dt * 2));
  const gx = Math.round(W * (.5 - (lights ? .05 : 0) * clamp(1.6 - S.size)) + st.lean), gy = Math.round(T + F * lerp(.72, .86, clamp(S.size))), hz = gy - F * .02;
  st.scroll = car.dist; const scr = car.dist / (W / s); // пройдено, в ширинах экрана
  V.sky(b, S, st, car, hz, scr);
  V.horizon(b, S, st, hz, scr);
  // предметы за дорогой
  const X = dx => gx + dx * s, Yh = dx => gy - car.h(dx) * k * s, cell = 2.6, par = .82, half = W / s;
  const c0 = Math.floor((car.dist * par - half) / cell), c1 = Math.ceil((car.dist * par + half) / cell);
  for (let i = c0; i <= c1; i++) {
    if (hash(i * 3 + 1) > B.dens) continue;
    const r = hash(i * 3 + 2), o = B.near.find(q => r <= q[2]), dx = (i + .5 * hash(i * 3)) * cell - car.dist * par, hh = o[1] * (.8 + .35 * hash(i + 77)) * s;
    for (const [c, v, pts] of V.SHAPES[o[0]]) b.poly(pts.map(([px, py]) => [X(dx) + px * hh, hz + 2 - py * hh]), c, v * (c === WARM ? .8 : .5));
  }
  // дорога: профиль, грунт с камешками, разметка
  const smoothRoad = car.surf === 'asphalt';
  for (let x = 0; x < W; x++) {
    const dx = (x + .5 - gx) / s, y = Math.round(gy - car.h(dx) * k * s), wx = Math.floor((car.dist + dx) * 19 / u * u);
    for (let yy = y; yy < H; yy++) {
      const d = yy - y; let v = clamp(.3 - d / (F * .34) * .28, .03, 1), c = FAR;
      if (d < u) { v = 1; c = MAIN; } else if (smoothRoad && d >= 3 * u && d < 4 * u && ((car.dist + dx) % 3 + 3) % 3 < 1.3) { v = .85; c = MAIN; }
      else if (hash2(Math.floor((car.dist + dx) * 9), Math.floor(d / u) + 5) > (smoothRoad ? .975 : .92)) v = .6;
      b.set(x, yy, c, v);
    }
  }
  for (const q of car.puddles) { const d = q - car.dist; for (let i = -.7; i < .7; i += .5 / s) { const x = X(d + i); b.rect(x, Yh(d + i), 1, 2 * u, SKY, Math.abs(i) > .6 ? .5 : 1); } }
  // луч фар ложится на фон
  const jeepLight = () => {
    const wk = car.evt('wink'); if (wk >= 0 ? (wk * 5 | 0) % 2 : !lights) return; const p = car.pose(k), y = .8 + p.heave + p.pitch * 2, a = -.09 + p.pitch;
    const f = (x, q) => [gx + x * s, gy - (y + (x - 2) * q) * s];
    for (const [w, v] of [[.13, .2], [.08, .34], [.035, .5]]) b.poly([f(2.03, 0), f(2.03 + half, a + w), f(2.03 + half, a - w * 1.4)], WARM, v, true);
  };
  jeepLight();
  // тень
  b.rect(gx - 2 * s, gy + u, 4 * s, u, MAIN, .02);
  const J = V.drawJeep(b, [gx, gy], s, car, S, k, lights);
  particles(st, car, dt, k > 0);
  for (const o of st.parts) { const a = 1 - o.t / o.L, x = X(o.x), y = gy - (o.y + (o.grav ? 0 : car.h(o.x) * k * .5)) * s, r = o.r * s; if (r < .9) b.lit(x, y, o.c, o.v * Math.min(1, a * 1.6)); else if (o.sm) b.puff(x, y, r, o.c, o.v * Math.sqrt(a), o.sm); else b.disc(x, y, r, o.c, o.v * a * .8, true); }
  // вставки
  const bird = car.evt('bird'); if (bird >= 0 && car.v < .5) { const land = J.at(-.6, 1.7), t = bird * 9, fly = t < 1.4 || t > 7.4, a = t < 1.4 ? 1 - t / 1.4 : t > 7.4 ? (t - 7.4) / 1.6 : 0, sgn = t < 3 ? 1 : -1; b.spr((fly ? V.SPR.fly : V.SPR.bird)[fly ? Math.floor(t * 9) & 1 : Math.floor(t * 1.7) % 3 === 0 ? 1 : 0], land[0] + sgn * a * W * .5, land[1] - 4.6 * u - a * F * .4, u, WARM, 1); }
  const hare = car.evt('hare'); if (hare >= 0) { const x = W * 1.05 - hare * W * 1.25, hop = Math.abs(Math.sin(hare * 26)); b.spr(V.SPR.hare[hop > .5 ? 1 : 0], x, gy + 2 * u - hop * 3 * u, u, MAIN, 1, true); }
  const weed = car.evt('weed'); if (weed >= 0) V.weed(b, W * (1.12 - weed * 1.34), Math.min(T + F - 1, gy + .3 * s), .46 * s, weed);
  if (!car.on && !car.crank && car.v < .1) for (let i = 0; i < 3; i++) { const a = (st.t * .28 + i / 3) % 1, [zx, zy] = J.at(1.2, 1.2); b.spr(V.SPR.z[0], zx + a * s * .9, zy - a * s * 1.25, Math.max(1, Math.round(u * (.6 + a * .7))), SKY, Math.sin(a * Math.PI)); }
  // передний план: быстрые кустики
  const y0 = T + F + .1 * s; if (B.near.length) for (let i = Math.floor((car.dist * 1.5 - half) / 5); i <= (car.dist * 1.5 + half) / 5; i++) if (hash(i + 900) < .45) { const x = X(i * 5 + 3 * hash(i) - car.dist * 1.5), r = .32 * s * (.6 + hash(i + 4)); for (let q = -3; q <= 3; q++) b.line(x + q * r * .12, y0, x + q * r * .3, y0 - r * (1.1 - Math.abs(q) * .2), FAR, .8); }
  V.weather(b, S, st, car, dt, clamp(.15 + car.v * .06, .15, 1.2));
};

// ---------- машина сзади: x — вправо, y — вверх, метры ----------
const back = new Map();
function spriteBack(s, wood) {
  const key = s.toFixed(2) + wood; let b = back.get(key); if (b) return b;
  const w = Math.ceil(2.2 * s) | 1, h = Math.ceil(1.8 * s); b = new Buf(w, h); b.ox = w / 2; b.oy = h; b.c.fill(255);
  const P = pts => pts.map(([x, y]) => [b.ox + x * s, b.oy - y * s]), B = (x0, y0, x1, y1, c, v) => b.poly(P(box(x0, y0, x1, y1)), c, v), both = f => { f(-1); f(1); };
  const L = (x0, y0, x1, y1, c, v) => b.line(b.ox + x0 * s, b.oy - y0 * s, b.ox + x1 * s, b.oy - y1 * s, c, v), fine = s > 40;
  B(-.8, .4, .8, .56, MAIN, .03);                                                                    // тень под днищем
  both(m => b.poly(P([[.8 * m, .46], [.92 * m, .5], [.92 * m, .86], [.84 * m, .95]]), MAIN, .333));    // расширители арок
  b.poly(P([[-.85, .5], [-.85, 1.0], [-.82, 1.08], [-.645, 1.55], [-.56, 1.6], [.56, 1.6], [.645, 1.55], [.82, 1.08], [.85, 1.0], [.85, .5]]), MAIN, .667);
  if (wood) for (let y = Math.round(b.oy - .97 * s); y < b.oy - .69 * s; y++) for (let x = Math.round(b.ox - .62 * s); x < b.ox + .62 * s; x++) { b.c[y * w + x] = WARM; b.v[y * w + x] = .2 + .22 * noise(x * .12 + y * 3.7); }
  b.poly(P([[-.645, 1.54], [-.56, 1.6], [.56, 1.6], [.645, 1.54]]), MAIN, 1);                          // край крыши
  b.poly(P([[-.72, 1.13], [-.575, 1.49], [.575, 1.49], [.72, 1.13]]), MAIN, .03);                      // стекло
  if (fine) both(m => { L(.16 * m - .2, 1.15, .16 * m + .02, 1.47, MAIN, .22); L(.16 * m - .13, 1.15, .16 * m + .09, 1.47, MAIN, .22); });
  L(-.83, 1.06, .83, 1.06, MAIN, 1);                                                                   // подоконная линия
  both(m => L(.64 * m, 1.04, .64 * m, .68, MAIN, .12)); if (fine) L(-.62, .7, .62, .7, MAIN, .12);        // проём двери
  B(-.32, .9, .32, .935, MAIN, 1); B(-.19, .74, .19, .87, MAIN, 1); if (fine) { B(-.15, .765, .15, .845, MAIN, .25); L(-.1, .805, .1, .805, MAIN, .85); }
  both(m => { b.poly(P(box(Math.min(.67 * m, .845 * m), .69, Math.max(.67 * m, .845 * m), .98)), HOT, .5); b.poly(P(box(Math.min(.88 * m, 1.03 * m), 1.1, Math.max(.88 * m, 1.03 * m), 1.24)), MAIN, .85); });
  B(-.93, .5, .93, .665, MAIN, .333); B(-.93, .56, .93, .655, MAIN, 1); both(m => B(.46 * m - .06, .49, .46 * m + .06, .69, MAIN, .12)); // бампер и клыки
  L(-.5, 1.7, .5, 1.7, MAIN, .85); both(m => L(.5 * m, 1.6, .5 * m, 1.7, MAIN, .75));                      // багажник
  back.set(key, b); return b;
}
/** Машина сзади; gx, gy — земля под задней осью. */
V.drawJeepBack = (b, [gx, gy], s, car, S, k, lights) => {
  const p = car.pose(k), sp = spriteBack(s, S.wood), bob = /stand|warmup|rev/.test(car.state) && Math.sin(car.t * 9) > .55 ? Math.round(Math.max(1, s / 22)) : 0, wink = car.evt('wink'), eye = wink >= 0 ? (wink * 5 | 0) % 2 === 0 : lights, brake = car.brake > .1;
  const lift = x => p.yR + p.roll * x - .1, at = (x, y) => [gx + x * s, gy - (y + lift(x)) * s - bob];
  // колёса: протектор бежит вниз, к камере
  for (const m of [-1, 1]) {
    const x0 = Math.round(gx + (m > 0 ? .65 : -.91) * s), w = Math.max(2, Math.round(.26 * s)), wy = p.wR + p.roll * m * .4, y0 = gy - (2 * TIRE + wy) * s, r = TIRE * s; b.rect(x0, y0, w, 2 * r, MAIN, .1);
    for (let i = 0; i < 12; i++) { const a = ((p.spin * .5 + i / 12) % 1) * Math.PI, y = gy - wy * s - r + Math.cos(a) * -r; b.rect(x0, y, w, Math.max(1, s * .02), MAIN, .16 + .3 * Math.sin(a)); }
    b.rect(x0, y0, 1, 2 * r, MAIN, .5); b.rect(x0 + w - 1, y0, 1, 2 * r, MAIN, .5);
  }
  b.rect(gx - .66 * s, gy - (.37 + p.wR) * s, 1.32 * s, Math.max(1, .06 * s), MAIN, .2); b.disc(gx, gy - (.34 + p.wR) * s, .12 * s, MAIN, .26); // мост
  for (let i = 0; i < sp.w; i++) {
    const dy = Math.round(lift((i + .5 - sp.ox) / s) * s) + bob, X = Math.round(gx - sp.ox) + i; if (X < 0 || X >= b.w) continue;
    for (let j = 0; j < sp.h; j++) { const c = sp.c[j * sp.w + i]; if (c === 255) continue; const Y = Math.round(gy) + j - sp.oy - dy; if (Y >= 0 && Y < b.h) { const q = Y * b.w + X; b.c[q] = c; b.v[q] = sp.v[j * sp.w + i]; } }
  }
  if (S.driver) { const [hx, hy] = at(-.34, 1.34); b.disc(hx, hy, .115 * s, MAIN, .42); b.poly([at(-.56, 1.14), at(-.12, 1.14), at(-.2, 1.25), at(-.48, 1.25)], MAIN, .32); b.poly([at(.18, 1.14), at(.5, 1.14), at(.46, 1.33), at(.22, 1.33)], MAIN, .18); }
  if (S.dog) { const [dx, dy] = at(.02, 1.4), u = Math.max(1, Math.round(s / 24)); b.spr(V.SPR.dog[car.v > 3 ? Math.floor(car.t * 7) & 1 : car.t % 5 < .4 ? 1 : 0], dx - u, dy - u * 2, u, WARM, .95); }
  const v = brake || wink >= 0 && eye ? 1 : lights && wink < 0 ? .78 : wink < 0 ? .5 : .1; for (const m of [-1, 1]) b.poly([at(.67 * m, .69), at(.845 * m, .69), at(.845 * m, .98), at(.67 * m, .98)], HOT, v);
  return { at, p };
};

// ---------- сцена сзади: дорога уходит к горизонту построчно, как в старых гонках ----------
V.drawRear = (b, S, car, st, dt, k, lights) => {
  const { w: W, h: H, T, F } = b, s = Math.min(W * S.size * .3, F * .56 / 1.7), B = V.BIOME[S.biome], gx = Math.round(W / 2), gy = Math.round(T + F * .88), hz = Math.round(Math.max(T + F * .28, gy - 1.95 * s)), K = gy - hz, D = 6.5, AXR = AX;
  const C0 = V.curve(car.dist), D0 = (V.curve(car.dist + 1) - V.curve(car.dist - 1)) / 2, bend = x => V.curve(car.dist + x) - C0 - D0 * x, Z = x => 1 + (x + AXR) / D, wink = car.evt('wink'), beam = wink >= 0 ? (wink * 5 | 0) % 2 === 0 : lights;
  const at = (x, y, l) => { const z = Z(x); return [gx + (l + bend(x)) * s / z, hz + K / z - (y + car.h(x) * k) * s / z]; };
  V.sky(b, S, st, car, hz, D0 * .8, true); V.horizon(b, S, st, hz, D0 * 6 + 3, .95); b.rect(0, hz + 1, W, H, 0, 0);
  // земля от камеры вдаль: ближний бугор закрывает то, что за ним
  const bare = S.biome === 'none', tod = S.time === 'day' ? 1.3 : S.time === 'dusk' ? 1.1 : 1, soft = car.surf !== 'asphalt', half = 2.35; let top = H;
  for (let z = .42; z < 16; z += Math.max(.004, .6 * z * z / K)) {
    const x = (z - 1) * D - AXR, xw = car.dist + x, y = Math.max(hz + 1, Math.round(hz + K / z - car.h(x) * k * s / z)); if (y >= top) continue;
    const mid = gx + bend(x) * s / z, band = Math.floor(xw / 2.4) & 1, fade = clamp(1.1 - x / 70, .25, 1), dash = ((xw % 4) + 4) % 4 < 1.6, wet = car.puddles.some(q => Math.abs(xw - q) < .7), edge = Math.max(.6 * z / s, .07), reach = beam && x > 1.5 && x < 17 ? .42 * (1 - (x - 2) / 16) : 0, wide = 1 + (x - 2) * .42;
    for (let yy = y; yy < top; yy++) for (let X = 0; X < W; X++) {
      const l = (X + .5 - mid) * z / s, a = Math.abs(l), i = yy * W + X; let c = FAR, v;
      if (a < half) { c = MAIN; v = (band ? .1 : .14) * (soft ? .8 : 1); if (soft && hash2(Math.floor(xw * 4), Math.floor(l * 5) + 60) > (car.surf === 'rocks' ? .86 : .92)) v = .32; if (!soft && a < edge * 1.2 && dash) v = .85; if (wet && a < 1.5) { c = SKY; v = .9; } }
      else if (a < half + edge * 2) { c = MAIN; v = soft ? band ? .5 : .16 : .95 * fade; }
      else { v = bare ? 0 : (band ? .17 : .1) * tod; if (!bare && hash2(Math.floor(xw * 1.6), Math.floor(l * 1.6) + 90) > .95) v = .5; }
      b.c[i] = c; b.v[i] = v * (a < half ? 1 : fade) + (reach && a < wide ? reach : 0);
    }
    top = y; if (top <= hz + 1) break;
  }
  // предметы вдоль дороги, дальние раньше
  const cell = 3.4; for (let i = Math.ceil((car.dist + 60) / cell); i >= Math.floor(car.dist / cell); i--) for (const m of [-1, 1]) {
    const id = i * 2 + (m > 0 ? 1 : 0); if (hash(id * 5 + 1) > B.dens * 1.25) continue;
    const r = hash(id * 5 + 2), t = B.near.find(q => r <= q[2]), x = (i + .5 * hash(id)) * cell - car.dist; if (x < 0) continue;
    const l = m * (t[0] === 'lamp' || t[0] === 'sign' ? 3.2 : 4 + 13 * hash(id + 7) ** 1.6), [X, Y] = at(x, 0, l), q = t[1] * (.8 + .4 * hash(id + 3)) * s / Z(x), fade = clamp(1.15 - x / 60);
    if (X < -q || X > W + q) continue; for (const [c, v, pts] of V.SHAPES[t[0]]) b.poly(pts.map(([px, py]) => [X - m * px * q, Y - py * q]), c, v * fade * .8);
  }
  b.poly([at(-AXR, .01, -1.02), at(-AXR, .01, 1.02), at(1.4, .01, 1), at(1.4, .01, -1)], 0, 0);
  const g = at(-AXR, 0, 0)[1] + car.wR * k * s, J = V.drawJeepBack(b, [gx, g], s, car, S, k, lights);
  particles(st, car, dt, k > 0);
  for (const o of st.parts) { if (o.z == null) o.z = o.vx < 0 && o.y > .2 && o.x < -2 ? .5 : (Math.random() < .5 ? -1 : 1) * .78; const z = Z(Math.min(o.x, -AXR)); if (z < .3) continue; const a = 1 - o.t / o.L, x = gx + o.z * s / z, y = hz + K / z - o.y * s / z, r = Math.min(W * .09, o.r * s / z); if (r < .9) b.lit(x, y, o.c, o.v * Math.min(1, a * 1.6)); else if (o.sm) b.puff(x, y, r, o.c, o.v * Math.sqrt(a), o.sm); else b.disc(x, y, r, o.c, o.v * a * .8, true); }
  V.critters(b, car, J.at(-.2, 1.72), Math.min(T + F - 1, gy + .25 * s), s * .7);
  if (!car.on && !car.crank && car.v < .1) for (let i = 0; i < 3; i++) { const a = (st.t * .28 + i / 3) % 1, [zx, zy] = J.at(.45, 1.62), u = Math.max(1, Math.round(W / 120 * (.6 + a * .7))); b.spr(V.SPR.z[0], zx + a * s * .55, zy - a * s * .8, u, SKY, Math.sin(a * Math.PI)); }
  V.weather(b, S, st, car, dt, .2 + Math.min(.5, car.v * .02));
};
}
