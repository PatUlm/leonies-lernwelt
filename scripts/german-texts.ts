/**
 * Every German sentence the app reads aloud by itself that is the same for
 * every child: the guided examples (fixed lists), the help and the fixed
 * sentences. Built with the functions the games use, in the form they are
 * spoken (src/shared/spoken.ts), for scripts/render-german.ts.
 */
import { Engine as ArticleEngine, EXAMPLE_KEYS, STAGES as ARTICLE_STAGES, freshProgress as freshArticles } from '../src/modules/articles/engine';
import { explanation, help as articleHelp } from '../src/modules/articles/texts';
import { NOUNS } from '../src/modules/articles/words';
import type { DayContext } from '../src/modules/clock/daytime';
import { DAY_TRACKS, MIXED_TRACKS, TRACKS, TRACK_TIERS, exampleTimes, modeOf, setStep } from '../src/modules/clock/engine';
import { exampleMessage, explainExample, helpText, withContext } from '../src/modules/clock/hints';
import type { Task as EnglishTask } from '../src/modules/english/engine';
import { SHAPE_NOTE, VARIANT_INTROS, example, help as englishHelp } from '../src/modules/english/texts';
import { WORDS } from '../src/modules/english/words';
import { STAGES as HOWMANY_STAGES, exampleKeys as howManyExampleKeys, parseKey as parseHowMany } from '../src/modules/howmany/engine';
import {
  BUILD_PROMPT, CHOOSE_PROMPT, COMPLETE_HELP, HINTS as HOWMANY_HINTS, MARKED_CARD, explanation as howManyExample, help as howManyHelp,
  mistake as howManyMistake, reveal as howManyReveal,
} from '../src/modules/howmany/texts';
import {
  BACK_EXAMPLE, CHOOSE_EXAMPLE, EXAMPLES, PROBE_EXAMPLE, STAGES as INVERSE_STAGES, formOf, levelOf, stepsOf, type Problem, type Stage as InverseStage,
} from '../src/modules/inverse/engine';
import {
  CHOOSE_HELP, CHOOSE_QUESTION, CHOOSE_RIGHT, CHOOSE_WRONG, EXAMPLE_TYPE, HINTS, chooseExample, exampleText,
  help as inverseHelp, question as inverseQuestion,
} from '../src/modules/inverse/texts';
import { VALUES } from '../src/modules/notes/content';
import { Engine as NotesEngine, STAGES as NOTES_STAGES, exampleKeys, freshProgress as freshNotes } from '../src/modules/notes/engine';
import {
  LISTEN_INTRO, LOOKS, MISSING, PRAISE, QUESTIONS, ROW_FULL, ROW_HELP, RULES, TOO_LONG, TOO_SHORT, explanation as notesExample,
} from '../src/modules/notes/texts';
import { conifersCourse } from '../src/modules/conifers/course';
import { forestRulesCourse } from '../src/modules/forestrules/course';
import { leavesCourse } from '../src/modules/leaves/course';
import { treeCourse } from '../src/modules/tree/course';
import { MARKED_IS_RIGHT } from '../src/shared/game/texts';
import { Engine as QuizEngine, exampleKeys as quizExampleKeys, freshProgress as freshQuiz, stageNumbers } from '../src/shared/quiz/engine';
import { ONE_GONE, PRAISE as QUIZ_PRAISE } from '../src/shared/quiz/texts';
import type { SpeechPart } from '../src/shared/speech';
import { spokenGerman } from '../src/shared/spoken';

export interface GermanText {
  /** The spoken form, as the app looks it up. */
  text: string;
  /** Where it comes from, for the listening page. */
  source: string;
}

/** The German parts of a message: English words are recorded on their own. */
function german(parts: SpeechPart[]): string[] {
  return parts.filter((p): p is string => typeof p === 'string');
}

