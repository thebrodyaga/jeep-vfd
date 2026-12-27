'use strict';
/* Просмотр корпуса. Свой WebGL2 без библиотек: страница открывается и с диска, и с сайта.
   Данные готовит build.py. Координаты — мм: x вправо, y вверх, z к водителю, лицо на z = 0. */
(() => {
const D = window.DATA, $ = s => document.querySelector(s);
const { lang, t: tr } = window.i18n, partsText = D.texts[lang];
const mm = ' ' + tr('мм');
const cv = $('#gl'), stage = $('#stage');
const gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
if (!gl) {
  stage.insertAdjacentHTML('beforeend', `<p class="fail">${tr('Браузер не показывает 3D (нужен WebGL 2). Файлы для печати можно скачать и так.')}</p>`);
}

/* ---------- числа и векторы ---------- */
const fmt = (v, d = 2) => String(+v.toFixed(d)).replace('-', '−');
const kb = n => n > 1e6 ? fmt(n / 1e6, 1) + ' ' + tr('МБ') : Math.round(n / 1e3) + ' ' + tr('КБ');
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => mul(a, 1 / (len(a) || 1));
const mix = (a, b, t) => add(mul(a, 1 - t), mul(b, t));
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mat4mul = (a, b) => {
  const c = new Float64Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) c[i * 4 + j] += b[i * 4 + k] * a[k * 4 + j];
  return c;
};
// Поворот детали: M — три столбца и сдвиг.
const turn = (m, v) => [0, 1, 2].map(i => m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2]);
const place = (m, v) => [0, 1, 2].map(i => m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2] + m[9 + i]);
const unplace = (m, v) => { const d = [v[0] - m[9], v[1] - m[10], v[2] - m[11]]; return unturn(m, d); };
const unturn = (m, d) => [0, 3, 6].map(i => m[i] * d[0] + m[i + 1] * d[1] + m[i + 2] * d[2]);

/* ---------- состояние ---------- */
const S = {
  mode: 'asm', t: 0, hidden: new Set(), sel: null, face: null,
  ruler: false, first: null, measures: [], dims: false, over: true, clip: { on: false, axis: 0, k: .5 },
};
const bedPart = () => S.sel && D.parts[S.sel].print ? S.sel : 'cover';
const comparing = () => S.mode === 'compare';
let stacked = false;
const titleOf = pid => partsText[D.parts[pid].key].title;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- шейдеры ---------- */
const prog = (vs, fs) => {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const h = gl.createShader(t);
    gl.shaderSource(h, '#version 300 es\nprecision highp float;\n' + s);
    gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h));
    gl.attachShader(p, h);
  }
  ['aPos', 'aNor', 'aCol', 'aFace'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const n = gl.getActiveUniform(p, i).name;
    u[n] = gl.getUniformLocation(p, n);
  }
  return { p, u };
};
const VS = `
in vec3 aPos, aNor; in vec3 aCol; in float aFace;
uniform mat4 uVP, uM; out vec3 vW, vN, vC; flat out float vF;
void main(){ vec4 w = uM * vec4(aPos,1.); vW = w.xyz; vN = mat3(uM) * aNor; vC = aCol; vF = aFace; gl_Position = uVP * w; }`;
const CLIP = `uniform vec4 uClip; `;
let solid, idp, line, grid;
if (gl) {
  solid = prog(VS, CLIP + `
in vec3 vW, vN, vC; flat in float vF; out vec4 o;
uniform mat3 uCam; uniform vec3 uEye; uniform float uAlpha, uHot, uSel, uPart, uOver, uPx;
void main(){
  if (dot(vW, uClip.xyz) > uClip.w) discard;
  vec3 c = pow(vC, vec3(2.2));
  if (!gl_FrontFacing) { // срез: штриховка, как на чертеже
    float h = mod(gl_FragCoord.x + gl_FragCoord.y, 9. * uPx);
    c = mix(c, vec3(1.), .35);
    if (h < 1.6 * uPx) c *= .35;
    o = vec4(pow(c, vec3(1./2.2)), 1.); return;
  }
  vec3 n = normalize(vN), v = normalize(uEye - vW), e = n * uCam;
  if (uOver > .5 && -n.y > .7133 && vW.y > .03) c = vec3(.83, .1, .015);
  c = mix(c, vec3(.0, .5, .4), .12 * uPart);
  if (vF == uSel) c = mix(c, vec3(.01, .56, .42), .72);
  else if (vF == uHot) c = mix(c, vec3(.01, .56, .42), .38);
  float key = max(dot(e, normalize(vec3(-.45, .62, .64))), 0.), fill = max(dot(e, normalize(vec3(.8, -.1, .5))), 0.);
  float sky = .5 + .5 * n.y;
  vec3 h = normalize(v + (uCam * normalize(vec3(-.45, .62, .64))));
  float sp = pow(max(dot(n, h), 0.), 38.) * .16;
  vec3 r = c * (vec3(.36, .39, .40) + vec3(.20, .22, .23) * sky + vec3(1.02, .98, .92) * key + vec3(.20, .24, .28) * fill) + sp;
  o = vec4(pow(min(r, vec3(1.)), vec3(1./2.2)), 1.) * uAlpha;
}`);
  idp = prog(VS, CLIP + `
in vec3 vW, vN, vC; flat in float vF; out vec4 o; uniform float uId;
void main(){
  if (dot(vW, uClip.xyz) > uClip.w) discard;
  o = gl_FrontFacing ? vec4(uId, mod(vF, 256.), floor(vF / 256.), 255.) / 255. : vec4(0.);
}`);
  // Линия — прямоугольник постоянной ширины на экране, чуть придвинутый к глазу.
  line = prog(`
in vec3 aPos, aNor; uniform mat4 uVP, uM; uniform vec2 uView; uniform float uWidth, uBias, uB; out vec3 vW;
void main(){
  vec2 k = vec2(gl_VertexID & 1, (gl_VertexID >> 1) * 2 - 1);
  vec4 wa = uM * vec4(aPos,1.), wb = uM * vec4(aNor,1.), a = uVP * wa, b = uVP * wb;
  float near = .05 - uB * .5;
  if (a.w < near && b.w > near) { float t = (near - a.w) / (b.w - a.w); a = mix(a, b, t); wa = mix(wa, wb, t); }
  if (b.w < near && a.w > near) { float t = (near - b.w) / (a.w - b.w); b = mix(b, a, t); wb = mix(wb, wa, t); }
  vec2 sa = a.xy / a.w * uView, sb = b.xy / b.w * uView, d = sb - sa;
  d = length(d) > 1e-4 ? normalize(d) : vec2(1., 0.);
  vec4 p = k.x < .5 ? a : b; vW = (k.x < .5 ? wa : wb).xyz;
  if (uB == 0.) p.z -= .00015;
  else {
    float s = 1. - uBias / p.w;
    p = vec4(p.xy * s, p.z * s + uB * (1. - s), p.w * s);
  }
  p.xy += (vec2(-d.y, d.x) * k.y + d * (k.x * 2. - 1.) * .5) * uWidth / uView * p.w;
  gl_Position = p;
}`, CLIP + `
in vec3 vW; out vec4 o; uniform vec4 uCol;
void main(){ if (dot(vW, uClip.xyz) > uClip.w) discard; o = vec4(uCol.rgb * uCol.a, uCol.a); }`);
}

