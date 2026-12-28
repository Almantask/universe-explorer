import { axisOf, trialsFor, type RoofReading, type Trial } from './architect';
import type { BlockTask } from './buildingShapes';
import type { Plan } from './buildings';
import { fromMap, tileMetres, type Tile } from './mercator';

/** A photo of one block from above. */
export interface Snapshot {
  tile: Tile;
  bitmap: ImageBitmap;
}

/** The pixels of a photo, row by row from the north-west: red, green, blue and one more number for each. */
export interface Pixels {
  data: ArrayLike<number>;
  /** How many there are in a row. */
  size: number;
}

/** The block that a building lies in the middle of. Its photo is the one that counts, whichever block draws the building. */
export function homeOf({ rings: [ring] }: Pick<Plan, 'rings'>, tile: Tile, size: number): Tile {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < ring!.length; i += 2) {
    [minX, maxX] = [Math.min(minX, ring![i]!), Math.max(maxX, ring![i]!)];
    [minY, maxY] = [Math.min(minY, ring![i + 1]!), Math.max(maxY, ring![i + 1]!)];
  }
  return { z: tile.z, x: tile.x + Math.floor((minX + maxX) / 2 / size), y: tile.y + Math.floor((minY + maxY) / 2 / size) };
}

/**
 * Photos from above are taken around noon, so the sun is towards the equator and a little to the east.
 * That is a direction from the ground: metres east, and metres towards the equator.
 */
const SUN = { east: 0.35, equator: 0.94 };
/** Fewer pixels than this say nothing about a roof, and more than this say nothing more. */
const FEWEST = 8;
const MOST = 400;
/** The share of the light and dark that slopes in the sun have to explain before the photo is trusted with which way they run. */
const CLEAR = 0.05;

/**
 * How much each thing speaks for a sloping roof rather than a flat one. Fitted to 15,348 buildings in
 * ten countries whose roofs are on the map. Tested on each country with only the others to learn from,
 * and together with what is usual in the region, it tells three in four roofs right.
 */
const WEIGHTS = {
  none: 1.3637, red: 4.7024, warm: 2.6951, brighter: -0.5397, light: -1.1483, sunlit: 0.8476, slope: 1.1156, sure: 0.477,
  wide: -0.3494, slender: -0.6688, veryWide: -0.484, garage: -1.5283, tens: -0.5332, party: 0.2868,
};

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
const lightOf = (red: number, green: number, blue: number) => 0.3 * red + 0.59 * green + 0.11 * blue;

function middleOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1]!;
}

/** The usual colour of everything on a photo. Some are bluer or darker than others. */
export function castOf({ data }: Pixels): [number, number, number] {
  return [0, 1, 2].map((channel) => {
    const some: number[] = [];
    for (let i = channel; i < data.length; i += 4 * 97) some.push(data[i]!);
    return middleOf(some) / 255;
  }) as [number, number, number];
}

/** One roof as it could be, compared with what the photo shows. */
interface Match {
  count: number;
  /** The share of the light and dark on it that comes from slopes facing the sun or away from it. */
  fits: number;
  /** How much brighter a slope is that faces the sun. */
  slope: number;
  trial: Trial;
  colours: [number[], number[], number[]];
}

function compare(trial: Trial, sun: readonly [number, number], step: number, edge: number, at: (x: number, y: number) => number, { data }: Pixels): Match | null {
  const { slopes } = trial.roof;
  const facing: number[] = [];
  const lights: number[] = [];
  const colours: Match['colours'] = [[], [], []];
  for (let i = 0; i < slopes.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => slopes[i + n]!) as [number, number, number, number, number, number, number, number, number];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area < 1e-6) continue;
    const [nx, ny] = [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az)];
    const towards = (nx * sun[0] + ny * sun[1]) / (Math.hypot(nx, ny) || 1);
    for (let y = Math.ceil(Math.min(ay, by, cy) / step) * step; y <= Math.max(ay, by, cy); y += step) {
      for (let x = Math.ceil(Math.min(ax, bx, cx) / step) * step; x <= Math.max(ax, bx, cx); x += step) {
        const s = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
        const t = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
        // The outermost pixels show some of the ground too.
        if (s < 0 || t < 0 || s + t > 1 || az + s * (bz - az) + t * (cz - az) < edge) continue;
        const pixel = at(x, y);
        if (pixel < 0) continue;
        const colour = [data[pixel]! / 255, data[pixel + 1]! / 255, data[pixel + 2]! / 255] as const;
        colour.forEach((value, n) => colours[n]!.push(value));
        lights.push(lightOf(...colour));
        facing.push(towards);
      }
    }
  }
  const count = lights.length;
  if (count < FEWEST) return null;
  const [light, face] = [lights, facing].map((values) => values.reduce((sum, value) => sum + value, 0) / count) as [number, number];
  let [both, ofFacing, ofLight] = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const [f, l] = [facing[i]! - face, lights[i]! - light];
    both += (f * l) / count;
    ofFacing += (f * f) / count;
    ofLight += (l * l) / count;
  }
  // Slopes that face neither towards the sun nor away from it all look the same.
  const slope = ofFacing < 0.05 ? 0 : both / ofFacing;
  return { count, trial, colours, slope: slope / (light + 0.05), fits: slope <= 0 ? 0 : (both * slope) / (ofLight + 4e-4) };
}

