'use strict';
/* Плата и схема. Данные готовит ../pcb.py из файла KiCad, мм от угла платы, вид со стороны деталей.
   Спереди плата видна зеркально: рисунок переворачивается целиком, подписи — обратно. */
(() => {
const D = window.BOARD, $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const { lang, t: tr } = window.i18n, L = ['ru', 'en', 'ka'].indexOf(lang);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const [W, H] = D.size;
const S = { mode: 'board', side: 'F', layer: '', part: null, net: null, find: '' };
const part = Object.fromEntries(D.parts.map(p => [p.r, p]));
const role = {};
D.notes.forEach(g => g.rows.forEach(r => r.refs.forEach(ref => { role[ref] = r; })));
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const fmt = (v, d = 2) => String(+v.toFixed(d));
const kb = n => n > 1e6 ? fmt(n / 1e6, 1) + ' ' + tr('МБ') : Math.round(n / 1e3) + ' ' + tr('КБ');
let ready = false;                                                                 // при открытии страницы показываем сразу, без перелёта
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

/* ---------- имена ---------- */
const UNITS = [['МОм', 'MΩ'], ['кОм', 'kΩ'], ['Ом', 'Ω'], ['мкФ', 'µF'], ['нФ', 'nF'], ['пФ', 'pF'], ['мкГн', 'µH']];
const valueOf = p => {
  const v = tr(p.v);
  if (lang !== 'ru') return UNITS.reduce((s, [a, b]) => s.replace(a, b), v).replace(/(\d) В$/, '$1 V');
  return v.replace(/(\d) mA$/, '$1 мА');
};
const free = i => i < 0 || D.nets[i].startsWith('unconnected');
const netName = i => D.nets[i].replace(/^\/([^/]*\/)?/, '').replace(/^Net-\((.*)\)$/, '$1');
// Цвета те же, что у линий на общей схеме.
const KINDS = {
  v12: ['#ff6b5c', '12 В и провода'], v5: ['#d6b23c', '5 В и накал'], v3: ['#ff9447', '3.3 В'], s3: ['#e368b4', '3.3 В от S3'],
  gnd: ['#8b9aa3', 'минус'], sig: ['#5fb0f5', 'сигналы'], seg: ['#62c884', 'сегменты'], grid: ['#b394f0', 'сетка и VFD_RTN']
};
const kindOf = name => name === 'GND' ? 'gnd' : /VFD_RTN|В16/.test(name) ? 'grid' : /\(DS101/.test(name) ? 'seg' : name === '+3V3_S3' ? 's3'
  : /^\+3V3|BL_A|D7-A|U2-(SW|BST)/.test(name) ? 'v3' : /^\+5V|FIL|D101-K|U1-(SW|BOOT)/.test(name) ? 'v5'
  : /^\+12V|IGN|VIN_BUCK|VFD_(RAW|IN|F|R)$|\/(ILL|PRK)$/.test(name) ? 'v12' : 'sig';
const kind = D.nets.map(kindOf), colour = i => i < 0 || free(i) ? '#55646d' : KINDS[kind[i]][0];

const legend = Object.values(KINDS).map(([c, name]) => `<span><i style="background:${c}"></i>${tr(name)}</span>`).join('');

/* ---------- рисунок платы ---------- */
const BODY = { R: '#22282d', C: '#94705a', D: '#2c3135', U: '#262b30', L: '#59626a', F: '#3d7f58', J: '#dcd2b5' };
const MODULES = { A1: ['S3', 17.6, 45.3, 4], U3: ['P4', 34.1, 79.3, 6], DS101: null };                    // стекло подписано на самой плате
const padShape = (p, extra = '') => {
  const [, , , x, y, w, h, a, r] = p;
  return `<rect x="${fmt(x - w / 2, 3)}" y="${fmt(y - h / 2, 3)}" width="${w}" height="${h}" rx="${r}"${a % 180 ? ` transform="rotate(${-a} ${x} ${y})"` : ''}${extra}/>`;
};
const label = (text, x, y, size, turn = 0, cls = '') =>
  `<text${cls && ` class="${cls}"`} transform="translate(${x} ${y})${S.side === 'B' ? ' scale(-1 1)' : ''}${turn ? ` rotate(${-turn})` : ''}" y="${fmt(size / 2)}" font-size="${fmt(size * 1.36)}">${esc(text)}</text>`;
const onSide = p => p.s === S.side, light = p => p && (p.c || p.r === 'J3');       // на светлых деталях подпись тёмная
const bounds = p => {                                                              // деталь вместе с площадками
  const xs = [], ys = [];
  if (p.b) { xs.push(p.b[0], p.b[0] + p.b[2]); ys.push(p.b[1], p.b[1] + p.b[3]); }
  for (const [, , , x, y, w, h, a] of p.p) { const [u, v] = a % 180 ? [h, w] : [w, h]; xs.push(x - u / 2, x + u / 2); ys.push(y - v / 2, y + v / 2); }
  const x = Math.min(...xs), y = Math.min(...ys);
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
};
const zone = (d, extra) => `<path transform="scale(.01)" d="${d}" ${extra}/>`;

function drawBoard() {
  const lay = S.layer || S.side, cu = D.copper[lay], out = !S.layer, here = p => p[2] === '*' || p[2] === lay;
  const a = [`<path d="${D.edge}" fill="${out ? 'var(--mask)' : '#1a2227'}"/>`];
  for (const [net, d] of cu.z) a.push(zone(d, out ? 'fill="var(--copper)"' : `fill="${colour(net)}" opacity=".32" data-n="${net}"`));
  if (out) for (const p of D.parts) if (p.r in MODULES && onSide(p)) {
    const [x, y, w, h] = p.b, m = MODULES[p.r];
    a.push(`<rect class="module${p.r === 'DS101' ? ' glass' : ''}" data-r="${p.r}" x="${x}" y="${y}" width="${w}" height="${h}" rx=".6"/>`, m ? label(...m) : '');
  }
  for (const [net, w, d] of cu.t) a.push(`<path class="t" d="${d}" stroke="${out ? '#2f7562' : colour(net)}" stroke-width="${w}" data-n="${net}"/>`);
  for (const [net, x, y, size, drill] of D.vias) {
    a.push(`<circle cx="${x}" cy="${y}" r="${size / 2}" fill="${out ? '#2f7562' : colour(net)}" data-n="${net}"/><circle cx="${x}" cy="${y}" r="${drill / 2}" fill="${out ? '#0f2c25' : '#0f1519'}" pointer-events="none"/>`);
  }
  D.parts.forEach(p => {
    for (const q of p.p) {
      if (!here(q)) continue;
      a.push(padShape(q, ` fill="${out ? 'var(--pad)' : colour(q[1])}" data-r="${p.r}" data-pin="${esc(q[0])}" data-n="${q[1]}"`));
      if (q[9]) a.push(`<circle cx="${q[3]}" cy="${q[4]}" r="${q[9] / 2}" fill="var(--hole)" pointer-events="none"/>`);
    }
  });
  for (const [x, y, d] of D.holes) a.push(`<circle cx="${x}" cy="${y}" r="${d / 2}" fill="var(--hole)" stroke="#0008" stroke-width=".1"/>`);
  if (out) {
    const silk = D.silk[S.side], named = new Set(silk.t.map(t => t[0]));
    for (const p of D.parts) {
      if (!p.b || !onSide(p) || p.r in MODULES) continue;
      const [x, y, w, h] = p.b, c = BODY[p.r.replace(/\d.*/, '')] || '#30373c';
      if (p.r[0] !== 'J' || p.r === 'J3') a.push(`<rect class="body" data-r="${p.r}" x="${x}" y="${y}" width="${w}" height="${h}" rx=".15" fill="${p.c ? '#25292d' : c}"/>`);
      if (p.c) a.push(`<circle data-r="${p.r}" cx="${p.c[0]}" cy="${p.c[1]}" r="${p.c[2]}" fill="#b4bcc2"/>`);
      if (!named.has(p.r) && p.r !== 'J1') {
        const up = h > w * 1.3, size = Math.min(1.5, Math.max(w, h) / (p.r.length * .95), Math.min(w, h) * .62);
        a.push(label(p.r, x + w / 2, y + h / 2, size, up ? 90 : 0, light(p) ? 'dark' : 'name'));
      }
    }
    a.push(`<g class="silk">${silk.l.map(([w, d]) => `<path d="${d}" stroke-width="${w}"/>`).join('')}${silk.p.map(d => zone(d, 'class="solid"')).join('')}${silk.t.map(([s, x, y, turn, size]) => label(s, x, y, size, turn, light(part[s]) ? 'dark' : '')).join('')}</g>`);
  } else for (const p of D.parts) if (p.b) a.push(`<rect class="ghost" x="${p.b[0]}" y="${p.b[1]}" width="${p.b[2]}" height="${p.b[3]}"/>`);
  svg.innerHTML = `<g${S.side === 'B' ? ` transform="translate(${W} 0) scale(-1 1)"` : ''}><g class="art">${a.join('')}</g><g class="hl"></g></g>`;
  drawMark();
}
function drawMark() {
  const lay = S.layer || S.side, a = [];
  if (S.net !== null) {
    for (const [k, cu] of Object.entries(D.copper).sort(([k]) => k === lay ? 1 : -1)) {
      if (k === lay) for (const [net, d] of cu.z) if (net === S.net) a.push(zone(d, 'class="fill"'));
      for (const [net, w, d] of cu.t) if (net === S.net) a.push(`<path class="t ${k === lay ? 'here' : 'deep'}" d="${d}" stroke-width="${w}"/>`);
    }
    for (const [net, x, y, size] of D.vias) if (net === S.net) a.push(`<circle class="dot" cx="${x}" cy="${y}" r="${size / 2}"/>`);
    for (const p of D.parts) for (const q of p.p) if (q[1] === S.net) a.push(padShape(q, ' class="dot"'));
  }
  if (S.part) {
    const [x, y, w, h] = bounds(part[S.part]);
    a.push(`<rect class="frame" x="${x - .35}" y="${y - .35}" width="${w + .7}" height="${h + .7}" rx=".5"/>`);
  }
  svg.querySelector('.hl').innerHTML = a.join('');
  svg.classList.toggle('dim', S.net !== null);
}

/* ---------- лист, который можно двигать ---------- */
function sheet(host, el, width, height, onTap, onHover) {
  const v = { x: 0, y: 0, k: 1, auto: true };
  let vw = 0, vh = 0, timer = 0, moved = 0, scale = null;
  const down = new Map();
  const local = e => { const b = host.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const free = () => {                                                             // место между кнопками сверху и снизу
    const bar = S.mode === 'board' ? $('#boardbar').offsetHeight + 14 : 0, top = $('.top').offsetHeight + 14;
    return [12, top + 10, vw - 24, Math.max(vh - top - bar - 22, 60)];
  };
  const fitFor = ([x, y, w, h], max = Infinity) => {
    const [fx, fy, fw, fh] = free(), k = Math.min(fw / w, fh / h, max);
    return { k, x: x + w / 2 - (fx + fw / 2) / k, y: y + h / 2 - (fy + fh / 2) / k };
  };
  const whole = () => fitFor([0, 0, width, height]);
  const apply = () => vw && el.setAttribute('viewBox', `${v.x} ${v.y} ${vw / v.k} ${vh / v.k}`);
  const stop = () => { cancelAnimationFrame(timer); timer = 0; };
  function fly(to, auto) {
    stop();
    if (!vw) return;                                                               // лист ещё ни разу не показывали
    v.auto = auto;
    if (calm || !ready) { Object.assign(v, to); apply(); return; }
    // Летим от центра к центру, масштаб меняется равномерно на глаз.
    const from = { ...v }, t0 = performance.now(), mid = s => [s.x + vw / 2 / s.k, s.y + vh / 2 / s.k], a = mid(from), b = mid(to);
    const step = now => {
      const t = clamp((now - t0) / 320, 0, 1), e = 1 - (1 - t) ** 3;
      v.k = from.k * (to.k / from.k) ** e;
      v.x = a[0] + (b[0] - a[0]) * e - vw / 2 / v.k;
      v.y = a[1] + (b[1] - a[1]) * e - vh / 2 / v.k;
      apply();
      if (t < 1) timer = requestAnimationFrame(step);
    };
    timer = requestAnimationFrame(step);
  }
  const pan = (dx, dy) => {
    if (!vw) return;
    v.auto = false;
    v.x = clamp(v.x - dx / v.k, -vw / v.k * .7, width - vw / v.k * .3);
    v.y = clamp(v.y - dy / v.k, -vh / v.k * .7, height - vh / v.k * .3);
  };
  const zoom = (f, x, y) => {
    if (!vw) return;
    const min = whole().k, k = clamp(v.k * f, min * .6, min * 40);
    v.auto = false;
    v.x += x / v.k - x / k; v.y += y / v.k - y / k; v.k = k;
  };
  const pair = () => { const [a, b] = [...down.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, span: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 }; };
  host.addEventListener('pointerdown', e => {
    if (down.size >= 2) return;
    stop(); onHover(null);
    host.setPointerCapture(e.pointerId);
    down.set(e.pointerId, local(e));
    moved = down.size > 1 ? 99 : 0;
  });
  host.addEventListener('pointermove', e => {
    const p = local(e), old = down.get(e.pointerId);
    if (!old) { if (e.pointerType !== 'touch') onHover(p, e); return; }
    if (down.size === 1) {
      moved += Math.abs(p[0] - old[0]) + Math.abs(p[1] - old[1]);
      if (moved > 4) { host.classList.add('drag'); pan(p[0] - old[0], p[1] - old[1]); apply(); }
      down.set(e.pointerId, p);
    } else {
      const was = pair();
      down.set(e.pointerId, p);
      const now = pair();
      pan(now.x - was.x, now.y - was.y); zoom(now.span / was.span, now.x, now.y); apply();
    }
  });
  const up = e => {
    const had = down.delete(e.pointerId);
    host.classList.remove('drag');
    if (had && e.type === 'pointerup' && moved <= 4 && !down.size && e.button === 0) onTap(local(e), e.pointerType === 'touch' ? 12 : 5);
  };
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', up);
  host.addEventListener('pointerleave', () => onHover(null));
  host.addEventListener('dblclick', () => fly(whole(), true));
  // Как в 3D: прокрутка двигает, pinch на трекпаде меняет масштаб.
  host.addEventListener('wheel', e => {
    e.preventDefault();
    if (scale !== null) return;
    stop(); onHover(null);
    if (e.ctrlKey || e.deltaMode) zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * (e.ctrlKey ? .01 : .0022)), ...local(e));
    else pan(-e.deltaX, -e.deltaY);
    apply();
  }, { passive: false });
  host.addEventListener('gesturestart', e => { e.preventDefault(); if (!down.size) { stop(); scale = e.scale || 1; } }, { passive: false });
  host.addEventListener('gesturechange', e => {
    e.preventDefault();
    if (scale === null || down.size || !(e.scale > 0)) return;
    zoom(e.scale / scale, ...local(e)); scale = e.scale; apply();
  }, { passive: false });
  host.addEventListener('gestureend', () => { scale = null; });
  host.addEventListener('keydown', e => {
    const k = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    stop();
    if (k) pan(...k);
    else if (e.key === '+' || e.key === '=') zoom(1.25, vw / 2, vh / 2);
    else if (e.key === '-') zoom(.8, vw / 2, vh / 2);
    else return;
    e.preventDefault(); apply();
  });
  new ResizeObserver(() => {
    if (!host.clientWidth || !host.clientHeight) return;
    const c = [v.x + vw / 2 / v.k, v.y + vh / 2 / v.k];
    vw = host.clientWidth; vh = host.clientHeight;
    if (v.auto) Object.assign(v, whole());
    else { v.x = c[0] - vw / 2 / v.k; v.y = c[1] - vh / 2 / v.k; }
    apply();
    if (api.later) { const go = api.later; api.later = null; go(); }
    ready = true;
  }).observe(host);
  const api = {
    fit: () => fly(whole(), true),
    refit: () => { if (v.auto && vw) { stop(); Object.assign(v, whole()); apply(); } },
    step: f => { stop(); const c = [vw / 2, vh / 2], k = clamp(v.k * f, whole().k * .6, whole().k * 40); fly({ k, x: v.x + c[0] / v.k - c[0] / k, y: v.y + c[1] / v.k - c[1] / k }, false); },
    show: (box, max) => { const go = () => fly(fitFor(box, max), false); if (vw && host.clientWidth) go(); else api.later = go; },
    toSheet: ([x, y]) => [v.x + x / v.k, v.y + y / v.k],
    get k() { return v.k; }
  };
  return api;
}

/* ---------- плата: что под курсором ---------- */
$('#pcb').innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true"></svg>';
const svg = $('#pcb svg'), tip = $('#tip');
function hit([x, y], reach) {
  const b = $('#pcb').getBoundingClientRect(), ring = [[0, 0]];
  for (const r of [reach / 2, reach]) for (let i = 0; i < 8; i++) ring.push([r * Math.cos(i * Math.PI / 4), r * Math.sin(i * Math.PI / 4)]);
  let weak = null;
  for (const [dx, dy] of ring) {
    const d = document.elementFromPoint(b.left + x + dx, b.top + y + dy)?.dataset;
    if (!d || d.r === undefined && d.n === undefined) continue;
    // Заливка и контур модуля лежат подо всем: берём их, только если рядом нет ничего мельче.
    const big = d.pin === undefined && (d.r in MODULES || d.r === undefined && S.layer && D.copper[S.layer].z.some(z => z[0] === +d.n));
    if (!big) return d;
    if (!dx && !dy) weak = d;
  }
  return weak;
}
function tapBoard(p, reach) {
  const d = hit(p, reach);
  if (!d) pick(null, null);
  else if (d.r !== undefined && (!S.layer || free(+d.n))) pick(d.r, null);
  else pick(null, free(+d.n) ? null : +d.n);
}
function say(p, text) {
  tip.hidden = !text;
  if (!text) return;
  tip.textContent = text;
  const right = p[0] > stage.clientWidth - 190;
  tip.style.transform = `translate(${p[0] + (right ? -14 : 16)}px,${p[1] + 18}px)${right ? ' translateX(-100%)' : ''}`;
}
const stage = $('#stage');
function hoverBoard(p) {
  const d = p && hit(p, 3);
  $('#pcb').classList.toggle('over', !!d);
  if (!d) return say(p, '');
  const net = d.n !== undefined && !free(+d.n) ? netName(+d.n) : '';
  if (d.pin !== undefined) say(p, `${d.r}, ${tr('ножка')} ${d.pin}${net && ' · ' + net}`);
  else say(p, d.r ? [d.r, valueOf(part[d.r])].join(' · ') : net);
}

/* ---------- схема ---------- */
// Стили картинки не должны попасть на страницу, поэтому она в shadow root.
const root = $('#sch').attachShadow({ mode: 'open' });
root.innerHTML = `<style>:host{display:block}svg{display:block;width:100%;height:100%}.found{fill:#ff986140;stroke:#e8590c;stroke-width:4}</style>${D.sheet}`;
const drawing = root.querySelector('svg'), [, , SW, SH] = drawing.getAttribute('viewBox').split(' ').map(Number);
drawing.removeAttribute('width'); drawing.removeAttribute('height');
const found = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
found.setAttribute('rx', 8); found.setAttribute('class', 'found');
const tagged = {};                                                                 // подпись каждой детали на схеме
{
  const best = {};
  for (const el of drawing.querySelectorAll('text')) {
    const s = el.textContent.trim(), m = s.match(/^[A-Z]{1,3}\d+(?:(?:–|, | и )[A-Z]{1,3}\d+)*/);
    if (!m) continue;
    const refs = [];
    for (const piece of m[0].split(/, | и /)) {
      const [a, b] = piece.split('–'), head = a.replace(/\d+/, '');
      for (let i = +a.slice(head.length); i <= +(b || a).replace(/\D/g, ''); i++) refs.push(head + i);
    }
    // Сама подпись лучше, чем список, а список лучше, чем примечание.
    const cost = (refs.length > 1 ? 2 : 0) + (s === m[0] ? 0 : 1) + (/^[^,]*:/.test(s) || s.length > 34 ? 5 : 0);
    for (const r of refs) if (part[r] && !(best[r]?.cost <= cost)) best[r] = { cost, el };
  }
  for (const r in best) tagged[r] = best[r].el;
}
let marks = null;
function labels() {                                                                // звать, только когда схема на экране: у скрытой нет размеров
  if (marks) return marks;
  marks = {};
  for (const r in tagged) { const b = tagged[r].getBBox(); marks[r] = [b.x - 8, b.y - 6, b.width + 16, b.height + 12]; }
  return marks;
}
function near([x, y], reach) {
  let best = null, far = reach;
  for (const [r, [a, b, w, h]] of Object.entries(labels())) {
    const d = Math.hypot(Math.max(a - x, 0, x - a - w), Math.max(b - y, 0, y - b - h));
    if (d < far) { far = d; best = r; }
  }
  return best;
}
function drawFound() {
  const b = S.mode === 'schematic' && S.part && labels()[S.part];
  if (!b) { found.remove(); return; }
  ['x', 'y', 'width', 'height'].forEach((k, i) => found.setAttribute(k, b[i]));
  drawing.append(found);
}
const board = sheet($('#pcb'), svg, W, H, tapBoard, hoverBoard);
const scheme = sheet($('#sch'), drawing, SW, SH, (p, reach) => pick(near(scheme.toSheet(p), Math.max(26, reach / scheme.k)), null), p => {
  const r = p && near(scheme.toSheet(p), 12);
  $('#sch').classList.toggle('over', !!r);
  say(p, r ? `${r} · ${valueOf(part[r])}` : '');
});
const current = () => S.mode === 'board' ? board : scheme;

/* ---------- выбор ---------- */
function pick(ref, net, go) {
  S.part = ref; S.net = net;
  if (go && S.mode === 'board' && ref) {
    const p = part[ref], both = p.p.every(q => q[2] === '*');
    if (!onSide(p) && !both && !S.layer) S.side = p.s;
  }
  sync();
  if (go) reveal();
}
function reveal() {
  if (S.mode === 'schematic') {
    const b = S.part && labels()[S.part];
    if (b) scheme.show([b[0] - 260, b[1] - 200, b[2] + 520, b[3] + 400], 1.6);
    return;
  }
  let box = S.part && bounds(part[S.part]);
  if (S.net !== null) {
    const all = D.parts.flatMap(p => p.p.filter(q => q[1] === S.net).map(q => [q[3], q[4]])), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
    box = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  }
  if (!box) return;
  const x = S.side === 'B' ? W - box[0] - box[2] : box[0], pad = 9;
  board.show([x - pad, box[1] - pad, box[2] + pad * 2, box[3] + pad * 2]);
}

/* ---------- панель ---------- */
const chip = (r, text = r, extra = '') => `<button class="chip" data-r="${r}"${extra}>${esc(text)}</button>`;
const netChip = i => `<button class="chip" data-net="${i}" aria-pressed="${S.net === i}">${esc(netName(i))}</button>`;
const row = (a, b, num) => `<div><dt>${tr(a)}</dt><dd class="${num ? 'n' : ''}">${b}</dd></div>`;
function rows() {
  const q = S.find.trim().toLowerCase();
  const fits = r => !q || r.refs.some(x => x.toLowerCase().startsWith(q) || valueOf(part[x]).toLowerCase().includes(q) || part[x].m?.[0].toLowerCase().includes(q)) || r.t[L].toLowerCase().includes(q);
  const html = D.notes.map(g => {
    const list = g.rows.filter(fits);
    return list.length ? `<h3>${g.title[L]}</h3><ul class="roles">${list.map(r => `<li><div class="chips">${r.refs.map(x => chip(x)).join('')}</div>${r.t[L]}</li>`).join('')}</ul>` : '';
  }).join('');
  return html || `<p class="muted">${tr('Ничего не нашлось')}</p>`;
}
function panel() {
  const el = $('#panel');
  const colours = S.mode === 'board' && S.layer ? `<div class="legend small">${legend}</div>` : '';
  if (S.part) el.innerHTML = colours + partPanel(S.part);
  else if (S.net !== null) el.innerHTML = colours + netPanel(S.net);
  else {
    el.innerHTML = `${colours}<h2>${tr(S.mode === 'board' ? 'Печатная плата' : 'Схема')}</h2>
      <p>${tr(S.mode === 'board' ? 'Одна плата на часы и экран. Детали стоят сзади, стекло часов — спереди.' : 'Вся схема на одном листе: питание, S3, P4, часы и экран.')}</p>
      ${S.mode === 'schematic' && lang !== 'ru' ? `<p class="muted">${tr('Подписи на листе на русском. Нажмите на деталь, чтобы прочитать о ней здесь.')}</p>` : ''}
      <p class="warn">${tr('Плату ещё не заказывали, на железе схема не проверена.')}</p>
      <dl>${row('Размер', `${D.size.join(' × ')} ${tr('мм')}`, 1)}${row('Слоёв', D.layers, 1)}${row('Деталей', D.bom, 1)}</dl>
      <h3>${tr('Скачать')}</h3><div class="files">${D.files.map(([name, title, kind, size]) => `<a class="btn quiet" href="files/${name}" download>${tr(title)}<small>${kind} · ${kb(size)}</small></a>`).join('')}</div>
      <h3>${tr('Детали')}</h3><input class="find" type="search" value="${esc(S.find)}" placeholder="${tr('Найти: U1, 22 мкФ, подсветка')}" aria-label="${tr('Найти деталь')}">
      <div id="rows">${rows()}</div>
      <h3>${tr('Управление')}</h3>
      <p class="muted">${tr('Нажмите на деталь, чтобы узнать, что она делает, или на дорожку, чтобы увидеть всё соединение. Тяните, чтобы двигать, сведите или разведите пальцы, чтобы менять масштаб. Двойное нажатие показывает всё целиком.')}</p>
      <p class="muted">${tr('Плата от {0}. Исходники KiCad — {1}.', D.date.split('-').reverse().join('.'), `<a href="https://github.com/thebrodyaga/jeep-vfd/tree/main/hardware">${tr('на GitHub')}</a>`)}</p>`;
    el.querySelector('.find').oninput = e => { S.find = e.target.value; $('#rows').innerHTML = rows(); };
  }
}
function partPanel(r) {
  const p = part[r], { refs, t } = role[r], pins = new Map(), rest = refs.filter(x => x !== r);
  let idle = 0;
  for (const [num, net] of p.p) { if (free(net)) idle++; else if (!pins.has(num)) pins.set(num, net); }
  const there = S.mode === 'schematic' || tagged[r];
  return `<button class="back" data-back>← ${tr('Все детали')}</button>
    <h2>${r} · ${esc(valueOf(p))}</h2><p>${t[L]}</p>
    ${rest.length ? `<div class="chips"><span class="muted">${tr('Вместе с')}</span>${rest.map(x => chip(x)).join('')}</div>` : ''}
    ${there ? `<div class="acts"><button class="btn" data-swap>${tr(S.mode === 'board' ? 'Показать на схеме' : 'Показать на плате')}</button></div>` : ''}
    <dl>${p.m ? row('Деталь', esc(p.m[0])) + row('JLCPCB', `<a href="https://jlcpcb.com/partdetail/${p.m[1]}">${p.m[1]}</a>`) : ''}
      ${p.b && p.r !== 'J1' ? row('Размер', `${p.b.slice(2).map(v => fmt(v, 1)).join(' × ')} ${tr('мм')}`, 1) : ''}</dl>
    <h3>${tr('Ножки и соединения')}</h3><dl class="pins">${[...pins].map(([num, net]) => `<div><dt>${esc(num)}</dt><dd>${netChip(net)}</dd></div>`).join('')}</dl>
    ${idle ? `<p class="muted">${tr('Не подключены: {0}', idle)}</p>` : ''}`;
}
function netPanel(i) {
  const pins = D.parts.map(p => [p.r, [...new Set(p.p.filter(q => q[1] === i).map(q => q[0]))]]).filter(p => p[1].length);
  const names = { F: 1, In1: 2, In2: 3, B: 4 }, has = k => Object.entries(D.copper).filter(([, cu]) => cu[k].some(q => q[0] === i)).map(([l]) => names[l]).join(', ');
  const wide = Object.values(D.copper).flatMap(cu => cu.t.filter(q => q[0] === i).map(q => q[1])), lo = Math.min(...wide), hi = Math.max(...wide);
  return `<button class="back" data-back>← ${tr('Все детали')}</button>
    <h2>${esc(netName(i))}</h2><p class="muted">${tr('Соединение')}: ${tr(KINDS[kind[i]][1])}</p>
    <p class="key"><i></i>${tr(S.layer ? 'в этом слое' : 'на этой стороне')}</p><p class="key"><i class="deep"></i>${tr('в других слоях')}</p>
    <dl>${wide.length ? row('Дорожки', tr('слои {0}', has('t'))) + row('Ширина', `${lo === hi ? fmt(lo) : fmt(lo) + '–' + fmt(hi)} ${tr('мм')}`, 1) : ''}${has('z') ? row('Заливка', tr('слои {0}', has('z'))) : ''}</dl>
    <h3>${tr('Что соединяет')}</h3><div class="chips">${pins.map(([r, list]) => chip(r, list.length > 2 ? `${r} ×${list.length}` : `${r}.${list.join(', ')}`)).join('')}</div>`;
}
$('#panel').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.r) pick(b.dataset.r, null, true);
  else if (b.dataset.net) { S.mode = 'board'; pick(null, +b.dataset.net, true); }
  else if ('back' in b.dataset) pick(null, null);
  else if ('swap' in b.dataset) { S.mode = S.mode === 'board' ? 'schematic' : 'board'; pick(S.part, null, true); }
});

