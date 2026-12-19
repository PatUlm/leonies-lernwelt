import { describe, expect, it } from 'vitest';
import {
  CORRECT_PER_STAR, Engine, POINTS_FIRST, POINTS_SECOND, ROUND_TASKS, SECURE_BLOCKS, freshProgress,
  type AnswerResult, type Progress,
} from '../../src/modules/clock2/engine';
import { BADGE_NAMES, KIND_NAMES, REFRESH_AFTER_MS, statsFromProgress } from '../../src/modules/clock2/stats';
import { sanitizeProgress } from '../../src/modules/clock2/storage';
import { BLOCK, KINDS, phraseOf, targetDial, type Answer, type Task } from '../../src/modules/clock2/tasks';
import { seeded } from '../rng';

const T0 = 1_700_000_000_000;

function right(task: Task): Answer {
  switch (task.kind) {
    case 'type24':
      return { type: 'time', hour: Math.floor(task.day / 60), minute: task.day % 60 };
    case 'setDigital':
    case 'shift':
      return { type: 'dial', dial: targetDial(task) };
    case 'phraseDigital':
    case 'phraseAnalog':
      return { type: 'phrase', ...phraseOf(targetDial(task)) };
    case 'span':
      return { type: 'minutes', minutes: task.minutes };
  }
}

/** An answer that is wrong for every task, and never just one minute off. */
function wrong(task: Task): Answer {
  switch (task.kind) {
    case 'type24':
      return { type: 'time', hour: (Math.floor(task.day / 60) + 1) % 24, minute: task.day % 60 };
    case 'setDigital':
    case 'shift':
      return { type: 'dial', dial: (targetDial(task) + 60) % 720 };
    case 'phraseDigital':
    case 'phraseAnalog':
      return { type: 'phrase', phrase: phraseOf(targetDial(task)).phrase, hour: (phraseOf(targetDial(task)).hour % 12) + 1 };
    case 'span':
      return { type: 'minutes', minutes: task.minutes + 5 };
  }
}

function engine(seed = 1, progress: Progress = freshProgress()): Engine {
  return new Engine(progress, seeded(seed));
}

/** Plays a whole round; `plan` says per task how it ends. */
function playRound(e: Engine, plan: (index: number, task: Task) => 'first' | 'second' | 'missed' = () => 'first'): AnswerResult {
  let last: AnswerResult | null = null;
  for (let i = 0; i < ROUND_TASKS; i++) {
    const { task, index } = e.position();
    expect(index).toBe(i);
    const how = plan(i, task);
    if (how !== 'first') expect(e.answer(wrong(task), T0).outcome).toBe('retry');
    last = e.answer(how === 'missed' ? wrong(task) : right(task), T0);
    expect(last.outcome).toBe(how);
  }
  return last!;
}

describe('a round', () => {
  it('asks every kind in a block of three, 18 tasks in all', () => {
    const e = engine();
    const { tasks } = e.progress.round ?? (e.position(), e.progress.round!);
    expect(tasks).toHaveLength(ROUND_TASKS);
    expect(ROUND_TASKS).toBe(18);
    tasks.forEach((t, i) => expect(t.kind).toBe(KINDS[Math.floor(i / BLOCK)]));
  });

  it('keeps the kinds in their order in every round, with new tasks each time', () => {
    expect(KINDS).toEqual(['type24', 'setDigital', 'phraseDigital', 'phraseAnalog', 'span', 'shift']);
    const rounds = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const e = engine(seed);
      e.position();
      const { tasks } = e.progress.round!;
      expect(KINDS.map((_, block) => tasks[block * BLOCK].kind)).toEqual([...KINDS]);
      rounds.add(JSON.stringify(tasks));
    }
    expect(rounds.size).toBe(20);
  });

  it('tells where she is: block, task in the block, second try', () => {
    const e = engine();
    expect(e.position()).toMatchObject({ index: 0, block: 0, inBlock: 0, secondTry: false });
    e.answer(wrong(e.position().task), T0);
    expect(e.position()).toMatchObject({ index: 0, block: 0, inBlock: 0, secondTry: true });
    e.answer(right(e.position().task), T0);
    expect(e.position()).toMatchObject({ index: 1, block: 0, inBlock: 1, secondTry: false });
    for (let i = 0; i < 3; i++) e.answer(right(e.position().task), T0);
    expect(e.position()).toMatchObject({ index: 4, block: 1, inBlock: 1 });
  });

  it('ends with a trophy and the result of every block, then starts anew', () => {
    const e = engine();
    const result = playRound(e, (i) => (i === 0 ? 'second' : i === 4 ? 'missed' : 'first'));
    expect(e.progress.trophies).toBe(1);
    expect(e.progress.round).toBeNull();
    const summary = result.roundComplete!;
    expect(summary.outcomes).toHaveLength(ROUND_TASKS);
    expect(summary.points).toBe(16 * POINTS_FIRST + POINTS_SECOND);
    expect(summary.blocks.map((b) => b.kind)).toEqual(KINDS.map((_, block) => summary.tasks[block * BLOCK].kind));
    expect(summary.blocks.map((b) => b.flawless)).toEqual([false, false, true, true, true, true]);
    expect(summary.blocks.map((b) => b.gained)).toEqual([false, false, true, true, true, true]);
    expect(e.position().index).toBe(0);
    expect(e.progress.round!.outcomes).toEqual([]);
  });
});

