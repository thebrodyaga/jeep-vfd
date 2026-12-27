# Маленький генератор схем KiCad 10. Координаты в клетках по 2.54 мм, y вниз.
import re, uuid, json, os
U = 2.54
KI = '/Applications/KiCad/KiCad.app/Contents/SharedSupport/symbols'
NS = uuid.UUID('6f1d7c1e-7d0b-4f5b-9a55-0c1f0e8b1988')
def uid(*k): return str(uuid.uuid5(NS, '|'.join(map(str, k))))   # постоянные id: плата не теряет связь со схемой
def q(s): return '"' + str(s).replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n') + '"'
def mm(v): return f'{round(v * U, 4):g}'
def eff(size=1.27, just='', hide=False, color=None, bold=False):
    c = f'(color {color[0]} {color[1]} {color[2]} 1)' if color else ''
    b = '(bold yes)' if bold else ''
    j = f'(justify {just})' if just else ''
    return f'(effects (font (size {size} {size}){b}{c}){j})'

# ---------- библиотека
def _block(t, i):
    d = 0; s = False; j = i
    while True:
        ch = t[j]
        if s:
            if ch == '\\': j += 1
            elif ch == '"': s = False
        elif ch == '"': s = True
        elif ch == '(': d += 1
        elif ch == ')':
            d -= 1
            if d == 0: return t[i:j + 1]
        j += 1
class Lib:
    def __init__(self): self.src = {}; self.pins = {}; self.power = set()
    def std(self, lib, name):
        t = open(f'{KI}/{lib}.kicad_sym', encoding='utf8').read()
        self._add(f'{lib}:{name}', _block(t, t.index(f'(symbol "{name}"')))
    def own(self, name, text): self._add('jeep:' + name, text)
    def _add(self, lid, text):
        self.src[lid] = text
        P = []
        for m in re.finditer(r'\(symbol "[^"]*_(\d+)_(\d+)"', text):
            b = _block(text, m.start()); unit = int(m.group(1))
            for p in re.finditer(r'\(pin (\w+) (\w+)\s*\(at ([-\d.]+) ([-\d.]+) (\d+)\)', b):
                pb = _block(b, p.start()); num = re.search(r'\(number "([^"]+)"', pb).group(1)
                P.append((num, unit, float(p.group(3)) / U, float(p.group(4)) / U, p.group(1)))
        self.pins[lid] = P
        if '(power' in text[:200]: self.power.add(lid)
    def embed(self, lid):
        n = lid.split(':')[1]
        return self.src[lid].replace(f'(symbol "{n}"', f'(symbol "{lid}"', 1)
    def write_own(self, path):
        body = '\n'.join(v for k, v in self.src.items() if k.startswith('jeep:'))
        open(path, 'w', encoding='utf8').write(f'(kicad_symbol_lib (version 20251024) (generator "jeep") (generator_version "10.0")\n{body}\n)\n')

def _prop(n, v, x=0, y=0, hide=False, just=''):
    return f'(property {q(n)} {q(v)} (at {mm(x)} {mm(y)} 0) (show_name no) (do_not_autoplace no) {"(hide yes)" if hide else ""} {eff(1.27, just)})'
def _head(name, ref, desc, extra=''):
    return (f'(symbol "{name}" {extra} (exclude_from_sim no) (in_bom yes) (on_board yes) (in_pos_files yes) (duplicate_pin_numbers_are_jumpers no)\n'
            + _prop('Reference', ref, 0, 1) + _prop('Value', name, 0, 2) + _prop('Footprint', '', hide=True) + _prop('Datasheet', '', hide=True) + _prop('Description', desc, hide=True))
def box(name, ref, w, h, units, desc=''):
    """units: список словарей {'L':[(ряд, номера, имя, тип)], 'R':..., 'T':[(x,..)], 'B':..., 'w','h'}; номера через запятую = одна точка"""
    s = _head(name, ref, desc, '(pin_names (offset 0.6))')
    for i, un in enumerate(units, 1):
        ww, hh = un.get('w', w), un.get('h', h)
        s += f'(symbol "{name}_{i}_1" (rectangle (start 0 0) (end {mm(ww)} {mm(-hh)}) (stroke (width 0.25) (type default)) (fill (type background)))'
        ln = un.get('len', 1)
        for side, X, Y, A in (('L', lambda r: -ln, lambda r: -r, 0), ('R', lambda r: ww + ln, lambda r: -r, 180), ('T', lambda r: r, lambda r: ln, 270), ('B', lambda r: r, lambda r: -hh - ln, 90)):
            for r, nums, nm, ty in un.get(side, []):
                for k, n in enumerate(str(nums).split(",")):
                    if k: ty = "passive"   # скрытая ножка питания в KiCad сама стала бы отдельной цепью
                    hid = '(hide yes)' if k else ''
                    s += f'(pin {ty} line (at {mm(X(r))} {mm(Y(r))} {A}) (length {mm(ln)}) {hid} (name {q(nm)} {eff()}) (number {q(n)} {eff(1.1)}))'
        s += ')'
    return s + '(embedded_fonts no))'
