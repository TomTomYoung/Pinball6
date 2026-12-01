import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, playReplay } from '../src/game.js';
import { Rules } from '../src/rules.js';
import { collide, ballPair } from '../src/physics.js';
import { DT, RAMP_WALLS } from '../src/table.js';

const advance = (g, ticks) => {
  for (let n = 0; n < ticks; n++) g.step();
};
function free(g, x, y, vx, vy, b = g.balls[0]) {
  g.phase = 'playing';
  Object.assign(b, { kind: 'free', x, y, vx, vy });
  return b;
}
test('bank, 60% doubling boundary, cap, and alternating combo examples', () => {
  let draw = 0,
    value = 0.599999;
  const r = new Rules(() => {
    draw++;
    return value;
  });
  r.charge = 24000;
  r.ramp(1, 0);
  assert.equal(r.charge, 48000);
  assert.equal(r.ramp(0, 4).points, 55000);
  assert.equal(r.score, 57000);
  assert.equal(r.charge, 0);
  assert.equal(r.ramp(1, 5).points, 12000);
  assert.equal(r.ramp(0, 6).points, 17000);
  assert.equal(draw, 1);
  r.charge = 200000;
  r.ramp(1, 20);
  assert.equal(r.charge, 320000);
  r.ramp(1, 21);
  assert.equal(draw, 2);
  r.ramp(0, 26);
  assert.equal(r.combo, 1);
  value = 0.6;
  r.charge = 10000;
  assert.equal(r.ramp(1, 45).points, 2000);
  assert.equal(r.charge, 0);
  assert.equal(draw, 3);
});
test('electrodes survive a regular drain, multiball freezes charge until one remains', () => {
  const r = new Rules(() => 0);
  r.target(0);
  assert.equal(r.target(0), null);
  assert.equal(r.drain(0, 10), 'serve');
  assert.equal(r.number, 2);
  r.target(1);
  r.target(2);
  assert.ok(r.gateOpen);
  r.capture();
  const s = r.score,
    p = r.charge;
  r.coil();
  assert.equal(r.charge, p);
  assert.equal(r.ramp(0, 10).points, 50000);
  assert.equal(r.gateOpen, false);
  assert.equal(r.ramp(1, 12).points, 50000);
  assert.equal(r.capture().points, 200000);
  assert.equal(r.score - s, 300300);
  assert.deepEqual(r.lamps, [false, false]);
  r.drain(1, 13);
  assert.equal(r.multi, false);
  assert.equal(r.number, 2);
  assert.deepEqual(r.targets, [true, true, true]);
  assert.equal(r.charge, p);
});
for (const [power, lane] of [
  [0, 2],
  [0.5, 1],
  [1, 0],
]) {
  test('plunger strength ' + power + ' delivers the correct first lane', () => {
    const g = new Game(7);
    g.input('launch', true);
    advance(g, Math.round(power / DT));
    g.input('launch', false);
    assert.equal(g.balls[0].lane, lane);
    while (g.balls[0].kind === 'launch') g.step();
    assert.equal(g.rules.score, lane === 1 ? 10000 : 0);
    assert.equal(g.rules.skill, false);
    assert.ok(g.rules.saveUntil > g.time + 7.9);
  });
}
for (const side of [0, 1]) {
  for (const [name, delay] of [
    ['opposite ramp', 103],
    ['central electrode', 68],
  ]) {
    test('from a caught ball on ' + ['left', 'right'][side] + ', aim directly at ' + name, () => {
      const events = [];
      const g = new Game(5, (e) => events.push(e)),
        k = ['left', 'right'][side];
      g.phase = 'playing';
      g.release(g.balls[0], side);
      g.input(k, true);
      advance(g, 300);
      assert.ok(Math.hypot(g.balls[0].vx, g.balls[0].vy) < 15);
      g.input(k, false);
      advance(g, delay);
      events.length = 0;
      g.input(k, true);
      advance(g, 85);
      const first = events.find((e) => ['entry', 'coil', 'target', 'sling'].includes(e.type));
      if (name === 'opposite ramp') {
        assert.equal(first?.type, 'entry');
        assert.equal(first.side, 1 - side);
        assert.equal(events.filter((e) => e.type === 'ramp').length, 1);
      } else {
        assert.equal(first?.type, 'target');
        assert.equal(first.x, 365);
      }
    });
  }
}
test('ascending ramp can roll back; completed ramp scores exactly once through its return', () => {
  for (const [speed, end] of [
    [400, 0],
    [1500, 2000],
  ]) {
    const g = new Game(3);
    free(g, 155, 568, 0, -speed);
    advance(g, 12);
    assert.equal(g.balls[0].kind, 'climb');
    advance(g, 75);
    assert.equal(g.rules.score, end);
    if (end) {
      assert.equal(g.balls[0].kind, 'return');
      advance(g, 55);
      assert.equal(g.rules.score, end);
    }
  }
});
test('first drain is saved once, with charge preserved and no second skill shot', () => {
  const g = new Game(1);
  g.rules.lane(1, 0);
  g.rules.charge = 14000;
  free(g, 365, 1164, 0, 500);
  g.step();
  assert.equal(g.rules.number, 1);
  assert.equal(g.balls[0].kind, 'launch');
  assert.equal(g.rules.charge, 14000);
  advance(g, 115);
  assert.equal(g.rules.saveUntil, -1);
  free(g, 365, 1164, 0, 500);
  g.step();
  assert.equal(g.rules.number, 2);
  assert.equal(g.rules.charge, 0);
  assert.equal(g.phase, 'ready');
});
test('blocked multiball ejection waits and captured/reserved balls survive drains', () => {
  const g = new Game(2);
  g.rules.targets.fill(false);
  free(g, 365, 450, 0, -120);
  g.step();
  assert.equal(g.balls.length, 3);
  assert.equal(g.rules.multi, true);
  const [a, b, c] = g.balls;
  free(g, 126, 922, 0, 0, a);
  c.due = 0;
  g.track(c, DT);
  assert.equal(c.kind, 'queued');
  free(g, 370, 1164, 0, 800, a);
  g.step();
  assert.equal(g.balls.length, 2);
  assert.ok(g.rules.multi);
  g.rules.ramp(0, 1);
  g.rules.ramp(1, 1);
  free(g, 365, 450, 0, -120, b);
  g.step();
  assert.equal(b.kind, 'queued');
  assert.equal(g.rules.score, 300000);
  free(g, 365, 1164, 0, 800, c);
  g.step();
  assert.equal(g.rules.number, 1);
  assert.equal(g.rules.multi, false);
  assert.equal(g.balls[0], b);
  advance(g, 100);
  assert.equal(b.kind, 'free');
});
test('simultaneous triple drain consumes one ball; final drain ends the game', () => {
  const g = new Game(2);
  g.rules.targets.fill(false);
  free(g, 365, 445, 0, 0);
  g.step();
  g.balls.forEach((b, i) => free(g, 280 + i * 40, 1164, 0, 500, b));
  g.step();
  assert.equal(g.rules.number, 2);
  assert.equal(g.balls.length, 1);
  assert.equal(g.phase, 'ready');
  g.rules.number = 3;
  free(g, 365, 1164, 0, 500);
  g.step();
  assert.equal(g.phase, 'over');
});
test('pause preserves clocks, cancels held input, nudge cooldown respects game time', () => {
  const g = new Game(3);
  free(g, 365, 800, 0, 0);
  g.rules.saveUntil = 8;
  g.input('left', true);
  g.input('nudgeL', true);
  g.input('nudgeL', true);
  g.input('nudgeR', true);
  assert.equal(g.balls[0].vx, -190);
  assert.equal(g.nudgeUntil, 1);
  g.cancelInputs();
  g.paused = true;
  advance(g, 3600);
  assert.equal(g.time, 0);
  assert.equal(g.rules.saveUntil, 8);
  assert.deepEqual(g.held, [false, false]);
});
test('30, 60 and 120 Hz render schedules reproduce the same shots and result', () => {
  const traces = [];
  for (const hz of [30, 60, 120]) {
    const events = [],
      g = new Game(42, (e) => events.push([e.type, e.time, e.points]));
    for (let frame = 0; frame < 12 * hz; frame++) {
      for (let i = 0; i < 120 / hz; i++) {
        if (g.tick === 0) g.input('launch', true);
        if (g.tick === 60) g.input('launch', false);
        if (g.tick % 74 === 0) g.input('left', true);
        if (g.tick % 74 === 29) g.input('left', false);
        if (g.tick % 83 === 0) g.input('right', true);
        if (g.tick % 83 === 29) g.input('right', false);
        g.step();
      }
    }
    const copy = playReplay(g.replay());
    assert.deepEqual(copy.balls, g.balls);
    assert.equal(copy.rules.score, g.rules.score);
    traces.push(events);
  }
  assert.deepEqual(traces[0], traces[1]);
  assert.deepEqual(traces[0], traces[2]);
});
for (const type of ['stationary wall', 'moving flipper', 'ramp sidewall']) {
  test('1000 high-speed sweeps against ' + type + ' stay on the incoming side', () => {
    for (let i = 0; i < 1000; i++) {
      const start = type === 'ramp sidewall' ? RAMP_WALLS[i % 4] : [100, 100, 222, 100];
      const end = start.slice();
      if (type === 'moving flipper') end[3] -= 17;
      const dx = start[2] - start[0],
        dy = start[3] - start[1],
        len = Math.hypot(dx, dy),
        nx = dy / len,
        ny = -dx / len;
      const u = 0.15 + (i % 700) / 1000,
        px = start[0] + dx * u,
        py = start[1] + dy * u;
      const h = 1 / 120,
        dist = 14 + (i % 9);
      const ball = { ox: px + nx * dist, oy: py + ny * dist, vx: -2600 * nx, vy: -2600 * ny };
      ball.x = ball.ox + ball.vx * h;
      ball.y = ball.oy + ball.vy * h;
      assert.ok(collide(ball, start, end, type === 'moving flipper' ? 8 : 2, h) > 0);
      assert.ok((ball.x - px) * nx + (ball.y - py) * ny >= 12);
      assert.ok(ball.vx * nx + ball.vy * ny >= 0);
    }
  });
}
test('ball pairs separate and exchange normal velocity', () => {
  const a = { x: 0, y: 0, vx: 100, vy: 0 },
    b = { x: 23, y: 0, vx: -100, vy: 0 };
  ballPair(a, b);
  assert.ok(b.x - a.x >= 24);
  assert.equal(a.vx, -88);
  assert.equal(b.vx, 88);
});