/* ---------- геометрия ---------- */
const geo = {};
function build(pid) {
  if (geo[pid]) return geo[pid];
  const p = D.parts[pid], n = p.t.length, buf = new ArrayBuffer(n * 32), f32 = new Float32Array(buf), u8 = new Uint8Array(buf);
  const at = i => [p.v[i * 3] / 1e4, p.v[i * 3 + 1] / 1e4, p.v[i * 3 + 2] / 1e4];
  const base = rgb(p.colour), faces = [];
  let k = 0;
  p.f.forEach((f, id) => {
    const col = f.c ? rgb(f.c) : base, tri = [];
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < f.n; i++, k++) {
      const q = at(p.t[k]);
      let m = f.z;
      if (f.k !== 'plane') {
        const d = sub(q, f.o), a = norm(sub(d, mul(f.z, dot(d, f.z)))), s = f.q || 0;
        m = mul(sub(mul(a, Math.cos(s)), mul(f.z, Math.sin(s))), f.out ? 1 : -1);
      }
      f32.set(q, k * 8); f32.set(m, k * 8 + 3);
      u8.set(col, k * 32 + 24); f32[k * 8 + 7] = id;
      tri.push(q);
      lo = lo.map((v, j) => Math.min(v, q[j])); hi = hi.map((v, j) => Math.max(v, q[j]));
    }
    faces.push({ ...f, id, tri, mid: mix(lo, hi, .5), edges: [] });
  });
  const seg = [], edges = p.e.map((e, id) => {
    const pts = [];
    for (let i = 0; i < e.p.length; i += 3) pts.push([e.p[i] / 1e4, e.p[i + 1] / 1e4, e.p[i + 2] / 1e4]);
    if (!e.s) for (let i = 1; i < pts.length; i++) seg.push(...pts[i - 1], ...pts[i]);
    e.f.forEach(f => faces[f].edges.push(id));
    return { ...e, id, pts };
  });
  const g = geo[pid] = { n, faces, edges, segs: seg.length / 6 };
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.v.length / 3; i++) { const q = at(i); lo = lo.map((v, j) => Math.min(v, q[j])); hi = hi.map((v, j) => Math.max(v, q[j])); }
  g.box = [lo, hi];
  if (!gl) return g;
  g.vao = gl.createVertexArray();
  gl.bindVertexArray(g.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
  [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.FLOAT, false, 12], [2, 3, gl.UNSIGNED_BYTE, true, 24], [3, 1, gl.FLOAT, false, 28]].forEach(([i, s, t, nrm, o]) => {
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, t, nrm, 32, o);
  });
  g.lines = lineBuffer(new Float32Array(seg), gl.STATIC_DRAW);
  return g;
}
function lineBuffer(data, use) {
  const vao = gl.createVertexArray(), buf = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, use);
  for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); gl.vertexAttribDivisor(i, 1); }
  gl.bindVertexArray(null);
  return { vao, buf };
}

/* ---------- сцена: что и где стоит ---------- */
let scene = [];
function rebuild() {
  if (S.mode === 'bed') {
    const pid = bedPart(), { rows: r, shift: s } = D.parts[pid].print;
    // Стол принтера: ось Z файла STL смотрит вверх.
    scene = [{ pid, m: [0, 1, 2].flatMap(c => [r[0][c], r[2][c], -r[1][c]]).concat(s[0], s[2], -s[1]), move: 0 }];
  } else {
    scene = D.inst.map(i => ({ pid: i.p, m: i.m, move: D.moves[i.l] }));
    if (comparing()) {
      scene.push({ pid: 'stock', stock: true, m: [1,0,0, 0,1,0, 0,0,1, D.compare.left,0,0] });
      for (const pid of ['filter', 'glass']) scene.push({ ...scene.find(i => i.pid === pid), stock: true });
    } else scene = scene.filter(i => !S.hidden.has(i.pid));
  }
  scene.forEach((i, k) => { i.id = k + 1; i.g = build(i.pid); i.key = D.parts[i.pid].key; });
  dirty();
}
const apart = () => S.mode === 'asm' && S.t > .01;
const shiftOf = i => S.mode === 'asm' ? -i.move * S.t : 0;
const now = (i, v) => { const w = place(i.m, v); w[2] += shiftOf(i); return w; };   // где точка видна сейчас
const corners = (list, moved = true) => list.flatMap(i => {
  const [a, b] = i.g.box, out = [];
  for (let k = 0; k < 8; k++) { const v = [k & 1 ? b[0] : a[0], k & 2 ? b[1] : a[1], k & 4 ? b[2] : a[2]]; out.push(moved ? now(i, v) : place(i.m, v)); }
  return out;
});
const boxOf = pts => [0, 1].map(s => [0, 1, 2].map(i => pts.reduce((m, p) => s ? Math.max(m, p[i]) : Math.min(m, p[i]), s ? -1e9 : 1e9)));