def power(name):
    ln = lambda *p: f'(polyline (pts {" ".join(f"(xy {a} {b})" for a, b in p)}) (stroke (width 0) (type default)) (fill (type none)))'
    return ('(symbol "%s" (power global) (pin_numbers (hide yes)) (pin_names (offset 0) (hide yes)) (exclude_from_sim no) (in_bom yes) (on_board yes) (in_pos_files yes) (duplicate_pin_numbers_are_jumpers no)' % name
            + _prop('Reference', '#PWR', 0, -1.5, True) + _prop('Value', name, 0, 1.4) + _prop('Footprint', '', hide=True) + _prop('Datasheet', '', hide=True) + _prop('Description', 'power', hide=True)
            + f'(symbol "{name}_0_1" {ln((-0.762, 1.27), (0, 2.54), (0.762, 1.27))}{ln((0, 0), (0, 2.54))})'
            + f'(symbol "{name}_1_1" (pin power_in line (at 0 0 90) (length 0) (name "" {eff()}) (number "1" {eff()})))(embedded_fonts no))')
def bav199():
    pl = lambda f, *p: f'(polyline (pts {" ".join(f"(xy {a} {b})" for a, b in p)}) (stroke (width 0.254) (type default)) (fill (type {f})))'
    g = ''
    for y in (-2.54, 2.54):
        g += pl('none', (-1.27, y - 1), (1.27, y - 1), (0, y + 1), (-1.27, y - 1)) + pl('none', (-1.27, y + 1), (1.27, y + 1))
    g += pl('none', (0, -5.08), (0, 5.08)) + pl('none', (-2.54, 0), (0, 0)) + '(circle (center 0 0) (radius 0.3) (stroke (width 0) (type default)) (fill (type outline)))'
    pin = lambda n, x, y, a: f'(pin passive line (at {x} {y} {a}) (length 2.54) (name "" {eff()}) (number "{n}" {eff(1.0)}))'
    return _head('BAV199', 'D', 'Два диода последовательно, малая утечка, SOT-23: 1 анод, 2 катод, 3 середина', '(pin_names (offset 0) (hide yes))') + f'(symbol "BAV199_0_1" {g})(symbol "BAV199_1_1" {pin(3, -5.08, 0, 0)}{pin(2, 0, 7.62, 270)}{pin(1, 0, -7.62, 90)})(embedded_fonts no))'

# ---------- лист
class Placed:
    def __init__(s, pins): s._p = pins
    def __call__(s, n): return s._p[str(n)]
