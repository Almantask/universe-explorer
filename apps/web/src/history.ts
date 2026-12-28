import { Color } from 'three';
import { EARTH_BEGAN, growthAt, kelvinAt, sizeAt, starColor, TODAY, YEAR, type GalaxyPast, type WebMoment } from '@universe/layers';
import { STORIES, viewAt, type Story, type StoryName } from './stories';
import { ageOf, CLEAR, FIRST, shareOf } from './timeline';

export { ageOf, CLEAR, FIRST, shareOf };

/** Seconds that it takes to play all of it. */
export const LENGTHS = [30, 90, 300] as const;

// --- Light --------------------------------------------------------------------

/** Red light, for which eyes reach furthest: how many degrees it takes for one step of its brightness. */
const RED_HEAT = 14_388 / 0.65;
/** How bright the glow was when it cleared, for the eyes of whoever looks. Before, it would have blinded them. */
const GLOW = 0.62;
/** Eyes get used to the dark, so that something 1000 times fainter only looks some times fainter. */
const EYES = 0.42;

/** The colour of the glow at a temperature, as bright as it looks. */
export function glowOf(kelvin: number, out = new Color()): Color {
  const clear = 2970;
  const fainter = kelvin >= clear ? 1 : Math.exp(-RED_HEAT * (1 / kelvin - 1 / clear)) ** EYES;
  // Below 2000 degrees, only red is left.
  const red = Math.min(1, Math.max(0, (kelvin - 1300) / 1700));
  starColor(Math.max(2400, kelvin), out);
  out.setRGB(out.r, out.g * (0.25 + 0.75 * red), out.b * red * red);
  return out.multiplyScalar(GLOW * fainter);
}

/** From 0 to 1, how much of the view is covered by fog: all until light could go its way, which took some ten thousands of years. */
const fogAt = (age: number) => {
  const share = Math.min(1, Math.max(0, Math.log(age / CLEAR) / Math.log(9)));
  return 1 - share * share * (3 - 2 * share);
};

// --- Galaxies -----------------------------------------------------------------

/** How many stars formed in the same room at a time, by how small the universe was: Madau and Dickinson 2014, equation 15. */
const starsForming = (size: number) => (1 / size) ** 2.7 / (1 + (1 / size / 2.9) ** 5.6);
const STEPS = 600;
/** For each share of the time until today, how much of all stars there were. */
const formed: number[] = [0];
for (let i = 1; i <= STEPS; i++) formed.push(formed[i - 1]! + starsForming(sizeAt(((i - 0.5) / STEPS) * TODAY)));
const MOST_FORMING = Math.max(...Array.from({ length: STEPS }, (_, i) => starsForming(sizeAt(((i + 0.5) / STEPS) * TODAY))));

/** From 0 to 1, the share of all stars that had formed. */
export function starsAt(age: number): number {
  const at = Math.min(1, Math.max(0, age / TODAY)) * STEPS;
  const low = Math.min(STEPS - 1, Math.floor(at));
  return (formed[low]! + (formed[low + 1]! - formed[low]!) * (at - low)) / formed[STEPS]!;
}

/** From 0 to 1, how busy galaxies were making stars, compared with the busiest time. */
export const busyAt = (age: number): number => (age <= 0 ? 0 : starsForming(sizeAt(age)) / MOST_FORMING);

/** How brightly all quasars in the same room shone, compared with today: Madau and Haardt 2015, equation 1. */
export function quasarsAt(age: number): number {
  const light = (redshift: number) => 25.15 * Math.exp(-0.0026 * redshift) - 1.5 * Math.exp(-1.3 * redshift);
  return age <= 0 ? 0 : 10 ** (light(1 / sizeAt(age) - 1) - light(0));
}
/** The share of galaxies that are drawn as one, for each time that quasars were brighter than today, and how often each has its turn, in seconds. They really shine far shorter. */
const FEEDING = 0.00025;
const FEEDS_EVERY = 4e9 * YEAR;

/** How many times brighter the very first galaxies are drawn. */
const FIRST_LIGHTS = 6;

// --- The moment shown -----------------------------------------------------------

/** From 0 to 1, how much bluer galaxies were than today: the more of their stars were new, the bluer. */
export const youthAt = (age: number): number => (age <= 0 ? 1 : 1 - Math.exp(-0.6 * Math.max(0, busyAt(age) / Math.max(1e-9, starsAt(age)) - busyAt(TODAY))));

/** A history, of the universe, our galaxy, the Solar System or the Earth: whether it is shown, which moment of it, and how that goes on. It has a clock of its own, because dates reach back only 270,000 years. */
export class History {
  /** Somebody has changed something. */
  onChange: () => void = () => {};
  /** From 0 to 1, how far the view has gone over to it. */
  shown = 0;
  /** Which one it is. */
  story: Story = STORIES.universe;
  private opened = false;
  private place = 1;
  private way: 1 | 0 | -1 = 0;
  private lasts: number = LENGTHS[1];
  private grows = false;
  /** Whether it is to start by itself once the view has arrived. */
  private waiting = false;

