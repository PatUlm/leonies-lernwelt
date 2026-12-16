import { SUGGESTION_PRIORITY, type ModuleStats, type Suggestion } from '../types';
import { Engine, ROUND_TASKS, SECURE_BLOCKS, type Progress } from './engine';
import { KINDS, type Kind } from './tasks';

/** Short names for the block banner, the round's result and the tile. */
export const KIND_NAMES: Record<Kind, string> = {
  type24: 'Uhrzeit eintippen',
  setDigital: 'Zeiger stellen',
  phraseDigital: 'Viertel und halb: Digitaluhr',
  phraseAnalog: 'Viertel und halb: Zeigeruhr',
  span: 'Minuten zählen',
  shift: 'Später und früher',
};

export const BADGE_NAMES: Record<Kind, string> = {
  type24: 'Die Uhrzeit am Vormittag und am Nachmittag tippst du schon sicher.',
  setDigital: 'Die Zeiger stellst du nach der Digitaluhr schon sicher.',
  phraseDigital: 'Viertel und halb liest du von der Digitaluhr schon sicher.',
  phraseAnalog: 'Viertel und halb liest du von der Zeigeruhr schon sicher.',
  span: 'Du kannst schon sicher ausrechnen, wie viele Minuten vergangen sind.',
  shift: 'Die Uhr stellst du schon sicher vor und zurück.',
};

/** Days without practice after which the module is suggested for a refresh. */
export const REFRESH_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

/** A round counts as started with its first answer (even one that was only "a little further"), not with the first task shown. */
function roundStarted(p: Progress): boolean {
  return p.round !== null && (p.round.outcomes.length > 0 || p.round.missed || p.round.nudged);
}

function suggestionFor(p: Progress, now: number): Suggestion {
  const { continueRound, refresh, practice } = SUGGESTION_PRIORITY;
  if (p.lastAnswered === null) return { priority: practice, label: 'Zeig, was du kannst' };
  if (roundStarted(p)) return { priority: continueRound, label: 'Durchgang fortsetzen' };
  if (now - p.lastAnswered >= REFRESH_AFTER_MS) return { priority: refresh, label: 'Uhrzeiten auffrischen' };
  return { priority: practice, label: 'Weiterüben' };
}

export function statsFromProgress(progress: Progress, now: number): ModuleStats {
  const engine = new Engine(progress);
  const secure = KINDS.filter((k) => engine.secure(k));
  const open = KINDS.find((k) => !engine.secure(k));
  return {
    stars: engine.stars,
    trophies: progress.trophies,
    badges: secure.map((k) => BADGE_NAMES[k]),
    nextGoal: open ? `Nächstes Ziel: ${KIND_NAMES[open]}` : 'Alles sicher gelernt',
    goals: {
      done: secure.length,
      total: KINDS.length,
      label: `${secure.length} von ${KINDS.length} Lernzielen sicher`,
      sweets: KINDS.map((k) => progress.flawless[k] / SECURE_BLOCKS),
    },
    round: roundStarted(progress) ? { done: progress.round!.outcomes.length, target: ROUND_TASKS, unit: 'Aufgaben' } : null,
    started: progress.lastAnswered !== null,
    lastPlayed: progress.lastAnswered,
    suggestion: suggestionFor(progress, now),
  };
}
