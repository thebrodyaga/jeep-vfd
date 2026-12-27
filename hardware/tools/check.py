#!/usr/bin/env python3
"""Сверяет схему с таблицей соединений, выписанной отдельно из даташитов и docs/.
Запуск: python3 hardware/tools/check.py (нужен kicad-cli из KiCad.app)."""
import subprocess, sys, os, tempfile, xml.etree.ElementTree as ET
HW = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); CLI = '/Applications/KiCad/KiCad.app/Contents/MacOS/kicad-cli'
E = {'main': """
J1: 1 IGN_F, 2 GND, 3 ILL, 4 PRK
D1: 1 IGN_F, 2 GND
D2: 2 IGN_F, 1 VIN_BUCK
D3: 2 IGN_F, 1 VFD_RAW
R29: 1 VFD_RAW, 2 VFD_R
R30: 1 VFD_R, 2 VFD_F
F2: 1 VFD_F, 2 VFD_IN
U5: 1 VFD_IN, 2 VFD_UV, 3 VFD_OV, 4 -, 5 VFD_RTN, 6 GND, 7 VFD_ILIM, 8 VFD_DVDT, 9 -, 10 +12V_VFD, 11 VFD_RTN
C31: 1 VFD_IN, 2 GND
C32: 1 +12V_VFD, 2 GND
C33: 1 VFD_DVDT, 2 VFD_RTN
R31: 1 VFD_IN, 2 VFD_UV
R32: 1 VFD_IN, 2 VFD_OV
R33: 1 VFD_OV, 2 VFD_RTN
R34: 1 VFD_ILIM, 2 VFD_RTN
C1: 1 VIN_BUCK, 2 GND
C2: 1 +12V_VFD, 2 GND
R1: 1 +5V, 2 FIL+
U1: 1 GND, 2 VIN_BUCK, 3 VIN_BUCK, 4 n_rt, 5 n_fb, 6 -, 7 n_boot, 8 n_sw, 9 GND
R3: 1 n_rt, 2 GND
C5: 1 n_boot, 2 n_sw
L1: 1 n_sw, 2 +5V
R4: 1 +5V, 2 n_fb
R5: 1 n_fb, 2 GND
U2: 1 n_fb2, 2 +5V, 3 +5V, 4 GND, 5 n_sw2, 6 n_bst2
R27: 1 +3V3, 2 n_fb2
R28: 1 n_fb2, 2 GND
C30: 1 +3V3, 2 n_fb2
C11: 1 n_bst2, 2 n_sw2
L2: 1 n_sw2, 2 +3V3
A1: P1-1 +3V3_S3, P1-2 +3V3_S3, P1-21 +5V, P2-4 ILL_ADC, P2-5 PRK_ADC, P1-4 VFD_DIN, P1-5 VFD_CLK, P1-6 VFD_LOAD, P1-7 VFD_BLANK, P1-12 S3_BOOT, P1-15 S3_EN, P1-10 S3_TX, P1-11 S3_RX, P1-22 GND, P2-1 GND, P2-21 GND, P2-22 GND, * -
R10: 1 ILL, 2 n_ill
R11: 1 n_ill, 2 GND
C15: 1 n_ill, 2 GND
D5: 1 GND, 2 +3V3_S3, 3 n_ill
R12: 1 n_ill, 2 ILL_ADC
R13: 1 PRK, 2 n_prk
R14: 1 n_prk, 2 GND
C16: 1 n_prk, 2 GND
D6: 1 GND, 2 +3V3_S3, 3 n_prk
R15: 1 n_prk, 2 PRK_ADC
R6: 1 VFD_BLANK, 2 BLANK
R7: 1 VFD_LOAD, 2 LOAD
R8: 1 VFD_CLK, 2 CLK
R9: 1 VFD_DIN, 2 DIN
R16: 1 S3_EN, 2 P4_EN
R17: 1 +3V3, 2 P4_EN
C17: 1 P4_EN, 2 GND
R18: 1 S3_BOOT, 2 P4_BOOT
R19: 1 +3V3, 2 P4_BOOT
R20: 1 S3_TX, 2 P4_RXD
R21: 1 S3_RX, 2 P4_TXD
TP1: 1 +5V
TP2: 1 +3V3
TP3: 1 P4_EN
TP4: 1 P4_BOOT
TP5: 1 P4_RXD
TP6: 1 P4_TXD
TP7: 1 GND
U3: 1 P4_EN, 18 LCD_RST, 19 LCD_BL, 20 GND, 21 DSI_D1P, 22 DSI_D1N, 23 DSI_CLKN, 24 DSI_CLKP, 25 DSI_D0P, 26 DSI_D0N, 27 GND, 34 GND, 47 P4_BOOT, 49 P4_TXD, 50 P4_RXD, 55 GND, 73 GND, 74 +3V3, 75 +3V3, 76 +3V3, * -
J3: 1 BL_K, 2 BL_A, 3 -, 4 +3V3, 5 GND, 6 DSI_D0N, 7 DSI_D0P, 8 GND, 9 DSI_CLKN, 10 DSI_CLKP, 11 GND, 12 DSI_D1N, 13 DSI_D1P, 14 GND, 15 LCD_RST, 16 +3V3, 17 GND, 18 GND, 19 -, 20 -, 21 +3V3, 22 GND, 23 GND, 24 +3V3, MP GND
R22: 1 LCD_RST, 2 GND
U4: 1 n_blsw, 2 GND, 3 BL_K, 4 LCD_BL, 5 +3V3
L3: 1 +3V3, 2 n_blsw
D7: 2 n_blsw, 1 BL_A
C24: 1 BL_A, 2 GND
R23: 1 BL_K, 2 GND
""" + ''.join(f'C{n}: 1 {v}, 2 GND\n' for v, l in {'VIN_BUCK': (3, 4), '+5V': (6, 7, 8, 9, 10, 14), '+3V3': (12, 13, 18, 19, 20, 21, 22, 23)}.items() for n in l) + """U101: 8 +12V_VFD, 9 DOUT1, 20 BLANK, 21 GND, 22 CLK, 23 LOAD, 6 DIN, 7 +3V3_S3, 24 a12, 25 a11, 26 a10, 27 a9, 28 a8, 1 a7, 2 a6, 3 a5, 4 a4, 5 a3, 10 a2, 11 a1, 12 a0, * -
U102: 8 +12V_VFD, 9 -, 20 BLANK, 21 GND, 22 CLK, 23 LOAD, 6 DOUT1, 7 +3V3_S3, 24 b0, 25 b1, 26 b2, 27 b3, 28 b4, 1 b5, 2 b6, 3 b7, 4 b8, 5 b9, 10 b10, 11 b11, 12 b12, 13 b13, * -
DS101: V1 n_grid, V2 a0, V3 a1, V4 a2, V5 a3, V6 a4, V7 a5, V8 a6, V9 n_grid, V10 a7, V11 a8, V12 a9, V13 a10, V14 a11, V15 a12, V16 n_grid, N1 FIL+, N2 n_grid, N3 b0, N4 b1, N5 b2, N6 b3, N7 b4, N8 b5, N9 b6, N10 b7, N11 b8, N12 b9, N13 b10, N14 b11, N15 b12, N16 b13, N17 -, N18 GND
D101: 2 FIL+, 1 n_mid
D102: 2 n_mid, 1 GND
R101: 1 n_grid, 2 +12V_VFD
R102: 1 +3V3_S3, 2 BLANK
C101: 1 +12V_VFD, 2 GND
C103: 1 +12V_VFD, 2 GND
C102: 1 +3V3_S3, 2 GND
C104: 1 +3V3_S3, 2 GND
C105: 1 +3V3_S3, 2 GND
"""}
bad = 0
for prj, txt in E.items():
    f = tempfile.mktemp('.xml'); subprocess.run([CLI, 'sch', 'export', 'netlist', '--format', 'kicadxml', '-o', f, f'{HW}/{prj}/jeep-{prj}.kicad_sch'], capture_output=True)
    real = {(n.get('ref'), n.get('pin')): net.get('name') for net in ET.parse(f).iter('net') for n in net.iter('node')}
    size = {}
    for v in real.values(): size[v] = size.get(v, 0) + 1
    want, rest = {}, set()
    for line in txt.strip().splitlines():
        ref, ps = line.split(': ')
        for p in ps.split(', '):
            a, b = p.split(' ')
            if a == '*': rest.add(ref)
            else: want[ref, a] = b
    m, back = {}, {}
    for k, v in real.items():
        w = want.pop(k, '-' if k[0] in rest else None)
        if w is None: print(prj, 'нет в таблице:', k, v); bad += 1; continue
        if w == '-':
            if size[v] != 1: print(prj, 'должна быть свободна:', k, v); bad += 1
            continue
        if m.setdefault(w, v) != v or back.setdefault(v, w) != w: print(prj, 'расхождение:', k, 'ждали', w, 'в схеме', v); bad += 1
        if w[0].isupper() or w[0] == '+':
            if v.split('/')[-1] != w: print(prj, 'имя цепи:', k, w, v); bad += 1
    for k in want: print(prj, 'нет на схеме:', k, want[k]); bad += 1
    print(f'{prj}: ножек {len(real)}, цепей {len(m)}')
print('Всё сходится' if not bad else f'Ошибок: {bad}'); sys.exit(bool(bad))
