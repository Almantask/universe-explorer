import type { Vector3 } from 'three';
import type { Atom, Exoplanet, Galaxy, GalaxyMark, PlanetSystem, Spot, StarRef } from '@universe/layers';
import type { Thing } from './garden';
import type { Part } from './particles';
import type { Body } from './placeholder/world';

/** Something that can be gone to, turned around, linked to and asked about. */
export type Place =
  /** The Sun, Earth, the Moon or another planet. */
  | { kind: 'body'; body: Body }
  /** Somewhere on the ground of a planet or the Moon, but not Earth. `up` points there from its middle, along its own axes. */
  | { kind: 'ground'; body: Body; up: Vector3; title: string }
  /** A building or a bit of ground on Earth. */
  | { kind: 'spot'; spot: Pick<Spot, 'position' | 'axes' | 'onWall' | 'lowestPitch'>; title: string }
  | { kind: 'star'; star: StarRef }
  /** A planet of another star. */
  | { kind: 'exoplanet'; star: StarRef; system: PlanetSystem; planet: Exoplanet }
  | { kind: 'milky way' }
  | { kind: 'galaxy'; galaxy: Galaxy }
  | { kind: 'cluster'; cluster: GalaxyMark }
  /** One of the made-up stars that fill another galaxy. */
  | { kind: 'imagined star'; galaxy: Galaxy; index: number }
  /** Something to zoom into at the homestead, one of its atoms, or something inside one of those. */
  | { kind: 'thing'; thing: Thing; atom: Atom | null; part?: Part | null };

/** Anything on the screen that can say what it is and where it comes from. */
export type Subject =
  | Place
  | { kind: 'constellation'; name: string }
  /** The path of a planet round the Sun, or round the star of its own system. */
  | { kind: 'path'; name: string; system?: PlanetSystem }
  | { kind: 'daytime sky' }
  | { kind: 'oldest light' };

export function isPlace(subject: Subject): subject is Place {
  return !['constellation', 'path', 'daytime sky', 'oldest light'].includes(subject.kind);
}
