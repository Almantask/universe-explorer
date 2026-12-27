import { AU, type CameraPose } from '@universe/engine';
import { Quaternion, Vector3 } from 'three';
import type { PlaceholderWorld } from './placeholder/world';

/** What can be in the way of a ship. All of it is made up, but each kind is where something like it could be. */
export type HazardKind = 'meteor' | 'asteroid' | 'ice' | 'satellite' | 'comet';

/** What a place has in the way: one kind of thing, nothing new, or not even what came along from the last place, nor aliens. */
export type Surroundings = HazardKind | 'clear' | null;

/**
 * Something in the way. Places are along the axes of the camera, with the ship at 0, and a distance of 1 is about as far
 * as the ship gets in a second. That way it all works the same near a small moon and between planets.
 */
export interface Hazard {
  id: number;
  kind: HazardKind;
  position: Vector3;
  /** How it moves by itself, whatever the ship does. */
  drift: Vector3;
  radius: number;
  /** From 0 to 1, what makes it look different from others of its kind. */
  look: number;
  /** How far it has turned, in radians. */
  turned: number;
  /** From 0 to 1, how much of it is there: it grows out of the distance. */
  shown: number;
}

export interface Hit {
  kind: HazardKind;
  /** Which way it came from, along the camera's axes. */
  from: Vector3;
  /** From 0 to 1, how hard. */
  force: number;
}

/** Aliens that have come to look at the ship. */
export interface Visit {
  /** Seconds since they came. */
  elapsed: number;
  /** On which side they came in: -1 for left, 1 for right. */
  side: number;
  crew: number;
  look: number;
}

interface Swarm {
  /** How many come by each second at full speed. */
  rate: number;
  /** Which share of them is on its way to the ship, unless that turns. */
  aimed: number;
  sizes: readonly [number, number];
  /** How fast they move by themselves. A ship at full speed has to be a good deal faster, or nobody could catch up with them. */
  drift: number;
  /** From 0 to 1, how hard the largest of them hit. */
  force: number;
  /** Whether they all go the same way, and keep falling for a while when the ship stands still. */
  shower?: boolean;
}

const SWARMS: Record<HazardKind, Swarm> = {
  meteor: { rate: 9, aimed: 0.022, sizes: [0.03, 0.065], drift: 0.45, force: 0.95, shower: true },
  asteroid: { rate: 2.2, aimed: 0.08, sizes: [0.05, 0.24], drift: 0.05, force: 1 },
  ice: { rate: 2.8, aimed: 0.07, sizes: [0.035, 0.17], drift: 0.04, force: 0.95 },
  satellite: { rate: 0.9, aimed: 0.16, sizes: [0.1, 0.17], drift: 0.12, force: 1 },
  comet: { rate: 0.7, aimed: 0.16, sizes: [0.06, 0.1], drift: 0.35, force: 1, shower: true },
};
/** How far away they appear, and how far from its path the others pass. */
const HORIZON = 9;
const NARROWEST = 0.36;
const WIDEST = 3.2;
/** How large the ship is, and how near to its middle those that are on their way to it are aimed. */
const SHIP = 0.07;
const AIM = 0.06;
/** With the lever further up than the first of these, the ship goes past everything faster, and at the top by this much. */
const FAST_FROM = 0.5;
const FAST = 0.6;
/** Seconds after a hit in which nothing else hits, so that there is never more than one glow in a second. */
const SPARED_SECONDS = 1.4;
/** Slower than this counts as standing still. Then nothing hits, and what drifts comes to rest. */
const PARKED = 0.03;
/** A shower can still be watched for so many seconds then, coming down more slowly. After that no more of it comes, and what is still there soon fades, so that nothing moves any more. */
const WATCHED_SECONDS = 30;
const FADE_AFTER = 10;
const WATCHED_RATE = 0.4;
/** What passes the ship no further away than this is in its way. */
const IN_THE_WAY = 0.5;
const REST_SECONDS = 1.6;
/** Seconds for which a swarm still comes along after the ship has left its place, which can be crossed in no time. */
const LINGER_SECONDS = 7;
/** Aliens come once in about so many seconds of flying, and not right after boarding. A visit lasts so long. */
const ALIENS_EVERY = 240;
const ALIENS_NOT_BEFORE = 40;
export const VISIT_SECONDS = 11;
/** How many times faster they do everything, and so are off again, once the ship gets near the ground. */
const HURRY = 8;

