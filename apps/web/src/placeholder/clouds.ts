import { Quaternion, Vector3 } from 'three';
import { SUN_IN_GALAXY } from '@universe/engine';
import { GALAXY_PARTS, randomDirection, type GalaxyPicture } from '@universe/layers';

export { randomDirection };

/** Clouds of dots for what nobody can map star by star: the whole Milky Way, and the insides of other galaxies. */
export interface PointData {
  /** x, y, z triples. */
  positions: number[];
  colors: number[];
}

const DOTS = 90_000;
const DEGREE = Math.PI / 180;

interface Arm {
  name: string;
  /** Angles round the centre of the galaxy between which it has been measured. 0 is towards the Sun, and they grow the way the galaxy turns. */
  from: number;
  to: number;
  /** Where it bends, and how far from the centre that is, in parsecs. */
  kink: number;
  radius: number;
  /** How steeply it winds inwards, before the kink and after it. */
  before: number;
  after: number;
  /** In parsecs. */
  width: number;
  /** How much farther to draw it at each end, where it is a guess. */
  outwards: number;
  inwards: number;
}

/**
 * The arms of the Milky Way, measured by radio from young stars in them: Reid et al. 2019,
 * table 2. All angles are in degrees. Nobody has measured the far side of the galaxy; there
 * the arms simply go on winding as most of them do.
 */
export const ARMS: readonly Arm[] = [
  { name: 'Norma', from: 5, to: 54, kink: 18, radius: 4460, before: -1, after: 19.5, width: 140, outwards: 280, inwards: 0 },
  { name: 'Scutum-Centaurus', from: 0, to: 104, kink: 23, radius: 4910, before: 14.1, after: 12.1, width: 230, outwards: 300, inwards: 20 },
  { name: 'Sagittarius-Carina', from: 2, to: 97, kink: 24, radius: 6040, before: 17.1, after: 1, width: 270, outwards: 250, inwards: 100 },
  { name: 'Local', from: -8, to: 34, kink: 9, radius: 8260, before: 11.4, after: 11.4, width: 310, outwards: 12, inwards: 12 },
  { name: 'Perseus', from: -23, to: 115, kink: 40, radius: 8870, before: 10.3, after: 8.7, width: 350, outwards: 100, inwards: 230 },
  { name: 'Outer', from: -16, to: 71, kink: 18, radius: 12240, before: 3, after: 9.4, width: 650, outwards: 40, inwards: 10 },
];
/** How steeply the arms wind where nobody has measured them. */
const USUAL_PITCH = 10;
/** The bar in the middle: half its length in parsecs, and its angle from the line to the Sun. Wegg et al. 2015. */
const BAR_LENGTH = 5000;
const BAR_ANGLE = 30 * DEGREE;

/** Parsecs from the centre of the galaxy to the middle of an arm, at an angle in degrees. */
export function armRadius(arm: Arm, angle: number): number {
  const measured = Math.min(arm.to, Math.max(arm.from, angle));
  const pitch = measured < arm.kink ? arm.before : arm.after;
  const wound = (measured - arm.kink) * DEGREE * Math.tan(pitch * DEGREE) + (angle - measured) * DEGREE * Math.tan(USUAL_PITCH * DEGREE);
  return arm.radius * Math.exp(-wound);
}

/**
 * The Milky Way as it may look from outside, in parsecs: a bar, a disc and arms where they
 * have been measured. It leaves room around the Sun, where the real stars are.
 */