describe('answers', () => {
  it('gives a second try, and counts only the first one as right', () => {
    const e = engine();
    const first = e.position().task;
    expect(e.answer(wrong(first), T0)).toMatchObject({ outcome: 'retry', points: 0 });
    expect(e.position().task).toBe(first);
    expect(e.answer(right(first), T0)).toMatchObject({ outcome: 'second', points: POINTS_SECOND });
    expect(e.progress.correctTotal).toBe(0);

    const second = e.position().task;
    expect(second).not.toBe(first);
    expect(e.answer(right(second), T0)).toMatchObject({ outcome: 'first', points: POINTS_FIRST });
    expect(e.progress.correctTotal).toBe(1);

    const third = e.position().task;
    e.answer(wrong(third), T0);
    expect(e.answer(wrong(third), T0)).toMatchObject({ outcome: 'missed', points: 0 });
    expect(e.progress.points).toBe(POINTS_FIRST + POINTS_SECOND);
    expect(e.progress.round!.outcomes).toEqual(['second', 'first', 'missed']);
  });

  it('forgives hands one minute off once per task, without using up a try', () => {
    const progress = freshProgress();
    const e = engine(1, progress);
    e.position();
    const at = progress.round!.tasks.findIndex((t) => t.kind === 'setDigital');
    progress.round!.outcomes = progress.round!.tasks.slice(0, at).map(() => 'first');
    const { task } = e.position();
    const close: Answer = { type: 'dial', dial: (targetDial(task) + 1) % 720 };

    expect(e.answer(close, T0).outcome).toBe('nudge');
    expect(e.position().secondTry).toBe(false);
    // The second time one minute off is a mistake like any other.
    expect(e.answer(close, T0).outcome).toBe('retry');
    expect(e.answer(close, T0).outcome).toBe('missed');

    // The next task has its own.
    const next = e.position().task;
    expect(e.answer({ type: 'dial', dial: (targetDial(next) + 1) % 720 }, T0).outcome).toBe('nudge');
    expect(e.answer(right(next), T0).outcome).toBe('first');
  });

  it('earns a star for every five tasks right at the first try', () => {
    const e = engine();
    const stars: boolean[] = [];
    for (let i = 0; i < CORRECT_PER_STAR; i++) stars.push(e.answer(right(e.position().task), T0).starEarned);
    expect(stars).toEqual([false, false, false, false, true]);
    expect(e.stars).toBe(1);
    const { task } = e.position();
    e.answer(wrong(task), T0);
    expect(e.answer(right(task), T0).starEarned).toBe(false);
  });

  it('throws without a task', () => {
    expect(() => engine().answer({ type: 'minutes', minutes: 5 }, T0)).toThrow();
  });
});

