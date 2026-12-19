import { expect, test, type Locator, type Page } from '@playwright/test';

/** A fixed round, block after block: typing, setting, phrases from the digital and the analog clock, spans, shifts. */
const ROUND = [
  { kind: 'type24', day: 20 * 60 + 15 },
  { kind: 'type24', day: 8 * 60 + 5 },
  { kind: 'type24', day: 12 * 60 + 20 },
  { kind: 'setDigital', day: 15 * 60 },
  { kind: 'setDigital', day: 9 * 60 + 30 },
  { kind: 'setDigital', day: 21 * 60 + 10 },
  { kind: 'phraseDigital', day: 20 * 60 + 45 },
  { kind: 'phraseDigital', day: 12 * 60 + 30 },
  { kind: 'phraseDigital', day: 13 * 60 + 15 },
  { kind: 'phraseAnalog', dial: 8 * 60 + 30 },
  { kind: 'phraseAnalog', dial: 3 * 60 + 15 },
  { kind: 'phraseAnalog', dial: 11 * 60 + 45 },
  { kind: 'span', from: 8 * 60 + 50, minutes: 25 },
  { kind: 'span', from: 3 * 60, minutes: 10 },
  { kind: 'span', from: 11 * 60 + 40, minutes: 30 },
  { kind: 'shift', from: 3 * 60, delta: 20 },
  { kind: 'shift', from: 20, delta: -30 },
  { kind: 'shift', from: 10 * 60, delta: 25 },
];

interface Stored {
  /** How the first tasks ended, if not all right at the first try. */
  outcomes?: string[];
  missed?: boolean;
  points?: number;
  gained?: string[];
  flawless?: Record<string, number>;
}

/**
 * Fresh device playing locally, in the fixed round with its first `done` tasks
 * right at the first try. The banner of the block is closed.
 */
async function startExam(page: Page, done = 0, stored: Stored = {}): Promise<void> {
  await page.goto('/');
  await page.evaluate(async ({ round, done, stored }) => {
    localStorage.clear();
    const load = (path: string) => import(/* @vite-ignore */ path);
    const { freshProgress } = await load('/src/modules/clock2/engine.ts');
    const { saveProgress } = await load('/src/modules/clock2/storage.ts');
    const { sync } = await load('/src/shared/sync.ts');
    const p = freshProgress();
    p.round = {
      tasks: round,
      outcomes: stored.outcomes ?? round.slice(0, done).map(() => 'first'),
      missed: stored.missed ?? false,
      nudged: false,
      points: stored.points ?? done * 10,
      gained: stored.gained ?? [],
    };
    Object.assign(p.flawless, stored.flawless);
    p.correctTotal = p.round.outcomes.filter((o: string) => o === 'first').length;
    if (done || p.round.missed) p.lastAnswered = Date.now();
    saveProgress(p);
    sync.playLocally();
  }, { round: ROUND, done, stored });
  await page.goto('/#/mathe/uhr2');
  await expect(page.locator('.block-banner')).toBeVisible();
  await page.locator('.block-banner').click();
  await expect(page.locator('.block-banner')).toBeHidden();
}

const message = (page: Page) => page.locator('.message');

async function tapDigits(page: Page, digits: string): Promise<void> {
  for (const d of digits) await page.locator('.key-digit', { hasText: new RegExp(`^${d}$`) }).click();
}

/** Types a time: the hour, "Minuten", the minutes, "Fertig". */
async function typeTime(page: Page, hour: string, minute: string): Promise<void> {
  await tapDigits(page, hour);
  await page.locator('.key-submit', { hasText: 'Minuten' }).click();
  await tapDigits(page, minute);
  await page.locator('.key-submit', { hasText: 'Fertig' }).click();
}

/** Drags from one point of the clock to another, both as angle (clockwise from 12) and distance from the centre in the clock's own units. */
async function drag(page: Page, clock: Locator, from: [number, number], to: [number, number]): Promise<void> {
  const box = (await clock.boundingBox())!;
  const scale = Math.min(box.width, box.height) / 200;
  const at = ([angle, r]: [number, number]) => {
    const rad = ((angle - 90) * Math.PI) / 180;
    return [box.x + box.width / 2 + r * scale * Math.cos(rad), box.y + box.height / 2 + r * scale * Math.sin(rad)] as const;
  };
  await page.mouse.move(...at(from));
  await page.mouse.down();
  // On the way round the dial, not straight across it.
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(...at([from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]));
  }
  await page.mouse.up();
}