/* ---------- камера ---------- */
const FOV = 24 * Math.PI / 180;
const root = document.documentElement.classList;       // intro — заставка на телефоне
const cam = { yaw: .62, pitch: .34, at: [48, 60, -18], dist: 500, auto: true };
let W = 1, H = 1, VP, camR, eye, projB;
const axesOf = c => {
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const d = [sy * cp, sp, cy * cp], r = [cy, 0, -sy];
  return { r, u: cross(d, r), d };
};
// Разносим корпуса вдоль горизонтали экрана, сохраняя общую базу по высоте.
let separation;
const span = axis => dot(axis.map(Math.abs), D.parts.cover.size);
const offset = r => stacked ? 0 : (span(r) + 32) / 2;
function camera() {
  const { r, u, d } = axesOf(cam);
  eye = add(cam.at, mul(d, cam.dist));
  const near = Math.max(cam.dist * .04, .5), far = cam.dist * 3 + 1500, f = 1 / Math.tan(FOV / 2);
  const P = new Float64Array(16);
  P[0] = f / (W / H); P[5] = f; P[10] = (far + near) / (near - far); P[11] = -1; P[14] = projB = 2 * far * near / (near - far);
  if (comparing()) {
    // Ортографическая проекция. Масштаб не зависит от глубины детали.
    separation = mul(r, offset(r));
    P[0] /= cam.dist; P[5] /= cam.dist;
    P[10] = -1/1000; P[11] = projB = 0; P[14] = -cam.dist/1000; P[15] = 1;
  }
  const V = Float64Array.of(r[0], u[0], d[0], 0, r[1], u[1], d[1], 0, r[2], u[2], d[2], 0, -dot(r, eye), -dot(u, eye), -dot(d, eye), 1);
  VP = mat4mul(P, V);
  camR = [...r, ...u, ...d];
}
const project = p => {
  const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13];
  const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15];
  return [(x / w + 1) * W / 2, (1 - y / w) * H / 2, w];
};
function fitted(c, t = S.t) {
  if (comparing()) {
    const { r, u } = axesOf(c);
    const top = $('.top').offsetHeight + 30, bottom = $('.bottom').offsetHeight + 30;
    const scale = Math.max((span(r) + 2 * offset(r)) / Math.max(W - 36, 1), span(u) / Math.max(H - top - bottom, 1));
    const [w, h, depth] = D.parts.cover.size;
    const center = [D.compare.left + w / 2, h / 2 - 20, -depth / 2];
    return { at: add(center, mul(u, (top - bottom) * scale / 2)), dist: scale * H / (2 * Math.tan(FOV / 2)) };
  }
  const keep = S.t; S.t = t;
  const pts = corners(scene.length ? scene : []); S.t = keep;
  if (!pts.length) return { at: c.at, dist: c.dist };
  const { r, u, d } = axesOf(c), [lo, hi] = boxOf(pts);
  if (S.dims) for (let k = 0; k < 8; k++) pts.push([0, 1, 2].map(i => k >> i & 1 ? hi[i] + 9 : lo[i] - 9));
  let at = mix(lo, hi, .5), dist = 0;
  // Место под кнопки сверху и снизу и поля по бокам.
  const bare = root.contains('intro');
  const top = bare ? 14 : $('.top').offsetHeight + 26, side = bare ? 12 : 30;
  const bottom = bare ? 48 : Math.max($('.bottom').offsetHeight, $('.bar').offsetHeight) + 28;
  const ty = Math.tan(FOV / 2), kx = ty * W / H * Math.max(1 - 2 * side / W, .4), ky = ty * Math.max((H - top - bottom) / H, .4);
  for (let n = 0; n < 6; n++) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; dist = 0;
    for (const p of pts) {
      const q = sub(p, at), z = dot(q, d);
      dist = Math.max(dist, z + Math.abs(dot(q, r)) / kx, z + Math.abs(dot(q, u)) / ky);
    }
    for (const p of pts) {
      const q = sub(p, at), k = dist / (dist - dot(q, d)), x = dot(q, r) * k, y = dot(q, u) * k;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    at = add(at, add(mul(r, (x0 + x1) / 2), mul(u, (y0 + y1) / 2)));
  }
  return { at: add(at, mul(u, -(bottom - top) / 2 / H * 2 * ty * dist)), dist };
}
let anim = null, demo = null;
function stepDemo(t) {
  // Ограничиваем шаг, чтобы при возврате на вкладку камера не перескакивала.
  const dt = demo.last == null ? 0 : clamp(t - demo.last, 0, 100);
  demo.last = t;
  const cycle = 16000;
  demo.time = (demo.time + dt) % cycle;
  // Быстрее проходим вид спереди, плавно замедляемся у боковых ракурсов.
  const angle = demo.time * 2 * Math.PI / cycle;
  const phase = angle + .1 * Math.sin(2 * angle);
  // На вертикальной заставке мешает ширина: меньше разворот и раздвижка — крупнее модель.
  const tall = root.contains('intro') && H > W;
  cam.yaw = (tall ? .85 : 1.03) * Math.sin(phase);
  cam.pitch = .18 + .14 * Math.sin(2 * phase - .9) + .13 * Math.sin(phase);

  // По 2 с на осмотр раздвинутых деталей с каждой стороны.
  const fromSide = Math.abs(demo.time % (cycle / 2) - cycle / 4);
  const k = clamp((3200 - fromSide) / 2200, 0, 1);
  S.t = (tall ? .55 : 1) * (.5 - .5 * Math.cos(Math.PI * k));
  Object.assign(cam, fitted(cam));
  explodeUI();
}
function fly(to, ms = 420) {
  const from = { yaw: cam.yaw, pitch: cam.pitch, at: cam.at, dist: cam.dist, t: S.t };
  const goal = anim ? anim.end : { yaw: cam.yaw, pitch: cam.pitch, t: S.t };   // не сбивать поворот, который ещё идёт
  const end = { yaw: goal.yaw, pitch: goal.pitch, t: goal.t, ...to };
  end.yaw = from.yaw + ((end.yaw - from.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  Object.assign(end, fitted(end, end.t));
  cam.auto = true;
  anim = { from, end, start: performance.now(), ms: calm ? 1 : ms };
  dirty();
}
function step(t) {
  if (demo) return stepDemo(t);
  if (!anim) return;
  const { from: a, end: b } = anim, k = clamp((t - anim.start) / anim.ms, 0, 1), e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
  for (const n of ['yaw', 'pitch', 'dist']) cam[n] = a[n] + (b[n] - a[n]) * e;
  cam.at = mix(a.at, b.at, e);
  if (a.t !== b.t) { S.t = a.t + (b.t - a.t) * e; explodeUI(); }
  if (k === 1) anim = null;
  dirty();
}

/* ---------- кадр ---------- */
let want = false, idStale = true;
const dirty = () => { idStale = true; if (!want) { want = true; requestAnimationFrame(frame); } };
const soft = () => { if (!want) { want = true; requestAnimationFrame(frame); } };   // камера и детали на месте
function clipPlane() {
  if (!S.clip.on || !scene.length) return [0, 0, 0, 1];
  const [lo, hi] = boxOf(corners(scene)), a = S.clip.axis, v = lo[a] + (hi[a] - lo[a]) * S.clip.k, n = [0, 0, 0];
  n[a] = eye[a] > v ? 1 : -1;                                                     // снимаем ту половину, что ближе к глазу
  return [...n, v * n[a]];
}
let clip = [0, 0, 0, 1];
const modelMat = i => {
  const m = i.m, out = [m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, m[9], m[10], m[11] + shiftOf(i), 1];
  if (comparing()) for (let k = 0; k < 3; k++) out[12 + k] += separation[k] * (i.stock ? -1 : 1);
  return out;
};
const ALPHA = { filter: .5 };
const EYE4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
let live;
function frame(t) {
  want = false;
  if (pair) movePair();
  step(t);
  if (!gl) return;
  const px = Math.min(devicePixelRatio || 1, 2);
  if (cv.width !== Math.round(W * px) || cv.height !== Math.round(H * px)) { cv.width = Math.round(W * px); cv.height = Math.round(H * px); }
  if (comparing() && cam.auto) Object.assign(cam, fitted(cam));
  camera();
  clip = clipPlane();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  if (S.mode === 'bed') drawBed(px);

  const paint = list => {
    gl.useProgram(solid.p);
    gl.uniformMatrix4fv(solid.u.uVP, false, VP);
    gl.uniformMatrix3fv(solid.u.uCam, false, camR);
    gl.uniform3fv(solid.u.uEye, eye);
    gl.uniform4fv(solid.u.uClip, clip);
    gl.uniform1f(solid.u.uOver, +(S.mode === 'bed' && S.over));
    gl.uniform1f(solid.u.uPx, px);
    S.clip.on ? gl.disable(gl.CULL_FACE) : gl.enable(gl.CULL_FACE);
    for (const i of list) {
      gl.uniformMatrix4fv(solid.u.uM, false, modelMat(i));
      gl.uniform1f(solid.u.uAlpha, ALPHA[i.key] || 1);
      gl.uniform1f(solid.u.uPart, +(S.mode !== 'bed' && i.pid === S.sel));
      gl.uniform1f(solid.u.uSel, S.face && S.face.i === i ? S.face.f.id : -1);
      gl.uniform1f(solid.u.uHot, hot && hot.i === i && !hot.e && !hot.v ? hot.f.id : -1);
      gl.bindVertexArray(i.g.vao);
      gl.drawArrays(gl.TRIANGLES, 0, i.g.n);
    }
  };
  const ink = list => list.forEach(i => {
    const on = S.mode !== 'bed' && i.pid === S.sel;
    // На тёмном фоне винты теряются без светлого контура.
    const edge = i.key.startsWith('screw') ? [.65, .74, .79, .42] : [.05, .085, .09, i.key === 'filter' ? .35 : .78];
    drawLines(i.g.lines.vao, i.g.segs, modelMat(i), on ? [.24, .90, .78, 1] : edge, (on ? 1.5 : 1.05) * px);
  });
  const stack = comparing() && stacked;
  const visible = stack ? scene.filter(i => !i.stock) : scene;
  const clear = visible.filter(i => ALPHA[i.key]), hard = visible.filter(i => !ALPHA[i.key]);
  paint(hard);
  gl.enable(gl.BLEND);
  ink(hard);
  paint(clear);
  ink(clear);
  if (stack) {
    // Отдельный буфер глубины для видимых рёбер штатного корпуса.
    const i = scene.find(i => i.pid === 'stock');
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.colorMask(false, false, false, false);
    paint([i]);
    gl.colorMask(true, true, true, true);
    drawLines(i.g.lines.vao, i.g.segs, modelMat(i), [1, .68, .38, .76], 1.25 * px);
  }

  // Наведённое ребро и то, что выбрано линейкой.
  const strong = [];
  if (hot && hot.e) strong.push([hot.i, hot.e]);
  if (S.first && S.first.e) strong.push([S.first.i, S.first.e]);
  if (strong.length) {
    const seg = strong.flatMap(([i, e]) => e.pts.slice(1).flatMap((p, k) => [...now(i, e.pts[k]), ...now(i, p)]));
    live = live || lineBuffer(new Float32Array(0), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, live.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(seg), gl.DYNAMIC_DRAW);
    drawLines(live.vao, seg.length / 6, EYE4, S.ruler ? [1, .60, .38, 1] : [.50, .95, .85, 1], 4 * px);
  }
  gl.disable(gl.BLEND);
  gl.bindVertexArray(null);
  overlay();
  if (demo || anim) dirty();
}
function drawLines(vao, n, m, col, width) {
  gl.useProgram(line.p);
  gl.uniformMatrix4fv(line.u.uVP, false, VP);
  gl.uniformMatrix4fv(line.u.uM, false, m);
  gl.uniform2f(line.u.uView, cv.width, cv.height);
  gl.uniform1f(line.u.uWidth, width);
  gl.uniform1f(line.u.uBias, Math.max(.12, cam.dist * .0009));
  gl.uniform1f(line.u.uB, projB);
  gl.uniform4fv(line.u.uClip, clip);
  gl.uniform4fv(line.u.uCol, col);
  gl.disable(gl.CULL_FACE);
  gl.bindVertexArray(vao);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
}
let bed;
function drawBed(px) {
  if (!bed) {
    const thin = [], bold = [];
    for (let v = -110; v <= 110; v += 10) (v === -110 || v === 110 || v === 0 ? bold : thin).push(v, -.06, -110, v, -.06, 110, -110, -.06, v, 110, -.06, v);
    bed = [[lineBuffer(new Float32Array(thin), gl.STATIC_DRAW).vao, thin.length / 6, .16], [lineBuffer(new Float32Array(bold), gl.STATIC_DRAW).vao, bold.length / 6, .45]];
  }
  const keep = clip; clip = [0, 0, 0, 1];
  gl.enable(gl.BLEND);
  gl.depthMask(false);
  for (const [vao, n, a] of bed) drawLines(vao, n, EYE4, [.64, .76, .82, a], px);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  clip = keep;
}

/* ---------- что под курсором ---------- */
let idTex, idDepth, idFbo, idW, idH, hot = null;
const PAD = 9, SIDE = PAD * 2 + 1, px4 = new Uint8Array(SIDE * SIDE * 4);
function idPass() {
  if (!idFbo) { idFbo = gl.createFramebuffer(); idTex = gl.createTexture(); idDepth = gl.createRenderbuffer(); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, idFbo);
  if (idW !== W || idH !== H) {
    idW = W; idH = H;
    gl.bindTexture(gl.TEXTURE_2D, idTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.bindRenderbuffer(gl.RENDERBUFFER, idDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, idTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, idDepth);
  }
  gl.viewport(0, 0, W, H);
  gl.clearColor(0, 0, 0, 0);
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(true);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(idp.p);
  gl.uniformMatrix4fv(idp.u.uVP, false, VP);
  gl.uniform4fv(idp.u.uClip, clip);
  for (const i of scene) {
    gl.uniformMatrix4fv(idp.u.uM, false, modelMat(i));
    gl.uniform1f(idp.u.uId, i.id);
    gl.bindVertexArray(i.g.vao);
    gl.drawArrays(gl.TRIANGLES, 0, i.g.n);
  }
  gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  idStale = false;
}
const cut = p => p[0] * clip[0] + p[1] * clip[1] + p[2] * clip[2] > clip[3] + 1e-3;
function pick(x, y, reach = 8) {
  if (!gl || !VP) return null;
  if (idStale) idPass();
  const X = Math.round(x), Y = Math.round(H - y);
  px4.fill(0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, idFbo);
  gl.readPixels(X - PAD, Y - PAD, SIDE, SIDE, gl.RGBA, gl.UNSIGNED_BYTE, px4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const at = (cx, cy) => {
    if (cx < 0 || cy < 0 || cx >= SIDE || cy >= SIDE) return null;
    const k = (cy * SIDE + cx) * 4;
    return px4[k] ? [px4[k], px4[k + 1] + px4[k + 2] * 256] : null;
  };
  const near = new Map();
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const q = at(i, j); if (q) near.set(q[0] * 65536 + q[1], q); }
  // Ближайшее ребро видимых рядом граней.
  let best = null;
  const seen = new Set();
  for (const [id, f] of near.values()) {
    const i = scene[id - 1];
    for (const eid of i.g.faces[f].edges) {
      const tag = id * 65536 + eid;
      if (seen.has(tag)) continue;
      seen.add(tag);
      const e = i.g.edges[eid];
      if (e.s && e.k === 'line') continue;                                         // мнимая граница скругления
      let a = project(now(i, e.pts[0]));
      for (let k = 1; k < e.pts.length; k++) {
        const b = project(now(i, e.pts[k])), dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
        const s = l ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / l, 0, 1) : 0, qx = a[0] + dx * s, qy = a[1] + dy * s, d = Math.hypot(qx - x, qy - y);
        if (d < reach && (!best || d < best.d)) {
          const cx = Math.round(qx) - X + PAD, cy = Math.round(H - qy) - Y + PAD;
          let ok = false;
          for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const q = at(cx + u, cy + v); if (q && q[0] === id && e.f.includes(q[1])) ok = true; }
          const w = s * a[2] / (b[2] + s * (a[2] - b[2]) || 1);                    // обратно из экрана в пространство
          const p = mix(e.pts[k - 1], e.pts[k], clamp(w, 0, 1));
          if (ok && !cut(now(i, p))) best = { d, i, e, p };
        }
        a = b;
      }
    }
  }
  if (best) {
    for (const v of best.e.len === 0 ? [] : [best.e.pts[0], best.e.pts.at(-1)]) {
      if (best.e.w > 6.28) break;                                                  // у полной окружности концов нет
      const q = project(now(best.i, v));
      if (Math.hypot(q[0] - x, q[1] - y) < reach) best.v = v;
    }
    best.f = best.i.g.faces[best.e.f[0]];
  }
  const c = at(PAD, PAD);
  if (best && (best.d < reach * .75 || !c)) return best;
  if (!c) return null;
  const i = scene[c[0] - 1], f = i.g.faces[c[1]];
  return { i, f, p: hit(i, f, x, y) };
}
function hit(i, f, x, y) {
  const { r, u, d } = axesOf(cam), t = Math.tan(FOV / 2);
  const dir = sub(add(mul(r, (2 * x / W - 1) * t * W / H), mul(u, (1 - 2 * y / H) * t)), d);
  const m = i.m, o = unplace(m, sub(eye, [0, 0, shiftOf(i)])), v = unturn(m, dir);
  let best = Infinity;
  for (let k = 0; k < f.tri.length; k += 3) {
    const a = f.tri[k], e1 = sub(f.tri[k + 1], a), e2 = sub(f.tri[k + 2], a), h = cross(v, e2), q = dot(e1, h);
    if (Math.abs(q) < 1e-12) continue;
    const s = sub(o, a), b = dot(s, h) / q, n = cross(s, e1), c = dot(v, n) / q, w = dot(e2, n) / q;
    if (b > -1e-4 && c > -1e-4 && b + c < 1.0002 && w > 0 && w < best && !cut(now(i, add(o, mul(v, w))))) best = w;
  }
  return best < Infinity ? add(o, mul(v, best)) : f.mid;
}

/* ---------- слова про размеры ---------- */
const FULL = 6.27;
const edgeText = e => e.k === 'line' ? fmt(e.l) : e.k === 'ellipse' ? tr('дуга') + ' ' + fmt(e.l) : e.w > FULL ? 'Ø' + fmt(e.r * 2) : 'R' + fmt(e.r);
function faceText(f) {
  if (f.k === 'plane') return [`${fmt(f.s[0])} × ${fmt(f.s[1])}`, tr('Плоская грань, площадь {0}', f.a < 100 ? fmt(f.a, 1) + ' ' + tr('мм²') : fmt(f.a / 100) + ' ' + tr('см²'))];
  if (f.k === 'cone') return [tr('Фаска {0}°', fmt(f.q * 180 / Math.PI, 1)), tr('Высота {0} мм', fmt(f.h))];
  if (f.w > FULL) return [`Ø${fmt(f.r * 2)}`, f.out ? tr('Столбик, высота {0} мм', fmt(f.h)) : tr('Отверстие, глубина {0} мм', fmt(f.h))];
  return [`R${fmt(f.r)}`, tr(f.out ? 'Скругление наружу, длина {0} мм' : 'Скругление внутрь, длина {0} мм', fmt(f.h))];
}
const hotText = h => h.v && S.ruler ? tr('угол') : h.e ? edgeText(h.e) + (h.e.k === 'circle' && h.e.w <= FULL ? `, ${tr('дуга')} ${fmt(h.e.l)}` : '') : faceText(h.f)[0];

/* ---------- линейка ---------- */
// Всё меряем на собранном устройстве: раздвижка на числа не влияет.
function feature(h) {
  const m = h.i.m, P = v => place(m, v), N = v => turn(m, v);
  if (h.v) return { ...h, t: 'point', a: P(h.v), own: tr('угол') };
  if (h.e) {
    const e = h.e;
    if (e.k === 'line') return { ...h, t: 'line', a: P(h.p), dir: N(norm(sub(e.pts[1], e.pts[0]))), own: tr('Ребро {0} мм', fmt(e.l)) };
    if (e.k === 'circle') return { ...h, t: 'axis', a: P(e.o), dir: N(e.z), own: e.w > FULL ? tr('Окружность Ø{0}', fmt(e.r * 2)) : tr('Дуга R{0}, длина {1} мм', fmt(e.r), fmt(e.l)) };
    return { ...h, t: 'point', a: P(h.p), own: tr('Дуга {0} мм', fmt(e.l)) };
  }
  const f = h.f, [b, s] = faceText(f);
  if (f.k === 'plane') return { ...h, t: 'plane', a: P(h.p), dir: N(f.z), own: tr('Грань {0} мм', b) };
  const c = add(f.o, mul(f.z, dot(sub(f.mid, f.o), f.z)));
  return { ...h, t: 'axis', a: P(c), dir: N(f.z), own: `${b}. ${s}` };
}
function measure(A, B) {
  let a = A.a, b = B.a, name = 'Между точками';
  const kind = [A.t, B.t].sort().join(' '), para = A.dir && B.dir && Math.abs(dot(A.dir, B.dir)) > .99999;
  const angle = () => ({ A, B, a, b, angle: Math.acos(clamp(Math.abs(dot(A.dir, B.dir)), 0, 1)) * 180 / Math.PI, name: 'Угол' });
  const across = (p, q, d) => { const w = sub(q, p); return sub(w, mul(d, dot(w, d))); };           // поперёк направления
  if (kind === 'plane plane') {
    if (!para) return angle();
    b = add(a, mul(A.dir, dot(sub(b, a), A.dir))); name = 'Между гранями';
  } else if (kind === 'axis axis' && para) {
    const w = across(a, b, A.dir);
    if (len(w) > .005) b = add(a, w);
    name = len(w) > .005 ? 'Между осями' : 'Вдоль оси';
  } else if (kind === 'line line') {
    if (!para) return angle();
    b = add(a, across(a, b, A.dir)); name = 'Между рёбрами';
  } else if (kind.includes('plane')) {
    const F = A.t === 'plane' ? A : B, O = F === A ? B : A;
    if (O.t === 'line' && Math.abs(dot(O.dir, F.dir)) > 1e-5) return angle();
    const foot = add(O.a, mul(F.dir, dot(sub(F.a, O.a), F.dir)));
    if (F === A) a = foot; else b = foot;
    name = O.t === 'axis' ? 'От центра до грани' : 'До грани';
  } else if (kind.includes('line')) {
    const L = A.t === 'line' ? A : B, O = L === A ? B : A, foot = sub(O.a, across(L.a, O.a, L.dir));
    if (L === A) a = foot; else b = foot;
    name = O.t === 'axis' ? 'От центра до ребра' : 'До ребра';
  } else if (kind.includes('axis')) name = kind === 'axis axis' ? 'Между центрами' : 'До центра';
  return { A, B, a, b, name, d: len(sub(a, b)) };
}
const partsOf = m => {
  const w = sub(m.b, m.a).map(v => fmt(Math.abs(v)));
  return S.mode === 'bed' ? `X ${w[0]}, Y ${w[2]}, Z ${w[1]}` : tr('ширина {0}, высота {1}, глубина {2}', ...w);
};
function readout() {
  const box = $('#readout'), last = S.measures.at(-1);
  box.hidden = !S.ruler && !S.measures.length;
  if (box.hidden) return;
  let text;
  if (S.first) text = `<span>${S.first.own}<br><small>${tr('Нажмите на вторую грань, ребро или отверстие')}</small></span>`;
  else if (!last) text = `<span>${tr('Нажмите на ребро, грань, угол или отверстие')}</span>`;
  else {
    const note = last.A.i !== last.B.i && apart() ? ', ' + tr('в собранном виде') : '';
    text = `<b>${last.angle != null ? fmt(last.angle, 1) + '°' : fmt(last.d) + mm}</b><span>${tr(last.name)}${note}${last.angle != null ? '' : `<br><small>${partsOf(last)}</small>`}</span>`;
  }
  box.innerHTML = text + (S.first || S.measures.length ? `<button class="btn quiet" id="wipe">${tr('Очистить')}</button>` : '');
  const w = $('#wipe');
  if (w) w.onclick = () => { S.measures = []; S.first = null; readout(); soft(); };
}

/* ---------- подписи и размерные линии поверх модели ---------- */
const pool = [];
let used = 0;
function overlay() {
  const ink = [], boxes = [];
  used = 0;
  const tag = (x, y, text, cls = '', force = false) => {
    const w = text.length * 7.6 + 14, h = 23, r = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
    if (x < -40 || y < -20 || x > W + 40 || y > H + 20) return;
    if (!force && boxes.some(b => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1])) return;
    boxes.push(r);
    const t = pool[used] || (pool[used] = $('#tags').appendChild(document.createElement('div')));
    used++;
    t.hidden = false; t.className = 'tag ' + cls;
    if (t.textContent !== text) t.textContent = text;
    t.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
  };
  const stroke = (pts, col, extra = '') => ink.push(`<polyline fill="none" stroke="${col}" ${extra} points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}"/>`);
  const dim = (a, b, text, col, cls) => {                                          // размерная линия с засечками
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l > 1) {
      const n = [-dy / l * 5, dx / l * 5];
      stroke([a, b], col, 'stroke-width="2"');
      for (const p of [a, b]) stroke([[p[0] - n[0], p[1] - n[1]], [p[0] + n[0], p[1] + n[1]]], col, 'stroke-width="2"');
    }
    const short = l < text.length * 8 + 20;
    tag((a[0] + b[0]) / 2 + (short ? 0 : 0), (a[1] + b[1]) / 2 - (short ? 20 : 0), text, cls, true);
  };
  const NEEDLE = 'var(--needle)', INK = 'var(--measure)';
  if (comparing() && $('#guides').checked) comparisonLines(stroke, tag);

  for (const m of S.measures) {
    if (![m.A, m.B].every(q => scene.includes(q.i))) continue;
    const s = q => [0, 0, shiftOf(q.i)], a = project(add(m.a, s(m.A))), b = project(add(m.b, s(m.B)));
    for (const [q, p] of [[m.A, a], [m.B, b]]) {
      const o = project(add(q.a, s(q)));
      if (Math.hypot(o[0] - p[0], o[1] - p[1]) > 3) stroke([o, p], NEEDLE, 'stroke-width="1.2" stroke-dasharray="4 4"');
    }
    dim(a, b, m.angle != null ? fmt(m.angle, 1) + '°' : fmt(m.d), NEEDLE, 'm');
  }
  if (S.first && scene.includes(S.first.i)) {
    const p = project(add(S.first.a, [0, 0, shiftOf(S.first.i)]));
    ink.push(`<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="var(--paper)" stroke="${NEEDLE}" stroke-width="3"/>`);
  }
  if (S.dims) overall(dim, stroke, INK);
  if (S.face && !S.ruler && scene.includes(S.face.i)) {
    const { i, f } = S.face, away = f.k === 'plane' && dot(turn(i.m, f.z), sub(eye, now(i, f.mid))) < 0;
    if (!away) for (const e of f.edges.map(k => i.g.edges[k]).sort((a, b) => b.l - a.l)) {
      const pts = e.pts, m = e.k === 'line' ? mix(pts[0], pts[1], .5) : pts[pts.length >> 1], w = now(i, m);
      if (cut(w)) continue;
      const p = project(w), a = project(now(i, pts[0])), b = project(now(i, pts.at(-1)));
      if (e.k === 'line' && Math.hypot(a[0] - b[0], a[1] - b[1]) < 16) continue;
      tag(p[0], p[1], edgeText(e));
    }
  }
  if (hot && hot.v && S.ruler) { const p = project(now(hot.i, hot.v)); ink.push(`<circle cx="${p[0]}" cy="${p[1]}" r="6" fill="none" stroke="${NEEDLE}" stroke-width="3"/>`); }
  for (let k = used; k < pool.length; k++) pool[k].hidden = true;
  $('#ink').innerHTML = ink.join('');
}
// Уровни в миллиметрах от верха лицевой панели. В профиль те же уровни
// проецируются на переднее ребро, сверху и снизу сравниваем глубину.
function comparisonLines(stroke, tag) {
  const { left, height, stock, current } = D.compare;
  const { d } = axesOf(cam);
  const [width, , depth] = D.parts.cover.size;
  const point = (sign, x, top, z = 0) => project(add([left + x, height - top, z], mul(separation, sign)));
  const a = point(-1, width / 2, 0, -depth / 2)[0], b = point(1, width / 2, 0, -depth / 2)[0];
  const mid = (a + b) / 2;
  const line = (p, x, color) => stroke([p, [x, p[1]]], color, 'stroke-width="1.2" stroke-dasharray="5 4"');
  const base = 'var(--measure)';
  if (Math.abs(d[1]) > .9999 && Math.abs(Math.sin(cam.yaw)) < .0001) {
    const flip = Math.cos(cam.yaw) < 0;
    if (!stacked) line(point(-1, flip ? 0 : width, 0), point(1, flip ? width : 0, 0)[0], base);
    for (const sign of [-1, 1]) {
      const z = sign < 0 ? D.compare.back : depth;
      const p = point(sign, 0, 0, -z), q = point(sign, width, 0, -z);
      const color = sign < 0 ? 'var(--stock)' : 'var(--vfd)';
      stroke([p, q], color, 'stroke-width="1.6"');
      if (!stacked) line((sign < 0) !== flip ? q : p, sign < 0 ? b : a, color);
      tag((p[0] + q[0]) / 2, p[1], fmt(z) + mm, sign < 0 ? 'original' : 'current');
    }
    return;
  }
  const level = Math.abs(d[1]) < .0001;
  if (!stacked && Math.abs(d[1]) < .95) {
    for (const y of [0, height, height + 12.7]) {
      line(point(-1, width / 2, y, level ? -depth / 2 : 0), point(1, width / 2, y, level ? -depth / 2 : 0)[0], base);
    }
  }
  if (d[2] < -.001) return;
  for (const sign of [-1, 1]) {
    const old = sign < 0, color = old ? 'var(--stock)' : 'var(--vfd)';
    for (const [x, y, w, h] of old ? stock : current) {
      const p = (dx, dy) => point(sign, x + dx, y + dy);
      stroke([p(0,0), p(w,0), p(w,h), p(0,h), p(0,0)], color, 'stroke-width="1.6"');
      if (stacked) continue;
      for (const dy of [0, h]) {
        const edge = p(old ? w : 0, dy);
        const end = point(-sign, old ? current[0][0] : stock[0][0] + stock[0][2], y + dy);
        if (level || (mid - edge[0]) * sign < 0) line(edge, level ? end[0] : mid, color);
        if (Math.abs(d[2]) > .9999 && b - a > 450)
          tag(mid + sign * 33, edge[1], fmt(y + dy), old ? 'original' : 'current');
      }
    }
  }
}

