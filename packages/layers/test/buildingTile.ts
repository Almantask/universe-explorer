export const EXTENT = 4096;
/** How far tiles reach beyond their square. */
const STRIP = 64;
export type Point = [number, number];
export interface Shape {
  layer?: 'building' | 'building_part';
  properties: Record<string, string | number | boolean>;
  /** Corners in units of one tile, clockwise as seen from above, as in real tiles. */
  ring: Point[];
  holes?: Point[][];
}

const varint = (value: number): number[] => (value < 128 ? [value] : [(value % 128) + 128, ...varint(Math.floor(value / 128))]);
const part = (field: number, bytes: number[]) => [...varint(field * 8 + 2), ...varint(bytes.length), ...bytes];
const text = (value: string) => [...new TextEncoder().encode(value)];
const double = (value: number) => [...new Uint8Array(new Float64Array([value]).buffer)];
const zigzag = (value: number) => varint(value < 0 ? -value * 2 - 1 : value * 2);

/** What the tile at (dx, dy) from the one the corners are in would hold: shapes cut off at the strip around it, as the makers do. */
export function tileWith(shapes: Shape[], dx = 0, dy = 0): ArrayBuffer {
  const layers = (['building', 'building_part'] as const).map((name) => {
    const [keys, values, features]: [string[], number[][], number[][]] = [[], [], []];
    for (const { layer = 'building', properties, ring, holes = [] } of shapes) {
      if (layer !== name) continue;
      const tags = Object.entries(properties).flatMap(([key, value]) => {
        if (!keys.includes(key)) keys.push(key);
        values.push(typeof value === 'string' ? part(1, text(value)) : typeof value === 'number' ? [...varint(3 * 8 + 1), ...double(value)] : [...varint(7 * 8), value ? 1 : 0]);
        return [...varint(keys.indexOf(key)), ...varint(values.length - 1)];
      });
      let [x, y] = [0, 0];
      const geometry = [ring, ...holes].flatMap((one) => {
        const corners = cut(one.map(([a, b]): Point => [a - dx * EXTENT, b - dy * EXTENT]));
        if (corners.length < 3) return [];
        const steps = corners.map(([a, b]) => {
          const step = [...zigzag(a - x), ...zigzag(b - y)];
          [x, y] = [a, b];
          return step;
        });
        return [...varint(8 + 1), ...steps[0]!, ...varint((corners.length - 1) * 8 + 2), ...steps.slice(1).flat(), ...varint(8 + 7)];
      });
      if (geometry.length > 0) features.push(part(2, [...part(2, tags), 3 * 8, 3, ...part(4, geometry)]));
    }
    return part(3, [...part(1, text(name)), ...features.flat(), ...keys.flatMap((key) => part(3, text(key))), ...values.flatMap((value) => part(4, value)), ...varint(5 * 8), ...varint(EXTENT), ...varint(15 * 8), 2]);
  });
  return new Uint8Array(layers.flat()).buffer;
}

/** Cuts a rectangle or other convex shape to the tile and its strip. */
function cut(ring: Point[]): Point[] {
  for (const [axis, at, side] of [[0, -STRIP, 1], [0, EXTENT + STRIP, -1], [1, -STRIP, 1], [1, EXTENT + STRIP, -1]] as const) {
    ring = ring.flatMap((here, i) => {
      const before = ring.at(i - 1)!;
      const [a, b] = [(before[axis] - at) * side, (here[axis] - at) * side];
      const out: Point[] = [];
      if (a < 0 !== b < 0) out.push([0, 1].map((n) => (n === axis ? at : Math.round(before[n]! + ((here[n]! - before[n]!) * a) / (a - b)))) as Point);
      if (b >= 0) out.push(here);
      return out;
    });
  }
  return ring;
}
