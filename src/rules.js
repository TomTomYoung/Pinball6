import { CAP, SKILL_LANES } from './table.js';

export function generator(initialSeed) {
  let state = initialSeed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export class Rules {
  constructor(random) {
    this.random = random;
    this.score = 0;
    this.charge = 0;
    this.number = 1;
    this.targets = [true, true, true];
    this.multi = false;
    this.lamps = [false, false];
    this.combo = 0;
    this.bestCombo = 0;
    this.bestShot = { points: 0, detail: '—' };
    this.skill = true;
    this.saveUntil = -1;
  }
  award(points, detail) {
    this.score += points;
    if (points > this.bestShot.points) this.bestShot = { points, detail };
    return { points, detail };
  }
  lane(index, time) {
    if (!this.skill) return null;
    this.skill = false;
    this.saveUntil = time + 8;
    if (index === SKILL_LANES[this.number - 1]) return this.award(10000, 'スキルショット');
    return null;
  }
  coil() {
    if (!this.multi) this.charge = Math.min(CAP, this.charge + 2000);
    return this.award(300, 'コイル');
  }
  target(i) {
    if (!this.targets[i] || this.multi) return null;
    this.targets[i] = false;
    this.charge = Math.min(CAP, this.charge + 5000);
    return this.award(1000, '電極 ' + (i + 1));
  }
  ramp(side, time) {
    if (this.multi) {
      const points = this.lamps[side] ? 2000 : 50000;
      this.lamps[side] = true;
      return this.award(points, points === 50000 ? 'ジャックポット' : 'ランプ完走');
    }
    this.combo =
      this.combo && side !== this.lastSide && time - this.lastTime <= 4 ? this.combo + 1 : 1;
    this.bestCombo = Math.max(this.combo, this.bestCombo);
    this.lastSide = side;
    this.lastTime = time;
    const bonus = Math.min(3, this.combo - 1) * 5000;
    let bank = 0,
      detail;
    if (side === 0) {
      bank = this.charge;
      this.charge = 0;
      detail = '送電 ' + bank.toLocaleString('ja-JP');
    } else if (this.charge > 0 && this.charge < CAP) {
      const win = this.random() < 0.6;
      this.charge = win ? Math.min(CAP, this.charge * 2) : 0;
      detail = win ? '昇圧成功' : '放電　蓄電0';
    } else detail = this.charge === CAP ? '満充電' : '昇圧ランプ';
    return this.award(
      2000 + bank + bonus,
      detail + ' ＋ 基本2,000' + (bonus ? ' ＋ コンボ' + bonus.toLocaleString('ja-JP') : ''),
    );
  }
  get gateOpen() {
    return this.multi ? this.lamps.every(Boolean) : this.targets.every((v) => !v);
  }
  capture() {
    if (!this.gateOpen) return null;
    this.lamps = [false, false];
    this.combo = 0;
    if (this.multi) return this.award(200000, 'スーパージャックポット');
    this.multi = true;
    this.saveUntil = -1;
    return { points: 0, detail: '大放電　3球マルチボール' };
  }
  drain(remaining, time) {
    if (this.multi && remaining <= 1) {
      this.multi = false;
      this.targets.fill(true);
      this.lamps.fill(false);
      this.combo = 0;
    }
    if (remaining > 0) return 'continue';
    this.combo = 0;
    if (time <= this.saveUntil) {
      this.saveUntil = -1;
      return 'save';
    }
    this.charge = 0;
    this.skill = true;
    this.saveUntil = -1;
    if (this.number === 3) return 'over';
    this.number++;
    return 'serve';
  }
}
