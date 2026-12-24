// What a finger on her means, told apart from how it moves (pure: no page, tools/tests/touch-core.test.mjs):
//   - on her head, back and forth without leaving it -> she's being petted ('pet')
//   - anywhere else, or off her head, or one way and slowly -> she's being moved ('drag')
//   - not moving                                     -> held (touch.js times it: her menu)

export const SLOP = 10; // px a finger moves before it means something (Chromium's tap stops there too)
export const HELD_SLOP = 24; // once she's held, a thumb rolls more than that before it means to move her
export const RUN = 12; // px one way before turning back counts as a stroke
export const HELD_RUN = 16; // the same once she's held: more than a finger that trembles
export const TURNS = 2; // times it turns back before it's petting
export const FIRST_MS = 320; // one way only for this long: moving her, slowly
export const NEXT_MS = 700; // after a stroke, this long for the next one
export const GAP_MS = 150; // a finger that moves is heard more often than this: more, and what it did in between was lost

// Strokes: how many times a finger turned back, whichever way it goes (across her hair, or down it).
export class Strokes {
  constructor(x, y) {
    this.from = { x, y };
    this.far = { x, y };
    this.turns = 0;
  }

  // true when this move turned back
  move(x, y, least = RUN) {
    const ax = this.far.x - this.from.x, ay = this.far.y - this.from.y;
    const run = Math.hypot(ax, ay);
    const total = Math.hypot(x - this.from.x, y - this.from.y);
    const bx = x - this.far.x, by = y - this.far.y;
    if (run >= least && Math.hypot(bx, by) >= least / 2 && ax * bx + ay * by < 0) {
      this.from = this.far;
      this.far = { x, y };
      this.turns += 1;
      return true;
    }
    if (total >= run) this.far = { x, y };
    return false;
  }
}

// One finger down on her. `reach`: how far from where it came down it can go and still be petting
// (0: not on her head, any move is moving her).
export class Finger {
  constructor({ x, y, t = 0, reach = 0 }) {
    this.x = x;
    this.y = y;
    this.reach = reach;
    this.held = false;
    this.is = null; // 'pet' | 'drag', once it's known
    this.path = []; // { x, y, t }, in the order the finger made them
    this.begin();
  }

  begin() {
    this.moving = 0; // when it began to move
    this.at = 0;
    this.strokes = new Strokes(this.x, this.y);
  }

  // A phone that falls behind may tell of a move after a later one: put where it goes, and all of it looked at again.
  move(x, y, t) {
    if (this.is) return this.is;
    const p = { x, y, t };
    let i = this.path.length;
    while (i > 0 && this.path[i - 1].t > t) i -= 1;
    this.path.splice(i, 0, p);
    if (i === this.path.length - 1) return this.step(p);
    this.begin();
    for (const q of this.path) if (this.step(q)) break;
    return this.is;
  }

  step({ x, y, t }) {
    // (time nobody heard anything of doesn't count: touch.js looks after a finger that stops)
    if (this.moving && t - this.at > GAP_MS) this.moving += t - this.at;
    this.at = t;
    const d = Math.hypot(x - this.x, y - this.y);
    if (this.held) {
      // (wide strokes after all: petting that her page heard late, on a slow phone)
      if (this.strokes.move(x, y, HELD_RUN) && this.reach && this.strokes.turns > TURNS) return (this.is = 'pet');
      return d >= (this.reach && this.strokes.turns ? this.reach : HELD_SLOP) ? (this.is = 'drag') : null;
    }
    if (this.strokes.move(x, y)) {
      this.moving = t;
      if (this.reach && this.strokes.turns >= TURNS) return (this.is = 'pet');
    }
    if (!this.moving) {
      if (d < SLOP) return null;
      this.moving = t;
    }
    if (d > this.reach) return (this.is = 'drag');
    return this.late(t);
  }

  // (also asked with no move: a finger that went one way and stopped is moving her)
  late(t) {
    if (this.is || !this.moving || this.held) return this.is;
    return t - this.moving >= (this.strokes.turns ? NEXT_MS : FIRST_MS) ? (this.is = 'drag') : null;
  }
}

export const NEAR = 22; // px beside her that still count as her: a fingertip is wider than her arm

// The point of her nearest to (x, y), a fingertip away at most, or null.
export function nearest(capri, x, y) {
  if (capri.hit(x, y)) return { x, y };
  for (let r = 5; r <= NEAR; r += 5) {
    for (let i = 0; i < 12; i++) {
      const px = x + r * Math.cos((i * Math.PI) / 6), py = y + r * Math.sin((i * Math.PI) / 6);
      if (capri.hit(px, py)) return { x: px, y: py };
    }
  }
  return null;
}

// Moved while in one of her drawings (poses.js): it goes and she's back where she really stands, or under
// (x, y) if the drawing was somewhere else (on top of the screen, against its edge). Where to press her.
export function outOfDrawing(capri, poses, x, y) {
  poses?.release?.();
  const at = nearest(capri, x, y);
  if (at) return at;
  capri.pos = { x, y: Math.min(capri.floor, y + 270 * (capri.scale || 1)) };
  capri.place();
  return nearest(capri, x, y) || capri.head();
}