  get open(): boolean {
    return this.opened;
  }

  /** From 0 to 1, where the slider is. */
  get share(): number {
    return this.place;
  }

  set share(share: number) {
    this.place = Math.min(1, Math.max(0, share));
    this.waiting = false;
    this.onChange();
  }

  /** Seconds since its story began. */
  get age(): number {
    return this.story.ageOf(this.place);
  }

  set age(age: number) {
    this.share = this.story.shareOf(age);
  }

  /** Seconds since the Big Bang. */
  get cosmicAge(): number {
    return this.story.zero + this.age;
  }

  /** For the story of the Earth, how many million years ago this moment was. */
  get million(): number {
    return EARTH_BEGAN - this.age / (1e6 * YEAR);
  }

  /** What is known about where land was at this moment: from maps, only from plates, or nothing. */
  get earthKnown(): 'maps' | 'plates' | 'older' {
    return this.million <= 540 ? 'maps' : this.million <= 1800 ? 'plates' : 'older';
  }

  /** From how far away this moment is best seen, as a log distance in metres. */
  get view(): number {
    return viewAt(this.story, this.place);
  }

  /** From 0 to 1, how far the view has gone over to one of the stories. */
  shows(name: StoryName): number {
    return this.story.name === name ? this.shown : 0;
  }

  /** 1 if it runs forwards, -1 if backwards, and 0 if it stands still. */
  get direction(): 1 | 0 | -1 {
    return this.way;
  }

  /** Seconds that all of it takes. */
  get length(): number {
    return this.lasts;
  }

  set length(seconds: number) {
    this.lasts = seconds;
    this.onChange();
  }

  /** Whether the view shows how space itself grows, rather than only what forms in it. */
  get growing(): boolean {
    return this.grows;
  }

  set growing(growing: boolean) {
    this.grows = growing;
    this.onChange();
  }

  /** Goes to the beginning of a story, or to a moment of it. It starts to run once the view has arrived, if `plays`. */
  begin(name: StoryName, plays: boolean, age?: number): void {
    // One story does not go over into another.
    if (name !== this.story.name) this.shown = 0;
    this.story = STORIES[name];
    this.opened = true;
    this.place = age === undefined ? 0 : this.story.shareOf(age);
    this.way = 0;
    this.waiting = plays;
    this.onChange();
  }

  end(): void {
    this.opened = false;
    this.way = 0;
    this.waiting = false;
    this.onChange();
  }

  run(way: 1 | 0 | -1): void {
    this.waiting = false;
    this.way = way;
    // From where there is nothing further, it goes through all of it again.
    if (way === 1 && this.place >= 1) this.place = 0;
    if (way === -1 && this.place <= 0) this.place = 1;
    this.onChange();
  }

  toggle(): void {
    this.run(this.way === 0 ? 1 : 0);
  }

  /** Lets some seconds go by. `there` says whether the view is far enough out. Returns whether something looks different now. */
  advance(seconds: number, there: boolean): boolean {
    const goal = this.opened && there ? 1 : 0;
    const before = this.shown;
    this.shown = goal > before ? Math.min(1, before + seconds / 1.2) : Math.max(goal, before - seconds / 0.7);
    if (this.waiting && this.shown === 1) this.run(1);
    if (this.way === 0 || !this.opened) return this.shown !== before;
    this.place = Math.min(1, Math.max(0, this.place + (this.way * seconds) / this.lasts));
    if (this.place === (this.way === 1 ? 1 : 0)) {
      this.way = 0;
      this.onChange();
    }
    return true;
  }

  /** Our galaxy and the Solar System do not grow with space. */
  private get growsNow(): boolean {
    return this.grows && this.story.name === 'universe';
  }

  /** What galaxies are like at this moment. */
  get galaxies(): Omit<GalaxyPast, 'moves'> {
    const age = this.cosmicAge;
    const stars = starsAt(age);
    // The first ones are so few that they would be missed, so they are drawn brighter.
    const bright = 1 + busyAt(age) - busyAt(TODAY) + FIRST_LIGHTS * Math.exp(-stars / 0.02);
    return { shown: this.shown, stars, youth: youthAt(age), bright, quasars: Math.min(6, quasarsAt(age)), feeding: FEEDING * Math.max(0, quasarsAt(age) - 1), flicker: age / FEEDS_EVERY, size: this.growsNow ? sizeAt(age) : 1 };
  }

  /** What matter and fog look like at this moment. */
  get moment(): WebMoment {
    const age = this.cosmicAge;
    const size = sizeAt(age);
    const kelvin = kelvinAt(age);
    const fog = fogAt(age);
    return {
      grown: growthAt(size),
      size: this.growsNow ? size : 1,
      scale: size,
      matter: 1,
      glow: glowOf(kelvin),
      fog,
      // As far as one can tell in a picture. They really swung ever more slowly.
      swing: Math.log(Math.min(age, 3 * CLEAR) / FIRST) / 7,
    };
  }
}
