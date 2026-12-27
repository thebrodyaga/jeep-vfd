'use strict';
// Состояние машины по данным логгера jeep-renix: восемь базовых из девятнадцати в его docs/states.md, id те же.
// На вход идёт только то, что есть в потоках ECU и АКПП. Всё, что здесь не названо, входит в одно из восьми:
// key_on, stall → off; brake_gas → stand; launch, wot → accel; creep, coast, engine_brake, uphill, downhill → cruise; stopping → brake.
{
const V = window.VFD;
V.STATES = [
  { id: 'off', name: 'Выключена', tip: 'Спит и дышит', scn: 'off' },
  { id: 'crank', name: 'Заводится', tip: 'Трясётся от стартера и подпрыгивает, когда мотор схватил', scn: 'start', car: { cts: 80 } },
  { id: 'warmup', name: 'Греется', tip: 'Дрожит, густой пар из выхлопа', scn: 'warm' },
  { id: 'stand', name: 'Стоит', tip: 'Дышит на холостых', scn: 'idle' },
  { id: 'rev', name: 'Газует', tip: 'Стоит на P, качается от газа, дымит', scn: 'rev' },
  { id: 'accel', name: 'Разгон', tip: 'Приседает назад, тем ниже, чем сильнее газ', scn: 'accel', car: { gas: .9 } },
  { id: 'cruise', name: 'Едет', tip: 'Ровно катится', scn: 'cruise', car: { v: 1 } },
  { id: 'brake', name: 'Тормозит', tip: 'Клюёт носом, горят стоп-сигналы', scn: 'halt', car: { v: 1.35, brake: .75 } },
];
// Пороги подобраны на имитации, на этой машине не проверены. shaft — обороты выходного вала; 1 м/с² — это примерно 95 об/мин за секунду.
const FRAME = .25, COLD = 60, UP = 45, UP_KEEP = 18, HOLD = 2, DEAD = .5;
class State {
  constructor() { this.reset(); }
  /** С данными на входе состояние определяется сразу: нужно, когда сцену переключили кнопкой. */
  reset(d) { Object.assign(this, { id: 'off', next: '', f: 0, sh: [], shaft: 0, rate: 0, low: 0, dead: 0 }); if (d) { this.sh = [d.shaft, d.shaft, d.shaft]; this.shaft = d.shaft; this.id = this.guess(d); } return this.id; }
  /** d: stream, rpm, starter, cts, gas (дроссель открыт), brake, pn (P или N), shaft (0 ниже 300 об/мин) */
  step(d, dt) {
    // двигатель виден по потоку ECU, он частый: ответ сразу
    const run = d.stream && d.rpm > 0 && !d.starter; this.dead = run ? 0 : this.dead + dt;
    if (d.stream && d.starter) return this.set('crank');
    if (!run) return this.dead > DEAD || this.id === 'off' ? this.set('off') : this.id;
    // вал и тормоз идут с АКПП четыре раза в секунду, одиночные кадры бывают ложными: вал по медиане трёх, состояние после двух одинаковых решений
    if ((this.f += dt) < FRAME) return this.id; this.f -= FRAME;
    this.sh.push(d.shaft); if (this.sh.length > 7) this.sh.shift();
    const L = this.sh, m = L.map((_, i) => i < 2 ? L[i] : L.slice(i - 2, i + 1).sort((a, b) => a - b)[1]), n = m.length - 1, back = Math.min(3, n);
    this.shaft = m[n]; this.rate = back ? (m[n] - m[n - back]) / (back * FRAME) : 0; this.low = this.shaft ? 0 : this.low + FRAME;
    const g = this.guess(d); if (g === this.id) this.next = ''; else if (g === this.next) this.set(g); else this.next = g;
    return this.id;
  }
  set(id) { this.next = ''; return this.id = id; }
  guess(d) {
    const was = this.id; if (!d.stream) return 'off'; if (d.starter) return 'crank'; if (!d.rpm) return 'off';
    if (this.shaft) return d.brake ? 'brake' : d.gas && this.rate > (was === 'accel' ? UP_KEEP : UP) ? 'accel' : 'cruise';
    // вал 0: стоит или едет медленнее ~11 км/ч
    if (d.pn && (d.gas || was === 'rev' && d.rpm > 1200)) return 'rev';
    if (d.brake && was === 'brake' && this.low < HOLD) return 'brake';
    if (d.pn || d.brake) return d.cts < COLD + (was === 'warmup' ? 3 : 0) ? 'warmup' : 'stand';
    return d.gas ? 'accel' : 'cruise';
  }
}
V.State = State;
}
