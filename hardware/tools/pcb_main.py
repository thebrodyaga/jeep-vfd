#!/usr/bin/env python3
"""Рисует плату hardware/main/jeep-main.kicad_pcb: расстановка, дорожки, заливки. Четыре слоя: детали и дорожки, масса, питание (+3V3 и +5V), дорожки и масса. Дорожки ищет route.c, собирается сам.
Запуск питоном из KiCad: /Applications/KiCad/KiCad.app/Contents/Frameworks/Python.framework/Versions/Current/bin/python3 hardware/tools/pcb_main.py
Вид сзади, со стороны крышки (слой F.Cu = задняя сторона, там все детали; спереди только стекло часов). Ноль — левый верхний угол платы, мм. Перезаписывает плату."""
import json, math, os, subprocess, sys, tempfile, xml.etree.ElementTree as ET
import pcbnew as pn
HW = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); APP = '/Applications/KiCad/KiCad.app/Contents'; CLI = f'{APP}/MacOS/kicad-cli'
FPL = f'{APP}/SharedSupport/footprints'; LIB = f'{HW}/lib/jeep.pretty'; OUT = f'{HW}/main/jeep-main.kicad_pcb'; mm = pn.FromMM; un = pn.ToMM
W, H, R = 70.0, 106.5, 3.2                       # прямоугольник по контуру коробки. Слева на картинке, справа от водителя, он кончается на 82.4 мм от края лица: дальше стенка крышки. Снизу дальше нельзя: там загибается шлейф экрана
NOTCH = (20.53, 103.5, 35.53)                    # вырез снизу под шлейф: слева, верх, справа. Внутренние углы R1
# Координаты корпуса (enclosure/, X слева направо, если смотреть на лицо, Y вверх от низа крышки): X = 82.38 − x, Y = 121.39 − y
MID, S3Y, P4Y = 36.89, 45.29, 79.3                # средние винты, середина S3 (по корпусу 76.1), середина P4. Детали под S3 и рядом с P4 считаются от них и едут вместе с ними. Верхнее гнездо S3 стоит посередине между ножками стекла и головкой среднего винта, туда-сюда по 0.55 мм
HOLES = [(x, y) for y in (R, MID, 101.3) for x in (R, W - R)]      # шесть винтов M2.5, головка до 5 мм, стойки рамки 6.2. Места те же, что у стоек рамки в enclosure/
arc = lambda cx, cy, r, a, b: [(round(cx + r * math.cos(math.radians(a + (b - a) * k / 6)), 3), round(cy + r * math.sin(math.radians(a + (b - a) * k / 6)), 3)) for k in range(7)]
OUTLINE = [arc(W - R, R, R, 270, 360), arc(W - R, H - R, R, 0, 90), [(NOTCH[2], H)], arc(NOTCH[2] - 1, NOTCH[1] + 1, 1, 0, -90), arc(NOTCH[0] + 1, NOTCH[1] + 1, 1, -90, -180), [(NOTCH[0], H)], arc(R, H - R, R, 90, 180), arc(R, R, R, 180, 270)]      # по часовой стрелке: дуги по семь точек и прямые углы, между ними прямые. Внешние углы скруглены вокруг винтов
EDGE = [p for q in OUTLINE for p in q]
LCD = (-10.9, 29.355)                            # левый верхний угол экрана, от него стоит J3. Поднят на 4 мм 2026-12-27, раньше шлейф задевал зацеп лица. По высоте J3 на 2 мм ниже места, куда при плате на 16.5 мм от лица приходит натянутый шлейф: это его запас. Глубже плата — ниже J3
VFD = (38.03, 15.93)                             # середина стекла часов: на 10 мм левее середины окна, если смотреть на лицо
DATE = '2026-12-27'
ROWS = [(14, S3Y + s * 12.7 - 1.15, 69.7, S3Y + s * 12.7 + 1.15) for s in (-1, 1)] + [(15.2, .3, 60.9, 3.3), (15.2, 28.5, 60.9, 31.1)]      # ряды ножек: гнёзда S3 и стекло. Деталям тут нельзя
ANT = (65.5, S3Y - 11, W, S3Y + 11)              # антенна S3 выступает за край платы на 5.7 мм, у края меди нет ни на одном слое
AX = 64.4                                        # ось преобразователя 12 → 5 В: полоса между S3 и P4
U5 = lambda x, y: (33 + x, S3Y - 1.39 + y)               # защита питания часов, от середины U5
BL = 3                                           # подсветка экрана
V5IN = [(.4, .4), (W - .4, .4), (W - .4, 50.5), (35.5, 50.5), (35.5, AX - 1.5), (14, AX - 1.5), (14, 50.5), (.4, 50.5)]      # +5V в слое питания: верх платы и спуск к выходу преобразователя, остальное +3V3
BIG = {  # x, y, угол. Все детали расставлены вручную
    'DS101': (*VFD, 180), 'A1': (68.5, S3Y, 270), 'U3': (34.1, P4Y, 0), 'J3': (LCD[0] + 38.95, LCD[1] + 67.1, 0), 'J1': (65.45, 90.9, 90),
    # часы: за стеклом, симметрично его середине
    'U101': (45.83, 15.93, 0), 'U102': (30.23, 15.93, 180), 'C102': (40.23, 13.6, 90), 'C101': (40.23, 18.26, 270), 'C103': (35.83, 13.6, 90), 'C104': (35.83, 18.26, 270),
    'D101': (15.5, 15.93, 270), 'D102': (11.5, 15.93, 90), 'R102': (60.56, 13.6, 90), 'C105': (60.56, 18.26, 270), 'R101': (64.56, 15.93, 90),
    # 12 → 5 В: на одной оси, ток идёт справа налево
    'C2': (61.9, AX + .1, 0), 'C3': (47.4, AX, 270), 'C4': (44.5, AX, 270), 'U1': (39.5, AX, 180), 'C5': (34.8, AX, 270), 'L1': (30.4, AX - .6, 180), 'C6': (25.5, AX, 270), 'C7': (23, AX, 270), 'C8': (20.5, AX, 270), 'C9': (18.45, AX, 270), 'TP1': (16.3, AX, 0),
    'R4': (35.45, AX - 3.75, 0), 'R5': (38.55, AX - 3.75, 0), 'R3': (42.6, AX - 3.75, 0), 'R1': (8.6, 36.3, 90),      # R1 греется: он у края, рядом с ножками накала, не под S3
    # 5 → 3.3 В: у края, где у S3 USB. До края от корпусов не меньше 2.5 мм: так просит JLCPCB
    'U2': (6.6, 47.55, 270), 'C10': (3.5, 47.55, 270), 'C11': (9.2, 48.4, 270), 'L2': (7.1, 54.4, 270), 'C12': (3.8, 61.4, 270), 'C13': (6.3, 61.4, 270), 'R28': (8, 43.5, 90), 'R27': (9.6, 43.5, 270), 'C30': (11.2, 43.5, 270), 'TP2': (9.9, 63.2, 0),
    # под S3: только низкое и холодное. Резисторы линий — под своими ножками
    **{r: (68.5 - 2.54 * (k - 1), S3Y - 9.4, 270) for r, k in (('R9', 4), ('R8', 5), ('R7', 6), ('R6', 7), ('R20', 10), ('R21', 11), ('R18', 12), ('R19', 13), ('R16', 15))}, 'C14': (17.7, S3Y - 8.99, 270),
    **{r: (x, y + o, a) for q, y in (('R14 C16 D6 R15', S3Y - .99), ('R11 C15 D5 R12', S3Y + 6.41)) for r, (x, o, a) in zip(q.split(), ((54.7, -.9, 180), (54.7, .9, 180), (58.5, 0, 0), (62.3, 0, 0)))},
    'U5': (*U5(0, 0), 0), 'C31': (*U5(-2.7, -3.85), 180), 'C32': (*U5(2.6, -3.85), 0), 'R31': (*U5(-3.6, -1.4), 0), 'R32': (*U5(-3.6, .2), 0), 'R33': (*U5(-3.6, 1.8), 180), 'C33': (*U5(3.9, -.8), 0), 'R34': (*U5(3.7, 1.15), 0),
    'F2': (*U5(-8.5, 3), 90), 'R30': (30.4, S3Y + 9.21, 180), 'R29': (38.6, S3Y + 9.21, 180),
    # вход 12 В
    'C1': (52.8, 75.65, 270), 'D2': (52.45, 85.35, 0), 'D1': (55.4, 97.5, 0), 'D3': (60.6, 75.4, 270), 'R13': (59.15, 80.4, 180), 'R10': (59.15, 83.9, 180),
    # P4 и экран
    'C20': (19.9, P4Y - 9.72, 270), 'C19': (17.8, P4Y - 9.02, 270), 'C18': (15.3, P4Y - 9.02, 270), 'R17': (17.6, P4Y - 4.1, 0), 'C17': (17.6, P4Y - 2.2, 180),
    'C22': (38.7, 94.6, 180), 'C21': (38.7, 96.4, 180), 'R22': (17.2, 95.5, 180), **{r: (41.6, 94.4 + 2.6 * i, 0) for i, r in enumerate(('TP3', 'TP4', 'TP5', 'TP6', 'TP7'))},
    'U4': (10, 88 + BL, 0), 'L3': (10, 84.2 + BL, 180), 'D7': (5.8, 87.2 + BL, 90), 'C23': (13.7, 86.6 + BL, 270), 'C24': (7.4, 92.2 + BL, 0), 'R23': (12, 90.6 + BL, 0)}      # C23 и C24 вплотную к U4 (TI, p. 16)
