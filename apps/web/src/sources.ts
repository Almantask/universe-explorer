import type { Site } from '@universe/engine';
import {
  ELEVATION_MAX_LEVEL,
  FILE_LEVEL,
  loadBuildingFile,
  MOONS,
  packedStars,
  shiftedLayer,
  SMALL_WORLDS,
  smallStars,
  squaredMap,
  standardLayer,
  terrariumLoader,
  unpackAside,
  tileAt,
  tiledMap,
  unzip,
  wholeMap,
  worldBuildings,
  type Blank,
  type Earth,
  type EarthOptions,
  type GalaxySource,
  type GlobeMap,
  type ReliefSource,
  type Ring,
  type StarSource,
  type SystemRow,
  type Tile,
} from '@universe/layers';
import data from './cities.json';
import photoRegions from './photoRegions.json';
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
/** The outlines are written as steps from corner to corner, in thousandths of a degree east and north: see pipeline/photo_regions.py. */
const REGIONS = Object.fromEntries(
  Object.entries(photoRegions).map(([key, rings]) => [
    key,
    rings.map((steps) => {
      const ring: Ring = [];
      for (let i = 0, x = 0, y = 0; i < steps.length; i += 2) ring.push([(x += steps[i]!) / 1000, (y += steps[i + 1]!) / 1000]);
      return ring;
    }),
  ]),
) as Record<keyof typeof photoRegions, Ring[]>;

const files = `${import.meta.env.BASE_URL}cities`;
const terrainOf = new Map(Object.entries(CITIES).flatMap(([key, city]) => city.terrain.map((name) => [name, key] as const)));
const buildingsOf = new Map(Object.entries(CITIES).flatMap(([key, city]) => city.buildings.map((name) => [name, key] as const)));

/** Overture keeps only its two newest releases online, so the newest is looked up. This one is used if that fails. */
const OVERTURE_RELEASE = '2026-12-16.0';

async function overtureBuildings(): Promise<string> {
  let release = OVERTURE_RELEASE;
  try {
    const response = await fetch('https://stac.overturemaps.org/catalog.json', { signal: AbortSignal.timeout(6000) });
    const { latest } = (await response.json()) as { latest?: string };
    if (latest && /^\d{4}-\d{2}-\d{2}\.\d+$/.test(latest)) release = latest;
  } catch (error) {
    console.warn('Using the buildings of', release, error);
  }
  return `https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${release}/buildings.pmtiles`;
}
const elsewhere = worldBuildings(overtureBuildings);

