import { EDGE, kelvinAt, sizeAt, TODAY, YEAR } from '@universe/layers';
import { MEGAPARSEC } from '@universe/engine';
import { CHAPTERS, chapterAt } from './chapters';
import { LENGTHS, shareOf, type History } from './history';
import { length, number, onLanguage, say } from './language';

/** How far one press of an arrow key goes. */
const KEY_STEP = 0.01;
export const LENGTH_NAMES: Record<(typeof LENGTHS)[number], string> = { 30: 'In 30 seconds', 90: 'In 90 seconds', 300: 'In 5 minutes' };
/** What stands below the slider, and at which age. */
export const MARKS: readonly [age: number, text: string][] = [
  [0, 'Big Bang'],
  [370_000 * YEAR, '370,000 years'],
  [1e9 * YEAR, '1 billion'],
  [5e9 * YEAR, '5'],
  [1e10 * YEAR, '10'],
  [TODAY, 'today'],
];

/** The largest first, in seconds. */
export const TIMES: readonly [seconds: number, text: string][] = [
  [1e9 * YEAR, '{0} billion years'],
  [1e6 * YEAR, '{0} million years'],
  [YEAR, '{0} {0:year|years}'],
  [86_400, '{0} {0:day|days}'],
  [3600, '{0} {0:hour|hours}'],
  [60, '{0} {0:minute|minutes}'],
  [1, '{0} {0:second|seconds}'],
  [1e-3, '{0} {0:thousandth|thousandths} of a second'],
  [1e-6, '{0} {0:millionth|millionths} of a second'],
  [1e-9, '{0} {0:billionth|billionths} of a second'],
  [0, '{0} {0:trillionth|trillionths} of a second'],
];

/** How long after the Big Bang something was. */
export function ageText(age: number): string {
  // Before rounding, so that it is never 1,000 million years or 60 minutes.
  const [seconds, text] = TIMES.find(([least]) => age >= least * 0.9995)!;
  const digits = seconds === 1e9 * YEAR ? 3 : 2;
  return say(text, number(age / (seconds || 1e-12), digits));
}

export const HEATS: readonly [kelvin: number, text: string][] = [
  [1e15, '{0} quadrillion degrees'],
  [1e12, '{0} trillion degrees'],
  [1e9, '{0} billion degrees'],
  [1e6, '{0} million degrees'],
];
export function heatText(kelvin: number): string {
  const [unit, text] = HEATS.find(([least]) => kelvin >= least * 0.995) ?? [1, '{0} °C'];
  if (unit > 1) return say(text, number(kelvin / unit, 2));
  const celsius = kelvin - 273.15;
  return say(text, number(Math.round(celsius), kelvin < 1000 ? 3 : 2).replace('-', '−'));
}

/** What tells the history of the universe, and lets one go through it. */
export class HistoryPanel {
  /** Somebody opens it, or closes it. */
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  /** Another moment is to be shown. */
  onChange: () => void = () => {};
  private readonly history: History;
  private chapter = -1;
  private broken = false;
  private wasOpen = false;

  constructor(history: History) {
    this.history = history;
    history.onChange = () => {
      this.show();
      this.onChange();
    };
    get('history-open').addEventListener('click', () => (history.open ? this.onClose() : this.onOpen()));
    get('history-close').addEventListener('click', () => this.onClose());
    for (const [id, way] of [['history-back', -1], ['history-stop', 0], ['history-forward', 1]] as const) get(id).addEventListener('click', () => history.run(way));
    get('history-before').addEventListener('click', () => this.step(-1));
    get('history-next').addEventListener('click', () => this.step(1));
    const slider = get<HTMLInputElement>('history-slider');
    slider.addEventListener('input', () => (history.share = slider.valueAsNumber));
    // Whoever holds it does not want it to run away.
    slider.addEventListener('pointerdown', () => history.run(0));
    slider.addEventListener('keydown', (event) => {
      const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (!way || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (history.direction !== 0) history.run(0);
      history.share += way * KEY_STEP;
    });
    const pace = get<HTMLSelectElement>('history-pace');
    pace.addEventListener('change', () => (history.length = Number(pace.value)));
    get('history-grow').addEventListener('click', () => (history.growing = !history.growing));
    onLanguage(() => this.write());
    this.write();
  }

  /** To the chapter before or after. */
  step(way: 1 | -1): void {
    const { history } = this;
    const now = chapterAt(history.age);
    // First back to where this one began, unless that was only just now.
    const begun = history.share - shareOf(CHAPTERS[now]!.from) < 0.01;
    const next = way > 0 ? now + 1 : begun ? now - 1 : now;
    if (history.direction !== 0) history.run(0);
    if (next >= CHAPTERS.length) history.share = 1;
    else history.age = CHAPTERS[Math.max(0, next)]!.from;
  }

  /** Whether matter did not load, which leaves an empty view. */
  set failed(failed: boolean) {
    this.broken = failed;
    this.showTrouble();
  }

  private showTrouble(): void {
    get('history-trouble').hidden = !this.broken;
    put('history-trouble', this.broken ? say('The history of the universe could not be loaded. Close it and open it again to try once more.') : '');
  }

  private write(): void {
    const { history } = this;
    get<HTMLSelectElement>('history-pace').replaceChildren(...LENGTHS.map((seconds) => new Option(say(LENGTH_NAMES[seconds]), String(seconds), false, seconds === history.length)));
    get('history-marks').replaceChildren(
      ...MARKS.map(([age, text]) => {
        const mark = document.createElement('span');
        mark.style.setProperty('--at', String(age === 0 ? 0 : shareOf(age)));
        mark.textContent = say(text);
        return mark;
      }),
    );
    this.chapter = -1;
    this.showTrouble();
    this.show();
  }

  /** Call it whenever the moment has changed. */
  show(): void {
    const { history } = this;
    const { open, age, share, direction } = history;
    if (open !== this.wasOpen) {
      this.wasOpen = open;
      document.body.classList.toggle('history', open);
      get('history').hidden = !open;
      get('history-open').setAttribute('aria-pressed', String(open));
    }
    if (!open) return;
    const today = age >= TODAY * 0.9999;
    const old = ageText(age);
    put('history-age', old);
    put('history-after', say(today ? 'after the Big Bang: today' : 'after the Big Bang'));
    const wide = length(2 * EDGE * MEGAPARSEC * sizeAt(age));
    put('history-state', [heatText(kelvinAt(age)), say(today ? 'all that can be seen is {0} across' : 'all that can be seen today was {0} across', wide)].join(' · '));
    const slider = get<HTMLInputElement>('history-slider');
    if (Math.abs(slider.valueAsNumber - share) > 1e-6) slider.value = String(share);
    slider.setAttribute('aria-valuetext', say('{0} after the Big Bang', old));
    const chapter = chapterAt(age);
    if (chapter !== this.chapter) {
      this.chapter = chapter;
      put('history-title', say(CHAPTERS[chapter]!.title));
      put('history-text', say(CHAPTERS[chapter]!.text));
    }
    for (const [id, way] of [['history-back', -1], ['history-stop', 0], ['history-forward', 1]] as const) get(id).setAttribute('aria-pressed', String(direction === way));
    get('history-grow').setAttribute('aria-pressed', String(history.growing));
    get<HTMLSelectElement>('history-pace').value = String(history.length);
  }
}

const get = <T extends HTMLElement>(id: string): T => document.querySelector<T>(`#${id}`)!;
function put(id: string, text: string): void {
  const element = get(id);
  if (element.textContent !== text) element.textContent = text;
}