/** How the ship moves among what is in the way. `pace` is its share of full speed, along the camera's axes. */
export function paceAmong(pace: Vector3): Vector3 {
  const above = Math.min(1, Math.max(0, (pace.length() - FAST_FROM) / (1 - FAST_FROM)));
  return pace.clone().multiplyScalar(1 + FAST * above * above * (3 - 2 * above));
}

/** What is in the way at each place, if anything. */
export function hazardAt(world: PlaceholderWorld, pose: CameraPose): Surroundings {
  if (world.inGarden(pose)) return 'clear';
  let nearest: { name: string; far: boolean; share: number } | null = null;
  for (const { name, frame, radiusMetres, place } of world.bodiesNear(pose.frame)) {
    const share = world.metresTo(pose, frame) / radiusMetres;
    if (share < NEAR_BODY && share < (nearest?.share ?? Infinity)) nearest = { name, far: place !== undefined, share };
  }
  // The ground is for looking at, so nothing made up is in the way there.
  if (nearest?.name === 'Earth' && !nearest.far) return world.heightOverEarth(pose) < ORBITS_FROM ? 'clear' : 'satellite';
  if (nearest && nearest.name !== 'Sun' && nearest.share < NEAR_GROUND) return 'clear';
  if (nearest) return nearest.far ? 'asteroid' : (AROUND[nearest.name] ?? 'meteor');
  if (world.galaxyAround(pose.frame)?.id !== 'galaxy') return null;
  const fromSun = world.metresTo(pose, world.tree.get('system')) / AU;
  return fromSun > 2 && fromSun < 3.6 ? 'asteroid' : fromSun > 30 && fromSun < 60 ? 'comet' : null;
}
/** Within so many times its radius from its middle, a body decides what is around, and nearer than the other nothing is. */
const NEAR_BODY = 22;
const NEAR_GROUND = 1.5;
/** How many metres above Earth there are satellites. */
const ORBITS_FROM = 500e3;
/** The Sun has comets that dive towards it, and Jupiter asteroids that share its orbit. The next three have rings, and Enceladus makes one. Pluto is where comets come from. The rest get meteors. */
const AROUND: Record<string, HazardKind> = {
  Sun: 'comet', Jupiter: 'asteroid', Saturn: 'ice', Uranus: 'ice', Neptune: 'ice', Enceladus: 'ice', Pluto: 'comet', Charon: 'comet', Ceres: 'asteroid', Vesta: 'asteroid', Bennu: 'asteroid',
};

