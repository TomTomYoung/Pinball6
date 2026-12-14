import { DT, clamp } from './table.js';
import { Renderer } from './render.js';
import { DEFAULT, LAST, simulateShot, shotQuery } from './shots.js';

const fmt = (n) => n.toLocaleString('ja-JP');
const seconds = (ticks) => (ticks * DT).toFixed(3) + ' 秒';
const template = `
  <div class="ts-work">
    <div class="ts-board">
      <div class="ts-bar"><b>打ち返し練習</b><span data-guide></span></div>
      <div class="ts-field">
        <canvas width="800" height="1200" aria-label="練習台の銀球と打球の軌道"></canvas>
      </div>
      <div class="ts-key"><span>今回の軌道</span><span>坂に届く例</span></div>
    </div>
    <div class="ts-panel">
      <div class="ts-options">
        <label>コース<select name="route">
          <option value="combo">右 → 左の連続送電</option>
          <option value="bank">右から左へ送電</option>
          <option value="boost">左から右へ昇圧</option>
        </select></label>
        <label>開始時の蓄電<select name="charge">
          <option value="18000">18,000点</option><option value="200000">200,000点</option>
        </select></label>
      </div>
      <div class="ts-options ts-boost">
        <label>昇圧の結果を固定<select name="boost">
          <option value="hit">成功</option><option value="miss">失敗</option>
        </select></label>
        <span>本番の成功率は60%</span>
      </div>
      <div class="ts-time"><label for="ts-delay">板を下ろしてから打つまで</label><b data-time></b></div>
      <div class="ts-range">
        <button data-step="-1" aria-label="1コマ早く">−</button>
        <input id="ts-delay" name="delay" type="range" min="0" max="${LAST}" step="1" aria-label="打ち返すまでのコマ数">
        <button data-step="1" aria-label="1コマ遅く">＋</button>
      </div>
      <div class="ts-presets">
        <button data-tick="68">0.57秒</button><button data-tick="90">0.75秒</button>
        <button data-tick="100">0.83秒</button><button data-tick="120">1.00秒</button>
      </div>
      <div class="ts-play">
        <button data-replay>軌道を再生</button>
        <button data-strike>自分で打つ</button>
        <select name="speed" aria-label="練習速度"><option value="3">1/3速</option><option value="1">等速</option></select>
      </div>
      <div class="ts-out" role="status">
        <div><b data-hit></b><strong data-score></strong></div>
        <div data-detail></div><div data-coach></div>
      </div>
      <div class="ts-help">1コマは1/120秒。「自分で打つ」で球を転がし、もう一度押して打ち返します。練習は記録に残りません。</div>
      <a data-open hidden>この条件で練習台を開く ↗</a>
    </div>
  </div>`;

function describe(s) {
  const e = s.destination;
  if (e?.type === 'ramp')
    return (e.side ? '右の昇圧' : '左の送電') + (s.combo ? '・2連成功' : '・完走');
  if (s.rolledBack) return '坂の途中で逆走';
  if (e?.type === 'target') return s.targets.map((i) => ['左', '中央', '右'][i]).join('・') + 'の電極';
  if (e?.type === 'serve') return '落球';
  if (e?.type === 'sling') return '反発板';
  if (e?.type === 'coil') return 'コイル';
  return '1秒以内の入賞なし';
}

function drawPath(c, frames, color, dash, cursor) {
  c.beginPath();
  c.strokeStyle = color;
  c.setLineDash(dash);
  c.lineWidth = 6;
  frames.forEach((f, i) => {
    if (i > cursor) return;
    if (i) c.lineTo(f.x, f.y);
    else c.moveTo(f.x, f.y);
  });
  c.stroke();
  c.setLineDash([]);
}

