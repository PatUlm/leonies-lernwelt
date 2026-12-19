import { describe, expect, it } from 'vitest';
import {
  BLOCK, DIAL, FIRST_DAY, GRID, KINDS, MAX_SPAN, dialTime, formatDigital, formatWritten, halfOf, judge, makeBlock, parseTask, phraseOf,
  phraseText, targetDial, toDial,
  type Kind, type Task,
} from '../../src/modules/clock2/tasks';
import { seeded } from '../rng';

/** Many blocks of a kind, from different random numbers. */
function blocks<K extends Kind>(kind: K, count = 300): Extract<Task, { kind: K }>[][] {
  const rng = seeded(kind.length * 1000 + count);
  return Array.from({ length: count }, () => makeBlock(kind, rng) as Extract<Task, { kind: K }>[]);
}

describe('clock times', () => {
  it('reads the dial with 12 in place of 0', () => {
    expect(dialTime(0)).toEqual({ hour: 12, minute: 0 });
    expect(dialTime(20)).toEqual({ hour: 12, minute: 20 });
    expect(dialTime(8 * 60 + 15)).toEqual({ hour: 8, minute: 15 });
    expect(toDial(20 * 60 + 15)).toBe(8 * 60 + 15);
    expect(toDial(-10)).toBe(DIAL - 10);
  });

  it('writes a digital clock with a leading zero and a sentence without', () => {
    expect(formatDigital(8 * 60 + 15)).toBe('08:15');
    expect(formatDigital(5)).toBe('00:05');
    expect(formatWritten(8 * 60 + 5)).toBe('8:05 Uhr');
    expect(formatWritten(20)).toBe('0:20 Uhr');
  });

  it('calls the day before 12:00 "Vormittag" and from 12:00 on "Nachmittag"', () => {
    expect(halfOf(0)).toBe('Vormittag');
    expect(halfOf(3 * 60 + 10)).toBe('Vormittag');
    expect(halfOf(11 * 60 + 59)).toBe('Vormittag');
    expect(halfOf(12 * 60)).toBe('Nachmittag');
    expect(halfOf(23 * 60 + 40)).toBe('Nachmittag');
  });

  it('names the next hour at "halb" and "Viertel vor"', () => {
    expect(phraseText(phraseOf(8 * 60 + 15))).toBe('Viertel nach 8');
    expect(phraseText(phraseOf(8 * 60 + 30))).toBe('halb 9');
    expect(phraseText(phraseOf(8 * 60 + 45))).toBe('Viertel vor 9');
    expect(phraseText(phraseOf(15))).toBe('Viertel nach 12');
    expect(phraseText(phraseOf(30))).toBe('halb 1');
    expect(phraseText(phraseOf(11 * 60 + 30))).toBe('halb 12');
    expect(phraseText(phraseOf(12 * 60 - 15))).toBe('Viertel vor 12');
    expect(() => phraseOf(8 * 60 + 20)).toThrow(RangeError);
  });
});

