import { Color, Vector3 } from 'three';
import { growTree, TileNode, type PointRef, type TreeIndex } from './octree';

/** Where a galaxy's place comes from, in the order the pipeline numbers them. The last four are from DESI. */
export const GALAXY_KINDS = ['near', 'bright', 'red', 'busy', 'quasar'] as const;
export type GalaxyKind = (typeof GALAXY_KINDS)[number];

/** Directions a galaxy's axis can point in, spread evenly over half a sphere. The pipeline has the same list. */
const AXES = 256;
/** Radians from one to the next. */
export const AXIS_TURN = Math.PI * (3 - Math.sqrt(5));

/**
 * Where the distance of a galaxy with a name comes from, in the order the pipeline numbers them:
 * measured by Cosmicflows-4, its speed from there, another paper, its redshift in OpenNGC, or its neighbours in Cosmicflows-4.
 */
export const DISTANCE_ORIGINS = ['measured', 'speed', 'other paper', 'redshift', 'neighbours'] as const;
export type DistanceOrigin = (typeof DISTANCE_ORIGINS)[number];

/** Name, other names, constellation, tile, place in it, megaparsecs from the Sun, the bits for size, colour and axis, and where its distance comes from. */
export type GalaxyRow = [string, string[], string, string, number, number, number, number, number, number, number, number];

export interface GalaxyNames {
  galaxies: GalaxyRow[];
  /** Clusters of galaxies, and where their middles are in megaparsecs from the Sun. */
  clusters: [string, number, number, number][];
}

/** Files made by pipeline/galaxies.py, which describes them. */
export interface GalaxySource {
  index(): Promise<TreeIndex>;
  /** The best known galaxies. */
  names(): Promise<GalaxyNames>;
  /** Thousands more with a name. */
  moreNames(): Promise<GalaxyRow[]>;
  /** The galaxies of one tile, 12 bytes each. */
  tile(key: string, signal: AbortSignal): Promise<ArrayBuffer>;
  /** Catalogue numbers of near galaxies without a name. */
  numbers(): Promise<ArrayBuffer>;
}

/** What is known about a galaxy. */
export interface Galaxy {
  /** Always the same for the same galaxy. */
  id: string;
  ref: PointRef;
  /** In megaparsecs, along the axes of the universe's frame. */
  position: Vector3;
  /** In parsecs. Measured for those with a name, and otherwise worked out from their light or only typical of their kind. */
  diameter: number;
  /** From 0, blue, to 1, red. */
  colour: number;
  /** Without a disc or arms. */
  plain: boolean;
  /** The way its axis points. Only known for those with a name; for the rest it is made up. */
  axis: Vector3;
  kind: GalaxyKind;
}

/** Colours as amounts of light: for the bluest galaxies, those in between, the reddest, and quasars. */
export const GALAXY_TINTS = [[0.42, 0.62, 1], [1, 0.86, 0.7], [1, 0.52, 0.26], [0.7, 0.62, 1]] as const;

export function galaxyTint({ colour, kind }: Pick<Galaxy, 'colour' | 'kind'>): Color {
  const [blue, middle, red, quasar] = GALAXY_TINTS.map(([r, g, b]) => new Color(r, g, b)) as [Color, Color, Color, Color];
  if (kind === 'quasar') return quasar;
  return colour < 0.5 ? blue.lerp(middle, colour * 2) : middle.lerp(red, colour * 2 - 1);
}

export const galaxyId = ({ key, index }: PointRef): string => `galaxy-${key}-${index}`;

/** Unpacks the bits for size, colour and axis. */
export function galaxyLooks(size: number, colour: number, axis: number): Pick<Galaxy, 'diameter' | 'colour' | 'plain' | 'axis' | 'kind'> {
  const number = axis >> 3;
  const z = (number + 0.5) / AXES;
  const flat = Math.sqrt(1 - z * z);
  return {
    diameter: 100 * 10 ** ((size * 4) / 2047),
    colour: (colour & 1023) / 1023,
    plain: colour >> 10 === 1,
    axis: new Vector3(flat * Math.cos(number * AXIS_TURN), flat * Math.sin(number * AXIS_TURN), z),
    kind: GALAXY_KINDS[axis & 7]!,
  };
}

/** One cube of the octree, holding a fair sample of the galaxies in it. Positions are in megaparsecs from the Sun. */
export class GalaxyNode extends TileNode {
  /** When it was first drawn, in milliseconds, or null if it has not been. */
  arrived: number | null = null;
  /** The diameter of its widest galaxy in megaparsecs, once loaded. */
  widest = 0;

  static tree(index: TreeIndex): { root: GalaxyNode; byKey: Map<string, GalaxyNode> } {
    return growTree(index, (key, corner, size) => new GalaxyNode(key, corner, size, index));
  }

  /** In megaparsecs. */
  diameter(index: number): number {
    return 1e-4 * 10 ** (((this.words![index * 3]! >>> 21) * 4) / 2047);
  }

  receive(words: Uint32Array): void {
    this.words = words;
    let most = 0;
    for (let i = 0; i < words.length; i += 3) most = Math.max(most, words[i]! >>> 21);
    this.widest = 1e-4 * 10 ** ((most * 4) / 2047);
  }

  looks(index: number): ReturnType<typeof galaxyLooks> {
    const [size, colour, axis] = [0, 1, 2].map((i) => this.words![index * 3 + i]! >>> 21);
    return galaxyLooks(size!, colour!, axis!);
  }
}
