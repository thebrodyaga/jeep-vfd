#!/usr/bin/env python3
"""Делает файлы для завода в hardware/fab: jeep-main-gerber.zip (слои и сверловка) и jeep-main-cpl.csv (где какая деталь стоит). BOM делает bom.py.
Запуск: python3 hardware/tools/fab.py, после pcb_main.py и bom.py. Перед выгрузкой плата проходит проверку KiCad, после — файлы сверяются с платой."""
import csv, glob, json, math, os, re, subprocess, sys, tempfile, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from jlc import ROT, SHIFT, SOCKET
HW = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); APP = '/Applications/KiCad/KiCad.app/Contents'; CLI = f'{APP}/MacOS/kicad-cli'
PY = f'{APP}/Frameworks/Python.framework/Versions/Current/bin/python3'; OUT = f'{HW}/fab'; os.makedirs(OUT, exist_ok=True); bad = 0
run = lambda *a: subprocess.run([CLI, *a], capture_output=True, text=True, check=True)
def fail(*a):
    global bad
    bad += 1; print('ОШИБКА:', *a)
INFO = """
import json, sys, pcbnew as pn
B = pn.LoadBoard(sys.argv[1]); u = pn.ToMM; H = {}; b = B.GetBoardEdgesBoundingBox()
def hole(d, plated): k = f"{'PTH' if plated else 'NPTH'} {u(d):.3f}"; H[k] = H.get(k, 0) + 1
for t in B.GetTracks():
    if t.Type() == pn.PCB_VIA_T: hole(t.GetDrillValue(), True)
for f in B.GetFootprints():
    for p in f.Pads():
        if p.GetDrillSize().x: hole(min(p.GetDrillSize().x, p.GetDrillSize().y), p.GetAttribute() != pn.PAD_ATTRIB_NPTH)
P = {f.GetReference(): [[u(p.GetPosition().x), -u(p.GetPosition().y), p.GetNumber()] for p in f.Pads() if p.GetAttribute() == pn.PAD_ATTRIB_PTH] for f in B.GetFootprints() if f.GetAttributes() & pn.FP_THROUGH_HOLE}
print('JSON' + json.dumps(dict(layers=B.GetCopperLayerCount(), w=u(b.GetWidth()) - .1, h=u(b.GetHeight()) - .1, holes=H, pads=P)))
"""
for b in ('main',):
    pcb = f'{HW}/{b}/jeep-{b}.kicad_pcb'; T = tempfile.mkdtemp(); rep = f'{T}.json'
    run('pcb', 'drc', '--schematic-parity', '--severity-all', '--format', 'json', '-o', rep, pcb); D = json.load(open(rep)); n = sum(len(D[k]) for k in ('violations', 'unconnected_items', 'schematic_parity'))
    if n: fail(b, f'замечаний KiCad {n}, файлы не делаю'); continue
    I = json.loads(subprocess.run([PY, '-c', INFO, pcb], capture_output=True, text=True, check=True).stdout.split('JSON')[1])
    CU = ['F.Cu'] + [f'In{i}.Cu' for i in range(1, I['layers'] - 1)] + ['B.Cu']; LAY = CU + ['F.Paste', 'B.Paste', 'F.SilkS', 'B.SilkS', 'F.Mask', 'B.Mask', 'Edge.Cuts']
    run('pcb', 'export', 'gerbers', '--layers', ','.join(LAY), '--subtract-soldermask', '--no-netlist', '-o', T + '/', pcb)
    run('pcb', 'export', 'drill', '--excellon-separate-th', '-o', T + '/', pcb)
    # ---------- сверка: слои на месте и по порядку, контур и отверстия те же, что на плате
    F = {}
    for p in glob.glob(T + '/*'):
        s = open(p, encoding='utf8').read(); m = re.search(r'TF\.FileFunction,([^*\n]+)', s)
        if m: F[m[1]] = (p, s)
    want = [f'Copper,L{i + 1},' + ('Top' if not i else 'Bot' if i == len(CU) - 1 else 'Inr') for i in range(len(CU))] + ['Paste,Top', 'Paste,Bot', 'Legend,Top', 'Legend,Bot', 'Soldermask,Top', 'Soldermask,Bot', 'Profile,NP', f'Plated,1,{len(CU)},PTH', f'NonPlated,1,{len(CU)},NPTH']
    for w in want:
        if w not in F: fail(b, 'нет слоя', w)
    if len(F) != len(want): fail(b, 'лишние файлы', sorted(set(F) - set(want)))
    for w in want[:len(CU)]:
        if F[w][1].count('G36*') < 1: fail(b, w, 'нет заливки')
    c = [(int(x) / 1e6, int(y) / 1e6) for x, y in re.findall(r'X(-?\d+)Y(-?\d+)D0[12]\*', F['Profile,NP'][1])]; w, h = max(x for x, _ in c) - min(x for x, _ in c), max(y for _, y in c) - min(y for _, y in c)
    if abs(w - I['w']) > .02 or abs(h - I['h']) > .02: fail(b, f'контур {w:.2f} × {h:.2f}, на плате {I["w"]:.2f} × {I["h"]:.2f}')
    H = {}
    for k in want[-2:]:
        tool, dia = None, {}
        for l in F[k][1].splitlines():
            m = re.fullmatch(r'T(\d+)C([\d.]+)', l)
            if m: dia[m[1]] = f"{'PTH' if k.startswith('Plated') else 'NPTH'} {float(m[2]):.3f}"
            elif re.fullmatch(r'T\d+', l): tool = l[1:]
            elif re.match(r'X-?[\d.]+Y-?[\d.]+', l): H[dia[tool]] = H.get(dia[tool], 0) + 1
    if H != I['holes']: fail(b, 'отверстия не сошлись:', H, I['holes'])
    z = f'{OUT}/jeep-{b}-gerber.zip'
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as o: [o.write(F[k][0], os.path.basename(F[k][0])) for k in want]
    # ---------- места деталей: только те, что есть в BOM, плюс гнёзда S3
    pos = f'{T}/pos.csv'; run('pcb', 'export', 'pos', '--format', 'csv', '--units', 'mm', '--side', 'both', '-o', pos, pcb)
    P = {r['Ref']: (float(r['PosX']), float(r['PosY']), 'Top' if r['Side'] == 'top' else 'Bottom', float(r['Rot'])) for r in csv.DictReader(open(pos, encoding='utf8'))}
    for a, q in I['pads'].items():      # у разъёмов в отверстия KiCad считает от ножки 1, завод — от середины ножек
        if a in P: P[a] = (sum(p[0] for p in q) / len(q), sum(p[1] for p in q) / len(q), *P[a][2:])
    for a in SOCKET:
        for i, r in enumerate(SOCKET[a]['refs']):      # ряд — по номеру ножки (P1-…, P2-…), угол — вдоль ряда: 0 лёжа, 90 стоя. От поворота платы S3 не зависит
            s = [(x, y) for x, y, k in I['pads'].get(a, []) if k.startswith(f'P{i + 1}-')]; n = SOCKET[a]['pins']
            if len(s) != n: fail(b, f'{r}: отверстий в ряду {len(s)}, а у гнезда ножек {n}'); continue
            cx, cy = sum(x for x, _ in s) / n, sum(y for _, y in s) / n; ang = round(math.degrees(math.atan2(s[-1][1] - s[0][1], s[-1][0] - s[0][0]))) % 180; t = math.radians(ang)
            want_ = sorted((round(cx + (k - (n - 1) / 2) * 2.54 * math.cos(t), 2), round(cy + (k - (n - 1) / 2) * 2.54 * math.sin(t), 2)) for k in range(n))      # куда встанут ножки гнезда по этой строке
            if any(math.dist(p, q) > .05 for p, q in zip(want_, sorted((round(x, 2), round(y, 2)) for x, y in s))): fail(b, f'{r}: ножки гнезда не попадают в отверстия')
            P[r] = (cx, cy, 'Top', ang)
    part = {r: l['JLCPCB Part #'] for l in csv.DictReader(open(f'{HW}/bom/jeep-{b}.csv', encoding='utf8')) for r in l['Designator'].split(',')}; refs = list(part)
    if set(refs) - set(P): fail(b, 'в BOM есть, а места нет:', sorted(set(refs) - set(P)))
    with open(f'{OUT}/jeep-{b}-cpl.csv', 'w', newline='', encoding='utf8') as o:
        W = csv.writer(o, lineterminator='\n'); W.writerow(['Designator', 'Mid X', 'Mid Y', 'Layer', 'Rotation'])
        for r in refs:
            if r not in P: continue
            x, y, l, a = P[r]; t = math.radians(a); u, v = SHIFT.get(part[r], (0, 0)); x += u * math.cos(t) + v * math.sin(t); y += u * math.sin(t) - v * math.cos(t)
            if l == 'Bottom': a = 180 - a      # завод поворачивает деталь, глядя на её сторону, KiCad — глядя спереди
            W.writerow([r, f'{x:.4f}mm', f'{y:.4f}mm', l, f'{(a + ROT.get(part[r], 0)) % 360:g}'])
    print(f'{b}: слоёв меди {len(CU)}, {w:.1f} × {h:.1f} мм, файлов {len(want)}, отверстий {sum(H.values())}, деталей {len(refs)}, архив {os.path.getsize(z) // 1024} КБ')
print('Файлы сходятся с платами' if not bad else f'Ошибок: {bad}'); sys.exit(bool(bad))
