import type { QuizCourse } from '../../shared/quiz/course';
import {
  CONE_PARTNERS, CONE_STEPS, FACTS, FACT_EXCLUDED, FACT_STEPS, NAMES, NEEDLE_PARTNERS, NEEDLE_STEPS, type FactKey,
} from './content';
import { CONE_SVG, NEEDLE_SVG, FOREST_SVG, type Conifer } from './pictures';
import { THIS_IS, confirmation, explanation, help, mistake, question } from './texts';

export const conifersCourse: QuizCourse = {
  title: 'Nadelbäume',
  object: 'Nadelbäume',
  storageKey: 'nadelbaeume.progress.v1',
  cardClass: 'conifers-card',
  stages: [
    {
      name: 'Bäume an den Nadeln erkennen',
      badge: 'Vier Nadelbäume erkennst du sicher an den Nadeln.',
      steps: NEEDLE_STEPS,
      minDistinct: 4,
    },
    {
      name: 'Bäume am Zapfen erkennen',
      badge: 'Vier Nadelbäume erkennst du sicher am Zapfen.',
      steps: CONE_STEPS,
      minDistinct: 4,
    },
    {
      name: 'Besonderheiten der Nadelbäume',
      badge: 'Du weißt sicher, was an jedem Nadelbaum besonders ist.',
      steps: FACT_STEPS,
      // Every fact: the larch has only one, and the badge speaks of every tree.
      minDistinct: 7,
    },
  ],

  answer: (stage, key) => (stage === 3 ? FACTS[key as FactKey].tree : key),
  excluded: (stage, key, answer) => stage === 3 && (FACT_EXCLUDED[key as FactKey] ?? []).includes(answer as Conifer),
  partners: (stage, key) => (stage === 1 ? NEEDLE_PARTNERS[key as Conifer] : stage === 2 ? CONE_PARTNERS[key as Conifer] : []),
  // Needles and cone of one tree side by side, once both are explained.
  profiles: { stages: [1, 2] },
  profile(key) {
    const tree = key as Conifer;
    return {
      title: NAMES[tree],
      pictures: [{ html: NEEDLE_SVG[tree], caption: 'Nadeln' }, { html: CONE_SVG[tree], caption: 'Zapfen' }],
      text: [THIS_IS[tree]],
    };
  },

  card(task, answered) {
    if (task.stage === 1) return { html: NEEDLE_SVG[task.key as Conifer], label: 'Ein Zweig mit Nadeln' };
    if (task.stage === 2) return { html: CONE_SVG[task.key as Conifer], label: 'Ein Zweig mit Zapfen' };
    // Stage 3 asks for the tree: its picture comes only in the example and once answered.
    if (!answered && task.kind !== 'example') return { html: FOREST_SVG, label: 'Ein Nadelwald' };
    const { tree, shows } = FACTS[task.key as FactKey];
    return shows === 'cone'
      ? { html: CONE_SVG[tree], label: `Zapfen: ${NAMES[tree]}` }
      : { html: NEEDLE_SVG[tree], label: `Nadeln: ${NAMES[tree]}` };
  },
  option(_stage, answer) {
    const text = NAMES[answer as Conifer];
    return { html: `<span class="quiz-text">${text}</span>`, label: text };
  },
  textAnswers: () => true,
  question,
  explanation,
  help,
  mistake,
  confirmation,
  legend: `Nach dem HSU-Blatt „Nadelbäume“ (Klasse 3): Tanne, Fichte, Kiefer und Lärche. Stufe 1: zu einem Zweig mit
    Nadeln den Baum wählen – erst Kiefer, Lärche und Fichte, zuletzt die Tanne. Stufe 2: zum Zapfen den Baum wählen – erst
    Fichte, Tanne und Kiefer, zuletzt die Lärche. Stufe 3: sieben Besonderheiten vom Blatt („Welcher Nadelbaum wirft im
    Herbst seine Nadeln ab?“); das Bild des Baumes kommt erst nach der Antwort. Ähnliches steht bewusst nebeneinander
    (Tanne und Fichte). Hilfe in Stufe 1 und 2: woran man Nadeln oder Zapfen erkennt; in Stufe 3 verschwindet eine falsche
    Antwort. Zwischen den Aufgaben zeigt ein Einspieler einen Baum mit Nadeln und Zapfen nebeneinander, sobald beides
    erklärt ist, und in jeder neuen Sitzung einen zur Auffrischung. Die Form des ganzen Baumes folgt später.`,
};
