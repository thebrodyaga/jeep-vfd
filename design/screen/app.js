'use strict';
{
const V = window.VFD, $ = id => document.getElementById(id), KEY = 'jeep-screen-2', LIST = V.VARIANTS, SC = V.SCENES, ST = V.STATES;
const { t: tr } = window.i18n;
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
// edits — правки вида у каждого варианта, остальное общее для всех
// view — обзор для всех вариантов сразу: auto меняет его по кругу, side, rear, orbit; пусто — у каждого свой, так бывает после выбора в «Всех настройках»
const G = { fav: [], edits: {}, view: 'auto', scene: 'own', hold: 'cruise', over: { biome: '', time: '', wx: '' }, road: '', pace: 1, lights: 'auto', cts: '', temp: '', live: .6, panel: 'nhd' };
try {
  const s = JSON.parse(localStorage.getItem(KEY)), old = s ? null : JSON.parse(localStorage.getItem('jeep-screen-1'));
  if (s && s.road == null) for (const k of ['scene', 'over', 'scn', 'hold', 'cts', 'temp']) delete s[k]; // до 26 декабря сценарий задавал и поведение машины
  if (s) Object.assign(G, s, { over: { ...G.over, ...s.over } }); else if (old) { G.fav = old.fav || []; G.edits = old.edits || {}; for (const e of Object.values(G.edits)) for (const k in G.over) delete e[k]; }
  // раньше у шапки и подвала были другие настройки, сохранённые правки переводим
  for (const e of Object.values(G.edits)) { if (e.feq) e.eq = 'wide'; if (e.fstyle === 'plate') { e.bar = 'light'; delete e.fstyle; } if (e.hud === 'bar') e.rev = true; if (e.view === 'auto') e.view = 'orbit'; for (const k in e) if (!(k in V.BASE)) delete e[k]; }
  G.view = 'auto'; // страница всегда открывается с «Авто»
  delete G.scn; localStorage.removeItem('jeep-screen-order');
} catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch {} };

const car = new V.Car(); let cur = null, fav = false, wallY = 0, last = '', clock = 0, paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
// обзор по кругу: сначала свой, каким вариант задуман, потом сбоку, сзади, вращение. У соседей смена в разное время
const LAPS = [['side', 9], ['rear', 9], ['orbit', 20]];
function lap(v) {
  const own = G.edits[v.id]?.view || v.S.view, i = LAPS.findIndex(q => q[0] === own), L = i < 0 ? [[own, 9], ...LAPS] : [...LAPS.slice(i), ...LAPS.slice(0, i)];
  let t = (clock + LIST.indexOf(v) * 5.3 % 6) % L.reduce((n, q) => n + q[1], 0); for (const [k, n] of L) { if (t < n) return k; t -= n; } return own;
}
const settings = v => { const s = { ...v.S, ...G.edits[v.id] }; for (const k in G.over) if (G.over[k]) s[k] = G.over[k]; if (s.art === 'map') s.view = 'top'; else { s.mini = s.view === 'iso'; if (G.view) s.view = G.view === 'auto' ? lap(v) : G.view; } return s; };
const pills = (opts, val, attr) => opts.map(([k, n, tip]) => { const on = String(k) === String(val); return `<button type="button" data-${attr}="${esc(k)}"${tip ? ` title="${esc(tr(tip))}"` : ''} class="${on ? 'on' : ''}" aria-pressed="${on}">${esc(tr(n))}</button>`; }).join('');
// перерисовать кусок страницы и не потерять фокус клавиатуры
const redraw = (el, html) => { const a = document.activeElement, q = el.contains(a) && a !== el ? a.id ? '#' + a.id : (a.parentElement.dataset.set ? `[data-set="${a.parentElement.dataset.set}"] ` : a.parentElement.dataset.g ? `[data-g="${a.parentElement.dataset.g}"] ` : '') + Object.entries(a.dataset).map(([k, v]) => `[data-${k}="${v}"]`).join('') : ''; el.innerHTML = html; if (q) el.querySelector(q)?.focus({ preventScroll: true }); };

