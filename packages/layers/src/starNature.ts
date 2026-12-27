import { Vector3 } from 'three';
import { dwarfAt, SUN_KELVIN, SUN_RADIUS } from './starLooks';

export const DAY = 86_400;
/** The pull of the Sun's mass, in m³/s². */
const SUN_PULL = 1.32712e20;
/** A cell of the Sun's boiling face: metres across, and seconds until others have taken its place. */
const GRANULE = 1e6;
const GRANULE_LASTS = 600;
/** How much longer larger cells last: the cells of 30,000 km that come up on the Sun stay for a day or two. */
export const LARGER_LASTS = 1.58;
/** And between one star and another: on R Doradus, cells of a hundred million kilometres change within a month. */
const GIANT_LASTS = 0.73;

/** What the face of a star is like, as far as that follows from its size and temperature. */
export interface StarFace {
  kind: 'sunlike' | 'giant' | 'dwarf' | 'hot' | 'remnant';
  /** Metres across the cells that boil up, and seconds that they last. */
  cell: number;
  lasts: number;
  /** How much hotter their middles are than their edges, as a share. */
  contrast: number;
  /** How much patterns much larger than the cells show. From 1 on, the cells themselves show less. */
  wide: number;
  /** How much cooler spots are than what is around them, as a share. On hot stars they are hotter instead. */
  spotsCooler: number;
  /** Days for one turn. */
  turn: number;
  /** How far the poles are from the middle, compared with the equator. A star that turns fast bulges. */
  flat: number;
  /** How warm the equator is, compared with the poles: what bulges is pulled on less, and cooler. */
  equator: number;
}

/** Stars turn at most at this share of the speed that would tear them apart. */
const FASTEST = 0.9;

/** What most giants weigh, in Suns. They weigh little more than the Sun, unless they shine as only the heaviest can. */
const GIANT_MASS = 1.2;
/** How many Suns a cool star has to shine like to be a supergiant. */
const SUPERGIANT = 2e4;

/** The kind of a star, and roughly how many Suns it weighs. */
function kindOf(kelvin: number, suns: number): { kind: StarFace['kind']; mass: number } {
  if (suns < 0.05) return { kind: 'remnant', mass: 0.6 };
  if (kelvin > 7300) return { kind: 'hot', mass: dwarfAt('kelvin', kelvin, 'mass') * Math.max(1, suns / 8) ** 0.5 };
  if (suns > 3) return { kind: 'giant', mass: suns ** 2 * (kelvin / SUN_KELVIN) ** 4 > SUPERGIANT ? 14 : GIANT_MASS };
  return { kind: kelvin < 4000 ? 'dwarf' : 'sunlike', mass: suns ** 1.25 };
}

/** How fast something would go round a star just above its equator, in metres a second. A star that turns as fast flies apart. */
const orbiting = (mass: number, radiusMetres: number): number => Math.sqrt((SUN_PULL * mass) / radiusMetres);

/**
 * Where the axis of a star may point, if its edge is seen to turn towards or away from us at some speed,
 * and how fast its equator turns then: the more it is seen from above a pole, the faster. `tries` are
 * directions to choose from, and `sight` is the way to us. `tilt` is the angle between that and the axis, if it was measured.
 */
export function spinOf(kelvin: number, radiusMetres: number, seen: number, sight: Vector3, tries: () => Vector3, tilt: number | null = null): { axis: Vector3; speed: number } {
  if (tilt !== null) return { axis: sight.clone().applyAxisAngle(tries().cross(sight).normalize(), tilt), speed: seen / Math.sin(tilt) };
  const most = FASTEST * orbiting(kindOf(kelvin, radiusMetres / SUN_RADIUS).mass, radiusMetres);
  for (let i = 0; i < 30; i++) {
    const axis = tries();
    const speed = seen / axis.clone().cross(sight).length();
    if (speed < most) return { axis, speed };
  }
  // So fast that it can only be seen from the side.
  return { axis: tries().cross(sight).normalize(), speed: Math.min(seen, most) };
}

/**
 * The heaviest stars have bright spots, where a magnetic field from below their face lets more heat through: Cantiello & Braithwaite 2011.
 * They shine like so many Suns at least, and the spots are hotter by this share, a few times more than on real stars.
 */
const BRIGHT_SPOTS_FROM = 1500;
const BRIGHT_SPOTS = 0.09;

