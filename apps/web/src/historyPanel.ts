import { dayLength, EDGE, kelvinAt, sizeAt, YEAR } from '@universe/layers';
import { MEGAPARSEC } from '@universe/engine';
import { chapterAt } from './chapters';
import type { Director } from './director';
import { LENGTHS, readingSeconds, type History } from './history';
import { length, number, onLanguage, say } from './language';
import { STORY_NAMES, type StoryName } from './stories';

/** What to read out for the slider. */
export const SLIDER_NAMES: Record<StoryName, string> = {
  universe: 'Time since the Big Bang',
  galaxy: 'Time since the Big Bang',
  system: 'Time since the Sun began to form',
  earth: 'How long ago',
};
/** How far one press of an arrow key goes. */
const KEY_STEP = 0.01;
export const LENGTH_NAMES: Record<(typeof LENGTHS)[number], string> = { 0: 'Read along', 300: 'In 5 minutes', 90: 'In 90 seconds', 30: 'In 30 seconds' };
/** Milliseconds that everything stays, after somebody last moved, while a history runs. */
const STAYS = 3000;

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

/** How long something is, or how old, with so many digits unless it is billions of years. */
export function ageText(age: number, exact = 2): string {
  if (age <= 0) return say('0 years');
  // Before rounding, so that it is never 1,000 million years or 60 minutes.
  const [seconds, text] = TIMES.find(([least]) => age >= least * 0.9995)!;
  const digits = seconds === 1e9 * YEAR ? 3 : exact;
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

/** What tells a history, of the universe, our galaxy, the Solar System or the Earth, and lets one go through it. */
export class HistoryPanel {
  /** Somebody opens one, by name or the last one there was, or closes it. */
  onOpen: (name?: StoryName) => void = () => {};
  onClose: () => void = () => {};
  /** Another moment is to be shown. */
  onChange: () => void = () => {};
  private readonly history: History;
  private readonly director: Director;
  private chapter = -1;
  /** What to read where there is only room for one of the two, if somebody has chosen it for this step. */
  private chosen: 'text' | 'why' | null = null;
  private timer = 0;
  private broken = false;
  private told: StoryName | null = null;
  private wasOpen = false;
  private runs = false;
  private folded = false;

  constructor(history: History, director: Director) {
    this.history = history;
    this.director = director;
    director.onChange = () => this.show();
    history.onChange = () => {
      this.show();
      this.onChange();
    };
    get('history-open').addEventListener('click', () => (history.open ? this.onClose() : this.onOpen()));
    get('history-close').addEventListener('click', () => this.onClose());
    get('history-fold').addEventListener('click', () => this.fold(true));
    get('history-unfold').addEventListener('click', () => this.fold(false));
    get('history-toggle').addEventListener('click', () => history.toggle());
    for (const name of STORY_NAMES) {
      get(`history-${name}`).addEventListener('click', () => {
        if (name !== history.story.name) this.onOpen(name);
      });
    }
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
    // The view is somebody's own until the next step. This gives it back at once, or keeps it for good.
    get('history-follow').addEventListener('click', () => {
      const follows = director.following && !director.isTaken;
      if (!follows) director.release();
      director.following = !follows;
    });
    get('history-other').addEventListener('click', () => {
      this.chosen = this.reading === 'why' ? 'text' : 'why';
      this.show();
    });
    let [x, y] = [NaN, NaN];
    window.addEventListener('pointermove', (event) => {
      // Browsers also say this when something moves away from under a pointer that stands still.
      if (event.clientX === x && event.clientY === y) return;
      [x, y] = [event.clientX, event.clientY];
      this.wake();
    });
    for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => this.wake(), true);
    onLanguage(() => this.write());
    this.write();
  }

  /** While a history runs and nobody moves, only what there is to read stays. Everything else comes back at once when somebody does. */
  private wake(): void {
    window.clearTimeout(this.timer);
    document.body.classList.remove('quiet');
    if (!this.history.open || this.history.direction === 0) return;
    this.timer = window.setTimeout(() => {
      const used = matchMedia('(hover: hover)').matches ? ':is(:hover, :has(:focus-visible))' : ':has(:focus-visible)';
      if (document.querySelector(`:is(#history-controls, #top, #card)${used}`)) this.wake();
      else document.body.classList.add('quiet');
    }, STAYS);
  }

  /** What there is to read now, where there is only room for one of the two: first what happens, and then why. That is so backwards as well. */
  private get reading(): 'text' | 'why' {
    if (this.chosen) return this.chosen;
    const { history } = this;
    const { from, until } = history.stepShares;
    const { text, why } = readingSeconds(history.story.chapters[history.step]!);
    const on = (history.share - from) / (until - from);
    return (history.direction < 0 ? 1 - on : on) < text / (text + why) ? 'text' : 'why';
  }

  /** Leaves only the view and a small bar, or shows everything again. Returns whether that changed anything. */
  fold(folded: boolean): boolean {
    if (folded === this.folded || (folded && !this.history.open)) return false;
    // Whoever uses the keyboard goes on from the button that takes this back.
    const { activeElement } = document;
    const lost = activeElement !== null && activeElement !== document.body && activeElement.id !== 'view';
    this.folded = folded;
    document.body.classList.toggle('folded', folded);
    get('history-small').hidden = !folded;
    if (lost && this.history.open) get(folded ? 'history-unfold' : 'history-fold').focus();
    this.show();
    return true;
  }

  readonly toggleFold = (): void => void this.fold(!this.folded);

  /** To the chapter before or after. */
  step(way: 1 | -1): void {
    const { history } = this;
    const { chapters, shareOf } = history.story;
    const now = chapterAt(history.age, chapters);
    // First back to where this one began, unless that was only just now.
    const begun = history.share - shareOf(chapters[now]!.from) < 0.01;
    const next = way > 0 ? now + 1 : begun ? now - 1 : now;
    if (history.direction !== 0) history.run(0);
    if (next >= chapters.length) history.share = 1;
    else history.age = chapters[Math.max(0, next)]!.from;
  }

  /** Whether matter did not load, which leaves an empty view. */
  set failed(failed: boolean) {
    this.broken = failed;
    this.showTrouble();
  }

  private showTrouble(): void {
    get('history-trouble').hidden = !this.broken;
    if (this.broken) this.fold(false);
    put('history-trouble', this.broken ? say('This history could not be loaded. Close it and open it again to try once more.') : '');
  }

  private write(): void {
    const { history } = this;
    get<HTMLSelectElement>('history-pace').replaceChildren(...LENGTHS.map((seconds) => new Option(say(LENGTH_NAMES[seconds]), String(seconds), false, seconds === history.length)));
    this.told = null;
    this.showTrouble();
    this.show();
  }

  /** What only changes with the story. */
  private tell(): void {
    const { story } = this.history;
    if (this.told === story.name) return;
    this.told = story.name;
    this.chapter = -1;
    for (const name of STORY_NAMES) get(`history-${name}`).setAttribute('aria-pressed', String(name === story.name));
    get('history').dataset.story = story.name;
    get('history-grow').hidden = story.name !== 'universe';
    get('history-slider').setAttribute('aria-label', say(SLIDER_NAMES[story.name]));
    const stops = story.colours?.map(([age, colour]) => `${colour} ${(100 * story.shareOf(age)).toFixed(2)}%`);
    if (stops) get('history-slider').style.setProperty('--track', `linear-gradient(to right, ${stops.join(', ')})`);
    else get('history-slider').style.removeProperty('--track');
    get('history-marks').replaceChildren(
      ...story.marks.map(([age, text]) => {
        const mark = document.createElement('span');
        mark.style.setProperty('--at', String(story.shareOf(age)));
        mark.textContent = say(text);
        return mark;
      }),
    );
  }

  /** Call it whenever the moment has changed. */
  show(): void {
    const { history } = this;
    const { open, age, share, direction, story } = history;
    if (open !== this.wasOpen) {
      this.wasOpen = open;
      document.body.classList.toggle('history', open);
      get('history').hidden = !open;
      this.wake();
      get('history-open').setAttribute('aria-pressed', String(open));
    }
    if (!open) return void this.fold(false);
    this.tell();
    // Ice ages were less than that ago.
    const today = story.ago ? story.last - age < 1000 * YEAR : age >= story.last * 0.9999;
    const old = story.ago ? ageText(story.last - age, 3) : ageText(age);
    const told = story.ago ? (today ? say('Today') : say('{0} ago', old)) : old;
    put('history-age', told);
    put('history-after', story.ago ? '' : say(today ? story.sinceToday : story.since));
    put('history-state', this.state(today));
    const slider = get<HTMLInputElement>('history-slider');
    if (Math.abs(slider.valueAsNumber - share) > 1e-6) slider.value = String(share);
    slider.setAttribute('aria-valuetext', story.ago ? told : say(story.told, old));
    const chapter = chapterAt(age, story.chapters);
    if (chapter !== this.chapter) {
      this.chapter = chapter;
      put('history-title', say(story.chapters[chapter]!.title));
      put('history-text', say(story.chapters[chapter]!.text));
      put('history-why-text', say(story.chapters[chapter]!.why));
      this.chosen = null;
    }
    const { reading } = this;
    get('history-told').dataset.reading = reading;
    put('history-other', say(reading === 'why' ? 'What?' : 'Why?'));
    get('history-follow').setAttribute('aria-pressed', String(this.director.following && !this.director.isTaken));
    if ((direction !== 0) !== this.runs) {
      this.runs = direction !== 0;
      this.wake();
    }
    for (const [id, way] of [['history-back', -1], ['history-stop', 0], ['history-forward', 1]] as const) get(id).setAttribute('aria-pressed', String(direction === way));
    get('history-grow').setAttribute('aria-pressed', String(history.growing));
    put('history-small-age', today ? say('today') : told);
    const toggle = get('history-toggle');
    toggle.classList.toggle('still', direction === 0);
    toggle.setAttribute('aria-label', say(direction === 0 ? 'Let time run' : 'Stop time'));
    toggle.title = say(direction === 0 ? 'Let time run (T)' : 'Stop (T)');
    get<HTMLSelectElement>('history-pace').value = String(history.length);
  }

  /** What there is to say about the moment in numbers. */
  private state(today: boolean): string {
    const { age, story } = this.history;
    if (story.name === 'earth') {
      const hours = dayLength(this.history.million);
      return hours === null || today ? '' : say('a day had {0} {0:hour|hours}', number(Math.round(hours * 10) / 10, 3));
    }
    if (story.name !== 'universe') return today ? '' : say('{0} ago', ageText(story.last - age));
    const wide = length(2 * EDGE * MEGAPARSEC * sizeAt(age));
    return [heatText(kelvinAt(age)), say(today ? 'all that can be seen is {0} across' : 'all that can be seen today was {0} across', wide)].join(' · ');
  }
}

const get = <T extends HTMLElement>(id: string): T => document.querySelector<T>(`#${id}`)!;
function put(id: string, text: string): void {
  const element = get(id);
  if (element.textContent !== text) element.textContent = text;
}