function comparisonPanel(el) {
  const { stock: [clock, middle, lower], current: [face, screen] } = D.compare;
  const bottom = r => r[1] + r[3];
  const range = (r, last = r) => fmt(r[1]) + '–' + fmt(bottom(last));
  const size = r => fmt(r[2]) + ' × ' + fmt(r[3]);
  const table = (label, rows) => `<table class="levels">
    <thead><tr><th>${tr(label)}</th><th class="original">${tr('Родной')}</th><th class="current">${tr('Новый')}</th></tr></thead>
    <tbody>${rows.map(([name, old, value]) => `<tr><th>${tr(name)}</th><td>${old}</td><td>${value}</td></tr>`).join('')}</tbody></table>`;
  el.innerHTML = `<h2>${tr('Сравнение корпусов')}</h2>
    <p class="muted">${tr('Масштаб общий. Отсчёт от верхнего края корпуса без язычка.')}</p>
    ${table('От верха, мм', [
      ['Окно часов', '≈' + range(clock), range(face)],
      ['Нижняя зона', range(middle, lower), range(screen)]
    ])}
    ${table('Размеры, мм', [
      ['Окно часов', '≈' + size(clock), size(face)],
      ['Нижняя зона', fmt(middle[2]) + ' × ' + fmt(bottom(lower) - middle[1]), size(screen)],
      ['До задней стенки', D.compare.back, fmt(D.parts.cover.size[2])]
    ])}
    <p>${tr('На месте двух глухих углублений и перемычки теперь одно окно экрана.')}</p>
    <p class="muted">${tr('Линии идут по внутренним краям углублений. Наружный уступ часов принят за 11–27 мм от верха.')}</p>
    <p class="muted">${tr('Родной корпус восстановлен по замерам и фото. Погрешность окна часов около 1–2 мм. Новый корпус взят из STEP.')}</p>`;
}

