import { readJson, remove, writeJson } from '../../shared/storage';
import { ROUND_TASKS, SECURE_BLOCKS, freshProgress, type Outcome, type Progress, type Round } from './engine';
import { BLOCK, KINDS, parseTask, type Task } from './tasks';

const KEY = 'clock2.progress.v1';

type Raw = Record<string, unknown>;

function isRecord(v: unknown): v is Raw {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : fallback;
}

function isOutcome(v: unknown): v is Outcome {
  return v === 'first' || v === 'second' || v === 'missed';
}

/** A round in progress, or null unless it is a whole one: every kind once, in blocks of three. */
function round(raw: unknown): Round | null {
  if (!isRecord(raw) || !Array.isArray(raw.tasks) || !Array.isArray(raw.outcomes)) return null;
  const tasks = raw.tasks.map(parseTask);
  if (tasks.length !== ROUND_TASKS || tasks.some((t) => t === null)) return null;
  const whole = tasks as Task[];
  if (whole.some((t, i) => t.kind !== whole[i - (i % BLOCK)].kind)) return null;
  const kinds = KINDS.map((_, block) => whole[block * BLOCK].kind);
  if (new Set(kinds).size !== KINDS.length) return null;
  if (raw.outcomes.length >= ROUND_TASKS || !raw.outcomes.every(isOutcome)) return null;
  const finished = kinds.slice(0, Math.floor(raw.outcomes.length / BLOCK));
  return {
    tasks: whole,
    outcomes: raw.outcomes,
    missed: raw.missed === true,
    nudged: raw.nudged === true,
    points: num(raw.points, 0),
    gained: Array.isArray(raw.gained) ? finished.filter((k) => (raw.gained as unknown[]).includes(k)) : [],
  };
}

/**
 * Progress can come from another device via the server, so every field is
 * checked: only known fields with valid values are taken over.
 */
export function sanitizeProgress(raw: unknown): Progress {
  const fresh = freshProgress();
  if (!isRecord(raw) || raw.version !== 1) return fresh;
  const flawless = isRecord(raw.flawless) ? raw.flawless : {};
  for (const kind of KINDS) fresh.flawless[kind] = num(flawless[kind], 0, 0, SECURE_BLOCKS);
  return {
    ...fresh,
    lastAnswered: typeof raw.lastAnswered === 'number' ? num(raw.lastAnswered, 0) : null,
    points: num(raw.points, 0),
    correctTotal: num(raw.correctTotal, 0),
    trophies: num(raw.trophies, 0),
    round: round(raw.round),
  };
}

export function loadProgress(): Progress {
  return sanitizeProgress(readJson<unknown>(KEY));
}

export function saveProgress(p: Progress): void {
  writeJson(KEY, p);
}

export function clearProgress(): void {
  remove(KEY);
}