class Sheet:
    def __init__(s, prj, fn, title, page, name=None, paper='A4'):
        s.prj, s.fn, s.title, s.page, s.paper = prj, fn, title, page, paper
        s.name = name or title
        s.uuid = uid(prj.name, fn); s.o = []; s.segs = []; s.ends = []; s.libs = {}; s.subs = []; s.npwr = 0; s.path = None
        prj.sheets.append(s)
    def sym(s, lid, ref, val, x, y, rot=0, unit=1, rating='', mpn='', fp='', note='', side='R', dnp=False, board=True, at=None, hideval=False):
        L = s.prj.lib; s.libs[lid] = 1
        P = {}
        for n, u, px, py, ty in L.pins[lid]:
            if u not in (0, unit): continue
            dx, dy = {0: (px, -py), 90: (-py, -px), 180: (-px, py), 270: (py, px)}[rot]
            P[n] = (round(x + dx, 3), round(y + dy, 3)); s.ends.append((P[n], ref + '.' + n))
        ang = 90 if rot in (90, 270) else 0
        horiz = (lid in ('Device:R', 'Device:C', 'Device:C_Polarized', 'Device:L') and rot in (90, 270)) or (lid.startswith('Device:D') and rot in (0, 180))
        if at: pos = at
        elif horiz: pos = [(x, y - 1.75, ''), (x, y - 1.0, ''), (x, y + 1.05, '')]
        else:
            g = 1.1 if lid.startswith('Device:C') else .85
            sg, j = (-1, 'right') if side == 'L' else (1, 'left')
            pos = [(x + sg * g, y + k, j) for k in (-.8, 0, .8)]
        flip = {'left': 'right', 'right': 'left', '': ''}
        def prop(n, v, p, hide=False):
            j = p[2]
            if rot in (90, 180): j = flip[j]                      # KiCad поворачивает текст вместе с символом
            return f'(property {q(n)} {q(v)} (at {mm(p[0])} {mm(p[1])} {ang}) (show_name no) (do_not_autoplace no) {"(hide yes)" if hide else ""} {eff(1.27, j)})'
        c = (x, y, '')
        pr = prop('Reference', ref, pos[0], lid in L.power) + prop('Value', val, pos[1], hideval) + prop('Footprint', fp, c, True) + prop('Datasheet', '', c, True) + prop('Description', note, c, True)
        if rating: pr += prop('Rating', rating, pos[2])
        j = s.prj.parts.get(ref)
        if j or mpn: pr += prop('MPN', j['mpn'] if j else mpn, c, True)
        if j: pr += prop('LCSC', j['lcsc'], c, True)
        u_ = uid(s.prj.name, s.fn, ref, unit)
        s.o.append((lambda path, u_=u_, pr=pr, P=P: f'(symbol (lib_id "{lid}") (at {mm(x)} {mm(y)} {rot}) (unit {unit}) (body_style 1) (exclude_from_sim no) (in_bom {"no" if lid in L.power or lid == "Connector:TestPoint" else "yes"}) (on_board {"yes" if board else "no"}) (in_pos_files yes) (dnp {"yes" if dnp else "no"}) (uuid "{u_}")\n{pr}'
                    + ''.join(f'(pin "{n}" (uuid "{uid(u_, n)}"))' for n in P) + f'(instances (project "{s.prj.name}" (path "{path}" (reference "{ref}") (unit {unit})))))'))
        return Placed(P)
    def pw(s, name, x, y, d='up'):
        """питание: стрелка вверх / влево / вправо; GND всегда вниз"""
        s.npwr += 1; ref = f'#PWR{s.page}{s.npwr:02d}'
        if name == 'GND': return s.sym('power:GND', ref, 'GND', x, y, at=[(x, y, '')] * 3, hideval=True)
        lid = {'+5V': 'power:+5V', '+3V3': 'power:+3V3'}.get(name, 'jeep:' + name)
        rot = {'up': 0, 'left': 90, 'right': 270}[d]
        p = {'up': (x, y - 1.4, ''), 'left': (x - 1.25, y, 'right'), 'right': (x + 1.25, y, 'left')}[d]
        if rot == 90: p = (p[0], p[1], p[2])
        return s.sym(lid, ref, name, x, y, rot, at=[p] * 3)
    def flag(s, x, y):
        s.npwr += 1; return s.sym('power:PWR_FLAG', f'#FLG{s.page}{s.npwr:02d}', 'PWR_FLAG', x, y, at=[(x, y, '')] * 3, hideval=True)
    def w(s, *pts):
        for a, b in zip(pts, pts[1:]):
            assert a[0] == b[0] or a[1] == b[1], (s.fn, 'косой провод', a, b)
            if a == b: continue
            s.segs.append((a, b))
    def nc(s, *pts):
        for x, y in pts: s.o.append(lambda path, x=x, y=y: f'(no_connect (at {mm(x)} {mm(y)}) (uuid "{uid(s.fn, "nc", x, y)}"))')
    def lab(s, n, x, y, d='R', kind='label', shape='bidirectional'):
        """d — куда уходит текст от точки"""
        a, j = (0, 'left') if d == 'R' else (180, 'right')
        s.ends.append(((x, y), 'label ' + n))
        if kind == 'label': s.o.append(lambda path: f'(label {q(n)} (at {mm(x)} {mm(y)} {a}) {eff(1.27, j + " bottom")} (uuid "{uid(s.fn, n, x, y)}"))')
        else: s.o.append(lambda path: f'(hierarchical_label {q(n)} (shape {shape}) (at {mm(x)} {mm(y)} {a}) {eff(1.27, j)} (uuid "{uid(s.fn, n, x, y)}"))')
    def hl(s, n, x, y, d='R', shape='bidirectional'): s.lab(n, x, y, d, 'h', shape)
    def text(s, x, y, t, size=1.5, color=None, bold=False):
        s.o.append(lambda path: f'(text {q(t)} (exclude_from_sim no) (at {mm(x)} {mm(y)} 0) {eff(size, "left top", color=color, bold=bold)} (uuid "{uid(s.fn, "t", x, y)}"))')
    def zone(s, x, y, w, h, t='', color=(120, 120, 120)):
        s.o.append(lambda path: f'(rectangle (start {mm(x)} {mm(y)}) (end {mm(x + w)} {mm(y + h)}) (stroke (width 0.2) (type dash) (color {color[0]} {color[1]} {color[2]} 1)) (fill (type none)) (uuid "{uid(s.fn, "z", x, y)}"))')
        if t: s.text(x + .5, y + .5, t, 1.6, color, True)
    def sub(s, sh, x, y, w, h, pins):
        """pins: {имя: (x, y)}"""
        u_ = uid(s.prj.name, 'sheet', sh.fn); s.subs.append((sh, u_)); sh.path = f'/{s.uuid}/{u_}'
        ps = ''
        for n, (px, py) in pins.items():
            a, j = (180, 'left') if px == x else (0, 'right')
            ps += f'(pin {q(n)} bidirectional (at {mm(px)} {mm(py)} {a}) (uuid "{uid(u_, n)}") {eff(1.27, j)})'; s.ends.append(((px, py), sh.fn + '.' + n))
        s.o.append(lambda path: f'(sheet (at {mm(x)} {mm(y)}) (size {mm(w)} {mm(h)}) (exclude_from_sim no) (in_bom yes) (on_board yes) (dnp no) (stroke (width 0.25) (type solid)) (fill (color 235 243 250 1)) (uuid "{u_}") (property "Sheetname" {q(sh.name)} (at {mm(x)} {mm(y - .3)} 0) (show_name no) (do_not_autoplace no) {eff(1.8, "left bottom", bold=True)}) (property "Sheetfile" {q(sh.fn)} (at {mm(x)} {mm(y + h + .3)} 0) (show_name no) (do_not_autoplace no) (hide yes) {eff(1.27, "left top")}) {ps} (instances (project "{s.prj.name}" (path "/{s.uuid}" (page "{sh.page}")))))')
    def _junctions(s):
        pts = [p for sg in s.segs for p in sg] + [p for p, _ in s.ends]
        J = set()
        for p in set(pts):
            n = sum(p in sg for sg in s.segs) + sum(1 for e, nm in {(e, nm.split('.')[0]) for e, nm in s.ends} if e == p and not nm.startswith('label'))
            thru = sum(1 for a, b in s.segs if p not in (a, b) and min(a[0], b[0]) <= p[0] <= max(a[0], b[0]) and min(a[1], b[1]) <= p[1] <= max(a[1], b[1]))
            if n + 2 * thru >= 3: J.add(p)
        return J
    def dump(s, folder):
        path = s.path or '/' + s.uuid
        root = s is s.prj.sheets[0]
        L = s.prj.lib
        body = [f(path) for f in s.o]
        body += [f'(wire (pts (xy {mm(a[0])} {mm(a[1])}) (xy {mm(b[0])} {mm(b[1])})) (stroke (width 0) (type default)) (uuid "{uid(s.fn, "w", a, b)}"))' for a, b in dict.fromkeys(s.segs)]
        body += [f'(junction (at {mm(x)} {mm(y)}) (diameter 0) (color 0 0 0 0) (uuid "{uid(s.fn, "j", x, y)}"))' for x, y in sorted(s._junctions())]
        tb = f'(title_block (title {q(s.title)}) (date "{s.prj.date}") (rev "{s.prj.rev}") (company {q(s.prj.company)}) (comment 1 {q(s.prj.comment)}))'
        t = f'(kicad_sch (version 20260306) (generator "eeschema") (generator_version "10.0") (uuid "{s.uuid}") (paper "{s.paper}") {tb}\n(lib_symbols\n' + '\n'.join(L.embed(l) for l in s.libs) + ')\n' + '\n'.join(body)
        if root: t += '\n(sheet_instances (path "/" (page "1")))'
        open(f'{folder}/{s.fn}', 'w', encoding='utf8').write(t + '\n(embedded_fonts no))\n')
class Project:
    parts = {}                                                    # обозначение -> деталь JLCPCB, задаёт build.py
    def __init__(s, name, lib, company, comment, date, rev): s.name, s.lib, s.company, s.comment, s.date, s.rev, s.sheets = name, lib, company, comment, date, rev, []
    def dump(s, folder):
        os.makedirs(folder, exist_ok=True)
        for sh in s.sheets: sh.dump(folder)
        pro = f'{folder}/{s.name}.kicad_pro'
        J = json.load(open(pro)) if os.path.exists(pro) else {'meta': {'filename': f'{s.name}.kicad_pro', 'version': 3}}
        J['sheets'] = [[sh.uuid if i == 0 else sh.path.split('/')[-1], 'Root' if i == 0 else sh.name] for i, sh in enumerate(s.sheets)]; json.dump(J, open(pro, 'w'), indent=2, ensure_ascii=False)
        open(f'{folder}/sym-lib-table', 'w').write('(sym_lib_table\n  (version 7)\n  (lib (name "jeep") (type "KiCad") (uri "${KIPRJMOD}/../lib/jeep.kicad_sym") (options "") (descr "Детали проекта Jeep VFD"))\n)\n')
