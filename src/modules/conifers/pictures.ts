// Needle and cone pictures for the "Nadelbäume" module.
// Flat inline SVGs (no ids, no styles) so several can share one page; drawn by
// code, the same every time. Nothing but the feature tells the trees apart:
// one green for all needles, the same slope for every twig, no cone next to
// needles and no needles next to a cone.

export type Conifer = 'tanne' | 'fichte' | 'kiefer' | 'laerche';

export const CONIFERS: readonly Conifer[] = ['tanne', 'fichte', 'kiefer', 'laerche'];

const GREEN = '#66bb6a';
const DARK = '#2e7d32';
const WOOD = '#7a5a44';
/** Every needle twig leans this far to the right of upright, in degrees. */
const TILT = 25;

type Point = readonly [number, number];

const n = (v: number) => String(Math.round(v * 10) / 10);
const at = ([x, y]: Point) => `${n(x)} ${n(y)}`;

/** The point `r` away from `from` in direction `deg`: 0 is up, 90 to the right. */
function polar([x, y]: Point, deg: number, r: number): Point {
  const a = (deg * Math.PI) / 180;
  return [x + Math.sin(a) * r, y - Math.cos(a) * r];
}

function line(from: Point, to: Point): string {
  return `M${at(from)}L${at(to)}`;
}

/** A needle with a pointed tip, widest in the middle. */
function pointed(base: Point, deg: number, length: number, half: number): string {
  const middle = polar(base, deg, length * 0.45);
  const corners = [polar(base, deg - 90, half * 0.6), polar(middle, deg - 90, half), polar(base, deg, length), polar(middle, deg + 90, half), polar(base, deg + 90, half * 0.6)];
  return `M${corners.map(at).join('L')}Z`;
}

function svg(cls: string, body: string): string {
  return `<svg viewBox="0 0 200 200" class="${cls}" aria-hidden="true">${body}</svg>`;
}

function twig(d: string, width: number): string {
  return `<path d="${d}" fill="none" stroke="${WOOD}" stroke-width="${width}" stroke-linecap="round"/>`;
}

/** Needles with round ends, each a dark line with a green one on top. */
function soft(d: string, width: number): string {
  return `<g fill="none" stroke-linecap="round"><path d="${d}" stroke="${DARK}" stroke-width="${n(width + 2.4)}"/>` +
    `<path d="${d}" stroke="${GREEN}" stroke-width="${width}"/></g>`;
}

function sharp(d: string): string {
  return `<path d="${d}" fill="${GREEN}" stroke="${DARK}" stroke-width="1.2" stroke-linejoin="round"/>`;
}

/** Flat needles with blunt ends, parted to the left and right of the twig; beside it one needle from below with its two white lines. */
function firNeedles(): string {
  const start: Point = [42, 186];
  const length = 158;
  const needles: string[] = [];
  for (let s = 12; s <= length - 6; s += 10.5) {
    const base = polar(start, TILT, s);
    const reach = 30 - 12 * (s / length) ** 2;
    for (const side of [-1, 1]) needles.push(line(base, polar(base, TILT + side * 74, reach)));
  }
  const tip = polar(start, TILT, length);
  for (const turn of [-38, 0, 38]) needles.push(line(tip, polar(tip, TILT + turn, 15)));
  const single = '<g transform="translate(158 182) rotate(8)">' +
    `<rect x="-9.5" y="-128" width="19" height="128" rx="9.5" fill="${GREEN}" stroke="${DARK}" stroke-width="3"/>` +
    '<path d="M-3.8 -114V-12M3.8 -114V-12" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/></g>';
  return svg('needle-svg', soft(needles.join(''), 4.4) + twig(line(start, tip), 5) + single);
}

/** Short pointed needles all around the twig like a bottle brush; beside it one slim needle with a sharp tip. */
function spruceNeedles(): string {
  const start: Point = [42, 186];
  const length = 158;
  const turns = [-72, 38, -30, 72, -52, 14, 52, -14];
  const needles: string[] = [];
  let i = 0;
  for (let s = 8; s <= length; s += 3.3, i++) {
    needles.push(pointed(polar(start, TILT, s), TILT + turns[i % turns.length], 23 - 7 * (s / length) ** 2, 3));
  }
  const tip = polar(start, TILT, length);
  for (const turn of [-25, 0, 25]) needles.push(pointed(tip, TILT + turn, 15, 3));
  const single = '<g transform="translate(158 182) rotate(8)">' +
    `<path d="M-5 0L-6 -62L0 -130L6 -62L5 0Z" fill="${GREEN}" stroke="${DARK}" stroke-width="3" stroke-linejoin="round"/>` +
    `<path d="M0 -12V-104" fill="none" stroke="${DARK}" stroke-width="1.6" stroke-linecap="round"/></g>`;
  return svg('needle-svg', twig(line(start, tip), 6) + sharp(needles.join('')) + single);
}