function overall(dim, stroke, col) {
  const mine = S.mode !== 'bed' && S.sel ? scene.filter(i => S.face && S.face.i.pid === S.sel ? i === S.face.i : i.pid === S.sel).slice(0, 1) : scene;
  if (!mine.length) return;
  const [lo, hi] = boxOf(corners(mine)), real = boxOf(corners(mine, false)), size = sub(real[1], real[0]);
  const { d } = axesOf(cam), g = 7;
  const x = d[0] > 0 ? 1 : 0, z = d[2] > 0 ? 1 : 0, B = [lo, hi], zn = B[z][2], xs = B[x][0], xo = B[1 - x][0];
  const y = lo[1] - g, xf = xo + (x ? -g : g), xd = xs + (x ? g : -g);
  const draw = (a, b, n, ea, eb) => {
    const p = project(a), q = project(b);
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 14) return;
    stroke([project(ea), p], col, 'opacity=".45"'); stroke([project(eb), q], col, 'opacity=".45"');
    dim(p, q, n, col, 'd');
  };
  draw([lo[0], y, zn], [hi[0], y, zn], fmt(size[0]), [lo[0], lo[1], zn], [hi[0], lo[1], zn]);
  draw([xf, lo[1], zn], [xf, hi[1], zn], fmt(size[1]), [xo, lo[1], zn], [xo, hi[1], zn]);
  const far = apart() && mine.length > 1;
  draw([xd, lo[1], lo[2]], [xd, lo[1], hi[2]], fmt(size[2]) + (far ? ' ' + tr('в сборе') : ''), [xs, lo[1], lo[2]], [xs, lo[1], hi[2]]);
}

