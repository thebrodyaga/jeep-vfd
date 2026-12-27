#!/usr/bin/env python3
"""Собирает сайт: python3 site/build.py, результат в site/build/. Корень — 3D-модель корпуса, screen/ — демо экрана,
board/ — плата и схема.

Геометрия — из enclosure/assembly.step, файлы для печати — из enclosure/*.stl и *.step, демо — из design/screen/ как есть.
Плата — из hardware/main/jeep-main.kicad_pcb, схема — из docs/img/schematic.svg, KiCad для сборки не нужен.
Если сборка и файлы для печати разошлись, останавливается: на сайте не должно быть старых деталей.
"""
import itertools
import json
import math
import shutil
import struct
import subprocess
import zipfile
from pathlib import Path

import pcb
import stock
from step import Step, add, cross, dist, dot, mul, norm, sub

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SRC = ROOT / 'enclosure'
DEMO = ROOT / 'design' / 'screen'
OUT = HERE / 'build'
BOARD = HERE / 'board'
# Что можно скачать со страницы платы: файл, подпись, формат.
BOARD_FILES = [('fab/jeep-main-gerber.zip', 'Для завода', 'Gerber'), ('schematic.pdf', 'Схема по листам', 'PDF'),
               ('bom/jeep-main.csv', 'Список деталей', 'CSV'), ('fab/jeep-main-cpl.csv', 'Места деталей', 'CSV')]
ASA = 1.07  # г/см3, обычное значение для ASA

FILES = {'face': 'face-1.3', 'frame': 'frame-1.3', 'cover': 'cover'}
KIT = 'jeep-vfd-print.zip'
ORIGIN = 'https://www.thingiverse.com/thing:4189318'

# Что писать у деталей. Факты из enclosure/README.md, меняются там — поправить и здесь.
TEXT = {
    'face': dict(title='Лицо', group='print', about='Передняя панель с окнами часов и экрана. Спереди винтов нет.', rows=[
        ['Как класть', 'лицевой стороной на стол, файл уже повёрнут'],
        ['Поддержки', 'по расчёту не нужны, скосы у зацепов 45°'],
        ['Стенка', '2 мм'],
        ['Втулки', '8 шт. M2.5 × 3 × 3.5, отверстия Ø3.2, впаиваются сзади'],
        ['Стол', 'рифлёный: рисунок переходит на лицевую сторону'],
        ['Первый слой', 'включить поправку elephant foot: зазор до канта крышки 0.25 мм'],
    ]),
    'frame': dict(title='Средняя рамка', group='print', about='Прижимает экран к лицу и держит плату.', rows=[
        ['Как класть', 'плоской стороной на стол, стойками вверх, файл уже повёрнут'],
        ['Поддержки', 'по расчёту не нужны'],
        ['Стенка', '2 мм'],
        ['Втулки', '6 шт. M2.5 × 3 × 3.5, отверстия Ø3.2'],
        ['Цвет', 'чёрный: рамку видно сквозь светофильтр'],
    ]),
    'cover': dict(title='Задняя крышка', group='print', about='Закрывает блок сзади. Винты идут снаружи прямо в лицо.',
                  warn='Сначала пробная печать: в модели ниши крышка касается ушка печки примерно на 0.6 мм, а само ушко и край ниши взяты по фото.', rows=[
        ['Как класть', 'спинкой на стол, файл уже повёрнут'],
        ['Поддержки', 'нужны: под ступенями, лапкой и язычком'],
        ['Стенка', '2.25 мм по краю, дно 2, справа 1.7 и 1.5, под головкой винта рамки 0.9'],
    ]),
    'screen': dict(title='Экран Newhaven 4″', group='other', about='Макет по чертежу производителя.'),
    'ribbon': dict(title='Шлейф экрана', group='other', about='Макет по чертежу Newhaven, 30 мм. Гнуть можно только светлые участки, на тёмном детали. Изгибы и толщина приблизительные.'),
    'filter': dict(title='Светофильтр часов', group='other', about='Родной, со старых часов.'),
    'glass': dict(title='Стекло часов VFD', group='other', about='Futaba 4-BT-02 со старых часов, макет. Припаяно к плате.'),
    'board': dict(title='Плата', group='other', about='Макет платы v3 по файлу KiCad от 27 декабря 2026 года. Высоты многих деталей приблизительные. Плату ещё не заказывали.'),
    'insert': dict(title='Втулка M2.5 × 3 × 3.5', group='fix', about='Латунная, впаивается паяльником. В модели гладкая, без накатки.'),
    'screw5': dict(title='Винт M2.5 × 5', group='fix', about='4 держат рамку, 4 — крышку. Головка взята на глаз.'),
    'screw4': dict(title='Винт M2.5 × 4', group='fix', about='Держат плату на рамке. Головка взята на глаз.'),
}
NAMES = {'Лицо с креплением': 'face', 'Средняя рамка': 'frame', 'Задняя крышка': 'cover',
         'Светофильтр часов, родной': 'filter', 'Стекло часов, макет': 'glass', 'Плата, макет': 'board',
         'Цветной экран Newhaven, макет': 'screen', 'Шлейф экрана, макет': 'ribbon',
         'Втулка M2.5 x 3 x 3.5': 'insert', 'Винт M2.5': 'screw'}
