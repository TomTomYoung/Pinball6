import {
  DT,
  R,
  G,
  REST,
  UP,
  COILS,
  TARGETS,
  LANES,
  RETURN,
  RAMP,
  RAMP_WALLS,
  RAILS,
  SLINGS,
  VERSION,
  flipper,
  clamp,
  mix,
  launchPoint,
  returnPoint,
} from './table.js';
import { Rules, generator } from './rules.js';
import { collide, ballPair } from './physics.js';

const segments = (paths) =>
  paths.flatMap((path) => path.slice(1).map((point, i) => [...path[i], ...point]));
const walls = segments(RAILS),
  slings = SLINGS.map((p) => segments([p]));
const point = ([x, y]) => [x, y, x, y];
const coilBodies = COILS.map(point),
  gate = point([365, 445]);
const targets = TARGETS.map(([x, y]) => [x - 21, y, x + 21, y]);
const STEPS = 4;
export class Game {
  constructor(seed = 1, notify = () => {}) {
    this.seed = seed;
    this.notify = notify;
    this.rules = new Rules(generator(seed));
    this.tick = 0;
    this.substepTime = null;
    this.nextPass = 0;
    this.nextId = 0;
    this.balls = [];
    this.angles = [REST, REST];
    this.held = [false, false];
    this.chargeStart = null;
    this.phase = 'ready';
    this.paused = false;
    this.nudges = [];
    this.nudgeUntil = 0;
    this.log = [];
    this.newBall('ready', 764, 1075);
  }
  get time() {
    return this.substepTime ?? this.tick * DT;
  }
  get strength() {
    return this.chargeStart === null ? 0 : clamp(this.time - this.chargeStart, 0, 1);
  }
  newBall(kind, x, y) {
    const b = {
      id: ++this.nextId,
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      trail: [],
      contacts: new Set(),
      last: new Map(),
    };
    this.balls.push(b);
    return b;
  }
  emit(type, x, y, award, extra = {}) {
    this.notify({ type, x, y, tick: this.tick, time: this.time, ...award, ...extra });
  }
  input(key, down) {
    if (this.paused || this.phase === 'over') return;
    this.log.push([this.tick, key, down]);
    if (key === 'left' || key === 'right') {
      const i = Number(key === 'right');
      if (down && !this.held[i]) this.emit('flip', ...flipper(i, this.angles[i]).slice(0, 2));
      this.held[i] = down;
    } else if (key === 'launch' && this.phase === 'ready') {
      if (down && this.chargeStart === null) this.chargeStart = this.time;
      if (!down && this.chargeStart !== null) this.launch(this.strength);
    } else if (
      down &&
      key.startsWith('nudge') &&
      this.phase === 'playing' &&
      this.time >= this.nudgeUntil
    ) {
      this.nudges = this.nudges.filter((t) => this.time - t < 4);
      if (this.nudges.length >= 2) {
        this.nudgeUntil = this.time + 1;
        this.nudges = [];
        this.emit('tilt', 365, 820, { detail: '揺らし冷却中' });
        return;
      }
      const dir = key === 'nudgeL' ? -1 : 1;
      this.nudges.push(this.time);
      for (const b of this.balls) if (b.kind === 'free') b.vx += 95 * dir;
      this.emit('nudge', 365, 900);
    }
  }
  cancelCharge() {
    if (this.chargeStart === null) return;
    this.log.push([this.tick, 'cancelCharge', true]);
    this.chargeStart = null;
  }
  cancelInputs() {
    this.log.push([this.tick, 'cancel', true]);
    this.chargeStart = null;
    this.held.fill(false);
  }
  replay() {
    return { version: VERSION, seed: this.seed, ticks: this.tick, inputs: this.log.slice() };
  }
  launch(power) {
    const b = this.balls.find((b) => b.kind === 'ready');
    if (!b) return;
    b.kind = 'launch';
    b.elapsed = 0;
    b.duration = 1570 / (1700 + 550 * power);
    b.lane = power < 0.34 ? 2 : power < 0.68 ? 1 : 0;
    b.power = power;
    this.chargeStart = null;
    this.phase = 'playing';
    this.emit('launch', b.x, b.y);
  }
  queue(b, side, delay) {
    Object.assign(b, {
      kind: 'queued',
      side,
      due: this.time + delay,
      x: 365,
      y: 445,
      vx: 0,
      vy: 0,
      trail: [],
    });
  }
  release(b, i) {
    const [x, y] = RETURN[i];
    Object.assign(b, { kind: 'free', x, y, vx: i ? -175 : 175, vy: 155, trail: [] });
    b.contacts.clear();
  }
  gateHit(b) {
    const wasMulti = this.rules.multi;
    const award = this.rules.capture();
    if (!award) return;
    this.emit(wasMulti ? 'super' : 'multi', 365, 445, award);
    this.queue(b, 0, wasMulti ? 0.45 : 0);
    if (!wasMulti) {
      this.queue(this.newBall('queued', 365, 445), 1, 0.35);
      this.queue(this.newBall('queued', 365, 445), 0, 0.7);
    }
  }
  track(b, h) {
    if (b.kind === 'ready') return;
    if (b.kind === 'queued') {
      if (
        this.time >= b.due &&
        !this.balls.some(
          (o) =>
            o !== b &&
            o.kind === 'free' &&
            Math.hypot(o.x - RETURN[b.side][0], o.y - RETURN[b.side][1]) < R * 2 + 4,
        )
      ) {
        this.release(b, b.side);
        this.emit('eject', b.x, b.y);
      }
      return;
    }
    if (b.kind === 'climb') {
      b.speed -= 2300 * h;
      b.height += b.speed * h;
      const t = clamp(b.height / 140, 0, 1),
        r = RAMP[b.side];
      b.x = r.x + r.side * 29 * t;
      b.y = 565 - 140 * t;
      if (b.height >= 140) {
        this.emit('ramp', b.x, b.y, this.rules.ramp(b.side, this.time), {
          side: b.side,
          ballId: b.id,
          passId: b.passId,
        });
        b.kind = 'return';
        b.elapsed = 0;
      } else if (b.height < 0) {
        Object.assign(b, { kind: 'free', x: r.x, y: 566, vx: -r.side * 55, vy: -b.speed });
      }
      return;
    }
    b.elapsed += h;
    if (b.kind === 'return') {
      [b.x, b.y] = returnPoint(b.side, clamp(b.elapsed / 0.8, 0, 1));
      if (b.elapsed >= 0.8) this.release(b, b.side);
    } else if (b.kind === 'launch') {
      [b.x, b.y] = launchPoint(b.lane, clamp(b.elapsed / b.duration, 0, 1));
      if (b.elapsed >= b.duration) {
        b.kind = 'free';
        b.vx = 110 * (b.power + 0.2) * (b.lane === 0 ? 1 : -1);
        b.vy = 255;
        const award = this.rules.lane(b.lane, this.time);
        if (award) this.emit('skill', b.x, b.y, award);
      }
    }
  }
  free(b, h, arms, oldArms) {
    b.vy += G * h;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 2600) {
      b.vx *= 2600 / speed;
      b.vy *= 2600 / speed;
    }
    b.ox = b.x;
    b.oy = b.y;
    b.x += b.vx * h;
    b.y += b.vy * h;
    const hits = new Set();
    const device = (id, shape, radius, kick, event) => {
      const armed = !b.contacts.has(id) && this.time - (b.last.get(id) ?? -1) >= 0.07;
      const hit = collide(b, shape, shape, radius, h, 0.62, armed ? kick : 0);
      if (hit) {
        hits.add(id);
        if (armed) {
          b.last.set(id, this.time);
          event();
        }
      }
    };
    for (const wall of walls) collide(b, wall, wall, 5, h);
    for (const wall of RAMP_WALLS) collide(b, wall, wall, 2, h);
    for (let i = 0; i < 2; i++) {
      const hit = collide(
        b,
        oldArms[i],
        arms[i],
        8,
        h,
        0.47,
        0,
        this.held[i] && this.angles[i] !== UP ? 0.72 : 0,
      );
      if (hit > 170 && this.time - (b.last.get('bat') ?? -1) > 0.07) {
        b.last.set('bat', this.time);
        this.emit('strike', b.x, b.y, null, { impact: hit, ballId: b.id, side: i });
      }
      for (const line of slings[i])
        device('s' + i, line, 5, 440, () =>
          this.emit('sling', b.x, b.y, this.rules.award(100, 'スリング'), {
            ballId: b.id,
            side: i,
          }),
        );
    }
    for (let i = 0; i < 3; i++) {
      device('c' + i, coilBodies[i], 35, 720, () =>
        this.emit('coil', ...COILS[i], this.rules.coil(), { index: i, ballId: b.id }),
      );
      if (this.rules.targets[i]) {
        const front = b.oy >= TARGETS[i][1] && b.vy < 0;
        if (collide(b, targets[i], targets[i], 5, h) && front) {
          this.emit('target', ...TARGETS[i], this.rules.target(i), { ballId: b.id, index: i });
        }
      }
    }
    b.contacts = hits;
    if (this.rules.gateOpen) {
      if (Math.hypot(b.x - 365, b.y - 445) < 28) {
        this.gateHit(b);
        return;
      }
    } else collide(b, gate, gate, 24, h);
    if (b.oy >= 565 && b.y < 565) {
      const at = mix(b.ox, b.x, (565 - b.oy) / (b.y - b.oy));
      const side = RAMP.findIndex((r) => Math.abs(at - r.x) <= r.w / 2 - R * 0.35);
      if (side >= 0) {
        Object.assign(b, { kind: 'climb', side, height: 0, speed: -b.vy, passId: ++this.nextPass });
        this.emit('entry', at, 565, null, { side, ballId: b.id, passId: b.passId });
        return;
      }
    }
  }
  step() {
    if (this.paused || this.phase === 'over') return;
    this.tick++;
    const h = DT / STEPS;
    for (let s = 0; s < STEPS; s++) {
      this.substepTime = (this.tick - 1) * DT + (s + 1) * h;
      const old = this.angles.map((a, i) => flipper(i, a));
      this.angles = this.angles.map((a, i) =>
        clamp(
          a + ((this.held[i] ? -1 : 1) * (REST - UP) * h) / (this.held[i] ? 0.045 : 0.085),
          UP,
          REST,
        ),
      );
      const arms = this.angles.map((a, i) => flipper(i, a));
      for (const b of [...this.balls]) {
        if (b.kind === 'free') this.free(b, h, arms, old);
        else this.track(b, h);
      }
      const free = this.balls.filter((b) => b.kind === 'free');
      for (let i = 0; i < free.length; i++)
        for (let j = i + 1; j < free.length; j++) ballPair(free[i], free[j]);
      if (free.some((b) => b.y >= 1165)) {
        this.balls = this.balls.filter((b) => b.kind !== 'free' || b.y < 1165);
        const state = this.rules.drain(this.balls.length, this.time);
        if (state === 'over') {
          this.substepTime = null;
          this.phase = 'over';
          this.emit('over', 365, 1000);
          return;
        }
        if (state !== 'continue') {
          this.phase = 'ready';
          this.newBall('ready', 764, 1075);
          if (state === 'save') {
            this.launch(0.52);
            this.emit('save', 365, 930, { detail: 'ボールセーブ' });
          } else this.emit('serve', 365, 980, { detail: '次のボール' });
        }
      }
    }
    this.substepTime = null;
    for (const b of this.balls) {
      b.trail.push([b.x, b.y]);
      if (b.trail.length > 10) b.trail.shift();
    }
  }
}
export function playReplay(record, notify) {
  if (record.version !== VERSION) throw Error('Replay version mismatch');
  const g = new Game(record.seed, notify);
  let i = 0;
  while (g.tick <= record.ticks) {
    while (record.inputs[i]?.[0] === g.tick) {
      const [, key, down] = record.inputs[i++];
      if (key === 'cancel') g.cancelInputs();
      else if (key === 'cancelCharge') g.cancelCharge();
      else g.input(key, down);
    }
    if (g.tick === record.ticks || g.phase === 'over') break;
    g.step();
  }
  return g;
}