/* ---------- мышь, пальцы, клавиши ---------- */
const down = new Map();
let moved = 0, lastTouch = false, tipAt = [0, 0], hoverQueued = false;
const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const pan = (dx, dy) => {
  const { r, u } = axesOf(cam), k = 2 * Math.tan(FOV / 2) * cam.dist / H;
  cam.at = add(cam.at, add(mul(r, -dx * k), mul(u, dy * k)));
  cam.auto = false;
};
function zoom(f, x, y) {
  const d = clamp(cam.dist * f, 12, 8000);
  f = d / cam.dist;
  const { r, u } = axesOf(cam), k = 2 * Math.tan(FOV / 2) * cam.dist / H * (1 - f);
  cam.at = add(cam.at, add(mul(r, (x - W / 2) * k), mul(u, (H / 2 - y) * k)));
  cam.dist = d; cam.auto = false; anim = null;
  dirty();
}
// События пальцев приходят по очереди. Сравниваем обе точки разом перед кадром.
let pair = null;
function fingers() {
  const [a, b] = down.values();
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, span: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) };
}
function movePair() {
  const next = fingers();
  if (next.x !== pair.x || next.y !== pair.y) pan(next.x - pair.x, next.y - pair.y);
  // Не менять масштаб из-за дрожания пальцев при сдвиге.
  if (Math.abs(next.span - pair.span) >= 3) zoom(pair.span / next.span, next.x, next.y);
  else next.span = pair.span;
  pair = next;
}
cv.addEventListener('pointerdown', e => {
  if (down.size >= 2) return;
  cv.setPointerCapture(e.pointerId);
  down.set(e.pointerId, local(e));
  if (down.size === 1) moved = 0;
  else { pair = fingers(); moved = 99; }
  lastTouch = e.pointerType === 'touch';
  anim = null; setHot(null);
});
cv.addEventListener('pointermove', e => {
  const p = local(e), old = down.get(e.pointerId);
  if (!old) { if (e.pointerType !== 'touch') hover(p); return; }
  const dx = p[0] - old[0], dy = p[1] - old[1];
  if (down.size === 1) {
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 4) {
      cv.classList.add('drag');
      if (e.buttons & 6 || e.shiftKey) pan(dx, dy);
      else { cam.yaw -= dx * .0075; cam.pitch = clamp(cam.pitch + dy * .0075, -1.5707, 1.5707); }
      dirty();
    }
  } else dirty();
  down.set(e.pointerId, p);
});
const up = e => {
  if (pair && down.has(e.pointerId)) { movePair(); pair = null; }
  const had = down.delete(e.pointerId);
  cv.classList.remove('drag');
  if (had && e.type === 'pointerup' && moved <= 4 && !down.size && e.button === 0) click(local(e));
};
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => setHot(null));
cv.addEventListener('contextmenu', e => e.preventDefault());
// Трекпад: прокрутка двигает модель, pinch приходит как Ctrl+wheel или GestureEvent.
let gestureScale = null;
cv.addEventListener('wheel', e => {
  e.preventDefault();
  if (gestureScale !== null || pair) return;
  if (e.ctrlKey || e.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) {
    zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * (e.ctrlKey ? .01 : .0022)), ...local(e));
  } else {
    anim = null;
    pan(-e.deltaX, -e.deltaY);
    dirty();
  }
  setHot(null);
}, { passive: false });
cv.addEventListener('gesturestart', e => {
  e.preventDefault();
  if (!down.size) { gestureScale = e.scale || 1; anim = null; setHot(null); }
}, { passive: false });
cv.addEventListener('gesturechange', e => {
  e.preventDefault();
  if (gestureScale === null || down.size || !(e.scale > 0)) return;
  zoom(gestureScale / e.scale, ...local(e));
  gestureScale = e.scale;
}, { passive: false });
cv.addEventListener('gestureend', () => { gestureScale = null; });
cv.addEventListener('dblclick', () => fly({}));
cv.addEventListener('keydown', e => {
  const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] }[e.key];
  if (k) { cam.yaw += k[0]; cam.pitch = clamp(cam.pitch + k[1], -1.5707, 1.5707); dirty(); }
  else if (e.key === '+' || e.key === '=') zoom(.88, W / 2, H / 2);
  else if (e.key === '-') zoom(1.14, W / 2, H / 2);
  else return;
  e.preventDefault();
});
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (S.first) S.first = null; else if (S.measures.length) S.measures.pop(); else if (S.ruler) S.ruler = false; else select(null);
  sync();
});
function hover(p) {
  if (demo || comparing()) return;
  tipAt = p;
  if (hoverQueued) return;
  hoverQueued = true;
  requestAnimationFrame(() => { hoverQueued = false; if (!down.size && !anim && !comparing()) setHot(pick(...tipAt)); });
}
function setHot(h) {
  const same = h && hot && h.i === hot.i && h.e === hot.e && h.f === hot.f && h.v === hot.v;
  const tip = $('#tip');
  tip.hidden = !h;
  if (h) {
    tip.textContent = hotText(h) + (h.v && S.ruler ? '' : mm);
    const right = tipAt[0] > W - 150;
    tip.style.transform = `translate(${tipAt[0] + (right ? -14 : 16)}px,${tipAt[1] + 18}px)${right ? ' translateX(-100%)' : ''}`;
  }
  if (same || (!h && !hot)) return;
  hot = h; soft();
}
function click(p) {
  if (comparing()) return;
  const h = pick(...p, lastTouch ? 9 : 8);
  if (S.ruler) {
    if (!h) return;
    const f = feature(h);
    if (S.first) { S.measures.push(measure(S.first, f)); S.first = null; } else S.first = f;
    readout(); soft();
    return;
  }
  if (!h) { select(null); return; }
  S.face = { i: h.i, f: h.f };
  if (h.e) {                                                                       // у ребра две грани: берём ту, что смотрит на нас
    const seen = h.e.f.map(k => h.i.g.faces[k]).sort((a, b) => facing(h.i, b) - facing(h.i, a));
    S.face.f = seen[0];
  }
  S.sel = h.i.pid;
  sync();
}
const facing = (i, f) => f.k === 'plane' ? dot(turn(i.m, f.z), norm(sub(eye, now(i, f.mid)))) : .3;
function select(pid) { S.sel = S.mode === 'bed' ? S.sel : pid; S.face = null; sync(); }

