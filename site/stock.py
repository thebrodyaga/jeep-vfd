"""Родной корпус XJ 1988 для сравнения, не для печати. Источники — docs/panel.md.
Левый нижний угол лица (0, 0, 0), x вправо, y вверх, глубина по −z.
"""
import math

from dash import Mesh, part, rounded

BACK = 26  # глубина до задней стенки без язычка

# x, отступ сверху, ширина и высота углублений. Часы по фото, нижние от низа:
# 124 − 14.5 − 13 − 7 − 56 = 33.5. Ширина — середина интервала 57–58.
WINDOWS = [[24.5, 13, 57.5, 13], [24.5, 33.5, 57.5, 56], [24.5, 96.5, 57.5, 13]]


def ring(path, depth):
    return [(x, y, -depth) for x, y in path]


def opening(rect, depth):
    x, top, w, h = rect
    return ring(rounded(x, x + w, 124 - top, 124 - top - h, 1), depth)


def housing():
    m = Mesh()

    def solid(path, front, back, holes=()):
        layers = [[ring(loop, z) for loop in [path, *holes]] for z in [front, back]]
        m.plate(layers[0], True)
        m.plate(layers[1], False)
        for i, (a, b) in enumerate(zip(*layers)):
            m.tube(a, b, i > 0)

    # Лицо со ступенькой у каждого окна. Наружный уступ часов по замеру 25.12.
    outline = [(7, 0), (97, 0), (97, 117.65), (90.65, 124), (6.35, 124),
               (0, 117.65), (0, 23), (7, 23)]
    rims = [opening(r, 0) for r in [[22.5, 11, 60, 16], [22.5, 32, 61, 59], [22.5, 95, 61, 16]]]
    front, back = ring(outline, 0), ring(outline, 5)
    m.plate([front, *rims], True)
    m.tube(front, back)
    m.plate([back, opening(WINDOWS[0], 5)], False)
    for i, (rim, rect) in enumerate(zip(rims, WINDOWS)):
        ledge = [(x, y, -1) for x, y, _ in rim]
        inner = opening(rect, 1)
        base = opening(rect, 2.6 if i else 5)
        m.tube(rim, ledge, True)
        m.plate([ledge, inner], True)
        m.tube(inner, base, True)
        if i:
            m.plate([base], True)

    # Глубины по замерам. Начало скоса снизу, выемка сверху, рёбра и
    # толщина уступов восстановлены приблизительно по фото сзади и сбоку.
    def shell(right, bottom):
        return [(1.5, bottom), (right, bottom), (right, 123.8), (8, 123.8),
                (8, 113), (4, 110), (1.5, 110)]
    a, b = ring(shell(83, 23), 5), ring(shell(82, 45), BACK)
    # Карман для штатного стекла и светофильтра из сборки.
    well = rounded(15, 77, 121, 90, 1)
    m.plate([a, ring(well, 5)], True)
    m.tube(ring(well, 5), ring(well, 17), True)
    m.plate([ring(well, 17)], True)
    m.tube(a, b)
    m.plate([b], False)
    solid([(81, 8), (93, 8), (93, 117), (87, 123), (81, 123)], 5, 10)
    solid([(20, 6), (78, 6), (78, 48), (20, 48)], 5, 20)
    for x in (30, 74):
        solid([(x, -3), (x + 1.2, -3), (x + 1.2, 46), (x, 46)], 6, 19)
    # Лапка и язычок. Оси нижних отверстий совпадают с номиналом новой крышки.
    holes = [[(x + 2.5 * math.cos(i * math.pi / 16), -12.7 + 2.5 * math.sin(i * math.pi / 16))
              for i in range(32)] for x in (32.3, 76.8)]
    solid([(20, -20), (84, -20), (84, 1), (20, 1)], 16, 19, holes)
    notch = [(53.5 + 3 * math.cos(i * math.pi / 16), 134.5 - 3 * math.sin(i * math.pi / 16)) for i in range(17)]
    solid([(44, 120), (63, 120), (63, 137), (56.5, 137), *notch, (50.5, 137), (44, 137)], 27, 30)
    solid([(44, 120), (63, 120), (63, 124), (44, 124)], 25, 27.1)
    solid([(52.9, 110), (54.1, 110), (54.1, 121), (52.9, 121)], 25, 30)

    model, loose = part(m.tri, '#68615a')
    if loose:
        raise ValueError(f'Родные часы: незамкнутых рёбер {loose}')
    return dict(model, key='stock')


def comparison(face, offset, cover):
    """Координаты окон нового лица берём из передней плоскости STEP."""
    left = round(cover.box[0][0], 4)
    top = 124
    plane = next(f for g in face.faces for f in g if len(f.loops) == 3 and f.z[2] > .99)
    def rect(loop):
        x, y, _ = zip(*loop)
        return [round(v, 2) for v in (min(x) + offset[0] - left, top - max(y) - offset[1],
                                      max(x) - min(x), max(y) - min(y))]
    windows = sorted([rect(loop) for loop in plane.loops], key=lambda r: r[2] * r[3])[:2]
    return dict(left=left, height=top, back=BACK, stock=WINDOWS, current=sorted(windows, key=lambda r: r[1]))