/** What follows from the size and temperature of a star, and from how fast its equator turns, in metres a second. */
export function faceOf(kelvin: number, radiusMetres: number, speed = 0): StarFace {
  const suns = radiusMetres / SUN_RADIUS;
  const { kind, mass } = kindOf(kelvin, suns);
  // Cells are as large as the gas is deep: more in hot gas, less where the star pulls hard.
  const cell = Math.min(0.45 * radiusMetres, (GRANULE * kelvin * suns ** 2) / (SUN_KELVIN * mass));
  const apart = orbiting(mass, radiusMetres);
  const fast = Math.min(FASTEST * apart, speed);
  const share = kind === 'remnant' ? 0 : (fast / apart) ** 2;
  const flat = 1 / (1 + share / 2);
  return {
    kind,
    cell,
    lasts: GRANULE_LASTS * (cell / GRANULE) ** GIANT_LASTS,
    contrast: { sunlike: 0.2, giant: 0.1 + 0.08 * between(suns, 60, 300), dwarf: 0.07, hot: 0, remnant: 0 }[kind],
    // The heaviest have a few huge ones too, which telescopes together have seen on Betelgeuse.
    wide: { sunlike: 0.12, giant: mass > 10 ? 3.2 : 0.5, dwarf: 0.12, hot: 0, remnant: 0 }[kind],
    // From 1,900 K on stars like the Sun to 350 K on the coolest dwarfs: Berdyugina 2005.
    spotsCooler: kind === 'hot' ? -BRIGHT_SPOTS : Math.max(300, 350 + 0.62 * (kelvin - 3300)) / kelvin,
    turn: (2 * Math.PI * radiusMetres) / fast / DAY,
    flat,
    // Espinosa Lara & Rieutord 2011. It fits what telescopes saw on Alkaid, Altair and Regulus.
    equator: Math.sqrt(2 / (2 + share)) * (1 - share) ** (1 / 12) * Math.exp((-4 * share) / (3 * (2 + share) ** 3)),
  };
}

// --- What sets a star apart --------------------------------------------------------

/** What astronomers noticed about a star. See pipeline/star_traits.py. */
export interface StarTraits {
  /** Days for one turn, where its spots or patches showed that. */
  turns?: number;
  /** Its face has patches of metals, which a magnetic field holds in place. */
  patches?: 1;
  /** Its dark spots are far larger than those of the Sun. */
  spots?: 1;
  /** Gas that it threw off goes round it in a disc. */
  disc?: 1;
  /** Days for one swing of the waves on its face. */
  ripples?: number;
  /** Days in which it swells and shrinks, or 0 if nobody knows, and by how many magnitudes its light changes meanwhile. */
  swells?: [days: number, magnitudes: number];
  pair?: StarPair;
}

/**
 * A companion too close to be seen apart from here. How many times the Sun's radius it is away, its size in Suns,
 * the share of the light that comes from the star itself, and the degrees between the axis of its path and the line to us, if known.
 */
export type StarPair = [days: number, away: number, suns: number, kelvin: number, share: number, tilt: number | null];

/** What was measured on a star, for drawing it up close. */
export interface StarKnown {
  /** How fast its edge turns towards or away from us at least, and radians between its axis and the line to us. */
  kmPerSecond: number | null;
  tilt: number | null;
  traits: StarTraits;
  /** Whether it was looked at closely enough to say that it lacks what is rare. */
  studied: boolean;
}

/** Everything that makes a star look different from others of its size and temperature. */
export interface StarNature {
  /** Where its axis points, and how fast its equator turns, in metres a second. */
  axis: Vector3;
  speed: number;
  /** Always gives the same star the same cells, spots and streamers. */
  seed: number;
  /** How much of its face spots cover, dark ones or on the heaviest stars bright ones, compared with the Sun, how many pairs of them there are, and from and to how many degrees from the equator. */
  activity: number;
  pairs: number;
  belt: readonly [from: number, to: number];
  /** The radius of a dark spot over one of its poles, for a star with a radius of one, or 0. */
  cap: number;
  /** How much brighter and darker wide regions of its face are than on others like it. */
  broad: number;
  /** How strongly patches of metals show, from 0 to 1, and where its magnetic field points, along its own axes. */
  patches: number;
  magnetic: Vector3;
  /** How many waves run around it, for two sets of them, the days for one swing, and how much hotter they are, as a share. */
  waves: { around: readonly [number, number]; days: number; strength: number } | null;
  /** How far a disc of gas around it reaches, in its radii, or 0. */
  disc: number;
  /** Days in which it swells and shrinks, and by which share its size and its temperature change to either side. */
  swells: { days: number; wide: number; hot: number; from: number } | null;
  /** How far the gas at its edge thins out, in its radii. */
  haze: number;
}

