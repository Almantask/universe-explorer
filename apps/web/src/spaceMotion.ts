import { Quaternion } from 'three';
import { AU, PARSEC, smoothstep, type Frame, type Navigator, type Rest } from '@universe/engine';
import { faceOf, lastsFor, SUN_RADIUS, type StarFace } from '@universe/layers';
import type { Clock } from './clock';
import type { Movement } from './movements';
import type { Flow } from './placeholder/gardenScene';
import { LOCKED_DAYS } from './placeholder/farPlanets';
import { DWARF, type Body, type NearBody, type PlaceholderWorld } from './placeholder/world';
import { FAR_PLANET_CIRCLES, FAR_PLANET_TURNS, FAR_PLANETS_CIRCLE, GALAXY_PACE, GALAXY_TURNS, MILKY_WAY_TURNS, MOON_CIRCLES, MOON_TURNS, MOONS_CIRCLE, PACES, PLANETS_CIRCLE, STARS_BOIL, STARS_DIFFER, TURNS } from './spaceMovements';
import { turnHours } from './worlds';

const HOUR = 3600;
const DAY = 24 * HOUR;
const YEAR = 365.25 * DAY;
/** A turn, or a trip round something as wide as the view, takes about so many seconds here. */
const TURN_LASTS = 75;
const TRIP_LASTS = 60;
/** What is as wide as this share of the distance to it fills much of the view. */
const WIDE = 0.4;
/** Changes on the face of a star take about so many seconds here, for what is so many units of a thousandth of the distance wide. */
const CHANGE_LASTS = 4.5;
const CLEAR_SIZE = 0.012;
/** Its face runs no faster than this, however fast the planets go. */
const FASTEST_FACE = 6 * HOUR;

/** A planet turns by itself from this many of its radii above the ground, and from the other on the view has let go of the ground. */
const HELD_BELOW = 0.5;
const FREE_ABOVE = 1.5;
/** It fills enough of the view to look at that from up to this many radii away, and a star from up to this many. */
const PLANET_NEAR = 30;
/** The path of a moon round its planet can be watched from up to this many times as far as the two are apart. */
const MOON_PATH_NEAR = 20;
const STAR_NEAR = 60;
/** Two stars that go round each other can be watched from up to this many times as far as they are apart. */
const PAIR_NEAR = 8;
/** A breath of a star, or a turn that shows its patches or spots, takes about so many seconds here, and a wave on its face so many. */
const BREATH_LASTS = 15;
const WAVE_LASTS = 6;
/** From so many times as many spots as the Sun, these are what stands out on a star. */
const SPOTTED = 12;
/** Log distances: from where to where the Earth and the Moon are in view together, and where the Solar System gets too small. */
const MOON_FROM = 8.2;
const MOON_WHOLE = 8.9;
const MOON_TO = 9.9;
const SYSTEM_TO = 14.5;
/** The same for the Milky Way: from where to where the view lets go of the stars around us, and where it gets too small. */
const GALAXY_FROM = 20.55;
const GALAXY_WHOLE = 20.85;
const GALAXY_TO = 22.1;
/** Other galaxies turn from this many times their radius to that many, and hold still from below the first. */
const OTHER_HELD = 0.6;
const OTHER_FREE = 1.1;
const OTHER_TO = 14;
/** Seconds of getting up to speed, of stopping, and of going back to the moment from before. */
const START_LASTS = 0.5;
const STOP_LASTS = 0.06;
const RETURN_LASTS = 0.35;
/** The zoom has arrived once it is within so many decades. */
const ARRIVED = 0.02;

/** What moves in a view, how fast, and what to say about it. */
interface Scene {
  text: string;
  /** How that pace is called, and how many seconds go by in one. */
  pace: readonly [name: string, seconds: number];
  /** Whether the date runs, or only the face of a star, or a galaxy. */
  what: 'date' | 'face' | 'milky way' | 'galaxy';
}

export interface SpaceMotionOptions {
  navigator: Navigator;
  world: PlaceholderWorld;
  clock: Clock;
  /** Whether what is small moves, which the same button switches. */
  flow: Pick<Flow, 'playing'>;
  /** While a finger is on it, everything stands still. */
  canvas: HTMLElement;
}

