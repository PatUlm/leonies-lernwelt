import type { LearningModule } from '../types';
import { clock2Stats, mountClock2Game } from './game';

/** The clock of "Die Uhr" with a tick: here she shows what she can. */
const ICON = `<svg viewBox="-50 -50 100 100" aria-hidden="true">
  <circle r="44" fill="#fff" stroke="#1e3a5f" stroke-width="5"/>
  ${Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="-38" x2="0" y2="-32" stroke="#1e3a5f" stroke-width="3" transform="rotate(${i * 30})"/>`).join('')}
  <line x1="0" y1="0" x2="0" y2="-30" stroke="#f97316" stroke-width="5" stroke-linecap="round" transform="rotate(90)"/>
  <line x1="0" y1="0" x2="0" y2="-20" stroke="#2563eb" stroke-width="8" stroke-linecap="round" transform="rotate(247)"/>
  <circle r="5" fill="#1e3a5f"/>
  <circle cx="30" cy="30" r="19" fill="#16a34a" stroke="#fff" stroke-width="4"/>
  <path d="M21 30l6 7 12-13" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const clock2Module: LearningModule = {
  id: 'uhr2',
  title: 'Die Uhr 2',
  description: 'Zeig, was du mit der Uhr schon kannst.',
  icon: ICON,
  addedIn: '2026.12.1',
  stats: clock2Stats,
  mount: mountClock2Game,
};
