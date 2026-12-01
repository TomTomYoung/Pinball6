import { clamp, mix, R } from './table.js';

export function nearest(x, y, ax, ay, bx, by) {
  const dx = bx - ax,
    dy = by - ay;
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return [ax + t * dx, ay + t * dy, t];
}
// Conservative advancement of a disk against a capsule with linearly moving endpoints.
export function collide(b, start, end, width, h, bounce = 0.62, kick = 0, grip = 0) {
  const maxMove = Math.max(
    Math.hypot(end[0] - start[0], end[1] - start[1]),
    Math.hypot(end[2] - start[2], end[3] - start[3]),
  );
  const dx = b.x - b.ox,
    dy = b.y - b.oy;
  const reach = R + width;
  if (
    b.x < Math.min(start[0], start[2], end[0], end[2]) - reach - Math.abs(dx) ||
    b.x > Math.max(start[0], start[2], end[0], end[2]) + reach + Math.abs(dx) ||
    b.y < Math.min(start[1], start[3], end[1], end[3]) - reach - Math.abs(dy) ||
    b.y > Math.max(start[1], start[3], end[1], end[3]) + reach + Math.abs(dy)
  )
    return 0;
  const bound = Math.hypot(dx, dy) + maxMove;
  let t = 0;
  for (let pass = 0; pass < 18 && t <= 1; pass++) {
    const x = mix(b.ox, b.x, t),
      y = mix(b.oy, b.y, t);
    const seg = start === end ? end : start.map((n, i) => mix(n, end[i], t));
    const [px, py, u] = nearest(x, y, ...seg);
    const dist = Math.hypot(x - px, y - py);
    if (dist > reach + 0.01) {
      if (!bound) return 0;
      t += (dist - reach) / bound;
      continue;
    }
    const nx = dist ? (x - px) / dist : 0,
      ny = dist ? (y - py) / dist : -1;
    const sx = mix(end[0] - start[0], end[2] - start[2], u) / h;
    const sy = mix(end[1] - start[1], end[3] - start[3], u) / h;
    const vn = (b.vx - sx) * nx + (b.vy - sy) * ny;
    if (vn >= 0 && dist >= reach - 0.02) return 0;
    if (vn < 0) {
      const impulse = Math.max(-vn * (Math.abs(vn) < 45 ? 1 : 1 + bounce), kick - vn);
      const tangent = (b.vx - sx) * -ny + (b.vy - sy) * nx;
      // The rubber near the tip grips the ball during an upward stroke.
      const drag = grip * clamp((u - 0.56) / 0.14, 0, 1) * tangent;
      b.vx += nx * impulse + ny * drag;
      b.vy += ny * impulse - nx * drag;
    }
    const rest = (1 - t) * h;
    b.x = px + nx * (reach + 0.015) + b.vx * rest;
    b.y = py + ny * (reach + 0.015) + b.vy * rest;
    return Math.max(0.001, -vn);
  }
  return 0;
}
export function ballPair(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d = Math.hypot(dx, dy);
  if (d >= 2 * R) return;
  const nx = d ? dx / d : 1,
    ny = d ? dy / d : 0;
  const correction = (2 * R - d + 0.01) / 2;
  a.x -= nx * correction;
  a.y -= ny * correction;
  b.x += nx * correction;
  b.y += ny * correction;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel >= 0) return;
  const impulse = -rel * 0.94;
  a.vx -= nx * impulse;
  a.vy -= ny * impulse;
  b.vx += nx * impulse;
  b.vy += ny * impulse;
}
