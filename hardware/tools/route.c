// Трассировщик для pcb_main.py: два сигнальных слоя, переходы, цепи со сплошным слоем внутри платы.
// Договорной способ (PathFinder): дорожки сначала могут пересекаться, потом место с каждым кругом дорожает, пока спорных мест не останется.
// Собирает и запускает его сам pcb_main.py. Вход и выход — текст, мм.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define MC 4
#define MN 256
typedef struct { int net, lay, smd; double x0, y0, x1, y1, hw, hh, rad; } Obj;
typedef struct { int lay; double x, y; } Term;
typedef struct { int l, a, b; } Seg;                       // отрезок между клетками
typedef struct { int id, cls, plane, nt; Term *t; int ns, nv, nc, bad; Seg s[2000]; int v[400]; int *c; int *paint[MC * 2 + 1]; int np[MC * 2 + 1]; } Net;
static double G, clr, viaD, W[MC]; static int NX, NY, nc, no, nn, nk, nz;
static Obj O[4000]; static Net *T[MN]; static struct { int lay; double x0, y0, x1, y1; } K[200]; static struct { int net; double x0, y0, x1, y1; } Z[200];
static short *own[MC][2], *ownv; static unsigned short *cnt[MC * 2 + 1]; static float *hist[2]; static int *stamp, stampn;
static unsigned char *zone[MN], *noVia;
static int X(double x) { return (int)floor(x / G + .5); }
typedef void (*Fn)(int, void *);
static void paint(double x0, double y0, double x1, double y1, double hw, double hh, double r, Fn f, void *p) {
  double dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy; int a = X(fmin(x0, x1) - hw - r) - 1, b = X(fmax(x0, x1) + hw + r) + 1, c = X(fmin(y0, y1) - hh - r) - 1, d = X(fmax(y0, y1) + hh + r) + 1;
  for (int j = c < 0 ? 0 : c; j <= d && j < NY; j++) for (int i = a < 0 ? 0 : a; i <= b && i < NX; i++) {
    double u = i * G, v = j * G, t = L > 0 ? ((u - x0) * dx + (v - y0) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    double p1 = fabs(u - x0 - t * dx) - hw, q1 = fabs(v - y0 - t * dy) - hh; p1 = p1 < 0 ? 0 : p1; q1 = q1 < 0 ? 0 : q1;
    if (p1 * p1 + q1 * q1 < r * r - 1e-7) f(j * NX + i, p);
  }
}
typedef struct { short *m; int net; } SO; static void fown(int k, void *p) { SO *s = p; short n = s->net + 1; if (s->net < 0) s->m[k] = -1; else if (!s->m[k]) s->m[k] = n; else if (s->m[k] != n) s->m[k] = -1; }
typedef struct { Net *n; int q; } SP; static void fdyn(int k, void *p) { SP *s = p; if (stamp[k] == stampn) return; stamp[k] = stampn; cnt[s->q][k]++; Net *n = s->n; if (n->np[s->q] % 4096 == 0) n->paint[s->q] = realloc(n->paint[s->q], (n->np[s->q] + 4096) * sizeof(int)); n->paint[s->q][n->np[s->q]++] = k; }
static void fset(int k, void *p) { ((unsigned char *)p)[k] = 1; } static void fclr(int k, void *p) { ((unsigned char *)p)[k] = 0; }
static void lift(Net *n) { for (int q = 0; q <= nc * 2; q++) { for (int i = 0; i < n->np[q]; i++) cnt[q][n->paint[q][i]]--; n->np[q] = 0; } }
static void lay(Net *n) {
  double w = W[n->cls];
  for (int q = 0; q <= nc * 2; q++) { stampn++; SP s = { n, q }; int l = q % 2, via = q == nc * 2; double r = clr + (via ? viaD : W[q / 2]) / 2;
    for (int i = 0; i < n->ns; i++) if (via || n->s[i].l == l) { int a = n->s[i].a, b = n->s[i].b; paint(a % NX * G, a / NX * G, b % NX * G, b / NX * G, 0, 0, r + w / 2, fdyn, &s); }
    for (int i = 0; i < n->nv; i++) { double x = n->v[i] % NX * G, y = n->v[i] / NX * G; paint(x, y, x, y, 0, 0, r + viaD / 2, fdyn, &s); } }
}
// ---- поиск пути
typedef struct { float f; int s; } HN; static HN *H; static int hn; static float *g; static int *gen, *came, *targ; static signed char *dir; static int epoch, treen;
static void push(float f, int s) { int i = hn++; while (i && H[(i - 1) / 2].f > f) { H[i] = H[(i - 1) / 2]; i = (i - 1) / 2; } H[i].f = f; H[i].s = s; }
static int pop(float *f) { int r = H[0].s; *f = H[0].f; HN x = H[--hn]; int i = 0; for (;;) { int c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && H[c + 1].f < H[c].f) c++; if (H[c].f >= x.f) break; H[i] = H[c]; i = c; } H[i] = x; return r; }
static const int DX[8] = {1, 1, 0, -1, -1, -1, 0, 1}, DY[8] = {0, 1, 1, 1, 0, -1, -1, -1};
static int find(Net *n, int *src, int ns, float pres, int bx0, int bx1, int by0, int by1, int planeOK) {   // -1 нет пути, иначе состояние-конец
  int S = NX * NY; short me = n->id + 1; int c = n->cls; epoch++; hn = 0;
  for (int i = 0; i < ns; i++) { g[src[i]] = 0; gen[src[i]] = epoch; came[src[i]] = -1; dir[src[i]] = -1; push(0, src[i]); }
  while (hn) { float f; int s = pop(&f); if (s == 2 * S + 1) return s; int l = s / S, k = s % S, i = k % NX, j = k / NX; float gs = g[s];
    int hx = i < bx0 ? bx0 - i : i > bx1 ? i - bx1 : 0, hy = j < by0 ? by0 - j : j > by1 ? j - by1 : 0; float h = planeOK ? 0 : 10 * fmaxf(hx, hy) + 4 * fminf(hx, hy); if (f > gs + h + .01) continue;
    if (targ[s] == treen) return s;
    int viaok = !(ownv[k] && ownv[k] != me) && !noVia[k];
    if (planeOK && came[s] >= 0 && viaok && zone[n->id][k] && (pres < 1e5 || !cnt[nc * 2][k])) { float e = gs + 60 + 40 * pres * cnt[nc * 2][k]; int t = 2 * S + 1; if (gen[t] != epoch || e < g[t] - .01) { gen[t] = epoch; g[t] = e; came[t] = s; push(e, t); } }
    for (int d = 0; d < 8; d++) { int u = i + DX[d], v = j + DY[d]; if (u < 0 || v < 0 || u >= NX || v >= NY) continue; int q = v * NX + u, t = l * S + q; short o = own[c][l][q]; if (o && o != me) continue;
      int cc = cnt[c * 2 + l][q]; if (cc && pres >= 1e5) continue;
      float e = gs + (d & 1 ? 14 : 10) * (l ? 1.3f : 1) * (1 + hist[l][q] + pres * cc) + (dir[s] < 0 || dir[s] == d ? 0 : ((dir[s] - d + 8) % 8 == 1 || (d - dir[s] + 8) % 8 == 1) ? 4 : 40);
      if (gen[t] != epoch || e < g[t] - .01) { gen[t] = epoch; g[t] = e; came[t] = s; dir[t] = d; int a = u < bx0 ? bx0 - u : u > bx1 ? u - bx1 : 0, b = v < by0 ? by0 - v : v > by1 ? v - by1 : 0; push(e + (planeOK ? 0 : 10 * fmaxf(a, b) + 4 * fminf(a, b)), t); } }
    if (viaok) { int t = (1 - l) * S + k; short o = own[c][1 - l][k]; int cc = cnt[nc * 2][k]; if ((!o || o == me) && !(cc && pres >= 1e5)) { float e = gs + 90 + 40 * (pres * cc + hist[0][k] + hist[1][k]); if (gen[t] != epoch || e < g[t] - .01) { gen[t] = epoch; g[t] = e; came[t] = s; dir[t] = -1; push(e + h, t); } } }
  }
  return -1;
}
static int route(Net *n, float pres) {
  int S = NX * NY, done[256] = {0}, ok = 1; n->ns = n->nv = n->nc = 0; treen++; static int *src; if (!src) src = malloc(2 * S * sizeof(int)); int ntree = 0;
  for (int i = 0; i < no; i++) if (O[i].net == n->id && O[i].smd) paint(O[i].x0, O[i].y0, O[i].x0, O[i].y0, O[i].hw, O[i].hh, O[i].rad + viaD / 2 + .05, fset, noVia);
  for (int i = 0; i < no; i++) if (O[i].net == n->id && !O[i].smd && O[i].lay == 3) { paint(O[i].x0, O[i].y0, O[i].x0, O[i].y0, O[i].hw, O[i].hh, O[i].rad + viaD / 2 + .05, fset, noVia); if (n->plane) for (int L = 0; L < 2; L++) src[ntree++] = L * S + X(O[i].y0) * NX + X(O[i].x0); }
  #define TK(t, L) ((L) * S + X((t).y) * NX + X((t).x))
  if (!n->plane) { for (int L = 0; L < 2; L++) if (n->t[0].lay >> L & 1) src[ntree++] = TK(n->t[0], L); done[0] = 1; }
  for (int step = n->plane ? 0 : 1; step < n->nt; step++) { int bx0 = 1e9, bx1 = -1, by0 = 1e9, by1 = -1, e;
    if (n->plane) { int s0[2], m = 0; for (int L = 0; L < 2; L++) if (n->t[step].lay >> L & 1) s0[m++] = TK(n->t[step], L); treen++; for (int i = 0; i < ntree; i++) targ[src[i]] = treen; e = find(n, s0, m, pres, 0, 0, 0, 0, 1); }
    else { treen++; for (int i = 0; i < n->nt; i++) if (!done[i]) { int x = X(n->t[i].x), y = X(n->t[i].y); for (int L = 0; L < 2; L++) if (n->t[i].lay >> L & 1) targ[TK(n->t[i], L)] = treen; bx0 = x < bx0 ? x : bx0; bx1 = x > bx1 ? x : bx1; by0 = y < by0 ? y : by0; by1 = y > by1 ? y : by1; }
      e = find(n, src, ntree, pres, bx0, bx1, by0, by1, 0); }
    if (e < 0) { ok = 0; fprintf(stderr, "нет пути: цепь %d: не достать", n->id); for (int i = n->plane ? step : 0; i < (n->plane ? step + 1 : n->nt); i++) if (!done[i]) fprintf(stderr, " (%.1f, %.1f)", n->t[i].x, n->t[i].y); fprintf(stderr, "\n"); if (n->plane) continue; break; }
    if (e == 2 * S + 1) { e = came[e]; n->v[n->nv++] = e % S; double x = e % S % NX * G, y = e % S / NX * G; paint(x, y, x, y, 0, 0, viaD + .1, fset, noVia); src[ntree++] = (1 - e / S) * S + e % S; }
    if (!n->plane) for (int i = 0; i < n->nt; i++) if (!done[i] && X(n->t[i].y) * NX + X(n->t[i].x) == e % S && n->t[i].lay >> (e / S) & 1) { done[i] = 1; if (n->t[i].lay == 3) src[ntree++] = (1 - e / S) * S + e % S; break; }
    int a = e, prev = -99;
    for (int s = e; s >= 0; s = came[s]) { int p = came[s]; src[ntree++] = s; n->c = realloc(n->c, (n->nc + 1) * sizeof(int)); n->c[n->nc++] = s; if (p < 0) { if (a != s) n->s[n->ns++] = (Seg){ s / S, a % S, s % S }; break; }
      if (p / S != s / S) { if (a != s) n->s[n->ns++] = (Seg){ s / S, a % S, s % S }; int tht = 0; for (int i = 0; i < n->nt; i++) if (n->t[i].lay == 3 && X(n->t[i].y) * NX + X(n->t[i].x) == s % S) tht = 1;
        if (!tht) { n->v[n->nv++] = s % S; double x = s % S % NX * G, y = s % S / NX * G; paint(x, y, x, y, 0, 0, viaD + .1, fset, noVia); } a = p; prev = -99; continue; }
      int d = p - s; if (prev != -99 && d != prev) { n->s[n->ns++] = (Seg){ s / S, a % S, s % S }; a = s; } prev = d; }
  }
  for (int i = 0; i < no; i++) if (O[i].net == n->id && (O[i].smd || O[i].lay == 3)) paint(O[i].x0, O[i].y0, O[i].x0, O[i].y0, O[i].hw, O[i].hh, O[i].rad + viaD / 2 + .05, fclr, noVia);
  for (int i = 0; i < n->nv; i++) { double x = n->v[i] % NX * G, y = n->v[i] / NX * G; paint(x, y, x, y, 0, 0, viaD + .1, fclr, noVia); }
  return ok;
}
static int conflicts(Net *n, int mark) { int S = NX * NY, r = 0; for (int i = 0; i < n->nc; i++) { int s = n->c[i], l = s / S, k = s % S; if (cnt[n->cls * 2 + l][k] > 1) { r++; if (mark) hist[l][k] += .6f; } } for (int i = 0; i < n->nv; i++) if (cnt[nc * 2][n->v[i]] > 1) { r++; if (mark) { hist[0][n->v[i]] += .6f; hist[1][n->v[i]] += .6f; } } return r; }
int main(void) { char c; int S, qn = -1; double qs = 0;
  if (scanf(" G %lf %d %d %lf %lf %d", &G, &NX, &NY, &clr, &viaD, &nc) != 6) return 2; for (int i = 0; i < nc; i++) if (scanf("%lf", W + i) != 1) return 2; S = NX * NY;
  while (scanf(" %c", &c) == 1) {
    if (c == 'o') { Obj *o = O + no++; if (scanf("%d %d %d %lf %lf %lf %lf %lf %lf %lf", &o->net, &o->lay, &o->smd, &o->x0, &o->y0, &o->x1, &o->y1, &o->hw, &o->hh, &o->rad) != 10) return 2; }
    else if (c == 'k') { if (scanf("%d %lf %lf %lf %lf", &K[nk].lay, &K[nk].x0, &K[nk].y0, &K[nk].x1, &K[nk].y1) != 5) return 2; nk++; }
    else if (c == 'q') { if (scanf("%d %lf", &qn, &qs) != 2) return 2; }
    else if (c == 'z') { if (scanf("%d %lf %lf %lf %lf", &Z[nz].net, &Z[nz].x0, &Z[nz].y0, &Z[nz].x1, &Z[nz].y1) != 5) return 2; nz++; }
    else if (c == 'n') { Net *n = calloc(1, sizeof(Net)); if (scanf("%d %d %d %d", &n->id, &n->cls, &n->plane, &n->nt) != 4) return 2; n->t = calloc(n->nt, sizeof(Term)); for (int i = 0; i < n->nt; i++) if (scanf("%d %lf %lf", &n->t[i].lay, &n->t[i].x, &n->t[i].y) != 3) return 2; T[nn++] = n; } }
  for (int q = 0; q < nc; q++) for (int l = 0; l < 2; l++) own[q][l] = calloc(S, 2); ownv = calloc(S, 2); for (int q = 0; q <= nc * 2; q++) cnt[q] = calloc(S, 2); hist[0] = calloc(S, 4); hist[1] = calloc(S, 4); stamp = calloc(S, 4); noVia = calloc(S, 1);
  g = malloc((2 * S + 2) * 4); gen = calloc(2 * S + 2, 4); came = malloc((2 * S + 2) * 4); targ = calloc(2 * S + 2, 4); dir = malloc(2 * S + 2); H = malloc((size_t)64 * S * sizeof(HN));
  for (int i = 0; i < no; i++) { Obj *o = O + i; for (int q = 0; q < nc; q++) for (int l = 0; l < 2; l++) if (o->lay >> l & 1) { SO s = { own[q][l], o->net }; paint(o->x0, o->y0, o->x1, o->y1, o->hw, o->hh, o->rad + clr + W[q] / 2, fown, &s); } SO s = { ownv, o->net }; paint(o->x0, o->y0, o->x1, o->y1, o->hw, o->hh, o->rad + clr + viaD / 2, fown, &s); }
  for (int i = 0; i < nk; i++) { double x = (K[i].x0 + K[i].x1) / 2, y = (K[i].y0 + K[i].y1) / 2, a = (K[i].x1 - K[i].x0) / 2, b = (K[i].y1 - K[i].y0) / 2; for (int q = 0; q < nc; q++) for (int l = 0; l < 2; l++) if (K[i].lay >> l & 1) { SO s = { own[q][l], -1 }; paint(x, y, x, y, a, b, W[q] / 2 + .01, fown, &s); } if (K[i].lay & 4) { SO s = { ownv, -1 }; paint(x, y, x, y, a, b, viaD / 2 + .01, fown, &s); } }
  for (int i = 0; i < nz; i++) { if (!zone[Z[i].net]) zone[Z[i].net] = calloc(S, 1); double x = (Z[i].x0 + Z[i].x1) / 2, y = (Z[i].y0 + Z[i].y1) / 2; paint(x, y, x, y, (Z[i].x1 - Z[i].x0) / 2, (Z[i].y1 - Z[i].y0) / 2, .01, fset, zone[Z[i].net]); }
  int bad = 0; float pres = .5f; int it;
  for (int i = 0; i < nn; i++) { T[i]->bad = !route(T[i], pres); lay(T[i]); }
  for (it = 1; it < 60; it++) { bad = 0; int tot = 0; for (int i = 0; i < nn; i++) { int r = conflicts(T[i], 1); if (r) { bad++; tot += r; lift(T[i]); T[i]->bad = !route(T[i], pres); lay(T[i]); } } if (it % 10 == 0) fprintf(stderr, "круг %d: спорных цепей %d, клеток %d\n", it, bad, tot); if (!bad) break; pres = fminf(pres * 1.3f, 60); }
  int left = 0; for (int i = 0; i < nn; i++) { int r = conflicts(T[i], 0); if (r) { left++; fprintf(stderr, "не развелась цепь %d: %d\n", T[i]->id, r); } }
  if (!left) { memset(hist[0], 0, S * 4); memset(hist[1], 0, S * 4); for (int p = 0; p < 3; p++) for (int i = 0; i < nn; i++) { lift(T[i]); T[i]->bad = !route(T[i], 1e6); lay(T[i]); } }   // начисто: короче и прямее
  for (int i = 0; i < nn; i++) { Net *n = T[i]; if (n->bad) left++; for (int k = 0; k < n->ns; k++) printf("s %d %d %.2f %.2f %.2f %.2f %.2f\n", n->id, n->s[k].l, n->s[k].a % NX * G, n->s[k].a / NX * G, n->s[k].b % NX * G, n->s[k].b / NX * G, W[n->cls]); for (int k = 0; k < n->nv; k++) printf("v %d %.2f %.2f\n", n->id, n->v[k] % NX * G, n->v[k] / NX * G); }
  if (qn >= 0) {      // сшивка: переход в ближайшей свободной точке у каждого узла сетки
    int step = (int)(qs / G), rr = step / 3, m = 0; for (int i = 0; i < no; i++) if (O[i].net == qn && (O[i].smd || O[i].lay == 3)) paint(O[i].x0, O[i].y0, O[i].x0, O[i].y0, O[i].hw, O[i].hh, O[i].rad + viaD / 2 + (O[i].lay == 3 ? 1.5 : .1), fset, noVia);
    for (int i = 0; i < nn; i++) if (T[i]->id == qn) for (int k = 0; k < T[i]->nv; k++) paint(T[i]->v[k] % NX * G, T[i]->v[k] / NX * G, T[i]->v[k] % NX * G, T[i]->v[k] / NX * G, 0, 0, 2, fset, noVia);
    for (int j = step / 2; j < NY; j += step) for (int i = step / 2; i < NX; i += step) { int best = 1 << 30, bk = -1; for (int b = -rr; b <= rr; b++) for (int a = -rr; a <= rr; a++) { int u = i + a, v = j + b, k = v * NX + u; if (u < 0 || v < 0 || u >= NX || v >= NY || a * a + b * b >= best || noVia[k] || cnt[nc * 2][k] || (ownv[k] && ownv[k] != qn + 1)) continue; best = a * a + b * b; bk = k; }
      if (bk >= 0) { double x = bk % NX * G, y = bk / NX * G; printf("v %d %.2f %.2f\n", qn, x, y); paint(x, y, x, y, 0, 0, 2, fset, noVia); m++; } }
    fprintf(stderr, "сшивка массы: %d переходов\n", m); }
  fprintf(stderr, "кругов %d, осталось неразведённых %d\n", it, left); return left != 0; }
