// The finger as her mouse.
//
// Her renderer was written for a mouse: it moves over her (hover), presses on her (drag, throw),
// right-clicks her (her menu). On a phone:
//   - tap          -> the WebView's own mouse events and click (Chromium sends them after a tap)
//   - drag         -> mousedown where the finger came down, then mousemove / mouseup (made here:
//                     Chromium sends no mouse events for a finger that moves). Right away, or
//                     after holding her still a while: either way she's grabbed.
//   - long press   -> held still, a buzz and a ring under the finger; let go, or keep holding, and
//                     her quick menu opens. Move after all and she's grabbed, the menu gone.
//                     (Chromium's own long press, its contextmenu, is swallowed on her.)
//   - back and forth on her head, with one finger or two -> petted (petting.js). touch-core.js
//                     tells it from a drag.
// (1.17) All of it also while she's in one of her drawings (poses.js: floating, sitting, on her
// phone…): before, a finger on those did nothing but a tap, and she's in them a good part of the day.
// Kotlin only lets touches reach the page where she is (TouchPads.kt), so the rest of the phone
// stays yours: this file tells it where that is, every frame something moved. As a ghost (or in
// gamer mode) touches go through her, all but her face: a handle to move her or open her menu.

import { send } from './native.js';
import { Finger, Strokes, SLOP, TURNS, NEAR, nearest, outOfDrawing } from './touch-core.js';

const RECENT_MS = 4000; // a touch this recent still counts as "the pointer is here"
const HOLD_MS = 420; // held still this long: let go for her menu
const MENU_MS = 750; // …or keep holding: it opens by itself
const MENU_SLOP = 36; // her menu open and the finger still down: this far and it meant to move her
const FLING_MS = 300; // a drag heard all at once in the lift: longer than this, she isn't thrown
const QUIET_MS = 120; // how often a finger that began to move and stopped is looked at…
const QUIETS = 8; // …and how many times in a row with nothing new from it, before time alone says it's moving her (a slow
// phone goes half a second without a word of a finger that is petting her; one that moves on, or away, is known at once)
const LATE_MS = 60; // a timer this late: her page was stuck, and what the finger did meanwhile is still on its way
const HANDLE = 34; // half the side of her face's handle as a ghost, in px

export class Touch {
  constructor() {
    this.last = null; // { x, y, at }
    this.drag = null; // { x, y, target, started }
    this.interactive = false;
    this.regions = '';
    this.bind();
    this.watch();
  }

  setInteractive(on) {
    this.interactive = on;
  }

  lastPoint() {
    return this.last && { x: this.last.x, y: this.last.y };
  }

  // host.cursor(): where the pointer is, as main.js answers it
  cursor() {
    if (!this.last) return null;
    return { x: this.last.x, y: this.last.y, inside: performance.now() - this.last.at < RECENT_MS, display: 1 };
  }

  mouse(type, x, y, target, buttons = 0) {
    const el = target || document.elementFromPoint(x, y) || document.body;
    el.dispatchEvent(new MouseEvent(type, {
      bubbles: true, cancelable: true, composed: true, view: window,
      clientX: x, clientY: y, screenX: x, screenY: y, button: 0, buttons,
    }));
  }

  // As a ghost, the bit of her you can still hold: a square on her face.
  handle() {
    const capri = window.dev?.capri;
    if (!this.ghost || !capri || capri.hidden || capri.stowed || capri.p?.alpha < 0.5) return null;
    try {
      const h = capri.head();
      const r = Math.max(HANDLE, 26 * (capri.scale || 1));
      return { x: h.x, y: h.y, rect: [h.x - r, h.y - r, h.x + r, h.y + r] };
    } catch {
      return null;
    }
  }

  ring(p) {
    if (!this.ringEl) {
      this.ringEl = document.createElement('div');
      this.ringEl.className = 'hold-ring';
      document.body.append(this.ringEl);
    }
    const el = this.ringEl;
    el.style.left = `${Math.round(p.x)}px`;
    el.style.top = `${Math.round(p.y)}px`;
    el.classList.remove('is-on');
    void el.offsetWidth; // the animation again
    el.classList.add('is-on');
  }

