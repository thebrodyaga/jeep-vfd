"""Разбор STEP без сторонних библиотек.

Понимает только то, что есть в enclosure/*.step: плоскости, цилиндры, конусы,
прямые, окружности и эллипсы. Встретит другое — остановится с ошибкой.
Из граней делает треугольники для показа, а размеры рёбер и диаметры берёт
из самого STEP, поэтому на сайте они точные.
"""
import math
import re
from collections import defaultdict

EPS = 1e-6


# ---------- векторы ----------
def add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def mul(a, k): return (a[0] * k, a[1] * k, a[2] * k)
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def norm(a):
    k = math.sqrt(dot(a, a))
    return (a[0] / k, a[1] / k, a[2] / k)
def dist(a, b): return math.sqrt(dot(sub(a, b), sub(a, b)))


def basis(axis):
    """Оси поперёк axis. Одинаковы для axis и -axis: сетки углов соседних граней совпадают."""
    a = axis
    for c in a:
        if abs(c) > 1e-9:
            if c < 0:
                a = mul(a, -1)
            break
    ref = (1, 0, 0) if abs(a[0]) < 0.9 else (0, 1, 0)
    x = norm(sub(ref, mul(a, dot(ref, a))))
    return x, cross(a, x)


# ---------- чтение файла ----------
class Ref(int):
    pass


TOKEN = re.compile(r"\s*(?:#(\d+)|'((?:[^']|'')*)'|(\.[A-Z0-9_]+\.)|([-+]?\d+\.?\d*(?:[Ee][-+]?\d+)?)|([A-Z_0-9]+)|([(),$*]))")


def parse_args(s):
    stack, cur = [], []
    for m in TOKEN.finditer(s):
        ref, text, enum, num, word, sign = m.groups()
        if ref: cur.append(Ref(ref))
        elif text is not None: cur.append(text)
        elif enum: cur.append(enum)
        elif num: cur.append(float(num))
        elif word: cur.append(word)
        elif sign == '(':
            stack.append(cur)
            cur = []
        elif sign == ')':
            done, cur = cur, stack.pop()
            cur.append(done)
        elif sign in '$*': cur.append(None)
    return cur


def text(s):
    return re.sub(r'\\X2\\([0-9A-F]+)\\X0\\', lambda m: bytes.fromhex(m[1]).decode('utf-16-be'), s)


class Step:
    def __init__(self, path):
        body = re.sub(r'\s*\n\s*', '', path.read_text(encoding='utf8').split('DATA;', 1)[1])
        self.raw = {int(m[1]): m[2] for m in re.finditer(r"#(\d+)=((?:'(?:[^']|'')*'|[^;'])*);", body)}
        self.cache = {}

    def get(self, i):
        if i not in self.cache:
            r = self.raw[i]
            if r[0] == '(':
                self.cache[i] = ('COMPLEX', r)
            else:
                k = r.index('(')
                self.cache[i] = (r[:k], parse_args(r[k:])[0])
        return self.cache[i]

    def all(self, kind):
        return [(i, self.get(i)[1]) for i, r in self.raw.items() if r.startswith(kind + '(')]

    def point(self, i): return tuple(self.get(i)[1][1])

    def axes(self, i):
        _, a = self.get(i)
        o = self.point(a[1])
        z = norm(self.point(a[2])) if a[2] else (0, 0, 1)
        x = self.point(a[3]) if a[3] else basis(z)[0]
        return o, z, norm(sub(x, mul(z, dot(x, z))))

    # ---------- изделие ----------
    def parts(self):
        """{номер PRODUCT_DEFINITION: деталь}"""
        out = {}
        shape_of = {i: a[2] for i, a in self.all('PRODUCT_DEFINITION_SHAPE')}
        colours = {}
        for _, a in self.all('STYLED_ITEM'):
            seen, todo = set(), list(a[1])
            while todo:
                j = todo.pop()
                if not isinstance(j, Ref) or j in seen: continue
                seen.add(j)
                kind, b = self.get(j)
                if kind == 'COLOUR_RGB':
                    colours[a[2]] = '#%02x%02x%02x' % tuple(round(c * 255) for c in b[1:4])
                elif kind != 'COMPLEX':
                    for q in b: todo += q if isinstance(q, list) else [q]
        for _, a in self.all('SHAPE_DEFINITION_REPRESENTATION'):
            pd = shape_of[a[0]]
            kind, rep = self.get(a[1])
            solids = [s for s in rep[1] if self.get(s)[0] == 'MANIFOLD_SOLID_BREP']
            if not solids: continue
            formation = self.get(self.get(pd)[1][2])[1]
            name = text(self.get(formation[2])[1][0])
            part = Solid(self, solids)
            part.name = name
            part.colour = next((colours[s] for s in [*solids, a[1]] if s in colours), '#888888')
            out[int(pd)] = part
        return out

    def instances(self):
        """[(номер детали, точка, ось z, ось x)] в порядке сборки"""
        usage = {i: a[4] for i, a in self.all('NEXT_ASSEMBLY_USAGE_OCCURRENCE')}
        shape_of = {i: a[2] for i, a in self.all('PRODUCT_DEFINITION_SHAPE')}
        out = []
        for _, a in self.all('CONTEXT_DEPENDENT_SHAPE_REPRESENTATION'):
            rel = self.raw[a[0]]
            move = self.get(int(re.search(r'WITH_TRANSFORMATION\(#(\d+)\)', rel)[1]))[1]
            home, z0, x0 = self.axes(move[2])
            if dist(home, (0, 0, 0)) > EPS or z0 != (0, 0, 1) or x0 != (1, 0, 0):
                raise ValueError('деталь в STEP стоит не в своём начале координат')
            out.append((int(usage[shape_of[a[1]]]), *self.axes(move[3])))
        return out


