"""Рамка приборов (cluster bezel) XJ 1984–96 для сайта: черновик по фото, не для примерки.

Своя геометрия, чужих файлов здесь нет. Откуда размеры и чему верить — docs/panel.md, «Рамка приборов: черновая модель».
Координаты рамки, мм: x вправо от левого края, y вверх от верхнего края, z к водителю, секция приборов на z = 0.
"""
import math
import struct
from collections import defaultdict

from step import add, cross, dot, earcut, mul, norm, sub

W, H = 801, 251            # ширина — из объявления G-PLUS, высота передней стороны — по фото
FOLDS = [98, 475, 573]     # изломы между секциями
SLOPE = [22, 0, 22, 0]     # на сколько градусов секция уходит назад к своему краю
T = 2.5                    # стенка: на глаз
CORNER, ROUND, FLANGE = 16, 5, 22   # скругление углов, кромка и борт назад: на глаз
LIP = 3                    # скос вокруг проёмов, по фото 3–4 мм
DEPTH = 8                  # глубина стенок у прямых проёмов: на глаз
# У проёмов в наклонных секциях задний край стенок параллелен приборам: с одной стороны стенка глубокая, с другой почти нет.
# z заднего края и отступы от наружного края: сверху, снизу, у дальней стенки. По двум фото; z — ±7 мм, отступы — ±2 мм.
REAR = {
    'дефлектор слева': (-38, 8, 7, 6),
    'выключатель света': (-45, 3, 3.5, 3),
    'часы': (-42, 4.5, 6.5, 5),
    'прикуриватель': (-46, 3.5, 6, 3.5),
}

# Проёмы по наружному краю скоса: секция, x слева и справа, y сверху и снизу. По двум фото, ошибка до нескольких мм.
OPENINGS = {
    'дефлектор слева': (0, 10, 91, -10, -134.5),
    'выключатель света': (0, 9, 93.5, -157, -238),
    'выключатели слева от руля': (1, 109.5, 195, -158, -238),
    'выключатели справа от руля': (1, 383, 467, -158, -238),
    'часы': (2, 480.8, 570.7, -7.5, -134),
    'прикуриватель': (2, 482, 570, -156, -237.5),
    'магнитола': (3, 591, 773.7, -13, -66),
    'печка': (3, 591.5, 773.7, -89, -138.5),
    'дефлектор справа': (3, 591, 772, -168.5, -224.7),
}
# Козырёк над приборами: проём спереди и край сзади (сверху глубоко, снизу почти нет).
HOOD = {'front': (107, 467, -8.5, -134.8), 'top': (110, 464, -31, -105), 'bottom': (113, 461, -131, -8)}
COLUMN = (289, -193.5, 48.7, 48.5)   # вырез под рулевую колонку: центр и полуоси
CLOCK = 'часы'
PLATE = (99.7, 124.5)              # пластина образца MJjeep: от её угла считаются координаты блока


def zf(x):
    """Передняя поверхность."""
    a, b, c = FOLDS
    left, clock = math.tan(math.radians(SLOPE[0])), math.tan(math.radians(SLOPE[2]))
    if x < a: return (x - a) * left
    if x <= b: return 0.0
    return -(min(x, c) - b) * clock


def rounded(x0, x1, y1, y0, r, n=5):
    """Прямоугольник со скруглением, против часовой, у каждой дуги n + 1 точка. y1 — верх."""
    out = []
    for cx, cy, a in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180), (x1 - r, y0 + r, 270)):
        out += [(cx + r * math.cos(math.radians(a + 90 * k / n)), cy + r * math.sin(math.radians(a + 90 * k / n))) for k in range(n + 1)]
    return out


class Mesh:
    def __init__(self): self.tri = []

    def quad(self, a, b, c, d):
        for t in ((a, b, c), (a, c, d)):
            n = cross(sub(t[1], t[0]), sub(t[2], t[0]))
            if dot(n, n) > 1e-12: self.tri.append(t)

    def tube(self, p, q, flip=False):
        """Полоса между двумя кольцами с одинаковым числом точек."""
        for i in range(len(p)):
            j = (i + 1) % len(p)
            self.quad(*((p[i], p[j], q[j], q[i]) if flip else (p[i], q[i], q[j], p[j])))

    def plate(self, rings, up):
        """Плоская грань с дырками; первое кольцо — контур."""
        pts = [p for r in rings for p in r]
        for t in earcut([[(p[0], p[1]) for p in r] for r in rings]):
            a, b, c = (pts[i] for i in t)
            self.tri.append((a, b, c) if (cross(sub(b, a), sub(c, a))[2] > 0) == up else (a, c, b))