/** Everything that comes past a ship, and what of it hits. */
export class Hazards {
  things: Hazard[] = [];
  visit: Visit | null = null;
  /** Whether aliens may come. */
  welcome = true;
  /** Whether anything has moved since the last picture. */
  moving = false;
  private readonly random: () => number;
  private kind: HazardKind | null = null;
  private lingering = 0;
  private spared = 0;
  private flown = 0;
  private rested = 0;
  private count = 0;
  /** From 0 to 1, how much those that drift are moving. */
  private awake = 0;
  /** The way a shower goes, along the axes of the camera. */
  private readonly shower = new Vector3(-0.72, -0.62, 0.3).normalize();

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  /**
   * Moves everything on. `pace` is how the ship moves among them, along the camera's axes, and `turn` takes a
   * direction along the axes the camera had before to the same direction along those it has now.
   */
  update(seconds: number, there: Surroundings, pace: Vector3, turn: Quaternion): { hit: Hit | null; visited: boolean } {
    const speed = pace.length();
    const parked = speed < PARKED;
    const clear = there === 'clear';
    if (clear) this.kind = null;
    else if (there) [this.kind, this.lingering] = [there, LINGER_SECONDS];
    else if ((this.lingering -= seconds) <= 0) this.kind = null;
    this.spared -= seconds;
    this.awake += ((parked ? 0 : 1) - this.awake) * (1 - Math.exp(-seconds / REST_SECONDS));
    if (parked && this.awake < 0.02) this.awake = 0;

    this.shower.applyQuaternion(turn);
    this.rested = parked ? this.rested + seconds : 0;
    if (this.kind) {
      const { rate, shower } = SWARMS[this.kind];
      const watched = parked && shower && this.rested < WATCHED_SECONDS;
      if (this.random() < rate * (watched ? WATCHED_RATE : parked ? 0 : Math.min(1, speed)) * seconds) this.send(this.kind, pace, watched ? false : undefined);
    }

    let hit: Hit | null = null;
    this.moving = this.visit !== null || turn.w < 1 - 1e-12 || !parked || (clear && this.things.length > 0);
    const kept: Hazard[] = [];
    for (const thing of this.things) {
      thing.position.applyQuaternion(turn);
      thing.drift.applyQuaternion(turn);
      const { shower } = SWARMS[thing.kind];
      const own = shower ? 1 : this.awake;
      const fading = clear || (shower && this.rested > WATCHED_SECONDS + FADE_AFTER);
      const step = thing.drift.clone().multiplyScalar(own).sub(pace).multiplyScalar(seconds);
      if (own > 0) this.moving = true;
      thing.turned += own * seconds * (0.3 + 1.2 * thing.look);
      thing.shown = Math.min(1, thing.shown + (fading ? -2 : 2) * seconds);
      if (thing.shown <= 0) continue;
      const nearest = nearestOnTheWay(thing.position, step);
      const coming = thing.position.dot(step) < 0;
      if (coming && !clear && !hit && !parked && this.spared <= 0 && nearest.length() < thing.radius + SHIP) {
        // Half of where it came from, so that it shows in the window even if it only grazes the ship.
        const from = nearest.divideScalar(thing.radius + SHIP).addScaledVector(step.normalize(), -0.6).normalize();
        const { sizes, force } = SWARMS[thing.kind];
        hit = { kind: thing.kind, from, force: force * (0.8 + 0.2 * (thing.radius / sizes[1])) };
        this.spared = SPARED_SECONDS;
        continue;
      }
      thing.position.add(step);
      const away = thing.position.length();
      const passed = thing.position.dot(step) > 0 && (thing.position.z > 1 || away > 0.8 * HORIZON);
      if (away < 1.4 * HORIZON && !passed) kept.push(thing);
    }
    this.things = kept;
    return { hit, visited: this.receive(seconds, parked, clear) };
  }

  /** Sends one more towards the ship, to pass it or, if it is aimed, to hit it. `near` brings it closer from the start. */
  send(kind: HazardKind, pace: Vector3, aimed = this.random() < SWARMS[kind].aimed, near = 1): void {
    const { random } = this;
    const { sizes, drift, shower } = SWARMS[kind];
    const own = shower ? this.shower.clone().addScaledVector(anyWay(random), 0.06) : anyWay(random);
    own.multiplyScalar(drift * (0.6 + 0.8 * random()));
    const way = own.clone().sub(pace);
    if (way.lengthSq() < 1e-6) return;
    way.normalize();
    // Where it will be when it is nearest: beside the path, all around it.
    const aside = new Vector3(1, 0, 0).cross(way);
    if (aside.lengthSq() < 0.01) aside.set(0, 1, 0).cross(way);
    aside.normalize().applyAxisAngle(way, 2 * Math.PI * random());
    aside.multiplyScalar(aimed ? AIM * random() : NARROWEST + (WIDEST - NARROWEST) * Math.sqrt(random()));
    this.things.push({
      id: this.count++,
      kind,
      position: aside.addScaledVector(way, -HORIZON * near),
      drift: own,
      radius: sizes[0] + (sizes[1] - sizes[0]) * random() ** 1.8,
      look: random(),
      turned: 2 * Math.PI * random(),
      shown: 0,
    });
  }