// ---------- стена ----------
// корпус спереди точно по модели из enclosure/, мм: 97 × 124, окна 61 × 16 и 61 × 70. Под экраном 16.5 мм, туда входит только название
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500 4.200 12.900a5 5 0 0 1 7.100-7.100l.7.7.7-.7a5 5 0 0 1 7.100 7.100z"/></svg>';
const body = (canvas, name, link) => `<div class="shell" aria-hidden="true"><i></i></div><${link ? `a href="#${link}" aria-label="${esc(tr('Открыть «{0}»', name))}"` : 'div'} class="in"><svg class="clock" aria-hidden="true"><use href="#clock"/></svg><span class="win"><canvas ${canvas}></canvas></span></${link ? 'a' : 'div'}><button type="button" class="heart" data-like="${link}"><span>${name}</span>${HEART}</button>`;
$('wall').innerHTML = LIST.map(v => `<article class="dev" id="card-${v.id}">${body('', tr(v.name), v.id)}</article>`).join(''); $('dev').innerHTML = body('id="big"', '', '');
{ // зерно пластика
  const c = document.createElement('canvas'), n = c.width = c.height = 96, x = c.getContext('2d'), im = x.createImageData(n, n); for (let i = 0; i < n * n; i++) { const g = Math.random(); im.data.set([255, 255, 255, g > .86 ? 26 : g > .6 ? 9 : 0], i * 4); }
  x.putImageData(im, 0, 0); document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`);
}
// часы в верхнем окне: родное стекло VFD за зелёным светофильтром
const DIGIT = [119, 36, 93, 109, 46, 107, 123, 37, 127, 111], BAR = ['M.8 0H3.200', 'M0 .8V3', 'M4 .8V3', 'M.8 3.800H3.200', 'M0 4.600V6.800', 'M4 4.600V6.800', 'M.8 7.600H3.200'];
function time() {
  const d = new Date(), s = String(d.getHours()).padStart(2) + String(d.getMinutes()).padStart(2, '0'); if (time.was === s) return; time.was = s;
  $('lit').innerHTML = [5, 12.4, 22, 29.4].map((x, i) => `<g transform="translate(${x} 4.300)">${BAR.map((p, k) => `<path d="${p}" class="${s[i] !== ' ' && DIGIT[s[i]] >> k & 1 ? 'on' : ''}"/>`).join('')}</g>`).join('') + '<path class="on" d="M19.200 6.500v.01M19.200 9.700v.01"/>';
}
const cards = LIST.map(v => { const el = $('card-' + v.id); return { v, el, scr: new V.Screen(el.querySelector('canvas'), settings(v)), seen: false, last: 0 }; });
const io = new IntersectionObserver(es => es.forEach(e => { const c = cards.find(c => c.el === e.target); c.seen = e.isIntersecting; if (c.seen) V.likes.load(c.v.id); }), { rootMargin: '80px' }); cards.forEach(c => io.observe(c.el));
const big = new V.Screen($('big'), settings(LIST[0])), screens = [...cards.map(c => c.scr), big];

// ---------- сценарии ----------
const play = () => { paused = false; };
const cut = () => { for (const s of screens) Object.assign(s.st, { cut: 1, parts: [], pose: null, frozen: null }); };
function world() { car.live = G.live; car.ctsFix = G.cts === '' ? null : +G.cts; V.tempFix = G.temp === '' ? null : +G.temp; car.air = G.temp === '' ? 10 : +G.temp; car.road = G.road; car.pace = G.pace; }
// машина продолжает то же самое на новом месте
function settle() { world(); loop(); cut(); }
function scene(id) {
  const q = SC.find(x => x.id === id) || SC[0]; Object.assign(G, { scene: q.id, lights: 'auto', cts: '', temp: q.temp ?? '', road: q.road || '', pace: q.pace || 1, over: { biome: '', time: '', wx: '', ...q.over } });
  settle(); refresh();
}
// машина делает по кругу то, что выбрано
function hold(id) { play(); G.hold = id; if (id === 'warmup') G.cts = ''; settle(); refresh(); }
function loop() { const q = ST.find(x => x.id === G.hold); car.prime(q.scn, q.car); }
// тонкая настройка сцены: готовая сцена больше не выбрана, картинка остаётся
function custom(f) { G.scene = ''; f(); play(); refresh(); }
function surprise() {
  const at = car.v < .4 ? 'park' : 'move', L = Object.entries(V.EVENTS).filter(([n, e]) => e[at] && n !== last && !(n === 'jump' && car.v < 4) && !(n === 'bird' && car.v > 0));
  const [n] = L[Math.floor(Math.random() * L.length)]; last = n; play(); car.ev = []; car.fire(n); // по одной вставке за раз
}
// вставка по имени: если машине для неё надо ехать или стоять, она едет или стоит
function insert(n) {
  const e = V.EVENTS[n]; if (!e.park && car.v < 4 && G.hold !== 'cruise') hold('cruise'); else if (!e.move && car.v > .4) hold('stand');
  play(); car.fire(n);
}

// ---------- пульт: два выбора, где едем и что делает машина ----------
const icon = s => `<svg viewBox="0 0 9 9" aria-hidden="true"><path d="${s.split('/').map((r, y) => [...r].map((c, x) => c === '#' ? `M${x} ${y}h1v1h-1z` : '').join('')).join('')}"/></svg>`;
// на телефоне ряд прокручивается: подвинуть выбранное в середину
const center = (box, s) => { const b = box.querySelector(s); if (b && box.scrollWidth > box.clientWidth) box.scrollLeft = b.offsetLeft - box.offsetLeft - (box.clientWidth - b.offsetWidth) / 2; };
const LOOKS = [['auto', 'Авто'], ...LAPS.map(([k]) => [k, V.VIEWS[k].name])];
function views() {
  const S = cur && settings(cur), map = !!S && S.art === 'map', val = map ? '' : G.view || S?.view;
  redraw($('view'), LOOKS.map(([k, n]) => `<button type="button" data-view="${k}" aria-pressed="${k === val}"><span>${tr(n)}</span></button>`).join('')); $('view').inert = map;
}
// между объёмными обзорами камера доезжает сама, плоские сменяются с проявлением
const swap = (s, v) => { const flat = V.flat(s.S); s.S = settings(v); if (flat || V.flat(s.S)) s.st.cut = 1; };
function look(id) { play(); const was = screens.map(s => V.flat(s.S)); G.view = id; apply(); panel(); screens.forEach((s, i) => { if (was[i] || V.flat(s.S)) s.st.cut = 1; }); }
// «Авто»: у кого подошло время, тот меняет обзор. Пока в настройках тянут ползунок, список не трогать
let held = false; addEventListener('pointerdown', e => { play(); held = !!e.target.closest?.('#panel'); }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { held = false; });
function turn1() {
  if (G.view !== 'auto') return; for (const c of cards) if (c.scr.S.art !== 'map' && c.scr.S.view !== lap(c.v)) swap(c.scr, c.v);
  if (cur && !held && big.S.art !== 'map' && big.S.view !== lap(cur)) { swap(big, cur); panel(); }
}
function dock() {
  for (const [id, L, val, attr] of [['scn', SC, G.scene, 'scene'], ['st', ST, G.hold, 'state']]) {
    redraw($(id), L.map(q => {
      const name = tr(q.name), tip = tr(q.tip);
      const label = q.ic ? `aria-label="${name}" title="${name}: ${tip[0].toLowerCase() + tip.slice(1)}"` : `title="${tip}"`;
      return `<button type="button" data-${attr}="${q.id}" ${label} aria-pressed="${q.id === val}">${q.ic ? icon(q.ic) : `<span>${name}</span>`}</button>`;
    }).join(''));
    center($(id), '[aria-pressed=true]');
  }
}

// ---------- тонкая настройка ----------
const names = o => Object.entries(o).filter(([, q]) => !q.hide).map(([k, q]) => [k, q.name]);
// одна настройка — одна строка: имя слева, выбор справа
const box = (name, body) => `<div class="set"><span>${tr(name)}</span>${body}</div>`, field = (name, body) => body && `<fieldset><legend>${tr(name)}</legend>${body}</fieldset>`;
const slide = (id, name, out, min, max, step, val, attr = '') => `<label class="set rng" for="${id}"><span>${tr(name)}</span><input type="range" id="${id}" ${attr} min="${min}" max="${max}" step="${step}" value="${val}"><output>${out}</output></label>`;
function sceneTab() {
  const S = settings(cur), own = [['', 'Авто', 'Как задумано у варианта']], group = (k, n, o) => box(n, `<div class="opts" data-g="${k}">${pills(o, k in G.over ? G.over[k] : G[k], 'v')}</div>`);
  return field('Сцена', group('biome', 'Место', [...own, ...names(V.BIOME)]) + group('time', 'Время', [...own, ...names(V.TIME)]) + group('wx', 'Погода', [...own, ...names(V.WX)]) + group('road', 'Дорога', [...own, ...names(V.ROAD)])
    + group('lights', 'Фары', [['auto', 'Авто'], ['on', 'Горят'], ['off', 'Погашены']]) + group('cts', 'Мотор', [['', 'Обычный'], ['118', 'Кипит, 118°']])
      + slide('g-temp', 'На улице', (G.temp === '' ? V.temp(S) : G.temp) + '°', -40, 45, 1, V.temp(S)) + slide('g-live', 'Вставки', Math.round(G.live * 100) + '%', 0, 1, .01, G.live)
    + box('Показать', `<div class="opts" data-g="ev">${pills([['', 'Любую'], ...names(V.EVENTS)], null, 'ev')}</div>`));
}
let full = false;
function panel() {
  if (!cur || $('panel').hidden) return; const S = settings(cur), hot = G.panel === 'hot', c = { S, hot, lcd: !!V.PAL[S.pal].lcd }, ok = i => !i.when || i.when(c), box0 = $('sets');
  const row = i => {
    if (i.t === 'opts') return box(i.name, `<div class="opts" data-set="${i.k}">${pills(i.o.filter(o => !o[2] || o[2](c)).map(o => [o[0], o[1]]), i.k === 'tone' && hot && S.tone === 'smooth' ? 'four' : S[i.k], 'v')}</div>`);
    if (i.t === 'range') return slide('r-' + i.k, i.name, Math.round(S[i.k] * 100) + '%', i.min, i.max, .01, S[i.k], `data-r="${i.k}"`);
    if (i.t === 'step') return slide('r-' + i.k, i.name, S[i.k], 0, i.o.length - 1, 1, Math.max(0, i.o.indexOf(S[i.k])), `data-step="${i.k}" data-of="${i.o}"`);
    // цвет: кружок из трёх красок палитры, название в подсказке
    if (i.t === 'pal') return box(i.name, `<div class="opts" data-set="pal">${Object.entries(V.PAL).filter(([, p]) => !hot || p.lcd).map(([k, p]) => { const on = k === (hot && !c.lcd ? 'lcd' : S.pal); return `<button type="button" data-v="${k}" class="sw ${on ? 'on' : ''}" aria-pressed="${on}" aria-label="${tr(p.name)}" title="${tr(p.name)}"><i style="background:linear-gradient(135deg,${p.ch[0]} 50%,${p.lcd ? p.bg : p.ch[2]} 50% 74%,${p.lcd ? p.bg : p.ch[3]} 74%)"></i></button>`; }).join('')}</div>`);
    const L = i.o.filter(o => !o[2] || o[2](c)); return L.length ? `<div class="flags">${L.map(([k, n]) => `<label class="f"><input type="checkbox" id="f-${k}" data-f="${k}" ${S[k] ? 'checked' : ''}>${tr(n)}</label>`).join('')}</div>` : '';
  };
  // главные настройки всегда на своих местах: неподходящая гаснет, а не исчезает
  const main = V.SETS.flatMap(g => g.items).filter(i => i.main).sort((p, q) => p.main - q.main).map(i => ok(i) ? row(i) : row(i).replace('class="set', 'inert class="set')).join('');
  const rest = !full ? '' : V.SETS.map(g => field(g.name, g.items.filter(i => !i.main && ok(i)).map(row).join(''))).join('') + field('Экран', box('Модель', `<div class="opts" data-g="panel">${pills([['nhd', 'Newhaven 4″'], ['hot', 'HOTHMI']], G.panel, 'v')}</div>`)) + sceneTab();
  // при перерисовке строки не должны отматываться к началу
  const at = {}, key = o => o.dataset.set || o.dataset.g; for (const o of box0.querySelectorAll('.opts')) at[key(o)] = o.scrollLeft;
  redraw(box0, `<fieldset>${main}</fieldset>` + rest);
  for (const o of box0.querySelectorAll('.opts')) if (at[key(o)] != null) o.scrollLeft = at[key(o)]; else center(o, '.on');
  $('more').hidden = !full; $('all-sets').textContent = tr(full ? 'Свернуть' : 'Все настройки'); $('all-sets').setAttribute('aria-expanded', full); document.body.classList.toggle('full', full); $('reset').hidden = !Object.keys(G.edits[cur.id] || {}).length;
}
function set(k, val) {
  const e = G.edits[cur.id] ||= {}; e[k] = val; const S = settings(cur);
  if (k === 'view') { G.view = ''; if (S.art === 'map' && val !== 'top') e.art = 'paint'; }
  for (const n in e) if (e[n] === cur.S[n]) delete e[n];
  apply(); $('reset').hidden = !Object.keys(e).length;
}

// ---------- общее ----------
const mine = id => G.fav.includes(id);
function likes() {
  const n = G.fav.length; $('nav-fav').hidden = !n && !fav; $('nav-all').hidden = !cur && !fav;
  for (const b of document.querySelectorAll('[data-like]')) {
    b.setAttribute('aria-pressed', mine(b.dataset.like));
    b.setAttribute('aria-label', tr('Нравится «{0}»', b.textContent));
  }
  for (const c of cards) c.el.hidden = fav && !mine(c.v.id); $('nofav').hidden = !(fav && !n && !cur);
}
const like = id => { const on = !mine(id); G.fav = on ? [...G.fav, id] : G.fav.filter(x => x !== id); V.likes.tap(id, on); likes(); save(); };
function apply() { document.body.classList.toggle('hot', G.panel === 'hot'); views(); for (const c of cards) c.scr.S = settings(c.v); if (cur) big.S = settings(cur); save(); if (paused) paint(performance.now(), true); }
function refresh() { dock(); panel(); apply(); }

function route() {
  const id = location.hash.slice(1), v = LIST.find(x => x.id === id), was = cur; if (!was && v) wallY = scrollY; fav = id === 'liked'; cur = v || null;
  $('wall').hidden = !!v; $('one').hidden = !v; $('nav-all').classList.toggle('on', !v && !fav); $('nav-fav').classList.toggle('on', fav); document.body.classList.toggle('tuning', !!v && !$('panel').hidden); document.body.classList.toggle('single', !!v);
  if (v) { const d = $('dev'); d.querySelector('.heart span').textContent = tr(v.name); d.querySelector('.heart').dataset.like = v.id; V.likes.load(v.id); $('out').hidden = true; big.st = { parts: [], t: 0 }; big.S = settings(v); big.last = 0; panel(); }
  views(); likes(); scrollTo(0, was && !v ? wallY : 0); y0 = scrollY; strips(true); if (paused) paint(performance.now(), true);
}
// полоски уходят, когда листают вниз, и возвращаются, когда вверх
let y0 = 0; const strips = on => document.body.classList.toggle('away', !on);
addEventListener('scroll', () => { const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight)); if (y < 40) strips(true); else if (Math.abs(y - y0) > 8) strips(y < y0); else return; y0 = y; }, { passive: true });
document.addEventListener('focusin', e => { if (e.target.closest('.strip') && e.target.matches(':focus-visible')) strips(true); });
const hop = d => { location.hash = LIST[(LIST.indexOf(cur) + d + LIST.length) % LIST.length].id; };

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, set1 = b.parentElement.dataset.set, g = b.parentElement.dataset.g;
  if (d.like) return like(d.like);
  if (d.scene) { play(); return scene(d.scene); }
  if (d.state) return hold(d.state);
  if (d.view) return look(d.view);
  if (d.ev != null) return d.ev ? insert(d.ev) : surprise();
  if (set1) { set(set1, set1 === 'fcell' ? +d.v : d.v); return panel(); }
  if (g === 'panel') { G.panel = d.v; return refresh(); }
  if (g === 'road') return custom(() => { G.road = d.v; G.pace = 1; settle(); });
  if (g in G.over) return custom(() => { G.over[g] = d.v; if (G.temp !== '' && g !== 'time') G.temp = ''; world(); cut(); });
  if (g) return custom(() => { G[g] = d.v; world(); });
});
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset, out = t.closest('.set')?.querySelector('output');
  if (d.r) { set(d.r, +t.value); out.textContent = Math.round(t.value * 100) + '%'; }
  else if (d.step) { const n = +d.of.split(',')[t.value]; set(d.step, n); out.textContent = n; }
  else if (d.f) set(d.f, t.checked);
  else if (t.id === 'g-temp') { G.temp = +t.value; out.textContent = t.value + '°'; world(); apply(); }
  else if (t.id === 'g-live') { G.live = +t.value; out.textContent = Math.round(t.value * 100) + '%'; world(); save(); }
});
$('nav-all').onclick = () => { location.hash = 'all'; }; $('nav-fav').onclick = () => { location.hash = 'liked'; };
$('prev').onclick = () => hop(-1); $('next').onclick = () => hop(1);
$('tune').onclick = () => { const open = $('panel').hidden; $('panel').hidden = !open; $('tune').setAttribute('aria-expanded', open); $('tune').textContent = tr(open ? 'Готово' : 'Настроить'); $('tune').classList.toggle('on', open); document.body.classList.toggle('tuning', open); panel(); scrollTo(0, 0); };
$('all-sets').onclick = () => { full = !full; panel(); $('panel').scrollTop = 0; };
$('real').onclick = () => { const on = $('dev').classList.toggle('real'); $('real').setAttribute('aria-pressed', on); };
$('reset').onclick = () => { delete G.edits[cur.id]; G.view ||= 'auto'; apply(); panel(); };
$('dice').onclick = () => {
  const r = a => a[Math.floor(Math.random() * a.length)], art = r(['paint', 'paint', 'shade', 'shade', 'wire', 'points', 'seg', 'map']), thin = art === 'wire' || art === 'points';
  G.edits[cur.id] = { art, view: r(['side', 'rear', 'orbit', 'orbit', 'f34', 'r34', 'front', 'iso']), pal: r(Object.keys(V.PAL)), cell: thin ? r([1, 2]) : r([2, 3, 3, 4, 4, 5]), tone: thin ? 'smooth' : r(['bit', 'four', 'four', 'smooth']), shape: r(['square', 'square', 'round']), mesh: r(['none', 'none', 'none', 'grid', 'honey']), fcell: r([2, 3, 4]), fstyle: r(['dots', 'seg']), bar: r(['glass', 'glass', 'fade', 'light']), eq: r(['side', 'wide']), rev: Math.random() < .3, persist: thin ? .5 : 0, size: Math.round(75 + Math.random() * 25) / 100 };
  big.st.cut = 1; apply(); panel();
};
$('copy').onclick = async () => {
  const S = settings(cur), diff = G.edits[cur.id] || {}, q = SC.find(x => x.id === G.scene), now = ST.find(x => x.id === G.hold);
  const at = q ? tr(q.name) : [V.BIOME[S.biome], V.TIME[S.time], V.WX[S.wx], V.ROAD[G.road]].filter(Boolean).map(x => tr(x.name)).join(', ');
  const fields = [tr('Экран «{0}» ({1}), сцена: {2}', tr(cur.name), cur.id, at)];
  if (now) fields.push(tr('состояние') + ': ' + tr(now.name));
  fields.push(tr('обзор') + ': ' + (G.view === 'auto' ? tr('Авто').toLowerCase() : tr(V.VIEWS[S.view].name)));
  fields.push(Object.keys(diff).length ? tr('изменено') + ': ' + JSON.stringify(diff) : tr('вид без изменений'));
  if (G.panel === 'hot') fields.push(tr('экран HOTHMI'));
  const favorites = G.fav.map(i => LIST.find(v => v.id === i)?.name).filter(Boolean).map(name => tr(name));
  const text = fields.join(', ') + (favorites.length ? `\n${tr('Отмечены')}: ${favorites.join(', ')}` : '');
  const o = $('out'); o.value = text; o.hidden = false; try { await navigator.clipboard.writeText(text); $('copy').textContent = tr('Скопировано'); } catch { o.focus(); o.select(); $('copy').textContent = tr('Выделено, скопируйте'); } setTimeout(() => { $('copy').textContent = tr('Скопировать'); }, 2200);
};
addEventListener('keydown', e => {
  if (!cur || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowLeft') hop(-1); else if (e.key === 'ArrowRight') hop(1); else if (e.key === 'Escape') location.hash = 'all';
});
// листать варианты пальцем
{ let x0 = 0, y0 = 0; const g = $('dev'); g.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true }); g.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) hop(dx < 0 ? 1 : -1); }, { passive: true }); }
addEventListener('hashchange', route);

// ---------- ход времени: главный экран каждый кадр, стена по очереди в пределах бюджета ----------
let prev = 0, turn = 0;
function sim(dt) { car.step(dt); if (car.again) { loop(); cut(); } const M = V.media; M.play = car.on || car.crank > 0; if (M.play) { M.pos += dt; if (M.pos > M.len) M.pos = 0; } }
function paint(now, all) {
  const date = new Date(), one = (s, c) => { const dt = Math.max(.001, Math.min(.12, c.last ? (now - c.last) / 1000 : .016)); c.last = now; if (paused) s.st.cut = 0; s.draw(car, dt, G.panel, G.lights, date); };
  if (cur) return one(big, big);
  const L = cards.filter(c => (c.seen || all) && !c.el.hidden), t0 = performance.now(); for (let i = 0; i < L.length; i++) { const c = L[(turn + i) % L.length]; one(c.scr, c); if (!all && performance.now() - t0 > 10) { turn = (turn + i + 1) % L.length; return; } }
}
function frame(t) { requestAnimationFrame(frame); const gone = (t - prev) / 1000 || .016, dt = Math.min(.05, gone); prev = t; time(); if (paused) return; clock += Math.min(1, gone); sim(dt); turn1(); paint(t); }
if (/claude/.test(location.hostname)) $('home').href = '#all'; // копия вне общего сайта: возвращаться некуда
V.app = { G, car, cards, big, lap, /* для проверки: прокрутить время и нарисовать */ run(sec, all = true) { let t = performance.now(); for (const c of [...cards, big]) c.last = 0; for (let s = 0; s < sec; s += .033) { clock += .033; sim(.033); turn1(); t += 33; if (s > sec - .7) paint(t, all); } } };
if (G.scene && !SC.some(q => q.id === G.scene)) G.scene = ''; if (!ST.some(q => q.id === G.hold)) G.hold = 'cruise'; world(); loop();
dock(); route(); apply(); for (let i = 0; i < 30; i++) sim(.033); paint(1, true); requestAnimationFrame(frame);
}
