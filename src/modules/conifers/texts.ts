import { ANSWER_FOLLOWS } from '../../shared/game/texts';
import type { Text } from '../../shared/quiz/course';
import type { Task } from '../../shared/quiz/engine';
import { FACTS, FIRST_FACT, type FactKey } from './content';
import type { Conifer } from './pictures';

/**
 * Everything the child reads or hears in "Nadelbäume": fixed sentences, each
 * recorded on its own (scripts/german-texts.ts). What sets needles or a cone
 * apart, in the words of the sheet, and the tree; "kurz" only describes what
 * the picture shows.
 */

/** Stage 1: how to tell the needles. */
export const NEEDLES: Record<Conifer, string> = {
  kiefer: 'Lange, spitze Nadeln, immer zu zweit: die Kiefer.',
  laerche: 'Weiche Nadeln in kleinen Büscheln: die Lärche.',
  fichte: 'Kurze, spitze Nadeln, die stechen: die Fichte.',
  tanne: 'Flache, weiche Nadeln mit zwei weißen Linien unten: die Tanne.',
};

/** Stage 2: how to tell the cone. */
export const CONE: Record<Conifer, string> = {
  fichte: 'Ein langer Zapfen, der nach unten hängt: die Fichte.',
  tanne: 'Der Zapfen steht aufrecht wie eine Kerze: die Tanne.',
  kiefer: 'Ein kleiner Zapfen, der sich öffnen und schließen kann: die Kiefer.',
  laerche: 'Kleine, runde, hellbraune Zapfen, die nach oben wachsen: die Lärche.',
};

/** "von der Tanne". */
const FROM: Record<Conifer, string> = {
  tanne: 'von der Tanne',
  fichte: 'von der Fichte',
  kiefer: 'von der Kiefer',
  laerche: 'von der Lärche',
};

export const ARE_NEEDLES = Object.fromEntries(
  Object.entries(FROM).map(([tree, from]) => [tree, `Das sind Nadeln ${from}.`]),
) as Record<Conifer, string>;

/** The larch shows two cones. */
export const IS_CONE = Object.fromEntries(
  Object.entries(FROM).map(([tree, from]) => [tree, tree === 'laerche' ? `Das sind Zapfen ${from}.` : `Das ist ein Zapfen ${from}.`]),
) as Record<Conifer, string>;

/** The profile: needles and cone of one tree side by side. */
export const THIS_IS: Record<Conifer, string> = {
  tanne: 'Das ist die Tanne.',
  fichte: 'Das ist die Fichte.',
  kiefer: 'Das ist die Kiefer.',
  laerche: 'Das ist die Lärche.',
};

export const QUESTIONS = {
  1: 'Welcher Nadelbaum hat solche Nadeln?',
  2: 'Welcher Nadelbaum hat solche Zapfen?',
} as const;

function looks(stage: number): Record<Conifer, string> {
  return stage === 1 ? NEEDLES : CONE;
}

function fact(key: string): string {
  return FACTS[key as FactKey].sentence;
}

export function question(task: Task): Text {
  return [task.stage === 3 ? FACTS[task.key as FactKey].question : QUESTIONS[task.stage as 1 | 2]];
}

export function explanation(task: Task): Text {
  return [task.stage === 3 ? fact(task.key) : looks(task.stage)[task.key as Conifer], ANSWER_FOLLOWS];
}

/** Stages 1 and 2: how to tell the picture; stage 3 takes one wrong answer away. */
export function help(task: Task): Text | null {
  return task.stage === 3 ? null : [looks(task.stage)[task.key as Conifer]];
}

export function mistake(task: Task, chosen: string): Text {
  if (task.stage === 3) return [fact(FIRST_FACT[chosen as Conifer]), fact(task.key)];
  const by = looks(task.stage);
  return [by[chosen as Conifer], by[task.key as Conifer]];
}

export function confirmation(lead: string, task: Task): Text {
  if (task.stage === 3) return [lead, fact(task.key)];
  return [lead, (task.stage === 1 ? ARE_NEEDLES : IS_CONE)[task.key as Conifer]];
}
