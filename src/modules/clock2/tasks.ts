/**
 * The six kinds of task in "Die Uhr 2" and how an answer is judged. Times are
 * whole minutes: `day` counts from midnight (0–1439), `dial` from 12:00 on the
 * twelve-hour dial (0–719).
 */

export type Rng = () => number;

export const KINDS = ['type24', 'setDigital', 'phraseDigital', 'phraseAnalog', 'span', 'shift'] as const;
export type Kind = (typeof KINDS)[number];

export type Task =
  /** An analog clock and the half of the day: type the 24-hour time. */
  | { kind: 'type24'; day: number }
  /** A digital 24-hour time: set the hands. */
  | { kind: 'setDigital'; day: number }
  /** A digital 24-hour time at a quarter or half: choose "Viertel vor" and the hour. */
  | { kind: 'phraseDigital'; day: number }
  /** The same from an analog clock. */
  | { kind: 'phraseAnalog'; dial: number }
  /** Two analog clocks: type the minutes between them. */
  | { kind: 'span'; from: number; minutes: number }
  /** An analog clock and "20 Minuten später" (delta 20) or "10 Minuten früher" (delta −10): set the second clock. */
  | { kind: 'shift'; from: number; delta: number };

export type Answer =
  | { type: 'time'; hour: number; minute: number }
  | { type: 'dial'; dial: number }
  | { type: 'phrase'; phrase: Phrase; hour: number }
  | { type: 'minutes'; minutes: number };

/** close: the hands are exactly one minute off (setDigital only). */
export type Verdict = 'right' | 'close' | 'wrong';

export const DAY = 1440;
export const DIAL = 720;
/** Tasks of one kind in a row. */
export const BLOCK = 3;
/** Clock times and spans of the kinds `span` and `shift` lie on this grid. */
export const GRID = 5;
/** The most minutes between the two clocks of a `span`, and the most a `shift` goes later or earlier. */
export const MAX_SPAN = 30;
/**
 * The earliest time of day asked. The hour after midnight is left out: there
 * the clock shows 12 and the time is 0:20, a trap next to 12:20 after noon.
 */
export const FIRST_DAY = 60;

export function toDial(minutes: number): number {
  return ((minutes % DIAL) + DIAL) % DIAL;
}

/** Hour 1–12 and minute as read on the dial. */
export function dialTime(dial: number): { hour: number; minute: number } {
  return { hour: Math.floor(dial / 60) || 12, minute: dial % 60 };
}

/** "08:15": a digital clock with a leading zero. */
export function formatDigital(day: number): string {
  return `${String(Math.floor(day / 60)).padStart(2, '0')}:${String(day % 60).padStart(2, '0')}`;
}

/** "8:15 Uhr": a time as written in a sentence. */
export function formatWritten(day: number): string {
  return `${Math.floor(day / 60)}:${String(day % 60).padStart(2, '0')} Uhr`;
}

/** The first half of the day runs from 0:00 to 11:59, the second from 12:00 to 23:59. */
export type Half = 'Vormittag' | 'Nachmittag';

export function halfOf(day: number): Half {
  return day < DIAL ? 'Vormittag' : 'Nachmittag';
}

export const PHRASES = ['nach', 'halb', 'vor'] as const;
export type Phrase = (typeof PHRASES)[number];

export const PHRASE_WORDS: Record<Phrase, string> = { nach: 'Viertel nach', halb: 'halb', vor: 'Viertel vor' };

const PHRASE_MINUTES: Record<number, Phrase> = { 15: 'nach', 30: 'halb', 45: 'vor' };

/** "Viertel nach" names the hour shown, "halb" and "Viertel vor" the next one. */
export function phraseOf(dial: number): { phrase: Phrase; hour: number } {
  const phrase = PHRASE_MINUTES[dial % 60];
  if (!phrase) throw new RangeError(`no quarter or half: ${dial}`);
  return { phrase, hour: dialTime(phrase === 'nach' ? dial : toDial(dial + 60)).hour };
}

export function phraseText(p: { phrase: Phrase; hour: number }): string {
  return `${PHRASE_WORDS[p.phrase]} ${p.hour}`;
}

/** The time on the dial the task shows or asks for. */
export function targetDial(task: Task): number {
  switch (task.kind) {
    case 'type24':
    case 'setDigital':
    case 'phraseDigital':
      return toDial(task.day);
    case 'phraseAnalog':
      return task.dial;
    case 'span':
      return toDial(task.from + task.minutes);
    case 'shift':
      return toDial(task.from + task.delta);
  }
}

export function judge(task: Task, answer: Answer): Verdict {
  switch (task.kind) {
    case 'type24':
      return answer.type === 'time' && answer.hour * 60 + answer.minute === task.day ? 'right' : 'wrong';
    case 'setDigital': {
      if (answer.type !== 'dial') return 'wrong';
      const off = Math.abs(answer.dial - targetDial(task));
      return off === 0 ? 'right' : Math.min(off, DIAL - off) === 1 ? 'close' : 'wrong';
    }
    case 'shift':
      return answer.type === 'dial' && answer.dial === targetDial(task) ? 'right' : 'wrong';
    case 'phraseDigital':
    case 'phraseAnalog': {
      const right = phraseOf(targetDial(task));
      return answer.type === 'phrase' && answer.phrase === right.phrase && answer.hour === right.hour ? 'right' : 'wrong';
    }
    case 'span':
      return answer.type === 'minutes' && answer.minutes === task.minutes ? 'right' : 'wrong';
  }
}