  /** Those that will hit the ship, or nearly, if it goes on like this. */
  inTheWay(pace: Vector3): Hazard[] {
    if (pace.length() < PARKED) return [];
    return this.things.filter(({ position, drift }) => {
      const way = drift.clone().sub(pace).normalize();
      const left = -position.dot(way);
      return left > 0 && position.clone().addScaledVector(way, left).length() < IN_THE_WAY;
    });
  }

  /** Lets aliens come and have a look, unless some already are. */
  invite(): void {
    const { random } = this;
    this.visit ??= { elapsed: 0, side: random() < 0.5 ? -1 : 1, crew: random() < 0.25 ? 3 : 1, look: random() };
  }

  /** Leaves everything behind. */
  clear(): void {
    this.moving = this.things.length > 0 || this.visit !== null;
    this.things = [];
    this.visit = this.kind = null;
    this.lingering = this.awake = this.rested = 0;
  }

  /** Whether aliens have just come. */
  private receive(seconds: number, parked: boolean, clear: boolean): boolean {
    if (this.visit) {
      this.visit.elapsed += clear ? HURRY * seconds : seconds;
      if (this.visit.elapsed > VISIT_SECONDS) this.visit = null;
      return false;
    }
    if (parked || clear) return false;
    this.flown += seconds;
    if (!this.welcome || this.flown < ALIENS_NOT_BEFORE || this.random() > seconds / ALIENS_EVERY) return false;
    this.invite();
    return true;
  }
}

/** Seconds in which aliens come closer, and after which they are off again. */
const COMING = 2.2;
const LEAVING = 8.8;

/**
 * Where aliens are on the window, with its edges at -1 and 1, how far away, where 1 is as near as they get, and how
 * much they lean, in radians. Those that come `behind` do it all so many seconds later.
 */
export function placeOfVisit({ elapsed, side }: Visit, behind = 0): { x: number; y: number; far: number; lean: number } {
  const now = Math.max(0, elapsed - behind);
  const between = (from: number, to: number, share: number) => from + (to - from) * share;
  const there = 1 - (1 - Math.min(1, now / COMING)) ** 3;
  // While they look, they drift from one side to the other.
  const looking = Math.min(1, Math.max(0, (now - COMING) / (LEAVING - COMING)));
  const x = between(1.7, between(0.32, -0.26, looking * looking * (3 - 2 * looking)), there);
  const y = between(0.95, 0.28 + 0.035 * Math.sin(2.1 * now), there);
  const gone = Math.max(0, (now - LEAVING) / (VISIT_SECONDS - LEAVING)) ** 3;
  return { x: side * between(x, -1.1, gone), y: between(y, 1.5, gone), far: between(between(6, 1, there), 16, gone), lean: -side * (0.45 * (1 - there) + 0.12 * Math.sin(1.3 * now) + 0.9 * Math.min(1, 6 * gone)) };
}

/** The place nearest to the ship on a step from somewhere. */
function nearestOnTheWay(from: Vector3, step: Vector3): Vector3 {
  const length = step.lengthSq();
  const share = length > 0 ? Math.min(1, Math.max(0, -from.dot(step) / length)) : 0;
  return from.clone().addScaledVector(step, share);
}

function anyWay(random: () => number): Vector3 {
  const z = 2 * random() - 1;
  const angle = 2 * Math.PI * random();
  const flat = Math.sqrt(1 - z * z);
  return new Vector3(flat * Math.cos(angle), flat * Math.sin(angle), z);
}