test('the Mathe area offers "Die Uhr 2" with six sweets, and the round starts with the name of its first block', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.clear();
    const { sync } = await import(/* @vite-ignore */ '/src/shared/sync.ts' as string);
    sync.playLocally();
  });
  await page.goto('/#/mathe');
  const tile = page.locator('.module-tile', { hasText: 'Die Uhr 2' });
  await expect(tile.locator('.module-desc')).toHaveText('Zeig, was du mit der Uhr schon kannst.');
  await expect(tile.locator('.goal')).toHaveCount(6);
  await expect(tile.locator('.module-level')).toHaveText('0 von 6 Lernzielen sicher');
  await tile.click();
  await expect(page.locator('.block-banner .banner-count')).toHaveText('Block 1 von 6');
  // It leaves on its own.
  await expect(page.locator('.block-banner')).toBeHidden({ timeout: 5000 });
  await expect(page.locator('.round-label')).toHaveText('Block 1 von 6 · Aufgabe 1 von 3');
  // A test: no help and nothing to read aloud.
  await expect(page.getByRole('button', { name: 'Hilfe' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Vorlesen' })).toBeHidden();
  // Looking at the first task stores nothing: the round is saved with the first answer.
  expect(await page.evaluate(() => localStorage.getItem('lernwelt.clock2.progress.v1'))).toBeNull();
  await page.goto('/#/mathe');
  await expect(tile.locator('.module-start')).toHaveText('Starten');
});

test('a double tap on "Fertig" does not use up the second try', async ({ page }) => {
  await startExam(page);
  await tapDigits(page, '8');
  await page.locator('.key-submit', { hasText: 'Minuten' }).click();
  await tapDigits(page, '15');
  await page.locator('.key-submit', { hasText: 'Fertig' }).dblclick();
  await expect(message(page)).toHaveText('Das stimmt noch nicht. Probier es noch einmal.');
  await expect(page.locator('.next')).toBeHidden();

  // The same with the hands: 12:00 is wrong for 15:00.
  await startExam(page, 3);
  await page.locator('.check').dblclick();
  await expect(message(page)).toHaveText('Das stimmt noch nicht. Probier es noch einmal.');
  await expect(page.locator('.next')).toBeHidden();
});

test('Enter on the way back leaves without sending the typed time', async ({ page }) => {
  await startExam(page);
  await tapDigits(page, '8');
  await page.locator('.key-submit', { hasText: 'Minuten' }).click();
  await tapDigits(page, '15');
  await page.locator('.back').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.module-tile', { hasText: 'Die Uhr 2' })).toBeVisible();
  const round = await page.evaluate(() => JSON.parse(localStorage.getItem('lernwelt.clock2.progress.v1')!).round);
  expect(round.missed).toBe(false);
  expect(round.outcomes).toEqual([]);
});

test('landscape screens: "Weiter" keeps clear of the clocks, and every hour stays in reach on a short one', async ({ page }) => {
  // A tablet held sideways: after two mistakes the right-hand clock shows the answer next to "Weiter".
  await page.setViewportSize({ width: 1024, height: 768 });
  await startExam(page, 15);
  await page.locator('.check').click();
  await expect(message(page)).toHaveText('Das stimmt noch nicht. Probier es noch einmal.');
  await page.locator('.check').click();
  await expect(page.locator('.next')).toBeVisible();
  const clock = (await page.locator('.exam-clock.shown').boundingBox())!;
  const next = (await page.locator('.next').boundingBox())!;
  expect(clock.x + clock.width).toBeLessThanOrEqual(next.x);

  // A small laptop: all twelve hours lie inside the window.
  await page.setViewportSize({ width: 960, height: 540 });
  await startExam(page, 6);
  for (const button of [page.locator('.phrase-hour').first(), page.locator('.phrase-hour').last()]) {
    const box = (await button.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(540);
  }
  await page.locator('.phrase-word', { hasText: /^Viertel vor$/ }).click();
  await page.locator('.phrase-hour', { hasText: /^9$/ }).click();
  await expect(message(page)).toHaveText('Richtig!');
});

test('a task left after the first mistake comes back with one try left', async ({ page }) => {
  await startExam(page, 0, { missed: true });
  await expect(message(page)).toHaveText('Du hast noch einen Versuch.');
  await typeTime(page, '8', '15');
  await expect(message(page)).toHaveText('Richtig ist 20:15 Uhr.');
});

test('typing the time: the wrong half of the day gets a second try with the entry kept', async ({ page }) => {
  await startExam(page);
  await expect(page.locator('.exam-board .clock')).toHaveAttribute('data-time', '8:15');
  await expect(page.locator('.half-word')).toHaveText('Nachmittag');
  await expect(message(page)).toHaveText('Tippe die Uhrzeit.');

  await typeTime(page, '8', '15');
  await expect(message(page)).toHaveText('Das stimmt noch nicht. Probier es noch einmal.');
  await expect(page.locator('.time-field')).toHaveText(['8', '15']);

  // Only the hour is corrected.
  await page.getByRole('button', { name: 'Stunde' }).click();
  await page.locator('.key-back').click();
  await tapDigits(page, '20');
  await page.locator('.key-submit', { hasText: 'Minuten' }).click();
  await page.locator('.key-submit', { hasText: 'Fertig' }).click();
  await expect(message(page)).toHaveText('Jetzt stimmt es!');

  // On to the next task on its own; no banner within the block.
  await expect(page.locator('.exam-board .clock')).toHaveAttribute('data-time', '8:05', { timeout: 10_000 });
  await expect(page.locator('.half-word')).toHaveText('Vormittag');
  await expect(page.locator('.block-banner')).toBeHidden();
  await expect(page.locator('.round-label')).toHaveText('Block 1 von 6 · Aufgabe 2 von 3');
  await typeTime(page, '08', '05');
  await expect(message(page)).toHaveText('Richtig!');
});

test('typing the time: a clock at 12 stands for 12 after noon, never for the hour after midnight', async ({ page }) => {
  await startExam(page, 2);
  await expect(page.locator('.exam-board .clock')).toHaveAttribute('data-time', '12:20');
  await expect(page.locator('.half-word')).toHaveText('Nachmittag');
  await typeTime(page, '0', '20');
  await expect(message(page)).toHaveText('Das stimmt noch nicht. Probier es noch einmal.');
  await page.getByRole('button', { name: 'Stunde' }).click();
  await page.locator('.key-back').click();
  await tapDigits(page, '12');
  await page.locator('.key-submit', { hasText: 'Minuten' }).click();
  await page.locator('.key-submit', { hasText: 'Fertig' }).click();
  await expect(message(page)).toHaveText('Jetzt stimmt es!');
});

test('typing the time: after two mistakes the right time is shown and "Weiter" goes on', async ({ page }) => {
  await startExam(page);
  await typeTime(page, '8', '15');
  await expect(message(page)).toHaveText('Das stimmt noch nicht. Probier es noch einmal.');
  await page.locator('.key-submit', { hasText: 'Fertig' }).click();
  await expect(message(page)).toHaveText('Richtig ist 20:15 Uhr.');
  await expect(page.locator('.time-display.shown .time-field')).toHaveText(['20', '15']);
  await expect(page.locator('.next')).toBeEnabled({ timeout: 5000 });
  await page.locator('.next').click();
  await expect(page.locator('.exam-board .clock')).toHaveAttribute('data-time', '8:05');
});

test('setting the hands: both can be taken at 12:00, and "Fertig" judges', async ({ page }) => {
  await startExam(page, 3);
  await expect(page.locator('.digital')).toHaveText('15:00');
  const clock = page.locator('.exam-clock.setting .clock');
  await expect(clock).toHaveAttribute('data-time', '12:00');
  // The hour hand, from the inner grip to the 3.
  await drag(page, clock, [0, 46], [90, 46]);
  await expect(clock).toHaveAttribute('data-time', '3:00');
  await page.locator('.check').click();
  await expect(message(page)).toHaveText('Richtig!');

  // 09:30: the minute hand from the outer grip half-way round, then the hour hand to the 9.
  await expect(page.locator('.digital')).toHaveText('09:30', { timeout: 10_000 });
  await drag(page, clock, [0, 78], [180, 78]);
  await expect(clock).toHaveAttribute('data-time', '12:30');
  await drag(page, clock, [15, 46], [285, 46]);
  await expect(clock).toHaveAttribute('data-time', '9:30');
  await page.locator('.check').click();
  await expect(message(page)).toHaveText('Richtig!');
});

test('setting the hands: one minute off gets "a little further" once, then counts', async ({ page }) => {
  await startExam(page, 3);
  const clock = page.locator('.exam-clock.setting .clock');
  await drag(page, clock, [0, 46], [90, 46]);
  // One minute: 6° on the dial.
  await drag(page, clock, [0, 78], [6, 78]);
  await expect(clock).toHaveAttribute('data-time', '3:01');
  await page.locator('.check').click();
  await expect(message(page)).toHaveText('Fast – noch ein kleines Stück.');
  await page.locator('.check').click();
  await expect(message(page)).toHaveText('Das stimmt noch nicht. Probier es noch einmal.');
  await page.locator('.check').click();
  await expect(message(page)).toHaveText('So steht die Uhr richtig.');
  await expect(page.locator('.exam-clock.shown .clock')).toHaveAttribute('data-time', '3:00');
});

test('quarter and half: the second tap answers, and after a mistake both choices start again', async ({ page }) => {
  await startExam(page, 6);
  await expect(page.locator('.digital')).toHaveText('20:45');
  await expect(message(page)).toHaveText('Wie sagt man diese Uhrzeit?');
  const word = (text: string) => page.locator('.phrase-word', { hasText: new RegExp(`^${text}$`) });
  const hour = (n: number) => page.locator('.phrase-hour', { hasText: new RegExp(`^${n}$`) });
  await expect(page.locator('.phrase-word')).toHaveText(['Viertel nach', 'halb', 'Viertel vor']);
  await expect(page.locator('.phrase-hour')).toHaveCount(12);

  // The first choice can still be changed.
  await word('halb').click();
  await word('Viertel nach').click();
  await expect(page.locator('.build-slot.filled')).toHaveText(['Viertel nach']);
  await hour(8).click();
  await expect(message(page)).toHaveText('Das stimmt noch nicht. Probier es noch einmal.');
  await expect(page.locator('.build-slot.faded')).toHaveText(['Viertel nach', '8']);

  // One new choice does not answer yet.
  await word('Viertel vor').click();
  await expect(message(page)).toHaveText('Das stimmt noch nicht. Probier es noch einmal.');
  await hour(9).click();
  await expect(message(page)).toHaveText('Jetzt stimmt es!');
  await expect(page.locator('.build-slot.ok')).toHaveText(['Viertel vor', '9']);

  // The hour first works as well: 12:30 is "halb 1".
  await expect(page.locator('.digital')).toHaveText('12:30', { timeout: 10_000 });
  await hour(1).click();
  await word('halb').click();
  await expect(message(page)).toHaveText('Richtig!');
});

test('quarter and half from the analog clock: two mistakes show the phrase', async ({ page }) => {
  await startExam(page, 9);
  await expect(page.locator('.exam-board .clock')).toHaveAttribute('data-time', '8:30');
  for (let i = 0; i < 2; i++) {
    await page.locator('.phrase-word', { hasText: /^halb$/ }).click();
    await page.locator('.phrase-hour', { hasText: /^8$/ }).click();
  }
  await expect(message(page)).toHaveText('Richtig ist „halb 9“.');
  await expect(page.locator('.build-slot.shown')).toHaveText(['halb', '9']);
});

test('minutes between two clocks: an arrow leads from the earlier to the later one', async ({ page }) => {
  await startExam(page, 12);
  await expect(page.locator('.exam-board .clock')).toHaveCount(2);
  await expect(page.locator('.exam-board .clock').first()).toHaveAttribute('data-time', '8:50');
  await expect(page.locator('.exam-board .clock').last()).toHaveAttribute('data-time', '9:15');
  await expect(page.locator('.exam-arrow')).toBeVisible();
  await expect(message(page)).toHaveText('Wie viele Minuten sind vergangen?');
  await tapDigits(page, '20');
  await page.locator('.key-submit').click();
  await expect(message(page)).toHaveText('Das stimmt noch nicht. Probier es noch einmal.');
  await page.locator('.key-back').click();
  await tapDigits(page, '5');
  await page.locator('.key-submit').click();
  await expect(message(page)).toHaveText('Jetzt stimmt es!');
});

test('later and earlier: the second clock starts at the time given and snaps to five minutes', async ({ page }) => {
  await startExam(page, 15);
  await expect(page.locator('.exam-clock.fixed .clock')).toHaveAttribute('data-time', '3:00');
  await expect(page.locator('.shift-pill')).toHaveText('20 Minuten später');
  const clock = page.locator('.exam-clock.setting .clock');
  await expect(clock).toHaveAttribute('data-time', '3:00');
  // 20 minutes are 120°; a little short of it still snaps there.
  await drag(page, clock, [0, 78], [117, 78]);
  await expect(clock).toHaveAttribute('data-time', '3:20');
  await page.locator('.check').click();
  await expect(message(page)).toHaveText('Richtig!');

  // 12:20 and 30 minutes earlier: back over the 12, the hour hand goes along to 11:50.
  await expect(page.locator('.shift-pill')).toHaveText('30 Minuten früher', { timeout: 10_000 });
  await expect(page.locator('.exam-clock.fixed .clock')).toHaveAttribute('data-time', '12:20');
  await expect(clock).toHaveAttribute('data-time', '12:20');
  await drag(page, clock, [120, 78], [-60, 78]);
  await expect(clock).toHaveAttribute('data-time', '11:50');
  await page.locator('.check').click();
  await expect(message(page)).toHaveText('Richtig!');
});

test('the round ends with the trophy and the result of every kind; the tile fills its sweets', async ({ page }) => {
  await startExam(page, 17);
  await expect(page.locator('.round-label')).toHaveText('Block 6 von 6 · Aufgabe 3 von 3');
  const clock = page.locator('.exam-clock.setting .clock');
  // 10:00 and 25 minutes later: 10:25.
  await expect(clock).toHaveAttribute('data-time', '10:00');
  await drag(page, clock, [0, 78], [150, 78]);
  await expect(clock).toHaveAttribute('data-time', '10:25');
  await page.locator('.check').click();

  const dialog = page.locator('dialog.dialog');
  await expect(dialog.locator('h2')).toHaveText('Durchgang geschafft!', { timeout: 10_000 });
  await expect(dialog.locator('.round-score')).toHaveText('18 von 18 gleich richtig · 180 Punkte');
  await expect(dialog.locator('.exam-results tr')).toHaveCount(6);
  await expect(dialog.locator('.exam-dot.first')).toHaveCount(18 + 1);
  // Only the last block was played to its end here: it counts towards its sweet.
  await expect(dialog.locator('.exam-results tr.gained')).toHaveText(/Später und früher\s*Die Süßigkeit wächst!/);

  await dialog.getByRole('button', { name: 'Noch ein Durchgang' }).click();
  await expect(page.locator('.block-banner .banner-count')).toHaveText('Block 1 von 6');

  await page.goto('/#/mathe');
  const tile = page.locator('.module-tile', { hasText: 'Die Uhr 2' });
  await expect(tile.locator('.goal-fill')).toHaveCount(1);
  await expect(tile.locator('.module-level')).toHaveText('0 von 6 Lernzielen sicher');
});

test('the result names every kind with its own three tasks, second tries and shown answers among them', async ({ page }) => {
  const outcomes = [
    'first', 'first', 'first', // type24
    'first', 'first', 'missed', // setDigital
    'first', 'first', 'first', // phraseDigital
    'missed', 'first', 'first', // phraseAnalog
    'second', 'first', 'first', // span
    'first', 'first', // shift, its last task follows
  ];
  await startExam(page, 17, {
    outcomes,
    points: 145,
    gained: ['type24', 'phraseDigital'],
    flawless: { type24: 1, phraseDigital: 3 },
  });
  await drag(page, page.locator('.exam-clock.setting .clock'), [0, 78], [150, 78]);
  await page.locator('.check').click();

  const dialog = page.locator('dialog.dialog');
  await expect(dialog.locator('.round-score')).toHaveText('15 von 18 gleich richtig · 155 Punkte', { timeout: 10_000 });
  // 15 tasks right at the first try: three stars, also in a round that was continued.
  await expect(dialog.getByText('3 Sterne')).toBeVisible();
  const expected: [string, string[]][] = [
    ['Uhrzeit eintippenDie Süßigkeit wächst!', ['first', 'first', 'first']],
    ['Zeiger stellen', ['first', 'first', 'missed']],
    ['Viertel und halb: DigitaluhrGeschafft!', ['first', 'first', 'first']],
    ['Viertel und halb: Zeigeruhr', ['missed', 'first', 'first']],
    ['Minuten zählen', ['second', 'first', 'first']],
    ['Später und früherDie Süßigkeit wächst!', ['first', 'first', 'first']],
  ];
  const rows = dialog.locator('.exam-results tr');
  await expect(rows.locator('th')).toHaveText(expected.map(([name]) => name));
  for (const [i, [, dots]] of expected.entries()) {
    await expect(rows.nth(i).locator('.exam-dot')).toHaveClass(dots.map((d) => new RegExp(`\\b${d}\\b`)));
  }
});

test('a round can be left and continued at the same task', async ({ page }) => {
  await startExam(page);
  await typeTime(page, '20', '15');
  await expect(message(page)).toHaveText('Richtig!');
  await page.goto('/#/mathe');
  const tile = page.locator('.module-tile', { hasText: 'Die Uhr 2' });
  await expect(tile.locator('.module-level')).toHaveText('0 von 6 Lernzielen sicher · 1 / 18 Aufgaben');
  await expect(tile.locator('.module-start')).toHaveText('Fortsetzen');
  await tile.click();
  await page.locator('.block-banner').click();
  await expect(page.locator('.exam-board .clock')).toHaveAttribute('data-time', '8:05');
  await expect(page.locator('.round-label')).toHaveText('Block 1 von 6 · Aufgabe 2 von 3');
});