# ---------- тело ----------
def circle_steps(r):
    return 48 if r <= 6.5 else 96


class Edge:
    """Ребро: точки для рисования и точные размеры."""

    def __init__(self, s, i):
        _, a = s.get(i)
        p, q = s.point(s.get(a[1])[1][1]), s.point(s.get(a[2])[1][1])
        kind, c = s.get(a[3])
        forward = a[4] == '.T.'
        self.faces = []
        self.centre = self.axis = self.r = None
        if kind == 'LINE':
            self.kind, self.pts, self.len, self.sweep = 'line', [p, q], dist(p, q), 0
            return
        if kind not in ('CIRCLE', 'ELLIPSE'):
            raise ValueError(f'не умею рисовать кривую {kind}')
        o, z, x = s.axes(c[1])
        ra, rb = c[2], c[3] if kind == 'ELLIPSE' else c[2]
        y = cross(z, x)
        self.kind = 'circle' if kind == 'CIRCLE' else 'ellipse'
        self.centre, self.axis, self.r = o, z, ra
        at = lambda t: add(o, add(mul(x, ra * math.cos(t)), mul(y, rb * math.sin(t))))
        par = lambda v: math.atan2(dot(sub(v, o), y) / rb, dot(sub(v, o), x) / ra)
        t0 = par(p)
        t1 = par(q)
        if dist(p, q) < EPS: t1 = t0 + (2 * math.pi if forward else -2 * math.pi)
        elif forward and t1 <= t0 + 1e-9: t1 += 2 * math.pi
        elif not forward and t1 >= t0 - 1e-9: t1 -= 2 * math.pi
        # Точки берём на общей для всех граней сетке углов, иначе между гранями будут щели.
        n = circle_steps(ra)
        bx, by = basis(z)
        grid = []
        for k in range(n):
            d = add(mul(bx, math.cos(2 * math.pi * k / n)), mul(by, math.sin(2 * math.pi * k / n)))
            t = math.atan2(dot(d, y) / rb, dot(d, x) / ra)
            for w in (t - 4 * math.pi, t - 2 * math.pi, t, t + 2 * math.pi, t + 4 * math.pi):
                if min(t0, t1) + 1e-5 < w < max(t0, t1) - 1e-5: grid.append(w)
        grid.sort(reverse=t1 < t0)
        self.pts = [p, *[at(t) for t in grid], q]
        self.sweep = abs(t1 - t0)
        if self.kind == 'circle':
            self.len = ra * self.sweep
        else:
            m = 2000
            w = [at(t0 + (t1 - t0) * k / m) for k in range(m + 1)]
            self.len = sum(dist(w[k], w[k + 1]) for k in range(m))