// --- building a block --------------------------------------------------------

function int(rng: Rng, n: number): number {
  return Math.min(n - 1, Math.floor(rng() * n));
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** `n` different items. */
function sample<T>(items: readonly T[], n: number, rng: Rng): T[] {
  return shuffled(items, rng).slice(0, n);
}

const DIAL_HOURS = Array.from({ length: 12 }, (_, h) => h);
const SPANS = Array.from({ length: MAX_SPAN / GRID }, (_, i) => (i + 1) * GRID);
const GRID_MINUTES = Array.from({ length: 60 / GRID }, (_, i) => i * GRID);
const QUARTERS = [15, 30, 45];

/** Three halves of the day (0 or 1) with both of them among the three. */
function bothHalves(rng: Rng): number[] {
  return [0, 1, int(rng, 2)];
}

/** Three halves of the day with the second half at least once: there the hour has to be converted. */
function withAfternoon(rng: Rng): number[] {
  return [1, int(rng, 2), int(rng, 2)];
}

/**
 * The full hours of the day (in minutes) for three hours of the dial and their
 * halves. The 12 goes to a time after noon, which every block has: 12:20, never 0:20.
 */
function dayHours(hours: number[], halves: number[]): number[] {
  const twelve = hours.indexOf(0);
  const swapped = [...hours];
  if (twelve >= 0 && halves[twelve] === 0) {
    const afternoon = halves.indexOf(1);
    [swapped[twelve], swapped[afternoon]] = [swapped[afternoon], swapped[twelve]];
  }
  return swapped.map((h, i) => halves[i] * DIAL + h * 60);
}

/** Three quarter or half minutes, not all the same. */
function quarters(rng: Rng): number[] {
  return [...sample(QUARTERS, 2, rng), QUARTERS[int(rng, 3)]];
}

/** A minute on the grid from which `step` minutes (forwards, or backwards if negative) reach another hour. */
function crossingMinute(step: number, rng: Rng): number {
  const fits = GRID_MINUTES.filter((m) => (step > 0 ? m + step >= 60 : m + step < 0));
  return fits[int(rng, fits.length)];
}

/**
 * The three tasks of a block. They differ in hour (or span), and each block
 * holds what the kind is about: both halves of the day, a time after noon, a
 * change of hour, later as well as earlier.
 */
export function makeBlock(kind: Kind, rng: Rng): Task[] {
  const hours = sample(DIAL_HOURS, BLOCK, rng);
  const tasks = ((): Task[] => {
    switch (kind) {
      case 'type24':
        return dayHours(hours, bothHalves(rng)).map((hour) => ({ kind, day: hour + int(rng, 60) }));
      case 'setDigital':
        return dayHours(hours, withAfternoon(rng)).map((hour) => ({ kind, day: hour + int(rng, 60) }));
      case 'phraseDigital': {
        const minutes = quarters(rng);
        return dayHours(hours, withAfternoon(rng)).map((hour, i) => ({ kind, day: hour + minutes[i] }));
      }
      case 'phraseAnalog': {
        const minutes = quarters(rng);
        return hours.map((h, i) => ({ kind, dial: h * 60 + minutes[i] }));
      }
      case 'span':
        return sample(SPANS, BLOCK, rng).map((minutes, i) => ({
          kind,
          from: hours[i] * 60 + (i === 0 ? crossingMinute(minutes, rng) : GRID_MINUTES[int(rng, GRID_MINUTES.length)]),
          minutes,
        }));
      case 'shift': {
        const signs = [1, -1, int(rng, 2) ? 1 : -1];
        return sample(SPANS, BLOCK, rng).map((span, i) => {
          const delta = span * signs[i];
          const minute = i === 0 ? crossingMinute(delta, rng) : GRID_MINUTES[int(rng, GRID_MINUTES.length)];
          return { kind, from: hours[i] * 60 + minute, delta };
        });
      }
    }
  })();
  return shuffled(tasks, rng);
}

// --- stored tasks --------------------------------------------------------------

function whole(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

function onGrid(v: unknown, min: number, max: number): v is number {
  return whole(v, min, max) && v % GRID === 0;
}

/** A task read from storage (it may come from another device), or null if it is none. */
export function parseTask(raw: unknown): Task | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  switch (r.kind) {
    case 'type24':
    case 'setDigital':
      return whole(r.day, FIRST_DAY, DAY - 1) ? { kind: r.kind, day: r.day } : null;
    case 'phraseDigital':
      return whole(r.day, FIRST_DAY, DAY - 1) && r.day % 60 in PHRASE_MINUTES ? { kind: r.kind, day: r.day } : null;
    case 'phraseAnalog':
      return whole(r.dial, 0, DIAL - 1) && r.dial % 60 in PHRASE_MINUTES ? { kind: r.kind, dial: r.dial } : null;
    case 'span':
      return onGrid(r.from, 0, DIAL - 1) && onGrid(r.minutes, GRID, MAX_SPAN) ? { kind: r.kind, from: r.from, minutes: r.minutes } : null;
    case 'shift':
      return onGrid(r.from, 0, DIAL - 1) && onGrid(r.delta, -MAX_SPAN, MAX_SPAN) && r.delta !== 0
        ? { kind: r.kind, from: r.from, delta: r.delta }
        : null;
    default:
      return null;
  }
}
