"""Плата и схема для страницы board/: читает .kicad_pcb без KiCad и готовит данные для рисования.

Координаты — мм от левого верхнего угла платы, y вниз, вид со стороны деталей (F.Cu, в машине это зад).
Чего на странице быть не должно: детали без подписи в board/parts.json и подписи к деталям, которых на плате нет.
"""
import csv
import json
import math
import re
from collections import defaultdict

LAYERS = {'F.Cu': 'F', 'In1.Cu': 'In1', 'In2.Cu': 'In2', 'B.Cu': 'B'}
TOKEN = re.compile(r'"((?:[^"\\]|\\.)*)"|([()])|([^\s()"]+)')
FINE = 0.006  # мм, насколько можно упростить край заливки


def parse(text):
    stack, top = [], None
    for m in TOKEN.finditer(text):
        s, bracket, word = m.groups()
        if bracket == '(':
            stack.append([])
        elif bracket == ')':
            top = stack.pop()
            if stack: stack[-1].append(top)
        else:
            stack[-1].append(word if word is not None else re.sub(r'\\(.)', r'\1', s))
    return top


def kids(node, name): return [k for k in node if isinstance(k, list) and k and k[0] == name]
def kid(node, name): return next(iter(kids(node, name)), None)
def nums(node): return [float(v) for v in node[1:] if not isinstance(v, list)]


def value(node, name, default=None):
    k = kid(node, name)
    return k[1] if k and len(k) > 1 else default


def n(v):
    """Число покороче: сотые доли мм."""
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def simplify(pts):
    """Douglas — Peucker без рекурсии."""
    keep, todo = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while todo:
        a, b = todo.pop()
        (ax, ay), (bx, by) = pts[a], pts[b]
        dx, dy = bx - ax, by - ay
        size, far, at = math.hypot(dx, dy), FINE, None
        for i in range(a + 1, b):
            x, y = pts[i][0] - ax, pts[i][1] - ay
            d = abs(x * dy - y * dx) / size if size > 1e-9 else math.hypot(x, y)
            if d > far: far, at = d, i
        if at is not None:
            keep.add(at)
            todo += [(a, at), (at, b)]
    return [pts[i] for i in sorted(keep)]


def polygon(pts):
    """Замкнутый контур шагами в сотых долях мм: так запись в несколько раз короче."""
    q = [(round(x * 100), round(y * 100)) for x, y in pts]
    out, (x, y) = [f'M{q[0][0]} {q[0][1]}l'], q[0]
    for a, b in q[1:]:
        if (a, b) != (x, y): out.append(f'{a - x} {b - y}')
        x, y = a, b
    return out[0] + ' '.join(out[1:]) + 'z'