/**
 * Lets everything in space move, as fast as shows best what it does. Planets turn and go round, stars boil, and galaxies turn.
 * It ends where somebody chooses a moment, and near the ground, where it is the same moment again as before.
 */
export class SpaceMotion implements Pick<Flow, 'playing'> {
  /** What to say about what moves in the view, if anything does. */
  movement: Movement | null = null;
  private readonly options: SpaceMotionOptions;
  private readonly touches = new Set<number>();
  private readonly said = new Map<string, Movement>();
  /** How frames stood when the view was last taken hold of. It holds still against that. */
  private readonly stood = new Map<Frame, Rest>();
  /** The moment from before, to go back to. */
  private before: Date | null = null;
  /** From 0 to 1, how much of the pace has been reached. */
  private speed = 0;

  constructor(options: SpaceMotionOptions) {
    this.options = options;
    const { canvas, navigator } = options;
    canvas.addEventListener('pointerdown', ({ pointerId }) => this.touches.add(pointerId));
    for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, ({ pointerId }) => this.touches.delete(pointerId));
    navigator.onFocus = () => this.takeHold();
    navigator.rest = (frame, log) => this.restOf(frame, log);
  }

  /** What is small has nothing to do with the date. */
  get playing(): boolean {
    const { flow, clock } = this.options;
    return flow.playing && (!this.movement || !clock.chosen || clock.running);
  }

  set playing(playing: boolean) {
    const { flow, clock } = this.options;
    flow.playing = playing;
    if (playing && this.movement && !clock.running) clock.chosen = false;
  }

  /** Whether the planets are going round the Sun just now. */
  get circling(): boolean {
    return this.speed > 0 && this.movement?.text === PLANETS_CIRCLE;
  }

  /** Lets some seconds go by, and returns how many that was on the face of a star, and whether a galaxy has turned. */
  advance(seconds: number): { aged: number; turned: boolean } {
    const { clock, navigator, world, flow } = this.options;
    if (clock.chosen && this.before) this.letGo();
    // On the way down, the view goes along with the ground from here on, and on the way to the stars, with those around it.
    const landing = navigator.mode === 'orbit' && this.freedom(navigator.goal) === 0;
    const entering = navigator.mode === 'orbit' && navigator.goal < GALAXY_FROM && world.milkyWayTurned !== 0 && !['galaxy', 'cluster'].includes(world.placeOf(navigator.focus).kind);
    if ((landing || entering) && this.stood.size > 0) navigator.regrip(() => this.stood.clear());
    const scene = this.sceneOf();
    this.movement = scene && !clock.running ? this.say(scene) : null;
    const still = !scene || !this.playing || this.touches.size > 0 || Math.abs(navigator.goal - navigator.logDistance) > ARRIVED;
    this.speed += ((still ? 0 : 1) - this.speed) * (1 - Math.exp(-seconds / (still ? STOP_LASTS : START_LASTS)));
    if (landing || entering || clock.chosen || (still && this.speed < 0.02)) this.speed = 0;

    let turned = entering && this.turnBack(seconds);
    if (landing) this.goBack(seconds);
    if (clock.running) return { aged: flow.playing ? Math.min(FASTEST_FACE, Math.abs(clock.pace)) * seconds : 0, turned };
    const passed = scene ? scene.pace[1] * this.speed * seconds : 0;
    if (!scene || passed === 0) return { aged: 0, turned };
    this.rememberAll();
    if (scene.what === 'date') {
      this.before ??= clock.date;
      const next = clock.date.getTime() + passed * 1000;
      // The planets are not known well enough beyond the end, so it begins again.
      clock.show(next > clock.last ? this.before : new Date(next));
    } else if (scene.what === 'milky way') turned = world.turnMilkyWay(world.milkyWayTurned + passed / YEAR / world.milkyWayYears);
    else if (scene.what === 'galaxy') turned = world.turnOtherGalaxy(passed / YEAR);
    return { aged: Math.min(passed, FASTEST_FACE * seconds), turned };
  }

  /** From now on the view holds still against how everything stands at this moment. */
  takeHold(): void {
    this.stood.clear();
    if (this.before || this.options.world.milkyWayTurned) this.rememberAll();
  }

  /** The view goes back to what it turns around, wherever that has gone meanwhile. */
  settle(): void {
    const { navigator } = this.options;
    if (this.stood.size > 0 && navigator.mode === 'orbit' && !navigator.piloting) navigator.focusOn(navigator.focus);
  }

  /** Everything is again where it was before it moved by itself. Returns whether our galaxy has turned for that. */
  rewind(): boolean {
    const { clock, world } = this.options;
    const { before } = this;
    this.letGo();
    this.speed = 0;
    if (before && !clock.chosen) clock.show(before);
    return world.turnMilkyWay(0);
  }

  private letGo(): void {
    this.settle();
    this.before = null;
    this.stood.clear();
  }

  private rememberAll(): void {
    for (const frame of this.options.world.moving()) {
      if (!this.stood.has(frame)) this.stood.set(frame, { origin: frame.originInParent.clone(), turn: frame.orientationInParent.clone() });
    }
  }

  /** What the view is of: a planet or place on it with its radius, and how far above the ground it is seen from. */
  private overGround(log: number): { body: Body; height: number; fixed: boolean } | null {
    const { navigator, world } = this.options;
    const place = world.placeOf(navigator.focus);
    const metres = 10 ** log;
    if (place.kind === 'spot') return { body: world.bodies.find(({ name }) => name === 'Earth')!, height: metres, fixed: true };
    if (place.kind === 'ground') return { body: place.body, height: metres, fixed: true };
    if (place.kind === 'body' && place.body.name !== 'Sun') return { body: place.body, height: metres - place.body.radiusMetres, fixed: false };
    if (place.kind === 'thing') return { body: world.bodies.find(({ name }) => name === 'Earth')!, height: metres, fixed: true };
    return null;
  }

  /** From 0 to 1, how far a view of the ground has let go of it. Below, it turns along with the planet. */
  private freedom(log: number): number {
    const over = this.overGround(log);
    if (!over?.fixed) return 1;
    const share = over.height / over.body.radiusMetres;
    return smoothstep(Math.log(share / HELD_BELOW) / Math.log(FREE_ABOVE / HELD_BELOW));
  }

  private galaxyFreedom(frame: Frame, log: number): number {
    const { otherGalaxy } = this.options.world;
    if (frame.id === 'galaxy') return smoothstep((log - GALAXY_FROM) / (GALAXY_WHOLE - GALAXY_FROM));
    if (frame !== otherGalaxy?.frame) return 1;
    const radii = 10 ** log / ((otherGalaxy.galaxy.diameter / 2) * PARSEC);
    return smoothstep(Math.log(radii / OTHER_HELD) / Math.log(OTHER_FREE / OTHER_HELD));
  }

  private restOf(frame: Frame, log: number): Rest | null {
    const stood = this.stood.get(frame);
    if (!stood) return null;
    const galactic = frame.metresPerUnit === PARSEC;
    const free = galactic ? this.galaxyFreedom(frame, log) : this.freedom(log);
    if (free === 0) return null;
    return { origin: stood.origin, turn: free === 1 ? stood.turn.clone() : new Quaternion().slerpQuaternions(frame.orientationInParent, stood.turn, free) };
  }

  /** On the way to the ground, it soon is the moment from before again. Days that went by do not count, so the Sun hardly moves in the sky. */
  private goBack(seconds: number): void {
    const { clock } = this.options;
    if (!this.before) return;
    const gone = (clock.date.getTime() - this.before.getTime()) % (DAY * 1000);
    const left = gone * Math.exp(-seconds / RETURN_LASTS);
    if (Math.abs(left) > 20_000) return clock.show(new Date(this.before.getTime() + left));
    clock.show(this.before);
    this.before = null;
  }

  /** Among the stars, other galaxies soon are again where we see them today. */
  private turnBack(seconds: number): boolean {
    const { world } = this.options;
    const gone = world.milkyWayTurned - Math.round(world.milkyWayTurned);
    const left = gone * Math.exp(-seconds / RETURN_LASTS);
    return world.turnMilkyWay(Math.abs(left) > 1e-5 ? left : 0);
  }

  private say({ text, pace: [pace] }: Scene): Movement {
    const key = `${pace}: ${text}`;
    if (!this.said.has(key)) this.said.set(key, { pace, text });
    return this.said.get(key)!;
  }

  // --- What there is to see -----------------------------------------------

  private sceneOf(): Scene | null {
    const { navigator, world } = this.options;
    // Whoever flies about would lose what they fly to, so only stars boil for them.
    if (navigator.mode !== 'orbit' || navigator.piloting) return this.nearStar();
    const place = world.placeOf(navigator.focus);
    const log = navigator.logDistance;
    const metres = 10 ** log;
    const over = this.overGround(log);
    const inSystem = over !== null || place.kind === 'body';
    if (inSystem && log < SYSTEM_TO) {
      if (!over) return metres < STAR_NEAR * (place as { body: Body }).body.radiusMetres ? this.nearStar() : this.solarSystem(log);
      const { body, height, fixed } = over;
      if (fixed && height < HELD_BELOW * body.radiusMetres) return null;
      const spin = (turnHours(body.name) * HOUR) / TURN_LASTS;
      if (body.name !== 'Earth' && body.name !== 'Moon') {
        if (height < PLANET_NEAR * body.radiusMetres) return { text: TURNS[body.name] ?? MOON_TURNS, pace: paceFor(spin), what: 'date' };
        const away = body.around!.id === 'system' ? 0 : body.frame.originInParent.length();
        // With its planet in view, a moon goes round that in as long as it takes to turn.
        if (metres < MOON_PATH_NEAR * away) return { text: MOONS_CIRCLE, pace: paceFor(spin), what: 'date' };
        return this.solarSystem(log, spin, Math.log10(Math.max(PLANET_NEAR * body.radiusMetres, MOON_PATH_NEAR * away)));
      }
      if (log < MOON_FROM) return { text: TURNS[body.name]!, pace: paceFor(spin), what: 'date' };
      const month = (turnHours('Moon') * HOUR) / TURN_LASTS;
      if (log < MOON_TO) return { text: MOON_CIRCLES, pace: paceFor(mixed(spin, month, (log - MOON_FROM) / (MOON_WHOLE - MOON_FROM))), what: 'date' };
      return this.solarSystem(log, month, MOON_WHOLE);
    }
    if (place.kind === 'star' || place.kind === 'imagined star') return this.nearStar() ?? this.farSystem(metres);
    if (place.kind === 'exoplanet' && metres < PLANET_NEAR * place.planet.radiusMetres && world.farPlanets.length > 0) {
      return { text: place.planet.periodDays > LOCKED_DAYS ? FAR_PLANET_CIRCLES : FAR_PLANET_TURNS, pace: paceFor((place.planet.periodDays * DAY) / TURN_LASTS), what: 'date' };
    }
    if (place.kind === 'exoplanet') return this.farSystem(metres) ?? this.galaxy(log);
    if (place.kind === 'galaxy') return this.other(metres);
    return this.galaxy(log);
  }

  /** The Solar System, from where the paths of the planets are in view. On the way there, time runs faster and faster. */
  private solarSystem(log: number, near?: number, from = 0): Scene {
    const trip = (at: number) => ((((WIDE * 10 ** at) / AU) ** 1.5) * YEAR) / TRIP_LASTS;
    const paths = Math.log10(1.6 * AU);
    const pace = near !== undefined && log < paths ? mixed(near, trip(paths), (log - from) / (paths - from)) : trip(log);
    return { text: PLANETS_CIRCLE, pace: paceFor(pace), what: 'date' };
  }

  /** The planets of another star. */
  private farSystem(metres: number): Scene | null {
    const { farPlanets } = this.options.world;
    if (farPlanets.length === 0) return null;
    const wide = (WIDE * metres) / AU;
    const axes = farPlanets.map(({ exoplanet }) => exoplanet.axis);
    if (wide > 60 * Math.max(...axes)) return null;
    const away = ({ axis }: { axis: number }) => Math.abs(Math.log(axis / wide));
    const like = farPlanets.map(({ exoplanet }) => exoplanet).reduce((best, next) => (away(next) < away(best) ? next : best));
    const share = Math.min(1, Math.max(0.3, wide / like.axis));
    return { text: FAR_PLANETS_CIRCLE, pace: paceFor((like.periodDays * DAY * share ** 1.5) / TRIP_LASTS), what: 'date' };
  }

  /** The star that the camera is near, if there is one. */
  private nearStar(): Scene | null {
    const { navigator, world } = this.options;
    const star = world.nearestStar(navigator.pose);
    if (!star) return null;
    const { body, metres } = star;
    const pair = body === world.star ? world.companion?.pair : null;
    if (metres > Math.max(STAR_NEAR * body.radiusMetres, pair ? PAIR_NEAR * pair[1] * SUN_RADIUS : 0)) return null;
    if (pair) return { text: STARS_DIFFER.pair, pace: paceFor((pair[0] * DAY) / TRIP_LASTS), what: 'date' };
    const apart = body === world.star ? this.different(world.star) : null;
    if (apart) return apart;
    const face = this.face(body);
    const size = Math.min(30 * face.cell, Math.max(face.cell, CLEAR_SIZE * (metres - body.radiusMetres)));
    return { text: STARS_BOIL[body.name === 'Sun' && !body.place ? 'Sun' : face.kind], pace: paceFor(lastsFor(face, size) / CHANGE_LASTS), what: 'face' };
  }

  /** What there is to see on a star that others like it do not have. */
  private different({ nature, kelvin, radiusMetres }: NearBody): Scene | null {
    const { swells, disc, patches, waves, activity, speed } = nature;
    const turn = (2 * Math.PI * radiusMetres) / speed;
    if (swells) return { text: kelvin > 4600 ? STARS_DIFFER.breathing : STARS_DIFFER.swinging, pace: paceFor((swells.days * DAY) / BREATH_LASTS), what: 'date' };
    if (disc) return { text: STARS_DIFFER.disc, pace: paceFor(turn / TURN_LASTS), what: 'face' };
    if (patches) return { text: STARS_DIFFER.patches, pace: paceFor((3 * turn) / TURN_LASTS), what: 'face' };
    if (waves) return { text: STARS_DIFFER.ripples, pace: paceFor((waves.days * DAY) / WAVE_LASTS), what: 'face' };
    if (activity > SPOTTED && kelvin < 7300) return { text: STARS_DIFFER.spotted, pace: PACES[1]!, what: 'face' };
    return null;
  }

  private face({ kelvin, radiusMetres }: Body & { kelvin?: number }): StarFace {
    return faceOf(kelvin ?? 5772, radiusMetres);
  }

  private galaxy(log: number): Scene | null {
    if (log < GALAXY_WHOLE || log > GALAXY_TO) return null;
    return { text: MILKY_WAY_TURNS, pace: [GALAXY_PACE[0], GALAXY_PACE[1] * YEAR], what: 'milky way' };
  }

  private other(metres: number): Scene | null {
    const { navigator, world } = this.options;
    const { otherGalaxy } = world;
    const place = world.placeOf(navigator.focus);
    if (!otherGalaxy || place.kind !== 'galaxy' || place.galaxy.id !== otherGalaxy.galaxy.id) return null;
    // Round ones hardly turn as a whole, and small ones have no shape to see it by.
    if (otherGalaxy.galaxy.plain || otherGalaxy.galaxy.diameter < DWARF) return null;
    const radii = metres / ((otherGalaxy.galaxy.diameter / 2) * PARSEC);
    return radii < OTHER_FREE || radii > OTHER_TO ? null : { text: GALAXY_TURNS, pace: [GALAXY_PACE[0], GALAXY_PACE[1] * YEAR], what: 'galaxy' };
  }
}

/** Between two paces, as shares of the way on a logarithmic scale. */
function mixed(from: number, to: number, share: number): number {
  return from * (to / from) ** Math.min(1, Math.max(0, share));
}

/** The one of the paces that is nearest. */
function paceFor(seconds: number): readonly [name: string, seconds: number] {
  const away = (pace: number) => Math.abs(Math.log(pace / seconds));
  return PACES.reduce((best, next) => (away(next[1]) < away(best[1]) ? next : best));
}