# Порядок сборки от водителя назад: в нём детали и раздвигаются.
LAYERS = ['face', 'face-insert', 'front', 'frame', 'frame-insert', 'frame-screw', 'glass', 'board', 'board-screw',
          'cover', 'cover-screw']
GAP = 11


def box(points):
    return [min(p[i] for p in points) for i in range(3)], [max(p[i] for p in points) for i in range(3)]


def volume(tri):
    return sum(dot(a, cross(b, c)) for a, b, c in tri) / 6


def area(t):
    n = cross(sub(t[1], t[0]), sub(t[2], t[0]))
    return math.sqrt(dot(n, n)) / 2


def read_stl(path):
    b = path.read_bytes()
    n = struct.unpack('<I', b[80:84])[0]
    out = []
    for i in range(n):
        v = struct.unpack('<9f', b[96 + 50 * i:132 + 50 * i])
        out.append((v[:3], v[3:6], v[6:]))
    return out


def to_bed(part, stl):
    """Поворот и сдвиг из положения в сборке в положение на столе. Ищем такой, чтобы углы детали легли на углы STL."""
    corners = [p for e in part.edges for p in (e.pts[0], e.pts[-1])]
    grid = {tuple(round(c * 50) for c in p) for t in stl for p in t}
    lo, hi = box([p for t in stl for p in t])
    near = [d for d in itertools.product((-1, 0, 1), repeat=3)]
    for perm in itertools.permutations(range(3)):
        for sign in itertools.product((1, -1), repeat=3):
            rows = [tuple(sign[r] if c == perm[r] else 0 for c in range(3)) for r in range(3)]
            if dot(rows[0], cross(rows[1], rows[2])) < 0: continue
            turn = lambda p: tuple(dot(r, p) for r in rows)
            a, b = box([turn(p) for p in part.points])
            if max(abs((b[i] - a[i]) - (hi[i] - lo[i])) for i in range(3)) > 0.05: continue
            t = tuple(lo[i] - a[i] for i in range(3))
            ok = 0
            for p in corners:
                q = [round(c * 50) for c in add(turn(p), t)]
                ok += any((q[0] + d[0], q[1] + d[1], q[2] + d[2]) in grid for d in near)
            if ok > 0.99 * len(corners): return rows, t
    raise SystemExit(f'{part.name}: деталь в assembly.step не совпадает с STL, выгрузите их заново')


def plane_size(face, edges):
    """Габарит плоской грани вдоль её самого длинного прямого ребра."""
    f = face[0]
    lines = [e for e in edges if e.kind == 'line']
    x = norm(sub(lines[0].pts[1], lines[0].pts[0])) if lines else f.x
    if lines:
        e = max(lines, key=lambda e: e.len)
        x = norm(sub(e.pts[1], e.pts[0]))
    y = cross(f.z, x)
    pts = [p for g in face for l in g.loops for p in l]
    return sorted((max(dot(p, a) for p in pts) - min(dot(p, a) for p in pts) for a in (x, y)), reverse=True), cutouts(face, x)