def outline(inset, depth):
    """Наружный контур: отступ внутрь и глубина от передней поверхности. Точки на изломах есть всегда."""
    ring = rounded(inset, W - inset, -inset, inset - H, max(CORNER - inset, 1), 6)
    out = []
    for i, p in enumerate(ring):
        out.append(p)
        q = ring[(i + 1) % len(ring)]
        inside = [f for f in FOLDS if min(p[0], q[0]) < f < max(p[0], q[0])]
        for f in sorted(inside, reverse=q[0] < p[0]): out.append((f, p[1]))
    return [(x, y, zf(x) - depth) for x, y in out]


def box(x0, x1, y1, y0, r, z):
    """Скруглённый прямоугольник, глубина каждой точки — z(x)."""
    return [(x, y, z(x)) for x, y in rounded(x0, x1, y1, y0, r)]


def opening(name):
    """Кольца проёма: край скоса, конец скоса, задний край, он же снаружи, выход на изнанку."""
    seg, x0, x1, y1, y0 = OPENINGS[name]
    if name in REAR:
        z, top, bottom, far = REAR[name]
        left, right = (far, LIP) if seg == 0 else (LIP, far)      # дальняя стенка — та, что у края рамки
    else:
        z, top, bottom, left, right = zf(x0) - DEPTH, LIP, LIP, LIP, LIP
    edge = lambda k, d, r: box(x0 + k, x1 - k, y1 - k, y0 + k, r, lambda x: zf(x) - d)
    rear = lambda k: box(x0 + left - k, x1 - right + k, y1 - top + k, y0 + bottom - k, 1.5 + k, lambda x: z)
    return [edge(0, 0, 4), edge(LIP, LIP, 1.5), rear(0), rear(T), edge(LIP - T, T, 3)]


def rear_plane(name):
    """Прямоугольник, к которому прижимается то, что стоит за проёмом: x слева и справа, y сверху и снизу, z."""
    ring = opening(name)[2]
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    return min(xs), max(xs), max(ys), min(ys), ring[0][2]


def hood():
    fx0, fx1, fy1, fy0 = HOOD['front']
    (tx0, tx1, ty, tz), (bx0, bx1, by, bz) = HOOD['top'], HOOD['bottom']
    front = lambda k, z: [(fx1 - k, fy1 - k, z), (fx0 + k, fy1 - k, z), (fx0 + k, fy0 + k, z), (fx1 - k, fy0 + k, z)]
    rear = lambda k: [(tx1 + k, ty + k, tz), (tx0 - k, ty + k, tz), (bx0 - k, by - k, bz), (bx1 + k, by - k, bz)]
    return [front(0, 0), front(2, -2), rear(0), rear(T), front(2 - T, -T)]


def column():
    cx, cy, a, b = COLUMN
    ring = lambda k, d: [(cx + (a + k) * math.cos(2 * math.pi * i / 48), cy + (b + k) * math.sin(2 * math.pi * i / 48), -d) for i in range(48)]
    return [ring(0, 0), ring(0, T)]


def bezel():
    m = Mesh()
    steps = [math.radians(90 * k / 4) for k in range(5)]
    rim = [outline(ROUND * (1 - math.sin(a)), ROUND * (1 - math.cos(a))) for a in steps] + [outline(0, FLANGE), outline(T, FLANGE), outline(T, T)]
    for p, q in zip(rim, rim[1:]): m.tube(p, q)
    holes = defaultdict(list)
    for name, (seg, *_) in OPENINGS.items(): holes[seg].append(opening(name))
    holes[1] += [hood(), column()]
    for seg in range(4):
        lo, hi = ([0] + FOLDS)[seg], (FOLDS + [W])[seg]
        part = lambda ring: [p for p in ring if lo - 1e-9 <= p[0] <= hi + 1e-9]
        m.plate([part(rim[0])] + [h[0] for h in holes[seg]], True)
        m.plate([part(rim[-1])] + [h[-1] for h in holes[seg]], False)
        for h in holes[seg]:
            for p, q in zip(h, h[1:]): m.tube(p, q, True)
    return m.tri


def block_at():
    """Куда поставить блок часов: оси и начало его координат в координатах рамки. Стоит прямо, лицо сразу за задним краем проёма."""
    x0, x1, y1, y0, z = rear_plane(CLOCK)
    return [1, 0, 0, 0, 1, 0, 0, 0, 1, round((x0 + x1 - PLATE[0]) / 2, 3), round((y0 + y1 - PLATE[1]) / 2, 3), z - 0.3]