export function milkyWay(random: () => number): PointData & GalaxyPicture {
  const positions: number[] = [];
  const colors: number[] = [];
  const parts: number[] = [];
  const at = new Vector3();
  const lengths = ARMS.map((arm) => (arm.to - arm.from + arm.outwards + arm.inwards) * (arm.name === 'Local' ? 0.6 : 1));
  const whole = lengths.reduce((sum, length) => sum + length, 0);
  while (positions.length < DOTS * 3) {
    const part = random();
    let color: readonly number[];
    if (part < 0.16) {
      // The Sun is on the -x side, and the galaxy turns towards +y there. The near end of the bar is ahead of us.
      const along = (BAR_LENGTH * spread(random)) / 1.8;
      const taper = 1 - 0.65 * Math.min(1, Math.abs(along) / BAR_LENGTH);
      at.set(-along, spread(random) * 1100 * taper, spread(random) * 600 * taper);
      at.applyAxisAngle(new Vector3(0, 0, 1), -BAR_ANGLE);
      color = [1, 0.8, 0.52];
    } else if (part < 0.52) {
      // An exponential disc, 2,600 parsecs in scale.
      const r = -2600 * Math.log((1 - random()) * (1 - random()));
      if (r > 16_000) continue;
      const angle = random() * 2 * Math.PI;
      at.set(r * Math.cos(angle), r * Math.sin(angle), spread(random) * 300);
      color = [0.95, 0.84, 0.7];
    } else {
      let pick = random() * whole;
      const arm = ARMS[lengths.findIndex((length) => (pick -= length) < 0)] ?? ARMS[0]!;
      const angle = arm.from - arm.outwards + random() * (arm.to - arm.from + arm.outwards + arm.inwards);
      const middle = armRadius(arm, angle);
      const r = middle + spread(random) * Math.max(1.5 * arm.width, 0.07 * middle);
      at.set(-r * Math.cos(angle * DEGREE), r * Math.sin(angle * DEGREE), spread(random) * 100);
      // Here and there a cloud of glowing gas.
      color = random() < 0.05 ? [1, 0.36, 0.45] : [0.42 + random() * 0.2, 0.58 + random() * 0.15, 1];
    }
    if (at.distanceTo(SUN_IN_GALAXY) < 300) continue;
    positions.push(at.x, at.y, at.z);
    colors.push(...color);
    parts.push(part < 0.16 ? GALAXY_PARTS.bar : part < 0.52 ? GALAXY_PARTS.disc : GALAXY_PARTS.arm);
  }
  return { positions, colors, parts };
}

/** Kinds of galaxies: with arms, smooth and round, or small and irregular like the Magellanic Clouds. */
export type GalaxyShape = 'spiral' | 'round' | 'patchy';

/** What another galaxy may look like, one unit from the middle to the edge. */
export function imaginedGalaxy(random: () => number, shape: GalaxyShape): PointData {
  const positions: number[] = [];
  const colors: number[] = [];
  const at = new Vector3();
  const patches = Array.from({ length: 14 }, () => ({ x: spread(random) * 0.42, y: spread(random) * 0.36, size: 0.03 + 0.09 * random() }));
  while (positions.length < DOTS * 3) {
    // Old stars in the middle are redder, and young ones in the arms bluer, than the galaxy as a whole.
    let warmth = 0;
    if (shape === 'round') {
      at.copy(randomDirection(random)).multiplyScalar(random() ** 2.6);
      at.z *= 0.65;
    } else if (shape === 'patchy') {
      const patch = random() < 0.3 ? patches[Math.floor(random() * patches.length)]! : null;
      if (patch) at.set(patch.x + spread(random) * patch.size, patch.y + spread(random) * patch.size, spread(random) * 0.03);
      // A bar to one side of the middle.
      else if (random() < 0.3) at.set(0.1 + spread(random) * 0.45, 0.08 + spread(random) * 0.12, spread(random) * 0.06);
      else at.set(spread(random) * 0.52, spread(random) * 0.44, spread(random) * 0.08);
      warmth = patch ? -0.15 : 0.03;
    } else if (random() < 0.22) {
      at.copy(randomDirection(random)).multiplyScalar(0.2 * random() ** 1.7);
      at.z *= 0.6;
      warmth = 0.12;
    } else {
      const r = 0.05 - 0.24 * Math.log(1 - random());
      const inArm = random() < 0.55;
      const arm = Math.floor(random() * 2) * Math.PI - Math.log(r / 0.05) / Math.tan(0.28);
      const angle = inArm ? arm + spread(random) * 0.55 : random() * 2 * Math.PI;
      at.set(r * Math.cos(angle), r * Math.sin(angle), spread(random) * 0.015);
      warmth = inArm ? -0.12 : 0.04;
    }
    if (at.length() > 1) continue;
    const light = 0.7 + random() * 0.15;
    positions.push(at.x, at.y, at.z);
    colors.push(light * (1 + warmth), light, light * (1 - warmth));
  }
  return { positions, colors };
}

/** Mostly between -1 and 1, and most often near 0. */
function spread(random: () => number): number {
  return (random() + random() + random() - 1.5) * 1.4;
}

/** A rotation that points z along a direction, turned round it by any angle. */
export function randomTurnAbout(axis: Vector3, random: () => number): Quaternion {
  const z = new Vector3(0, 0, 1);
  return new Quaternion().setFromUnitVectors(z, axis).multiply(new Quaternion().setFromAxisAngle(z, random() * 2 * Math.PI));
}

/** Repeatable random numbers (mulberry32), so every visit and every test sees the same scene. */
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