TALL = {'C1': 10.5, 'C2': 10.5, 'L1': 5.8, 'D1': 5, 'L2': 4.2}      # выше 3 мм, до верха детали: D1 по даташиту Vishay 88387, остальные по моделям KiCad. Модуль P4 не измерен, до крышки над ним 16 мм
SP, S3P, V5 = '/1 · Питание/', '/3 · Экранный P4/', '+5V'
up = lambda P, d: [(x, y + d) for x, y in P]
POUR = {  # заливки на стороне деталей: токи преобразователей и вход
    SP + 'IGN_F': [[(54.9, 83.6), (57.6, 83.6), (57.6, 88), (61, 89.6), (66.35, 89.6), (66.35, 92.2), (63.1, 92.2), (63.1, 98.9), (60.8, 98.9), (60.8, 91.2), (57.5, 89.4), (54.9, 87.1)]],
    SP + 'VIN_BUCK': [[(48.1, 87.1), (50.8, 87.1), (50.8, 82.5), (51.45, 81.8), (51.45, 74.4), (54.5, 74.4), (54.5, 69.7), (52.3, 68.7), *up([(52.3, -2.4), (43.5, -2.4), (43.5, -1.2), (41.1, -1.1), (41.1, 1.05), (43.5, .9), (43.7, -.1), (49.05, -.1)], AX), (49.05, 70.6), (48.1, 71.6)]],
    'Net-(U1-SW)': [up([(31.55, -2.8), (33.3, -2.8), (33.3, .2), (35.4, .2), (35.4, 1.3), (37.9, 1.5), (37.9, 2.3), (35.4, 2.8), (31.55, 2.8)], AX)],
    '+5V': [up([(17.7, -2.1), (19.4, -4.4), (26.5, -4.4), (27.5, -2.9), (29.25, -2.9), (29.25, 2.9), (27.5, 2.9), (26.7, -.6), (17.7, -.6)], AX), [(2.4, 47.3), (2.4, 43.9), (7.05, 43.9), (7.05, 47.3)]],
    'Net-(U2-SW)': [[(3.4, 52.5), (3.4, 50.3), (6.3, 50), (6.3, 48.3), (6.9, 48.3), (7, 49.8), (8.5, 48.8), (9.8, 48.8), (10.8, 50.3), (10.8, 52.5)]],
    '+3V3': [[(2.7, 60.6), (2.7, 56.2), (11.5, 56.2), (11.5, 60.6)], up([(14.3, -9.6), (14.3, -11.4), (25.8, -11.4), (26.3, -10.9), (26.3, -9.1), (20.7, -9.1), (20.2, -9.9)], P4Y), up([(10.95, 82.4), (14.6, 82.4), (14.6, 85.7), (12.5, 85.9), (11.4, 87.5), (10.4, 87.5), (10.4, 87.2), (10.95, 86.4)], BL)],
    'Net-(D7-A)': [up([(4.9, 82.4), (9.1, 82.4), (9.1, 87.15), (9.6, 87.2), (9.6, 87.5), (8.6, 87.5), (7.7, 86.5), (4.9, 86.5)], BL)],
    '/4 · Экран/BL_A': [up([(4.9, 87.9), (6.7, 87.9), (6.7, 93.1), (4.9, 93.1)], BL)],
    'GND': [up([(38.15, -3.4), (40.85, -3.4), (40.85, 3.4), (38.15, 3.4)], AX)]}      # под U1: переходы за краем пасты, медь к ним сплошная
