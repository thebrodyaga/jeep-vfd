'use strict';
// Общий счётчик лайков для статической страницы: открытый сервис Abacus, без аккаунта. Он умеет только прибавлять,
// поэтому «убрать» считает второй счётчик: лайков = up − down. Счётчик, которого никто не трогал около полугода, сервис стирает.
// Туда уходит только имя варианта. Счётчик внутренний. Сердечко показывает только выбор в этом браузере.
{
const V = window.VFD, live = /\.github\.io$/.test(location.hostname), NS = live ? 'vfd-screen-k3q9' : 'vfdtest-k3q9', API = 'https://abacus.jasoncameron.dev/', KEY = 'jeep-likes-' + NS;
let seen = {}; try { seen = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch {} };
// не больше 28 запросов за 10 секунд, у сервиса предел 30
const line = [], sent = []; let busy = 0, fails = 0, timer = 0;
function next() {
  clearTimeout(timer); if (!line.length || busy > 3) return; const now = Date.now(); while (sent.length && now - sent[0] > 10500) sent.shift();
  if (sent.length >= 28) { timer = setTimeout(next, 10600 - (now - sent[0])); return; }
  const { path, ok, no } = line.shift(); busy++; sent.push(now);
  fetch(API + path, { referrerPolicy: 'no-referrer', credentials: 'omit', signal: AbortSignal.timeout?.(8000) }).then(async r => { if (r.status !== 404 && !r.ok) throw r.status; const v = r.ok ? (await r.json()).value : 0; fails = 0; ok(v); })
    .catch(() => { fails++; no(); }).finally(() => { busy--; next(); });
  next();
}
const ask = (path, first) => new Promise((ok, no) => { if (fails > 3) return no(); line[first ? 'unshift' : 'push']({ path, ok, no }); next(); });
const wait = {}, net = {};
V.likes = {
  count: id => seen[id] ? Math.max(0, seen[id].up - seen[id].down) + (net[id] || 0) : null,
  // свежее число: не чаще раза в 5 минут на вариант
  load(id) {
    const s = seen[id]; if (s && Date.now() - s.at < 3e5 || wait[id]) return; wait[id] = 1;
    Promise.all([ask(`get/${NS}/${id}-up`), ask(`get/${NS}/${id}-down`)]).then(([up, down]) => { seen[id] = { up, down, at: Date.now() }; keep(); }, () => {}).finally(() => { delete wait[id]; });
  },
  // нажали: число меняется сразу, в сервис уходит то, на чём остановились
  tap(id, on) {
    net[id] = (net[id] || 0) + (on ? 1 : -1); clearTimeout(this['t' + id]);
    this['t' + id] = setTimeout(() => {
      const n = net[id]; if (!n) return; const k = n > 0 ? 'up' : 'down';
      ask(`hit/${NS}/${id}-${k}`, true).then(v => { const s = seen[id] || { up: 0, down: 0, at: 0 }; s[k] = v; seen[id] = s; net[id] -= n; keep(); if (!s.at) this.load(id); }, () => { net[id] -= n; });
    }, 700);
  },
};
}
