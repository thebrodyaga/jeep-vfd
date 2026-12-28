#!/usr/bin/env python3
"""Делает BOM для заказа сборки в JLCPCB: hardware/bom/jeep-main.csv. Детали берёт из схемы, номера — из jlc.py.
Запуск: python3 hardware/tools/bom.py, после build.py."""
import csv, io, os, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from jlc import PART, OWN, SOCKET, DATE
HW = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); CLI = '/Applications/KiCad/KiCad.app/Contents/MacOS/kicad-cli'
def latin(v): return v.replace(' мм', ' mm').replace('мкФ', 'uF').replace('нФ', 'nF').replace('пФ', 'pF').replace('мкГн', 'uH').replace('МОм', 'Mohm').replace('кОм', 'kohm').replace('Ом', 'ohm').replace(' конт.', 'P').replace(', с ключом', '').replace('×', 'x')
os.makedirs(f'{HW}/bom', exist_ok=True); bad = 0; seen = set()
for b in ('main',):
    f = tempfile.mktemp('.csv')
    subprocess.run([CLI, 'sch', 'export', 'bom', '--fields', 'Reference,Value,Footprint,MPN,LCSC', '--group-by', '', '-o', f, f'{HW}/{b}/jeep-{b}.kicad_sch'], capture_output=True, check=True)
    G, own = {}, []
    for r in csv.DictReader(open(f, encoding='utf8')):
        ref = r['Reference']; seen.add(ref)
        if ref in OWN: own.append(ref); continue
        if ref not in PART: print(b, 'нет номера JLCPCB:', ref, r['Value']); bad += 1; continue
        if r['LCSC'] != PART[ref]['lcsc']: print(b, 'в схеме старый номер, запусти build.py:', ref); bad += 1
        G.setdefault(r['LCSC'], []).append(r)
    num = lambda x: (x.rstrip('0123456789'), int(x[len(x.rstrip('0123456789')):]))
    with open(f'{HW}/bom/jeep-{b}.csv', 'w', newline='', encoding='utf8') as o:
        w = csv.writer(o); w.writerow(['Comment', 'Designator', 'Footprint', 'JLCPCB Part #', 'Quantity', 'MPN'])
        for c, rs in sorted(G.items(), key=lambda t: min(num(r['Reference']) for r in t[1])):
            if len({r['Value'] for r in rs}) > 1: print(b, 'один номер на разные номиналы:', c, ', '.join(f"{r['Reference']} {r['Value']}" for r in rs)); bad += 1
            refs = sorted((r['Reference'] for r in rs), key=num); p = PART[refs[0]]
            w.writerow([latin(rs[0]['Value']), ','.join(refs), rs[0]['Footprint'].split(':')[-1] or 'DO-218AB', c, len(refs), p['mpn']])
        S = [(a, SOCKET[a]) for a in own if a in SOCKET]
        for a, p in S: w.writerow([f"Female header 1x{p['pins']} 2.54 mm, 8.5 mm", ','.join(p['refs']), f"PinSocket_1x{p['pins']}_P2.54mm", p['lcsc'], 2, p['mpn']])
    P = [PART[r['Reference']] for rs in G.values() for r in rs] + [p for _, p in S for _ in (1, 2)]
    ext = sum(PART[rs[0]['Reference']]['kind'] != 'Basic' for rs in G.values())
    print(f"{b}: деталей {len(P)}, видов {len(G) + len(S)}, из них Extended {ext + len(S)}, на одну плату ${sum(float(p['price']) for p in P):.2f}; отдельно: {', '.join(own)}")
for r in set(PART) - seen: print('в jlc.py лишнее:', r); bad += 1
print('BOM сходится со схемой, цены на ' + DATE if not bad else f'Ошибок: {bad}'); sys.exit(bool(bad))