PB, JT = P4Y + 11, LCD[1] + 65.25                # низ площадок P4 и середина площадок J3: между ними идут пары DSI
VIAS = {  # переходы вручную: тепло, большие токи. Под U1 двенадцать, все вне окна пасты: припой в них не уйдёт
    'GND': [(39.5 + x, AX + y) for x in (-.95, 0, .95) for y in (-2.95, -2.1, 2.1, 2.95)] + [(58.1, y) for y in (93.5, 95.5, 97.5, 99.5, 101.5)] + [(54.8, y) for y in (78, 79.4, 80.8)] + [(x, AX + 2.9) for x in (20.5, 21.75, 23, 24.25, 25.5, 44.5, 46.8, 48)]
        + [(4.85, 47.95), (4.85, 48.9), (3.8, 64.1), (6.3, 64.1), (15.3, P4Y - 6.3), (17.8, P4Y - 6.3), (19.9, P4Y - 7.6), (26.6, P4Y - 11.5), (10, 88 + BL), (30.47, PB + 1.12)],
    '+5V': [(x, AX - 3.8) for x in (20.5, 21.75, 23, 24.25, 25.5)] + [(x, 44.8) for x in (3.1, 4.3, 5.5)], '+3V3': [(x, 59.9) for x in (8.2, 9.4, 10.6)] + [(x, P4Y + y) for x in (21.6, 22.6) for y in (-10.7, -9.7)] + [(12.9, 83.1 + BL), (14, 83.1 + BL)]}
TRACKS = []                                      # вручную: цепь, слой, ширина, точки
DW = .25                                         # пары DSI: дорожка 0.25, зазор 0.25, до массы 0.21 (обычный состав JLCPCB, 7628): около 100 Ом по расчёту поля
for n, p in (('D1P', [(27.1, .2), (27.8, .9)]), ('D1N', [(28.1, .2), (28.3, .4)]), ('CLKP', [(30.1, .55), (29.3, 1.35)]), ('D0P', [(31.1, 1.7), (30.8, 2)]), ('D0N', [(32.1, .2), (31.6, .7), (31.6, 1.9), (31.3, 2.2)])):
    TRACKS.append((S3P + 'DSI_' + n, 0, DW, [(p[0][0], PB - 1)] + up(p, PB) + [(p[-1][0], JT)]))      # y — от низа площадок P4
# P и N у P4 и экрана в разном порядке: CLKN проходит под CLKP по другой стороне. Рядом с обоими переходами — переход на массу, (30.47, PB + 1.12)
CN = [(29.1, PB + .65), (30.05, PB + 2.05)]; TRACKS += [(S3P + 'DSI_CLKN', l, DW, p) for l, p in ((0, [(29.1, PB - 1), CN[0]]), (1, [CN[0], (30.05, PB + 1.6), CN[1]]), (0, [CN[1], (29.8, PB + 2.3), (29.8, JT)]))]; VIAS[S3P + 'DSI_CLKN'] = CN
WIDTH = {'+5V': .5, '+3V3': .3, SP + 'IGN_F': .5, '+12V_VFD': .3, '/5 · Часы/FIL+': .4, 'Net-(D101-K)': .4, '+3V3_S3': .3, 'GND': .3, '/4 · Экран/BL_A': .3, '/4 · Экран/BL_K': .3, 'Net-(U1-BOOT)': .3, 'Net-(U2-BST)': .3, SP + 'ILL': .3, SP + 'PRK': .3}
VP = '/6 · Защита VFD/'
WIDTH.update({'/VFD_RAW': .4, VP+'VFD_R': .5, VP+'VFD_F': .5, VP+'VFD_IN': .3})
CLR, VIA, DRILL = .2, .6, .3
S3CLR = .4                                       # от ножек S3 до чужих дорожек и до заливок с 12 В: рядом с ними паяют, а на проводе машины бывают выбросы
HV = [SP + n for n in ('IGN_F', 'VIN_BUCK', 'ILL', 'PRK')] + ['+12V_VFD', '/VFD_RAW', VP + 'VFD_R', VP + 'VFD_F', VP + 'VFD_IN']      # цепи с напряжением бортсети
pro = f'{HW}/main/jeep-main.kicad_pro'; J = json.load(open(pro))      # правила: с запасом от пределов JLCPCB
J.setdefault('board', {}).setdefault('design_settings', {})['rules'] = dict(min_clearance=.15, min_track_width=.15, min_via_diameter=.5, min_via_annular_width=.13, min_through_hole_diameter=.3,
    min_hole_to_hole=.25, min_hole_clearance=.25, min_copper_edge_clearance=.3, min_silk_clearance=0, min_text_height=.8, min_text_thickness=.08, min_resolved_spokes=2)      # с одной перемычкой площадка держится на волоске
J['net_settings'] = dict(classes=[dict(name='Default', clearance=CLR, track_width=.2, via_diameter=VIA, via_drill=DRILL, priority=2147483647)], meta=dict(version=4))
json.dump(J, open(pro, 'w'), indent=2, ensure_ascii=False)
isHV = lambda q: '(' + ' || '.join(f"{q}.NetName == '{n}'" for n in HV) + ')'
RULES = [('12 В у ножек S3', f"A.memberOfFootprint('A1') && {isHV('B')}"),
         ('площадки 12 В и площадки соседних деталей', f"A.Type == 'Pad' && B.Type == 'Pad' && A.Parent != B.Parent && {isHV('A')} && !{isHV('B')}")]      # их проверяет KiCad. Дорожкам под маской хватает общих 0.2
open(f'{HW}/main/jeep-main.kicad_dru', 'w', encoding='utf8').write('(version 1)\n' + ''.join(f'(rule "{n}"\n  (condition "{c}")\n  (constraint clearance (min {S3CLR}mm)))\n' for n, c in RULES))

# ---------- свои посадочные места
def fp(name, descr, pads, box, court=True, attr='smd', silk=()):
    o = [f'(footprint "{name}" (version 20240108) (generator "pcb_main.py") (layer "F.Cu") (descr "{descr}") (attr {attr})',
         '(property "Reference" "REF**" (at 0 0 0) (layer "F.SilkS") (hide yes) (effects (font (size 1 1) (thickness 0.15))))', f'(property "Value" "{name}" (at 0 2 0) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))']
    for n, x, y, w, h, drill in pads:
        o.append(f'(pad "{n}" thru_hole {"circle" if w == h else "oval"} (at {x:.3f} {y:.3f}) (size {w} {h}) (drill {drill}) (layers "*.Cu" "*.Mask"))' if drill else f'(pad "{n}" smd rect (at {x:.3f} {y:.3f}) (size {w} {h}) (layers "F.Cu" "F.Paste" "F.Mask"))')
    for l, w, g in (('F.Fab', .1, 0), ('F.CrtYd', .05, .25)):
        if l == 'F.Fab' or court: o.append(f'(fp_rect (start {box[0] - g:.3f} {box[1] - g:.3f}) (end {box[2] + g:.3f} {box[3] + g:.3f}) (stroke (width {w}) (type solid)) (fill no) (layer "{l}"))')
    o += silk
    open(f'{LIB}/{name}.kicad_mod', 'w', encoding='utf8').write('\n'.join(o) + '\n)\n')