def part(tri, colour, crease=25):
    """Треугольники → деталь для сайта: плоские куски становятся гранями, резкие переходы — рёбрами."""
    index, v, faces = {}, [], []
    for t in tri:
        ids = []
        for p in t:
            k = tuple(round(c * 1e4) for c in p)
            if k not in index: index[k] = len(index); v.append(k)
            ids.append(index[k])
        if len(set(ids)) == 3: faces.append(tuple(ids))
    pos = [mul(p, 1e-4) for p in v]
    normal, size, keep = [], [], []
    for f in faces:
        n = cross(sub(pos[f[1]], pos[f[0]]), sub(pos[f[2]], pos[f[0]]))
        l = math.sqrt(dot(n, n))
        if l < 1e-9: continue
        keep.append(f); normal.append(mul(n, 1 / l)); size.append(l / 2)
    faces = keep
    by_edge = defaultdict(list)
    for i, f in enumerate(faces):
        for k in range(3): by_edge[tuple(sorted((f[k], f[(k + 1) % 3])))].append(i)
    group, groups = [-1] * len(faces), []
    for start in sorted(range(len(faces)), key=lambda i: -size[i]):     # большие куски задают плоскость
        if group[start] >= 0: continue
        g, todo, n0, p0 = len(groups), [start], normal[start], pos[faces[start][0]]
        group[start] = g; groups.append([])
        while todo:
            i = todo.pop(); groups[g].append(i)
            for k in range(3):
                for j in by_edge[tuple(sorted((faces[i][k], faces[i][(k + 1) % 3])))]:
                    if group[j] < 0 and dot(normal[j], n0) > 0.99995 and all(abs(dot(sub(pos[q], p0), n0)) < 0.02 for q in faces[j]):
                        group[j] = g; todo.append(j)
    t, out = [], []
    for g in groups:
        n = normal[g[0]]
        for i in g: t.extend(faces[i])
        x = norm(cross((0, 1, 0), n)) if abs(n[1]) < 0.99 else (1, 0, 0)
        y = cross(n, x)
        q = [(dot(pos[k], x), dot(pos[k], y)) for i in g for k in faces[i]]
        out.append({'k': 'plane', 'n': len(g) * 3, 'a': round(sum(size[i] for i in g), 2), 'o': [round(c, 3) for c in pos[faces[g[0]][0]]],
                    'z': [round(c, 6) + 0 for c in n], 's': [round(max(p[k] for p in q) - min(p[k] for p in q), 1) for k in (0, 1)]})
    # Рёбра на границе граней; куски одной прямой сшиваются, чтобы размер был целым.
    lines = defaultdict(list)
    for (a, b), near in by_edge.items():
        gs = sorted({group[i] for i in near})
        if len(gs) == 2: lines[tuple(gs)].append((a, b))
    edges, limit = [], math.cos(math.radians(crease))
    for (g, h), segs in lines.items():
        if dot(normal[groups[g][0]], normal[groups[h][0]]) > limit: continue        # гладкий переход не рисуется
        for a, b in chains(segs, pos):
            edges.append({'k': 'line', 'p': [*v[a], *v[b]], 'l': round(math.dist(pos[a], pos[b]), 2), 'f': [g, h]})
    lo, hi = ([f(p[k] for p in pos) for k in range(3)] for f in (min, max))
    vol = sum(dot(pos[a], cross(pos[b], pos[c])) for a, b, c in faces) / 6
    open_edges = sum(len(n) != 2 for n in by_edge.values())
    return {'v': [c for p in v for c in p], 't': t, 'f': out, 'e': edges, 'colour': colour,
            'size': [round(b - a, 1) for a, b in zip(lo, hi)], 'volume': round(vol / 1000, 1)}, open_edges


def chains(segs, pos):
    """Отрезки одной пары граней лежат на одной прямой или рядом: сшить те, что продолжают друг друга."""
    at = defaultdict(list)
    for s in segs:
        for p in s: at[p].append(s)
    used = set()
    for s in segs:
        if s in used: continue
        used.add(s)
        ends = list(s)
        d = norm(sub(pos[s[1]], pos[s[0]]))
        for k in (0, 1):
            while True:
                nxt = [q for q in at[ends[k]] if q not in used and abs(dot(norm(sub(pos[q[1]], pos[q[0]])), d)) > 0.99999]
                if len(nxt) != 1: break
                used.add(nxt[0])
                ends[k] = nxt[0][0] if nxt[0][1] == ends[k] else nxt[0][1]
        yield tuple(ends)


def write_stl(path, tri):
    with open(path, 'wb') as f:
        f.write(b'jeep-vfd: bezel draft from photos, not for fit checks'.ljust(80) + struct.pack('<I', len(tri)))
        for t in tri:
            n = norm(cross(sub(t[1], t[0]), sub(t[2], t[0])))
            f.write(struct.pack('<12fH', *n, *(c for p in t for c in p), 0))


if __name__ == '__main__':
    p, open_edges = part(bezel(), '#23262a')
    print(p['size'], p['volume'], 'см³,', len(p['t']) // 3, 'треугольников,', len(p['f']), 'граней,', len(p['e']), 'рёбер, незакрытых', open_edges)