/** The Sun takes so many days for one turn at its equator. */
const SUN_TURNS = 25.4;

export const sunNature = (axis: Vector3): StarNature => ({ axis, speed: speedOf(SUN_RADIUS, SUN_TURNS), seed: 3, activity: 1, pairs: 6, belt: [6, 30], cap: 0, broad: 1, patches: 0, magnetic: axis, waves: null, disc: 0, swells: null, haze: hazeOf(SUN_KELVIN, 1, 1) });

function speedOf(radiusMetres: number, days: number): number {
  return (2 * Math.PI * radiusMetres) / (days * DAY);
}

/** Gas thins out over a longer way where it is hot and the star pulls weakly. Waves lift it farther up, which telescopes saw on giants. */
function hazeOf(kelvin: number, suns: number, mass: number): number {
  return (LIFTED * 1.9e-4 * kelvin * suns) / (SUN_KELVIN * mass);
}
const LIFTED = 40;

/**
 * How fast stars were seen to turn that burn hydrogen, by their temperature: a tenth of them more slowly
 * than the first speed in km/s, half of them than the second, and nine tenths than the third.
 * Worked out from the 3,008 stars in the Bright Star Catalogue whose speeds are known.
 */
const SEEN_TO_TURN = [
  [27000, 25, 140, 297],
  [16500, 27, 140, 300],
  [11500, 39, 165, 301],
  [9200, 32, 98, 215],
  [8200, 55, 126, 210],
  [7500, 65, 127, 213],
  [7000, 23, 86, 153],
  [6600, 6, 23, 85],
  [6200, 3, 10, 30],
] as const;
/** What has swollen since turns more slowly. */
const SWOLLEN_SLOWER = [0.65, 0.35] as const;

/** The speed in km/s that such a star would be seen to turn at, for a chance from 0 to 1. */
export function speedLike(kelvin: number, suns: number, chance: number): number {
  const { length } = SEEN_TO_TURN;
  const next = SEEN_TO_TURN.findIndex(([hot]) => hot < kelvin);
  const cooler = next < 0 ? length - 1 : Math.max(1, next);
  const [low, high] = [SEEN_TO_TURN[cooler]!, SEEN_TO_TURN[cooler - 1]!];
  const share = Math.min(1, Math.max(0, (kelvin - low[0]) / (high[0] - low[0])));
  const [slow, half, fast] = [1, 2, 3].map((i) => low[i]! + share * (high[i]! - low[i]!)) as [number, number, number];
  const swollen = suns / dwarfAt('kelvin', kelvin, 'radius');
  const speeds = [0, slow, half, fast, 1.35 * fast];
  const shares = [0, 0.1, 0.5, 0.9, 1];
  const at = Math.max(1, shares.findIndex((part) => chance <= part));
  const seen = speeds[at - 1]! + ((chance - shares[at - 1]!) / (shares[at]! - shares[at - 1]!)) * (speeds[at]! - speeds[at - 1]!);
  return seen * (swollen > 5 ? SWOLLEN_SLOWER[1] : swollen > 1.9 ? SWOLLEN_SLOWER[0] : 1);
}

/**
 * Days for one turn of a star that boils, after so many million years. The wind that its magnetic field takes along
 * slows it down: Mamajek & Hillenbrand 2008. The Sun comes out at 26 days.
 */
export const turnAfter = (kelvin: number, millionYears: number): number => 0.407 * Math.max(0.02, dwarfAt('kelvin', kelvin, 'bV') - 0.495) ** 0.325 * millionYears ** 0.566;

/**
 * How much of its face spots cover, compared with the Sun: more the faster it turns, and the longer its gas takes to
 * boil up from below, until it can take no more. After Wright et al. 2011.
 */
export function activityOf(mass: number, turnDays: number): number {
  const heavy = Math.log10(mass);
  const boils = 10 ** (1.16 - 1.49 * heavy - 0.54 * heavy ** 2);
  return Math.min(MOST_ACTIVE, (SUN_TURNS / 14.5 / (turnDays / boils)) ** 2);
}
const MOST_ACTIVE = 100;