/** National photos on the usual map grid. A tile smaller than a couple of kilobytes is blank: beyond a border, or the open sea. */
const national = (source: SourceKey, region: keyof typeof REGIONS, maxLevel: number, url: (tile: Tile) => string, { minLevel = 12, blank }: { minLevel?: number; blank?: Blank } = {}) =>
  standardLayer({ source, minLevel, maxLevel, regions: REGIONS[region], smallest: 1800, blank, url });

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
      blank: 'white',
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
    national('nationalMap', 'US', 16, ({ z, x, y }) => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`),
    national('ign', 'FR', 19, ({ z, x, y }) =>
      `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX=${z}&TILECOL=${x}&TILEROW=${y}`, { blank: 'white' }),
    national('swisstopo', 'CH', 20, ({ z, x, y }) => `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg`),
    national('basemapAt', 'AT', 19, ({ z, x, y }) => `https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/${z}/${y}/${x}.jpeg`),
    national('pnoa', 'ES', 19, ({ z, x, y }) =>
      `https://www.ign.es/wmts/pnoa-ma?service=WMTS&request=GetTile&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&format=image/jpeg&tilematrix=${z}&tilecol=${x}&tilerow=${y}`, { blank: 'black' }),
    national('cuzk', 'CZ', 20, ({ z, x, y }) => `https://ags.cuzk.gov.cz/arcgis1/rest/services/ORTOFOTO_WM/MapServer/tile/${z}/${y}/${x}`),
    national('bavaria', 'BY', 19, ({ z, x, y }) => `https://wmtsod1.bayernwolke.de/wmts/by_dop/smerc/${z}/${x}/${y}`),
    // Coarser tiles are pictures from a satellite, no better than those for the whole Earth.
    national('gsi', 'JP', 18, ({ z, x, y }) => `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${x}/${y}.jpg`, { minLevel: 14, blank: 'black' }),
    standardLayer({
      source: 'eox',
      minLevel: 0,
      maxLevel: 14,
      regions: null,
      url: ({ z, x, y }: Tile) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`,
    }),
  ],
  buildings: async (tile, signal) => {
    const city = buildingsOf.get(`${tile.x}-${tile.y}`);
    return city ? loadBuildingFile(`${files}/${city}/buildings/${tile.x}-${tile.y}.bin`, signal) : elsewhere(tile, signal);
  },
  surfaces: `${import.meta.env.BASE_URL}landmarks/surfaces.webp`,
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
export function buildingSource(site: Site, earth: Earth): SourceKey | null {
  if (near(site, FILE_LEVEL, buildingsOf, (x, y) => `${x}-${y}`) === 'amsterdam') return 'bag3d';
  return earth.hasBuildingsNear(site) ? 'overture' : null;
}

/** Whose heights of the ground are used at a place. */
export function heightSource(site: Site): SourceKey {
  const { x, y } = tileAt(site, ELEVATION_MAX_LEVEL);
  return terrainOf.has(`${ELEVATION_MAX_LEVEL}-${x}-${y}`) ? 'ahn' : 'terrainTiles';
}

/** Whose map each planet, moon and small world is drawn with. */
export const planetSource = (name: string): SourceKey => (['Mercury', 'Moon', 'Mars'].includes(name) ? 'trek' : SQUARED.includes(name) ? 'usgs' : 'solarSystemScope');

async function read(path: string, options: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`, options);
  // A development server answers with the page itself when a file is missing.
  if (!response.ok || response.headers.get('content-type')?.startsWith('text/html')) throw new Error(`${path}: ${response.status}`);
  return response;
}

/** Lists for the search box, prepared by pipeline/search.py. Someone is waiting for them, so they go ahead of map tiles. */
export const readSearchFile = (name: string): Promise<Response> => read(`search/${name}`, { priority: 'high' });

/**
 * Where all other stars with a good distance are, if anywhere: the address of a folder made by
 * pipeline/stars_all.py, 5 GB, ending in a slash. While developing, vite.config.ts serves the one in data/.
 * Without it, the app has the brightest of them, prepared by pipeline/stars_more.py.
 */
const ALL_STARS: string | undefined = import.meta.env.VITE_STARS_URL ?? (import.meta.env.DEV ? '/stars-deep/' : undefined);

const filesIn = (folder: string) => async (name: string, options?: RequestInit) => (await read(`${folder}/${name}`, options)).arrayBuffer();
const starFile = filesIn('stars');
/** A published copy has the brightest stars and the galaxies in their small form: see `smallTiles` in vite.config.ts. */
const PACKED = import.meta.env.PROD;
let smallOnes: ReturnType<typeof smallStars> | null = null;
const brightest = () => (smallOnes ??= smallStars(starFile, 'r'));

/** Gaia DR4 and Hipparcos, prepared by pipeline/stars.py. */
export const STAR_SOURCE: StarSource = {
  index: async () => (PACKED ? (await brightest()).index : (await read('stars/index.json')).json()),
  names: async () => (await read('stars/names.json')).json(),
  // Stars wait for these two, so that they do not change their looks.
  dust: () => starFile('dust.bin', { priority: 'high' }),
  bright: async () => (await read('stars/bright.json', { priority: 'high' })).json(),
  tile: async (key, signal) => (PACKED ? (await brightest()).tile(key, signal) : starFile(`${key}.bin`, { signal })),
  ids: async (key) => (PACKED ? (await brightest()).ids(key) : starFile(`ids/${key}.bin`, { priority: 'high' })),
  deep: async () => (ALL_STARS && (await packedStars(ALL_STARS).catch(() => null))) || smallStars(filesIn('stars-more')),
};

/** Planets of other stars, prepared by pipeline/exoplanets.py. */
export const readExoplanets = async (): Promise<SystemRow[]> => (await read('stars/planets.json')).json();

/** DESI, Cosmicflows-4 and OpenNGC, prepared by pipeline/galaxies.py. */
export const GALAXY_SOURCE: GalaxySource = {
  index: async () => (await read('galaxies/index.json', { priority: 'high' })).json(),
  names: async () => (await read('galaxies/names.json')).json(),
  moreNames: async () => (await readSearchFile('galaxies.json')).json(),
  tile: async (key, signal) => {
    const tile = await filesIn('galaxies')(`${key}.bin`, { signal });
    return PACKED ? unpackAside({ tile }) : tile;
  },
  numbers: async () => (await read('galaxies/numbers.bin', { priority: 'high' })).arrayBuffer(),
};
/** The microwave background as Planck saw it, prepared by pipeline/background.py. */
export const BACKGROUND_URL = `${import.meta.env.BASE_URL}galaxies/background.jpg`;

const trek = (body: string, map: string, maxLevel: number) =>
  tiledMap(maxLevel, (level, column, row) => `https://trek.nasa.gov/tiles/${body}/EQ/${map}/1.0.0/default/default028mm/${level}/${row}/${column}.jpg`);
const own = (file: string) => wholeMap(`${import.meta.env.BASE_URL}planets/${file}`);
/** Prepared by pipeline/worlds.py from the maps of the US Geological Survey. Squares of 2048 pixels last one level longer than those of 1024. */
const mapped = (folder: string, maxLevel = 4) => {
  const files = `${import.meta.env.BASE_URL}planets/${folder}`;
  return squaredMap(maxLevel, `${files}/0.webp`, (column, row) => `${files}/1-${column}-${row}.webp`);
};
const SQUARED = ['Venus', ...SMALL_WORLDS.map(({ name }) => name), ...MOONS.map(({ name }) => name).filter((name) => name !== 'Moon')];
const SMALL_SQUARES = ['Mimas', 'Titan', 'Iapetus', 'Ceres'];

/** Maps of everything in the Solar System that can be flown to, apart from Earth. */
export const PLANET_MAPS: Record<string, GlobeMap> = {
  Mercury: trek('Mercury', 'Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m', 7),
  Moon: trek('Moon', 'LRO_WAC_Mosaic_Global_303ppd_v02', 8),
  Mars: trek('Mars', 'Mars_Viking_MDIM21_ClrMosaic_global_232m', 7),
  Jupiter: own('jupiter.jpg'),
  Saturn: own('saturn.jpg'),
  Uranus: own('uranus.jpg'),
  Neptune: own('neptune.jpg'),
  ...Object.fromEntries(SQUARED.map((name) => [name, mapped(name.toLowerCase(), SMALL_SQUARES.includes(name) ? 3 : 4)])),
};
const relief = (folder: string): ReliefSource => ({
  index: async () => (await read(`relief/${folder}/index.json`)).json(),
  sheet: async (name, signal) => unzip(await (await read(`relief/${folder}/${name}.bin`, { signal })).arrayBuffer()),
});
/** Measured heights, prepared by pipeline/relief.py. */
const MEASURED: Record<string, SourceKey> = {
  Moon: 'lola', Mars: 'mola', Mercury: 'messenger', Venus: 'magellan', Phobos: 'marsExpress', Ceres: 'dawn', Vesta: 'dawn', Pluto: 'newHorizons', Charon: 'newHorizons', Bennu: 'osirisRex',
};
export const RELIEF_SOURCES: Record<string, ReliefSource> = Object.fromEntries(Object.keys(MEASURED).map((name) => [name, relief(name.toLowerCase())]));
/** Who measured the heights of a planet, moon or small world, if they are drawn. */
export const reliefSource = (name: string): SourceKey | null => MEASURED[name] ?? null;
/** Where the edges of the picture of the rings lie, in metres from Saturn's centre. Its gaps then fall where they really are. */
export const SATURN_RINGS = { url: `${import.meta.env.BASE_URL}planets/saturn-rings.png`, inner: 6.952e7, outer: 1.40998e8 };
