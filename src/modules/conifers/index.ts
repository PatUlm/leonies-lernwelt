import { mountQuiz, quizStats } from '../../shared/quiz/game';
import type { LearningModule } from '../types';
import { conifersCourse } from './course';

/** A twig with needles on both sides and a cone hanging from it. */
const ICON = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <path d="M10 30L28 12M10 30L14 8M26 28L42 10M26 28L28 6M42 26L58 8M42 26L44 4M58 24L72 8M58 24L60 4M20 29L8 46M36 27L24 46M52 25L42 44M82 21L92 34"
    fill="none" stroke="#2e7d32" stroke-width="5" stroke-linecap="round"/>
  <path d="M6 31Q50 20 94 20" fill="none" stroke="#7a5a44" stroke-width="5" stroke-linecap="round"/>
  <path d="M56 24C74 30 82 58 74 84C70 94 62 94 58 84C50 58 50 34 56 24Z" fill="#b07a3e" stroke="#5d3a1a" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M56 42q5 -7 10 0q5 -7 10 0M55 56q6 -7 11 0q5 -7 11 0M57 70q5 -7 9 0q5 -7 9 0" fill="none" stroke="#5d3a1a" stroke-width="2" stroke-linecap="round"/>
</svg>`;

export const conifersModule: LearningModule = {
  id: 'nadelbaeume',
  title: 'Nadelbäume',
  description: 'Tanne, Fichte, Kiefer und Lärche: Welcher Baum hat diese Nadeln und diese Zapfen?',
  icon: ICON,
  addedIn: '2026.11.11',
  stats: () => quizStats(conifersCourse),
  mount: (root, ctx) => mountQuiz(conifersCourse, root, ctx),
};
