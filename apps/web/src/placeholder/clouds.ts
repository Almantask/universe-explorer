import { Color, Quaternion, Vector3 } from 'three';
import { MEGAPARSEC, SUN_IN_GALAXY, UNIVERSE_RADIUS } from '@universe/engine';

/** Invented point clouds, standing in for the galaxy and star catalogues. */
export interface PointData {
  /** x, y, z triples. */
  positions: number[];
  colors: number[];
}

/** Galaxies strung along threads, in megaparsecs. */
export function distantGalaxies(random: () => number): PointData {
  const radius = UNIVERSE_RADIUS / MEGAPARSEC;
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new Color();
  while (positions.length < 60_000 * 3) {
    const at = randomDirection(random).multiplyScalar(radius * Math.cbrt(random()));
    const heading = randomDirection(random);
    color.setHSL(0.58 + random() * 0.14, 0.55, 0.45 + random() * 0.3);
    for (let i = 0; i < 40; i++) {
      at.addScaledVector(heading.addScaledVector(randomDirection(random), 0.35).normalize(), 28);
      const spread = randomDirection(random).multiplyScalar(60 * random() ** 2);
      if (at.length() > radius) break;
      positions.push(at.x + spread.x, at.y + spread.y, at.z + spread.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  return { positions, colors };
}

/** The farthest light we can see, drawn as a faint globe of dots, in megaparsecs. */
export function edgeOfUniverse(): PointData {
  const radius = UNIVERSE_RADIUS / MEGAPARSEC;
  const positions: number[] = [];
  const colors: number[] = [];
  const count = 9000;
  for (let i = 0; i < count; i++) {
    const z = 1 - (2 * (i + 0.5)) / count;
    const angle = i * 2.399963;
    const flat = Math.sqrt(1 - z * z);
    positions.push(radius * flat * Math.cos(angle), radius * flat * Math.sin(angle), radius * z);
    colors.push(0.75, 0.42, 0.28);
  }
  return { positions, colors };
}

/** A four-armed spiral, plus a denser handful of stars around the Sun, in parsecs. */
export function galaxyStars(random: () => number): PointData {
  const positions: number[] = [];
  const colors: number[] = [];
  const at = new Vector3();
  while (positions.length < 90_000 * 3) {
    const bulge = random() < 0.18;
    if (bulge) {
      at.copy(randomDirection(random)).multiplyScalar(1800 * random() ** 1.5);
      at.z *= 0.6;
    } else {
      const r = Math.min(16_000, 1200 - 3800 * Math.log(1 - random()));
      const arm = (Math.floor(random() * 4) * Math.PI) / 2 + Math.log(r / 1200) / Math.tan(0.22);
      const angle = arm + (random() + random() - 1) * 0.75;
      at.set(r * Math.cos(angle), r * Math.sin(angle), (random() + random() - 1) * 300);
    }
    if (at.distanceTo(SUN_IN_GALAXY) < 300) continue;
    positions.push(at.x, at.y, at.z);
    if (bulge) colors.push(0.95, 0.8, 0.55);
    else colors.push(0.55 + random() * 0.25, 0.65 + random() * 0.2, 0.95);
  }
  for (let i = 0; i < 6000; i++) {
    at.copy(randomDirection(random)).multiplyScalar(1.3 * 300 ** random()).add(SUN_IN_GALAXY);
    positions.push(at.x, at.y, at.z);
    const warmth = random();
    colors.push(0.7 + 0.3 * warmth, 0.8, 1 - 0.35 * warmth);
  }
  return { positions, colors };
}

export function randomDirection(random: () => number): Vector3 {
  const z = 2 * random() - 1;
  const angle = 2 * Math.PI * random();
  const flat = Math.sqrt(1 - z * z);
  return new Vector3(flat * Math.cos(angle), flat * Math.sin(angle), z);
}

export function randomRotation(random: () => number): Quaternion {
  return new Quaternion().setFromAxisAngle(randomDirection(random), random() * Math.PI);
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