// Shared by the table and the article. All state stays in this instance.
export function mountPractice(root, initial = DEFAULT, { onChange, playUrl } = {}) {
  root.innerHTML = template;
  const get = (selector) => root.querySelector(selector);
  const byName = (name) => get('[name="' + name + '"]');
  const range = byName('delay'), strike = get('[data-strike]'), replay = get('[data-replay]');
  const renderer = new Renderer(get('canvas'));
  const options = { ...initial };
  let shot, example, rolling, mode = '', raf, start, speed, cursor;
  byName('charge').value = options.charge;
  byName('boost').value = options.boost ? 'hit' : 'miss';
  byName('route').value = options.route;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const locked = root.querySelectorAll('select, input, [data-step], [data-tick]');
  function paint() {
    const current = mode === 'roll' ? rolling : shot;
    const index = mode ? cursor : shot.delay;
    const f = current.frames[index];
    const rules = {
      skill: false, targets: [true, true, true], charge: current.before.charge,
      multi: false, lamps: [], gateOpen: false,
    };
    renderer.draw({ rules, practice: true, time: f.time, angles: f.angles, strength: 0, balls: [] },
      { reduce: true, flash: 0, shake: false });
    const c = renderer.c;
    c.save();
    drawPath(c, example.frames.slice(example.delay), '#f4d385bb', [11, 13], Infinity);
    if (mode !== 'roll') {
      const line = current.frames.slice(shot.delay);
      drawPath(c, line, '#6af8eb', [], mode ? index - shot.delay : Infinity);
      if (!mode) {
        const end = line.at(-1);
        c.beginPath();
        c.arc(end.x, end.y, 18, 0, 2 * Math.PI);
        c.strokeStyle = '#7bfff0';
        c.stroke();
      }
    }
    const aim = example.frames[example.delay];
    c.beginPath();
    c.arc(aim.x, aim.y, 21, 0, 2 * Math.PI);
    c.lineWidth = 4;
    c.strokeStyle = '#ffdb72';
    c.stroke();
    c.beginPath();
    c.arc(f.x, f.y, 13, 0, 2 * Math.PI);
    c.fillStyle = '#fafdfb';
    c.fill();
    c.strokeStyle = '#6c9390';
    c.lineWidth = 3;
    c.stroke();
    c.restore();
  }
  function refresh(sync = true) {
    mode = '';
    cancelAnimationFrame(raf);
    locked.forEach((el) => el.disabled = false);
    strike.disabled = false;
    strike.classList.remove('ts-on-time');
    strike.textContent = '自分で打つ';
    replay.textContent = '軌道を再生';
    shot = simulateShot(options);
    const s = shot, combo = options.route === 'combo';
    const e = s.destination;
    const side = s.side ? '右' : '左';
    get('[data-guide]').textContent = side + 'で受けて' + (s.side ? '左へ送電' : '右へ昇圧');
    get('.ts-boost').hidden = options.route === 'bank';
    get('[data-time]').textContent = seconds(s.delay);
    range.value = s.delay;
    range.setAttribute('aria-valuetext', s.delay + 'コマ、' + seconds(s.delay));
    get('[data-step="-1"]').disabled = s.delay === 0;
    get('[data-step="1"]').disabled = s.delay === LAST;
    for (const b of root.querySelectorAll('[data-tick]'))
      b.setAttribute('aria-pressed', String(Number(b.dataset.tick) === s.delay));
    get('[data-hit]').textContent = describe(s);
    get('[data-score]').textContent = '計 ' + fmt(s.rules.score) + '点';
    get('[data-detail]').textContent = (combo ? '右 2,000 ＋ ' : '') + '今回 ' + fmt(s.points)
      + '点　蓄電 ' + fmt(s.before.charge) + ' → ' + fmt(s.rules.charge);
    get('[data-coach]').textContent = s.success
      ? combo ? '右の頂上から' + e.time.toFixed(3) + '秒。' +
        (s.combo ? '4秒以内で連続ボーナス5,000点。' : '4秒を過ぎたため連続ボーナスなし。')
        : e.detail + '点'
      : (s.delay < 100 ? '次は少し待って、球が金色の輪に入る頃に。' :
        '次は少し早く、球が金色の輪に入る頃に。');
    if (!example || example.side !== s.side || example.route !== options.route) {
      example = simulateShot({ ...options, delay: 100 });
      example.route = options.route;
    }
    if (playUrl) {
      get('[data-open]').hidden = false;
      get('[data-open]').href = playUrl + shotQuery(options);
    }
    if (sync) onChange?.(options);
    paint();
  }
  function elapsed() {
    return Math.max(0, Math.round((performance.now() - start) / (1000 * DT * speed)));
  }
  function animate() {
    const last = mode === 'roll' ? LAST : shot.frames.length - 1;
    cursor = Math.min(last, elapsed());
    if (mode === 'roll') {
      get('[data-time]').textContent = seconds(cursor);
      strike.classList.toggle('ts-on-time', cursor >= 98 && cursor <= 109);
    }
    paint();
    if (cursor < last) raf = requestAnimationFrame(animate);
    else if (mode === 'roll') {
      options.delay = LAST;
      refresh();
      get('[data-coach]').textContent = '打つ時間を過ぎました。もう一度「自分で打つ」からどうぞ。';
    } else refresh();
  }
  function run(next, from = 0) {
    cancelAnimationFrame(raf);
    mode = next;
    speed = Number(byName('speed').value);
    start = performance.now() - from * DT * 1000 * speed;
    locked.forEach((el) => el.disabled = true);
    replay.textContent = '停止';
    strike.disabled = mode === 'replay';
    if (mode === 'roll') {
      rolling = simulateShot({ ...options, delay: LAST });
      start = performance.now();
      strike.textContent = '打ち返す';
      strike.focus({ preventScroll: true });
      get('[data-hit]').textContent = '金色の輪が目安';
      get('[data-score]').textContent = '';
      get('[data-detail]').textContent = '球を転がしています。';
      get('[data-coach]').textContent = 'ボタンをもう一度押すか、スペースキーで打ちます。';
    }
    animate();
  }
  function hit() {
    options.delay = Math.min(LAST, elapsed());
    refresh();
    if (!reduced.matches) run('replay', options.delay);
  }
  // Use contact time for the second press, not the release of a long tap.
  let hitByPointer = false;
  strike.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    hitByPointer = mode === 'roll';
    if (hitByPointer) hit();
  };
  strike.onclick = (event) => {
    if (event.detail && hitByPointer) return;
    if (mode === 'roll') hit();
    else if (!mode) run('roll');
  };
  replay.onclick = () => mode ? refresh() : run('replay');
  root.addEventListener('keydown', shortcut);
  function shortcut(event) {
    if (event.code !== 'Space' || event.target !== strike) return;
    event.preventDefault();
    if (!event.repeat) strike.click();
  }
  root.oninput = (event) => {
    if (event.target.name === 'speed') return;
    options.route = byName('route').value;
    options.charge = Number(byName('charge').value);
    options.boost = byName('boost').value === 'hit';
    options.delay = range.valueAsNumber;
    refresh(event.target !== range);
  };
  range.onchange = () => onChange?.(options);
  for (const b of root.querySelectorAll('[data-step], [data-tick]')) {
    b.onclick = () => {
      options.delay = b.dataset.tick ? Number(b.dataset.tick) :
        clamp(options.delay + Number(b.dataset.step), 0, LAST);
      refresh();
    };
  }
  const observer = new ResizeObserver(paint);
  const interrupt = () => { if (mode) refresh(); };
  window.addEventListener('blur', interrupt);
  document.addEventListener('visibilitychange', interrupt);
  refresh();
  observer.observe(renderer.cv);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(raf);
    root.removeEventListener('keydown', shortcut);
    root.oninput = null;
    window.removeEventListener('blur', interrupt);
    document.removeEventListener('visibilitychange', interrupt);
    root.replaceChildren();
  };
}