# TI DRC0010J, 4218878/B. Паста на EP двумя окнами. Четыре выступа принадлежат выводу 11.
pins5 = [(i, -1.4, (i-3)*.5, .6, .24, 0) for i in range(1,6)] + [(i, 1.4, (8-i)*.5, .6, .24, 0) for i in range(6,11)]
ep = ['(pad "11" smd rect (at 0 0) (size 1.65 2.4) (layers "F.Cu" "F.Mask"))']
ep += [f'(pad "11" smd rect (at {x} {y}) (size 0.25 0.5) (layers "F.Cu" "F.Mask"))' for x in (-.25,.25) for y in (-1.45,1.45)]
ep += [f'(pad "" smd rect (at 0 {y}) (size 1.50 1.06) (layers "F.Paste"))' for y in (-.63,.63)]
ep.append('(fp_circle (center -1.5 -1.56) (end -1.36 -1.56) (stroke (width 0.10) (type solid)) (fill solid) (layer "F.SilkS"))')
fp('TI_DRC0010J', 'TPS26621DRCR, SLVSDT4F DRC0010J, 0.5 mm. Pin 11 RTN', pins5, (-1.7,-1.7,1.7,1.7), silk=ep)
fp('Littelfuse_1812L020_60DR', 'Littelfuse 1812L p.6, gap 3.45 mm', [(i,x,0,1.78,3.15,0) for i,x in [(1,-2.615),(2,2.615)]], (-3.505,-1.705,3.505,1.705))
fp('D_DO-218AB', 'SM8S, Vishay 88387 p. 5: площадки 9.80 x 10.70 и 2.15 x 2.60, всего 15.30. 1 катод, 2 анод, он же подошва', [('1', 6.575, 0, 2.15, 2.6, 0), ], (-7.65, -5.35, 7.65, 5.35), silk=['(pad "2" smd rect (at -2.75 0) (size 9.8 10.7) (layers "F.Cu" "F.Paste" "F.Mask") (zone_connect 2))', '(fp_line (start 4.6 -2.5) (end 4.6 2.5) (stroke (width 0.3) (type solid)) (layer "F.SilkS"))'])      # черта — катод
P4 = [(k, -12, -8 + k - 1) for k in range(1, 18)] + [(k, -10 + k - 18, 10) for k in range(18, 39)] + [(k, 12, 8 - (k - 39)) for k in range(39, 56)] + [(k, 10 - (k - 56), -10) for k in range(56, 77)]
fp('ESP32-P4-Core', 'Waveshare, 24 x 20, шаг 1 мм, места ножек по чертежу docs.waveshare.com. Площадки 2.0 x 0.7 — как в библиотеке JLCPCB, C56406906', [(n, x, y, *((2, .7) if abs(x) == 12 else (.7, 2)), 0) for n, x, y in P4], (-13, -11, 13, 11), silk=['(fp_circle (center -12.3 -10.3) (end -11.95 -10.3) (stroke (width 0.1) (type solid)) (fill solid) (layer "F.SilkS"))'])      # точка — ножка 1
S = 2.54
fp('YD-ESP32-23', 'VCC-GND, 63.5 x 28, антенной вверх, USB вниз. Ставится в два гнезда 1x22, высота 8.5 мм. Размеры сверил владелец на своей плате: до +0.5 мм, от края до первой ножки 7.2-7.5. Площадки узкие вдоль ряда: между ними проходит 12 В', [(f'P{1 if s < 0 else 2}-{k}', s * 12.7, S * (k - 1), 1.9, 1.4, 1) for s in (-1, 1) for k in range(1, 23)], (-14, -7.2, 14, 56.3), court=False, attr='through_hole')
ROW = 11 * S / 2
VX = {f'V{k}': (round(8.5 * S - k * S, 3), -ROW) for k in range(1, 17)}
VX.update({f'N{k}': (round(8.5 * S - (k - 1) * S, 3), ROW) for k in range(1, 19)})
def glass():
    o = ['(footprint "VFD_Futaba_4-BT-02" (version 20240108) (generator "pcb_main.py") (layer "F.Cu")',
         '(descr "Стекло штатных часов Futaba 4-BT-02ZLS. Шаг 2.54, ряды 27.94, стекло 55 x 25 x 6, до платы 5 мм. Размеры: docs/clock.md") (attr through_hole exclude_from_pos_files)',
         '(property "Reference" "REF**" (at 0 -11 0) (layer "F.SilkS") (hide yes) (effects (font (size 1 1) (thickness 0.15))))',
         '(property "Value" "VFD" (at 0 11 0) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))']
    for n, (x, y) in VX.items(): o.append(f'(pad "{n}" thru_hole {"rect" if n == "N1" else "circle"} (at {x} {y}) (size 1.7 1.7) (drill 1) (layers "*.Cu" "*.Mask"))')
    ln = lambda x0, y0, x1, y1, l, w: o.append(f'(fp_line (start {x0} {y0}) (end {x1} {y1}) (stroke (width {w}) (type solid)) (layer "{l}"))')
    box = lambda x0, y0, x1, y1, l, w: o.append(f'(fp_rect (start {x0} {y0}) (end {x1} {y1}) (stroke (width {w}) (type solid)) (fill no) (layer "{l}"))')
    box(-27.5, -12.5, 27.5, 12.5, 'F.Fab', .1); box(-31.7, 8.3, -27.5, 10.5, 'F.Fab', .1)
    for x in (-27.5, 27.5): ln(x, -5.7, x, 12.5, 'F.SilkS', .15)      # разрыв у ножек S3
    ln(-24.5, -12.5, 24.5, -12.5, 'F.SilkS', .15); ln(-27.5, 12.5, 27.5, 12.5, 'F.SilkS', .15)      # верхние углы открыты: там винты
    box(-20.2, -15.1, 20.2, -12.85, 'F.CrtYd', .05); box(-22.7, 12.85, 22.7, 15.1, 'F.CrtYd', .05)
    o.append(')'); open(f'{LIB}/VFD_Futaba_4-BT-02.kicad_mod', 'w', encoding='utf8').write('\n'.join(o) + '\n')
