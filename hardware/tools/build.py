#!/usr/bin/env python3
"""Собирает проект KiCad hardware/main: одна плата, семь листов.
Запуск: python3 hardware/tools/build.py. Перезаписывает .kicad_sch, .kicad_pcb не трогает."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from kicadgen import *
from jlc import PART
Project.parts = PART
HW = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATE, REV = '2026-12-26', '3'
COMP = 'Jeep VFD · 1988 Wagoneer Limited XJ'
RED, BLUE, GREY, GREEN = (190, 40, 30), (30, 80, 160), (110, 110, 110), (30, 120, 60)

L = Lib()
for a, b in [('Device', 'R'), ('Device', 'C'), ('Device', 'C_Polarized'), ('Device', 'L'), ('Device', 'Polyfuse'), ('Device', 'D'), ('Device', 'D_Schottky'), ('Device', 'D_Zener'),
             ('Connector', 'TestPoint'), ('power', 'GND'), ('power', '+5V'), ('power', '+3V3'), ('power', 'PWR_FLAG')]: L.std(a, b)
for n in ('+12V_VFD', '+3V3_S3'): L.own(n, power(n))
L.own('BAV199', bav199())
PI, PO, IN, OUT, PAS = 'power_in', 'power_out', 'input', 'output', 'passive'

L.own('TPS26621', box('TPS26621', 'U', 12, 15, [dict(
    L=[(2,1,'IN',PI),(5,2,'UVLO',IN),(9,3,'OVP',IN),(12,4,'~{SHDN}',IN)],
    R=[(2,10,'OUT',PO),(5,9,'~{FLT}','open_collector'),(9,8,'dVdT',PAS),(12,7,'ILIM',PAS)],
    B=[(2,5,'RTN',PAS),(5,11,'EP',PAS),(10,6,'GND',PI)])], 'TI TPS26621DRCR, DRC0010J, EP соединить с RTN'))
L.own('LMR38020', box('LMR38020', 'U', 9, 8, [dict(
    L=[(1, 3, 'VIN', PI), (3, 2, 'EN', IN), (5, 4, 'RT', PAS), (7, 6, 'PG', 'open_collector')],
    R=[(1, 7, 'BOOT', PAS), (4, 8, 'SW', OUT), (7, 5, 'FB', IN)], B=[(3, 1, 'GND', PI), (6, 9, 'EP', PAS)])], 'Понижающий преобразователь 4.2–80 В, 2 А, HSOIC-8'))
L.own('AP63200', box('AP63200', 'U', 8, 7, [dict(
    L=[(1, 3, 'VIN', PI), (3, 2, 'EN', IN)], R=[(1, 6, 'BST', PAS), (4, 5, 'SW', OUT), (6, 1, 'FB', IN)], B=[(4, 4, 'GND', PI)])], 'Понижающий преобразователь 3.8–32 В, 2 А, 500 кГц, TSOT-23-6'))
L.own('TPS61169', box('TPS61169', 'U', 8, 7, [dict(
    L=[(1, 5, 'VIN', PI), (6, 4, 'CTRL', IN)], R=[(1, 1, 'SW', PAS), (5, 3, 'FB', IN)], B=[(4, 2, 'GND', PI)])], 'Драйвер подсветки, SC70-5'))
# MAX6921AUI, корпус TSSOP-28: 1-5 OUT4-0, 10-19 OUT19-10, 24-28 OUT9-5 (даташит pp. 5, 6, 11). У AWI (SO-28) номера другие
outs = [(1 + i, (5 - i if i < 5 else 33 - i if i < 10 else 29 - i), f'OUT{i}', OUT) for i in range(20)]
L.own('MAX6921AUI', box('MAX6921AUI', 'U', 9, 21, [dict(
    L=[(2, 8, 'VBB', PI), (7, 7, 'VCC', PI), (12, 6, 'DIN', IN), (13.5, 22, 'CLK', IN), (15, 23, 'LOAD', IN), (16.5, 20, 'BLANK', IN), (19, 9, 'DOUT', OUT)], R=outs, B=[(4, 21, 'GND', PI)])],
    'Драйвер VFD, 20 выходов до 76 В, TSSOP-28'))

# ---- S3
S3 = [(7, 'GPIO1', 'P2-4', 'ILL_ADC'), (8.5, 'GPIO2', 'P2-5', 'PRK_ADC'), (10, 'GPIO4', 'P1-4', 'VFD_DIN'), (11.5, 'GPIO5', 'P1-5', 'VFD_CLK'), (13, 'GPIO6', 'P1-6', 'VFD_LOAD'),
      (14.5, 'GPIO7', 'P1-7', 'VFD_BLANK'), (16, 'GPIO8', 'P1-12', 'S3_BOOT'), (17.5, 'GPIO9', 'P1-15', 'S3_EN'), (19, 'GPIO17', 'P1-10', 'S3_TX'), (20.5, 'GPIO18', 'P1-11', 'S3_RX')]
yd_nc = [('P1-3', 'EN'), ('P1-8', 'IO15'), ('P1-9', 'IO16'), ('P1-13', 'IO3'), ('P1-14', 'IO46'), ('P1-16', 'IO10'), ('P1-17', 'IO11'), ('P1-18', 'IO12'), ('P1-19', 'IO13'), ('P1-20', 'IO14'), ('P2-2', 'TX'), ('P2-3', 'RX'), ('P2-6', 'IO42'), ('P2-7', 'IO41'),
         ('P2-8', 'IO40'), ('P2-9', 'IO39'), ('P2-10', 'IO38'), ('P2-11', 'IO37'), ('P2-12', 'IO36'), ('P2-13', 'IO35'), ('P2-14', 'IO0'), ('P2-15', 'IO45'), ('P2-16', 'IO48'), ('P2-17', 'IO47'), ('P2-18', 'IO21'), ('P2-19', 'IO20'), ('P2-20', 'IO19')]
def two(lst):
    h = (len(lst) + 1) // 2
    return dict(w=11, h=h + 1, L=[(1 + i, n, m, PAS) for i, (n, m) in enumerate(lst[:h])], R=[(1 + i, n, m, PAS) for i, (n, m) in enumerate(lst[h:])])
L.own('YD-ESP32-23', box('YD-ESP32-23', 'A', 13, 24, [dict(len=2, L=[(1, 'P1-1,P1-2', '3V3×2', PAS), (5, 'P1-21', '5Vin', PAS)] + [(r, y, g, PAS) for r, g, y, n in S3] + [(22.5, 'P1-22,P2-1,P2-21,P2-22', 'GND×4', PAS)]), dict(two(yd_nc), len=2)], 'VCC-GND YD-ESP32-23 с pinheader, в гнёздах'))

# ---- P4-Core
P4R = [(2, 25, 'DSI_D0P'), (3.5, 26, 'DSI_D0N'), (5, 24, 'DSI_CLKP'), (6.5, 23, 'DSI_CLKN'), (8, 21, 'DSI_D1P'), (9.5, 22, 'DSI_D1N'), (13, 18, 'GPIO22'), (14.5, 19, 'GPIO23')]
P4N = ['DSI_D0P', 'DSI_D0N', 'DSI_CLKP', 'DSI_CLKN', 'DSI_D1P', 'DSI_D1N', 'LCD_RST', 'LCD_BL']
p4name = {1: 'EN', 16: 'GPIO20', 17: 'GPIO21', 18: 'GPIO22', 19: 'GPIO23', 28: 'CSI_D0N', 29: 'CSI_D0P', 30: 'CSI_CLKP', 31: 'CSI_CLKN', 32: 'CSI_D1N', 33: 'CSI_D1P', 35: 'USB_DM', 36: 'USB_DP', 37: 'GPIO24', 38: 'GPIO25', 56: 'GPIO26'}
p4name.update({2 + i: f'GPIO{i}' for i in range(14)}); p4name.update({39 + i: f'GPIO{27 + i}' for i in range(12)}); p4name.update({57 + i: f'GPIO{39 + i}' for i in range(16)}); p4name.update({51 + i: f'LDO_VO{i + 1}' for i in range(4)})
P4L = [(2, '75,76,74', '3V3×2+VBAT', PI), (7, 1, 'EN', IN), (16, 47, 'GPIO35', PAS), (22, 50, 'GPIO38_RXD0', PAS), (27, 49, 'GPIO37_TXD0', PAS), (31, '20,27,34,55,73', 'GND×5', PI)]
used = {str(n) for _, n, _ in P4R} | {x for r in P4L for x in str(r[1]).split(',')}
p4_nc = [(n, p4name[n]) for n in range(1, 77) if str(n) not in used]
L.own('ESP32-P4-Core', box('ESP32-P4-Core', 'U', 18, 33, [dict(L=P4L, R=[(r, n, m, PAS) for r, n, m in P4R]), two(p4_nc)], 'Модуль Waveshare ESP32-P4-Core, 76 площадок, шаг 1 мм'))

# ---- разъёмы и VFD
L.own('J_CAR', box('J_CAR', 'J', 8, 8, [dict(R=[(1, 1, 'IGN', PAS), (3, 2, 'минус', PAS), (5, 3, 'ILL', PAS), (7, 4, 'PRK_LMP', PAS)])], 'Провода машины: 4 отверстия под пайку'))
L.own('J_NHD_24', box('J_NHD_24', 'J', 10, 34, [dict(L=[(r, n, m, PAS) for r, n, m in [(1, 2, 'LED_A'), (2.5, 1, 'LED_K'), (5, 4, 'VDD'), (6, 16, 'CSX'), (7, 21, 'IM0'), (8, 24, 'LANSEL'), (10, 7, 'DP0'), (11.5, 6, 'DN0'), (13, 10, 'CP'), (14.5, 9, 'CN'), (16, 13, 'DP1'), (17.5, 12, 'DN1'), (19.5, 15, 'RESETX'),
    (21.5, 5, 'GND'), (22.5, 8, 'GND'), (23.5, 11, 'GND'), (24.5, 14, 'GND'), (25.5, 17, 'SCL'), (26.5, 18, 'SDA'), (27.5, 22, 'IM1'), (28.5, 23, 'IM3'), (29.5, 'MP', 'крепление', ), (31, 3, 'NC'), (32, 19, 'SDO'), (33, 20, 'TE_L')]])], 'FFC 24 контакта 0.5 мм, Newhaven NHD-4.0-480480AF-MSXP'))
VT = [('V2', 'В2·b4'), ('V3', 'В3·a4'), ('V4', 'В4·f4'), ('V5', 'В5·b3'), ('V6', 'В6·a3+d3'), ('V7', 'В7·f3'), ('V8', 'В8·двоеточие'), ('V10', 'В10·b2'), ('V11', 'В11·a2'), ('V12', 'В12·f2'), ('V13', 'В13·b1'), ('V14', 'В14·цифра1?'), ('V15', 'В15·цифра1?')][::-1]
VB = [('N3', 'Н3·c4'), ('N4', 'Н4·d4'), ('N5', 'Н5·e4'), ('N6', 'Н6·g4'), ('N7', 'Н7·c3'), ('N8', 'Н8·e3'), ('N9', 'Н9·g3'), ('N10', 'Н10·c2'), ('N11', 'Н11·d2'), ('N12', 'Н12·e2'), ('N13', 'Н13·g2'), ('N14', 'Н14·c1'), ('N15', 'Н15·цифра1?'), ('N16', 'Н16·цифра1?')]
VO = 28   # строка первого вывода U102 относительно U101
OUTN = lambda i: 9 - i if i < 10 else 29 - i      # i-я нога VFD — на выход OUTN(i): микросхемы стоят на обороте, порядок зеркальный, так дорожки не пересекаются
L.own('VFD_4BT02', box('VFD_4BT02', 'DS', 17, VO + 21, [dict(len=2, L=[(1 + OUTN(i), n, m, PAS) for i, (n, m) in enumerate(VT)] + [(1 + VO + OUTN(i), n, m, PAS) for i, (n, m) in enumerate(VB)],
    R=[(3, 'N1', 'Н1·накал+', PAS), (9, 'N18', 'Н18·накал−', PAS), (16, 'N2', 'Н2·сетка', PAS), (17, 'V1', 'В1·сетка', PAS), (18, 'V9', 'В9·сетка', PAS), (19, 'V16', 'В16·сетка', PAS), (24, 'N17', 'Н17·пусто', PAS)])], 'Futaba 4-BT-02, стекло штатных часов'))

FP = dict(R06='Resistor_SMD:R_0603_1608Metric', R08='Resistor_SMD:R_0805_2012Metric', R12='Resistor_SMD:R_1206_3216Metric', C06='Capacitor_SMD:C_0603_1608Metric', C08='Capacitor_SMD:C_0805_2012Metric', C12='Capacitor_SMD:C_1206_3216Metric', C1210='Capacitor_SMD:C_1210_3225Metric',
          CE='Capacitor_SMD:CP_Elec_8x10.5', VFD='jeep:VFD_Futaba_4-BT-02', SMA='Diode_SMD:D_SMA', SMC='Diode_SMD:D_SMC', S23='Package_TO_SOT_SMD:SOT-23', TP='TestPoint:TestPoint_Pad_D1.5mm')
def R(s, ref, val, x, y, rot=0, rating='0.1 Вт', fp='R06', **k): return s.sym('Device:R', ref, val, x, y, rot, rating=rating, fp=FP.get(fp, fp), **k)
def C(s, ref, val, x, y, rating, fp='C08', **k): return s.sym('Device:C', ref, val, x, y, 0, rating=rating, fp=FP[fp], **k)
def CG(s, ref, val, x, y, rating, fp='C08', **k):
    p = C(s, ref, val, x, y, rating, fp, **k); s.pw('GND', *p(2)); return p
def TP(s, ref, val, x, y): return s.sym('Connector:TestPoint', ref, val, x, y, fp=FP['TP'], at=[(x + .5, y - 1.7, 'left'), (x + .5, y - 1, 'left'), (x, y, '')])
def B(s, lid, ref, val, x, y, w=0, unit=1, **k): return s.sym('jeep:' + lid, ref, val, x, y, 0, unit, at=[(x, y - 1.35, 'left'), (x, y - .6, 'left'), (x, y, '')], **k)

# ================= плата
M = Project('jeep-main', L, COMP, 'Номиналы рассчитаны по даташитам, на железе не проверено', DATE, REV)
root = Sheet(M, 'jeep-main.kicad_sch', 'Плата: обзор', 1)
pwr = Sheet(M, 'power.kicad_sch', 'Питание и провода машины', 2, '1 · Питание')
s3 = Sheet(M, 's3.kicad_sch', 'Главный ESP32-S3 и входы', 3, '2 · Главный S3')
p4 = Sheet(M, 'p4.kicad_sch', 'ESP32-P4 для экрана', 4, '3 · Экранный P4')
lcd = Sheet(M, 'screen.kicad_sch', 'Разъём экрана и подсветка', 5, '4 · Экран')
clk = Sheet(M, 'clock.kicad_sch', 'Часы: стекло VFD и драйверы', 6, '5 · Часы')
protect = Sheet(M, 'vfd_supply.kicad_sch', 'Защита питания часов', 7, '6 · Защита VFD')
ILLN = [('ILL', 24), ('PRK', 26)]
VFDN = [('BLANK', 42), ('LOAD', 44), ('CLK', 46), ('DIN', 48)]
UART = [('S3_TX', 24), ('S3_RX', 26), ('S3_BOOT', 28), ('S3_EN', 30)]
Y0 = 24
root.sub(pwr, 8, 20, 18, 34, {**{n: (26, y) for n, y in ILLN}, 'FIL+': (26, 30), 'VFD_RAW': (26, 33)})
root.sub(s3, 36, 20, 18, 34, {**{n: (36, y) for n, y in ILLN}, **{n: (54, y) for n, y in UART + VFDN}})
root.sub(p4, 64, 20, 18, 34, {**{n: (64, y) for n, y in UART}, **{n: (82, Y0 + 2 * i) for i, n in enumerate(P4N)}})
root.sub(lcd, 92, 20, 18, 34, {n: (92, Y0 + 2 * i) for i, n in enumerate(P4N)})
root.sub(clk, 60, 58, 9, 13, {**{n: (60, 62 + 2 * i) for i, (n, _) in enumerate(VFDN)}, 'FIL+': (60, 60)})
root.sub(protect, 83, 57.5, 24, 7, {'VFD_RAW': (83, 61)})
root.w((26,33), (30,33)); root.lab('VFD_RAW',30,33,'L')
root.w((77,61), (83,61)); root.lab('VFD_RAW',77,61)
root.text(90, 59, 'F2 и TPS26621\nсетка и аноды\n+12V_VFD', 1.2, GREY)
for n, y in ILLN: root.w((26, y), (36, y))
for i, (n, y) in enumerate(VFDN): root.w((54, y), (58 - i, y), (58 - i, 62 + 2 * i), (60, 62 + 2 * i))
root.w((26, 30), (31, 30), (31, 56), (59, 56), (59, 60), (60, 60))
for n, y in UART: root.w((54, y), (64, y))
for i in range(len(P4N)): root.w((82, Y0 + 2 * i), (92, Y0 + 2 * i))
root.text(8, 7, 'Плата Jeep VFD: шесть листов и связи между ними', 2.6, BLUE, True)
root.text(8, 10.5, 'Имена на линиях — имена цепей: на всех листах и потом на плате они одни и те же. Питание (+5V, +3V3, +12V_VFD, +3V3_S3, минус) на обзоре не нарисовано.', 1.4, GREY)
for x, t in [(9, 'J1: провода машины\n\nF1 2 А — в проводе, до платы\n\n12 → 5 В, до 2 А\n5 → 3.3 В\n12 В для часов\nнакал часов от 5 В'), (37, '\n\n\n\n\nA1: плата YD-ESP32-23\nв гнёздах\n\nВремя и настройки — с iPhone\nОбновление — с Mac по Wi-Fi'), (65, '\n\n\n\n\nU3: Waveshare\nESP32-P4-Core\n\nпрошивается через S3\nили с площадок TP'), (93, '')]:
    if t: root.text(x, 35 if x == 9 else 32, t, 1.4, GREY)
root.text(99.5, 24, 'J3: Newhaven 4″\n480×480\nи подсветка', 1.4, GREY)
root.text(64, 62, 'стекло\nDS101 и\nдрайверы', 1.4, GREY)
root.zone(8, 58, 45, 13, 'Правила этой схемы', RED)
root.text(9, 60.5, '1. 12 В не подходят ни к одной ножке S3, P4 и экрана.\n2. Шлейф экрана и плату S3 вставлять и вынимать\n    при выключенном питании.\n3. Накал часов — только через R1 и диоды D101, D102.\n4. Провода машины к J1 — после проверки каждого мультиметром\n    на этой машине.', 1.4)

# ---------- 1 питание
s = pwr
s.zone(5, 6, 66, 22, 'Вход из машины и питание часов', RED)
j1 = B(s, 'J_CAR', 'J1', 'Провода, под пайку', 8, 12, fp='jeep:WIRES_4_P3.5')
s.w(j1(1), (34.5, 13)); s.lab('IGN_F', 19, 13)
s.w(j1(2), (18, 15)); s.pw('GND', 18, 15)
s.w(j1(3), (18.5, 17)); s.hl('ILL', 18.5, 17)
s.w(j1(4), (18.5, 19)); s.hl('PRK', 18.5, 19)
d1 = s.sym('Device:D_Zener', 'D1', 'SM8S24A', 25, 14.5, 270, rating='24 В, ≤38.9 В', mpn='SM8S24AHE3_A/I', fp='jeep:D_DO-218AB', note='DO-218AB: подошва = анод (минус)'); s.pw('GND', *d1(2))
d2 = s.sym('Device:D_Schottky', 'D2', 'SS510', 38, 13, 180, rating='5 А, 100 В', mpn='SS510', fp=FP['SMC'])
s.w((34.5, 13), d2(2)); s.w(d2(1), (55, 13)); s.lab('VIN_BUCK', 55, 13)
c = s.sym('Device:C_Polarized', 'C1', '100 мкФ', 45, 14.5, rating='50 В, 105 °C', fp=FP['CE']); s.pw('GND', *c(2))
s.w((34, 13), (34, 21), (36.5, 21))
d3 = s.sym('Device:D', 'D3', 'M7 (1N4007)', 38, 21, 180, rating='1 А, 1000 В', mpn='M7', fp=FP['SMA'])
s.w(d3(1), (46, 21)); s.hl('VFD_RAW', 46, 21)
s.text(38, 23, 'К F2 и U5 на листе 7', 1.3, GREY)
r = R(s, 'R1', '36 Ом', 60, 21, 90, '1 %, 1 Вт', 'Resistor_SMD:R_2512_6332Metric', mpn='25121WF360JT4E', note='Накал часов от 5 В')
s.w((56.5, 21), r(1)); s.pw('+5V', 56.5, 21); s.w(r(2), (64, 21)); s.hl('FIL+', 64, 21)
s.text(6, 22, 'F1: ножевой 2 А, 32 В — в проводе IGN,\nу машины, до платы.\nJ1: 1 фиолетовый, 2 чёрный, 3 оранжевый, 4 синий.\nРозовый провод часов не подключать.', 1.2, GREY)

s.zone(5, 30, 106, 19, '12 → 5 В: S3, P4, экран. До 2 А', BLUE)
u1 = B(s, 'LMR38020', 'U1', 'LMR38020SDDAR', 30, 36, mpn='LMR38020SDDAR', fp='Package_SO:SOIC-8-1EP_3.9x4.9mm_P1.27mm_EP2.95x4.9mm_Mask2.71x3.4mm')
s.lab('VIN_BUCK', 7, 37); s.w((7, 37), u1(3))
CG(s, 'C3', '4.7 мкФ', 13, 38.5, '100 В X7R', 'C1210'); CG(s, 'C4', '100 нФ', 20, 38.5, '100 В X7R')
s.w(u1(2), (27.5, 39), (27.5, 37)); s.w(u1(4), (27.5, 41))
r = R(s, 'R3', '64.9 кОм', 27.5, 42.5, rating='1 %, 400 кГц', side='L'); s.pw('GND', *r(2))
s.nc(u1(6)); s.pw('GND', *u1(1)); s.pw('GND', *u1(9))
c = C(s, 'C5', '100 нФ', 43, 38.5, '50 В X7R', 'C06'); s.w(u1(7), c(1)); s.w(u1(8), c(2))
l = s.sym('Device:L', 'L1', '15 мкГн', 52, 40, 90, rating='5.8 А, 44 мОм', mpn='Coilcraft XAL6060-153MEC', fp='Inductor_SMD:L_Bourns_SRP6060FA'); s.w(c(2), l(1)); s.w(l(2), (97, 40))
r = R(s, 'R4', '100 кОм', 59, 41.5, rating='1 %'); r2 = R(s, 'R5', '24.9 кОм', 59, 44.5, rating='1 %'); s.w(u1(5), (59, 43)); s.pw('GND', *r2(2))
for i, x in enumerate((66, 73, 80)): CG(s, f'C{6 + i}', '22 мкФ', x, 41.5, '10 В X7R', 'C12')
CG(s, 'C9', '100 нФ', 87, 41.5, '50 В X7R', 'C06'); s.pw('+5V', 97, 40); TP(s, 'TP1', '5 В', 93, 40)

s.zone(5, 51, 106, 14.5, '5 → 3.3 В: P4 и экран (S3 делает свои 3.3 В сам)', BLUE)
u2 = B(s, 'AP63200', 'U2', 'AP63200WU-7', 30, 54.5, mpn='AP63200WU-7', fp='Package_TO_SOT_SMD:TSOT-23-6')
s.pw('+5V', 8, 55.5); s.w((8, 55.5), u2(3)); CG(s, 'C10', '10 мкФ', 13, 57, '25 В X7R', 'C12'); s.w(u2(2), (27.5, 57.5), (27.5, 55.5)); s.pw('GND', *u2(4))
c = C(s, 'C11', '100 нФ', 43, 57, '50 В X7R', 'C06'); s.w(u2(6), c(1)); s.w(u2(5), c(2))
l = s.sym('Device:L', 'L2', '6.8 мкГн', 50, 58.5, 90, rating='3.6 А, 31 мОм', mpn='Sunlord SWPA8040S6R8', fp='Inductor_SMD:L_Sunlord_SWPA8040S'); s.w(c(2), l(1)); s.w(l(2), (94, 58.5))
c = C(s, 'C30', '100 пФ', 57, 60, '50 В C0G', 'C06'); r = R(s, 'R27', '200 кОм', 65, 60, rating='1 %'); r2 = R(s, 'R28', '64.9 кОм', 65, 63, rating='1 %')      # 0.8 В × (1 + 200/64.9) = 3.27 В
s.w(u2(1), (u2(1)[0], 61.5), (65, 61.5)); s.pw('GND', *r2(2))
CG(s, 'C12', '22 мкФ', 74, 60, '10 В X7R', 'C12'); CG(s, 'C13', '22 мкФ', 81, 60, '10 В X7R', 'C12'); s.pw('+3V3', 94, 58.5); TP(s, 'TP2', '3.3 В', 89, 58.5)
s.zone(74, 6, 37, 22, 'Только для проверки в KiCad', GREY)
for i, n in enumerate(('GND', '+5V', '+3V3')):
    x = 79 + 8 * i; y = 15
    if n == 'GND': s.pw('GND', x, y); s.flag(x, y)
    else: s.pw(n, x, y); s.w((x, y), (x, y + 1), (x + 1.5, y + 1)); s.flag(x + 1.5, y + 1)
for i, n in enumerate(('IGN_F', 'VIN_BUCK')): s.lab(n, 78 + 12 * i, 22); s.w((78 + 12 * i, 22), (84.5 + 12 * i, 22)); s.flag(84.5 + 12 * i, 22)
s.text(75, 24.5, 'PWR_FLAG — метка «сюда приходит питание».\nНа плате таких деталей нет.', 1.2, GREY)
s.text(5, 67, 'D1 ограничивает выбросы на общем входе. U5 отключает питание сетки и анодов при превышении порога.\nD2, D3 — защита от перепутанной полярности; срабатывание F1 зависит от аварийного тока.\nR1: (5.02 − 1.47) / 36 = 99 мА, 0.35 Вт. Нить берёт 63 мА, остальное D101 и D102. Даже при замыкании накала на минус R1 рассеет 0.7 Вт.\nU1: 1 В · (1 + 100/24.9) = 5.02 В. Обычный ток по оценке около 1.5 А.', 1.3)

# ---------- 2 S3
s = s3
s.zone(5, 6, 67, 30, 'Главный ESP32-S3: плата YD-ESP32-23 в гнёздах', BLUE)
a1 = B(s, 'YD-ESP32-23', 'A1', 'VCC-GND YD-ESP32-23', 44, 11, mpn='YD-ESP32-23', fp='jeep:YD-ESP32-23', note='В двух гнёздах 1×22, 8.5 мм, между рядами 25.4 мм')
s.w((22, 12), a1('P1-1')); s.pw('+3V3_S3', 22, 12); s.flag(28, 12)
s.w((22, 16), a1('P1-21')); s.pw('+5V', 22, 16)
for r_, g, y, n in S3: s.w((22, 11 + r_), a1(y)); s.lab(n, 22, 11 + r_)
s.w((22, 33.5), a1('P1-22')); s.pw('GND', 22, 33.5)
s.zone(74, 6, 37, 30, 'К драйверам часов', GREEN)
for i, n in enumerate(('BLANK', 'LOAD', 'CLK', 'DIN')):
    y = 14 + 4 * i; r = R(s, f'R{6 + i}', '100 Ом', 90, y, 90); s.w((79, y), r(1)); s.lab('VFD_' + n, 79, y); s.w(r(2), (100, y)); s.hl(n, 100, y)
s.zone(5, 38, 88, 16.5, 'Яркость приборов (ILL) и габариты (PRK): 14.4 В → 2.6 В', RED)
for i, n in enumerate(('ILL', 'PRK')):
    x, k = 44 * i, 4 * i
    r = R(s, f'R{10 + 3 * i}', '100 кОм', 14 + x, 45, 90, '0.125 Вт, 150 В', 'R08'); s.w((11 + x, 45), r(1)); s.hl(n, 11 + x, 45, 'L'); s.w(r(2), (36 + x, 45))
    r = R(s, f'R{11 + 3 * i}', '22 кОм', 19 + x, 46.5); s.pw('GND', *r(2)); CG(s, f'C{15 + i}', '100 нФ', 25 + x, 46.5, '50 В X7R', 'C06')
    d = s.sym('jeep:BAV199', f'D{5 + i}', 'BAV199', 38 + x, 45, fp=FP['S23'], mpn='BAV199', at=[(39 + x, 44.2, 'left'), (39 + x, 45, 'left'), (x, 45, '')]); s.pw('+3V3_S3', *d(2)); s.pw('GND', *d(1))
    s.w((33 + x, 45), (33 + x, 52)); r = R(s, f'R{12 + 3 * i}', '1 кОм', 37 + x, 52, 90); s.w((33 + x, 52), r(1)); s.w(r(2), (39.5 + x, 52)); s.lab(n + '_ADC', 39.5 + x, 52)
s.zone(95, 38, 16, 16.5, 'К P4', GREEN)
for i, n in enumerate(('S3_TX', 'S3_RX', 'S3_BOOT', 'S3_EN')): s.lab(n, 97, 42 + 2 * i); s.w((97, 42 + 2 * i), (103, 42 + 2 * i)); s.hl(n, 103, 42 + 2 * i)
CG(s, 'C14', '22 мкФ', 100, 60, '10 В X7R', 'C12'); s.pw('+5V', 100, 58.5); s.text(97, 63, 'у входа 5 В платы S3', 1.2, GREY)
s.zone(5, 56, 28, 20, 'Свободные ножки: никуда не подключены', GREY)
p = B(s, 'YD-ESP32-23', 'A1', 'VCC-GND YD-ESP32-23', 13, 60, unit=2); s.nc(*[p(n) for n, _ in yd_nc])
s.text(36, 57.5, '5 В от USB платы в остальную схему не попадают:\nна YD стоит свой диод. Перемычку IN-OUT\nна ней не запаивать.\n\nМинус: P1-22, P2-1, P2-21, P2-22.\n3.3 В с платы: P1-1 и P1-2.', 1.2)

# ---------- 3 P4
s = p4
u3 = B(s, 'ESP32-P4-Core', 'U3', 'Waveshare ESP32-P4-Core', 46, 11, mpn='ESP32-P4-Core-32MB', fp='jeep:ESP32-P4-Core', note='Посадочное место по чертежу Waveshare')
s.w((38, 13), u3(75)); s.pw('+3V3', 38, 13)
def row(y, net, pin, ref, tp, tpv, pull=None, cap=None):
    r = R(s, ref, '1 кОм', 15, y, 90); s.w((10, y), r(1)); s.hl(net, 10, y, 'L'); s.w(r(2), u3(pin)); TP(s, tp, tpv, 39, y)
    if pull: p = R(s, pull, '10 кОм', 23, y - 1.5); s.pw('+3V3', *p(1))
    if cap: CG(s, cap, '1 мкФ', 31, y + 1.5, '25 В X7R', 'C06')
row(18, 'S3_EN', 1, 'R16', 'TP3', 'EN', 'R17', 'C17'); row(27, 'S3_BOOT', 47, 'R18', 'TP4', 'BOOT', 'R19'); row(33, 'S3_TX', 50, 'R20', 'TP5', 'RX P4'); row(38, 'S3_RX', 49, 'R21', 'TP6', 'TX P4')
s.lab('P4_EN', 33, 18); s.lab('P4_BOOT', 33, 27); s.lab('P4_RXD', 33, 33); s.lab('P4_TXD', 33, 38)
s.w(u3(20), (42, 42)); s.pw('GND', 42, 42); TP(s, 'TP7', 'минус', 37, 42); s.w((37, 42), (42, 42))
for (r_, n, _), net in zip(P4R, P4N): x, y = u3(n); s.w((x, y), (x + 2, y)); s.hl(net, x + 2, y)
s.text(77, 13, 'Newhaven,\nMIPI DSI\n2 линии', 1.3, GREY); s.text(77, 24, 'Newhaven:\nсброс, яркость', 1.3, GREY)
p = B(s, 'ESP32-P4-Core', 'U3', 'Waveshare ESP32-P4-Core', 95, 11, unit=2); s.nc(*[p(n) for n, _ in p4_nc])
s.text(95, 41.5, 'Свободные ножки: не подключать', 1.2, GREY)
s.zone(5, 48, 40, 14, 'Питание модуля, вплотную к ножкам 75, 76', BLUE)
s.pw('+3V3', 10, 54); s.w((10, 54), (32, 54))
for i, (ref, v, rt, f) in enumerate([('C18', '22 мкФ', '10 В X7R', 'C12'), ('C19', '22 мкФ', '10 В X7R', 'C12'), ('C20', '100 нФ', '50 В X7R', 'C06')]): CG(s, ref, v, 14 + 9 * i, 55.5, rt, f)
s.text(48, 48, 'Прошивка: S3 держит BOOT в нуле и дёргает EN, дальше по UART. Запасной путь — TP3–TP7 и USB-UART на 3.3 В.\n1 кОм в линиях — чтобы S3 и адаптер на площадках не спорили и чтобы питание не шло через ножки.\nEN: 10 кОм и 1 мкФ, задержка около 10 мс (P4 нужно не меньше 1 мс).\nGPIO36 подтянут к 3.3 В на самом модуле, поэтому вход в прошивку работает без лишних деталей.\nLDO_VO1–VO4 — выходы внутренних стабилизаторов модуля, не трогать.', 1.3)

# ---------- 4 экран
s = lcd
s.zone(5, 6, 57, 41, 'J3: Newhaven NHD-4.0-480480AF-MSXP', BLUE)
j3 = B(s, 'J_NHD_24', 'J3', 'FFC 24 конт., 0.5 мм', 48, 11, mpn='Hirose FH12A-24S-0.5SH(55)', fp='jeep:FFC_24_Newhaven_rev')
s.w((40, 12), j3(2)); s.lab('BL_A', 40, 12); s.w((40, 13.5), j3(1)); s.lab('BL_K', 40, 13.5)
s.w((45, 16), (45, 19)); [s.w((45, y), (47, y)) for y in (16, 17, 18, 19)]; s.w((32, 16), (45, 16)); s.pw('+3V3', 32, 16)
CG(s, 'C21', '1 мкФ', 26, 17.5, '25 В X7R', 'C06'); CG(s, 'C22', '100 нФ', 34, 17.5, '50 В X7R', 'C06'); s.w((26, 16), (32, 16))
for pin, n in ((7, 'DSI_D0P'), (6, 'DSI_D0N'), (10, 'DSI_CLKP'), (9, 'DSI_CLKN'), (13, 'DSI_D1P'), (12, 'DSI_D1N'), (15, 'LCD_RST')): x, y = j3(pin); s.w((43, y), (x, y)); s.hl(n, 43, y, 'L')
r = R(s, 'R22', '10 кОм', 45, 32, side='L'); s.w((45, 30.5), r(1)); s.pw('GND', *r(2))
for pin in (5, 8, 11, 14, 17, 18, 22, 23, 'MP'): x, y = j3(pin); s.w((46, y), (x, y))
s.w((46, 32.5), (46, 40.5)); s.pw('GND', 46, 40.5)
s.nc(j3(3), j3(19), j3(20))
s.text(6, 22, 'Шлейф загнут назад: контакты от платы.\nLANSEL = 1: две линии DSI.\nCSX = 1, SCL = SDA = 0: SPI экрана\nвыключен, команды идут по DSI.\nПары DSI на плате: 5.4–5.8 мм.\nУ P4 и экрана CLKP и CLKN стоят наоборот:\nCLKN проходит под CLKP.', 1.2, GREY)
s.zone(5, 49, 57, 19.5, 'Подсветка Newhaven: 139 мА, яркость ШИМ 5–100 кГц', BLUE)
u4 = B(s, 'TPS61169', 'U4', 'TPS61169DCKR', 18, 56, mpn='TPS61169DCKR', fp='Package_TO_SOT_SMD:SOT-353_SC-70-5')
s.pw('+3V3', 7, 57); s.w((7, 57), u4(5)); CG(s, 'C23', '10 мкФ', 9, 58.5, '16 В X7R', 'C12')
s.text(6, 67.3, 'Без экрана на J3 держать LCD_BL в нуле: U4 поднимает BL_A до 39 В.', 1.2, RED); s.hl('LCD_BL', 15.5, 62, 'L'); s.w((15.5, 62), u4(4)); s.pw('GND', *u4(2))
l = s.sym('Device:L', 'L3', '4.7 мкГн', 22, 53, 90, rating='2.35 А', mpn='Sunlord SWPA4020S4R7MT', fp='Inductor_SMD:L_Sunlord_SWPA4020S', at=[(20, 52.3, 'right'), (24.2, 52.3, 'left'), (30, 52.3, 'left')]); s.w((16, 57), (16, 53), l(1)); s.w(l(2), (29, 53), (29, 57))
d = s.sym('Device:D_Schottky', 'D7', 'SS16', 33, 57, 180, rating='1 А, 60 В', mpn='SS16', fp=FP['SMA']); s.w(u4(1), d(2)); s.w(d(1), (50, 57)); s.lab('BL_A', 50, 57)
CG(s, 'C24', '2.2 мкФ', 41, 58.5, '50 В X7R', 'C12'); r = R(s, 'R23', '1.47 Ом', 31, 62.5, rating='1 %, 0.125 Вт', fp='R08'); s.w(u4(3), (38, 61)); s.lab('BL_K', 38, 61); s.pw('GND', *r(2))

# ---------- 5 часы
s = clk
s.zone(5, 6, 19.5, 27, 'От S3 и накал', GREEN)
for y, n in ((11.5, 'FIL+'), (16, 'BLANK'), (19.5, 'LOAD'), (23, 'CLK'), (26.5, 'DIN')): s.hl(n, 11, y, 'L'); s.w((11, y), (19, y)); s.lab(n, 19, y)
UX, UY = 42, 9
def drv(ref, y, din, c1, c2):
    u = B(s, 'MAX6921AUI', ref, 'MAX6921AUI+', UX, y, mpn='MAX6921AUI+', fp='Package_SO:TSSOP-28_4.4x9.7mm_P0.65mm')
    s.w((31, y + 2), u(8)); s.pw('+12V_VFD', 31, y + 2, 'left'); s.w((31, y + 7), u(7)); s.pw('+3V3_S3', 31, y + 7, 'left')
    CG(s, c1, '100 нФ', 33, y + 3.5, '100 В X7R'); CG(s, c2, '100 нФ', 33, y + 8.5, '100 В X7R')
    for pin, n in ((6, din), (22, 'CLK'), (23, 'LOAD'), (20, 'BLANK')): s.w((34, u(pin)[1]), u(pin)); s.lab(n, 34, u(pin)[1])
    s.pw('GND', *u(21)); return u
s.zone(25.5, 6, 28, 27, 'Первый драйвер', BLUE); s.zone(25.5, 34, 28, 27, 'Второй драйвер', BLUE)
a, b = drv('U101', UY, 'DIN', 'C101', 'C102'), drv('U102', UY + VO, 'DOUT1', 'C103', 'C104')
s.w((34, a(9)[1]), a(9)); s.lab('DOUT1', 34, a(9)[1]); s.nc(b(9))
v = B(s, 'VFD_4BT02', 'DS101', 'Futaba 4-BT-02', 66, UY, fp=FP['VFD'], note='Стекло штатных часов. Посадочное место: docs/clock.md, «Размеры для платы»')
O = lambda i: str(outs[OUTN(i)][1]); used = lambda k: {OUTN(i) for i in range(k)}
for i, (n, _) in enumerate(VT): s.w(a(O(i)), v(n))
for i, (n, _) in enumerate(VB): s.w(b(O(i)), v(n))
s.nc(*[a(str(outs[j][1])) for j in range(20) if j not in used(13)], *[b(str(outs[j][1])) for j in range(20) if j not in used(14)], v('N17'))
s.w(v('N1'), (95, 12)); s.lab('FIL+', 95, 12)
d1 = s.sym('Device:D', 'D101', 'M7 (1N4007)', 90, 13.5, 90, rating='1 А', mpn='M7', fp=FP['SMA']); d2 = s.sym('Device:D', 'D102', 'M7 (1N4007)', 90, 16.5, 90, rating='1 А', mpn='M7', fp=FP['SMA'])
s.w(v('N18'), (90, 18)); s.pw('GND', 90, 18)
for n in ('N2', 'V1', 'V9', 'V16'): s.w(v(n), (87, v(n)[1]))
s.w((87, 25), (87, 28)); r = R(s, 'R101', '200 Ом', 93, 25, 90, '1 %, 0.25 Вт', 'R12', mpn='1206W4F2000T5E'); s.w((87, 25), r(1)); s.w(r(2), (99, 25)); s.pw('+12V_VFD', 99, 25, 'right')
s.text(97, 13.5, 'D101 и D102 держат на\nнити не больше ≈1.5 В,\nкак на родной плате.\nБез них нить сгорит:\nстекло без диодов\nне включать.', 1.4, RED)
s.zone(5, 34, 19.5, 17, 'Гасит часы без S3', GREEN)
r = R(s, 'R102', '10 кОм', 9, 41.5); s.pw('+3V3_S3', *r(1)); s.w(r(2), (9, 44), (12, 44)); s.lab('BLANK', 12, 44); CG(s, 'C105', '1 мкФ', 17, 41.5, '25 В X7R', 'C06'); s.pw('+3V3_S3', 17, 40)
s.text(66, 60, 'В — верхний ряд ножек стекла, Н — нижний, счёт как на родной плате.\nБуква — сегмент, цифра — разряд; 4 — самый правый, 1 — самый левый.\n«цифра 1 ?» — какой это сегмент, проверить программой.\nСетка от U5 через R101, яркость и гашение — ногой BLANK.', 1.3)
s.text(66, 65.5, 'Два диода 1N400x на родной плате проверены мультиметром 2026-12-24:\nпоследовательно 1.2 В, в обратную сторону обрыв.', 1.3)
# ---------- 6. Отдельная защита сетки и анодов. TI SLVSDT4F, табл. 6-1 и разд. 9–11
s = protect
s.zone(5, 6, 106, 36, 'Питание VBB обеих MAX6921 и сетки через R101', RED)
s.hl('VFD_RAW', 9, 17, 'L')
for i, x in enumerate((17, 25)):
    r = R(s, f'R{29+i}', '4.7 Ом', x, 17, 90, '1 %, 2 Вт', 'Resistor_SMD:R_2512_6332Metric')
    s.w((9, 17) if not i else prev, r(1)); prev = r(2)
    s.lab(('VFD_R', 'VFD_F')[i], x + 2, 17)
f2 = s.sym('Device:Polyfuse', 'F2', '200 mA', 33, 17, 90, rating='60 В PPTC', fp='jeep:Littelfuse_1812L020_60DR',
           at=[(33,15.25,''),(33,16,''),(33,18.05,'')])
s.w(prev, f2(1))
u = B(s, 'TPS26621', 'U5', 'TPS26621DRCR', 60, 15, fp='jeep:TI_DRC0010J')
s.w(f2(2), u(1)); s.lab('VFD_IN', 36, 17); s.flag(39, 17)
CG(s, 'C31', '4.7 мкФ', 39, 18.5, '100 В X7S', 'C1210')
r = R(s, 'R31', '1 МОм', 53, 18.5, rating='1 %')
s.w(r(2), u(2)); s.lab('VFD_UV', 55, 20)
r = R(s, 'R32', '12.1 кОм', 46, 21, rating='0.1 %')
s.w((46,17), r(1)); s.w(r(2), (46,24), u(3)); s.lab('VFD_OV', 53,24)
lo = R(s, 'R33', '1 кОм', 46, 29, rating='0.1 %')
s.w((46,24), lo(1)); s.w(lo(2), (46,36), (91,36)); s.lab('VFD_RTN', 48,36)
s.nc(u(4), u(9))
for k in (5,11): s.w(u(k), (u(k)[0],36))
s.pw('GND', *u(6))
r = R(s, 'R34', '44.2 кОм', 81, 30, rating='0.1 %')
s.w(u(7), (81,27), r(1)); s.lab('VFD_ILIM', 74,27); s.w(r(2), (81,36))
c = C(s, 'C33', '470 нФ', 91, 30, '50 В X7R')
s.w(u(8), (91,24), c(1)); s.lab('VFD_DVDT', 74,24); s.w(c(2), (91,36))
s.w(u(10), (105,17)); s.pw('+12V_VFD',105,17)
CG(s, 'C32', '22 мкФ', 88, 18.5, '25 В X7R', 'C1210')
c = s.sym('Device:C_Polarized', 'C2', '100 мкФ', 97, 18.5, rating='50 В, 105 °C', fp=FP['CE']); s.pw('GND', *c(2))
s.text(9, 25, 'От катода D3, лист 2.\nR29 и R30 ограничивают бросок на C31.\nF2 ограничивает ток при КЗ на входе U5.\nНакал от 5 В идёт отдельно.', 1.6)
s.zone(5, 45, 50, 19, 'Проверка без стекла', BLUE)
s.text(7, 49, 'Измерять вход на C31 и выход на C32 относительно GND.\nПри 12 В и 50 мА ожидается около 10.6–10.7 В на C32.\nНа IN отсечка около 15.72 В, возврат около 14.67 В.\nПлавный пуск до 13.7 В занимает примерно 0.13 с.\nSHDN подтянут внутри U5. FLT оставлен свободным.', 1.6)
s.zone(58, 45, 53, 19, 'Отдельная опора RTN', RED)
s.text(60, 49, 'Площадка 11 и вывод 5 образуют островок VFD_RTN.\nНе соединять его с GND или землёй осциллографа.\nДелитель R32/R33, R34 и C33 возвращаются на RTN.\nКонтроль OVP относительно RTN — дифференциальным щупом.\nПредел тока U5 около 152 мА при перепаде 1 В.', 1.6)
M.dump(f'{HW}/main')
os.makedirs(f'{HW}/lib', exist_ok=True); L.write_own(f'{HW}/lib/jeep.kicad_sym')

# для чтения: один PDF и картинки страниц
import subprocess
CLI = '/Applications/KiCad/KiCad.app/Contents/MacOS/kicad-cli'
subprocess.run([CLI, 'sch', 'export', 'pdf', '-o', f'{HW}/schematic.pdf', f'{HW}/main/jeep-main.kicad_sch'], capture_output=True, check=True)
names = ['1-overview', '2-power', '3-s3', '4-p4', '5-screen', '6-clock', '7-vfd-supply']; os.makedirs(f'{HW}/pages', exist_ok=True)
for i, n in enumerate(names, 1):
    subprocess.run(['gs', '-q', '-dNOPAUSE', '-dBATCH', '-sDEVICE=png16m', '-r170', '-dTextAlphaBits=4', '-dGraphicsAlphaBits=4', f'-dFirstPage={i}', f'-dLastPage={i}', f'-sOutputFile={HW}/pages/{n}.png', f'{HW}/schematic.pdf'], check=True)
