import { filledSweet, lollipopCandy } from '../../shared/candy';
import { plainStar } from '../../shared/decor';
import { GameShell } from '../../shared/game/shell';
import { escapeHtml } from '../../shared/html';
import { createKeypad } from '../../shared/keypad';
import type { ModuleContext, ModuleStats } from '../types';
import {
  CORRECT_PER_STAR, Engine, POINTS_FIRST, POINTS_SECOND, ROUND_TASKS, SECURE_BLOCKS,
  type AnswerResult, type Outcome, type Position, type RoundSummary,
} from './engine';
import { backspace, complete, emptyEntry, toField, toMinutes, typeDigit } from './entry';
import { ClockFace } from './face';
import { KIND_NAMES, statsFromProgress } from './stats';
import { clearProgress, loadProgress, saveProgress } from './storage';
import {
  BLOCK, GRID, KINDS, MAX_SPAN, PHRASES, PHRASE_WORDS, formatDigital, formatWritten, halfOf, phraseOf, phraseText,
  targetDial, toDial,
  type Answer, type Kind, type Phrase, type Task,
} from './tasks';

const CORRECT_DELAY_MS = 1400;
const STAR_DELAY_MS = 900;
/** The banner of a new block leaves on its own after this; a tap closes it sooner. */
const BANNER_MS = 1500;
/** Mathe's sweet (areas.ts), for the round's result. */
const SWEET_COLOR = '#63b3ed';

const PROMPTS: Record<Kind, string> = {
  type24: 'Tippe die Uhrzeit.',
  setDigital: 'Ziehe die Zeiger auf diese Uhrzeit.',
  phraseDigital: 'Wie sagt man diese Uhrzeit?',
  phraseAnalog: 'Wie sagt man diese Uhrzeit?',
  span: 'Wie viele Minuten sind vergangen?',
  shift: 'Stelle die neue Uhrzeit ein.',
};

const RETRY = 'Das stimmt noch nicht. Probier es noch einmal.';
const SECOND_TRY = 'Du hast noch einen Versuch.';
const NUDGE = 'Fast – noch ein kleines Stück.';
const RIGHT = 'Richtig!';
const RIGHT_SECOND = 'Jetzt stimmt es!';

const OUTCOME_LABELS: Record<Outcome, string> = {
  first: 'gleich richtig',
  second: 'beim zweiten Versuch',
  missed: 'noch nicht',
};

/** The line that goes with the right answer once both tries are used up. */
export function solutionText(task: Task): string {
  switch (task.kind) {
    case 'type24':
      return `Richtig ist ${formatWritten(task.day)}.`;
    case 'phraseDigital':
    case 'phraseAnalog':
      return `Richtig ist „${phraseText(phraseOf(targetDial(task)))}“.`;
    case 'span':
      return `Richtig sind ${task.minutes} Minuten.`;
    case 'setDigital':
    case 'shift':
      return 'So steht die Uhr richtig.';
  }
}

const STAGE_MARKUP = `
  <main class="stage" data-ref="stage">
    <div class="exam-board" data-ref="board"></div>
    <p class="message" data-ref="messageBox" aria-live="polite">
      <span class="message-text" data-ref="message"></span>
    </p>
    <div class="answers exam-answers" data-ref="answers"></div>
    <button class="next" type="button" data-ref="next" hidden>Weiter</button>
    <button class="block-banner" type="button" data-ref="banner" hidden></button>
  </main>`;

/** A bold arrow: first this clock, then that one. */
const ARROW = `<svg class="exam-arrow" viewBox="0 0 100 60" aria-hidden="true">
  <path d="M6 20h48V6l40 24-40 24V40H6Z" fill="#f59e0b" stroke="#1e3a5f" stroke-width="5" stroke-linejoin="round"/>
</svg>`;

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, content: string | Node[] = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  n.className = className;
  if (typeof content === 'string') n.textContent = content;
  else n.append(...content);
  if (n instanceof HTMLButtonElement) n.type = 'button';
  return n;
}

function clockBox(face: ClockFace, role = ''): HTMLElement {
  return node('div', `exam-clock ${role}`.trim(), [face.svg]);
}

/** What a kind of task puts on the board and below it. */
interface View {
  /** The first answer was wrong: ready for the second try. */
  retry(): void;
  /** The task is over: her answer was right (`ok`), or the right one is shown. */
  settle(ok: boolean): void;
}

export function clock2Stats(): ModuleStats {
  return statsFromProgress(loadProgress(), Date.now());
}