/** Red giants swing in so many days for the square root of their radius to the third power by their mass, all in Suns. */
const GIANT_SWINGS = 0.06;
/** From how many magnitudes on so little of the light of a giant can be seen, that how long it swings tells its size better. */
const MOSTLY_HIDDEN = 2.5;

/** How many Suns wide a giant like Mira is, from how long it swings, or 0 for other stars. */
export function swingingRadius(kelvin: number, { swells: [days, magnitudes] = [0, 0] }: StarTraits): number {
  return kelvin < 3800 && magnitudes > MOSTLY_HIDDEN ? (days / GIANT_SWINGS) ** (2 / 3) * GIANT_MASS ** (1 / 3) : 0;
}
/** Stars that threw off a disc turn at least at this share of the speed that would tear them apart. */
const DISC_SPEED = 0.8;
/** Two stars that go round each other in fewer days than this always show each other the same side. */
const LOCKED = 12;

/** What a star is like: as it was measured, and where nobody knows, drawn from what is usual for stars like it. `sight` points from it to us. */
export function natureOf(kelvin: number, radiusMetres: number, { kmPerSecond, tilt, traits, studied }: StarKnown, sight: Vector3, random: () => number): StarNature {
  const suns = radiusMetres / SUN_RADIUS;
  const { kind, mass } = kindOf(kelvin, suns);
  const apart = orbiting(mass, radiusMetres);
  const anyWay = () => randomDirection(random);
  const tilted = (angle: number) => sight.clone().applyAxisAngle(anyWay().cross(sight).normalize(), angle);
  const young = suns < 1.9 * dwarfAt('kelvin', kelvin, 'radius');
  const perhaps = (chance: number) => random() < chance && !studied;
  const seen = kmPerSecond ? 1000 * kmPerSecond : null;

  // One in twelve of these has a strong magnetic field, which keeps metals in place and has slowed it down.
  const magnetic = traits.patches === 1 || (kind === 'hot' && kelvin < 15000 && young && perhaps(1 / 12));
  // One in six stars this hot turns so fast that it throws off gas.
  const throws = traits.disc === 1 || (kelvin > 11000 && kelvin < 31000 && young && !magnetic && perhaps(1 / 6));
  const orbit = traits.pair?.[5] ? (traits.pair[5] * Math.PI) / 180 : null;

  const age = Math.min(200 + 9300 * random(), 10_000 / Math.max(0.5, mass) ** 2.5);
  const spin = ((): { axis: Vector3; speed: number } => {
    const at = tilt ?? orbit;
    const turns = traits.turns ?? (traits.pair && traits.pair[0] < LOCKED && !seen ? traits.pair[0] : null);
    if (turns) {
      const speed = Math.min(FASTEST * apart, speedOf(radiusMetres, turns));
      return { speed, axis: at !== null ? tilted(at) : seen ? tilted(Math.asin(Math.min(1, seen / speed))) : anyWay() };
    }
    if (throws) {
      const speed = Math.max(DISC_SPEED * apart, Math.min(FASTEST * apart, seen ?? 0));
      return { speed, axis: at !== null ? tilted(at) : seen ? tilted(Math.asin(Math.min(1, seen / speed))) : anyWay() };
    }
    if (seen) return spinOf(kelvin, radiusMetres, seen, sight, anyWay, at !== null && seen / Math.sin(at) < FASTEST * apart ? at : null);
    const axis = at !== null ? tilted(at) : anyWay();
    // Aldebaran takes about two years, and Betelgeuse thirty.
    if (kind === 'giant') return { axis, speed: speedOf(radiusMetres, 180 * (suns / 10) ** 0.93 * 10 ** (0.6 * (random() - 0.5))) };
    if (kind === 'remnant') return { axis, speed: speedOf(radiusMetres, 0.2 * 10 ** random()) };
    if (magnetic) return { axis, speed: speedOf(radiusMetres, 1.5 * 10 ** (0.9 * random())) };
    // Half of the reddest dwarfs have hardly slowed down yet or take months, with few in between: Newton et al. 2016.
    if (kelvin < 3500) return { axis, speed: speedOf(radiusMetres, random() < 0.25 ? 0.4 * 10 ** (1.1 * random()) : 50 * 10 ** (0.5 * random())) };
    if (kelvin < 6300) return { axis, speed: Math.min(FASTEST * apart, speedOf(radiusMetres, turnAfter(kelvin, age))) };
    return spinOf(kelvin, radiusMetres, 1000 * speedLike(kelvin, suns, random()), sight, anyWay);
  })();

  const turn = (2 * Math.PI * radiusMetres) / spin.speed / DAY;
  // Old stars have quiet years, as the Sun does.
  const now = 0.15 + 0.85 * random();
  const boils = kind === 'sunlike' || kind === 'dwarf';
  const usual = boils ? activityOf(mass, turn) * between(kelvin, 7100, 6300) : 0;
  const bright = kind === 'hot' && suns ** 2 * (kelvin / SUN_KELVIN) ** 4 > BRIGHT_SPOTS_FROM && !magnetic;
  const activity = bright ? 20 + 60 * random() : traits.spots ? Math.max(usual, 0.7 * MOST_ACTIVE) : usual * (usual < 10 ? now : 1);
  const fast = between(Math.log(turn), Math.log(15), Math.log(2));

  // Deneb and Rigel do, and all others that are as hot and have swollen as much.
  const heaves = kind === 'hot' && suns > 5 * dwarfAt('kelvin', kelvin, 'radius');
  const swings = traits.ripples ?? (heaves ? 2 + 18 * random() : kelvin > 19000 && kelvin < 32000 && perhaps(0.3) ? 0.1 + 0.15 * random() : kelvin > 10500 && kelvin < 19000 && young && perhaps(0.25) ? 0.8 + 2.2 * random() : kelvin > 6900 && kelvin < 8600 && suns > 1 && perhaps(0.5) ? 0.03 + 0.17 * random() : 0);
  // All giants this cool swell and shrink, the coolest the most.
  const cool = kind === 'giant' && kelvin < 3800 && !studied;
  const [days, magnitudes] = traits.swells ?? (cool ? [0, 0.1 + 5 * between(kelvin, 3500, 2900) * (0.3 + 0.7 * random())] : [0, 0]);

  return {
    ...spin,
    seed: Math.floor(1000 * random()),
    activity,
    pairs: activity > 0.02 ? Math.max(1, Math.round(6 * Math.min(1, activity > 3 ? 1 : now + 0.1))) : 0,
    // On stars that turn fast, they come up nearer to the poles: Schüssler & Solanki 1992.
    belt: bright ? [0, 64] : [6 + 19 * fast, 30 + 32 * fast],
    cap: activity > 25 && fast > 0.2 && boils ? 0.45 + 0.4 * random() : traits.spots ? 0.7 : 0,
    broad: boils ? 1 + 3 * random() : mass > 10 ? 0.7 * 1.9 ** random() : 0.6 * 4 ** random(),
    patches: magnetic ? 0.5 + 0.5 * random() : 0,
    magnetic: anyWay(),
    waves: swings ? { around: [1 + Math.floor(6 * random()), 2 + Math.floor(8 * random())], days: swings, strength: WAVES * (0.5 + 0.5 * random()) } : null,
    disc: throws ? 3 + 4 * random() : 0,
    swells: magnitudes ? { days: days || GIANT_SWINGS * Math.sqrt(suns ** 3 / mass), ...swing(kelvin, magnitudes), from: random() } : null,
    haze: hazeOf(kelvin, suns, mass),
  };
}
/** Waves are a few times stronger here than on real stars, or nobody would see them. */
const WAVES = 0.05;

/**
 * How much a star swells and heats up to either side of its usual self, for how much its light changes. Delta Cephei: by 5% and 8%.
 * What the light of red giants does is mostly up to dust and steam above them, which come and go.
 */
function swing(kelvin: number, magnitudes: number): { wide: number; hot: number } {
  if (kelvin > 4600) return { wide: Math.min(0.08, 0.06 * magnitudes), hot: Math.min(0.12, 0.09 * magnitudes) };
  return { wide: Math.min(0.16, 0.03 + 0.017 * magnitudes), hot: Math.min(0.12, 0.02 + 0.0125 * magnitudes) };
}

/** Every direction is as likely as any other. */
export function randomDirection(random: () => number): Vector3 {
  const z = 2 * random() - 1;
  const angle = 2 * Math.PI * random();
  const flat = Math.sqrt(1 - z * z);
  return new Vector3(flat * Math.cos(angle), flat * Math.sin(angle), z);
}

/** From 0 to 1 while a value goes from one to another. */
export function between(value: number, from: number, to: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