describe('judging an answer', () => {
  it('takes only the 24-hour time for a typed time', () => {
    const task: Task = { kind: 'type24', day: 20 * 60 + 15 };
    expect(judge(task, { type: 'time', hour: 20, minute: 15 })).toBe('right');
    expect(judge(task, { type: 'time', hour: 8, minute: 15 })).toBe('wrong');
    expect(judge(task, { type: 'time', hour: 20, minute: 16 })).toBe('wrong');
    expect(judge({ kind: 'type24', day: 20 }, { type: 'time', hour: 0, minute: 20 })).toBe('right');
    expect(judge({ kind: 'type24', day: 20 }, { type: 'time', hour: 12, minute: 20 })).toBe('wrong');
    expect(judge({ kind: 'type24', day: 12 * 60 + 20 }, { type: 'time', hour: 12, minute: 20 })).toBe('right');
  });

  it('calls hands one minute off "close", also across 12:00', () => {
    const task: Task = { kind: 'setDigital', day: 20 * 60 + 15 };
    expect(judge(task, { type: 'dial', dial: 8 * 60 + 15 })).toBe('right');
    expect(judge(task, { type: 'dial', dial: 8 * 60 + 14 })).toBe('close');
    expect(judge(task, { type: 'dial', dial: 8 * 60 + 16 })).toBe('close');
    expect(judge(task, { type: 'dial', dial: 8 * 60 + 17 })).toBe('wrong');
    expect(judge(task, { type: 'dial', dial: 9 * 60 + 15 })).toBe('wrong');
    expect(judge({ kind: 'setDigital', day: 0 }, { type: 'dial', dial: DIAL - 1 })).toBe('close');
  });

  it('wants phrase and hour both right', () => {
    const digital: Task = { kind: 'phraseDigital', day: 20 * 60 + 45 };
    expect(judge(digital, { type: 'phrase', phrase: 'vor', hour: 9 })).toBe('right');
    expect(judge(digital, { type: 'phrase', phrase: 'vor', hour: 8 })).toBe('wrong');
    expect(judge(digital, { type: 'phrase', phrase: 'nach', hour: 9 })).toBe('wrong');
    expect(judge({ kind: 'phraseDigital', day: 30 }, { type: 'phrase', phrase: 'halb', hour: 1 })).toBe('right');
    expect(judge({ kind: 'phraseAnalog', dial: 8 * 60 + 30 }, { type: 'phrase', phrase: 'halb', hour: 9 })).toBe('right');
    expect(judge({ kind: 'phraseAnalog', dial: 8 * 60 + 30 }, { type: 'phrase', phrase: 'halb', hour: 8 })).toBe('wrong');
  });

  it('takes the exact minutes of a span and the exact time after a shift', () => {
    const span: Task = { kind: 'span', from: 8 * 60 + 50, minutes: 35 };
    expect(targetDial(span)).toBe(9 * 60 + 25);
    expect(judge(span, { type: 'minutes', minutes: 35 })).toBe('right');
    expect(judge(span, { type: 'minutes', minutes: 30 })).toBe('wrong');
    const earlier: Task = { kind: 'shift', from: 20, delta: -30 };
    expect(targetDial(earlier)).toBe(11 * 60 + 50);
    expect(judge(earlier, { type: 'dial', dial: 11 * 60 + 50 })).toBe('right');
    // No "close" on the five-minute grid.
    expect(judge(earlier, { type: 'dial', dial: 11 * 60 + 51 })).toBe('wrong');
  });

  it('never takes an answer of another kind', () => {
    expect(judge({ kind: 'span', from: 0, minutes: 5 }, { type: 'dial', dial: 5 })).toBe('wrong');
    expect(judge({ kind: 'type24', day: 5 }, { type: 'minutes', minutes: 5 })).toBe('wrong');
  });
});

describe('a block of three', () => {
  it('holds three tasks of its kind with different hours or spans', () => {
    for (const kind of KINDS) {
      for (const block of blocks(kind, 50)) {
        expect(block).toHaveLength(BLOCK);
        expect(block.every((t) => t.kind === kind)).toBe(true);
        const keys = block.map((t) => (t.kind === 'span' ? t.minutes : t.kind === 'shift' ? Math.abs(t.delta) : dialTime(targetDial(t)).hour));
        expect(new Set(keys).size).toBe(BLOCK);
        for (const t of block) expect(parseTask(JSON.parse(JSON.stringify(t)))).toEqual(t);
      }
    }
  });

  it('asks typed times in both halves of the day, to the minute, from 1:00 to 23:59', () => {
    const all = blocks('type24');
    for (const block of all) expect(new Set(block.map((t) => halfOf(t.day))).size).toBe(2);
    const days = all.flat().map((t) => t.day);
    expect([...new Set(days.map((d) => Math.floor(d / 60)))].sort((a, b) => a - b)).toEqual(Array.from({ length: 23 }, (_, h) => h + 1));
    expect(new Set(days.map((d) => d % 60)).size).toBe(60);
  });

  it('shows a digital time after noon in every block of setting and of phrases', () => {
    for (const kind of ['setDigital', 'phraseDigital'] as const) {
      for (const block of blocks(kind)) expect(block.some((t) => t.day >= DIAL)).toBe(true);
    }
  });

  it('never asks the hour after midnight: a clock at 12 means 12 after noon', () => {
    expect(FIRST_DAY).toBe(60);
    for (const kind of ['type24', 'setDigital', 'phraseDigital'] as const) {
      const days = blocks(kind).flat().map((t) => t.day);
      expect(Math.min(...days)).toBeGreaterThanOrEqual(FIRST_DAY);
      // 1 o'clock at night and 12 at noon stay.
      expect(days.some((d) => d < 2 * 60)).toBe(true);
      expect(days.some((d) => d >= DIAL && d < DIAL + 60)).toBe(true);
    }
    // Also from random numbers that would put the 12 before noon.
    for (const fixed of [0, 0.3, 0.5, 0.999999]) {
      for (const kind of ['type24', 'setDigital', 'phraseDigital'] as const) {
        for (const t of makeBlock(kind, () => fixed) as { day: number }[]) expect(t.day).toBeGreaterThanOrEqual(FIRST_DAY);
      }
    }
  });

  it('asks only quarters and halves in the phrase kinds, never three times the same', () => {
    for (const block of [...blocks('phraseDigital'), ...blocks('phraseAnalog')]) {
      const minutes = block.map((t) => targetDial(t) % 60);
      for (const m of minutes) expect([15, 30, 45]).toContain(m);
      expect(new Set(minutes).size).toBeGreaterThan(1);
    }
  });

  it('keeps spans on the five-minute grid up to 30 minutes, one of them into another hour', () => {
    const all = blocks('span');
    for (const block of all) {
      for (const t of block) {
        expect(t.from % GRID).toBe(0);
        expect(t.minutes % GRID).toBe(0);
        expect(t.minutes).toBeGreaterThanOrEqual(GRID);
        expect(t.minutes).toBeLessThanOrEqual(MAX_SPAN);
      }
      expect(block.some((t) => (t.from % 60) + t.minutes >= 60)).toBe(true);
    }
    expect(MAX_SPAN).toBe(30);
    expect(new Set(all.flat().map((t) => t.minutes)).size).toBe(MAX_SPAN / GRID);
    expect(all.flat().some((t) => t.minutes === 30)).toBe(true);
    // Past the 12 as well: 11:40 to 12:10.
    expect(all.flat().some((t) => t.from + t.minutes >= DIAL)).toBe(true);
  });

  it('shifts later and earlier in every block by at most 30 minutes, one of them into another hour', () => {
    const all = blocks('shift');
    for (const block of all) {
      expect(block.some((t) => t.delta > 0)).toBe(true);
      expect(block.some((t) => t.delta < 0)).toBe(true);
      for (const t of block) {
        expect(t.from % GRID).toBe(0);
        expect(Math.abs(t.delta) % GRID).toBe(0);
        expect(Math.abs(t.delta)).toBeGreaterThanOrEqual(GRID);
        expect(Math.abs(t.delta)).toBeLessThanOrEqual(MAX_SPAN);
      }
      expect(block.some((t) => Math.floor((t.from + t.delta) / 60) !== Math.floor(t.from / 60))).toBe(true);
    }
    expect(new Set(all.flat().map((t) => Math.abs(t.delta))).size).toBe(MAX_SPAN / GRID);
    // The clock to set starts at the time given: 12:00 is an answer like any other.
    expect(all.flat().some((t) => targetDial(t) === 0)).toBe(true);
  });

  it('is built from any random numbers, even always the same', () => {
    for (const fixed of [0, 0.5, 0.999999]) {
      for (const kind of KINDS) expect(makeBlock(kind, () => fixed)).toHaveLength(BLOCK);
    }
  });
});

