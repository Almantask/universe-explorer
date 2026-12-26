import { Quaternion, Vector3, Vector4, type Object3D } from 'three';
import { OPENING_SLOPE, type Body } from '@universe/layers';
import type { ThingName } from '../../things';

/** What a crowd needs to know to be drawn. */
export interface CrowdView {
  /** From 0 to 1, how clearly the inside of the opening is there. */
  shown: number;
  /** How far the camera is from the middle of the opening. */
  metres: number;
  light: Vector3;
  up: Vector3;
  brightness: number;
  /** For how long things have been moving, and for how long since the last view. Both in seconds. */
  time: number;
  seconds: number;
  /** Where atoms are drawn, in nanometres, how far around there, and how clearly. */
  atoms: { at: Vector3; reach: number; shown: number };
}

/** Bodies around the opening of a thing, such as the cells in blood. All of them move, or none. */
export interface Crowd {
  thing: ThingName;
  /** In micrometres, or in nanometres like the atoms. */
  within: 'grain' | 'lattice';
  objects: Object3D[];
  /** Returns whether any of them can be seen. */
  update(view: CrowdView): boolean;
}

/** How clearly something is there that is seen from so many metres, to so many. */
export function between(metres: number, from: number, until: number, soft = 0.3): number {
  const log = Math.log10(metres);
  const step = (value: number) => {
    const share = Math.min(1, Math.max(0, value));
    return share * share * (3 - 2 * share);
  };
  return step((Math.log10(from) - log) / soft) * step((log - Math.log10(until)) / soft);
}

/** The height of the wall of an opening at a place. */
export const wallAt = (x: number, y: number, depth: number) => Math.min(OPENING_SLOPE * Math.hypot(x, y), depth);

const UNIT = new Vector3(0, 0, 1);
export function anyTurn(random: () => number): Quaternion {
  const [a, b, c] = [random(), random() * 2 * Math.PI, random() * 2 * Math.PI];
  return new Quaternion(Math.sqrt(1 - a) * Math.sin(b), Math.sqrt(1 - a) * Math.cos(b), Math.sqrt(a) * Math.sin(c), Math.sqrt(a) * Math.cos(c));
}
/** Turned so that its z looks this way, and by any angle around that. */
export const facing = (way: Vector3, random: () => number) => new Quaternion().setFromUnitVectors(UNIT, way.clone().normalize()).multiply(new Quaternion().setFromAxisAngle(UNIT, random() * 2 * Math.PI));
export const fourOf = ({ x, y, z, w }: Quaternion) => new Vector4(x, y, z, w);
export const anyTrait = (random: () => number) => new Vector4(random(), random(), random(), random());

export interface Packing {
  /** At most so many, this far around the middle, and this far apart. */
  most: number;
  reach: number;
  apart: number;
  /** How far above and below the wall their middles lie. */
  above: number;
  below: number;
  depth: number;
  /** Nothing comes this close to the middle. */
  free?: number;
  random: () => number;
}

/** Places along the wall of an opening that keep their distance, as in a crowd. */
export function packed({ most, reach, apart, above, below, depth, free = 0, random }: Packing): Vector3[] {
  const found: Vector3[] = [];
  const cells = new Map<string, Vector3[]>();
  const cellOf = (value: number) => Math.floor(value / apart);
  for (let i = 0; i < most * 30 && found.length < most; i++) {
    const [turn, far] = [random() * 2 * Math.PI, reach * Math.sqrt(random())];
    if (far < free) continue;
    const at = new Vector3(Math.cos(turn) * far, Math.sin(turn) * far, 0);
    at.z = wallAt(at.x, at.y, depth) - below + (above + below) * random();
    const [x, y, z] = [cellOf(at.x), cellOf(at.y), cellOf(at.z)];
    let room = true;
    for (let j = 0; j < 27 && room; j++) {
      const near = cells.get(`${x + (j % 3) - 1} ${y + (Math.floor(j / 3) % 3) - 1} ${z + Math.floor(j / 9) - 1}`);
      if (near?.some((other) => other.distanceToSquared(at) < apart * apart)) room = false;
    }
    if (!room) continue;
    const own = `${x} ${y} ${z}`;
    if (!cells.has(own)) cells.set(own, []);
    cells.get(own)!.push(at);
    found.push(at);
  }
  return found;
}

export const bodyAt = (at: Vector3, size: number, random: () => number, turn = anyTurn(random)): Body => ({ at, size, turn: fourOf(turn), trait: anyTrait(random) });

