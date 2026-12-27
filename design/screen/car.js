'use strict';
// Имитация машины. logger() отдаёт то, что даёт логгер jeep-renix, из этого state.js определяет состояние, а состояние задаёт позу кузова.
// Подвески в данных нет: неровности считаются здесь из скорости и придуманной дороги.
{
const V = window.VFD, { clamp, lerp, noise, hash } = V;
const RATIO = [0, 2.80, 1.53, 1.00, .75], FINAL = 3.55, TIRE = .355, WB = 2.576;
const G = 9.8, DROOP = .13;

const SURF = { asphalt: [.035, .10], gravel: [.15, .45], rocks: [.50, .80] };
V.ROAD = { asphalt: { name: 'Асфальт' }, gravel: { name: 'Грунт' }, rocks: { name: 'Камни' } };
const TOP = { asphalt: 17, gravel: 12, rocks: 5.5 }; // спокойная скорость по покрытию, м/с
// если сцена не задала дорогу, на ходу она меняется сама: [секунды, покрытие]
const WAY = [[11, 'asphalt'], [9, 'gravel'], [13, 'rocks']], WAY_LEN = WAY.reduce((s, p) => s + p[0], 0);
// покрытие и спокойная скорость: к медленной дороге машина сбрасывает газ заранее, без тормоза
const way = t => { let s = t % WAY_LEN, i = 0; while (s >= WAY[i][0]) s -= WAY[i++][0]; const surf = WAY[i][1], left = WAY[i][0] - s, a = TOP[surf], b = TOP[WAY[(i + 1) % WAY.length][1]]; return [surf, b < a && left < 8 ? lerp(b, a, left / 8) : a]; };
// случайные вставки: стоя и на ходу
V.EVENTS = {
  wink:   { name: 'Подмигнуть', dur: 1.1, park: 1 },
  stretch:{ name: 'Потянуться', dur: 2.6, park: 1 },
  bird:   { name: 'Птица', dur: 9, park: 1 },
  hare:   { name: 'Заяц', dur: 4.5, park: 1 },
  star:   { name: 'Падающая звезда', dur: 1.4, park: 1, move: 1 },
  ufo:    { name: 'НЛО', dur: 8, park: .3, move: .3 },
  jump:   { name: 'Прыжок', dur: 2, move: 1.2 },
  puddle: { name: 'Лужа', dur: 2.5, move: 1 },
  weed:   { name: 'Перекати-поле', dur: 5, park: .6, move: .6 },
};

class Car {
  constructor() {
    Object.assign(this, { t: 0, scn: 'cruise', st: 0, on: false, crank: 0, rpm: 0, v: 0, dist: 91, gas: 0, brake: 0, gear: 1, acc: 0, shift: 0, sel: 'P', cts: 20, volts: 12.4,
      yF: 0, yR: 0, vF: 0, vR: 0, wF: 0, wR: 0, roll: 0, vRoll: 0, steer: 0, surf: 'asphalt', ev: [], nextEv: 4, live: .6, still: 0, puddles: [], bumps: [], state: 'off', dive: 0, sway: 0, again: false, road: '', pace: 1, air: 10 });
    this.sm = new V.State();
    this.amp = new Float32Array(256).fill(SURF.asphalt[0]); this.amp2 = new Float32Array(256).fill(SURF.asphalt[1]);
    this.slow = 1;
  }
  /** Сразу оказаться в нужном состоянии, без разгона: результат кнопки должен быть виден в тот же миг. */
  prime(scn, o = {}) {
    this.scn = scn; this.st = 0; const act = scn, cold = Math.min(8, this.air);
    this.surf = this.road || (act === 'cruise' ? way(0)[0] : this.surf); const v = TOP[this.surf] * this.pace * (o.v ?? 0), on = act !== 'off' && act !== 'start';
    Object.assign(this, { on, crank: 0, v, gas: o.gas ?? (act === 'cruise' ? .2 : 0), brake: o.brake ?? 0, acc: 0, again: false, shift: 0, roll: 0, vRoll: 0, vF: 0, vR: 0, ev: [], nextEv: 4, fs: 0, cts: o.cts ?? (act === 'warm' || act === 'start' ? cold : on ? 88 : 45) });
    const rpm = g => v / (2 * Math.PI * TIRE) * 60 * RATIO[g] * FINAL; this.gear = 1; for (let g = 2; g < 5; g++) if (rpm(g) > 1200) this.gear = g;
    this.rpm = on ? Math.max(780, rpm(this.gear)) : 0; this.volts = on ? 14.2 : 12.4; this.sel = this.plan().drive || v ? 'D' : 'P';
    this.state = this.sm.reset(this.logger()); this.mood(1); this.lay();
  }
  /** Постелить дорогу нынешнего покрытия и поставить на неё машину. */
  lay() {
    if (this.road) this.surf = this.road; const S = SURF[this.surf]; this.amp.fill(S[0]); this.amp2.fill(S[1]); this.bumps = []; this.puddles = [];
    this.wF = this.tyre(WB / 2); this.wR = this.tyre(-WB / 2); this.yF = this.wF + this.dive; this.yR = this.wR - this.dive;
  }
  /** То, что придёт от логгера: вал ниже 300 об/мин блок АКПП не передаёт. */
  logger() { const s = this.v / (2 * Math.PI * TIRE) * 60 * FINAL; return { stream: this.on || this.crank > 0, rpm: this.crank > 0 ? 0 : this.rpm, starter: this.crank > 0, cts: this.cts, gas: this.gas > .04, tps: this.gas, brake: this.brake > .1, pn: this.sel === 'P', shaft: s < 300 ? 0 : s }; }
  /** Поза от состояния: dive — нос вверх (плюс) или вниз, sway — крен на месте от мотора. */
  mood(r) {
    const s = this.state, m = this.sm, slow = clamp(-m.rate / 95 / 6, .3, 1);
    const d = s === 'accel' ? .035 + .065 * this.gas : s === 'brake' ? m.shaft ? -.045 - .1 * slow : 0 : s === 'rev' ? .055 * this.gas : 0;
    this.dive += (d - this.dive) * r; this.sway += ((s === 'rev' ? .075 * this.gas : 0) - this.sway) * r;
  }
  start() { if (!this.on && !this.crank) this.crank = 1.5; }
  fire(name) {
    const e = V.EVENTS[name]; this.ev = this.ev.filter(x => x.n !== name); this.ev.push({ n: name, t: 0, dur: e.dur, seed: Math.random() });
    if (name === 'jump') this.bumps.push({ x: this.dist + 2.2 + this.v * .45, h: .5, w: 1.5 });
    if (name === 'puddle') this.puddles.push(this.dist + 3 + this.v * .5);
  }
  /** Доля события 0…1 или -1, если его сейчас нет. */
  evt(name) { const e = this.ev.find(x => x.n === name); return e ? e.t / e.dur : -1; }
  /** Высота дороги в dx метрах от машины. */
  h(dx) {
    const x = this.dist + dx, i = Math.floor(x), f = x - i;
    const a = lerp(this.amp[i & 255], this.amp[(i + 1) & 255], f), b = lerp(this.amp2[i & 255], this.amp2[(i + 1) & 255], f);
    let y = a * ((noise(x * .62) - .5) * 1.1 + (noise(x * 1.9 + 50) - .5) * .7) + b * (noise(x * .11 + 9) - .5) * 1.3;
    for (const p of this.bumps) { const d = (x - p.x) / p.w; if (d > -1 && d < .35) y += p.h * (d < 0 ? 1 + d : 1 - d / .35); }
    return y;
  }
  plan() {
    const act = this.scn, t = this.st, v = this.v, [surf, calm] = !this.road && act === 'cruise' ? way(t) : [this.road || this.surf];
    const top = (calm || TOP[surf]) * this.pace, P = (gas, brake, drive) => ({ gas, brake, surf, drive });
    switch (act) {
      case 'off': if (v < .1) this.on = false; return P(0, v > .1 ? .6 : 0, 0);
      case 'start': if (t > .9) this.start(); this.again = t > 6; return P(0, .3, 0);
      case 'warm': this.again = this.cts > 58; return P(0, .3, 0);
      case 'idle': return P(0, v > .05 ? .5 : 0, 0);
      case 'rev': { const c = t % 3.4; return P(c < .35 ? .5 : c > .8 && c < 1.15 ? .6 : c > 1.6 && c < 2.3 ? .95 : 0, 0, 0); }
      case 'accel': this.again = t > 10 || v > 1.8 * top; return P(.9, 0, 1);
      case 'halt': if (v > .1) this.fs = t; this.again = t - this.fs > 2.2; return P(0, .75, 1);
    }
    // ехать ровно; по камням то быстрее, то медленнее
    const want = top * (surf === 'rocks' ? .8 + .4 * noise(this.st * .4) : 1), d = want - v;
    return P(clamp(d * .22 + .10 + want * .006), d < -2.5 ? .35 : 0, 1);
  }
  step(dt) {
    dt = Math.min(dt, .05); this.t += dt; this.st += dt;
    const p = this.plan(); this.surf = p.surf;
    // пуск
    if (this.crank > 0) { this.crank -= dt; this.rpm = 190 + 60 * Math.sin(this.t * 22); if (this.crank <= 0) { this.crank = 0; this.on = true; this.rpm = 1500; this.vF += .8; this.vR += .55; } } // схватил: подпрыгнула
    const live = this.on;
    this.gas += ((live ? p.gas : 0) - this.gas) * Math.min(1, dt * 7);
    this.brake += (p.brake - this.brake) * Math.min(1, dt * 12);
    this.sel = p.drive || this.v > .3 ? 'D' : 'P';
    // обороты, передача, скорость
    const wheel = this.v / (2 * Math.PI * TIRE) * 60, sync = wheel * RATIO[this.gear] * FINAL;
    if (live) {
      const stall = 750 + this.gas * 1700, target = Math.max(stall, sync + this.gas * 250) + (this.cts < 40 && this.v < 1 ? 150 : 0) + (p.drive ? 0 : this.gas * 1500) + (noise(this.t * 1.3) - .5) * 40;
      this.rpm += (target - this.rpm) * Math.min(1, dt * 6);
      if (this.shift > 0) this.shift -= dt;
      else if (this.gear < 4 && this.rpm > 1650 + 2900 * this.gas && sync > 1500) { this.gear++; this.shift = .45; }
      else if (this.gear > 1 && sync < 1050 + 900 * this.gas) { this.gear--; this.shift = .3; }
    } else if (!this.crank) this.rpm = Math.max(0, this.rpm - 1600 * dt);
    const force = p.drive && live ? this.gas * 5.6 * RATIO[this.gear] / 2.1 * (this.shift > .15 ? .35 : 1) * clamp(1.15 - this.rpm / 6500, .2, 1) : 0;
    const creep = p.drive && live && this.brake < .1 && this.v < 1.8 ? .7 * (1 - this.v / 1.8) : 0; // в D без тормоза машина ползёт
    const a0 = force + creep - this.brake * 7.5 * (this.v > .02 ? 1 : 0) - this.v * .02 - this.v * this.v * .0016 - (this.v > .05 ? .12 : 0);
    const v0 = this.v; this.v = Math.max(0, this.v + a0 * dt); if (this.v < .03 && this.gas < .03 && !creep) this.v = 0;
    const acc = (this.v - v0) / dt; this.acc += (acc - this.acc) * Math.min(1, dt * 9);
    this.dist += this.v * dt;
    this.state = this.sm.step(this.logger(), dt); this.mood(Math.min(1, dt * 7));
    // дорога впереди плавно меняется под выбранное покрытие
    const S = SURF[p.surf]; for (let i = 2; i < 90; i++) { const k = (Math.floor(this.dist) + i) & 255, r = Math.min(1, dt * (i > 9 ? 4 : .8)); this.amp[k] += (S[0] - this.amp[k]) * r; this.amp2[k] += (S[1] - this.amp2[k]) * r; }
    this.bumps = this.bumps.filter(b => b.x > this.dist - 12); this.puddles = this.puddles.filter(x => x > this.dist - 14);
    // подвеска: передняя и задняя ось отдельно, при большом ходе колесо отрывается
    const k = 82, c = 5.2, n = 5, d = dt / n, dive = this.dive;
    for (let i = 0; i < n; i++) {
      const q = i / n * this.v * dt, wf = this.tyre(WB / 2 - q), wr = this.tyre(-WB / 2 - q);
      const uf = clamp((wf - this.wF) / d, -4, 4), ur = clamp((wr - this.wR) / d, -4, 4); this.wF = wf; this.wR = wr;
      this.vF += (this.yF - wf > DROOP ? -G : k * (wf + dive - this.yF) - c * (this.vF - uf)) * d;
      this.vR += (this.yR - wr > DROOP ? -G : k * (wr - dive - this.yR) - c * (this.vR - ur)) * d;
      this.yF += this.vF * d; this.yR += this.vR * d;
      if (this.yF < wf - .17) { this.yF = wf - .17; this.vF = Math.max(0, this.vF); } if (this.yR < wr - .17) { this.yR = wr - .17; this.vR = Math.max(0, this.vR); }
      const side = (noise(this.dist * .9 + 200) - .5) * this.amp[Math.floor(this.dist) & 255] * .9 + this.steer * this.v * .004 + this.sway;
      this.vRoll += (60 * (side - this.roll) - 5 * this.vRoll) * d; this.roll += this.vRoll * d;
    }
    this.steer += ((noise(this.dist * .035 + 70) - .5) * 1.4 - this.steer) * Math.min(1, dt * 2);
    // электрика и температура: прогрев ускорен
    const vt = this.crank ? 9.9 : live ? 14.2 : 12.4; this.volts += (vt - this.volts) * Math.min(1, dt * 5);
    if (this.ctsFix == null) { const [to, k] = live ? [91, .035] : [24, .02]; this.cts += (to - this.cts) * dt * k; } else this.cts = this.ctsFix;
    // случайные вставки
    this.still = this.v < .1 ? this.still + dt : 0;
    for (const e of this.ev) e.t += dt; this.ev = this.ev.filter(e => e.t < e.dur);
    this.nextEv -= dt;
    if (this.nextEv <= 0 && this.live > 0 && !this.crank) {
      this.nextEv = lerp(16, 3.5, this.live) * (.6 + Math.random() * .8);
      const key = this.v < .1 ? 'park' : 'move', L = Object.entries(V.EVENTS).filter(([n, e]) => e[key] && !(n === 'jump' && this.v < 4)), sum = L.reduce((s, [, e]) => s + e[key], 0);
      let r = Math.random() * sum; for (const [name, e] of L) { r -= e[key]; if (r <= 0) { this.fire(name); break; } }
    }
  }
  tyre(dx) { return Math.max(this.h(dx), (this.h(dx - .2) + this.h(dx + .2)) / 2 - .02); }
  /** Положение кузова и колёс в метрах; k — прыгучесть. */
  pose(k) {
    const s = this.state, parked = s === 'stand' || s === 'warmup' || s === 'rev';
    const idle = this.crank ? .03 * Math.sin(this.t * 34) : parked ? (s === 'warmup' ? .013 : .008) * Math.sin(this.t * 24) : 0;
    let yF = this.yF * k + idle, yR = this.yR * k - idle * .6; const st = this.evt('stretch');
    if (st >= 0) { const a = Math.sin(st * Math.PI); yF += a * .13 * Math.sin(st * 9.4); yR -= a * .13 * Math.sin(st * 9.4 - .7); }
    if (!this.on && this.v < .1 && !this.crank) { const b = .022 * Math.sin(this.t * 1.6); yF += b; yR += b; } // спит и дышит
    if (parked) { const b = .013 * Math.sin(this.t * 2.6); yF += b; yR += b; } // дышит на холостых
    return { yF, yR, wF: Math.max(this.wF * k, yF - .15), wR: Math.max(this.wR * k, yR - .15), heave: (yF + yR) / 2, pitch: (yF - yR) / WB, roll: this.roll * k + (this.crank ? .012 * Math.sin(this.t * 31) : 0), spin: this.dist / TIRE, bob: idle };
  }
  data() { return { rpm: Math.round(this.rpm / 10) * 10, kmh: Math.round(this.v * 3.6), gear: this.sel === 'P' ? 'P' : 'D' + this.gear, cts: Math.round(this.cts), volts: this.volts, tps: Math.round(this.gas * 100), brake: this.brake > .1 }; }
}
V.Car = Car; V.WB = WB; V.TIRE = TIRE;
}