export function germanTexts(): GermanText[] {
  const all = new Map<string, string>();
  const add = (source: string, ...texts: string[]) => {
    for (const t of texts) {
      const text = spokenGerman(t);
      if (text && !all.has(text)) all.set(text, source);
    }
  };

  add('alle: Beispiel', MARKED_IS_RIGHT);

  // Der, die, das
  const articles = new ArticleEngine(freshArticles(Date.now()));
  for (const stage of ARTICLE_STAGES) {
    for (const key of EXAMPLE_KEYS[stage]) add(`Deutsch ${stage}: Beispiel`, explanation(articles.makeTask(stage, 'example', key)!));
  }
  for (const stage of [1, 2] as const) {
    for (const noun of NOUNS) add(`Deutsch ${stage}: Hilfe`, articleHelp(articles.makeTask(stage, 'practice', noun.word)!));
  }
  add('Deutsch 3: Hilfe', articleHelp(articles.makeTask(3, 'practice', 'w:Tisch')!), articleHelp(articles.makeTask(3, 'practice', 's:0')!));
  add('Deutsch 4: Hilfe', articleHelp(articles.makeTask(4, 'practice', EXAMPLE_KEYS[4][0])!));

  // Uhr: examples with the time of day in front, as on screen
  for (const track of TRACKS) {
    const mode = modeOf(track);
    for (const tier of TRACK_TIERS[track]) {
      const hourOnly = mode === 'set' && setStep(tier) >= 60;
      for (const { time, context } of exampleTimes(track, tier)) {
        const message = exampleMessage(explainExample({ track, time, context, hourOnly }), mode);
        add(`Uhr ${track} ${tier}: Beispiel`, withContext(context, time, message));
      }
      // Help: the time of day stands above it in the time-of-day tracks, and in the others once it is mixed in.
      const all: DayContext[] = ['afternoon', 'forenoon', 'evening', 'noon', 'night'];
      const contexts: (DayContext | undefined)[] = DAY_TRACKS.includes(track) ? all : MIXED_TRACKS.includes(track) ? [undefined, ...all] : [undefined];
      for (const context of contexts) {
        const spoken = helpText({ track, mode, context, hourOnly }, '').spoken;
        // At night the sentence depends on the minute: "Mitternacht" or "kurz nach Mitternacht".
        for (const minute of context === 'night' ? [0, 30] : [0]) add(`Uhr ${track} ${tier}: Hilfe`, withContext(context, { hour: 12, minute }, spoken));
      }
    }
  }

  // Umkehraufgaben: examples, questions, help and hints
  const front = ([total, part]: readonly [number, number]): Problem => ({ total, part, shape: 'front' });
  // An example explains line by line.
  const exampleLines = (stage: InverseStage, problem: Problem, probe = false) => {
    for (const step of stepsOf({ form: formOf(stage), problem, probe })) add(`Umkehr ${stage}: Beispiel`, exampleText(stage, problem, step));
  };
  for (const stage of INVERSE_STAGES) {
    for (const example of EXAMPLES[levelOf(stage)]) exampleLines(stage, front(example));
  }
  exampleLines(BACK_EXAMPLE.stage, BACK_EXAMPLE.problem);
  add(`Umkehr ${CHOOSE_EXAMPLE.stage}: Beispiel`, chooseExample(CHOOSE_EXAMPLE.problem));
  exampleLines(PROBE_EXAMPLE.stage, PROBE_EXAMPLE.problem, true);
  add('Umkehr: Beispiel', EXAMPLE_TYPE);
  // Two lines without a ten to cross, from a round ten and over the ten; one line; directly with the check sum.
  const lines = [
    ...stepsOf({ form: 1, problem: front(EXAMPLES[1][0]), probe: false }),
    ...stepsOf({ form: 1, problem: front(EXAMPLES[2][0]), probe: false }),
    ...stepsOf({ form: 1, problem: front(EXAMPLES[3][0]), probe: false }),
    ...stepsOf({ form: 2, problem: front(EXAMPLES[1][0]), probe: false }),
    ...stepsOf({ form: 3, problem: front(EXAMPLES[1][0]), probe: true }),
  ];
  for (const step of lines) {
    add('Umkehr: Frage', inverseQuestion(step));
    add('Umkehr: Hilfe', inverseHelp(step));
  }
  for (const step of lines.filter((s) => s.kind === 'line' || s.kind === 'direct')) add('Umkehr: Frage', `${CHOOSE_RIGHT} ${inverseQuestion(step)}`);
  add('Umkehr: Frage', CHOOSE_QUESTION);
  add('Umkehr: Hilfe', CHOOSE_HELP, CHOOSE_WRONG, ...Object.values(HINTS));

  // Farben, Zahlen, Tiere: the German parts around the English word
  for (const word of WORDS) {
    for (const isNew of [true, false]) add('Englisch: Beispiel', ...german(example({ word, isNew } as EnglishTask)));
    for (const variant of ['listen', 'read', 'word'] as const) {
      for (const dropped of [false, true]) add('Englisch: Hilfe', ...german(englishHelp({ word, variant } as EnglishTask, true, dropped)));
    }
  }
  add('Englisch: Beispiel', ...Object.values(VARIANT_INTROS));
  add('Englisch: Frage', SHAPE_NOTE);

  // How many?: the German parts around the English words and sentences
  for (const stage of HOWMANY_STAGES) {
    for (const key of howManyExampleKeys(stage)) add(`How many ${stage}: Beispiel`, ...german(howManyExample(stage, parseHowMany(key)!)));
  }
  add('How many: Beispiel', MARKED_CARD);
  add('How many: Frage', CHOOSE_PROMPT, BUILD_PROMPT, COMPLETE_HELP);
  add('How many: Hilfe', ...Object.values(HOWMANY_HINTS));
  for (const one of [true, false]) {
    for (const role of ['there', 'verb', 'number', 'noun'] as const) add('How many: Hilfe', howManyHelp(role, one));
    for (const stage of [1, 2] as const) add('How many: Hilfe', ...german(howManyMistake(stage, parseHowMany(one ? 'ghost:1' : 'ghost:2')!)));
  }
  add('How many: Hilfe', ...german(howManyReveal(parseHowMany('ghost:1')!)));
  add('How many: Lob', ...['Richtig!', 'Genau!', 'Gemeinsam geschafft!']);

  // Notenwerte: every message is made of fixed sentences
  const notes = new NotesEngine(freshNotes(Date.now()));
  for (const stage of NOTES_STAGES) {
    for (const key of exampleKeys(stage)) add(`Noten ${stage}: Beispiel`, ...notesExample(notes.makeTask(stage, 'example', key)!));
    add(`Noten ${stage}: Frage`, QUESTIONS[stage]);
  }
  add('Noten: Regel', ...VALUES.map((v) => RULES[v]), ...VALUES.map((v) => LOOKS[v]));
  add('Noten 3: Hilfe', ROW_HELP, ROW_FULL, TOO_SHORT, TOO_LONG, ...VALUES.map((v) => MISSING[v]));
  add('Noten: Lob', ...PRAISE, 'Gemeinsam geschafft!');
  add('Noten: Anhören', ...LISTEN_INTRO);

  // HSU: every message of a quiz is made of fixed sentences; a mistake repeats sentences of examples and help.
  for (const course of [treeCourse, leavesCourse, conifersCourse, forestRulesCourse]) {
    const progress = freshQuiz(course, Date.now());
    progress.stages.forEach((s) => Object.assign(s, { unlocked: true, steps: 9 }));
    const quiz = new QuizEngine(course, progress);
    for (const stage of stageNumbers(course)) {
      for (const key of quizExampleKeys(course, stage)) {
        const task = quiz.makeTask(stage, 'practice', key);
        add(`${course.title} ${stage}: Beispiel`, ...course.explanation(task));
        add(`${course.title} ${stage}: Frage`, ...course.question(task), ...(course.read?.(task) ?? []));
        add(`${course.title} ${stage}: Hilfe`, ...(course.help(task) ?? [ONE_GONE]));
        add(`${course.title} ${stage}: Antwort`, ...course.confirmation('Genau!', task).slice(1));
        for (const chosen of quiz.distractorPool(stage, key)) add(`${course.title} ${stage}: Fehler`, ...course.mistake(task, chosen));
      }
    }
    const profiled = course.profiles?.stages ?? [];
    for (const key of profiled.length ? quizExampleKeys(course, profiled[profiled.length - 1]) : []) {
      add(`${course.title}: Steckbrief`, ...course.profile!(key).text);
    }
    add(`${course.title}: Lob`, ...QUIZ_PRAISE, 'Genau!', 'Gemeinsam geschafft!');
  }
  return [...all].map(([text, source]) => ({ text, source }));
}