def cutouts(face, x):
    """Размеры вырезов в плоской грани целиком, вместе со скруглёнными углами. Круглые и мелкие не нужны."""
    out, y = [], cross(face[0].z, x)
    for f in face:
        size = lambda l: [max(dot(p, a) for p in l) - min(dot(p, a) for p in l) for a in (x, y)]
        if len(f.loops) < 2: continue
        rings = sorted((size(l) for l in f.loops), key=lambda s: -s[0] * s[1])
        out += [[round(c, 2) for c in sorted(s, reverse=True)] for s in rings[1:] if min(s) > 9]
    return out


def prepare(part):
    part.tri = [[t for f in g for t in f.triangles()] for g in part.faces]
    part.points = [p for g in part.tri for t in g for p in t]
    part.volume = volume([t for g in part.tri for t in g])
    part.area = sum(area(t) for g in part.tri for t in g)
    part.box = box(part.points)


def drop_drawn_digits(part):
    """На светофильтре в STEP нарисовано время, потому что старый просмотр не умел прозрачность. Здесь оно видно сквозь него."""
    points = lambda g: [p for f in g for l in f.loops for p in l]
    fake = {i for i, g in enumerate(part.faces) if min(p[2] for p in points(g)) > -0.001 and max(p[0] for p in points(g)) < 8}
    for g in part.faces:
        for f in g: f.loops = [l for l in f.loops if len(f.loops) == 1 or max(p[0] for p in l) > 8]
    index = {i: k for k, i in enumerate(i for i in range(len(part.faces)) if i not in fake)}
    part.faces = [g for i, g in enumerate(part.faces) if i not in fake]
    part.edges = [e for e in part.edges if not fake & set(e.faces)]
    for e in part.edges: e.faces = [index[i] for i in e.faces]


def paint(key, face_box):
    """В STEP у каждой детали один цвет. Макеты красим по высоте, чтобы их можно было узнать."""
    lo, hi = face_box[0][2], face_box[1][2]
    if key == 'filter': return '#e8eee6' if hi > 0.02 else None
    if key == 'glass': return '#8affd8' if hi > 0.02 else '#c9ccd1' if lo < -6.01 or hi < -2.6 and lo > -3.4 else None
    if key == 'screen':
        if lo >= -0.055: return '#12403d'
        if lo >= -0.105 and hi > -0.09 or hi > -0.05: return '#14191d'
        return None
    if key == 'ribbon':
        x0, x1 = face_box[0][0], face_box[1][0]
        if x1 - x0 > 42 or abs(x0) > 21: return '#41464d'      # прямой участок в экранирующей плёнке
        return '#17191c' if -5.21 < x0 and x1 < -0.5 else None  # детали
    if key != 'board': return None
    back = -13.02
    d = round(back - lo, 2)
    if lo >= back + 1.6 - 0.01: return '#c9ccd1' if hi > back + 1.61 else None
    if d <= 0.01: return None
    if d <= 0.11: return '#c9a24b'
    if d == 2.2: return '#e3d6b6'
    if d in (8.5, 11.1): return '#191b1e'   # гнёзда и pinheader под S3
    if d in (11.0, 12.7): return '#2a5a94'
    if d > 13: return '#b9bec4'
    return '#33383d'


