import type { Site } from '@universe/engine';
import type { Model } from './model';

/** Who published a height. */
export type HeightSource = 'vle' | 'openStreetMap' | 'wikipedia' | 'militaryHeritage' | 'photos';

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
  /** Who says that it stands there. */
  placedBy: 'overture' | 'openStreetMap' | 'visitTowns';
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
  /**
   * Its height, who says so, and how much a mast adds to that. `photos` is worked out from open photos, their
   * lens and how far away they were taken. Without any of these, the height of the model is a guess.
   */
  height?: { metres: number; source: HeightSource; mast?: number };
  /** What else is known from measurements, and what is only a guess, to say so on its card. */
  measured?: string;
  guessed?: string;
  /** Middles of the plain buildings that it takes the place of. Their outlines are real, and so is the way it faces. */
  replaces?: Site[];
  build: (model: Model) => void;
}

/** The axis of something that is drawn facing -y, to make it face a compass direction. */
export const facing = (bearing: number): number => 180 - bearing;
