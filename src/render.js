import {
  COILS,
  RAMP,
  RAILS,
  RETURN,
  SLINGS,
  TARGETS,
  LANES,
  SKILL_LANES,
  CAP,
  REST,
  flipper,
  returnPoint,
  launchPoint,
  clamp,
} from './table.js';
const W = 800,
  H = 1200,
  brass = '#ebc77d',
  teal = '#73e2d2',
  amber = '#ffad54',
  ivory = '#f9ebc4';
function path(c, pts, stroke, width = 2, fill = null) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function circle(c, x, y, r, fill, stroke, width = 2) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = width;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function label(c, str, x, y, size, color, font = '900', align = 'center') {
  c.font = font + ' ' + size + 'px system-ui,sans-serif';
  c.textAlign = align;
  c.fillStyle = color;
  c.fillText(str, x, y);
}
function screw(c, x, y) {
  circle(c, x, y, 6, '#43574d', '#a99d77');
  path(
    c,
    [
      [x - 3, y + 2],
      [x + 3, y - 2],
    ],
    '#d1c59c',
    1.6,
  );
}
function bolt(c, x, y, scale, color) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  path(
    c,
    [
      [8, -26],
      [-15, 4],
      [-2, 4],
      [-10, 28],
      [18, -7],
      [4, -7],
      [15, -26],
    ],
    null,
    0,
    color,
  );
  c.restore();
}
function rail(c, pts) {
  path(c, pts, '#0a2523', 15);
  path(c, pts, '#898f72', 9);
  path(c, pts, '#e1d1a1', 4);
}
function tower(c, x, y, s) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const col = '#97a483';
  for (const pair of [
    [
      [-36, 0],
      [-13, -120],
      [0, -144],
      [13, -120],
      [36, 0],
    ],
    [
      [-23, -48],
      [22, -80],
      [-15, -108],
    ],
    [
      [23, -48],
      [-22, -80],
      [15, -108],
    ],
    [
      [-31, -12],
      [22, -49],
      [-21, -77],
    ],
    [
      [31, -12],
      [-22, -49],
      [21, -77],
    ],
    [
      [-47, -99],
      [0, -116],
      [47, -99],
      [-47, -99],
    ],
    [
      [-41, -78],
      [0, -91],
      [41, -78],
      [-41, -78],
    ],
  ])
    path(c, pair, col, 2.4);
  c.restore();
}
function background() {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const grad = c.createLinearGradient(0, 0, 800, 1100);
  grad.addColorStop(0, '#2d5850');
  grad.addColorStop(0.52, '#16463f');
  grad.addColorStop(1, '#112f2c');
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 9)
    for (let x = (y % 2) * 4; x < W; x += 9) {
      c.fillStyle = (x + y) % 3 ? '#b0c39b15' : '#07181330';
      c.fillRect(x, y, 2, 2);
    }
  c.strokeStyle = '#90ac8727';
  c.lineWidth = 1;
  for (let x = -1000; x < 1100; x += 48)
    path(
      c,
      [
        [x, 0],
        [x + 950, 1200],
      ],
      '#90ac8720',
      1,
    );
  // Engraved sunburst, mountain silhouettes and transmission pylons on the playfield.
  c.save();
  c.beginPath();
  c.rect(113, 535, 500, 403);
  c.clip();
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    path(
      c,
      [
        [371 + Math.cos(a) * 110, 676 + Math.sin(a) * 110],
        [371 + Math.cos(a) * 370, 676 + Math.sin(a) * 370],
      ],
      '#e8cf872b',
      i % 2 ? 1 : 3,
    );
  }
  for (const r of [112, 119, 144, 148]) circle(c, 365, 675, r, null, '#dbce9328', 2);
  path(
    c,
    [
      [70, 825],
      [180, 743],
      [216, 766],
      [300, 672],
      [322, 709],
      [351, 676],
      [415, 747],
      [475, 678],
      [516, 723],
      [548, 697],
      [640, 784],
      [676, 862],
      [70, 862],
    ],
    '#8c9c72',
    3,
    '#34584a',
  );
  path(
    c,
    [
      [70, 836],
      [173, 784],
      [200, 799],
      [270, 742],
      [306, 764],
      [357, 710],
      [395, 769],
      [425, 747],
      [496, 800],
      [543, 761],
      [630, 805],
      [670, 940],
      [70, 940],
    ],
    '#738762',
    2,
    '#1b423b',
  );
  tower(c, 222, 839, 0.58);
  tower(c, 518, 859, 0.82);
  for (const y of [767, 776, 784]) {
    c.beginPath();
    c.moveTo(91, y - 7);
    c.quadraticCurveTo(159, y + 30, 209, y + 5);
    c.quadraticCurveTo(361, y + 82, 489, y + 14);
    c.quadraticCurveTo(574, y + 44, 643, y + 11);
    c.strokeStyle = '#96a384';
    c.lineWidth = 1.5;
    c.stroke();
  }
  c.restore();
  c.save();
  c.translate(365, 664);
  c.rotate(-0.105);
  for (let i = 0; i < 3; i++) {
    path(
      c,
      [
        [-159, 9 + i * 9],
        [-109, 9 + i * 9],
      ],
      '#ceb374',
      3,
    );
    path(
      c,
      [
        [110, 9 + i * 9],
        [159, 9 + i * 9],
      ],
      '#ceb374',
      3,
    );
  }
  label(c, 'THUNDER', 2, 1, 65, '#102c28', 'italic 1000');
  label(c, 'THUNDER', 0, -4, 65, '#e1d2a6', 'italic 1000');
  label(c, 'S T A T I O N', 0, 32, 27, '#e6ba77', '800');
  c.restore();
  for (const x of [0, 714]) {
    c.fillStyle = '#152e2a';
    c.fillRect(x, 0, x ? 86 : 42, H);
    for (let y = 0; y < H; y += 24)
      path(
        c,
        [
          [x + 2, y],
          [x + 27, y + 15],
        ],
        '#bfae742a',
        5,
      );
  }
  // Launch rail follows the curve the launched ball travels.
  const shooter = Array.from({ length: 61 }, (_, i) => launchPoint(1, i / 60));
  path(c, shooter, '#0c2724', 43);
  path(c, shooter, '#b6ad83', 38);
  path(c, shooter, '#24443c', 32);
  for (const x of LANES) {
    path(
      c,
      [
        [x, 113],
        [x, 174],
      ],
      '#ccb97a52',
      2,
    );
  }
  for (const points of RAILS) rail(c, points);
  for (const side of [0, 1]) {
    const r = RAMP[side],
      color = side ? amber : teal;
    const ret = Array.from({ length: 45 }, (_, i) => returnPoint(side, i / 44));
    path(c, ret, '#0b2724', 32);
    path(c, ret, '#97977b', 26);
    path(c, ret, '#29483d', 21);
    c.setLineDash([5, 13]);
    path(c, ret, color, 2);
    c.setLineDash([]);
    c.lineCap = 'butt';
    const pts = [
      [r.x, 565],
      [r.x + r.side * 29, 425],
    ];
    path(c, pts, '#102d29', r.w + 9);
    path(c, pts, color, r.w + 1);
    path(c, pts, '#284d43', r.w - 6);
    c.lineCap = 'round';
    for (let j = 0; j < 4; j++) {
      const t = j / 5 + 0.12,
        x = r.x + r.side * 29 * t,
        y = 565 - 140 * t;
      path(
        c,
        [
          [x - 12, y + 5],
          [x, y - 2],
          [x + 12, y + 5],
        ],
        color,
        3,
      );
    }
    const tri = SLINGS[side];
    path(c, tri, '#c0c1a0', 10, '#203e37');
    path(c, tri, '#4b6554', 4);
    const sign = side ? -1 : 1,
      x = side ? 571 : 159;
    for (let k = 0; k < 4; k++)
      path(
        c,
        [
          [x, 837 + k * 11],
          [x + sign * (9 + k * 3), 851 + k * 11],
        ],
        '#d4af6e',
        4,
      );
    for (const p of tri.slice(0, 3)) screw(c, ...p);
    for (let i = 0; i < 3; i++) {
      const x = side ? 480 : 250,
        y = 903 + i * 19;
      path(
        c,
        [
          [x - 12, y + 4],
          [x, y - 4],
          [x + 12, y + 4],
        ],
        '#b4a26788',
        3,
      );
    }
  }
  for (const [x, y] of COILS) {
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      path(
        c,
        [
          [x + 39 * Math.cos(a), y + 39 * Math.sin(a)],
          [x + 51 * Math.cos(a), y + 51 * Math.sin(a)],
        ],
        '#c5b17c',
        2,
      );
    }
  }

  for (let i = 0; i < 2; i++) {
    const x = i ? 599 : 132;
    label(c, i ? '昇 圧' : '送 電', x, 600, 22, i ? amber : teal);
  }
  for (const x of [24, 777]) for (const y of [27, 342, 713, 1173]) screw(c, x, y);
  path(
    c,
    [
      [8, 1144],
      [185, 1144],
      [204, 1160],
      [526, 1160],
      [544, 1144],
      [704, 1144],
    ],
    '#aea16f',
    2,
  );
  for (let i = 0; i < 9; i++) {
    path(
      c,
      [
        [269 + i * 24, 1172],
        [279 + i * 24, 1182],
      ],
      '#d3ad64',
      6,
    );
  }
  return cv;
}
export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.bg = background();
    this.fx = [];
  }
  hit(e) {
    this.fx.push(e);
    if (this.fx.length > 80) this.fx.shift();
  }
  draw(g, settings) {
    const c = this.c,
      cv = this.cv,
      r = g.rules,
      now = g.time;
    const box = cv.getBoundingClientRect(),
      dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(box.width * dpr)),
      h = Math.max(1, Math.round(box.height * dpr));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    c.setTransform(w / W, 0, 0, h / H, 0, 0);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.save();
    this.fx = this.fx.filter((e) => now - e.time < 0.85);
    const shake = this.fx.findLast((e) => ['nudge', 'super'].includes(e.type));
    if (shake && settings.shake && !settings.reduce) {
      const t = now - shake.time;
      c.translate(Math.sin(t * 87) * 3 * Math.max(0, 1 - 6 * t), 0);
    }
    c.drawImage(this.bg, 0, 0);
    for (let i = 0; i < 3; i++) {
      const lit = r.skill && SKILL_LANES[r.number - 1] === i,
        x = LANES[i];
      circle(c, x, 170, 17, lit ? '#ffd16a' : '#334e41', lit ? '#fff1bd' : '#97a182', 3);
      label(c, String(i + 1), x, 176, 16, lit ? '#3b3b26' : '#c5cbb2');
      const [cx, cy] = COILS[i],
        hot = this.fx.some((e) => e.type === 'coil' && e.index === i && now - e.time < 0.13);
      circle(c, cx + 2, cy + 6, 42, '#092724');
      circle(c, cx, cy, 41, '#8f643b', '#dec894', 3);
      circle(c, cx, cy, 35, '#ddad65', '#513a27', 3);
      circle(c, cx, cy, 30, hot && settings.flash ? '#fff3bc' : '#eec980', '#ffdf9b', 3);
      circle(c, cx, cy, 24, null, '#9c7143', 1.5);
      bolt(c, cx, cy, 0.62, '#504732');
    }
    circle(
      c,
      365,
      445,
      28,
      r.gateOpen ? '#0c201e' : '#344d40',
      r.gateOpen ? '#ffdc74' : '#b5a77a',
      5,
    );
    if (r.gateOpen) {
      circle(c, 365, 445, 34 + 2 * Math.sin(now * 8), null, brass, 3);
      bolt(c, 365, 445, 0.6, brass);
    } else label(c, '◆', 365, 452, 20, '#a29472');
    const objective = r.gateOpen
      ? r.multi
        ? '中央  200,000'
        : '中央へ  ▶  大放電'
      : r.multi
        ? '左右のランプを狙う'
        : '電極を3枚倒す';
    if (!g.practice) label(c, objective, 365, 565, 17, r.gateOpen ? '#ffe499' : '#d3bf85');
    if (!g.practice) (r.multi ? r.lamps : r.targets.map((v) => !v)).forEach((lit, i, arr) => {
      circle(
        c,
        365 + (i - (arr.length - 1) / 2) * 22,
        582,
        5,
        lit ? brass : '#375144',
        '#bcac76',
        1.5,
      );
    });
    TARGETS.forEach(([x, y], i) => {
      c.fillStyle = '#0f2925';
      c.fillRect(x - 23, y - 8, 46, 19);
      if (r.targets[i]) {
        c.fillStyle = '#efbc6f';
        c.fillRect(x - 21, y - 10, 42, 14);
        c.fillStyle = '#91663e';
        c.fillRect(x - 21, y + 4, 42, 6);
        for (let j = 0; j < 3; j++)
          path(
            c,
            [
              [x - 16 + j * 12, y + 2],
              [x - 10 + j * 12, y - 8],
            ],
            '#81643e',
            3,
          );
      }
    });
    for (let i = 0; i < 2; i++) {
      const [x, y, tx, ty] = flipper(i, g.angles[i]);
      path(
        c,
        [
          [x, y + 4],
          [tx, ty + 4],
        ],
        '#0b2724',
        25,
      );
      path(
        c,
        [
          [x, y],
          [tx, ty],
        ],
        '#9e693b',
        22,
      );
      path(
        c,
        [
          [x, y - 1],
          [tx, ty - 1],
        ],
        '#f2c77b',
        16,
      );
      path(
        c,
        [
          [x, y - 3],
          [tx, ty - 3],
        ],
        '#ffe1a0',
        5,
      );
      circle(c, x, y, 14, '#ae8654', '#f2d296', 2);
      circle(c, x, y, 6, '#354b41');
      const rx = i ? 599 : 132,
        caption = r.multi
          ? r.lamps[i]
            ? '✓  達成'
            : '50,000'
          : i
            ? r.charge === CAP
              ? '満充電'
              : '60% ・ ' + Math.min(CAP, r.charge * 2).toLocaleString()
            : r.charge.toLocaleString();
      label(c, caption, rx, 621, 16, i ? amber : teal);
    }
    const save = r.saveUntil - now;
    if (save >= 0) label(c, 'BALL SAVE  ' + Math.ceil(save), 365, 1126, 16, teal);
    for (let j = 0; j < 9; j++) {
      const y = 1102 + j * 6 + g.strength * 20;
      path(
        c,
        [
          [751, y],
          [776, y + 4],
        ],
        brass,
        3,
      );
    }
    for (const e of this.fx) {
      const t = now - e.time,
        large = ['super', 'multi', 'ramp', 'skill', 'save', 'tilt'].includes(e.type);
      if (
        settings.flash &&
        ['coil', 'target', 'strike', 'sling', 'super', 'ramp'].includes(e.type) &&
        t < 0.3
      ) {
        c.globalAlpha = (1 - t / 0.3) * settings.flash;
        circle(c, e.x, e.y, 12 + t * 175, null, e.type === 'ramp' && e.side ? amber : ivory, 3);
        c.globalAlpha = 1;
      }
      if (e.type === 'coil' && settings.flash && t < 0.3) {
        const u = t / 0.3,
          x = e.x + (365 - e.x) * u,
          y = e.y + (215 - e.y) * u;
        c.globalAlpha = (1 - u) * settings.flash;
        circle(c, x, y, 5, brass);
        c.globalAlpha = 1;
      }
      if (e.type === 'super' && settings.flash) {
        c.globalAlpha = (1 - t / 0.85) * settings.flash;
        const perimeter = 2 * (653 + 1081);
        c.strokeStyle = brass;
        c.lineWidth = 6;
        c.setLineDash([160, perimeter - 160]);
        c.lineDashOffset = (-perimeter * t) / 0.8;
        c.strokeRect(44, 49, 653, 1081);
        c.setLineDash([]);
        c.lineDashOffset = 0;
        c.globalAlpha = 1;
      }
      if (large && e.detail && t < (e.type === 'ramp' ? 0.6 : 0.8)) {
        c.globalAlpha = Math.min(1, (0.8 - t) * 5);
        label(c, e.detail.split(' ＋ ')[0], 365, 351 - t * 15, 25, '#fff1bf');
        if (e.points) label(c, '+' + e.points.toLocaleString(), 365, 375 - t * 15, 20, brass);
        c.globalAlpha = 1;
      }
    }
    for (const b of g.balls) {
      if (b.kind === 'queued') continue;
      if (!settings.reduce && Math.hypot(b.vx, b.vy) > 820 && b.trail.length > 2) {
        path(c, b.trail, '#d6f4e449', 9);
      }
      const grad = c.createRadialGradient(b.x - 4, b.y - 6, 0.5, b.x, b.y, 13);
      grad.addColorStop(0, '#fff');
      grad.addColorStop(0.32, '#e5f1ea');
      grad.addColorStop(0.55, '#aabdb7');
      grad.addColorStop(0.7, '#516962');
      grad.addColorStop(0.91, '#91aaa0');
      grad.addColorStop(1, '#f9f7df');
      circle(c, b.x + 2, b.y + 4, 12, '#0d231c9c');
      circle(c, b.x, b.y, 12, grad, '#f0f4db', 1.3);
    }
    c.restore();
  }
}