/** A few pairs of very long pointed needles well apart, each pair a V out of one small brown sheath, so "two together" can be counted. */
function pineNeedles(): string {
  const start: Point = [62, 194];
  const length = 104;
  /** Where on the twig, which way, how long. */
  const pairs: readonly (readonly [number, number, number])[] = [
    [20, -58, 78], [42, 52, 84], [64, -40, 88], [84, 36, 88], [104, 0, 86],
  ];
  const sheaths: string[] = [];
  const needles: string[] = [];
  for (const [s, turn, reach] of pairs) {
    const base = polar(start, TILT, s);
    const mouth = polar(base, TILT + turn, 11);
    sheaths.push(line(base, mouth));
    for (const spread of [-6.5, 6.5]) needles.push(pointed(mouth, TILT + turn + spread, reach, 2.3));
  }
  return svg('needle-svg',
    twig(line(start, polar(start, TILT, length)), 8) + sharp(needles.join('')) +
    `<path d="${sheaths.join('')}" fill="none" stroke="#8d5a2b" stroke-width="6.5" stroke-linecap="round"/>`);
}

/** Tufts of soft needles fanning out of short knobs like small brushes, well apart along a thin twig. */
function larchNeedles(): string {
  const start: Point = [40, 190];
  const length = 172;
  const needles: string[] = [];
  const knobs: string[] = [];
  [22, 68, 114, 160].forEach((s, i) => {
    const side = i % 2 ? 1 : -1;
    const out = TILT + side * 58;
    const knob = polar(polar(start, TILT, s), out, 8);
    knobs.push(`<circle cx="${n(knob[0])}" cy="${n(knob[1])}" r="5.5"/>`);
    for (let k = -5; k <= 5; k++) needles.push(line(knob, polar(knob, out + k * 15, k % 2 ? 22 : 27)));
  });
  return svg('needle-svg',
    twig(line(start, polar(start, TILT, length)), 5) + soft(needles.join(''), 2.2) + `<g fill="${WOOD}">${knobs.join('')}</g>`);
}

export const NEEDLE_SVG: Record<Conifer, string> = {
  tanne: firNeedles(),
  fichte: spruceNeedles(),
  kiefer: pineNeedles(),
  laerche: larchNeedles(),
};

/** The body of a cone standing on its stalk at 0|0: half its width at `u` of its length, from the stalk (0) to the tip (1). */
type Shape = (u: number) => number;

function outline(shape: Shape, length: number): string {
  const steps = 60;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    left.push(`${n(-shape(u))} ${n(-u * length)}`);
    right.unshift(`${n(shape(u))} ${n(-u * length)}`);
  }
  return `M${[...left, ...right].join('L')}Z`;
}

/** Rows of scales like roof tiles, their free edge towards the tip. */
function scales(shape: Shape, length: number, row: number, width: number): string {
  const arcs: string[] = [];
  for (let k = 0, s = row * 0.7; s < length - row * 0.4; k++, s += row) {
    const half = shape(s / length);
    const count = Math.max(1, Math.round((2 * half) / width));
    const w = (2 * half) / count;
    const shifted = k % 2 === 1 && count > 1;
    for (let i = 0; i < (shifted ? count - 1 : count); i++) {
      arcs.push(`M${n(-half + (shifted ? w / 2 : 0) + i * w)} ${n(-s)}q${n(w / 2)} ${n(-row * 0.8)} ${n(w)} 0`);
    }
  }
  return arcs.join('');
}

function closedCone(shape: Shape, length: number, row: number, width: number, fill: string, stroke: string): string {
  return `<path d="${outline(shape, length)}" fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>` +
    `<path d="${scales(shape, length, row, width)}" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>`;
}

function placed(x: number, y: number, turn: number, body: string): string {
  return `<g transform="translate(${x} ${y}) rotate(${turn})">${body}</g>`;
}

const BROWN = '#b07a3e';
const BROWN_DARK = '#5d3a1a';

/** A quarter circle: 1 at 0, 0 at 1. */
const arc = (t: number) => Math.sqrt(Math.max(0, 1 - t * t));