class Face:
    def __init__(self, s, i, edge_of):
        _, a = s.get(i)
        kind, g = s.get(a[2])
        self.out = a[3] == '.T.'
        self.o, self.z, self.x = s.axes(g[1])
        self.kind = {'PLANE': 'plane', 'CYLINDRICAL_SURFACE': 'cyl', 'CONICAL_SURFACE': 'cone'}.get(kind)
        if not self.kind: raise ValueError(f'не умею показывать поверхность {kind}')
        self.r = g[2] if self.kind != 'plane' else 0
        self.half = g[3] if self.kind == 'cone' else 0
        self.loops, self.edges = [], []
        for b in a[1]:
            _, bound = s.get(b)
            loop, pts = s.get(bound[1])[1][1], []
            for oe in loop:
                _, o = s.get(oe)
                e = edge_of(o[3])
                self.edges.append(e)
                p = e.pts if o[4] == '.T.' else e.pts[::-1]
                pts += p[:-1]
            self.loops.append(pts)

    def normal(self, p):
        if self.kind == 'plane': n = self.z
        else:
            d = sub(p, self.o)
            radial = norm(sub(d, mul(self.z, dot(d, self.z))))
            n = sub(mul(radial, math.cos(self.half)), mul(self.z, math.sin(self.half)))
        return n if self.out else mul(n, -1)

    def same_surface(self, f):
        if self.kind != f.kind or abs(self.r - f.r) > EPS and self.kind == 'cyl': return False
        if abs(abs(dot(self.z, f.z)) - 1) > 1e-9: return False
        d = sub(f.o, self.o)
        if self.kind == 'plane':
            return abs(dot(d, self.z)) < 1e-5 and dot(self.normal(None), f.normal(None)) > 0
        off = sub(d, mul(self.z, dot(d, self.z)))
        if math.sqrt(dot(off, off)) > 1e-5 or self.out != f.out: return False
        if self.kind == 'cyl': return True
        return abs(self.half - f.half) < 1e-9 and dot(self.z, f.z) > 0 and \
            abs(self.r + dot(d, self.z) * math.tan(self.half) - f.r) < 1e-5

    def triangles(self):
        t = self._plane() if self.kind == 'plane' else self._round()
        out = []
        for a, b, c in t:
            n = cross(sub(b, a), sub(c, a))
            if dot(n, n) < 1e-16: continue
            m = mul(add(add(a, b), c), 1 / 3)
            out.append((a, b, c) if dot(n, self.normal(m)) > 0 else (a, c, b))
        return out

    def _plane(self):
        y = cross(self.z, self.x)
        flat = [[(dot(sub(p, self.o), self.x), dot(sub(p, self.o), y)) for p in l] for l in self.loops]
        order = sorted(range(len(flat)), key=lambda k: -abs(ring_area(flat[k])))
        pts3 = [p for k in order for p in self.loops[k]]
        rings = [flat[k] for k in order]
        tri = earcut(rings)
        flat_pts = [p for r in rings for p in r]
        want = abs(ring_area(rings[0])) - sum(abs(ring_area(r)) for r in rings[1:])
        got = sum(abs(ring_area([flat_pts[i] for i in t])) for t in tri)
        if abs(want - got) > 1e-4 * max(want, 1): raise ValueError(f'грань закрыта не вся: {got} вместо {want}')
        return [(pts3[a], pts3[b], pts3[c]) for a, b, c in tri]

    def _round(self):
        """Режем боковину на узкие полосы вдоль оси, в каждой — четырёхугольники между краями."""
        bx, by = basis(self.z)
        two = 2 * math.pi
        segs, cuts = [], set()
        n = circle_steps(self.r)
        key = lambda u: round((u % two) / two * 1e7) % 10 ** 7
        for k in range(n): cuts.add(key(two * k / n))
        for l in self.loops:
            uv = []
            for p in l:
                d = sub(p, self.o)
                uv.append((math.atan2(dot(d, by), dot(d, bx)), dot(d, self.z)))
            for (u0, v0), (u1, v1) in zip(uv, uv[1:] + uv[:1]):
                cuts.add(key(u0))
                du = (u1 - u0 + math.pi) % two - math.pi
                if abs(du) < 1e-7: continue
                if du < 0: u0, v0, v1, du = u1, v1, v0, -du
                segs.append((u0 % two, du, v0, v1))
        cuts = sorted(cuts)
        at = lambda u, v: add(add(self.o, mul(self.z, v)), mul(
            add(mul(bx, math.cos(u)), mul(by, math.sin(u))), self.r + v * math.tan(self.half)))
        out, self.sweep = [], 0
        self.vmin, self.vmax = math.inf, -math.inf
        for k, c in enumerate(cuts):
            a = c / 1e7 * two
            b = (cuts[k + 1] if k + 1 < len(cuts) else cuts[0] + 10 ** 7) / 1e7 * two
            mid, hit = (a + b) / 2, []
            for u0, du, v0, v1 in segs:
                w = (mid - u0) % two
                if w < du:
                    v = lambda u: v0 + (v1 - v0) * min(max(((u - mid) + w) / du, 0), 1)
                    hit.append((v(mid), v(a), v(b)))
            hit.sort()
            if len(hit) % 2: raise ValueError('боковина не замкнута')
            if hit: self.sweep += b - a
            for lo, hi in zip(hit[::2], hit[1::2]):
                p, q, r, s = at(a, lo[1]), at(b, lo[2]), at(b, hi[2]), at(a, hi[1])
                out += [(p, q, r), (p, r, s)]
                self.vmin = min(self.vmin, lo[1], lo[2])
                self.vmax = max(self.vmax, hi[1], hi[2])
        return out