glass()
f = pn.FootprintLoad(f'{FPL}/Connector_FFC-FPC.pretty', 'Hirose_FH12-24S-0.5SH_1x24-1MP_P0.50mm_Horizontal')
for p in f.Pads():
    if p.GetNumber() != 'MP': p.SetNumber(str(25 - int(p.GetNumber())))      # ножка 1 справа: шлейф загнут назад
f.SetFPID(pn.LIB_ID('jeep', 'FFC_24_Newhaven_rev')); f.SetLibDescription('Площадки Hirose FH12/FH12A, нумерация обратная: шлейф экрана загнут назад, ножка 1 справа, если смотреть на разъём входом вниз'); pn.PCB_IO_KICAD_SEXPR().FootprintSave(LIB, f)
fp('WIRES_4_P3.5', 'Провода под пайку: 4 отверстия 1.4, шаг 3.5', [(str(k + 1), 3.5 * k, 0, 2.6, 2.6, 1.4) for k in range(4)], (-1.3, -1.3, 11.8, 1.3), attr='through_hole')      # J1
SCREW = 'MountingHole_3.1mm_M2.5'                 # под винты платы. У KiCad 2.7, но стойки рамки печатаются с допуском ±0.3 мм. Больше 3.1 нельзя: плата опирается на втулку Ø3.5
open(f'{LIB}/{SCREW}.kicad_mod', 'w', encoding='utf8').write('\n'.join((
    f'(footprint "{SCREW}" (version 20240108) (generator "pcb_main.py") (layer "F.Cu") (descr "Отверстие 3.1 мм под винт M2.5, без металлизации. Как MountingHole_2.7mm_M2.5 из KiCad, шире только само отверстие") (attr exclude_from_pos_files exclude_from_bom)',
    '(property "Reference" "REF**" (at 0 -3.65 0) (layer "F.SilkS") (hide yes) (effects (font (size 1 1) (thickness 0.15))))', f'(property "Value" "{SCREW}" (at 0 3.65 0) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))',
    '(fp_circle (center 0 0) (end 2.7 0) (stroke (width 0.15) (type solid)) (fill no) (layer "Cmts.User"))', '(fp_circle (center 0 0) (end 2.95 0) (stroke (width 0.05) (type solid)) (fill no) (layer "F.CrtYd"))',
    '(pad "" np_thru_hole circle (at 0 0) (size 3.1 3.1) (drill 3.1) (layers "*.Cu" "*.Mask"))')) + '\n)\n')
open(f'{HW}/main/fp-lib-table', 'w').write('(fp_lib_table\n  (version 7)\n  (lib (name "jeep") (type "KiCad") (uri "${KIPRJMOD}/../lib/jeep.pretty") (options "") (descr "Детали проекта Jeep VFD"))\n)\n')

# ---------- детали и цепи из схемы
xml = tempfile.mktemp('.xml'); subprocess.run([CLI, 'sch', 'export', 'netlist', '--format', 'kicadxml', '-o', xml, f'{HW}/main/jeep-main.kicad_sch'], capture_output=True, check=True)
root = ET.parse(xml).getroot(); OX = OY = 60; V = lambda x, y: pn.VECTOR2I(mm(OX + x), mm(OY + y))
B = pn.BOARD(); B.SetFileName(OUT); B.SetCopperLayerCount(4); NET = {}
for n in root.iter('net'): NET[n.get('name')] = pn.NETINFO_ITEM(B, n.get('name')); B.Add(NET[n.get('name')])
of = {(x.get('ref'), x.get('pin')): n.get('name') for n in root.iter('net') for x in n.iter('node')}; F = {}
for c in root.iter('comp'):
    ref = c.get('ref'); lib, name = c.find('footprint').text.split(':'); f = pn.FootprintLoad(LIB if lib == 'jeep' else f'{FPL}/{lib}.pretty', name)
    f.SetFPID(pn.LIB_ID(lib, name)); f.SetReference(ref); f.SetValue(c.find('value').text)
    for q in c.find('fields'):
        if q.get('name') not in ('Footprint', 'Datasheet', 'Reference', 'Value') and q.text: f.SetField(q.get('name'), q.text); f.GetField(q.get('name')).SetVisible(False)
    st = c.find('sheetpath').get('tstamps').rstrip('/'); f.SetPath(pn.KIID_PATH(f"{st}/{c.find('tstamps').text.split()[0]}"))
    for p in f.Pads():
        if (ref, p.GetNumber()) in of: p.SetNet(NET[of[ref, p.GetNumber()]])
    f.Value().SetVisible(False); t = f.Reference(); t.SetTextSize(pn.VECTOR2I(mm(.8), mm(.8))); t.SetTextThickness(mm(.12)); f.SetPosition(V(0, 0)); F[ref] = f
    if ref == 'DS101': B.Add(f); f.Flip(V(0, 0), pn.FLIP_DIRECTION_LEFT_RIGHT)      # стекло — со стороны лица
def shape(f, a):   # габарит детали при угле a, относительно её нуля
    f.SetPosition(V(0, 0)); f.SetOrientationDegrees(a); f.BuildCourtyardCaches(); c = f.GetCourtyard(pn.F_CrtYd); b = c.BBox() if c.OutlineCount() else f.GetBoundingBox(False)
    return un(b.GetLeft()) - OX, un(b.GetTop()) - OY, un(b.GetRight()) - OX, un(b.GetBottom()) - OY

# ---------- расстановка и её проверка: наезды, ряды ножек, винты, высота
box = {r: tuple(p + q for p, q in zip(shape(F[r], a), (x, y, x, y))) for r, (x, y, a) in BIG.items()}; s3 = box['A1']
hit = lambda b, c: min(b[2], c[2]) - max(b[0], c[0]) > .01 and min(b[3], c[3]) - max(b[1], c[1]) > .01
flat = [r for r in BIG if r not in ('A1', 'DS101')]; bad = [f'нет места: {r}' for r in F if r not in BIG] + [f'{q} наезжает на {r}' for i, r in enumerate(flat) for q in flat[:i] if hit(box[q], box[r])]
for r in flat:
    b = box[r]; h = TALL.get(r, 3)
    if any(hit(b, q) for q in ROWS): bad.append(f'{r} на ряду ножек')
    if any(hit(b, (x - 3.1, y - 3.1, x + 3.1, y + 3.1)) for x, y in HOLES): bad.append(f'{r} под винтом')
    if min(b[0], b[1], W - b[2], H - b[3]) < .3 or hit(b, (NOTCH[0] - .3, NOTCH[1] - .3, NOTCH[2] + .3, H)): bad.append(f'{r} за краем')
    if h > 5 and (b[1] + .5 < 121.39 - 94 or b[0] + .3 < 82.38 - 74) or h > 4 and b[3] - .3 > 121.39 - 18: bad.append(f'{r}: выше, чем пускает крышка')      # пределы крышки, docs/display.md. 0.3 — запас габарита вокруг самой детали
    if hit(b, s3) and (h > 3 or r in ('U1', 'U2', 'U3', 'L1', 'L2', 'D2', 'R1')) and r != 'C1': bad.append(f'{r} под S3')