/** Long and slim, widest above the middle, running out to the tip. */
const spruceShape: Shape = (u) => 24 * Math.sin(Math.PI * (0.13 + 0.87 * u)) ** 0.7;
/** A roller as wide all the way, round on top like a candle. */
const firShape: Shape = (u) => 25 * (u < 0.1 ? 0.75 + 0.25 * arc((0.1 - u) / 0.1) : u > 0.84 ? arc((u - 0.84) / 0.16) : 1);
/** Small and nearly a ball. */
const larchShape: Shape = (u) => 21 * Math.sin(Math.PI * (0.1 + 0.88 * u)) ** 0.6;
/** Small and egg-shaped, widest near the stalk. */
const pineShape: Shape = (u) => 24 * Math.sin(Math.PI * (0.16 + 0.84 * u) ** 0.8) ** 0.75;

/** A small egg on a short stalk with few, coarse, angular scales: rows of zigzags, a knob in the middle of every scale. */
function pineCone(): string {
  const length = 62;
  const row = 13;
  const edges: string[] = [];
  const knobs: string[] = [];
  for (let k = 0, s = row * 0.75; s < length - row * 0.4; k++, s += row) {
    const half = pineShape(s / length);
    const count = Math.max(1, Math.round((2 * half) / 16));
    const w = (2 * half) / count;
    edges.push(`M${n(-half)} ${n(-s)}${`l${n(w / 2)} ${n(-row * 0.5)}l${n(w / 2)} ${n(row * 0.5)}`.repeat(count)}`);
    for (let i = 0; i < count; i++) knobs.push(`M${n(-half + (i + 0.5) * w)} ${n(-s + row * 0.2)}v0.1`);
  }
  return `<path d="M0 0V14" fill="none" stroke="${WOOD}" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="${outline(pineShape, length)}" fill="${BROWN}" stroke="${BROWN_DARK}" stroke-width="3" stroke-linejoin="round"/>` +
    `<path d="${edges.join('')}" fill="none" stroke="${BROWN_DARK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${knobs.join('')}" fill="none" stroke="${BROWN_DARK}" stroke-width="4" stroke-linecap="round"/>`;
}

/**
 * One cone per tree on a bare twig, which only shows where up is. Sizes
 * are true to each other: long against small is what the sheet tells apart.
 */
export const CONE_SVG: Record<Conifer, string> = {
  /** A big roller standing upright on the twig. */
  tanne: svg('cone-svg', twig('M14 170Q100 186 186 166', 8) + placed(100, 176, 0, closedCone(firShape, 134, 10.5, 12.5, BROWN, BROWN_DARK))),
  /** A long slim cone hanging down from the twig. */
  fichte: svg('cone-svg', twig('M14 32Q100 14 186 30', 8) + placed(100, 24, 180, closedCone(spruceShape, 156, 11, 12.5, BROWN, BROWN_DARK))),
  /** A small egg with coarse scales, standing off sideways below the twig. */
  kiefer: svg('cone-svg', twig('M14 82Q100 50 186 74', 8) + placed(98, 82, 158, pineCone())),
  /** Two small, round, light brown cones standing upright on a thin twig. */
  laerche: svg('cone-svg',
    twig('M14 122Q100 138 186 114M58 129l-6 -9M150 123l5 -9', 6) +
    placed(84, 130, -5, closedCone(larchShape, 46, 7.4, 9.5, '#e0bd8a', '#8a5a2b')) +
    placed(126, 128, 6, closedCone(larchShape, 46, 7.4, 9.5, '#e0bd8a', '#8a5a2b'))),
};

/** A conifer as children draw it, three tiers on a trunk: no tree of the sheet. */
function symbolTree(x: number, ground: number, height: number): string {
  // Each tier covers the top of the one below.
  const tier = (top: number, half: number, drop: number) =>
    `<path d="M${n(x)} ${n(ground - height * top)}L${n(x + half)} ${n(ground - height * drop)}H${n(x - half)}Z"/>`;
  const w = height * 0.3;
  return `<path d="M${n(x)} ${n(ground)}V${n(ground - height * 0.2)}" fill="none" stroke="${WOOD}" stroke-width="${n(height * 0.09)}"/>` +
    `<g fill="#a5d6a7" stroke="${DARK}" stroke-width="3" stroke-linejoin="round">${tier(0.66, w, 0.14)}${tier(0.86, w * 0.8, 0.4)}${tier(1, w * 0.58, 0.64)}</g>`;
}

/** Stage 3 while a question is open: a calm conifer forest, no tree of the four. */
export const FOREST_SVG = svg('forest-svg',
  symbolTree(48, 168, 104) + symbolTree(152, 168, 116) + symbolTree(100, 176, 150) +
  '<path d="M12 176H188" fill="none" stroke="#7cb342" stroke-width="5" stroke-linecap="round"/>');
