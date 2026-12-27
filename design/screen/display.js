'use strict';
// «Стекло»: превращает кадры из точек в пиксели экрана. Точка с зазором, погашенные точки, свечение, сетка, строки.
{
const V = window.VFD, { clamp, MAIN, FAR } = V;
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map(x => (x + .5) / 64);

// яркость каждого пикселя внутри точки
const masks = {};
function dotMask(cell, cellH, shape) {
  const key = cell + '/' + cellH + shape;
  if (masks[key]) return masks[key];
  const m = new Float32Array(cell * cellH);
  for (let y = 0; y < cellH; y++) for (let x = 0; x < cell; x++) {
    let a = 1;
    if (shape !== 'full' && cell > 1) {
      if (cell === 2) a = x === 1 || y === 1 ? .35 : 1;
      else if (shape === 'square') a = x === cell - 1 || y === cellH - 1 ? .04 : 1;
      else { const r = (cell - .6) / 2, d = Math.hypot(x + .5 - cell / 2, (y + .5 - cellH / 2) * cell / cellH); a = clamp(r - d + .5, .03, 1); }
    }
    m[y * cell + x] = a;
  }
  return masks[key] = m;
}

class Display {
  constructor(canvas) { this.cv = canvas; this.ctx = canvas.getContext('2d', { alpha: false }); }
  size(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h; this.cv.width = w; this.cv.height = h;
    this.img = this.ctx.createImageData(w, h); this.px = new Uint32Array(this.img.data.buffer);
    this.bw = Math.ceil(w / 4); this.bh = Math.ceil(h / 4);
    const n = this.bw * this.bh; this.g = [0, 1, 2].map(() => new Float32Array(n)); this.b = [0, 1, 2].map(() => new Float32Array(n)); this.t = new Float32Array(n);
    this.postKey = '';
  }
  // сетка лампы, строки и виньетка сводятся в один множитель на пиксель
  post(o) {
    const key = [this.w, this.h, o.mesh, o.scan, o.vig].join();
    if (key === this.postKey) return this.pm;
    this.postKey = key;
    const { w, h } = this, m = this.pm = new Float32Array(w * h).fill(1);
    if (o.mesh === 'grid') for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (x % 6 === 0 || y % 6 === 0) m[y * w + x] *= .66; }
    if (o.mesh === 'diag') for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if ((x + y) % 7 === 0 || (x - y + 7000) % 7 === 0) m[y * w + x] *= .66; }
    if (o.mesh === 'honey') {
      const R = 6, hw = R * .866;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        // расстояние до границы соты: два ближайших центра
        let d1 = 1e9, d2 = 1e9; const r0 = Math.floor(y / (R * 1.5));
        for (let r = r0 - 1; r <= r0 + 2; r++) { const ox = r & 1 ? hw : 0, k0 = Math.round((x - ox) / (2 * hw)); for (let k = k0 - 1; k <= k0 + 1; k++) { const d = Math.hypot(x - ox - k * 2 * hw, y - r * R * 1.5); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } }
        if (d2 - d1 < 1.1) m[y * w + x] *= .62;
      }
    }
    if (o.scan) for (let y = 0; y < h; y++) if (y % 3 === 2) for (let x = 0; x < w; x++) m[y * w + x] *= 1 - .55 * o.scan;
    if (o.vig) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x / w - .5, y / h - .5) * 1.42; m[y * w + x] *= 1 - o.vig * d * d; }
    return m;
  }
  // полупрозрачная подложка шапки и подвала: a — плотность у края экрана, b — у внутренней границы
  plate(R, P, mix) {
    const { w } = this, bg = P.rgb[0], c = R.light ? P.rgb[MAIN] : bg.map((q, i) => q + (P.rgb[FAR][i] - q) * .1);
    for (let y = 0; y < R.h; y++) { const f = y / R.h, a = R.a + (R.b - R.a) * f * f, i0 = (R.top ? y : this.h - 1 - y) * w; for (let x = 0; x < w; x++) mix(i0 + x, c, a); }
    for (let y = R.h; y < R.h + R.line; y++) { const i0 = (R.top ? y : this.h - 1 - y) * w; for (let x = 0; x < w; x++) mix(i0 + x, P.rgb[FAR], R.edge); }
  }
  // надпись поверх картинки: где точка не горит, видно сцену. ink — тёмным по светлой подложке
  over(R, P, mix) {
    const { w, h } = this, { buf, cell } = R, ch = R.cellH || cell, M = dotMask(cell, ch, R.ink ? 'full' : R.shape);
    for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) {
      const i = y * buf.w + x; let v = Math.min(1, buf.v[i]); if (v <= .004) continue; if (P.lcd) v = Math.sqrt(v) * .94;
      const c = R.ink ? P.rgb[0] : P.rgb[buf.c[i]], X = R.x + x * cell, Y = R.y + y * ch;
      for (let yy = 0; yy < ch && Y + yy < h; yy++) for (let xx = 0; xx < cell && X + xx < w; xx++) mix((Y + yy) * w + X + xx, c, v * M[yy * cell + xx]);
    }
  }
  /** regions: [{buf, x, y, cell, cellH?, shape, tone}] */
  render(regions, o) {
    const { w, h, px } = this, P = V.PAL[o.pal], bg = P.rgb[0];
    const pack = (r, g, b) => 0xff000000 | (b << 16) | (g << 8) | r;
    px.fill(pack(...bg));
    const gh = P.ghostRgb, gk = o.ghost;
    const mix = (i, c, a) => { const p = px[i], r = p & 255, g = (p >> 8) & 255, b = (p >> 16) & 255; px[i] = pack(r + (c[0] - r) * a | 0, g + (c[1] - g) * a | 0, b + (c[2] - b) * a | 0); };
    for (const R of regions) {
      if (R.plate) { this.plate(R, P, mix); continue; }
      if (R.over) { if (!R.ink) this.over(R, P, mix); continue; }
      const { buf, cell } = R, ch = R.cellH || cell, W = buf.w, H = buf.h, M = dotMask(cell, ch, R.shape), tone = R.tone, bits = tone === 'bit' ? 1 : tone === 'four' ? 3 : 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; let v = buf.v[i];
        if (v > 1) v = 1; else if (P.lcd && v > 0) v = Math.sqrt(v) * .94;
        if (bits && v > 0 && v < 1) { const d = BAYER[(y & 7) * 8 + (x & 7)]; v = v < .05 ? 0 : Math.floor(v * bits + d) / bits; if (v > 1) v = 1; }
        if (o.jitter && v > 0) v *= 1 - o.jitter * .3 * V.hash2(x + 7, y + 13);
        let r, g, b;
        if (v > .004) {
          const c = P.rgb[buf.c[i]]; let gv = 0;
          if (gk && R.ghost) gv = gk * (1 - v);
          r = bg[0] + (c[0] - bg[0]) * v + (gh[0] - bg[0]) * gv; g = bg[1] + (c[1] - bg[1]) * v + (gh[1] - bg[1]) * gv; b = bg[2] + (c[2] - bg[2]) * v + (gh[2] - bg[2]) * gv;
        } else {
          const k = R.ghost ? gk : 0; let sh = 0;
          if (P.lcd && x && y && buf.v[i - W - 1] > .5) sh = .1; // тень точек на подложке ЖК
          if (!k && !sh) continue;
          r = (bg[0] + (gh[0] - bg[0]) * k) * (1 - sh); g = (bg[1] + (gh[1] - bg[1]) * k) * (1 - sh); b = (bg[2] + (gh[2] - bg[2]) * k) * (1 - sh);
        }
        const X = R.x + x * cell, Y = R.y + y * ch;
        if (cell === 1) { if (Y < h && X < w) px[Y * w + X] = pack(r | 0, g | 0, b | 0); continue; }
        for (let yy = 0; yy < ch; yy++) { const Yy = Y + yy; if (Yy >= h) break; for (let xx = 0; xx < cell; xx++) { const Xx = X + xx; if (Xx >= w) break; const a = M[yy * cell + xx]; px[Yy * w + Xx] = pack(bg[0] + (r - bg[0]) * a | 0, bg[1] + (g - bg[1]) * a | 0, bg[2] + (b - bg[2]) * a | 0); } }
      }
    }
    const glow = P.lcd ? 0 : o.glow, bloom = P.lcd ? 0 : o.bloom, post = this.post(o), hasPost = o.mesh !== 'none' || o.scan || o.vig, br = o.bright;
    if (glow || bloom) this.blur(glow, bloom, bg);
    if (glow || bloom || hasPost || br !== 1) {
      const { bw, bh, g } = this, lcd = P.lcd;
      for (let y = 0; y < h; y++) {
        const fy = clamp((y - 1.5) / 4, 0, bh - 1.001), y0 = fy | 0, ty = fy - y0, row = y0 * bw, r2 = Math.min(bh - 1, y0 + 1) * bw;
        for (let x = 0; x < w; x++) {
          const i = y * w + x, p = px[i], k = (hasPost ? lcd ? 1 - (1 - post[i]) * .3 : post[i] : 1) * br;
          let r = p & 255, gg = (p >> 8) & 255, b = (p >> 16) & 255;
          if (glow || bloom) {
            const fx = clamp((x - 1.5) / 4, 0, bw - 1.001), x0 = fx | 0, tx = fx - x0, a = (1 - tx) * (1 - ty), c = tx * (1 - ty), d = (1 - tx) * ty, e = tx * ty, i0 = row + x0, i1 = r2 + x0;
            // сложение «экраном»: ореол не выжигает и без того яркое
            r += (g[0][i0] * a + g[0][i0 + 1] * c + g[0][i1] * d + g[0][i1 + 1] * e) * (1 - r / 270);
            gg += (g[1][i0] * a + g[1][i0 + 1] * c + g[1][i1] * d + g[1][i1 + 1] * e) * (1 - gg / 270);
            b += (g[2][i0] * a + g[2][i0 + 1] * c + g[2][i1] * d + g[2][i1 + 1] * e) * (1 - b / 270);
          }
          r *= k; gg *= k; b *= k;
          px[i] = pack(r > 255 ? 255 : r | 0, gg > 255 ? 255 : gg | 0, b > 255 ? 255 : b | 0);
        }
      }
    }
    for (const R of regions) if (R.ink) this.over(R, P, mix); // тёмное по светлому — после свечения, иначе ореол его выбелит
    this.ctx.putImageData(this.img, 0, 0);
  }
  blur(glow, bloom, bg) {
    const { w, h, bw, bh, px, g, b, t } = this;
    for (let c = 0; c < 3; c++) g[c].fill(0);
    for (let y = 0; y < h; y++) { const r = (y >> 2) * bw; for (let x = 0; x < w; x++) { const p = px[y * w + x], i = r + (x >> 2); g[0][i] += p & 255; g[1][i] += (p >> 8) & 255; g[2][i] += (p >> 16) & 255; } }
    const box = (src, r) => {
      const n = 1 / (2 * r + 1);
      for (let y = 0; y < bh; y++) { let s = 0; const o = y * bw; for (let x = -r; x < bw; x++) { if (x + r < bw) s += src[o + x + r]; if (x - r - 1 >= 0) s -= src[o + x - r - 1]; if (x >= 0) t[o + x] = s * n; } }
      for (let x = 0; x < bw; x++) { let s = 0; for (let y = -r; y < bh; y++) { if (y + r < bh) s += t[(y + r) * bw + x]; if (y - r - 1 >= 0) s -= t[(y - r - 1) * bw + x]; if (y >= 0) src[y * bw + x] = s * n; } }
    };
    for (let c = 0; c < 3; c++) {
      const G = g[c], B = b[c];
      for (let i = 0; i < G.length; i++) { G[i] = Math.max(0, G[i] / 16 - bg[c]); }
      box(G, 1); B.set(G); if (bloom) { box(B, 5); box(B, 6); }
      for (let i = 0; i < G.length; i++) G[i] = G[i] * glow * .7 + B[i] * bloom * 1.5;
    }
  }
}
V.Display = Display;
}
