import type { Site } from '@universe/engine';
import { moonOver, sunOver, sunTimes, type Earth, type LightChoice } from '@universe/layers';
import { SPEEDS, type Clock } from './clock';
import { fixed, onLanguage, say } from './language';
import { clockText, dateText, dayAround, daysOn, forInput, fromInput, loadZones, momentOf, ownZone, wallTime, zoneAt, zoneText } from './localTime';

const MINUTE = 60_000;
/** The places where the colours of the slider are known, over the day. */
const COLOURS = 48;
/** The Sun has set once its upper edge is gone. */
const HORIZON = -0.27;

/** What it is like outside, by how high the Sun is, in degrees. */
export const SKIES: readonly [above: number, sky: 'day' | 'dusk' | 'night', what: string][] = [
  [6, 'day', 'Day'],
  [HORIZON, 'day', 'Golden light'],
  [-6, 'dusk', 'Twilight, still light enough to read'],
  [-12, 'dusk', 'Twilight, the brightest stars are out'],
  [-18, 'dusk', 'Twilight, almost dark'],
  [-90, 'night', 'Night'],
];
export const skyOf = (altitude: number) => SKIES.find(([above]) => altitude >= above)!;

/** The colour of the slider for how high the Sun is, in degrees: red, green and blue from 0 to 255. */
const SHADES: readonly [altitude: number, colour: readonly [number, number, number]][] = [
  [-18, [16, 24, 58]],
  [-10, [38, 44, 96]],
  [-4, [128, 84, 132]],
  [0, [240, 146, 84]],
  [7, [250, 206, 128]],
  [18, [140, 198, 236]],
  [60, [174, 222, 250]],
];
export function shadeOf(altitude: number): string {
  const after = SHADES.findIndex(([at]) => at >= altitude);
  const [low, high] = after === 0 ? [SHADES[0]!, SHADES[0]!] : after < 0 ? [SHADES.at(-1)!, SHADES.at(-1)!] : [SHADES[after - 1]!, SHADES[after]!];
  const share = low === high ? 0 : (altitude - low[0]) / (high[0] - low[0]);
  return `rgb(${low[1].map((value, i) => Math.round(value + (high[1][i]! - value) * share)).join(' ')})`;
}

/** The time at the top, and behind it all there is to change about it: the hour, the day, how fast time runs, and the light near the ground. */
export class TimePanel {
  private readonly clock: Clock;
  private readonly earth: Earth;
  /** The place on Earth that the view is of, or null in space. */
  private site: Site | null = null;
  private zone = ownZone();
  private zonesWanted = false;
  /** What was written last. */
  private lit: LightChoice | null = null;
  private shown = NaN;
  /** What the slider was coloured for. */
  private coloured = '';