/** What a photo of its home block says about one roof, or null if it is too small to see. `[x0, y0]` is the first corner in metres from the photo's north-west corner, y pointing south. */
export function readRoof(plan: Plan, unit: number, [x0, y0]: readonly [number, number], pixels: Pixels, pixel: number, cast: readonly [number, number, number], north: boolean): RoofReading | null {
  const { trials, outline } = trialsFor(plan, unit);
  const step = Math.max(pixel, Math.sqrt(outline.area / MOST));
  const { size } = pixels;
  const at = (x: number, y: number): number => {
    const [column, row] = [Math.floor((x0 + x) / pixel), Math.floor((y0 - y) / pixel)];
    return column < 0 || row < 0 || column >= size || row >= size ? -1 : (row * size + column) * 4;
  };
  const sun = [SUN.east, north ? -SUN.equator : SUN.equator] as const;
  const matches = trials.map((trial) => compare(trial, sun, step, 0.6 * pixel, at, pixels)).filter((match) => match !== null);
  const seen = matches.at(-1);
  if (!seen) return null;
  const best = matches.reduce((one, other) => (other.fits > one.fits ? other : one));

  const [red, green, blue] = seen.colours.map(middleOf) as [number, number, number];
  const [light, around] = [lightOf(red, green, blue) + 0.05, lightOf(...cast) + 0.05];
  const { long, wide } = axisOf(outline.rings[0]!);
  const w = WEIGHTS;
  const pitched =
    w.none +
    w.red * clamp((red - green) / light - (cast[0] - cast[1]) / around, -0.3, 0.6) +
    w.warm * clamp((red - blue) / light, -0.3, 1) +
    w.brighter * clamp(Math.log((light - 0.02) / (around - 0.02)), -1.5, 1.5) +
    w.light * (light - 0.05) +
    w.sunlit * Math.sqrt(Math.min(1, best.fits)) +
    w.slope * clamp(best.slope, 0, 0.8) +
    w.sure * best.fits * Math.log(seen.count) +
    w.wide * Math.log(wide) +
    w.slender * Math.log(long / Math.max(1, wide)) +
    w.veryWide * Math.max(0, Math.log(wide / 14)) +
    (plan.kind === 'garage' ? w.garage : 0) +
    w.tens * (plan.estimated ? 0.8 : Math.min(plan.height, 40) / 10) +
    (plan.sides.includes(1) ? w.party : 0);

  const gabled = matches.filter(({ trial }) => trial.shape === 'gabled').sort((a, b) => b.fits - a.fits);
  return { pitched, ridge: gabled[0] && gabled[0].fits > CLEAR ? gabled[0].trial.ridge : null };
}

/** What the photos say about the roofs of a block's buildings, by their seeds. */
export function readRoofs({ tile, size, plans }: Pick<BlockTask, 'tile' | 'size' | 'plans'>, photos: readonly { tile: Tile; pixels: Pixels }[]): Map<number, RoofReading> {
  const found = new Map<number, RoofReading>();
  const ready = photos.map(({ tile: home, pixels }) => {
    const metres = tileMetres(home);
    return { home, pixels, cast: castOf(pixels), unit: metres / size, pixel: metres / pixels.size, north: fromMap(0.5, (home.y + 0.5) / 2 ** home.z).latitude >= 0 };
  });
  for (const plan of plans) {
    if (plan.piece || plan.roof.shape || plan.raised > 0) continue;
    const at = homeOf(plan, tile, size);
    const photo = ready.find(({ home }) => home.x === at.x && home.y === at.y);
    if (!photo) continue;
    const [x, y] = [plan.rings[0]![0]! - (at.x - tile.x) * size, plan.rings[0]![1]! - (at.y - tile.y) * size];
    const reading = readRoof(plan, photo.unit, [x * photo.unit, y * photo.unit], photo.pixels, photo.pixel, photo.cast, photo.north);
    if (reading) found.set(plan.seed, reading);
  }
  return found;
}

/** All photos are read off the same canvas: with a new one each time, reading waits for whatever the graphics card is doing. */
let canvas: OffscreenCanvasRenderingContext2D | null = null;
/** Takes the pixels out of the photos, which are then done with. */
export function pixelsOf(photos: readonly Snapshot[]): { tile: Tile; pixels: Pixels }[] {
  if (typeof OffscreenCanvas === 'undefined') return [];
  return photos.flatMap(({ tile, bitmap }) => {
    const { width, height } = bitmap;
    if (canvas?.canvas.width !== width || canvas.canvas.height !== height) canvas = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    if (canvas) {
      // Nothing of the photo before shows through.
      canvas.globalCompositeOperation = 'copy';
      canvas.drawImage(bitmap, 0, 0);
    }
    bitmap.close();
    return canvas ? [{ tile, pixels: { data: canvas.getImageData(0, 0, width, height).data, size: width } }] : [];
  });
}