class Board:
    def __init__(self, path):
        self.tree = parse(path.read_text(encoding='utf8'))
        self.edges = [g for g in self.tree if isinstance(g, list) and g[0] in ('gr_line', 'gr_arc') and value(g, 'layer') == 'Edge.Cuts']
        pts = [nums(kid(g, k)) for g in self.edges for k in ('start', 'end')]
        self.x0, self.y0 = min(p[0] for p in pts), min(p[1] for p in pts)
        self.size = [round(max(p[i] for p in pts) - (self.x0, self.y0)[i], 2) for i in (0, 1)]
        self.nets = []

    def at(self, p): return p[0] - self.x0, p[1] - self.y0

    def net(self, node):
        name = value(node, 'net')
        if not name: return -1
        if name not in self.nets: self.nets.append(name)
        return self.nets.index(name)

    def outline(self):
        """Контур платы одной линией: рёбра в файле лежат вразброс."""
        rest = [(tuple(nums(kid(g, 'start'))), tuple(nums(kid(g, 'end'))), kid(g, 'mid') and tuple(nums(kid(g, 'mid')))) for g in self.edges]
        a, b, mid = rest.pop()
        first, d = a, ['M%s %s' % tuple(map(n, self.at(a)))]
        near = lambda p, q: math.dist(p, q) < 0.02
        while True:
            if mid:
                ax, ay, bx, by, cx, cy = *a, *mid, *b
                w = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
                ux = ((ax**2 + ay**2) * (by - cy) + (bx**2 + by**2) * (cy - ay) + (cx**2 + cy**2) * (ay - by)) / w
                uy = ((ax**2 + ay**2) * (cx - bx) + (bx**2 + by**2) * (ax - cx) + (cx**2 + cy**2) * (bx - ax)) / w
                turn = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0
                d.append('A{0} {0} 0 0 {1} {2} {3}'.format(n(math.dist((ux, uy), a)), int(turn), *map(n, self.at(b))))
            else:
                d.append('L%s %s' % tuple(map(n, self.at(b))))
            if near(b, first): break
            i = next((i for i, (p, q, _) in enumerate(rest) if near(p, b) or near(q, b)), None)
            if i is None: raise SystemExit('контур платы не замкнут')
            p, q, mid = rest.pop(i)
            a, b = (p, q) if near(p, b) else (q, p)
        return ''.join(d) + 'z'

    def copper(self):
        out = {k: {'z': [], 't': []} for k in LAYERS.values()}
        tracks = defaultdict(list)
        for s in kids(self.tree, 'segment'):
            a, b = (self.at(nums(kid(s, k))) for k in ('start', 'end'))
            tracks[LAYERS[value(s, 'layer')], self.net(s), float(value(s, 'width'))].append('M%s %sL%s %s' % tuple(map(n, a + b)))
        if kids(self.tree, 'arc'): raise SystemExit('на плате появились дуги дорожек, допишите их в site/pcb.py')
        for (layer, net, width), d in sorted(tracks.items()): out[layer]['t'].append([net, width, ''.join(d)])
        for z in kids(self.tree, 'zone'):
            for f in kids(z, 'filled_polygon'):
                pts = [self.at(nums(p)) for p in kids(kid(f, 'pts'), 'xy')]
                half = len(pts) // 2  # у замкнутого контура начало и конец рядом, упрощаем двумя частями
                pts = simplify(pts[:half + 1])[:-1] + simplify(pts[half:])
                out[LAYERS[value(f, 'layer')]]['z'].append([self.net(z), polygon(pts)])
        return out

    def vias(self):
        return [[self.net(v), *(round(c, 2) for c in self.at(nums(kid(v, 'at')))), float(value(v, 'size')), float(value(v, 'drill'))]
                for v in kids(self.tree, 'via')]

    def footprints(self):
        parts, holes, silk = [], [], {'F': {'l': defaultdict(list), 'p': [], 't': []}, 'B': {'l': defaultdict(list), 'p': [], 't': []}}
        for f in kids(self.tree, 'footprint'):
            x, y, *turn = nums(kid(f, 'at'))
            a = math.radians(turn[0] if turn else 0)
            cos, sin = math.cos(a), math.sin(a)
            place = lambda p: self.at((x + p[0] * cos + p[1] * sin, y - p[0] * sin + p[1] * cos))
            props = {p[1]: p for p in kids(f, 'property')}
            ref = props['Reference'][2]
            pads, body, rects, rounds = [], [], [], []
            for p in kids(f, 'pad'):
                px, py, *pt = nums(kid(p, 'at'))
                w, h = nums(kid(p, 'size'))
                drill = kid(p, 'drill')
                cu = value(p, 'layers')
                if p[2] == 'np_thru_hole':
                    holes.append([*(round(c, 2) for c in place((px, py))), nums(drill)[0]])
                    continue
                if p[3] not in ('circle', 'oval', 'rect', 'roundrect'): raise SystemExit(f'{ref}: площадка {p[3]}, допишите её в site/pcb.py')
                r = {'rect': 0, 'roundrect': min(w, h) * float(value(p, 'roundrect_rratio', 0))}.get(p[3], min(w, h) / 2)
                side = '*' if cu == '*.Cu' else LAYERS.get(cu)
                if side is None: continue  # площадка только для пасты
                pads.append([p[1], self.net(p), side, *(round(c, 3) for c in place((px, py))), w, h, round((pt[0] if pt else 0) % 360, 1),
                             round(r, 3), nums(drill)[0] if drill else 0])
            for g in f:
                if not isinstance(g, list) or not g[0].startswith('fp_') and g[0] != 'property': continue
                layer = value(g, 'layer', '')
                where = silk.get(layer[0]) if layer.endswith('.SilkS') else None
                if g[0] in ('property', 'fp_text'):
                    if where and value(g, 'hide') != 'yes':
                        text = ref if g[2] == '${REFERENCE}' else g[2]
                        where['t'].append(self.text(g, text, place(nums(kid(g, 'at')))))
                    continue
                pts = [nums(p) for p in kids(kid(g, 'pts'), 'xy')] if kid(g, 'pts') else [nums(kid(g, k)) for k in ('start', 'end') if kid(g, k)]
                if layer.endswith('.Fab') and g[0] != 'fp_circle': (rects.append(pts) if g[0] == 'fp_rect' else body.extend(pts))
                if g[0] == 'fp_circle':
                    c, r = nums(kid(g, 'center')), math.dist(nums(kid(g, 'center')), nums(kid(g, 'end')))
                    if layer.endswith('.Fab'): rounds.append([*(round(v, 2) for v in place(c)), round(r, 2)])
                    if where:
                        cx, cy = place(c)
                        where['l'][self.width(g)].append(f'M{n(cx - r)} {n(cy)}a{n(r)} {n(r)} 0 1 0 {n(2 * r)} 0a{n(r)} {n(r)} 0 1 0 {n(-2 * r)} 0')
                elif where and g[0] == 'fp_line':
                    where['l'][self.width(g)].append('M%s %sL%s %s' % tuple(map(n, place(pts[0]) + place(pts[1]))))
                elif where and g[0] == 'fp_poly':
                    where['p'].append(polygon([place(p) for p in pts]))
                elif where:
                    raise SystemExit(f'{ref}: на шелкографии {g[0]}, допишите в site/pcb.py')
            if not pads: continue  # отверстия под винты
            part = {'r': ref, 'v': props['Value'][2], 's': 'B' if value(f, 'layer') == 'B.Cu' else 'F', 'k': f[1].split(':')[1], 'p': pads}
            # Корпус — самый большой прямоугольник на слое Fab, остальные там — выступы и метки.
            if rects: body = max(rects, key=lambda r: abs((r[0][0] - r[1][0]) * (r[0][1] - r[1][1])))
            if body:
                corners = [place(p) for p in body]
                lo, hi = [min(c[i] for c in corners) for i in (0, 1)], [max(c[i] for c in corners) for i in (0, 1)]
                part['b'] = [round(v, 2) for v in (*lo, hi[0] - lo[0], hi[1] - lo[1])]
            if rounds and ref[0] == 'C': part['c'] = rounds[0]  # банка электролита
            parts.append(part)
        for g in kids(self.tree, 'gr_text'):
            layer = value(g, 'layer', '')
            if layer.endswith('.SilkS'): silk[layer[0]]['t'].append(self.text(g, g[1], self.at(nums(kid(g, 'at')))))
        for s in silk.values(): s['l'] = [[w, ''.join(d)] for w, d in sorted(s['l'].items())]
        parts.sort(key=lambda p: (re.sub(r'\d', '', p['r']), int(re.sub(r'\D', '', p['r']))))
        return parts, holes, silk

    @staticmethod
    def width(g): return float(value(kid(g, 'stroke') or [], 'width', 0.12)) or 0.12

    @staticmethod
    def text(g, text, p):
        turn = nums(kid(g, 'at'))[2:]
        size = nums(kid(kid(kid(g, 'effects'), 'font'), 'size'))[0]
        return [text, round(p[0], 2), round(p[1], 2), (turn[0] if turn else 0) % 180, size]


