export const VERSION = '1.0.0';
export const DT = 1 / 120;
export const R = 12;
export const G = 1180;
export const CAP = 320000;
export const COILS = [
  [300, 285],
  [440, 285],
  [370, 390],
];
export const TARGETS = [
  [315, 510],
  [365, 505],
  [415, 510],
];
export const LEGS = [
  [225, 1035],
  [505, 1035],
];
export const UPSTROKE = 0.045;
export const SKILL_LANES = [1, 2, 0];
export const launchLane = (power) => power < 0.34 ? 2 : power < 0.68 ? 1 : 0;
export const LANES = [270, 365, 460];
export const RAMP = [
  { x: 155, w: 76, side: -1 },
  { x: 580, w: 64, side: 1 },
];
export const RAMP_WALLS = RAMP.flatMap((r) =>
  [-1, 1].map((edge) => [r.x + (edge * r.w) / 2, 565, r.x + r.side * 29 + (edge * r.w) / 2, 425]),
);
export const RETURN = [
  [126, 922],
  [604, 922],
];
// Closed side rails stop at the drain line. Each inner rail splits the outlane from its inlane.
export const RAILS = [
  [
    [52, 1175],
    [52, 275],
    [68, 169],
    [122, 98],
    [205, 65],
    [509, 65],
    [616, 94],
    [669, 145],
    [690, 242],
    [685, 1175],
  ],
  [
    [98, 800],
    [98, 930],
    [128, 966],
    [219, 1034],
  ],
  [
    [632, 800],
    [632, 930],
    [602, 966],
    [511, 1034],
  ],
  [
    [239, 115],
    [239, 160],
  ],
  [
    [320, 113],
    [320, 160],
  ],
  [
    [413, 113],
    [413, 160],
  ],
  [
    [498, 115],
    [498, 160],
  ],
];
export const SLINGS = [
  [
    [145, 790],
    [208, 921],
    [151, 889],
    [145, 790],
  ],
  [
    [585, 790],
    [522, 921],
    [579, 889],
    [585, 790],
  ],
];
export function flipper(i, angle) {
  const [x, y] = LEGS[i],
    direction = i ? -1 : 1;
  return [x, y, x + direction * 122 * Math.cos(angle), y + 122 * Math.sin(angle)];
}
export const REST = (26 * Math.PI) / 180,
  UP = (-28 * Math.PI) / 180;
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const mix = (a, b, t) => a + (b - a) * t;
export function cubic(p0, p1, p2, p3, t) {
  const s = 1 - t;
  return [0, 1].map(
    (i) => s * s * s * p0[i] + 3 * s * s * t * p1[i] + 3 * s * t * t * p2[i] + t * t * t * p3[i],
  );
}
export function launchPoint(lane, t) {
  if (t < 0.6) return [764, mix(1075, 183, t / 0.6)];
  return cubic([764, 183], [764, -24], [LANES[lane], 14], [LANES[lane], 182], (t - 0.6) / 0.4);
}
export function returnPoint(i, t) {
  const x = RAMP[i].x,
    dir = RAMP[i].side;
  return cubic([x + dir * 29, 425], [x + dir * 95, 320], [x + dir * 65, 790], RETURN[i], t);
}
