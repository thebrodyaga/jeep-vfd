#!/usr/bin/env python3
"""Картинка расстановки платы: hardware/pages/9-main-plan.svg. Запускать после pcb_main.py: python3 hardware/tools/plan_main.py"""
import json, os, subprocess, tempfile
HW = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = subprocess.run(['/Applications/KiCad/KiCad.app/Contents/Frameworks/Python.framework/Versions/Current/bin/python3', '-c', 'import tempfile;print(tempfile.gettempdir())'], capture_output=True, text=True).stdout.split()[-1]
D = json.load(open(f'{T}/jeep-main-place.json')); BX = D['box']; K = 9; X = lambda x: round(160 + x * K, 1); Y = lambda y: round(120 + y * K, 1); o = []
NAME = {'F2': ('F2', ''), 'U5': ('U5', ''), 'A1': ('ESP32-S3', 'YD-ESP32-23'), 'U3': ('ESP32-P4', 'ведёт экран'), 'J3': ('J3: экран', ''), 'U101': ('U101', 'часы'), 'U102': ('U102', 'часы'), 'J1': ('J1: провода', ''),
        'D1': ('D1', 'защита от выбросов'), 'C1': ('C1', '100 мкФ'), 'C2': ('C2', '100 мкФ'), 'L1': ('L1', '12→5 В'), 'U1': ('U1', '12→5 В'), 'L3': ('L3', ''), 'D7': ('D7', ''), 'L2': ('L2', '5→3.3 В'), 'D2': ('D2', '')}
COL = {**{r: '#ffe2bf' for r in 'U5 F2 R29 R30 R31 R32 R33 R34 C31 C32 C33'.split()}, 'A1': '#bbdefb', 'U3': '#c5cae9', 'J3': '#ffe0b2', 'U101': '#c8e6c9', 'U102': '#c8e6c9', 'J1': '#ffe0b2', 'U1': '#ffcdd2', 'L1': '#ffcdd2', 'L2': '#ffcdd2', 'U2': '#ffcdd2', 'D1': '#ffcdd2', 'D2': '#ffcdd2', 'C1': '#ffcdd2', 'C2': '#ffcdd2'}
def t(x, y, s, n=13, w='normal', c='#222', a='middle', r=0): o.append(f'<text x="{x}" y="{y}" font-size="{n}" font-weight="{w}" fill="{c}" text-anchor="{a}"' + (f' transform="rotate({r} {x} {y})"' if r else '') + f'>{s}</text>')
o.append('<path d="M' + 'L'.join(f'{X(x)} {Y(y)}' for x, y in D['edge']) + 'Z" fill="#e8f5e9" stroke="#2e7d32" stroke-width="3"/>')
(LX, LY), (VX, VY), S3Y, ANT = D['lcd'], D['vfd'], D['s3'], D['ant']      # угол экрана, середина стекла, S3 и зона без меди — из pcb_main.py
o.append(f'<rect x="{X(LX + 17.6)}" y="{Y(106.5)}" width="{42.6 * K}" height="{Y(LY + 81.84) - Y(106.5)}" fill="#fff3e0" stroke="#ef6c00" stroke-dasharray="5 4"/>'); t(X(LX + 38.93), Y(110.6), 'здесь проходит шлейф экрана', 14, c='#bf5600')
BX = {r: b for r, b in BX.items() if r != 'DS101'}      # стекло с другой стороны, рисуем контуром
for r, (a, b, c, d) in sorted(BX.items(), key=lambda q: -(q[1][2] - q[1][0]) * (q[1][3] - q[1][1])):
    o.append(f'<rect x="{X(a)}" y="{Y(b)}" width="{round((c - a) * K, 1)}" height="{round((d - b) * K, 1)}" fill="{COL.get(r, "#eeeeee")}" stroke="#555" stroke-width="1" rx="2"/>'); mx, my = (X(17), Y(S3Y + 2)) if r == 'A1' else (X((a + c) / 2), Y((b + d) / 2))      # у S3 надпись там, где под ним нет деталей
    if r in NAME:
        n, s = NAME[r]; rot = -90 if d - b > (c - a) * 1.4 or r == 'A1' else 0; big = 19 if r in ('A1', 'U3') else 13; k = 16 if s else 0
        if rot: t(mx - k / 2 + 4, my, n, big, 'bold', r=-90); s and t(mx + k / 2 + (8 if big > 13 else 4), my, s, big - 4, c='#444', r=-90)
        else: t(mx, my - k / 2 + 5, n, big, 'bold'); s and t(mx, my + k / 2 + (10 if big > 13 else 5), s, max(11, big - 4), c='#444')
    else: t(mx, my + 3, r, 9, c='#555', r=-90 if d - b > c - a else 0)

for x, y in D['holes']: o.append(f'<circle cx="{X(x)}" cy="{Y(y)}" r="{round(1.55 * K, 1)}" fill="#fff" stroke="#333" stroke-width="2"/>')
for x, y, w, h, c, d in ((LX, LY, 77.86, 81.84, '#1565c0', '10 6'), (VX - 27.5, VY - 12.5, 55, 25, '#1b5e20', '10 6')): o.append(f'<rect x="{X(x)}" y="{Y(y)}" width="{w * K}" height="{h * K}" fill="none" stroke="{c}" stroke-width="2.5" stroke-dasharray="{d}"/>')
for y, n, k in ((VY - 13.97, 16, 8.5), (VY + 13.97, 18, 8.5)):
    for i in range(n): o.append(f'<circle cx="{X(VX + (i + (n == 16)) * 2.54 - k * 2.54)}" cy="{Y(y)}" r="6" fill="#fff" stroke="#1b5e20" stroke-width="2"/>')
for y in (S3Y - 12.7, S3Y + 12.7):
    for i in range(22): o.append(f'<circle cx="{X(68.5 - 2.54 * i)}" cy="{Y(y)}" r="5" fill="#fff" stroke="#0d47a1" stroke-width="1.5"/>')
o.append(f'<rect x="{X(ANT[0])}" y="{Y(ANT[1])}" width="{(75.7 - ANT[0]) * K:.0f}" height="{(ANT[3] - ANT[1]) * K:.0f}" fill="#fffde7" stroke="#f9a825" stroke-dasharray="5 4"/>'); t(X(70.6) + 4, Y(S3Y), 'антенна: без меди', 12, c='#8d6e00', r=-90); t(X(13.3) + 4, Y(S3Y), 'USB-C', 12, 'bold', r=-90)
h = int(Y(115.4) + 110); w = int(X(78) + 40); t(20, 40, 'Плата за часами и экраном: вид сзади, крышка снята', 22, 'bold', a='start'); t(20, 66, 'В масштабе. Пунктир — то, что с другой стороны: зелёный — стекло часов, синий — экран. S3 стоит в гнёздах, детали под ней ниже 3 мм.', 13, c='#555', a='start')
for i, q in enumerate(('Голубое — контроллеры, зелёное — драйверы часов, оранжевое — разъёмы, красное — питание, серое — мелочь.', 'Белые кружки: с зелёным краем — ножки стекла, с синим — гнёзда S3, большие — винты M2.5.')): t(20, h - 44 + 20 * i, q, 13, c='#555', a='start')
open(f'{HW}/pages/9-main-plan.svg', 'w', encoding='utf8').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" font-family="Helvetica, Arial, sans-serif"><rect width="100%" height="100%" fill="#fff"/>' + '\n'.join(o) + '</svg>\n'); print(w, h)