class Solid:
    def __init__(self, s, solids):
        cache = {}
        def edge_of(i):
            if i not in cache: cache[i] = Edge(s, i)
            return cache[i]
        faces = []
        for b in solids:
            for f in s.get(s.get(b)[1][1])[1][1]: faces.append(Face(s, f, edge_of))
        self._merge(faces, list(cache.values()))

    def _merge(self, faces, edges):
        """Склеить куски одной поверхности и одного ребра: размеры нужны целиком, а не по кускам."""
        parent = list(range(len(faces)))
        def root(i):
            while parent[i] != i: i = parent[i]
            return i
        owners = defaultdict(list)
        for i, f in enumerate(faces):
            for e in f.edges: owners[id(e)].append(i)
        for e in edges:
            a, b = owners[id(e)]
            if a != b and faces[a].same_surface(faces[b]): parent[root(b)] = root(a)
        roots = sorted({root(i) for i in range(len(faces))})
        index = {r: k for k, r in enumerate(roots)}
        self.faces = [[] for _ in roots]
        for i, f in enumerate(faces): self.faces[index[root(i)]].append(f)

        kept = []
        for e in edges:
            a, b = (index[root(i)] for i in owners[id(e)])
            if a == b: continue  # шов на боковине или стык кусков одной грани
            e.faces = sorted((a, b))
            m = e.pts[len(e.pts) // 2] if len(e.pts) > 2 else mul(add(*e.pts), 0.5)
            fa, fb = self.faces[a][0], self.faces[b][0]
            e.smooth = dot(fa.normal(m), fb.normal(m)) > 0.9999
            kept.append(e)

        def joins(a, b):
            if a.kind != b.kind or a.faces != b.faces: return False
            if a.kind == 'line':
                return abs(abs(dot(norm(sub(a.pts[-1], a.pts[0])), norm(sub(b.pts[-1], b.pts[0])))) - 1) < 1e-9
            return a.kind == 'circle' and abs(a.r - b.r) < EPS and dist(a.centre, b.centre) < 1e-5
        again = True
        while again:
            again = False
            ends = defaultdict(list)
            for e in kept:
                if dist(e.pts[0], e.pts[-1]) > 1e-5:
                    for p in (e.pts[0], e.pts[-1]): ends[tuple(round(c, 4) for c in p)].append(e)
            for pair in ends.values():
                if len(pair) != 2 or pair[0] is pair[1] or not joins(*pair): continue
                a, b = pair
                if dist(a.pts[-1], b.pts[0]) < 1e-5: pts = a.pts + b.pts[1:]
                elif dist(a.pts[-1], b.pts[-1]) < 1e-5: pts = a.pts + b.pts[::-1][1:]
                elif dist(a.pts[0], b.pts[-1]) < 1e-5: pts = b.pts + a.pts[1:]
                else: pts = b.pts[::-1] + a.pts[1:]
                a.pts = [pts[0], pts[-1]] if a.kind == 'line' else pts
                a.len += b.len
                a.sweep += b.sweep
                kept.remove(b)
                again = True
                break
        self.edges = kept


# ---------- треугольники для плоской грани ----------
def ring_area(r):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1])) / 2