/* ---------- панель ---------- */
const GROUPS = [['print', 'Печатаются'], ['other', 'Внутри'], ['fix', 'Крепёж']];
const link = (f, text) => `<a class="btn quiet" href="files/${f.name}" download>${text} · ${kb(f.size)}</a>`;
function panel() {
  const el = $('#panel');
  if (comparing()) return comparisonPanel(el);
  if (S.sel) return detail(el, S.sel);
  const count = {};
  D.inst.forEach(i => { count[i.p] = (count[i.p] || 0) + 1; });
  el.innerHTML = `
    <div class="kit"><h2>${tr('Файлы для печати')}</h2>
      <p>${tr('Лицо, рамка и крышка: STL и STEP, параметры печати внутри.')}</p>
      <a class="btn" href="files/${D.kit}" download>${tr('Скачать всё, ZIP')} · ${kb(D.kitSize)}</a>
      <p class="warn">${tr('Черновик: корпус ещё не печатали и не примеряли. Крышку на чистовую пока не печатать.')}</p></div>
    ${GROUPS.map(([g, name]) => `<h3>${tr(name)}</h3><ul class="parts">${Object.keys(count).filter(p => partsText[D.parts[p].key].group === g).map(p => `
      <li class="${S.hidden.has(p) ? 'off' : ''}"><button class="name" data-pid="${p}"><i style="background:${D.parts[p].colour}"></i>${titleOf(p)}${count[p] > 1 ? `<span class="qty">${count[p]} ${tr('шт.')}</span>` : ''}</button>
      ${S.mode === 'asm' ? `<button class="eye" data-eye="${p}" aria-label="${tr(S.hidden.has(p) ? 'Показать' : 'Скрыть')}: ${titleOf(p)}">${tr(S.hidden.has(p) ? 'Показать' : 'Скрыть')}</button>` : ''}</li>`).join('')}</ul>`).join('')}
    ${S.hidden.size ? `<div class="acts"><button class="btn quiet" id="all">${tr('Показать все детали')}</button></div>` : ''}
    <h3>${tr('Управление')}</h3>
    <p class="muted">${tr('Нажмите на деталь или грань, чтобы увидеть размеры её рёбер. Тяните одним пальцем, чтобы вращать модель, двумя или правой кнопкой мыши — чтобы сдвинуть. Для масштаба сведите или разведите пальцы либо нажмите + или −. Двойное нажатие возвращает вид.')}</p>
    <p class="muted">${tr('Модель от {0}, размеры в мм.', D.date.split('-').reverse().join('.'))} <a href="https://github.com/thebrodyaga/jeep-vfd">${tr('Проект на GitHub')}</a>.</p>`;
  wire(el);
}
function wire(el) {
  el.querySelectorAll('[data-pid]').forEach(b => { b.onclick = () => { S.hidden.delete(b.dataset.pid); S.face = null; S.sel = b.dataset.pid; sync(true); }; });
  el.querySelectorAll('[data-eye]').forEach(b => { b.onclick = () => { const p = b.dataset.eye; S.hidden.has(p) ? S.hidden.delete(p) : S.hidden.add(p); sync(true); }; });
  const all = $('#all');
  if (all) all.onclick = () => { S.hidden.clear(); sync(true); };
}
function detail(el, pid) {
  const p = D.parts[pid], t = partsText[p.key], q = p.print, row = (a, b, n) => `<div><dt>${tr(a)}</dt><dd class="${n ? 'n' : ''}">${b}</dd></div>`;
  const ids = [...new Set(D.inst.map(i => i.p))], alone = ids.every(i => i === pid || S.hidden.has(i));
  const f = S.face && S.face.i.pid === pid && faceText(S.face.f);
  el.innerHTML = `
    ${S.mode === 'bed' ? '' : `<button class="back" id="back">← ${tr('Все детали')}</button>`}
    <h2>${titleOf(pid)}</h2><p>${t.about}</p>${t.warn ? `<p class="warn">${t.warn}</p>` : ''}
    ${f ? `<div class="facebox"><b>${f[0]}${mm}</b>${f[1]}${S.face.f.i ? `<br>${tr('Вырезы')}: ${S.face.f.i.map(s => s.map(v => fmt(v)).join(' × ')).join(', ')}${mm}` : ''}</div>` : ''}
    <div class="acts">
      ${q ? `<button class="btn" id="tobed">${tr(S.mode === 'bed' ? 'Вернуть в сборку' : 'Показать на столе')}</button>` : ''}
      ${p.key === 'board' ? `<a class="btn" href="board/index.html?lang=${lang}">${tr('Открыть плату и схему')}</a>` : ''}
      ${S.mode !== 'bed' ? `<button class="btn quiet" id="alone">${tr(alone ? 'Показать остальные' : 'Скрыть остальные')}</button>` : ''}
    </div>
    ${q ? `<h3>${tr('Скачать')}</h3><div class="acts" style="margin-top:4px">${link(q.files[0], 'STL')}${link(q.files[1], 'STEP')}</div>
    <h3>${tr('Для печати')}</h3><dl>
      ${row('На столе', `${q.size.join(' × ')}${mm}`, 1)}${row('Объём', `${q.volume} ${tr('см³')}`, 1)}
      ${row('Масса', tr('~{0} г ASA при сплошной печати', fmt(q.mass, 0)))}
      ${row('Пятно', `${q.bed} ${tr('см²')}`, 1)}${row('Круче 45°', q.steep > .2 ? tr('{0} см² вместе с мостами. На модели красным, видно снизу', q.steep) : tr('почти нет'))}
      ${row('Материал', tr('ASA. Не PLA: в салоне жарко'))}${t.rows.map(r => row(...r)).join('')}</dl>`
    : `<dl>${row('Размер', `${p.size.map(v => fmt(v, 1)).join(' × ')}${mm}`, 1)}</dl>`}`;
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  on('#back', () => select(null));
  on('#tobed', () => setMode(S.mode === 'bed' ? 'asm' : 'bed'));
  on('#alone', () => { S.hidden = new Set(alone ? [] : ids.filter(i => i !== pid)); sync(true); });
}

