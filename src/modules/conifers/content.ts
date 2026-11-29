import type { Conifer } from './pictures';

/**
 * "Nadelbäume", from Leonie's HSU sheet on four conifers (Klasse 3):
 *
 *   stage 1: needles → tree   long needles in pairs: [die Kiefer] [die Lärche] [die Fichte]
 *   stage 2: cone → tree      a long cone hanging down: [die Fichte] [die Tanne] [die Kiefer]
 *   stage 3: fact → tree      "Welcher Nadelbaum wirft im Herbst seine Nadeln ab?": [die Lärche] …
 *
 * The shape of the whole tree comes later (BACKLOG.md).
 */
export const NAMES: Record<Conifer, string> = {
  tanne: 'die Tanne',
  fichte: 'die Fichte',
  kiefer: 'die Kiefer',
  laerche: 'die Lärche',
};

/** Stage 1: first the three that look nothing alike; the fir once the spruce is known. */
export const NEEDLE_STEPS: readonly (readonly Conifer[])[] = [['kiefer', 'laerche', 'fichte'], ['tanne']];
/** Stage 2: hanging against upright first; the larch, small like the pine and upright like the fir, last. */
export const CONE_STEPS: readonly (readonly Conifer[])[] = [['fichte', 'tanne', 'kiefer'], ['laerche']];

/** Needles easily mixed up: one of them is always offered once explained. */
export const NEEDLE_PARTNERS: Record<Conifer, readonly Conifer[]> = {
  tanne: ['fichte'],
  fichte: ['tanne'],
  kiefer: [],
  laerche: [],
};

/** Cones easily mixed up: upright against hanging, always; and the two small ones. */
export const CONE_PARTNERS: Record<Conifer, readonly Conifer[]> = {
  tanne: ['fichte'],
  fichte: ['tanne'],
  kiefer: ['laerche'],
  laerche: ['kiefer', 'tanne'],
};

/** Something special about a tree, as on the sheet. */
export interface Fact {
  tree: Conifer;
  /** Stage 3: the question. */
  question: string;
  /** Example, confirmation and mistake: the fact as a sentence. */
  sentence: string;
  /** The picture shown with the answer. */
  shows: 'needles' | 'cone';
}

export const FACTS = {
  l1: {
    tree: 'laerche',
    question: 'Welcher Nadelbaum wirft im Herbst seine Nadeln ab?',
    sentence: 'Nur die Lärche wirft im Herbst ihre Nadeln ab.',
    shows: 'needles',
  },
  t1: {
    tree: 'tanne',
    question: 'Welcher Nadelbaum ist beliebt als Christbaum?',
    sentence: 'Die Tanne ist beliebt als Christbaum.',
    shows: 'needles',
  },
  k1: {
    tree: 'kiefer',
    question: 'Bei welchem Nadelbaum wachsen die Nadeln nur in der oberen Hälfte des Baumes?',
    sentence: 'Bei der Kiefer wachsen die Nadeln nur in der oberen Hälfte des Baumes.',
    shows: 'needles',
  },
  f1: {
    tree: 'fichte',
    question: 'Welcher Nadelbaum ist der häufigste?',
    sentence: 'Die Fichte ist der häufigste Nadelbaum und der wichtigste Holzlieferant.',
    shows: 'needles',
  },
  t2: {
    tree: 'tanne',
    question: 'Bei welchem Nadelbaum fallen die Schuppen der Zapfen einzeln ab?',
    sentence: 'Bei der Tanne fallen die Schuppen der Zapfen einzeln ab.',
    shows: 'cone',
  },
  k2: {
    tree: 'kiefer',
    question: 'Bei welchem Nadelbaum können sich die Zapfen öffnen und schließen?',
    sentence: 'Die Zapfen der Kiefer können sich öffnen und schließen.',
    shows: 'cone',
  },
  f2: {
    tree: 'fichte',
    question: 'Bei welchem Nadelbaum stechen die Nadeln?',
    sentence: 'Die Nadeln der Fichte sind spitz und stechen.',
    shows: 'needles',
  },
} as const satisfies Record<string, Fact>;

export type FactKey = keyof typeof FACTS;

/** Stage 3: one fact per tree first, the larch, the fir and the pine before the spruce; then the second ones. */
export const FACT_STEPS: readonly (readonly FactKey[])[] = [['l1', 't1', 'k1'], ['f1', 't2'], ['k2', 'f2']];

/** Stage 3, after a mistake: the first fact of the tree chosen, explained before any second one. */
export const FIRST_FACT: Record<Conifer, FactKey> = { laerche: 'l1', tanne: 't1', kiefer: 'k1', fichte: 'f1' };

/**
 * Stage 3: trees that never stand next to a question. The sheet calls the
 * needles of the pine "spitz", too: not offered where the spruce stings.
 */
export const FACT_EXCLUDED: Partial<Record<FactKey, readonly Conifer[]>> = { f2: ['kiefer'] };