describe('learning goals', () => {
  it('fills a kind\'s sweet by a third per block without a mistake', () => {
    const e = engine();
    const kind = e.position().task.kind;
    let result = e.answer(right(e.position().task), T0);
    expect(result.block).toBeNull();
    result = e.answer(right(e.position().task), T0);
    result = e.answer(right(e.position().task), T0);
    expect(result.block).toEqual({ kind, flawless: true, gained: true, secured: false });
    expect(e.progress.flawless[kind]).toBe(1);
    expect(statsFromProgress(e.progress, T0).goals.sweets[KINDS.indexOf(kind)]).toBeCloseTo(1 / 3);
  });

  it('does not count a block with a second try', () => {
    const e = engine();
    const kind = e.position().task.kind;
    const { task } = e.position();
    e.answer(wrong(task), T0);
    e.answer(right(task), T0);
    e.answer(right(e.position().task), T0);
    const result = e.answer(right(e.position().task), T0);
    expect(result.block).toEqual({ kind, flawless: false, gained: false, secured: false });
    expect(e.progress.flawless[kind]).toBe(0);
  });

  it('makes a kind secure after three such blocks, in rounds that need not follow each other, and keeps it', () => {
    const progress = freshProgress();
    const weak = 'span';
    for (let round = 1; round <= 4; round++) {
      const e = engine(round, progress);
      // The second round has a mistake in the weak kind.
      const result = playRound(e, (_, task) => (round === 2 && task.kind === weak ? 'second' : 'first'));
      const block = result.roundComplete!.blocks.find((b) => b.kind === weak)!;
      expect(block.secured).toBe(round === 4);
      expect(progress.flawless[weak]).toBe([1, 1, 2, 3][round - 1]);
    }
    const e = engine(9, progress);
    expect(KINDS.every((k) => e.secure(k))).toBe(true);
    // A bad round later takes nothing away, a good one adds nothing.
    const bad = playRound(e, () => 'missed').roundComplete!;
    expect(bad.blocks.every((b) => !b.gained && !b.secured)).toBe(true);
    const good = playRound(e).roundComplete!;
    expect(good.blocks.every((b) => b.flawless && !b.gained && !b.secured)).toBe(true);
    expect(KINDS.every((k) => progress.flawless[k] === SECURE_BLOCKS)).toBe(true);
  });
});

describe('the tile', () => {
  it('starts with six empty sweets and nothing to continue', () => {
    const stats = statsFromProgress(freshProgress(), T0);
    expect(stats.goals).toEqual({ done: 0, total: 6, label: '0 von 6 Lernzielen sicher', sweets: [0, 0, 0, 0, 0, 0] });
    expect(stats.round).toBeNull();
    expect(stats.started).toBe(false);
    expect(stats.nextGoal).toBe(`Nächstes Ziel: ${KIND_NAMES.type24}`);
  });

  it('shows a round only once she has answered in it', () => {
    const e = engine();
    e.position();
    expect(statsFromProgress(e.progress, T0).round).toBeNull();
    e.answer(wrong(e.position().task), T0);
    expect(statsFromProgress(e.progress, T0).round).toEqual({ done: 0, target: ROUND_TASKS, unit: 'Aufgaben' });
    expect(statsFromProgress(e.progress, T0).suggestion.label).toBe('Durchgang fortsetzen');
    e.answer(right(e.position().task), T0);
    expect(statsFromProgress(e.progress, T0).round).toEqual({ done: 1, target: ROUND_TASKS, unit: 'Aufgaben' });
  });

  it('counts secure kinds, names the next one and suggests a refresh after a few days', () => {
    const progress = freshProgress();
    progress.flawless.type24 = SECURE_BLOCKS;
    progress.flawless.setDigital = 2;
    progress.lastAnswered = T0;
    const stats = statsFromProgress(progress, T0 + REFRESH_AFTER_MS);
    expect(stats.goals.done).toBe(1);
    expect(stats.goals.sweets.slice(0, 2)).toEqual([1, 2 / 3]);
    expect(stats.badges).toEqual([BADGE_NAMES.type24]);
    expect(stats.nextGoal).toBe(`Nächstes Ziel: ${KIND_NAMES.setDigital}`);
    expect(stats.suggestion.label).toBe('Uhrzeiten auffrischen');
    for (const kind of KINDS) progress.flawless[kind] = SECURE_BLOCKS;
    expect(statsFromProgress(progress, T0).nextGoal).toBe('Alles sicher gelernt');
  });
});

