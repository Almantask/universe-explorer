import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { ICRS_TO_GALACTIC, SUN_IN_GALAXY } from '@universe/engine';
import { Earth, ELEVATION_SIZE, fromMap, Galaxies, smallStars, Stars, type Building, type BuildingLoader, type DeepStars, type GalaxySource, type ImageLayer, type StarSource } from '../src';

const cities = fileURLToPath(new URL('../../../apps/web/public/cities', import.meta.url));

/** The real building files, read from disk. */
export const realBuildings: BuildingLoader = async ({ x, y }) => {
  const path = ['amsterdam', 'vilnius', 'birstonas', 'plunge'].map((city) => `${cities}/${city}/buildings/${x}-${y}.bin`).find(existsSync);
  if (!path) return null;
  const bytes = gunzipSync(readFileSync(path));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};

/** The real buildings, on ground with a shape that is easy to work out, and no pictures. */
export function testEarth(groundAt: (latitude: number, longitude: number) => number = () => 0, sharpest = 14, better: ImageLayer[] = []): Earth {
  return new Earth({
    heights: async ({ z, x, y }) => {
      const cells = 2 ** z * ELEVATION_SIZE;
      return new Float32Array(ELEVATION_SIZE ** 2).map((_, i) => {
        const site = fromMap((x * ELEVATION_SIZE + (i % ELEVATION_SIZE) + 0.5) / cells, (y * ELEVATION_SIZE + Math.floor(i / ELEVATION_SIZE) + 0.5) / cells);
        return groundAt(site.latitude, site.longitude);
      });
    },
    images: [...better, { source: 'eox', minLevel: 0, maxLevel: sharpest, regions: null, load: async () => ({ bitmap: { width: 1, height: 1, close() {} } as ImageBitmap, whole: true }) }],
    buildings: realBuildings,
  });
}

/** Load a place and unpack all buildings within some blocks of it. */
export async function loadAround(earth: Earth, site: { latitude: number; longitude: number }, blocks = 2): Promise<Building[]> {
  const { tileAt, BLOCK_LEVEL } = await import('../src');
  const middle = tileAt(site, BLOCK_LEVEL);
  const tiles = [];
  for (let dy = -blocks; dy <= blocks; dy++) for (let dx = -blocks; dx <= blocks; dx++) tiles.push({ ...middle, x: middle.x + dx, y: middle.y + dy });
  for (const tile of tiles) earth.buildings.request(tile, 0, true);
  earth.preload(site);
  while (!tiles.every((tile) => earth.buildings.has(tile)) || !earth.knows(site)) await new Promise((resolve) => setTimeout(resolve, 5));
  return tiles.flatMap((tile) => earth.buildings.block(tile)?.block.buildings ?? []).filter((building) => building.owned);
}

const starFiles = new URL('../../../apps/web/public/stars/', import.meta.url);
const readStars = (name: string) => readFileSync(new URL(name, starFiles));
const buffer = (bytes: Buffer) => new Uint8Array(bytes).buffer;

/** The real star files, read from disk. */
const realStars: StarSource = {
  index: async () => JSON.parse(readStars('index.json').toString()),
  names: async () => JSON.parse(readStars('names.json').toString()),
  dust: async () => buffer(readStars('dust.bin')),
  bright: async () => JSON.parse(readStars('bright.json').toString()),
  tile: async (key) => buffer(readStars(`${key}.bin`)),
  ids: async (key) => readIds(key),
};

export const readIds = (key: string) => buffer(readStars(`ids/${key}.bin`));
export const readStarList = (name: string) => buffer(readStars(name));
/** A file made by pipeline/search.py. */
export const readSearch = (name: string) => buffer(readStars(`../search/${name}`));

/** The other fifty million, a tile at a time. `onRead` hears how many bytes each file has. */
export const moreStars = (onRead: (bytes: number) => void = () => {}): Promise<DeepStars> =>
  smallStars(async (name) => {
    const file = buffer(readStars(`../stars-more/${name}`));
    onRead(file.byteLength);
    return file;
  });

/** The ten million brightest stars, already loaded. */
export async function testStars(): Promise<Stars> {
  const stars = new Stars(realStars, SUN_IN_GALAXY);
  stars.mostTiles = Infinity;
  await stars.load();
  await stars.loadTiles(() => true);
  return stars;
}

const galaxyFiles = new URL('../galaxies/', starFiles);
export const readGalaxies = (name: string) => buffer(readFileSync(new URL(name, galaxyFiles)));
const parse = (bytes: ArrayBuffer) => JSON.parse(new TextDecoder().decode(bytes));

/** The real galaxy files, read from disk. */
const realGalaxies: GalaxySource = {
  index: async () => parse(readGalaxies('index.json')),
  names: async () => parse(readGalaxies('names.json')),
  moreNames: async () => parse(readSearch('galaxies.json')),
  tile: async (key) => readGalaxies(`${key}.bin`),
  numbers: async () => readGalaxies('numbers.bin'),
};

/** Where the Sun is in the universe's frame, in megaparsecs. */
export const SUN_IN_UNIVERSE = SUN_IN_GALAXY.clone().multiplyScalar(1e-6).applyQuaternion(ICRS_TO_GALACTIC.clone().conjugate());

/** Every galaxy in the catalogue, already loaded; or only those in the cubes that are asked for. */
export async function testGalaxies(wanted: (key: string) => boolean = () => true): Promise<Galaxies> {
  const galaxies = new Galaxies(realGalaxies, SUN_IN_UNIVERSE);
  await galaxies.load();
  await galaxies.loadTiles(({ key }) => wanted(key));
  return galaxies;
}

/** Whether a point on the ground is inside an outline, worked out separately from the code being tested. */
export function windsAround(building: Building, x: number, y: number): boolean {
  let turns = 0;
  for (const ring of building.rings) {
    for (let i = 0; i < ring.length; i += 2) {
      const [ax, ay] = [ring[i]! - x, ring[i + 1]! - y];
      const [bx, by] = [ring[(i + 2) % ring.length]! - x, ring[(i + 3) % ring.length]! - y];
      turns += Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    }
  }
  return Math.abs(turns) > Math.PI;
}
