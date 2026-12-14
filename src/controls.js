import { DT, UPSTROKE } from './table.js';

// A tap can begin and end between two physics ticks. Give it one complete
// upstroke, recording the actual release tick in the standard game log.
export class PaddleInput {
  constructor(game) {
    this.game = game;
    this.pressed = new Map();
    this.pending = new Set();
  }
  send(key, down) {
    const g = this.game;
    if (key === 'left' || key === 'right') {
      if (down) {
        this.pending.delete(key);
        this.pressed.set(key, g.tick);
      } else if (g.tick - this.pressed.get(key) < Math.ceil(UPSTROKE / DT)) {
        this.pending.add(key);
        return;
      } else {
        this.pending.delete(key);
        this.pressed.delete(key);
      }
    }
    g.input(key, down);
  }
  flush() {
    for (const key of this.pending) this.send(key, false);
  }
  cancel() {
    this.pending.clear();
    this.pressed.clear();
    this.game.cancelInputs();
  }
}
