import { Game } from './game.js';
import { mountPractice } from './practice.js';
import { readShot, shotQuery } from './shots.js';
import { PaddleInput } from './controls.js';
import { DT, CAP, SKILL_LANES, launchLane, clamp } from './table.js';
import { Renderer } from './render.js';
import { Sound } from './audio.js';
const $ = (id) => document.getElementById(id);
const get = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('pinball6.v1.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const set = (key, value) => {
  try {
    localStorage.setItem('pinball6.v1.' + key, JSON.stringify(value));
  } catch {
    /* Keep this session playable. */
  }
};
const saved = get('settings', {}),
  settings = {
    volume: 0.35,
    shake: true,
    flash: 0.8,
    reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
for (const key of Object.keys(settings))
  if (typeof saved?.[key] === typeof settings[key]) settings[key] = saved[key];
let ranks = get('ranks', []);
ranks = Array.isArray(ranks)
  ? ranks
      .filter(Number.isSafeInteger)
      .sort((a, b) => b - a)
      .slice(0, 10)
  : [];
const sound = new Sound(),
  renderer = new Renderer($('table'));
sound.volume = settings.volume;
let g,
  controls,
  acc = 0,
  last = 0,
  dirty = '',
  finished = false,
  previousBest = 0,
  panel = '';
const pointers = new Map(),
  keys = new Set(),
  modal = $('modal');
function format(n) {
  return n.toLocaleString('ja-JP');
}
function newGame() {
  previousBest = ranks[0] ?? 0;
  finished = false;
  acc = 0;
  last = 0;
  dirty = '';
  renderer.fx = [];
  g = new Game(crypto.getRandomValues(new Uint32Array(1))[0], (event) => {
    sound.hit(event);
    renderer.hit(event);
  });
  controls = new PaddleInput(g);
  update();
}
function freeze() {
  if (!g.paused) {
    controls.cancel();
    g.paused = true;
  }
  pointers.clear();
  keys.clear();
  document.querySelectorAll('.on').forEach((el) => el.classList.remove('on'));
  acc = 0;
  last = 0;
  sound.pause();
}
function openPanel(type, title, body, actions) {
  freeze();
  panel = type;
  $('modal-title').textContent = title;
  $('modal-body').replaceChildren();
  if (typeof body === 'string') $('modal-body').innerHTML = body;
  else $('modal-body').append(body);
  $('modal-actions').replaceChildren();
  for (const [name, cb] of actions) {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = cb;
    $('modal-actions').append(b);
  }
  if (!modal.open) modal.showModal();
  $('modal-actions').firstElementChild?.focus();
}
function closePanel() {
  if (modal.open) modal.close();
  document.activeElement?.blur();
  panel = '';
  g.paused = false;
  last = 0;
  acc = 0;
  sound.enable();
  update();
}
function pause() {
  if (panel === 'pause') {
    closePanel();
    return;
  }
  if (panel || g.phase === 'over') return;
  openPanel('pause', '一時停止', '<p>球と時計を停止しています。</p>', [
    ['再開', closePanel],
    ['設定', () => preferences(pauseMenu)],
  ]);
}
function pauseMenu() {
  panel = '';
  pause();
}
function preferences(back = closePanel) {
  openPanel(
    'settings',
    '設定',
    '<label>音量 <input id="vol" type="range" min="0" max="100" aria-label="音量"></label><label>発光強度 <input id="light" type="range" min="0" max="100" aria-label="発光強度"></label><label>台の揺れ <input type="checkbox" id="shake"></label><label>動きを軽減 <input type="checkbox" id="reduce"></label>',
    [['戻る', back]],
  );
  for (const [id, key] of [
    ['vol', 'volume'],
    ['light', 'flash'],
    ['shake', 'shake'],
    ['reduce', 'reduce'],
  ]) {
    const el = $(id),
      check = el.type === 'checkbox';
    if (check) el.checked = settings[key];
    else el.value = Math.round(settings[key] * 100);
    el.oninput = () => {
      settings[key] = check ? el.checked : el.valueAsNumber / 100;
      sound.volume = settings.volume;
      set('settings', settings);
    };
  }
}
function records() {
  openPanel(
    'records',
    '自己ベスト',
    ranks.length
      ? '<ol>' + ranks.map((s) => '<li>' + format(s) + ' 点</li>').join('') + '</ol>'
      : '<p>3球を打ち終えると、ここに記録が残ります。</p>',
    [['戻る', closePanel]],
  );
}
function title() {
  openPanel(
    'title',
    '雷鳴発電所',
    '<p>コイルを叩いて蓄電し、左ランプで得点を確定します。右ランプなら60%で蓄電が倍増します。</p>',
    [['ゲーム開始', restart]],
  );
}
function restart() {
  closePanel();
  newGame();
}
function result() {
  finished = true;
  const r = g.rules;
  ranks = [...ranks, r.score].sort((a, b) => b - a).slice(0, 10);
  set('ranks', ranks);
  const delta = r.score - previousBest;
  openPanel(
    'result',
    'ゲーム終了',
    '<div class="result">' +
      format(r.score) +
      '</div><dl><dt>前回までの自己ベストとの差</dt><dd>' +
      (delta >= 0 ? '+' : '') +
      format(delta) +
      '</dd><dt>最高の一打</dt><dd>' +
      format(r.bestShot.points) +
      '点　' +
      r.bestShot.detail +
      '</dd><dt>最大連続ランプ</dt><dd>' +
      r.bestCombo +
      '連</dd></dl>',
    [
      ['同じ台でもう一度', restart],
      ['終了', title],
    ],
  );
}
const laneNames = ['左', '中央', '右'];
function update() {
  const r = g.rules,
    ready = g.phase === 'ready';
  const signature = [
    r.score,
    r.charge,
    r.number,
    +r.multi,
    ...r.targets,
    ...r.lamps,
    g.phase,
    ranks[0],
  ].join();
  if (dirty !== signature) {
    dirty = signature;
    $('score').textContent = String(r.score).padStart(7, '0');
    $('mini-score').textContent = format(r.score);
    $('pot').textContent = format(r.charge);
    $('mini-pot').textContent = '蓄電 ' + format(r.charge);
    $('potbar').style.width = (r.charge / CAP) * 100 + '%';
    $('ball').textContent = 'BALL 0' + r.number + ' / 03';
    $('mini-ball').textContent = 'BALL ' + r.number + '/3';
    $('best').textContent = ranks.length ? format(ranks[0]) : '—';
    $('goal').textContent = ready
      ? '点灯レーンを狙う'
      : r.gateOpen
        ? '中央の発電機へ'
        : r.multi
          ? '左右のランプを通す'
          : '電極を3枚倒す';
    const lane = laneNames[SKILL_LANES[r.number - 1]];
    $('tip').textContent = ready
      ? lane + 'が点灯中。長押しで右、中央、左の順に変わります。狙ったレーンで離すと1万点。'
      : r.gateOpen
        ? r.multi
          ? '中央への一打で200,000点。'
          : '中央へ打ち込むと3球同時の大放電が始まります。'
        : r.multi
          ? '初回完走は片側につき50,000点。'
          : '中央の横一列が電極です。蓄電は左ランプで得点になります。';
    $('electrodes').replaceChildren(
      ...(r.multi ? r.lamps : r.targets.map((v) => !v)).map((lit) => {
        const el = document.createElement('i');
        if (lit) el.className = 'lit';
        return el;
      }),
    );
    const launch = document.querySelector('.launch');
    launch.disabled = !ready;
    launch.style.setProperty('--zone', [68, 34, 0][SKILL_LANES[r.number - 1]] + '%');

  }
  const launch = document.querySelector('.launch');
  const target = SKILL_LANES[r.number - 1];
  const lane = launchLane(g.strength);
  const charging = g.chargeStart !== null;
  const matched = charging && lane === target;
  const rescue = Math.ceil(r.saveUntil - g.time);
  const combo = r.combo ? Math.max(0, 4 - (g.time - r.lastTime)) : 0;
  const text = ready
    ? charging ? laneNames[lane] + 'レーン' : '長押しで発射'
    : r.multi ? '大放電' : rescue > 0 ? '救済 ' + rescue + '秒' : '通電中';
  const tip = ready
    ? matched ? '今、離す！' : '狙い ・ ' + laneNames[target]
    : r.gateOpen ? '中央へ' : r.multi ? '左右の坂へ' :
      combo ? (r.lastSide ? '左へ ' : '右へ ') + combo.toFixed(1) + '秒' :
      r.charge ? '左で送電' : '電極 あと' + r.targets.filter(Boolean).length + '枚';
  if ($('launch-label').textContent !== text) $('launch-label').textContent = text;
  if ($('launch-tip').textContent !== tip) $('launch-tip').textContent = tip;
  launch.classList.toggle('matched', matched);
  launch.style.setProperty('--power', g.strength * 100 + '%');
}
const mapping = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyA: 'nudgeL',
  KeyD: 'nudgeR',
  Space: 'launch',
};
function active(k) {
  return keys.has(k) || [...pointers.values()].includes(k);
}
function press(k, change) {
  const before = active(k);
  change();
  const after = active(k);
  if (after !== before) {
    controls.send(k, after);
    document.querySelector('[data-key="' + k + '"]')?.classList.toggle('on', after);
  }
}
let disposePractice;
function practiceLink(options) {
  const url = new URL(location.href);
  for (const key of ['practice', 'delay', 'boost', 'charge']) url.searchParams.delete(key);
  if (options) {
    for (const [key, value] of new URLSearchParams(shotQuery(options))) url.searchParams.set(key, value);
  }
  window.history.replaceState(null, '', url);
}
function togglePractice() {
  if (panel && panel !== 'practice') return;
  const entering = !disposePractice;
  $('game').hidden = $('settings').hidden = $('pause').hidden = entering;
  $('training').hidden = !entering;
  $('practice').textContent = entering ? '本番に戻る' : '練習';
  $('practice').setAttribute('aria-label', entering ? '本番に戻る' : '打ち返し練習');
  window.scrollTo(0, 0);
  if (entering) {
    freeze();
    panel = 'practice';
    disposePractice = mountPractice($('training'), readShot(location.search) ?? undefined, {
      onChange: practiceLink,
    });
  } else {
    disposePractice();
    disposePractice = null;
    practiceLink(null);
    panel = '';
    if (g.phase === 'playing') pause();
    else closePanel();
  }
}
$('practice').onclick = togglePractice;
window.addEventListener('keydown', (e) => {
  if (panel === 'practice' && e.code === 'Escape') {
    e.preventDefault();
    if (!e.repeat) togglePractice();
    return;
  }
  if (e.code === 'Escape' && !panel) {
    e.preventDefault();
    pause();
    return;
  }
  if (panel || !mapping[e.code] || e.target instanceof HTMLInputElement) return;
  if (e.code === 'Space' && e.target instanceof HTMLButtonElement && !e.target.dataset.key) return;
  e.preventDefault();
  if (e.repeat) return;
  sound.enable();
  const k = mapping[e.code];
  press(k, () => keys.add(k));
});
window.addEventListener('keyup', (e) => {
  const k = mapping[e.code];
  if (!k || !keys.has(k)) return;
  e.preventDefault();
  press(k, () => keys.delete(k));
});
document.querySelectorAll('[data-key]').forEach((btn) => {
  const k = btn.dataset.key;
  btn.onpointerdown = (e) => {
    if (panel || btn.disabled || e.button !== 0) return;
    e.preventDefault();
    sound.enable();
    btn.setPointerCapture(e.pointerId);
    press(k, () => pointers.set(e.pointerId, k));
  };
  const end = (e) => {
    if (pointers.has(e.pointerId)) press(k, () => pointers.delete(e.pointerId));
  };
  btn.onpointerup = end;
  btn.onlostpointercapture = end;
  btn.onpointercancel = (e) => {
    if (k === 'launch') g.cancelCharge();
    end(e);
  };
  btn.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const box = btn.getBoundingClientRect();
    if (
      e.clientX < box.left ||
      e.clientX > box.right ||
      e.clientY < box.top ||
      e.clientY > box.bottom
    ) {
      if (k === 'launch') g.cancelCharge();
      end(e);
    }
  };
  btn.onclick = (e) => {
    if (e.detail === 0 && !panel && !btn.disabled) {
      sound.enable();
      if (active(k)) return;
      controls.send(k, true);
      controls.send(k, false);
    }
  };
});
$('settings').onclick = () => preferences();
$('records').onclick = records;
$('pause').onclick = pause;
modal.addEventListener('cancel', (e) => {
  e.preventDefault();
  if (['pause', 'records', 'settings'].includes(panel))
    $('modal-actions').firstElementChild.click();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !panel) pause();
});
window.addEventListener('blur', () => {
  if (!panel) pause();
});
function frame(stamp) {
  if (last && !g.paused) {
    acc += clamp((stamp - last) / 1000, 0, 0.1);
    while (acc + 1e-10 >= DT) {
      g.step();
      controls.flush();
      acc -= DT;
    }
  }
  last = stamp;
  if (panel !== 'practice') {
    update();
    renderer.draw(g, settings);
  }
  if (g.phase === 'over' && !finished) result();
  requestAnimationFrame(frame);
}
newGame();
if (readShot(location.search)) togglePractice();
if (new URLSearchParams(location.search).has('replay'))
  window.exportPinballReplay = () => g.replay();
requestAnimationFrame(frame);
