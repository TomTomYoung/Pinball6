const notes = {
  flip: [115],
  strike: [85, 168],
  launch: [147, 220, 330],
  coil: [330],
  sling: [150, 100],
  target: [380, 570],
  entry: [262, 330, 392],
  ramp: [392, 494, 587],
  multi: [147, 196, 294, 392],
  super: [98, 392, 494, 587, 784],
  eject: [165, 330],
  skill: [523, 659, 784],
  save: [262, 392],
  over: [330, 262, 196],
  tilt: [125, 95],
  serve: [220, 330],
};
export class Sound {
  constructor() {
    this.volume = 0.35;
  }
  enable() {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.7;
        const limiter = this.ctx.createDynamicsCompressor();
        this.master.connect(limiter);
        limiter.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      /* Silent play is supported. */
    }
  }
  pause() {
    if (this.ctx?.state === 'running') this.ctx.suspend().catch(() => {});
  }
  hit(e) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.volume) return;
    let seq = notes[e.type];
    if (!seq) return;
    if (e.type === 'coil') seq = [[330, 415, 494][e.index]];
    if (e.type === 'ramp' && e.detail.startsWith('放電')) seq = [293, 174, 98];
    const sharp = ['flip', 'strike', 'sling', 'coil'].includes(e.type);
    seq.forEach((pitch, i) => {
      const t = this.ctx.currentTime + i * (e.type === 'super' ? 0.105 : 0.047);
      const osc = this.ctx.createOscillator(),
        env = this.ctx.createGain();
      osc.type = sharp ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(30, pitch * (sharp ? 0.54 : 1.01)),
        t + 0.09,
      );
      const peak =
        this.volume * (e.type === 'strike' ? Math.min(0.7, 0.2 + e.impact / 3300) : 0.34);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.004);
      const end = t + (sharp ? 0.095 : 0.21);
      env.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(env);
      env.connect(this.master);
      osc.start(t);
      osc.stop(end + 0.01);
      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
      };
    });
  }
}