if bad: print('\n'.join(bad)); sys.exit('расстановка не сошлась')
for ref, f in F.items():
    if ref != 'DS101': B.Add(f)
for ref, (x, y, a) in BIG.items(): F[ref].SetOrientationDegrees(a); F[ref].SetPosition(V(x, y))
json.dump(dict(box=box, edge=EDGE, holes=HOLES, lcd=LCD, vfd=VFD, s3=S3Y, ant=ANT), open(os.path.join(tempfile.gettempdir(), 'jeep-main-place.json'), 'w'))

# ---------- дорожки: задание для route.c
PLANE = {'GND', '+5V', '+3V3'}; num = {n: i for i, n in enumerate(sorted(NET))}; name = sorted(NET); L = []; pads = []
for ref, f in F.items():
    for p in f.Pads():
        q = p.GetPosition(); b = p.GetBoundingBox(); x, y, w, h = (round(v, 4) for v in (un(q.x) - OX, un(q.y) - OY, un(b.GetWidth()) / 2, un(b.GetHeight()) / 2)); th = p.GetDrillSize().x > 0; c = p.GetShape() == pn.PAD_SHAPE_CIRCLE; n = p.GetNetname()
        if p.GetAttribute() == pn.PAD_ATTRIB_NPTH: L.append(f'o -1 3 0 {x} {y} {x} {y} 0 0 {w + .1}'); continue
        if not p.IsOnCopperLayer(): continue
        L.append(f'o {num.get(n, -1)} {3 if th else 1} {0 if th else 1} {x} {y} {x} {y} {0 if c else w} {0 if c else h} {(w if c else 0) + (S3CLR - CLR if ref == "A1" else 0)}'); pads.append((ref, p.GetNumber(), n, x, y, w, h, th))
