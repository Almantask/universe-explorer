import type { CameraPose, Navigator } from '@universe/engine';
import type { Clock } from './clock';
import { loadFacts, Teller, tellOf, type Fact, type Facts } from './facts';
import { onLanguage, say } from './language';
import type { Movement } from './movements';
import type { PlaceholderWorld } from './placeholder/world';
import { whereabouts, type Whereabouts } from './whereabouts';
import { workedOut } from './workedOut';

/** How often to look where one is, in seconds. */
const LOOK_EVERY = 0.25;
/** Somewhere new counts once one has been there for so many seconds, so that nothing is told about what is only passed. */
const SETTLED = 0.8;
/** Seconds that a fact stays: at least so many, or a little to find it and then some for each letter. */
const SHORTEST = 9;
const TO_FIND = 4;
const PER_LETTER = 0.065;

const readingTime = (text: string) => Math.max(SHORTEST, TO_FIND + PER_LETTER * text.length);

export interface FactPanelOptions {
  world: PlaceholderWorld;
  navigator: Navigator;
  clock: Clock;
  /** What moves in space in the view, if anything does. */
  movement: () => Movement | null;
}

/** Keeps telling facts about wherever one is, for as long as it is switched on. */
export class FactPanel {
  private readonly options: FactPanelOptions;
  private readonly root = document.querySelector<HTMLElement>('#facts')!;
  private readonly button = document.querySelector<HTMLButtonElement>('#facts-switch')!;
  private readonly panel = document.querySelector<HTMLElement>('#facts-panel')!;
  private readonly title = document.querySelector<HTMLElement>('#facts-place')!;
  private readonly text = document.querySelector<HTMLElement>('#facts-text')!;
  private readonly teller = new Teller();
  private readonly hovers = matchMedia('(hover: hover)');
  private facts: Facts | null = null;
  private pose: CameraPose | null = null;
  private here: Whereabouts | null = null;
  private shown: { place: string; fact: Fact } | null = null;
  /** Until the next look, how long one has been here, and how long the fact still stays. */
  private untilLook = 0;
  private settled = 0;
  private left = 0;

  constructor(options: FactPanelOptions) {
    this.options = options;
    this.button.addEventListener('click', this.toggle);
    document.querySelector('#facts-next')!.addEventListener('click', () => this.tell(true));
    onLanguage(() => {
      this.facts = null;
      if (this.on) void this.load();
    });
  }

  get on(): boolean {
    return !this.panel.hidden;
  }

  readonly toggle = (): void => {
    const on = !this.on;
    this.panel.hidden = !on;
    this.root.classList.toggle('on', on);
    this.button.setAttribute('aria-expanded', String(on));
    this.here = this.shown = null;
    this.untilLook = 0;
    this.title.textContent = this.text.textContent = '';
    if (on) void this.load();
  };

  /** Called for every frame, wherever the camera is by then. */
  update(seconds: number, pose: CameraPose): void {
    if (!this.on) return;
    this.pose = pose;
    this.settled += seconds;
    if ((this.untilLook -= seconds) <= 0) {
      this.untilLook = LOOK_EVERY;
      this.look(pose);
    }
    if (!this.facts || !this.here) return;
    if (this.shown?.place !== this.here.id) {
      if (!this.shown || this.settled >= SETTLED) this.tell(false);
    } else if (!this.isRead()) {
      this.left -= seconds;
      if (this.left <= 0) this.tell(false);
    }
  }

  private look(pose: CameraPose): void {
    const here = whereabouts(this.options.world, this.options.navigator, pose);
    if (here.id !== this.here?.id) this.settled = 0;
    this.here = here;
    // Names may only be known a little later.
    if (this.shown?.place === here.id && this.title.textContent !== here.name) this.title.textContent = here.name;
  }

  /** Nothing changes under the eyes of somebody who points at it, or while something else is in its place. */
  private isRead(): boolean {
    return (this.hovers.matches && this.root.matches(':hover')) || this.root.querySelector(':focus-visible') !== null || this.root.getClientRects().length === 0;
  }

  private all(): Fact[] {
    const { world, clock, movement } = this.options;
    if (!this.facts || !this.here || !this.pose) return [];
    const moving = movement();
    // What moves comes before anything else that is worked out, because it is what one sees.
    const seen = moving ? [{ id: `${this.here.id}: motion`, text: say(moving.text) }] : [];
    return tellOf(this.facts, this.here.topics, [...seen, ...workedOut(world, this.here, this.pose, clock.date)]);
  }

  private tell(asked: boolean): void {
    if (!this.here) return;
    const fact = this.teller.next(this.all());
    if (!fact) return;
    this.show({ place: this.here.id, fact }, asked);
  }

  private show(shown: { place: string; fact: Fact }, asked: boolean): void {
    this.shown = shown;
    this.left = readingTime(shown.fact.text) + (asked ? TO_FIND : 0);
    // Screen readers only read out what was asked for, and not whatever comes by itself.
    this.text.setAttribute('aria-live', asked ? 'polite' : 'off');
    this.title.textContent = this.here!.name;
    this.text.textContent = shown.fact.text;
  }

  /** Fetches the facts, and puts the one that is there into another language. */
  private async load(): Promise<void> {
    try {
      this.facts = await loadFacts();
      if (this.shown && this.pose) {
        this.look(this.pose);
        const same = this.all().find(({ id }) => id === this.shown?.fact.id);
        if (same) this.show({ ...this.shown, fact: same }, false);
        else this.shown = null;
      }
    } catch (error) {
      console.warn('No facts', error);
      this.text.textContent = say('The facts could not be loaded. Switch them off and on to try again.');
    }
  }
}