describe('a stored task', () => {
  it('is dropped unless every field fits its kind', () => {
    expect(parseTask({ kind: 'type24', day: 1439 })).toEqual({ kind: 'type24', day: 1439 });
    expect(parseTask({ kind: 'type24', day: 1440 })).toBeNull();
    expect(parseTask({ kind: 'type24', day: 3.5 })).toBeNull();
    expect(parseTask({ kind: 'phraseDigital', day: 20 * 60 + 20 })).toBeNull();
    expect(parseTask({ kind: 'phraseAnalog', dial: 720 + 15 })).toBeNull();
    expect(parseTask({ kind: 'span', from: 7, minutes: 10 })).toBeNull();
    expect(parseTask({ kind: 'span', from: 10, minutes: 35 })).toBeNull();
    expect(parseTask({ kind: 'span', from: 10, minutes: 30 })).toEqual({ kind: 'span', from: 10, minutes: 30 });
    expect(parseTask({ kind: 'shift', from: 10, delta: 0 })).toBeNull();
    expect(parseTask({ kind: 'shift', from: 10, delta: 35 })).toBeNull();
    expect(parseTask({ kind: 'shift', from: 10, delta: -35 })).toBeNull();
    expect(parseTask({ kind: 'shift', from: 10, delta: -12 })).toBeNull();
    expect(parseTask({ kind: 'shift', from: 10, delta: -30 })).toEqual({ kind: 'shift', from: 10, delta: -30 });
    // The hour after midnight is no task, on no clock.
    for (const kind of ['type24', 'setDigital'] as const) {
      expect(parseTask({ kind, day: 59 })).toBeNull();
      expect(parseTask({ kind, day: 60 })).toEqual({ kind, day: 60 });
    }
    expect(parseTask({ kind: 'phraseDigital', day: 30 })).toBeNull();
    expect(parseTask({ kind: 'phraseDigital', day: 12 * 60 + 30 })).toEqual({ kind: 'phraseDigital', day: 12 * 60 + 30 });
    expect(parseTask({ kind: 'shift', from: 10, delta: -10 })).toEqual({ kind: 'shift', from: 10, delta: -10 });
    expect(parseTask({ kind: 'dance' })).toBeNull();
    expect(parseTask(null)).toBeNull();
  });
});