  constructor(clock: Clock, earth: Earth) {
    this.clock = clock;
    this.earth = earth;
    clock.onChange = () => this.show();
    get('time-play').addEventListener('click', () => clock.toggle());
    get('time-open').addEventListener('click', () => this.open(get('time-panel').hidden === true));
    get('time-back').addEventListener('click', () => clock.run(-1));
    get('time-stop').addEventListener('click', () => clock.run(0));
    get('time-forward').addEventListener('click', () => clock.run(1));
    get('time-now').addEventListener('click', () => this.goTo(new Date()));
    get('time-yesterday').addEventListener('click', () => (clock.date = daysOn(this.zone, clock.date, -1)));
    get('time-tomorrow').addEventListener('click', () => (clock.date = daysOn(this.zone, clock.date, 1)));
    for (const which of ['rise', 'set'] as const) {
      get(`time-${which}`).addEventListener('click', () => {
        const at = this.sunToday()?.[which];
        if (at) this.goTo(at);
      });
    }
    const hour = get<HTMLInputElement>('time-hour');
    hour.addEventListener('input', () => this.goTo(new Date(dayAround(this.zone, clock.date).start.getTime() + Number(hour.value) * MINUTE)));
    const moment = get<HTMLInputElement>('time');
    moment.addEventListener('focus', () => clock.running && clock.run(0));
    moment.addEventListener('change', () => {
      const wall = fromInput(moment.value);
      if (wall) clock.date = momentOf(this.zone, wall);
    });
    const pace = get<HTMLSelectElement>('time-pace');
    pace.addEventListener('change', () => (clock.speed = Number(pace.value)));
    for (const button of lights()) button.addEventListener('click', () => (earth.light = button.dataset.light as LightChoice));
    get('time-panel').addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      this.open(false);
      get('time-open').focus();
    });
    // What else opens there takes its place.
    for (const id of ['menu', 'search-box']) get(id).addEventListener(id === 'menu' ? 'click' : 'focus', () => this.open(false));
    onLanguage(() => this.write());
    this.write();
  }

  /** Call after each view, with the place on Earth that it is of, or null in space. */
  look(site: Site | null): void {
    const moved = !site || !this.site ? site !== this.site : Math.abs(site.latitude - this.site.latitude) + Math.abs(site.longitude - this.site.longitude) > 0.02;
    if (site && !this.zonesWanted) {
      this.zonesWanted = true;
      loadZones().then(() => this.move(this.site), (error) => console.warn('The map of time zones did not load', error));
    }
    if (moved) this.move(site);
    // Time runs on, and the light also changes with a key or a link.
    else if (this.earth.light !== this.lit || this.clock.date.getTime() !== this.shown) this.show();
  }

  private move(site: Site | null): void {
    this.site = site;
    this.zone = (site && zoneAt(site)) ?? ownZone();
    this.show();
  }

  private goTo(date: Date): void {
    if (this.clock.running) this.clock.run(0);
    this.clock.date = date;
  }

  private open(on: boolean): void {
    const panel = get('time-panel');
    if (panel.hidden !== on) return;
    panel.hidden = !on;
    get('time-open').setAttribute('aria-expanded', String(on));
    if (on) get('top').classList.remove('open');
    if (on) get('menu').setAttribute('aria-expanded', 'false');
    this.show();
  }

  private sunToday(): { rise: Date | null; set: Date | null } | null {
    if (!this.site) return null;
    const { start, end } = dayAround(this.zone, this.clock.date);
    return sunTimes(start, this.site, end.getTime() - start.getTime());
  }

  /** What stays the same until the language changes. */
  private write(): void {
    const { clock } = this;
    get<HTMLSelectElement>('time-pace').replaceChildren(...SPEEDS.map(([name], i) => new Option(say(name), String(i), false, i === clock.speed)));
    this.coloured = '';
    this.show();
  }

  private show(): void {
    const { clock, zone, site } = this;
    const { date } = clock;
    this.lit = this.earth.light;
    this.shown = date.getTime();
    const wall = wallTime(zone, date);
    const altitude = site && sunOver(date, site);
    // By the light that there is, which somebody may have chosen.
    const sky = { sun: altitude === null ? 'none' : skyOf(altitude)[1], day: 'day', night: 'night' }[this.lit];
    get('time-open').dataset.sky = sky;
    get('time-open').setAttribute('aria-label', `${say('Time, day and night')}: ${clockText(wall)}, ${dateText(zone, date)}`);
    put('time-short', clockText(wall));
    put('time-date', dateText(zone, date));
    put('time-speed', clock.description);
    const play = get('time-play');
    const stop = clock.running;
    play.setAttribute('aria-label', say(stop ? 'Stop time' : 'Let time run'));
    play.title = say(stop ? 'Stop time (T)' : 'Let time run (T)');
    get('clock').classList.toggle('running', stop);
    if (get('time-panel').hidden) return;

    put('time-where', `${dateText(zone, date, true)} · ${say(site ? 'local time: {0}' : 'your time zone: {0}', zoneText(zone, date))}`);
    this.showSun(altitude);
    const { start, end } = dayAround(zone, date);
    const minutes = Math.floor((date.getTime() - start.getTime()) / MINUTE);
    const hour = get<HTMLInputElement>('time-hour');
    hour.max = String((end.getTime() - start.getTime()) / MINUTE - 1);
    if (!hour.matches(':active')) hour.value = String(minutes);
    hour.setAttribute('aria-valuetext', altitude === null ? clockText(wall) : `${clockText(wall)}, ${say(skyOf(altitude)[2])}`);
    this.colour(start, end);
    const moment = get<HTMLInputElement>('time');
    // What people type stays until they are done.
    if (document.activeElement !== moment || clock.running) moment.value = forInput(wall);
    for (const [id, direction] of [['time-back', -1], ['time-stop', 0], ['time-forward', 1]] as const) get(id).setAttribute('aria-pressed', String(clock.direction === direction));
    get<HTMLSelectElement>('time-pace').value = String(clock.speed);
    get('time-ground').hidden = !site;
    for (const button of lights()) button.setAttribute('aria-pressed', String(button.dataset.light === this.earth.light));
  }

  private showSun(altitude: number | null): void {
    const { site, clock } = this;
    const line = get('time-sun');
    line.hidden = altitude === null;
    if (altitude === null || !site) return;
    const degrees = fixed(Math.abs(altitude), Math.abs(altitude) < 10 ? 1 : 0);
    const parts = [say(skyOf(altitude)[2]), say(altitude >= 0 ? 'the Sun is {0}° above the horizon' : 'the Sun is {0}° below the horizon', degrees)];
    if (altitude < HORIZON) {
      const moon = moonOver(clock.date, site);
      if (moon.altitude > 0) parts.push(say('the Moon is up, {0}% lit', Math.round(moon.lit * 100)));
    }
    put('time-sun', parts.join(' · '));
  }

  /** Colours the slider like the sky over the day, and says when the Sun rises and sets. */
  private colour(start: Date, end: Date): void {
    const { site, zone } = this;
    const key = `${start.getTime()} ${zone} ${site?.latitude.toFixed(2)} ${site?.longitude.toFixed(2)}`;
    if (key === this.coloured) return;
    this.coloured = key;
    const stops = site ? Array.from({ length: COLOURS + 1 }, (_, i) => shadeOf(sunOver(new Date(start.getTime() + ((end.getTime() - start.getTime()) * i) / COLOURS), site))) : [];
    get('time-hour').style.setProperty('--track', site ? `linear-gradient(to right, ${stops.join(', ')})` : '#4a5866');
    const times = this.sunToday();
    for (const which of ['rise', 'set'] as const) {
      const button = get<HTMLButtonElement>(`time-${which}`);
      const at = times?.[which] ?? null;
      button.hidden = !times;
      button.disabled = !at;
      button.querySelector('b')!.textContent = at ? clockText(wallTime(zone, at)) : '–';
      button.title = at || !times ? '' : say(which === 'rise' ? 'The Sun does not rise on this day' : 'The Sun does not set on this day');
    }
  }
}

const get = <T extends HTMLElement>(id: string): T => document.querySelector<T>(`#${id}`)!;
const lights = () => document.querySelectorAll<HTMLButtonElement>('#time-light button');
function put(id: string, text: string): void {
  const element = get(id);
  if (element.textContent !== text) element.textContent = text;
}
