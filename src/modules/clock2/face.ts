import { DIAL, dialTime } from './tasks';

/**
 * The analog clock of "Die Uhr 2", drawn like the one in "Die Uhr" (same
 * styles). Its hands are coupled: the hour hand follows the minute hand, and
 * dragging the hour hand jumps by whole hours. Which hand a finger takes is
 * decided by the nearer grip, so both can be taken even when they lie on top
 * of each other at 12:00.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Distance of the grips from the centre. */
const HOUR_GRIP = 46;
const MINUTE_GRIP = 78;
/** A finger this far from a grip still takes it. */
const GRIP_REACH = 30;

export type Hand = 'hour' | 'minute';

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
  parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent?.appendChild(node);
  return node;
}

/** The point at `angleDeg` (clockwise from 12) and distance `r` from the centre. */
function polar(angleDeg: number, r: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [r * Math.cos(rad), r * Math.sin(rad)];
}

/** Hand angles in degrees, clockwise from 12. The hour hand moves continuously. */
export function handAngles(dial: number): Record<Hand, number> {
  return { hour: dial / 2, minute: (dial % 60) * 6 };
}

/** The hand whose grip is nearest to the point, or null if none is within reach. */
export function handAt(x: number, y: number, dial: number): Hand | null {
  const angles = handAngles(dial);
  const distance = (hand: Hand) => {
    const [gx, gy] = polar(angles[hand], hand === 'hour' ? HOUR_GRIP : MINUTE_GRIP);
    return Math.hypot(x - gx, y - gy);
  };
  const hand: Hand = distance('hour') < distance('minute') ? 'hour' : 'minute';
  return distance(hand) <= GRIP_REACH ? hand : null;
}

/** The time after dragging the hour hand to `angle`: the hour next to it, the minutes kept. */
export function dragHour(angle: number, dial: number): number {
  const minute = dial % 60;
  const hour = ((Math.round((angle - minute / 2) / 30) % 12) + 12) % 12;
  return hour * 60 + minute;
}

/**
 * Dragging the minute hand to `angle`. `total` is the position before, in
 * minutes since 12:00 and not snapped; it runs on over the 12, so the hour
 * changes like on a real clock. The time shown snaps to `step` minutes.
 */
export function dragMinute(total: number, angle: number, step: number): { total: number; dial: number } {
  const delta = ((angle / 6 - (total % 60) + 90) % 60) - 30; // the shorter way round, −30 … +30
  const next = (((total + delta) % DIAL) + DIAL) % DIAL;
  return { total: next, dial: (Math.round(next / step) * step) % DIAL };
}

export class ClockFace {
  readonly svg: SVGSVGElement;
  private readonly hands: Record<Hand, SVGGElement>;
  private dial = 0;
  /** Set while the child may set the hands. */
  private setting: { total: number; step: number; onChange: () => void } | null = null;
  private dragging: Hand | null = null;
  /** The finger that drags; other touches are ignored until it lets go. */
  private dragPointer: number | null = null;

  constructor() {
    this.svg = el('svg', { viewBox: '-100 -100 200 200', class: 'clock', role: 'img', 'aria-label': 'Zeigeruhr' });
    el('circle', { r: 96, class: 'clock-rim' }, this.svg);
    el('circle', { r: 92, class: 'clock-face' }, this.svg);

    const ticks = el('g', { class: 'clock-ticks' }, this.svg);
    for (let m = 0; m < 60; m++) {
      const major = m % 5 === 0;
      const [x1, y1] = polar(m * 6, major ? 80 : 85);
      const [x2, y2] = polar(m * 6, 90);
      el('line', { x1, y1, x2, y2, class: major ? 'tick major' : 'tick' }, ticks);
    }
    const numbers = el('g', { class: 'clock-numbers' }, this.svg);
    for (let h = 1; h <= 12; h++) {
      const [x, y] = polar(h * 30, 66);
      el('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, numbers).textContent = String(h);
    }

    const hand = (name: Hand, tail: number, grip: number) => {
      const g = el('g', { class: `hand ${name}-hand` }, this.svg);
      el('line', { x1: 0, y1: tail, x2: 0, y2: -grip }, g);
      el('circle', { cy: -grip, r: 9, class: 'grip-knob' }, el('g', { class: `grip grip-${name}` }, g));
      return g;
    };
    this.hands = { hour: hand('hour', 10, HOUR_GRIP), minute: hand('minute', 14, MINUTE_GRIP) };
    el('circle', { r: 5, class: 'clock-pin' }, this.svg);

    this.svg.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.svg.addEventListener('pointermove', (e) => this.onPointerMove(e));
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.svg.addEventListener(ev, (e) => e.pointerId === this.dragPointer && this.release());
    }
    this.show(0);
  }

  /** The time shown, in minutes since 12:00. */
  get value(): number {
    return this.dial;
  }

  show(dial: number): void {
    this.dial = dial;
    const angles = handAngles(dial);
    const { hour, minute } = dialTime(dial);
    this.hands.hour.setAttribute('transform', `rotate(${angles.hour})`);
    this.hands.minute.setAttribute('transform', `rotate(${angles.minute})`);
    // For tests and as a readable state; the picture itself is the task.
    this.svg.dataset.time = `${hour}:${String(minute).padStart(2, '0')}`;
  }

  /** Lets the child set the hands from the time shown; the minutes snap to `step`. */
  enableSetting(step: number, onChange: () => void = () => {}): void {
    this.setting = { total: this.dial, step, onChange };
    this.svg.classList.add('settable');
  }

  disableSetting(): void {
    this.setting = null;
    this.release();
    this.svg.classList.remove('settable');
  }

  private release(): void {
    this.dragging = null;
    this.dragPointer = null;
    this.svg.classList.remove('dragging');
  }

  /** The pointer in the clock's own coordinates. */
  private point(e: PointerEvent): DOMPoint | null {
    const matrix = this.svg.getScreenCTM();
    return matrix ? new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse()) : null;
  }

  private onPointerDown(e: PointerEvent): void {
    if (!this.setting || this.dragPointer !== null) return;
    const p = this.point(e);
    const hand = p && handAt(p.x, p.y, this.dial);
    if (!hand) return;
    e.preventDefault();
    this.dragging = hand;
    this.dragPointer = e.pointerId;
    this.svg.classList.add('dragging');
    this.svg.setPointerCapture(e.pointerId);
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.setting || !this.dragging || e.pointerId !== this.dragPointer) return;
    const p = this.point(e);
    if (!p) return;
    const angle = ((Math.atan2(p.x, -p.y) * 180) / Math.PI + 360) % 360;
    let next: number;
    if (this.dragging === 'hour') {
      next = dragHour(angle, this.dial);
      this.setting.total = next;
    } else {
      const moved = dragMinute(this.setting.total, angle, this.setting.step);
      this.setting.total = moved.total;
      next = moved.dial;
    }
    if (next === this.dial) return;
    this.show(next);
    this.setting.onChange();
  }
}