def load(root, notes):
    hw = root / 'hardware'
    b = Board(hw / 'main' / 'jeep-main.kicad_pcb')
    parts, holes, silk = b.footprints()
    bom, count = {}, 0
    for row in csv.DictReader((hw / 'bom' / 'jeep-main.csv').open(encoding='utf8')):
        count += int(row['Quantity'])
        for ref in row['Designator'].split(','): bom[ref] = [row['MPN'], row['JLCPCB Part #']]
    for p in parts:
        if p['r'] in bom: p['m'] = bom[p['r']]
    told = [r for g in notes for row in g['rows'] for r in row['refs']]
    have = [p['r'] for p in parts]
    if sorted(told) != sorted(have):
        raise SystemExit(f'site/board/parts.json и плата разошлись: без подписи {sorted(set(have) - set(told))}, '
                         f'лишние {sorted(set(told) - set(have))}, дважды {sorted({r for r in told if told.count(r) > 1})}')
    copper, vias = b.copper(), b.vias()
    return {'size': b.size, 'edge': b.outline(), 'parts': parts, 'holes': holes, 'silk': silk, 'copper': copper, 'vias': vias,
            'nets': b.nets, 'notes': notes, 'bom': count, 'layers': len(LAYERS),
            'sheet': (root / 'docs' / 'img' / 'schematic.svg').read_text(encoding='utf8')}


if __name__ == '__main__':
    from pathlib import Path
    here = Path(__file__).resolve().parent
    d = load(here.parent, json.loads((here / 'board' / 'parts.json').read_text(encoding='utf8')))
    print(d['size'], d['edge'], len(d['parts']), 'деталей', len(d['nets']), 'цепей')
    print({k: len(json.dumps(v, ensure_ascii=False)) for k, v in d.items()})
