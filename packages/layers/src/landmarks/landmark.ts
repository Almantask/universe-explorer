import type { Site } from '@universe/engine';
import type { Model } from './model';

/**
 * How tall something is, how much a mast, a cross or a flag adds to that, and how that is known.
 * A height is measured if it was published, or if open photos and its shadow in the aerial photo
 * agree within 5%. With only one of these it is an estimate, with the least and the most it can be.
 */
export type Height = { metres: number; mast?: number } & (
  | { from: 'published'; source: 'vle' | 'openStreetMap' | 'wikipedia'; page: string }
  | { from: 'photos and shadow' }
  | { from: 'photos' | 'shadow'; range: readonly [least: number, most: number] }
);

/** A well-known building or monument, drawn as a model made from photos and, for buildings, its real outline. */
export interface Landmark {
  id: string;
  name: string;
  /** What it is called in Lithuanian. */
  localName: string;
  /** Other names to search for. */
  also?: string[];
  town: 'Birštonas' | 'Plungė' | 'Vilnius';
  site: Site;
  /** Who says that it stands there. Nobody does if it is made up. */
  placedBy: 'overture' | 'openStreetMap' | 'visitTowns' | 'nobody';
  /** Which way its x axis points, in degrees anticlockwise from east. */
  axis: number;
  /** The side to look at it from first, in degrees anticlockwise from its x axis. */
  front: number;
  /** It stands round a courtyard and is seen from there, so the wall to look at is the first on that side and not the last. */
  court?: boolean;
  /** How many metres away to stop, to see all of it. */
  distance: number;
  /** When it was made. */
  made?: string;
  maker?: string;
  /** What it is, in a sentence or two. */
  about: string;
  /** Without this, the height of the model is a guess. */
  height?: Height;
  /** What else is known from measurements, and what is only a guess, to say so on its card. */
  measured?: string;
  guessed?: string;
  /** Which way something without a real outline faces: seen in the aerial photo, or no matter because it is round. Without this, it is a guess. */
  turned?: 'seen' | 'round';
  /** Middles of the plain buildings that it takes the place of. Their outlines are real, and so is the way it faces. */
  replaces?: Site[];
  /** Where to look at it, if that is not one of its walls: metres along its axes, and above the ground it stands on. */
  yard?: readonly [x: number, y: number, z: number];
  /** Tops of trees, along its axes and in metres above its ground. One can go through them, but no view should start in one. */
  crowns?: readonly { x0: number; y0: number; x1: number; y1: number; top: number }[];
  /** Metres that it stands above the middle of the ground below it, to cover bumps. */
  raised?: number;
  build: (model: Model) => void;
}

/** The axis of something that is drawn facing -y, to make it face a compass direction. */
export const facing = (bearing: number): number => 180 - bearing;