/* ---------- кнопки ---------- */
const press = (sel, test) => document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', test(b)));
function explodeUI() {
  const slider = $('#explode'), button = $('#play'), value = Math.round(S.t * 1000);
  const label = tr((anim ? anim.end.t : S.t) > .5 ? 'Собрать' : 'Раздвинуть');
  if (slider.valueAsNumber !== value) slider.value = value;
  if (button.textContent !== label) button.textContent = label;
}
let wasScene = '';
function sync(refit) {
  const bedMode = S.mode === 'bed', sig = [S.mode, bedMode ? bedPart() : [...S.hidden].sort()].join();
  if (sig !== wasScene) {
    const keep = S.face && [S.face.i.pid, S.face.f.id, scene.filter(i => i.pid === S.face.i.pid).indexOf(S.face.i)];
    wasScene = sig; hot = null; rebuild();
    if (keep) { const i = scene.filter(q => q.pid === keep[0])[keep[2]]; S.face = i ? { i, f: i.g.faces[keep[1]] } : null; }
    // Замеры живут, пока видны обе детали.
    S.measures = S.measures.map(m => ({ ...m, A: relink(m.A), B: relink(m.B) })).filter(m => m.A.i && m.B.i);
    if (S.first) { S.first = relink(S.first); if (!S.first.i) S.first = null; }
    if (refit) fly({});
  }
  press('#modes button', b => b.dataset.mode === S.mode);
  press('#bedparts button', b => D.parts[bedPart()].key === b.dataset.key);
  press('#axes button', b => +b.dataset.axis === S.clip.axis);
  $('#bedparts').hidden = $('#overbox').hidden = !bedMode;
  $('#explodebox').hidden = S.mode !== 'asm';
  $('#comparison').hidden = !comparing();
  $('.tools').hidden = comparing();
  $('#clipbox').hidden = !S.clip.on;
  $('#ruler').setAttribute('aria-pressed', S.ruler);
  $('#dims').setAttribute('aria-pressed', S.dims);
  $('#cut').setAttribute('aria-pressed', S.clip.on);
  cv.classList.toggle('pick', S.ruler);
  explodeUI(); clipUI(); readout(); panel(); soft();
  const h = [S.sel && D.parts[S.sel].key, S.mode !== 'asm' && S.mode].filter(Boolean).join(',');
  try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch { /* с диска нельзя, и не нужно */ }
}
const relink = q => ({ ...q, i: scene.find(i => i.pid === q.i.pid && i.m.every((v, k) => v === q.i.m[k])) });
function clipUI() {
  if (!S.clip.on || !scene.length) return;
  const [lo, hi] = boxOf(corners(scene)), a = S.clip.axis;
  $('#clipmm').textContent = fmt((hi[a] - lo[a]) * (a === 2 && S.mode !== 'bed' ? 1 - S.clip.k : S.clip.k), 1) + mm;
}
const LOOK = { asm: { yaw: .62, pitch: .34 }, bed: { yaw: .55, pitch: .5 }, compare: { yaw: 0, pitch: 0 } };
function setMode(m) {
  if (m === S.mode) return;
  setHot(null);
  anim = null;
  S.mode = m; S.face = null; S.first = null; S.measures = []; S.clip.on = false;
  if (comparing()) { S.sel = null; S.ruler = S.dims = false; }
  if (m === 'bed') S.sel = bedPart();
  sync();
  fly(LOOK[m], 1);
}
const VIEWS = [['Спереди', 0, 0], ['Сзади', Math.PI, 0], ['Сбоку', Math.PI / 2, 0], ['Сверху', 0, Math.PI / 2], ['Снизу', 0, -Math.PI / 2], ['3D', .62, .34]];
$('#views').innerHTML = VIEWS.map((v, i) => `<button data-i="${i}">${tr(v[0])}</button>`).join('');
$('#views').onclick = e => { const v = VIEWS[e.target.dataset.i]; if (v) fly({ yaw: v[1], pitch: v[2] }); };
$('#modes').onclick = e => e.target.dataset.mode && setMode(e.target.dataset.mode);
$('#bedparts').innerHTML = [['face', 'Лицо'], ['frame', 'Рамка'], ['cover', 'Крышка']].map(([k, t]) => `<button data-key="${k}">${tr(t)}</button>`).join('');
$('#bedparts').onclick = e => { const k = e.target.dataset.key; if (k) { S.sel = k; S.face = null; sync(true); } };
$('#explode').oninput = e => {
  anim = null; S.t = e.target.value / 1000;
  if (cam.auto) Object.assign(cam, fitted(cam));
  explodeUI(); clipUI(); readout(); dirty();
};
$('#play').onclick = () => { const t = (anim ? anim.end.t : S.t) > .5 ? 0 : 1; fly({ t }, 1100); explodeUI(); };
const settle = () => { sync(); if (cam.auto) fly({}, 250); };                       // подсказки занимают место снизу
$('#ruler').onclick = () => { S.ruler = !S.ruler; S.first = null; if (!S.ruler) S.measures = []; settle(); };
$('#dims').onclick = () => { S.dims = !S.dims; settle(); };
$('#cut').onclick = () => { S.clip.on = !S.clip.on; settle(); dirty(); };
$('#axes').onclick = e => { if (e.target.dataset.axis) { S.clip.axis = +e.target.dataset.axis; sync(); dirty(); } };
$('#clip').oninput = e => { S.clip.k = e.target.value / 1000; clipUI(); dirty(); };
$('#over').onchange = e => { S.over = e.target.checked; soft(); };
$('#guides').onchange = soft;
$('#stack').onclick = e => {
  stacked = !stacked;
  e.currentTarget.setAttribute('aria-pressed', stacked);
  cam.auto = true;
  dirty();
};

/* ---------- запуск ---------- */
const hash = location.hash.slice(1).split(',');
const linked = hash.find(k => partsText[k]);
if (linked) S.sel = linked;
if (hash.includes('bed')) { S.mode = 'bed'; S.sel = bedPart(); }
if (hash.includes('compare')) { S.mode = 'compare'; S.sel = null; }
Object.assign(cam, LOOK[S.mode]);
if (gl && !calm && S.mode === 'asm' && !S.sel) demo = { time: 600, last: null };
if (!demo) root.remove('intro');
if (root.contains('intro')) {
  // Кнопки появляются только после отпускания: иначе то же касание нажмёт то, что оказалось под пальцем.
  const enter = $('#enter');
  let from = [0, 0];
  const leave = () => {
    if (!root.contains('intro')) return;
    const a = stage.getBoundingClientRect();
    demo = null;
    root.replace('intro', 'entered');
    const b = stage.getBoundingClientRect(), { r, u } = axesOf(cam), k = 2 * Math.tan(FOV / 2) * cam.dist / a.height;
    // Модель остаётся на том же месте экрана и оттуда плавно встаёт между кнопками.
    cam.at = add(cam.at, add(mul(r, (b.left + b.width / 2 - a.left - a.width / 2) * k), mul(u, (a.top + a.height / 2 - b.top - b.height / 2) * k)));
    cam.dist *= b.height / a.height;
    resize();
    fly({}, 700);
  };
  enter.onpointerdown = e => { from = [e.clientX, e.clientY]; };
  enter.onpointerup = e => { if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 20) leave(); };
  enter.onclick = leave;
} else if (demo) {
  // Остановить до обработчика действия, оставив камеру и раздвижку на текущем кадре.
  const events = new AbortController();
  const stop = () => { demo = null; events.abort(); };
  for (const type of ['pointerdown', 'wheel', 'gesturestart', 'keydown', 'click', 'input']) {
    window.addEventListener(type, stop, { capture: true, passive: true, signal: events.signal });
  }
}
function resize() {
  W = stage.clientWidth; H = stage.clientHeight;
  $('#ink').setAttribute('viewBox', `0 0 ${W} ${H}`);
  dirty();
}
new ResizeObserver(() => {
  const w = stage.clientWidth, h = stage.clientHeight, first = W === 1;
  if (!w || !h || (w === W && h === H)) return;
  resize();
  if (first || cam.auto) Object.assign(cam, fitted(cam));
}).observe(stage);
sync();
})();
