import { BLOCK, KINDS, judge, makeBlock, type Answer, type Kind, type Rng, type Task } from './tasks';

/**
 * "Die Uhr 2" tests what "Die Uhr" taught: no examples, no tiers. A round asks
 * every kind of task in a block of three, the blocks in a new order each time.
 * Every task has a second try, but only the first one counts as right.
 */

export const ROUND_TASKS = KINDS.length * BLOCK;
export const POINTS_FIRST = 10;
export const POINTS_SECOND = 5;
/** Blocks without a mistake after which a kind is secure. */
export const SECURE_BLOCKS = 3;
/** Tasks right at the first try per star. */
export const CORRECT_PER_STAR = 5;

/** How a task ended: right at the first try, right at the second, or shown. */
export type Outcome = 'first' | 'second' | 'missed';

export interface Round {
  /** All tasks of the round, block after block. */
  tasks: Task[];
  /** One entry per finished task. */
  outcomes: Outcome[];
  /** The current task was answered wrong once: the next answer is the second try. */
  missed: boolean;
  /** The current task had its "a little further" for hands one minute off. */
  nudged: boolean;
  points: number;
  /** Kinds whose block of this round counted towards their sweet. */
  gained: Kind[];
}

export interface Progress {
  version: 1;
  /** Epoch ms of the last answer, null if never. */
  lastAnswered: number | null;
  points: number;
  /** Tasks right at the first try. */
  correctTotal: number;
  trophies: number;
  /** Blocks without a mistake per kind, up to SECURE_BLOCKS. */
  flawless: Record<Kind, number>;
  round: Round | null;
}

export function freshProgress(): Progress {
  return {
    version: 1,
    lastAnswered: null,
    points: 0,
    correctTotal: 0,
    trophies: 0,
    flawless: Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<Kind, number>,
    round: null,
  };
}

export interface Position {
  task: Task;
  /** 0–17 within the round. */
  index: number;
  /** 0–5 */
  block: number;
  /** 0–2 */
  inBlock: number;
  secondTry: boolean;
}

export interface BlockResult {
  kind: Kind;
  /** All three tasks right at the first try. */
  flawless: boolean;
  /** The block counted towards the kind's sweet. */
  gained: boolean;
  /** The kind became secure with this block. */
  secured: boolean;
}

export interface RoundSummary {
  tasks: Task[];
  outcomes: Outcome[];
  points: number;
  blocks: BlockResult[];
}

export interface AnswerResult {
  /** nudge: one minute off, not counted; retry: wrong, the second try follows. */
  outcome: 'nudge' | 'retry' | Outcome;
  points: number;
  starEarned: boolean;
  /** Set when the task ended a block. */
  block: BlockResult | null;
  /** Set when the task ended the round. */
  roundComplete: RoundSummary | null;
}

export class Engine {
  constructor(
    readonly progress: Progress,
    private readonly rng: Rng = Math.random,
  ) {}

  get stars(): number {
    return Math.floor(this.progress.correctTotal / CORRECT_PER_STAR);
  }

  secure(kind: Kind): boolean {
    return this.progress.flawless[kind] >= SECURE_BLOCKS;
  }

  /** The task to show; starts a round if none is in progress. */
  position(): Position {
    const round = (this.progress.round ??= this.newRound());
    const index = round.outcomes.length;
    return { task: round.tasks[index], index, block: Math.floor(index / BLOCK), inBlock: index % BLOCK, secondTry: round.missed };
  }

  private newRound(): Round {
    const order = [...KINDS];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(this.rng() * (i + 1)));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return { tasks: order.flatMap((kind) => makeBlock(kind, this.rng)), outcomes: [], missed: false, nudged: false, points: 0, gained: [] };
  }

  answer(given: Answer, now: number): AnswerResult {
    const p = this.progress;
    const round = p.round;
    if (!round) throw new Error('answer without a task');
    const task = round.tasks[round.outcomes.length];
    p.lastAnswered = now;
    const result: AnswerResult = { outcome: 'retry', points: 0, starEarned: false, block: null, roundComplete: null };

    const verdict = judge(task, given);
    if (verdict === 'close' && !round.nudged) {
      round.nudged = true;
      result.outcome = 'nudge';
      return result;
    }
    if (verdict !== 'right' && !round.missed) {
      round.missed = true;
      return result;
    }

    const outcome: Outcome = verdict !== 'right' ? 'missed' : round.missed ? 'second' : 'first';
    result.outcome = outcome;
    result.points = outcome === 'first' ? POINTS_FIRST : outcome === 'second' ? POINTS_SECOND : 0;
    round.outcomes.push(outcome);
    round.missed = false;
    round.nudged = false;
    round.points += result.points;
    p.points += result.points;
    if (outcome === 'first') {
      p.correctTotal += 1;
      result.starEarned = p.correctTotal % CORRECT_PER_STAR === 0;
    }

    const done = round.outcomes.length;
    if (done % BLOCK === 0) {
      const flawless = round.outcomes.slice(-BLOCK).every((o) => o === 'first');
      if (flawless && !this.secure(task.kind)) {
        p.flawless[task.kind] += 1;
        round.gained.push(task.kind);
      }
      result.block = this.blockResult(round, done / BLOCK - 1);
    }
    if (done === round.tasks.length) {
      p.trophies += 1;
      result.roundComplete = {
        tasks: round.tasks,
        outcomes: round.outcomes,
        points: round.points,
        blocks: KINDS.map((_, block) => this.blockResult(round, block)),
      };
      p.round = null;
    }
    return result;
  }

  /** A finished block of the round. Every kind comes once per round: a kind that gained and is secure became so here. */
  private blockResult(round: Round, block: number): BlockResult {
    const kind = round.tasks[block * BLOCK].kind;
    const gained = round.gained.includes(kind);
    return {
      kind,
      flawless: round.outcomes.slice(block * BLOCK, (block + 1) * BLOCK).every((o) => o === 'first'),
      gained,
      secured: gained && this.secure(kind),
    };
  }
}