class Node:
    __slots__ = 'i', 'x', 'y', 'prev', 'next'

    def __init__(self, i, p): self.i, self.x, self.y = i, p[0], p[1]


def orient(a, b, c): return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
def same(a, b): return abs(a.x - b.x) < 1e-9 and abs(a.y - b.y) < 1e-9


def link(pts, start, ccw):
    ids = range(len(pts)) if (ring_area(pts) > 0) == ccw else range(len(pts) - 1, -1, -1)
    nodes = [Node(start + k, pts[k]) for k in ids]
    for a, b in zip(nodes, nodes[1:] + nodes[:1]): a.next, b.prev = b, a
    return nodes[0]


def ring(n):
    p = n
    while True:
        yield p
        p = p.next
        if p is n: return


def earcut(rings):
    """Отрезание ушей; дырки сначала соединяются с контуром перемычкой."""
    head, start = link(rings[0], 0, True), len(rings[0])
    holes = []
    for r in rings[1:]:
        h = link(r, start, False)
        start += len(r)
        holes.append(max(ring(h), key=lambda p: (p.x, p.y)))
    for h in sorted(holes, key=lambda p: -p.x): bridge(head, h)

    tri, p, idle, size = [], head, 0, sum(1 for _ in ring(head))
    while size > 2:
        a, b = p.prev, p.next
        k = orient(a, p, b)
        cut = same(p, b) or abs(k) < 1e-10
        if not cut and k > 0 and is_ear(p):
            tri.append((a.i, p.i, b.i))
            cut = True
        if cut:
            a.next, b.prev = b, a
            size -= 1
            idle = 0
            p = b.next if not same(p, b) else b
        else:
            p = b
            idle += 1
            if idle > size: raise ValueError('не получилось разбить грань на треугольники')
    return tri


def is_ear(p):
    a, b = p.prev, p.next
    q = b.next
    lox, hix = min(a.x, p.x, b.x), max(a.x, p.x, b.x)
    loy, hiy = min(a.y, p.y, b.y), max(a.y, p.y, b.y)
    while q is not a:
        if lox <= q.x <= hix and loy <= q.y <= hiy and not (same(q, a) or same(q, b) or same(q, p)):
            if orient(a, p, q) >= 0 and orient(p, b, q) >= 0 and orient(b, a, q) >= 0 \
                    and orient(q.prev, q, q.next) <= 0:
                return False
        q = q.next
    return True


def bridge(head, h):
    """Перемычка от самой правой точки дырки вправо к контуру (Eberly)."""
    best, bx = None, math.inf
    for p in ring(head):
        q = p.next
        if (p.y <= h.y <= q.y) and p.y != q.y:
            x = p.x + (h.y - p.y) * (q.x - p.x) / (q.y - p.y)
            if h.x - 1e-12 <= x < bx:
                bx, best = x, (p if p.x > q.x else q)
    if best is None: raise ValueError('дырка вне контура')
    m = best
    if not (abs(m.x - bx) < 1e-12 and abs(m.y - h.y) < 1e-12):
        corner = Node(-1, (bx, h.y))
        t = (h, corner, m) if orient(h, corner, m) > 0 else (h, m, corner)
        tan = abs(h.y - m.y) / max(m.x - h.x, 1e-12)
        for p in ring(head):
            if p is m or p.x < h.x: continue
            if all(orient(t[k], t[(k + 1) % 3], p) >= 0 for k in range(3)) and orient(p.prev, p, p.next) <= 0:
                q = abs(h.y - p.y) / max(p.x - h.x, 1e-12)
                if q < tan - 1e-12 or (abs(q - tan) < 1e-12 and p.x < m.x): m, tan = p, q
    # У точки контура может быть несколько копий после прошлых перемычек: нужна та, что видит дырку.
    for p in ring(head):
        if same(p, m) and locally_inside(p, h):
            m = p
            break
    m2, h2 = Node(m.i, (m.x, m.y)), Node(h.i, (h.x, h.y))
    m2.next, h2.prev = m.next, h.prev
    m.next.prev, h.prev.next = m2, h2
    m.next, h.prev = h, m
    h2.next, m2.prev = m2, h2


def locally_inside(a, b):
    if orient(a.prev, a, a.next) > 0:
        return orient(a, b, a.next) <= 0 and orient(a, a.prev, b) <= 0
    return orient(a, b, a.prev) > 0 or orient(a, a.next, b) > 0
