import { Game } from './game.js';
import { DT, clamp } from './table.js';

// The example starts 320 ticks after the right ramp crest. For a single
// shot, start at the corresponding inlane exit without a previous award.
export const HOLD = 320;
export const LAST = 128;
export const DEFAULT = { route: 'combo', delay: 100, boost: true, charge: 18000 };
const routes = ['combo', 'bank', 'boost'];
export function readShot(search) {
  const p = new URLSearchParams(search);
  const route = p.get('practice');
  if (!routes.includes(route)) return null;
  const delay = p.get('delay');
  return {
    route,
    delay: /^\d{1,3}$/.test(delay) ? clamp(Number(delay), 0, LAST) : DEFAULT.delay,
    boost: p.get('boost') !== 'miss',
    charge: p.get('charge') === '200000' ? 200000 : 18000,
  };
}
export function shotQuery({ route, delay, boost, charge }) {
  return '?' + new URLSearchParams({
    practice: route, delay, boost: boost ? 'hit' : 'miss', charge,
  });
}
const frame = (g, b) => ({
  time: g.time, angles: g.angles, x: b.x, y: b.y,
});
export function simulateShot({ route, delay, boost, charge }) {
  const game = new Game(1);
  const { rules, balls: [ball] } = game;
  const side = route === 'boost' ? 0 : 1;
  const key = side ? 'right' : 'left';
  rules.skill = false;
  rules.charge = charge;
  // Only the practice fixture fixes the outcome of one boost.
  rules.random = () => boost ? 0 : 0.9;
  game.phase = 'playing';
  if (route === 'combo') {
    rules.ramp(1, 0);
    Object.assign(ball, { kind: 'return', side, elapsed: 0 });
  } else {
    game.release(ball, side);
    game.tick = 96;
  }
  game.input(key, true);
  while (game.tick < HOLD) game.step();
  game.input(key, false);
  const before = { score: rules.score, charge: rules.charge };
  const frames = [frame(game, ball)];
  const advance = () => {
    game.step();
    frames.push(frame(game, ball));
  };
  for (let i = 0; i < delay; i++) advance();
  const events = [];
  game.notify = (event) => events.push(event);
  game.input(key, true);
  let destination;
  for (let i = 0; i < 120 && !destination; i++) {
    advance();
    destination = events.find((e) => ['ramp', 'target', 'sling', 'coil', 'serve'].includes(e.type));
  }
  const success = destination?.type === 'ramp' && destination.side === 1 - side;
  return {
    side, delay, frames, before, rules, destination, success,
    targets: events.filter((e) => e.type === 'target').map((e) => e.index),
    combo: success && rules.combo === 2,
    points: rules.score - before.score,
    seconds: delay * DT,
    rolledBack: !success && events.some((e) => e.type === 'entry') && !events.some((e) => e.type === 'ramp'),
  };
}