export function mountClock2Game(root: HTMLElement, ctx: ModuleContext): () => void {
  const shell = new GameShell(root, {
    className: 'exam-game',
    stage: STAGE_MARKUP,
    exitLabel: ctx.exitLabel,
    onExit: ctx.exit,
    onHelp: () => {},
    onSpeak: () => {},
    onParents: showParents,
  });
  // A test: no help, and nothing is read aloud.
  shell.ref('help').hidden = true;
  shell.ref('speak').hidden = true;
  const ui = {
    board: shell.ref('board'),
    messageBox: shell.ref('messageBox'),
    message: shell.ref('message'),
    answers: shell.ref('answers'),
    next: shell.ref<HTMLButtonElement>('next'),
    banner: shell.ref<HTMLButtonElement>('banner'),
    roundLabel: shell.ref('roundLabel'),
  };

  const { sound } = ctx;
  let engine = new Engine(loadProgress());
  let pos: Position;
  let view: View;
  /** banner: a new block is announced; answer: her turn; feedback: the task is over. */
  let phase: 'banner' | 'answer' | 'feedback' = 'answer';
  /** The block whose banner was shown last. */
  let bannerBlock = -1;
  let barLabel = '';
  let afterFeedback: (() => void) | null = null;

  /** Her turn: the task is open and no dialog lies over it. */
  function active(): boolean {
    return phase === 'answer' && !shell.dialogOpen;
  }

  /** Her turn, and the tap is not one meant for something a moment ago ("Weiter", the banner, the answer before). */
  function ready(): boolean {
    return active() && shell.answersReady;
  }

  function renderScore(done: number): void {
    shell.setScore(engine.stars, engine.progress.trophies);
    shell.setRound(done, ROUND_TASKS, 'Aufgaben', `${done} von ${ROUND_TASKS} Aufgaben bis zum Pokal`);
    // The bar counts all tasks; the words name only the block at hand.
    if (done < ROUND_TASKS) ui.roundLabel.textContent = barLabel;
  }

  function setMessage(text: string, tone: 'question' | 'good' | 'explain'): void {
    ui.message.textContent = text;
    ui.messageBox.className = `message ${tone}`;
  }

  // --- task flow -------------------------------------------------------------

  function showTask(): void {
    // A round is stored with its first answer: opening the module changes nothing (and uploads nothing).
    pos = engine.position();
    const { task } = pos;
    barLabel = `Block ${pos.block + 1} von ${KINDS.length} · Aufgabe ${pos.inBlock + 1} von ${BLOCK}`;
    renderScore(pos.index);
    afterFeedback = null;
    ui.next.hidden = true;
    ui.board.className = `exam-board board-${task.kind}`;
    ui.board.removeAttribute('aria-label');
    ui.board.replaceChildren();
    ui.answers.className = 'answers exam-answers';
    ui.answers.replaceChildren();
    view = buildView(task);
    // A second try at this point is one she left: what she had entered is gone.
    setMessage(pos.secondTry ? SECOND_TRY : PROMPTS[task.kind], pos.secondTry ? 'explain' : 'question');
    shell.holdAnswers();
    phase = 'answer';
    if (pos.block !== bannerBlock) showBanner();
  }

  /** A new block: the way to answer changes, so its name is shown for a moment. */
  function showBanner(): void {
    bannerBlock = pos.block;
    phase = 'banner';
    ui.banner.replaceChildren(
      node('span', 'banner-count', `Block ${pos.block + 1} von ${KINDS.length}`),
      node('span', 'banner-name', KIND_NAMES[pos.task.kind]),
    );
    ui.banner.hidden = false;
    const shown = pos;
    shell.later(() => pos === shown && hideBanner(), BANNER_MS);
  }

  function hideBanner(): void {
    if (phase !== 'banner') return;
    ui.banner.hidden = true;
    phase = 'answer';
    // A second tap meant for the banner must not answer.
    shell.holdAnswers();
  }

  function submit(answer: Answer): void {
    if (!ready()) return;
    const { task } = pos;
    const result = engine.answer(answer, Date.now());
    saveProgress(engine.progress);
    if (result.outcome === 'nudge' || result.outcome === 'retry') {
      setMessage(result.outcome === 'nudge' ? NUDGE : RETRY, 'explain');
      if (result.outcome === 'retry') view.retry();
      // The same answer is still there: a double tap must not send it again as the next try.
      shell.holdAnswers();
      return;
    }
    phase = 'feedback';
    renderScore(pos.index + 1);
    if (result.points) {
      ctx.addPoints(result.points);
      shell.floatPoints(result.points);
    }
    if (result.outcome === 'missed') {
      view.settle(false);
      setMessage(solutionText(task), 'explain');
      showNext(() => afterTask(result));
      return;
    }
    view.settle(true);
    setMessage(result.outcome === 'first' ? RIGHT : RIGHT_SECOND, 'good');
    sound.correct();
    let delay = CORRECT_DELAY_MS;
    if (result.starEarned) {
      shell.celebrate();
      sound.star();
      delay += STAR_DELAY_MS;
    }
    shell.later(() => shell.whenNoDialog(() => afterTask(result)), delay);
  }

  /** "Weiter" below a shown answer, active after a moment: time to look. */
  function showNext(then: () => void): void {
    afterFeedback = then;
    ui.next.hidden = false;
    ui.next.disabled = true;
    shell.afterLock(() => afterFeedback === then && (ui.next.disabled = false));
  }

  function afterTask(result: AnswerResult): void {
    if (result.roundComplete) showResults(result.roundComplete);
    else showTask();
  }

  /** The round's result: the trophy, then every kind with its sweet and its three tasks. */
  function showResults(summary: RoundSummary): void {
    sound.star();
    const first = summary.outcomes.filter((o) => o === 'first').length;
    const lines = [`<p class="round-score">${first} von ${ROUND_TASKS} gleich richtig · ${summary.points} Punkte</p>`];
    // Counted from the round's own tasks, so a round continued later shows all its stars.
    const stars = engine.stars - Math.floor((engine.progress.correctTotal - first) / CORRECT_PER_STAR);
    if (stars > 0) {
      const icons = `<span class="inline-stars">${plainStar('#fbbf24').repeat(Math.min(stars, 5))}</span>`;
      lines.push(`<p>Neu: ${icons} ${plural(stars, 'Stern', 'Sterne')}</p>`);
    }
    const dot = (o: Outcome) => `<span class="exam-dot ${o}" role="img" aria-label="${OUTCOME_LABELS[o]}"></span>`;
    const rows = KINDS.map((kind) => {
      const at = summary.blocks.findIndex((b) => b.kind === kind);
      const block = summary.blocks[at];
      const note = block.secured ? 'Geschafft!' : block.gained ? 'Die Süßigkeit wächst!' : '';
      return `<tr${block.gained ? ' class="gained"' : ''}>
        <td class="exam-sweet">${filledSweet(lollipopCandy, SWEET_COLOR, engine.progress.flawless[kind] / SECURE_BLOCKS)}</td>
        <th>${escapeHtml(KIND_NAMES[kind])}${note ? `<span class="exam-note">${note}</span>` : ''}</th>
        <td class="exam-dots">${summary.outcomes.slice(at * BLOCK, (at + 1) * BLOCK).map(dot).join('')}</td>
      </tr>`;
    });
    lines.push(`<table class="exam-results"><tbody>${rows.join('')}</tbody></table>`);
    lines.push(
      `<p class="exam-legend">${(['first', 'second', 'missed'] as const)
        .map((o) => `<span><span class="exam-dot ${o}" aria-hidden="true"></span> ${OUTCOME_LABELS[o]}</span>`)
        .join('')}</p>`,
    );
    shell.showTrophy(
      lines,
      [
        { label: ctx.exitLabel, action: ctx.exit },
        { label: 'Noch ein Durchgang', action: showTask },
      ],
      showTask,
    );
  }

  // --- the six kinds -----------------------------------------------------------

  /** An analog clock with the half of the day below it; the time is typed in two fields. */
  function typeView(task: Extract<Task, { kind: 'type24' }>): View {
    const face = new ClockFace();
    face.show(toDial(task.day));
    ui.board.append(clockBox(face), node('p', 'half-word', halfOf(task.day)));

    let entry = emptyEntry();
    let over = false;
    const fields = {
      hour: node('button', 'time-field'),
      minute: node('button', 'time-field'),
    };
    const display = node('div', 'time-display', [fields.hour, node('span', '', ':'), fields.minute, node('span', 'time-unit', 'Uhr')]);
    const keypad = createKeypad({
      wideSubmit: true,
      submitLabel: 'Minuten',
      onDigit: (d) => {
        if (!ready()) return;
        const typed = typeDigit(entry, d);
        if (typed) entry = typed;
        // A full hour field: the key "Minuten" is the next step.
        else if (entry.field === 'hour' && entry.hour !== '') keypad.nudgeSubmit();
        render();
      },
      onBackspace: () => {
        if (!ready()) return;
        entry = backspace(entry);
        render();
      },
      onSubmit: () => {
        if (!ready()) return;
        if (entry.field === 'hour') {
          entry = toMinutes(entry) ?? entry;
          render();
        } else if (complete(entry)) {
          submit({ type: 'time', hour: Number(entry.hour), minute: Number(entry.minute) });
        }
      },
    });
    for (const field of ['hour', 'minute'] as const) {
      fields[field].addEventListener('click', (e) => {
        // A tapped field does not keep the focus: Enter stays the key for the next step.
        if (e.detail > 0) fields[field].blur();
        // Choosing a field answers nothing: it works right after a mistake, too.
        if (!active() || (field === 'minute' && entry.hour === '')) return;
        entry = toField(entry, field);
        render();
      });
    }
    // Enter on a field reached with the keyboard picks that field, and only that (the keypad listens on the document).
    display.addEventListener('keydown', (e) => e.key === 'Enter' && e.stopPropagation());
    ui.answers.classList.add('mode-input');
    ui.answers.append(display, keypad.element);

    function render(): void {
      for (const field of ['hour', 'minute'] as const) {
        // A fixed-width space keeps an empty field as tall as a filled one.
        fields[field].textContent = entry[field] || ' ';
        const chosen = !over && entry.field === field;
        fields[field].classList.toggle('active', chosen);
        // What stands in a field and which one is typed into, also for a screen reader.
        fields[field].setAttribute('aria-label', `${field === 'hour' ? 'Stunde' : 'Minuten'}: ${entry[field] || 'leer'}`);
        fields[field].setAttribute('aria-pressed', String(chosen));
      }
      if (over) return;
      keypad.setSubmitLabel(entry.field === 'hour' ? 'Minuten' : 'Fertig');
      keypad.setSubmitEnabled(entry.field === 'hour' ? entry.hour !== '' : complete(entry));
    }
    render();

    return {
      retry: render,
      settle(ok) {
        over = true;
        if (!ok) entry = { hour: String(Math.floor(task.day / 60)), minute: String(task.day % 60).padStart(2, '0'), field: 'minute' };
        display.classList.add(ok ? 'ok' : 'shown');
        keypad.setDisabled(true);
        render();
      },
    };
  }

  /** A clock whose hands she sets, with "Fertig" below. */
  function settable(target: number, start: number, step: number): { box: HTMLElement; view: View } {
    const face = new ClockFace();
    face.show(start);
    face.enableSetting(step);
    const box = clockBox(face, 'setting');
    const check = node('button', 'check', 'Fertig');
    check.addEventListener('click', () => submit({ type: 'dial', dial: face.value }));
    ui.answers.append(check);
    return {
      box,
      view: {
        retry: () => {},
        settle(ok) {
          face.disableSetting();
          if (!ok) face.show(target);
          box.classList.remove('setting');
          box.classList.add(ok ? 'ok' : 'shown');
          check.disabled = true;
        },
      },
    };
  }

  /** A digital time above the clock to set. */
  function setView(task: Extract<Task, { kind: 'setDigital' }>): View {
    const target = targetDial(task);
    // The hands start at 12:00, or at 6:00 where 12:00 is the answer.
    const { box, view } = settable(target, target === 0 ? 360 : 0, 1);
    ui.board.append(node('div', 'digital', formatDigital(task.day)), box);
    return view;
  }

  /** A clock, "20 Minuten später" on the arrow, and the clock to set. */
  function shiftView(task: Extract<Task, { kind: 'shift' }>): View {
    const fixed = new ClockFace();
    fixed.show(task.from);
    // The clock to set starts at the time given: from there she goes later or earlier.
    const { box, view } = settable(targetDial(task), task.from, GRID);
    const later = task.delta > 0;
    const pill = node('span', 'shift-pill', [
      document.createTextNode(`${Math.abs(task.delta)} Minuten `),
      node('strong', later ? 'later' : 'earlier', later ? 'später' : 'früher'),
    ]);
    const mid = node('div', 'exam-mid', [pill]);
    mid.insertAdjacentHTML('beforeend', ARROW);
    ui.board.append(clockBox(fixed, 'fixed'), mid, box);
    return view;
  }

  /** Two clocks with an arrow from the earlier to the later one; the minutes are typed. */
  function spanView(task: Extract<Task, { kind: 'span' }>): View {
    const from = new ClockFace();
    from.show(task.from);
    const to = new ClockFace();
    to.show(targetDial(task));
    const mid = node('div', 'exam-mid');
    mid.innerHTML = ARROW;
    ui.board.append(clockBox(from), mid, clockBox(to));
    ui.board.setAttribute('aria-label', 'Zwei Uhren: Der Pfeil zeigt von der früheren zur späteren.');

    let typed = '';
    let over = false;
    const field = node('span', 'time-field active');
    const display = node('div', 'time-display', [field, node('span', 'time-unit', 'Minuten')]);
    const keypad = createKeypad({
      wideSubmit: true,
      submitLabel: 'Fertig',
      onDigit: (d) => {
        // No number starts with 0, and none here has more digits than the longest span.
        if (!ready() || (typed === '' && d === 0) || typed.length >= String(MAX_SPAN).length + 1) return;
        typed += String(d);
        render();
      },
      onBackspace: () => {
        if (!ready()) return;
        typed = typed.slice(0, -1);
        render();
      },
      onSubmit: () => {
        if (ready() && typed !== '') submit({ type: 'minutes', minutes: Number(typed) });
      },
    });
    ui.answers.classList.add('mode-input');
    ui.answers.append(display, keypad.element);

    function render(): void {
      field.textContent = typed || ' ';
      if (!over) keypad.setSubmitEnabled(typed !== '');
    }
    render();

    return {
      retry: render,
      settle(ok) {
        over = true;
        if (!ok) typed = String(task.minutes);
        field.classList.remove('active');
        display.classList.add(ok ? 'ok' : 'shown');
        keypad.setDisabled(true);
        render();
      },
    };
  }

  /**
   * A digital time or a clock; she chooses "Viertel vor" and the hour, in
   * either order. The second choice answers: there is no "Fertig".
   */
  function phraseView(task: Extract<Task, { kind: 'phraseDigital' | 'phraseAnalog' }>): View {
    if (task.kind === 'phraseDigital') {
      ui.board.append(node('div', 'digital', formatDigital(task.day)));
    } else {
      const face = new ClockFace();
      face.show(task.dial);
      ui.board.append(clockBox(face));
    }

    let phrase: Phrase | null = null;
    let hour: number | null = null;
    /** Her first, wrong answer: it stays as a pale reminder while she chooses again. */
    let before: { phrase: Phrase; hour: number } | null = null;
    let state: 'open' | 'ok' | 'shown' = 'open';
    const slots = { phrase: node('span', 'build-slot'), hour: node('span', 'build-slot') };
    const words = PHRASES.map((p) => {
      const b = node('button', 'answer phrase-word', PHRASE_WORDS[p]);
      b.addEventListener('click', () => choose(() => (phrase = p)));
      return b;
    });
    const hours = Array.from({ length: 12 }, (_, i) => {
      const b = node('button', 'answer phrase-hour', String(i + 1));
      b.addEventListener('click', () => choose(() => (hour = i + 1)));
      return b;
    });
    ui.answers.append(
      node('div', 'phrase-line', [slots.phrase, slots.hour]),
      node('div', 'phrase-words', words),
      node('div', 'phrase-hours', hours),
    );

    function choose(set: () => void): void {
      if (!ready()) return;
      set();
      render();
      if (phrase !== null && hour !== null) submit({ type: 'phrase', phrase, hour });
    }

    function render(): void {
      const fill = (slot: HTMLElement, chosen: string | null, old: string | null) => {
        slot.textContent = chosen ?? old ?? '';
        slot.className = `build-slot ${chosen === null ? (old === null ? 'empty' : 'faded') : state === 'open' ? 'filled' : state}`;
      };
      fill(slots.phrase, phrase && PHRASE_WORDS[phrase], before && PHRASE_WORDS[before.phrase]);
      fill(slots.hour, hour === null ? null : String(hour), before && String(before.hour));
      words.forEach((b, i) => b.classList.toggle('selected', PHRASES[i] === phrase));
      hours.forEach((b, i) => b.classList.toggle('selected', i + 1 === hour));
      for (const b of [...words, ...hours]) b.disabled = state !== 'open';
    }
    render();

    return {
      // Both choices are cleared: with one of them kept, the first new tap would answer.
      retry() {
        before = { phrase: phrase!, hour: hour! };
        phrase = null;
        hour = null;
        render();
      },
      settle(ok) {
        state = ok ? 'ok' : 'shown';
        if (!ok) ({ phrase, hour } = phraseOf(targetDial(task)));
        render();
      },
    };
  }

  function buildView(task: Task): View {
    switch (task.kind) {
      case 'type24':
        return typeView(task);
      case 'setDigital':
        return setView(task);
      case 'phraseDigital':
      case 'phraseAnalog':
        return phraseView(task);
      case 'span':
        return spanView(task);
      case 'shift':
        return shiftView(task);
    }
  }

  // --- tools -------------------------------------------------------------------

  ui.banner.addEventListener('click', hideBanner);

  // Enter on the way back or on the parents' button is meant for that button alone: the keypad
  // listens on the document and would send the typed answer as well.
  root.querySelector('.topbar')?.addEventListener('keydown', (e) => (e as KeyboardEvent).key === 'Enter' && e.stopPropagation());

  ui.next.addEventListener('click', () => {
    const continueWith = afterFeedback;
    afterFeedback = null;
    ui.next.hidden = true;
    continueWith?.();
  });

  function showParents(): void {
    const rows = KINDS.map((kind, i) => {
      const blocks = engine.progress.flawless[kind];
      const status = engine.secure(kind) ? 'sicher' : `${blocks} von ${SECURE_BLOCKS} Blöcken`;
      return `<tr><th>${i + 1}. ${escapeHtml(KIND_NAMES[kind])}</th><td>${status}</td></tr>`;
    }).join('');
    shell.showDialog(
      `<h2>Elternbereich</h2>
       <table class="progress-table"><tbody>${rows}</tbody></table>
       <p class="legend">Eine Prüfung ohne Erklärungen: Sie setzt „Die Uhr“ voraus. Ein Durchgang hat ${ROUND_TASKS} Aufgaben,
       je ${BLOCK} hintereinander von jeder der ${KINDS.length} Arten, immer in dieser Reihenfolge.
       1: Zeigeruhr mit „Vormittag“ (bis 11:59 Uhr) oder „Nachmittag“ (12:00 bis 23:59 Uhr), die Uhrzeit minutengenau
       tippen. Die Stunde nach Mitternacht (0:00 bis 0:59 Uhr) kommt in keiner Aufgabe vor. 2: Digitaluhr, die Zeiger minutengenau stellen; eine Minute daneben wird einmal je Aufgabe nicht gewertet.
       3 und 4: Viertel nach, halb oder Viertel vor und die Stunde wählen. 5: zwei Zeigeruhren, die Minuten dazwischen
       tippen. 6: die Uhrzeit später oder früher einstellen, die zweite Uhr zeigt zuerst die Ausgangszeit. 5 und 6:
       ${GRID} bis ${MAX_SPAN} Minuten in ${GRID}-Minuten-Schritten.
       Jede Aufgabe hat einen zweiten Versuch, danach wird die Lösung gezeigt. ${POINTS_FIRST} Punkte beim ersten Versuch,
       ${POINTS_SECOND} beim zweiten. „1 von ${SECURE_BLOCKS} Blöcken“ = Blöcke dieser Art, in denen alle ${BLOCK} Aufgaben beim
       ersten Versuch stimmten; nach ${SECURE_BLOCKS} solchen Blöcken ist die Art „sicher“ und bleibt es. Ein Stern je
       ${CORRECT_PER_STAR} Aufgaben, die beim ersten Versuch stimmen, ein Pokal je Durchgang.</p>
       <label class="setting"><input type="checkbox" data-ref="soundToggle" ${ctx.settings.sound ? 'checked' : ''}/> Töne</label>
       <p><button type="button" class="btn danger" data-ref="reset">Fortschritt löschen (3 Sek. halten)</button></p>`,
      [{ label: 'Schließen', primary: true, action: () => {} }],
    );
    shell.ref<HTMLInputElement>('soundToggle').addEventListener('change', (e) => {
      ctx.settings.sound = (e.target as HTMLInputElement).checked;
      sound.enabled = ctx.settings.sound;
      ctx.saveSettings();
    });
    shell.holdToConfirm(shell.ref<HTMLButtonElement>('reset'), 3000, () => {
      clearProgress();
      shell.cancelPending();
      engine = new Engine(loadProgress());
      bannerBlock = -1;
      ui.banner.hidden = true;
      shell.closeDialog(showTask);
    });
  }

  showTask();

  return () => shell.dispose();
}