/* ---------- кнопки ---------- */
const press = (sel, test) => $$(sel).forEach(b => b.setAttribute('aria-pressed', test(b.dataset)));
$('#legend').innerHTML = legend;
let drawn = '', shown = '';
function sync() {
  const is = S.mode === 'board', look = S.side + S.layer, what = [S.mode, S.part, S.net, S.layer].join();
  $('#pcb').hidden = $('#boardbar').hidden = !is;
  $('#sch').hidden = is;
  $('#legend').hidden = !S.layer;
  press('#modes button', d => d.mode === S.mode);
  press('#sides button', d => d.side === S.side);
  press('#layers button', d => d.layer === S.layer);
  say(null, '');
  if (look !== drawn) { drawn = look; drawBoard(); board.refit(); } else drawMark();
  drawFound();
  if (what !== shown) { shown = what; panel(); $('#panel').scrollTop = 0; } else if (S.net !== null) panel();
  const h = [S.part, !is && 'schematic', is && S.side === 'B' && 'front', is && S.layer && 'layer' + (Object.keys(D.copper).indexOf(S.layer) + 1)].filter(Boolean).join(',');
  try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch { /* с диска нельзя, и не нужно */ }
}
$('#modes').onclick = e => { const m = e.target.dataset.mode; if (m && m !== S.mode) { S.mode = m; S.net = null; sync(); if (S.part) reveal(); } };
$('#sides').onclick = e => { const s = e.target.dataset.side; if (s) { S.side = s; sync(); } };
$('#layers').onclick = e => { const b = e.target.closest('button'); if (b) { S.layer = b.dataset.layer; sync(); } };
$('#zoom').onclick = e => { const z = e.target.dataset.z; if (z === 'fit') current().fit(); else if (z) current().step(z === 'in' ? 1.6 : 1 / 1.6); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) pick(null, null); });

/* ---------- запуск ---------- */
const hash = location.hash.slice(1).split(',');
if (hash.includes('schematic')) S.mode = 'schematic';
if (hash.includes('front')) S.side = 'B';
S.layer = Object.keys(D.copper)[(hash.find(k => /^layer[1-4]$/.test(k)) || '').slice(5) - 1] || '';
const linked = hash.find(k => part[k]);
pick(linked || null, null, !!linked);
})();