for p, q in zip(EDGE, EDGE[1:] + EDGE[:1]): L.append(f'o -1 3 0 {p[0]} {p[1]} {q[0]} {q[1]} 0 0 .15')
L += [f'o -1 3 0 {x} {y} {x} {y} 0 0 1.2' for x in (0, W) for y in (0, H)] + [f'o -1 3 0 {(NOTCH[0] + NOTCH[2]) / 2} {(NOTCH[1] + H) / 2} {(NOTCH[0] + NOTCH[2]) / 2} {(NOTCH[1] + H) / 2} {(NOTCH[2] - NOTCH[0]) / 2} {(H - NOTCH[1]) / 2} .15']      # за скруглённым углом и в вырезе платы нет
for x, y in HOLES: L.append(f'o -1 3 0 {x} {y} {x} {y} 0 0 3.0')                       # под головкой винта дорожек нет, только заливка массы
def inside(q, x, y): return sum((a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(q, q[1:] + q[:1])) % 2
STEP = .25
for n, Q in POUR.items():
    for q in Q:      # заливку показываем трассировщику строками по 0.25 мм
        y = min(p[1] for p in q) + STEP / 2
        while y < max(p[1] for p in q):
            xs = sorted(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for a, b in zip(q, q[1:] + q[:1]) if (a[1] > y) != (b[1] > y))
            for a, b in zip(xs[::2], xs[1::2]):
                if b - a > .3: L.append(f'o {num[n]} 1 0 {a + .1:.3f} {y:.3f} {b - .1:.3f} {y:.3f} 0 0 .125')
            y += STEP
for n, Q in VIAS.items(): L += [f'o {num[n]} 3 0 {x} {y} {x} {y} 0 0 {VIA / 2}' for x, y in Q]
for n, l, w, P in TRACKS: L += [f'o {num[n]} {1 << l} 0 {a[0]} {a[1]} {b[0]} {b[1]} 0 0 {w / 2}' for a, b in zip(P, P[1:])]
L.append('k 7 {} {} {} {}'.format(*ANT)); L += [f'k 1 27.1 {PB} 32.1 {JT - .7}', f'k 1 23.2 {P4Y - 8.9} 45 {P4Y + 8.9}', f'k 6 25.9 {PB - 2} 33.1 {JT + .5}']      # между парами DSI чужого не вести, под ними масса без разрезов. Под P4 дорожек с его стороны нет: что у него снизу, неизвестно
L.append(f'z {num["GND"]} .9 .9 {W - .9} {H - .9}'); L.append(f'q {num["GND"]} 6'); L += [f'z {num["+5V"]} {a}' for a in ('0.9 0.9 69.1 50', f'14.5 0.9 35 {AX - 2}')] + [f'z {num["+3V3"]} {a}' for a in ('0.9 51 13.5 105.6', '36 51 69.1 105.6', f'0.9 {AX - 1} 69.1 105.6')]      # q — сшить массу двух сторон переходами через 6 мм
CLS = sorted(set(WIDTH.values()) | {.2}); hand = {n for n, *_ in TRACKS if 'DSI' in n}
for n in name:
    T, joined = [], False
    if n.startswith('unconnected') or n in hand: continue
    for ref, k, m, x, y, w, h, th in pads:
        if m != n: continue
        z = next((i for i, q in enumerate(POUR.get(n, [])) if inside(q, x, y)), None)
        if n in PLANE and (th or z is not None or (n == 'GND' and ref in ('U1', 'D1') and k in ('9', '2'))): continue     # сквозные держит сплошной слой, заливку — её переходы
        if z is not None:
            if joined: continue
            joined = True
        T.append(f'{3 if th else 1} {x} {y}')
    if len(T) > (0 if n in PLANE else 1): L.append(f'n {num[n]} {CLS.index(WIDTH.get(n, .2))} {int(n in PLANE)} {len(T)} ' + ' '.join(T))
GR = .1; job = f'G {GR} {int(W / GR) + 1} {int(H / GR) + 1} {CLR} {VIA} {len(CLS)} ' + ' '.join(map(str, CLS)) + '\n' + '\n'.join(L) + '\n'
exe = os.path.join(tempfile.gettempdir(), 'jeep-route'); subprocess.run(['clang', '-O2', '-w', '-o', exe, f'{HW}/tools/route.c'], check=True)
R = subprocess.run([exe], input=job, capture_output=True, text=True, timeout=240)
open(os.path.join(tempfile.gettempdir(), 'jeep-route.txt'), 'w').write(job); print('трассировщик:', R.returncode)
for i, n in reversed(list(enumerate(name))): R.stderr = R.stderr.replace(f'цепь {i},', f'цепь {n},').replace(f'цепь {i}:', f'цепь {n}:')
print(R.stderr.strip())
segs = [(n, l, w, a, b) for n, l, w, P in TRACKS for a, b in zip(P, P[1:])]; vias = [(n, x, y) for n, Q in VIAS.items() for x, y in Q]
for t in R.stdout.splitlines():
    t = t.split()
    if t[0] == 's': segs.append((name[int(t[1])], int(t[2]), float(t[7]), (float(t[3]), float(t[4])), (float(t[5]), float(t[6]))))
    else: vias.append((name[int(t[1])], float(t[2]), float(t[3])))
for n, l, w, a, b in segs:
    t = pn.PCB_TRACK(B); t.SetStart(V(*a)); t.SetEnd(V(*b)); t.SetWidth(mm(w)); t.SetLayer((pn.F_Cu, pn.B_Cu)[l]); t.SetNet(NET[n]); B.Add(t)
for n, x, y in vias: v = pn.PCB_VIA(B); v.SetPosition(V(x, y)); v.SetWidth(mm(VIA)); v.SetDrill(mm(DRILL)); v.SetNet(NET[n]); B.Add(v)

# ---------- заливки, край, винты
def zone(n, l, pts, pr=0, solid=False, clr=.2, spoke=.4):
    z = pn.ZONE(B); z.SetLayer(l); z.SetNet(NET[n]); z.SetLocalClearance(mm(clr)); z.SetMinThickness(mm(.2)); z.SetThermalReliefGap(mm(.25)); z.SetThermalReliefSpokeWidth(mm(spoke)); z.SetAssignedPriority(pr); z.SetIslandRemovalMode(pn.ISLAND_REMOVAL_MODE_ALWAYS)
    if solid: z.SetPadConnection(pn.ZONE_CONNECTION_FULL)
    o = z.Outline(); o.NewOutline(); [o.Append(V(*p)) for p in pts]; B.Add(z); return z
FULL = [(.4, .4), (W - .4, .4), (W - .4, H - .4), (.4, H - .4)]      # углы и край заливка обходит сама
for l in (pn.F_Cu, pn.B_Cu): zone('GND', l, FULL)
zone('GND', pn.In1_Cu, FULL, spoke=.3); zone('+3V3', pn.In2_Cu, FULL, spoke=.3)      # перемычки к ножкам внутри тоньше: гнёзда S3 проще паять
zone('+5V', pn.In2_Cu, V5IN, 1, spoke=.3)
# Вывод 5 и EP на общем островке. GND на выводе 6 остаётся отдельной сетью.
zone(VP+'VFD_RTN', pn.F_Cu, [U5(*p) for p in ((-.85, -1.9), (.85, -1.9), (.85, 1.6), (4.95, 1.6), (4.95, 6), (-2.9, 6), (-2.9, 2.55), (-1.85, 2.55), (-1.85, .7), (-.85, .7))], 4, True)
for n, Q in POUR.items(): [zone(n, pn.F_Cu, q, 5, True, S3CLR if n in HV else .2) for q in Q]
z = pn.ZONE(B); z.SetIsRuleArea(True); z.SetDoNotAllowTracks(True); z.SetDoNotAllowVias(True); z.SetDoNotAllowZoneFills(True); z.SetDoNotAllowPads(False); z.SetDoNotAllowFootprints(False); z.SetLayerSet(pn.LSET.AllCuMask(4)); o = z.Outline(); o.NewOutline()
for x, y in ((ANT[0], ANT[1]), (ANT[2], ANT[1]), (ANT[2], ANT[3]), (ANT[0], ANT[3])): o.Append(V(x, y))
z.SetZoneName('антенна S3'); B.Add(z)
z = pn.ZONE(B); z.SetIsRuleArea(True); z.SetDoNotAllowTracks(False); z.SetDoNotAllowVias(False); z.SetDoNotAllowZoneFills(True); z.SetDoNotAllowPads(False); z.SetDoNotAllowFootprints(False); z.SetLayer(pn.F_Cu); o = z.Outline(); o.NewOutline()
for x, y in ((14.1, S3Y + 11.35), (19.2, S3Y + 11.35), (19.2, S3Y + 14.05), (14.1, S3Y + 14.05)): o.Append(V(x, y))      # тут дорожка 12 В отрезает островок массы у ножек P2-21 и P2-22: массу они берут с внутреннего слоя и с другой стороны
z.SetZoneName('без островка массы'); B.Add(z)
def edge(*p):      # край платы: две точки — прямая, три — дуга
    s = pn.PCB_SHAPE(B); s.SetShape(pn.SHAPE_T_ARC if len(p) > 2 else pn.SHAPE_T_SEGMENT); s.SetLayer(pn.Edge_Cuts); s.SetWidth(mm(.1))
    if len(p) > 2: s.SetArcGeometry(*(V(*q) for q in p))
    else: s.SetStart(V(*p[0])); s.SetEnd(V(*p[1]))
    B.Add(s)
for p, q in zip(OUTLINE, OUTLINE[1:] + OUTLINE[:1]):
    if len(p) > 1: edge(p[0], p[3], p[6])
    edge(p[-1], q[0])
for i, (x, y) in enumerate(HOLES):
    f = pn.FootprintLoad(LIB, SCREW); f.SetFPID(pn.LIB_ID('jeep', SCREW)); f.SetReference(f'H{i + 1}'); f.SetBoardOnly(True)
    f.SetExcludedFromBOM(True); f.SetExcludedFromPosFiles(True); f.Reference().SetVisible(False); f.Value().SetVisible(False); B.Add(f); f.SetPosition(V(x, y))
# ---------- надписи: номер детали там, где он ничего не закрывает; не нашлось места — прячем
busy = [(x - w - .1, y - h - .1, x + w + .1, y + h + .1) for *_, x, y, w, h, th in pads] + [(x - 2.65, y - 2.65, x + 2.65, y + 2.65) for x, y in HOLES] + [(NOTCH[0] - .4, NOTCH[1] - .4, NOTCH[2] + .4, H)]
def cover(f):      # чужая краска: линии контура детали
    for g in f.GraphicalItems():
        if g.GetLayer() == pn.F_SilkS: b = g.GetBoundingBox(); q = (un(b.GetLeft()) - OX, un(b.GetTop()) - OY, un(b.GetRight()) - OX, un(b.GetBottom()) - OY); yield from ([q] if min(q[2] - q[0], q[3] - q[1]) < 1.2 else [(q[0], q[1], q[2], q[1] + .2), (q[0], q[3] - .2, q[2], q[3]), (q[0], q[1], q[0] + .2, q[3]), (q[2] - .2, q[1], q[2], q[3])])
for f in F.values(): busy += list(cover(f))
def free(q): return q[0] > .4 and q[1] > .4 and q[2] < W - .4 and q[3] < H - .4 and all(q[2] <= b[0] or q[0] >= b[2] or q[3] <= b[1] or q[1] >= b[3] for b in busy)
def label(t, x, y, size=1.0, layer=pn.F_SilkS, ang=0):
    s = pn.PCB_TEXT(B); s.SetText(t); s.SetPosition(V(x, y)); s.SetLayer(layer); s.SetTextSize(pn.VECTOR2I(mm(size), mm(size))); s.SetTextThickness(mm(size * .15)); s.SetTextAngleDegrees(ang); s.SetMirrored(layer == pn.B_SilkS); B.Add(s)
    b = s.GetBoundingBox(); q = (un(b.GetLeft()) - OX, un(b.GetTop()) - OY, un(b.GetRight()) - OX, un(b.GetBottom()) - OY)
    if layer == pn.F_SilkS:
        if not free(q): print('надпись мешает:', t, [round(v, 1) for v in q])
        busy.append(q)
label('антенна S3', 67.6, S3Y + 2.5, ang=90); label('YD-ESP32-23', 13.3, S3Y + 8.5, ang=90); label('USB', 13.3, S3Y, ang=90)
for i, t in enumerate(('+12', 'минус', 'ILL', 'PRK')):      # у отверстий J1, с обеих сторон
    label(t, 61.6 if i == 1 else 62.3, 90.9 - 3.5 * i, 1, pn.B_SilkS); label('−' if i == 1 else t, 62.35, 90.9 - 3.5 * i)
TPN = dict(TP1='5V', TP2='3V3', TP3='EN', TP4='BOOT', TP5='RX', TP6='TX', TP7='GND')
hidden = []
for ref in sorted(F, key=lambda r: (r[0] not in 'UJAT', r[0] not in 'LDQ', r)):
    t = F[ref].Reference(); b = box[ref]; cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; hw, hh = len(TPN.get(ref, ref)) * (.5 if ref in TPN else .36) + .1, .85 if ref in TPN else .5; ok = None
    if ref in ('A1', 'DS101'): t.SetVisible(False); continue
    for x, y, a in ([(b[2] + hw, cy, 0), (b[0] - hw, cy, 0)] if ref in TPN else []) + [(cx, cy, 0), (cx, cy, 90)] + [(cx + d, y, 0) for y in (b[1] - hh, b[3] + hh) for d in (0, -1, 1)] + [(x, cy + d, a) for a, k in ((90, hh), (0, hw)) for x in (b[0] - k, b[2] + k) for d in (0, -1, 1)]:
        q = (x - (hh if a else hw), y - (hw if a else hh), x + (hh if a else hw), y + (hw if a else hh))
        if free(q): ok = (x, y, a, q); break
    if ref in TPN and ok: t.SetVisible(False); label(TPN[ref], ok[0], ok[1], 1, ang=ok[2]); continue
    if not ok: t.SetVisible(False); hidden.append(ref); continue
    t.SetTextAngleDegrees(ok[2]); t.SetPosition(V(*ok[:2])); t.SetKeepUpright(True); busy.append(ok[3])
label('Jeep VFD, v3, ' + DATE, 30, 72, 1.2, pn.B_SilkS); label('эта сторона к экрану', 30, 75, 1.2, pn.B_SilkS); label('стекло часов', 38, 19, 1.2, pn.B_SilkS); label('Н1: накал +1.5 В   Н18: минус', 38, 24, 1, pn.B_SilkS)
for n, d in (('V1', -2.3), ('V16', 2.7), ('N1', -2.3), ('N18', 2.9)):      # крайние ножки стекла, счёт как на родной плате
    for l in (pn.F_SilkS, pn.B_SilkS): label(n.replace('V', 'В').replace('N', 'Н'), VFD[0] - VX[n][0] + d, VFD[1] + VX[n][1], 1, l)
print('номера спрятаны, нет места:', ' '.join(hidden) or 'нет')
B.BuildConnectivity(); pn.ZONE_FILLER(B).Fill(B.Zones()); pn.SaveBoard(OUT, B)
ln = {}; [ln.__setitem__(n, ln.get(n, 0) + math.dist(a, b)) for n, l, w, a, b in segs]
print(f'отрезков {len(segs)}, переходов {len(vias)}, дорожек сзади {sum(math.dist(a, b) for n, l, w, a, b in segs if not l):.0f} мм, со стороны дисплея {sum(math.dist(a, b) for n, l, w, a, b in segs if l):.0f} мм'); print('DSI, мм:', ', '.join(f'{n[len(S3P) + 4:]} {v:.1f}' for n, v in ln.items() if 'DSI' in n))

# ---------- проверка KiCad (правила и сверка со схемой) и картинки
rep = tempfile.mktemp('.json'); q = dict(stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); jobs = [subprocess.Popen([CLI, 'pcb', 'drc', '--schematic-parity', '--severity-all', '--format', 'json', '-o', rep, OUT], **q)]
for i, side in ((10, 'top'), (11, 'bottom')): jobs.append(subprocess.Popen([CLI, 'pcb', 'render', '--side', side, '--zoom', '1', '-w', '1500', '--height', '1400', '-o', f"{HW}/pages/{i}-main-{'back' if side == 'top' else 'display'}.png", OUT], **q))
assert not any([j.wait() for j in jobs]), 'kicad-cli не отработал'
D = json.load(open(rep)); bad = [v for k in ('violations', 'unconnected_items', 'schematic_parity') for v in D[k]]
for v in bad: print(v['severity'], v['type'], v['description'][-90:], [(i['description'][:60], round(i['pos']['x'] - OX, 1), round(i['pos']['y'] - OY, 1)) for i in v['items']])
print('Проверка KiCad:', f'замечаний {len(bad)}' if bad else 'чисто, со схемой сходится'); sys.exit(bool(bad) or R.returncode)