def pack(key, part):
    """Геометрия детали в числах: точки в десятитысячных мм."""
    q = lambda p: tuple(round(c * 1e4) for c in p)
    r = lambda v: [round(c, 6) + 0 for c in v]
    index, v, t, faces = {}, [], [], []

    def vertex(p):
        k = q(p)
        if k not in index:
            index[k] = len(index)
            v.extend(k)
        return index[k]
    near = [[] for _ in part.faces]
    for e in part.edges:
        for i in e.faces: near[i].append(e)
    for i, (g, tri) in enumerate(zip(part.faces, part.tri)):
        f, start = g[0], len(t)
        for a in tri: t.extend(vertex(p) for p in a)
        fb = box([p for a in tri for p in a])
        d = {'k': f.kind, 'n': len(t) - start, 'a': round(sum(map(area, tri)), 2), 'o': r(f.o),
             'z': r(f.z if f.out or f.kind != 'plane' else mul(f.z, -1))}
        if f.kind == 'plane':
            size, inner = plane_size(g, near[i])
            d['s'] = [round(c, 3) for c in size]
            if inner: d['i'] = inner
        else:
            lo, hi = min(h.vmin for h in g), max(h.vmax for h in g)
            d.update(r=round(f.r, 4), h=round(hi - lo, 3), w=round(min(sum(h.sweep for h in g), 2 * math.pi), 4), out=int(f.out))
            if f.kind == 'cone': d['q'] = round(f.half, 6)
        c = paint(key, fb)
        if c: d['c'] = c
        faces.append(d)
    edges = []
    for e in part.edges:
        d = {'k': e.kind, 'p': [c for p in e.pts for c in q(p)], 'l': round(e.len, 4), 'f': e.faces}
        if e.kind != 'line':
            d.update(r=round(e.r, 4), o=r(e.centre), z=r(e.axis), w=round(min(e.sweep, 2 * math.pi), 4))
        drawn = key in ('filter', 'glass') and max(p[2] for p in e.pts) > 0.02 or \
            any(faces[i].get('c') in ('#e8eee6', '#8affd8') for i in e.faces)
        if e.smooth or drawn: d['s'] = 1  # контур не рисовать: гладкий переход или нарисованная надпись
        edges.append(d)
    return {'v': v, 't': t, 'f': faces, 'e': edges}


def print_info(part, name):
    stl = read_stl(SRC / f'{name}.stl')
    got = volume(stl)
    if abs(got - part.volume) > max(0.002 * got, 5):
        raise SystemExit(f'{name}: объём в STL {got:.0f} мм³, в сборке {part.volume:.0f}. Выгрузите файлы заново')
    rows, shift = to_bed(part, stl)
    turn = lambda p: add(tuple(dot(r, p) for r in rows), shift)
    bed = steep = 0
    for g in part.tri:
        for t in g:
            w = [turn(p) for p in t]
            n = norm(cross(sub(w[1], w[0]), sub(w[2], w[0])))
            if n[2] < -0.999 and max(p[2] for p in w) < 0.01: bed += area(t)
            elif n[2] < -math.sin(math.radians(45.5)): steep += area(t)
    lo, hi = box([p for t in stl for p in t])
    files = [{'name': f'{name}.{x}', 'size': (SRC / f'{name}.{x}').stat().st_size} for x in ('stl', 'step')]
    return {'rows': rows, 'shift': [round(c, 4) for c in shift], 'size': [round(hi[i] - lo[i], 1) for i in range(3)],
            'volume': round(part.volume / 1000, 2), 'mass': round(part.volume / 1000 * ASA, 1),
            'bed': round(bed / 100, 1), 'steep': round(steep / 100, 1), 'triangles': len(stl), 'files': files}


def holes(part):
    return [(f.o, f.r) for g in part.faces for f in g if f.kind == 'cyl' and not f.out and abs(f.z[2]) > 0.999]


def part_texts():
    """Подписи на сайте и в README для печати. В parts.json у каждой строки пара [en, ka]."""
    translations = json.loads((HERE / 'parts.json').read_text(encoding='utf8'))
    texts = {'ru': TEXT}
    for index, lang in enumerate(('en', 'ka')):
        def translate(value):
            return translations[value][index]

        texts[lang] = {}
        for key, part in TEXT.items():
            item = dict(part)
            for field in ('title', 'about', 'warn'):
                if field in part: item[field] = translate(part[field])
            if 'rows' in part: item['rows'] = [[translate(a), translate(b)] for a, b in part['rows']]
            texts[lang][key] = item
    return texts


def dated(*paths):
    """День последнего коммита с этими файлами."""
    out = subprocess.run(['git', 'log', '-1', '--format=%cs', '--', *paths], cwd=ROOT, capture_output=True, text=True)
    return out.stdout.strip()