describe('stored progress', () => {
  it('survives saving and loading in the middle of a round', () => {
    const e = engine();
    for (let i = 0; i < 4; i++) e.answer(right(e.position().task), T0);
    e.answer(wrong(e.position().task), T0);
    const loaded = sanitizeProgress(JSON.parse(JSON.stringify(e.progress)));
    expect(loaded).toEqual(e.progress);
    expect(new Engine(loaded).position()).toMatchObject({ index: 4, block: 1, inBlock: 1, secondTry: true });
  });

  it('starts fresh from anything that is not progress', () => {
    for (const raw of [null, 'x', [], { version: 2 }]) expect(sanitizeProgress(raw)).toEqual(freshProgress());
  });

  it('takes over only valid values', () => {
    const p = sanitizeProgress({
      version: 1,
      points: -5,
      correctTotal: 7.9,
      trophies: 'many',
      lastAnswered: T0,
      flawless: { type24: 99, span: -1, shift: 2, dance: 3 },
      round: { tasks: [{ kind: 'type24', day: 5 }], outcomes: [] },
    });
    expect(p).toMatchObject({ points: 0, correctTotal: 7, trophies: 0, lastAnswered: T0, round: null });
    expect(p.flawless).toEqual({ type24: SECURE_BLOCKS, setDigital: 0, phraseDigital: 0, phraseAnalog: 0, span: 0, shift: 2 });
  });

  it('drops a round that is not a whole one', () => {
    const e = engine();
    e.answer(right(e.position().task), T0);
    const stored = () => JSON.parse(JSON.stringify(e.progress)) as { round: { tasks: Task[]; outcomes: string[]; gained: string[] } };

    const twice = stored();
    twice.round.tasks.splice(3, 3, ...twice.round.tasks.slice(0, 3));
    expect(sanitizeProgress(twice).round).toBeNull();

    const mixed = stored();
    [mixed.round.tasks[0], mixed.round.tasks[3]] = [mixed.round.tasks[3], mixed.round.tasks[0]];
    expect(sanitizeProgress(mixed).round).toBeNull();

    // Whole blocks in another order, as rounds had them at first.
    const shuffled = stored();
    shuffled.round.tasks = [...shuffled.round.tasks.slice(BLOCK, 2 * BLOCK), ...shuffled.round.tasks.slice(0, BLOCK), ...shuffled.round.tasks.slice(2 * BLOCK)];
    expect(sanitizeProgress(shuffled).round).toBeNull();
    expect(sanitizeProgress(shuffled).points).toBe(e.progress.points);

    // One task no round asks any more: the hour after midnight, a span or a shift of more than 30 minutes.
    const obsolete: [number, Task][] = [
      [0, { kind: 'type24', day: 20 }],
      [3, { kind: 'setDigital', day: 59 }],
      [6, { kind: 'phraseDigital', day: 30 }],
      [12, { kind: 'span', from: 60, minutes: 35 }],
      [15, { kind: 'shift', from: 60, delta: 45 }],
    ];
    for (const [at, task] of obsolete) {
      const old = stored() as ReturnType<typeof stored> & { flawless: Record<string, number>; trophies: number };
      expect(old.round.tasks[at].kind).toBe(task.kind);
      old.round.tasks[at] = task;
      old.flawless.span = 2;
      old.trophies = 4;
      const kept = sanitizeProgress(old);
      expect(kept.round).toBeNull();
      expect(kept).toMatchObject({ points: e.progress.points, trophies: 4, correctTotal: 1 });
      expect(kept.flawless.span).toBe(2);
    }

    const finished = stored();
    finished.round.outcomes = Array.from({ length: ROUND_TASKS }, () => 'first');
    expect(sanitizeProgress(finished).round).toBeNull();

    const odd = stored();
    odd.round.outcomes = ['great'];
    expect(sanitizeProgress(odd).round).toBeNull();

    // A gain is only believed for a block that is over.
    const early = stored();
    early.round.gained = [...KINDS];
    expect(sanitizeProgress(early).round!.gained).toEqual([]);
  });
});
