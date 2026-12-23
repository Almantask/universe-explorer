import type { Site } from '@universe/engine';
import {
  ELEVATION_MAX_LEVEL,
  FILE_LEVEL,
  Gaps,
  loadBuildingFile,
  shiftedLayer,
  standardLayer,
  terrariumLoader,
  tileAt,
  tiledMap,
  wholeMap,
  type EarthOptions,
  type GalaxySource,
  type GlobeMap,
  type Ring,
  type StarSource,
  type Tile,
} from '@universe/layers';
import data from './cities.json';
import type { SourceKey } from './credits';

export interface City {
  name: string;
  home: { title: string; latitude: number; longitude: number };
  /** Building files, by "x-y" of a level 14 map tile. */
  buildings: string[];
  /** Height files that replace the worldwide ones, by "z-x-y". */
  terrain: string[];
}

/** The main city first. */
export const CITIES: Record<string, City> = data.cities;
const REGIONS = data.photoRegions as unknown as Record<'NL' | 'LT', Ring[]>;

const files = `${import.meta.env.BASE_URL}cities`;
const terrainOf = new Map(Object.entries(CITIES).flatMap(([key, city]) => city.terrain.map((name) => [name, key] as const)));
const buildingsOf = new Map(Object.entries(CITIES).flatMap(([key, city]) => city.buildings.map((name) => [name, key] as const)));

/** Where everything on Earth comes from. See DATA_LICENSES.md for the terms. */
export const EARTH_SOURCES: EarthOptions = {
  heights: terrariumLoader(({ z, x, y }) => {
    const city = terrainOf.get(`${z}-${x}-${y}`);
    return city
      ? { url: `${files}/${city}/terrain/${z}-${x}-${y}.png`, seaFloor: false }
      : { url: `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, seaFloor: true };
  }),
  images: [
    standardLayer({
      source: 'beeldmateriaal',
      minLevel: 12,
      maxLevel: 21,
      regions: REGIONS.NL,
      gaps: new Gaps(data.photoGaps.level, data.photoGaps.NL as [number, number, number][]),
      url: ({ z, x, y }: Tile) => `https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/${z}/${x}/${y}.jpeg`,
    }),
    shiftedLayer({
      source: 'geoportal',
      minLevel: 12,
      maxLevel: 18,
      regions: REGIONS.LT,
      origin: { x: -20037700, y: 33265069.1542248 },
      // Its level 0 has the same scale as our level 7.
      url: (z, column, row) => `https://www.geoportal.lt/mapproxy/rest/services/nzt_ort10lt_recent_wm/MapServer/tile/${z - 7}/${row}/${column}`,
    }),
    standardLayer({
      source: 'eox',
      minLevel: 0,
      maxLevel: 14,
      regions: null,
      url: ({ z, x, y }: Tile) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`,
    }),
  ],
  buildings: async ({ x, y }, signal) => {
    const city = buildingsOf.get(`${x}-${y}`);
    return city ? loadBuildingFile(`${files}/${city}/buildings/${x}-${y}.bin`, signal) : null;
  },
};

/** Whether anything within about 2 km of a place is in a list of map tiles of one level, named by `nameOf`. */
function near<T>(site: Site, level: number, list: Map<string, T>, nameOf: (x: number, y: number) => string): T | null {
  const { x, y } = tileAt(site, level);
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const found = list.get(nameOf(x + dx, y + dy));
    if (found !== undefined) return found;
  }
  return null;
}

/** Whose buildings stand around a place, if there are any. */
export function buildingSource(site: Site): SourceKey | null {
  const city = near(site, FILE_LEVEL, buildingsOf, (x, y) => `${x}-${y}`);
  if (!city) return null;
  return city === 'amsterdam' ? 'bag3d' : 'overture';
}

/** Whose heights of the ground are used at a place. */
export function heightSource(site: Site): SourceKey {
  const { x, y } = tileAt(site, ELEVATION_MAX_LEVEL);
  return terrainOf.has(`${ELEVATION_MAX_LEVEL}-${x}-${y}`) ? 'ahn' : 'terrainTiles';
}

/** Whose map each planet and the Moon is drawn with. */
export const planetSource = (name: string): SourceKey => (['Mercury', 'Moon', 'Mars'].includes(name) ? 'trek' : 'solarSystemScope');

async function read(path: string, options: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`, options);
  // A development server answers with the page itself when a file is missing.
  if (!response.ok || response.headers.get('content-type')?.startsWith('text/html')) throw new Error(`${path}: ${response.status}`);
  return response;
}

/** Lists for the search box, prepared by pipeline/search.py. Someone is waiting for them, so they go ahead of map tiles. */
export const readSearchFile = (name: string): Promise<Response> => read(`search/${name}`, { priority: 'high' });

/** Gaia DR4 and Hipparcos, prepared by pipeline/stars.py. */
export const STAR_SOURCE: StarSource = {
  index: async () => (await read('stars/index.json')).json(),
  names: async () => (await read('stars/names.json')).json(),
  tile: async (key, signal) => (await read(`stars/${key}.bin`, { signal })).arrayBuffer(),
  ids: async (key) => (await read(`stars/ids/${key}.bin`, { priority: 'high' })).arrayBuffer(),
};

/** DESI, Cosmicflows-4 and OpenNGC, prepared by pipeline/galaxies.py. */
export const GALAXY_SOURCE: GalaxySource = {
  index: async () => (await read('galaxies/index.json', { priority: 'high' })).json(),
  names: async () => (await read('galaxies/names.json')).json(),
  moreNames: async () => (await readSearchFile('galaxies.json')).json(),
  tile: async (key, signal) => (await read(`galaxies/${key}.bin`, { signal })).arrayBuffer(),
  numbers: async () => (await read('galaxies/numbers.bin', { priority: 'high' })).arrayBuffer(),
};
/** The microwave background as Planck saw it, prepared by pipeline/background.py. */
export const BACKGROUND_URL = `${import.meta.env.BASE_URL}galaxies/background.jpg`;

const trek = (body: string, map: string, maxLevel: number) =>
  tiledMap(maxLevel, (level, column, row) => `https://trek.nasa.gov/tiles/${body}/EQ/${map}/1.0.0/default/default028mm/${level}/${row}/${column}.jpg`);
const own = (file: string) => wholeMap(`${import.meta.env.BASE_URL}planets/${file}`);

/** Maps of everything in the Solar System that can be flown to, apart from Earth. */
export const PLANET_MAPS: Record<string, GlobeMap> = {
  Mercury: trek('Mercury', 'Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m', 7),
  Venus: own('venus.jpg'),
  Moon: trek('Moon', 'LRO_WAC_Mosaic_Global_303ppd_v02', 8),
  Mars: trek('Mars', 'Mars_Viking_MDIM21_ClrMosaic_global_232m', 7),
  Jupiter: own('jupiter.jpg'),
  Saturn: own('saturn.jpg'),
  Uranus: own('uranus.jpg'),
  Neptune: own('neptune.jpg'),
};
/** Where the edges of the picture of the rings lie, in metres from Saturn's centre. Its gaps then fall where they really are. */
export const SATURN_RINGS = { url: `${import.meta.env.BASE_URL}planets/saturn-rings.png`, inner: 6.952e7, outer: 1.40998e8 };