def board():
    data = pcb.load(ROOT, json.loads((BOARD / 'parts.json').read_text(encoding='utf8')))
    data['date'] = dated('hardware/main', 'docs/img/schematic.svg')
    data['files'] = []
    (OUT / 'board' / 'files').mkdir(parents=True)
    for f in BOARD.iterdir():
        if f.suffix in ('.html', '.css', '.js'): shutil.copy(f, OUT / 'board' / f.name)
    for path, title, kind in BOARD_FILES:
        f = ROOT / 'hardware' / path
        name = f.name if f.name.startswith('jeep-main') else 'jeep-main-' + f.name
        if name == 'jeep-main.csv': name = 'jeep-main-bom.csv'
        shutil.copy(f, OUT / 'board' / 'files' / name)
        data['files'].append([name, title, kind, f.stat().st_size])
    out = OUT / 'board' / 'data.js'
    out.write_text('window.BOARD=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(f"плата {data['size'][0]:g} × {data['size'][1]:g} мм, {len(data['parts'])} деталей на рисунке, board/data.js {out.stat().st_size / 1e6:.2f} МБ")


def main():
    s = Step(SRC / 'assembly.step')
    parts, inst = s.parts(), s.instances()
    for p in parts.values():
        if NAMES.get(p.name) == 'filter': drop_drawn_digits(p)
        prepare(p)
    key_of = {}
    for pd, p in parts.items():
        base = next((v for k, v in NAMES.items() if p.name == k or p.name.startswith(k + '.')), None)
        if not base: raise SystemExit(f'в сборке новая деталь «{p.name}»: допишите её в NAMES и TEXT')
        if base == 'screw': base += str(round(-p.box[0][2]))  # длина под головкой
        key_of[pd] = base

    data = {'parts': {}, 'texts': part_texts(), 'origin': ORIGIN, 'kit': KIT}
    frame_pd, frame_at = next((pd, o) for pd, o, _, _ in inst if key_of[pd] == 'frame')
    frame_holes = [add(h, frame_at) for h, _ in holes(parts[frame_pd])]
    same = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05
    rows = []
    for pd, o, z, x in inst:
        key = key_of[pd]
        layer = {'filter': 'front', 'screen': 'front', 'ribbon': 'front'}.get(key, key)
        if key == 'insert': layer = 'frame-insert' if any(key_of[q] == 'screw4' and same(w, o) for q, w, *_ in inst) else 'face-insert'
        if key == 'screw4': layer = 'board-screw'
        if key == 'screw5': layer = 'frame-screw' if any(same(h, o) for h in frame_holes) else 'cover-screw'
        if key not in data['parts']:
            p = parts[pd]
            d = pack(key, p)
            d.update(key=key, colour=p.colour, size=[round(p.box[1][i] - p.box[0][i], 2) for i in range(3)],
                     volume=round(p.volume / 1000, 3))
            if TEXT[key]['group'] == 'print': d['print'] = print_info(p, FILES[key])
            data['parts'][key] = d
        y = cross(z, x)
        rows.append({'p': key, 'm': [round(c, 5) + 0 for c in (*x, *y, *z, *o)], 'l': LAYERS.index(layer),
                     'z': [round(c, 3) for c in sorted(o[2] + z[2] * parts[pd].box[i][2] for i in (0, 1))]})
    if min(r['z'][0] for r in rows) < -45 or max(r['z'][1] for r in rows) > 1.01:
        raise SystemExit('assembly.step выгружен раздвинутым, нужен собранный')
    counts = {k: sum(r['l'] == i for r in rows) for i, k in enumerate(LAYERS)}
    want = {'face-insert': 8, 'frame-insert': 6, 'frame-screw': 4, 'board-screw': 6, 'cover-screw': 4}
    if any(counts[k] != v for k, v in want.items()): raise SystemExit(f'крепёж разложен не так: {counts}')
    # Каждый слой уходит назад ровно настолько, чтобы не задевать предыдущий.
    moves, at, prev = [], 0, None
    for i in range(len(LAYERS)):
        zs = [r['z'] for r in rows if r['l'] == i]
        lo, hi = min(z[0] for z in zs), max(z[1] for z in zs)
        if prev is not None: at = max(at, hi - prev + GAP)
        moves.append(round(at, 2))
        prev = lo - at
    data.update(inst=rows, moves=moves)
    face, offset = next((pd, o) for pd, o, *_ in inst if key_of[pd] == 'face')
    cover = next(pd for pd, key in key_of.items() if key == 'cover')
    data['compare'] = stock.comparison(parts[face], offset, parts[cover])
    data['parts']['stock'] = stock.housing()

    data['date'] = dated('enclosure')

    shutil.rmtree(OUT, ignore_errors=True)
    (OUT / 'files').mkdir(parents=True)
    for f in ('index.html', 'style.css', 'app.js', 'locale.js'): shutil.copy(HERE / f, OUT / f)
    (OUT / 'screen').mkdir()
    for f in DEMO.iterdir():
        if f.suffix in ('.html', '.css', '.js'): shutil.copy(f, OUT / 'screen' / f.name)
    board()
    names = {f['name'] for p in data['parts'].values() for f in p.get('print', {}).get('files', [])}
    for f in names: shutil.copy(SRC / f, OUT / 'files' / f)
    with zipfile.ZipFile(OUT / 'files' / KIT, 'w', zipfile.ZIP_DEFLATED) as z:
        for name in FILES.values():
            for x in ('stl', 'step'): z.write(SRC / f'{name}.{x}', f'{name}.{x}')
        for lang in data['texts']:
            z.writestr('README.txt' if lang == 'ru' else f'README-{lang}.txt', readme(data, lang))
    data['kitSize'] = (OUT / 'files' / KIT).stat().st_size
    (OUT / 'data.js').write_text('window.DATA=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf8')

    for pid, p in data['parts'].items():
        extra = p.get('print')
        print(f"{pid:16} {len(p['t']) // 3:5} треуг. {len(p['e']):5} рёбер {p['volume']:8.2f} см³",
              f"{extra['size']} мм, ~{extra['mass']} г, на столе {extra['bed']} см², круче 45° {extra['steep']} см²" if extra else '')
    print(f"data.js {(OUT / 'data.js').stat().st_size / 1e6:.2f} МБ, раздвижка {moves[-1]} мм")


def readme(data, lang):
    def tr(ru, en, ka):
        return {'ru': ru, 'en': en, 'ka': ka}[lang]

    lines = [tr('Jeep VFD, корпус часов и экрана. Модель от ', 'Jeep VFD clock and display enclosure. Model dated ',
                'Jeep VFD, საათისა და ეკრანის კორპუსი. მოდელის თარიღი ') + data['date'] + '.',
             tr('Черновик: ни разу не напечатан и не примерен.', 'Draft. No print or fit test yet.',
                'ესკიზი. კორპუსი ჯერ არ დაგვიბეჭდავს და არ მოგვირგია.'),
             tr('Материал ASA, не PLA. Единицы — мм. STL уже лежат нужной стороной вниз.',
                'Use ASA. Avoid PLA. Units are mm. STL files are already oriented for printing.',
                'გამოიყენეთ ASA. მოერიდეთ PLA-ს. ზომები მილიმეტრებშია. STL ფაილები უკვე სწორადაა განლაგებული.'), '']
    for key in FILES:
        i, t = data['parts'][key]['print'], data['texts'][lang][key]
        size = ' × '.join(str(c) for c in i['size'])
        volume, mass = i['volume'], i['mass']
        lines += [f"{t['title']}: {i['files'][0]['name']}, {i['files'][1]['name']}",
                  tr(f'  {size} мм, {volume} см³, около {mass} г сплошной печатью',
                     f'  {size} mm, {volume} cm³, about {mass} g at 100% infill',
                     f'  {size} მმ, {volume} სმ³, დაახლოებით {mass} გ სრული შევსებით')]
        if 'warn' in t: lines.append(tr('  ВНИМАНИЕ. ', '  WARNING. ', '  ყურადღება. ') + t['warn'])
        lines += [f'  {a}: {b}' for a, b in t['rows']] + ['']
    lines += [tr('Внешний контур — по модели MJjeep', 'Outer profile based on a model by MJjeep',
                 'გარე კონტურის საფუძველია MJjeep-ის მოდელი') + f', {ORIGIN}, CC BY-NC.',
              tr('Автора указывать, детали не продавать.', 'Credit the author. Do not sell the parts.',
                 'მიუთითეთ ავტორი. დეტალების გაყიდვა აკრძალულია.')]
    return '\r\n'.join(lines)


if __name__ == '__main__':
    main()
