import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, playReplay } from '../src/game.js';
import { PaddleInput } from '../src/controls.js';
import { DEFAULT, LAST, simulateShot, readShot, shotQuery } from '../src/shots.js';
import { launchLane, UP, REST } from '../src/table.js';

test('one-tick taps finish a stroke, overlapping taps extend it, held input stays down', () => {
  const game = new Game(5);
  const controls = new PaddleInput(game);
  const advance = (n) => {
    for (let i = 0; i < n; i++) {
      game.step();
      controls.flush();
    }
  };
  controls.send('left', true);
  controls.send('left', false);
  controls.send('right', true);
  advance(6);
  assert.deepEqual(game.angles, [UP, UP]);
  assert.deepEqual(game.held, [false, true]);
  advance(11);
  assert.deepEqual(game.angles, [REST, UP]);
  controls.send('left', true);
  controls.send('left', false);
  advance(2);
  controls.send('left', true);
  advance(8);
  assert.equal(game.held[0], true);
  assert.deepEqual(playReplay(game.replay()).angles, game.angles);
  controls.cancel();
  advance(11);
  assert.deepEqual(game.angles, [REST, REST]);
});

test('lane display matches actual launches at both boundaries and every charge tick', () => {
  for (let t = 0; t <= 120; t++) {
    const g = new Game(123);
    g.input('launch', true);
    for (let i = 0; i < t; i++) g.step();
    const expected = t <= 40 ? 2 : t <= 81 ? 1 : 0;
    assert.equal(launchLane(g.strength), expected);
    g.input('launch', false);
    assert.equal(g.balls[0].lane, expected);
  }
});

test('training parameters round-trip and unrelated URLs do not start practice', () => {
  for (const search of ['', '?practice=other', '?replay', '?delay=1']) assert.equal(readShot(search), null);
  assert.equal(readShot('?practice=boost&delay=500').delay, LAST);
  assert.deepEqual(readShot('?practice=combo&delay=NaN&boost=x&charge=15000'), DEFAULT);
  for (const route of ['bank', 'boost', 'combo']) {
    const options = { route, boost: false, delay: 90, charge: 200000 };
    assert.deepEqual(readShot(shotQuery(options)), options);
  }
});

test('a few frames move the same return from the electrodes to the bank or the drain', () => {
  const shot = (delay) => simulateShot({ ...DEFAULT, delay });
  for (const [delay, index] of [[68, 1], [90, 2]]) {
    const s = shot(delay);
    assert.equal(s.destination.type, 'target');
    assert.equal(s.destination.index, index);
    assert.equal(s.points, 1000);
  }
  const both = shot(71);
  assert.equal(both.targets.length, 2);
  assert.equal(both.points, 2000);
  const late = shot(98);
  assert.ok(late.success && late.destination.time > 4 && !late.combo);
  assert.equal(late.rules.score, 40000);
  const combo = shot(100);
  assert.ok(combo.success && combo.combo && combo.destination.time < 4);
  assert.equal(combo.rules.score, 45000);
  assert.equal(combo.rules.charge, 0);
  assert.deepEqual(shot(90).frames.slice(0, 91), combo.frames.slice(0, 91));
  assert.equal(shot(120).destination.type, 'serve');
});

test('forced outcomes, cap and deposits follow live ramp rules', () => {
  for (const [charge, win, bank, after] of [[18000, 45000, 20000, 36000], [200000, 329000, 202000, 320000]]) {
    for (const boost of [true, false]) {
      const play = (route) => simulateShot({ ...DEFAULT, charge, route, boost });
      assert.equal(play('bank').rules.score, bank);
      assert.equal(play('boost').rules.score, 2000);
      assert.equal(play('boost').rules.charge, boost ? after : 0);
      assert.equal(play('combo').rules.score, boost ? win : 9000);
    }
  }
});

test('all selectable delays return finite frames and nonnegative scores', () => {
  for (const route of ['bank', 'boost', 'combo']) {
    for (let delay = 0; delay <= LAST; delay++) {
      const shot = simulateShot({ ...DEFAULT, route, delay });
      assert.ok(shot.frames.length > delay);
      assert.ok(shot.frames.every((f) => Number.isFinite(f.x + f.y)));
      assert.ok(shot.rules.charge >= 0 && shot.rules.score >= 0);
    }
  }
});