  // How far a finger that came down at `at` can go back and forth and still be petting her: a bit
  // more than her head. 0 off her head: moving there is moving her.
  reach(capri, at, pose) {
    const s = capri.scale || 1;
    if (!pose && at.y > capri.head().y + Math.max(40 * s, NEAR)) return 0;
    return Math.max(44, Math.min(72, 80 * s));
  }

  unring() {
    this.ringEl?.classList.remove('is-on');
  }

  bind() {
    const point = (t) => ({ x: t.clientX, y: t.clientY });
    // Chromium's long press on her, a right-click: she has her own (below)
    window.addEventListener('contextmenu', (e) => {
      if (!this.ours || performance.now() - this.ours > 2500) return;
      if (e.cancelable) e.preventDefault();
      e.stopImmediatePropagation();
    }, true);

    window.addEventListener('touchstart', (e) => {
      const p = point(e.touches[0]);
      this.last = { ...p, at: performance.now() };
      const was = this.drag;
      if (e.touches.length >= 2 && (was?.started || was?.petting || was?.menu)) return; // (another finger while she's moved or petted: nothing new)
      clearTimeout(this.holdTimer);
      clearTimeout(this.lateTimer);
      this.unring();
      if (e.touches.length >= 2) {
        // two fingers, the first of them on her: petting
        this.drag = null;
        this.pet = { strokes: null, onHer: Boolean(was?.onHer) };
        // (1.10.0) …or pulled apart, and there are two of her (twin.js)
        const a = point(e.touches[0]), b = point(e.touches[1]);
        this.spread = { d: Math.hypot(a.x - b.x, a.y - b.y), at: performance.now() };
        return;
      }
      this.pet = null;
      this.ours = 0;
      this.path = [];
      // on her panel or her menu, the finger scrolls and taps them as any page: nothing to make up
      if (e.target.closest?.('#panel, .cmenu, .cmenu-shade, .anote, .wardrobe, .capri-twin, .twin-say')) {
        this.drag = null;
        return;
      }
      const capri = window.dev?.capri;
      // a ghost, held by the face: she's pressed where she really is (her face), the finger's
      // offset kept so she doesn't jump to it
      const h = this.handle();
      const inHandle = h && p.x >= h.rect[0] && p.x <= h.rect[2] && p.y >= h.rect[1] && p.y <= h.rect[3];
      // one of her drawings under the finger: it's her
      // (or about to be: while it comes in it lets touches through, to her own self, hidden by then)
      const herself = Boolean(e.target.closest?.('#capri'));
      const pose = Boolean(e.target.closest?.('.capri-pose') || (herself && window.dev?.poses?.on?.(p.x, p.y, NEAR)));
      if (pose) this.follow(e.target);
      // (her biochip, or her mask while she sleeps: held, her menu too)
      const chip = [window.dev?.chip, window.dev?.mask].some((c) => c?.visible && c.contains(p.x, p.y, 6));
      // beside her by less than a fingertip, with nothing else there: her, pressed at her nearest point
      let near = null;
      try {
        const el = e.target;
        const bare = !el.closest || el === document.documentElement || el === document.body || el.tagName === 'CANVAS' || herself;
        if (!inHandle && !pose && !chip && bare && capri && !capri.hidden) near = nearest(capri, p.x, p.y);
      } catch {}
      const off = inHandle ? { x: h.x - p.x, y: h.y - p.y } : near ? { x: near.x - p.x, y: near.y - p.y } : { x: 0, y: 0 };
      const at = { x: p.x + off.x, y: p.y + off.y };
      // the pointer arrives over her first, as a mouse would
      this.mouse('mousemove', at.x, at.y);
      const target = document.elementFromPoint(at.x, at.y);
      const onHer = Boolean(inHandle || pose || near);
      // Waking her by touching her must also leave the persisted sleep mode. The
      // renderer alone only brings the sprite back; without this signal Sleep.kt
      // would restore the night and schedule another doze after the next launch.
      if (onHer && capri?.dormant) window.dispatchEvent(new CustomEvent('capri:sleep-wake'));
      let reach = 0;
      try { if (onHer) reach = this.reach(capri, at, pose); } catch {}
      const d = { ...p, t: e.timeStamp, id: e.touches[0].identifier, at, off, target, pose, started: false, petting: false, menu: false, onHer, chip, finger: new Finger({ ...p, reach }) };
      this.drag = d;
      if (!onHer && !chip) return;
      this.ours = performance.now();
      const due = performance.now() + HOLD_MS;
      const held = (again) => {
        if (this.drag !== d || d.started || d.petting || d.finger.moving) return;
        if (!again && performance.now() - due > LATE_MS) {
          this.holdTimer = setTimeout(held, LATE_MS, true); // (stuck: was it really still? its moves first)
          return;
        }
        d.finger.held = true;
        this.ring(this.last || p);
        send('overlay:haptic');
        this.holdTimer = setTimeout(() => {
          if (this.drag !== d || d.started || d.petting) return;
          this.unring();
          this.menu(d);
        }, MENU_MS - HOLD_MS);
      };
      this.holdTimer = setTimeout(held, HOLD_MS);
    }, { passive: true });

    // A page that falls behind hears only where the finger is by then, one move for many: the way it went, strokes
    // and all, is only in the pointer events that come just before.
    this.path = [];
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch' || !e.isPrimary || !this.drag || this.drag.started || this.drag.petting) return;
      for (const q of e.getCoalescedEvents?.() || []) this.path.push({ x: q.clientX, y: q.clientY, t: q.timeStamp });
    }, true);

    const move = (e) => {
      const p = point(e.touches[0]);
      this.last = { ...p, at: performance.now() };
      if (this.pet) {
        const a = e.touches[0], b = e.touches[1] || a;
        const sp = this.spread;
        if (sp && e.touches.length >= 2 && performance.now() - sp.at < 1500
          && Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) - sp.d > 120) {
          this.spread = null;
          window.dispatchEvent(new CustomEvent('capri:split', { detail: { a: point(a), b: point(b) } }));
        }
        const mid = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
        const pet = this.pet;
        if (pet.on) window.dev?.petting?.stroke(mid);
        else if (pet.onHer && !pet.refused && e.touches.length >= 2) {
          pet.strokes ||= new Strokes(mid.x, mid.y);
          if (pet.strokes.move(mid.x, mid.y) && pet.strokes.turns >= TURNS) {
            pet.on = this.petStart(mid);
            pet.refused = !pet.on;
          }
        }
        if (e.cancelable) e.preventDefault();
        return;
      }
      const d = this.drag;
      if (!d) return;
      if (d.onHer) this.ours = performance.now();
      if (d.menu) {
        // her menu came up under a finger that meant to move her: she's grabbed after all
        if (d.onHer && Math.hypot(p.x - d.x, p.y - d.y) > MENU_SLOP) {
          d.menu = false;
          window.host?.closeMenu?.();
          this.grab(d);
        } else if (d.onHer) {
          // or it was petting, heard so late that it looked like a finger held still
          let is = null;
          for (const q of this.path.splice(0)) is ||= d.finger.move(q.x, q.y, q.t);
          is ||= d.finger.move(p.x, p.y, e.timeStamp);
          if (is === 'pet') {
            d.menu = false;
            window.host?.closeMenu?.();
            d.petting = true;
            this.petStart(p);
          }
        }
      } else if (d.petting) {
        window.dev?.petting?.stroke(p);
      } else if (!d.started) {
        let is = null;
        for (const q of this.path.splice(0)) is ||= d.finger.move(q.x, q.y, q.t);
        is ||= d.finger.move(p.x, p.y, e.timeStamp);
        d.lag = performance.now() - e.timeStamp; // (how late her page hears of the finger: on a slow phone, a lot)
        if (d.finger.moving) clearTimeout(this.holdTimer);
        if (is === 'pet') {
          clearTimeout(this.lateTimer);
          clearTimeout(this.holdTimer);
          this.unring();
          d.petting = true;
          this.petStart(p);
        } else if (is === 'drag') {
          this.grab(d);
        } else {
          if (d.finger.moving) this.wait(d);
          if (d.finger.moving && e.cancelable) e.preventDefault();
          return;
        }
      }
      if (d.started) this.mouse('mousemove', p.x + d.off.x, p.y + d.off.y, null, 1);
      if (e.cancelable) e.preventDefault();
    };
    window.addEventListener('touchmove', move, { passive: false });

    const end = (e) => {
      if (this.pet) {
        if (this.pet.on && e.touches.length < 2) window.dev?.petting?.end();
        if (e.touches.length < 2) this.pet.onHer = false;
        if (e.touches.length === 0) this.pet = null;
      }
      const d = this.drag;
      const off = (t) => Math.hypot(t.clientX - d.x, t.clientY - d.y) > d.finger.reach; // (off her head by the time it left)
      if (d && e.type === 'touchend' && !d.started && !d.petting && !d.menu && (!d.finger.moving || off(e.changedTouches[0]))) {
        // a phone short of breath: the finger came down, went (or stayed a while) and left before her page heard of it
        const t = e.changedTouches[0];
        if ((d.onHer || d.chip) && e.timeStamp - d.t >= HOLD_MS && Math.hypot(t.clientX - d.x, t.clientY - d.y) < SLOP) d.finger.held = true;
        else if (d.finger.move(t.clientX, t.clientY, e.timeStamp) === 'drag') {
          this.grab(d);
          d.whole = true;
          this.mouse('mousemove', t.clientX + d.off.x, t.clientY + d.off.y, null, 1);
        }
      } else if (d?.onHer && e.type === 'touchend' && !d.started && !d.petting && (d.menu || d.finger.held)) {
        // the same, thought held still (her menu maybe open already) until the lift said how far it had gone: moved
        const t = e.changedTouches[0];
        if (d.menu ? Math.hypot(t.clientX - d.x, t.clientY - d.y) > MENU_SLOP : d.finger.move(t.clientX, t.clientY, e.timeStamp) === 'drag') {
          if (d.menu) window.host?.closeMenu?.();
          d.menu = false;
          this.grab(d);
          d.whole = true;
          this.mouse('mousemove', t.clientX + d.off.x, t.clientY + d.off.y, null, 1);
        }
      }
      if (d && (d.started || d.petting) && e.type === 'touchend' && [...e.touches].some((t) => t.identifier === d.id)) return; // (another finger let go, not hers)
      this.drag = null;
      clearTimeout(this.holdTimer);
      clearTimeout(this.lateTimer);
      this.unring();
      if (!d) return;
      if (d.onHer) this.ours = performance.now();
      if (d.petting) {
        window.dev?.petting?.end();
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (d.menu || (d.finger.held && !d.started)) {
        // held still and let go: her menu, where the finger was (or it's already open)
        if (!d.menu && e.type === 'touchend') this.menu(d);
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (!d.started) {
        if (e.type !== 'touchend') return;
        if (d.finger.moving) {
          // on her head, a short move and gone: neither a tap nor a drag
          if (e.cancelable) e.preventDefault();
          return;
        }
        // a tap on her face as a ghost, or just beside her: Chromium's own click would land on what's under it, not her
        if (d.off.x || d.off.y) {
          this.mouse('mousedown', d.at.x, d.at.y, d.target, 1);
          this.mouse('mouseup', d.at.x, d.at.y, null, 0);
          if (e.cancelable) e.preventDefault();
        }
        return; // a tap: Chromium's own mousedown, mouseup and click
      }
      const t = e.changedTouches[0];
      // (a slow phone: the last stretch of the drag, only heard of in the lift: she's left where the finger left her)
      if (e.type === 'touchend' && Math.hypot(t.clientX - this.last.x, t.clientY - this.last.y) > 1) this.mouse('mousemove', t.clientX + d.off.x, t.clientY + d.off.y, null, 1);
      // (pressed, moved and let go all in this instant, for a finger that took its time: moved, not thrown)
      if (d.whole && e.timeStamp - d.t > FLING_MS && window.dev?.capri) window.dev.capri.track = [];
      this.mouse('mouseup', t.clientX + d.off.x, t.clientY + d.off.y, null, 0);
      if (e.cancelable) e.preventDefault();
    };
    window.addEventListener('touchend', end, { passive: false });
    window.addEventListener('touchcancel', end, { passive: false });
    // A touch's events go to what it began on, to its end: her drawing, gone by then when she was petted or
    // moved out of it, and out of the page nothing bubbles up to the window. Heard on it, once it's out.
    const gone = (fn) => (e) => { if (!e.currentTarget.isConnected) fn(e); };
    this.follow = (el) => {
      if (el.dataset.touch) return;
      el.dataset.touch = '1';
      el.addEventListener('touchmove', gone(move), { passive: false });
      el.addEventListener('touchend', gone(end), { passive: false });
      el.addEventListener('touchcancel', gone(end), { passive: false });
    };
  }

  menu(d) {
    d.menu = true;
    window.host?.openMenu?.();
  }

  petStart(at) {
    if (!window.dev?.petting?.start(at)) return false;
    send('overlay:haptic', { soft: true });
    return true;
  }

  // One way on her head and then still: she's being moved, slowly. Nothing says so but time, and only once the
  // finger has been quiet a while: on a slow phone, what it did next may still be on its way.
  wait(d, quiet = 1) {
    clearTimeout(this.lateTimer);
    this.lateTimer = setTimeout(() => {
      if (this.drag !== d || d.started || d.petting) return;
      if (quiet < QUIETS || d.finger.late(performance.now() - (d.lag || 0)) !== 'drag') return this.wait(d, quiet + 1);
      this.grab(d);
      this.mouse('mousemove', this.last.x + d.off.x, this.last.y + d.off.y, null, 1);
    }, QUIET_MS);
  }

  // The finger moves her: pressed where it came down. Out of a drawing first, when she's in one.
  grab(d) {
    d.started = true;
    clearTimeout(this.holdTimer);
    clearTimeout(this.lateTimer);
    this.unring();
    window.dev?.petting?.end(); // (from two taps a moment ago)
    if (d.pose || window.dev?.poses?.active) this.outOfPose(d); // (or one that began with the finger already on her)
    else if (d.onHer) this.under(d);
    this.mouse('mousedown', d.at.x, d.at.y, d.target, 1);
  }

  // She may have moved under the finger since it came down (she breathes, sits, turns): pressed where she is now.
  under(d) {
    const { capri } = window.dev;
    const at = nearest(capri, d.at.x, d.at.y) || capri.head();
    d.at = at;
    d.off = { x: at.x - d.x, y: at.y - d.y };
  }

  outOfPose(d) {
    const { capri, poses } = window.dev;
    const at = outOfDrawing(capri, poses, d.x, d.y);
    d.at = at;
    d.off = { x: at.x - d.x, y: at.y - d.y };
    d.target = capri.canvas;
  }

  // Her body itself, not her whole drawing's square: that square is much bigger than her (room for
  // her poses, turned when she leans), and touches in its empty corners would land on nothing,
  // neither on her nor on the app under her. Three bands (mane, waist, legs), each as wide as
  // what of her is really there, found with her own hit test. While she's held, or can't be
  // touched (mid-teleport, see-through), the square or nothing.
  body(r) {
    const capri = window.dev?.capri;
    if (!r) return [];
    if (!capri) return [r];
    if (capri.hidden || capri.p?.alpha < 0.5) return [];
    if (this.drag || this.pet || capri.dragging) return [r];
    try {
      return this.bands(r, 14);
    } catch {
      return [r];
    }
  }

  // Her body as three bands (mane, waist, legs), each as wide as what of her is really there.
  bands(r, pad) {
    const capri = window.dev?.capri;
    const [l, t, rr, b] = r;
    const step = 12, bands = 3;
    const h = (b - t) / bands;
    const out = [];
    for (let i = 0; i < bands; i++) {
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (let y = t + i * h; y < t + (i + 1) * h; y += step) {
        for (let x = l; x < rr; x += step) {
          if (!capri.hit(x, y)) continue;
          if (x < x1) x1 = x;
          if (x > x2) x2 = x;
          if (y < y1) y1 = y;
          if (y > y2) y2 = y;
        }
      }
      if (x1 <= x2) out.push([Math.max(l, x1 - pad), Math.max(t, y1 - pad), Math.min(rr, x2 + pad), Math.min(b, y2 + pad)].map((v) => Math.round(v / 8) * 8));
    }
    return out;
  }

  // Where she is on the screen right now (her body, her panel, her chip, her mask, her notes, a
  // menu): left out of a screenshot she looks at, so she never comments on herself or on her own
  // words. In CSS px, [left, top, right, bottom].
  selfRects() {
    const box = (el) => {
      if (!el || el.hidden || el.closest('[hidden]')) return null;
      const r = el.getBoundingClientRect();
      return r.width < 2 || r.height < 2 ? null : [r.left - 6, r.top - 6, r.right + 6, r.bottom + 6];
    };
    const capri = window.dev?.capri;
    const sprite = box(document.getElementById('sprite'));
    let body = [];
    if (capri && !capri.hidden && !(capri.p?.alpha < 0.2) && sprite) {
      try {
        body = this.bands(sprite, 26);
      } catch {
        body = [sprite];
      }
    }
    return [
      ...body,
      box(document.getElementById('panel')),
      box(document.getElementById('chip')),
      box(document.getElementById('mask')),
      ...[...document.querySelectorAll('.anote:not([hidden]), .cmenu:not([hidden])')].map(box),
    ].filter(Boolean);
  }

  // Where touches should reach her, sent to Kotlin when it changes: her body, her panel, her biochip.
  watch() {
    const rectOf = (el) => {
      if (!el || el.hidden || el.closest('[hidden]')) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return null;
      // on a 16 px grid, a little wider than her: the window over her moves less often
      const q = 16;
      return [Math.floor(r.left / q) * q - q, Math.floor(r.top / q) * q - q, Math.ceil(r.right / q) * q + q, Math.ceil(r.bottom / q) * q + q];
    };
    // every frame while a finger is on her (the pads follow it), else ten times a second: her own
    // moves are slow next to that, and the pads are 16 px wider than her
    const tick = () => {
      if (this.drag || this.pet) requestAnimationFrame(tick);
      else setTimeout(() => requestAnimationFrame(tick), 90);
      // a ghost: nothing of her stops your touches but her face (and her panel and her menu, to talk and to undo it)
      const ghost = this.ghost;
      const pose = document.querySelector('.capri-pose');
      const handle = ghost && !pose && this.handle();
      const list = [
        // in a pose (poses.js) she's that drawing, not her sprite
        ...(pose ? [rectOf(pose)] : ghost ? [] : this.body(rectOf(document.getElementById('sprite')))),
        // a ghost keeps her face to hold her by (to move her, or for her menu)
        handle ? handle.rect.map((v) => Math.round(v / 8) * 8) : null,
        rectOf(document.getElementById('panel')),
        rectOf(document.getElementById('chip')),
        ghost || pose ? null : rectOf(document.getElementById('mask')),
        ...[...document.querySelectorAll('.cmenu:not([hidden]), .wardrobe:not([hidden])')].map(rectOf),
        // (1.10.0) her twin, when there are two of her (twin.js)
        ...(ghost ? [] : [window.dev?.twin?.rect?.()].filter(Boolean).map((r) => r.map((v) => Math.round(v / 8) * 8))),
        // a menu up: the whole (dimmed) screen is hers, a tap beside it closes it
        ...[...document.querySelectorAll('.cmenu-shade:not([hidden])')].map(rectOf),
        // (1.9.0: as a ghost only she lets touches through; her cards too only if you chose it)
        ...(ghost && this.ghostCards ? [] : [...document.querySelectorAll('.anote:not([hidden])')].map(rectOf)),
      ].filter(Boolean);
      // (a finger already on her keeps her: Android sends the whole gesture to where it began)
      const all = list;
      const key = JSON.stringify(all);
      if (key === this.regions) return;
      this.regions = key;
      send('touch:regions', { rects: all, dpr: window.screenDpr?.() || devicePixelRatio }); // (the screen's real one, also in modo ligero: compat.js)
    };
    requestAnimationFrame(tick);
  }
}
