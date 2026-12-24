import { Color, Vector3 } from 'three';
import { surfaceNormal, surfacePoint } from '@universe/engine';
import { facades, type Block, type Building } from './buildings';
import { fromMap } from './mercator';

/** Walls go this far below the lowest ground around, so slopes leave no gap. */
const FOUNDATION = 2;
/** Roofs are split into pieces this much finer than a block, so close-up photo tiles draw only what they cover. */
export const CELL_LEVELS = 2;
const WINDOW_SPACING = 2.3;

/** A block's walls and roofs as plain numbers, ready for the graphics card. Positions are around `centre`. */
export interface BlockArrays {
  /** In the planet frame. */
  centre: [number, number, number];
  /** Metres from the centre to the farthest corner. */
  reach: number;
  roofs: {
    position: Float32Array;
    normal: Int8Array;
    /** Where each corner is within the block, 0 to 1. */
    place: Float32Array;
    /** Which corners to draw for each of the 16 cells, row by row. */
    pieces: Uint32Array[];
  };
  walls: {
    position: Float32Array;
    normal: Int8Array;
    colour: Uint8Array;
    /** Windows across, metres up from the ground, and metres of wall above the ground here. */
    wall: Float32Array;
    index: Uint32Array;
  };
}

/** Work out a block's shape. Takes tens of milliseconds for a dense one, so it runs in a worker where possible. */
export function shapeBlock(block: Block): BlockArrays {
  const cells = 2 ** block.tile.z;
  const at = (x: number, y: number) => surfacePoint(fromMap((block.tile.x + x) / cells, (block.tile.y + y) / cells));
  const middle = fromMap((block.tile.x + 0.5) / cells, (block.tile.y + 0.5) / cells);
  const up = surfaceNormal(middle);
  const centre = surfacePoint(middle, block.buildings.reduce((sum, { base }) => sum + base, 0) / Math.max(1, block.buildings.length));

  // A block is so small that blending its four corners is right to within a few millimetres, and much faster.
  // Subtract the centre in 64-bit, then store the small remainder in 32-bit.
  const [nw, ne, sw, se] = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)].map((corner) => corner.sub(centre)) as [Vector3, Vector3, Vector3, Vector3];
  const corners = new Float32Array(block.heights.length * 3);
  const point = new Vector3();
  let reach = 0;
  for (const { corners: [from, to], base } of block.buildings) {
    for (let c = from; c < to; c++) {
      const [x, y] = [block.corners[c * 2]!, block.corners[c * 2 + 1]!];
      point.copy(nw).multiplyScalar((1 - x) * (1 - y)).addScaledVector(ne, x * (1 - y)).addScaledVector(sw, (1 - x) * y).addScaledVector(se, x * y);
      point.addScaledVector(up, base + block.heights[c]!).toArray(corners, c * 3);
      reach = Math.max(reach, point.length());
    }
  }
  return { centre: centre.toArray(), reach, roofs: shapeRoofs(block, corners), walls: shapeWalls(block, corners, up) };
}

// The two functions below run over tens of thousands of corners, so they avoid making small objects.

function shapeRoofs(block: Block, corners: Float32Array): BlockArrays['roofs'] {
  const { triangles, corners: places } = block;
  const count = triangles.length;
  const position = new Float32Array(count * 3);
  const normal = new Int8Array(count * 4);
  const place = new Float32Array(count * 2);
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const side = 2 ** CELL_LEVELS;
  const cell = (value: number) => Math.min(side - 1, Math.max(0, Math.floor(value * side)));
  /** The cells each triangle touches: first and last column, first and last row. */
  const touched = new Uint8Array((count / 3) * 4);
  const sizes = new Uint32Array(side * side);

  for (let t = 0; t < count; t += 3) {
    a.fromArray(corners, triangles[t]! * 3).toArray(position, t * 3);
    b.fromArray(corners, triangles[t + 1]! * 3).toArray(position, t * 3 + 3);
    c.fromArray(corners, triangles[t + 2]! * 3).toArray(position, t * 3 + 6);
    b.sub(a).cross(c.sub(a)).normalize().multiplyScalar(127);
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let v = t; v < t + 3; v++) {
      normal[v * 4] = b.x;
      normal[v * 4 + 1] = b.y;
      normal[v * 4 + 2] = b.z;
      const x = places[triangles[v]! * 2]!;
      const y = places[triangles[v]! * 2 + 1]!;
      place[v * 2] = x;
      place[v * 2 + 1] = y;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    // Wholly outside the block means part of a building that sticks out of it: no cell, only the full set.
    const at = (t / 3) * 4;
    const outside = maxX < 0 || maxY < 0 || minX >= 1 || minY >= 1;
    touched[at] = outside ? 1 : cell(minX);
    touched[at + 1] = outside ? 0 : cell(maxX);
    touched[at + 2] = cell(minY);
    touched[at + 3] = cell(maxY);
    for (let y = touched[at + 2]!; y <= touched[at + 3]!; y++) for (let x = touched[at]!; x <= touched[at + 1]!; x++) sizes[y * side + x]! += 3;
  }

  const pieces = Array.from(sizes, (size) => new Uint32Array(size));
  sizes.fill(0);
  for (let t = 0, at = 0; t < count; t += 3, at += 4) {
    for (let y = touched[at + 2]!; y <= touched[at + 3]!; y++) {
      for (let x = touched[at]!; x <= touched[at + 1]!; x++) {
        const n = y * side + x;
        for (let v = 0; v < 3; v++) pieces[n]![sizes[n]!++] = t + v;
      }
    }
  }

  return { position, normal, place, pieces };
}

/** Brick and plaster, light to dark. Real wall colours are not in any open data. */
const OLD_BRICK = [0x7a4a3a, 0x6b4034, 0x8a5a45, 0x59382f, 0x93705a, 0xc9bfae, 0x4c3a33];
const NEW_BRICK = [0xa08772, 0xb3a390, 0x8c8378, 0x9a6b52, 0xc4bcb0, 0x7d7a76];
const PLASTER = [0xd9c9a3, 0xcfae7c, 0xe0d8c8, 0xc99f7f, 0xd8d3ca, 0xb8a88f, 0xd7bfa0];

function wallColour(building: Building, index: number, out: Color): Color {
  const colours = building.year === 0 ? PLASTER : building.year < 1945 ? OLD_BRICK : NEW_BRICK;
  const { x, y } = building.block.tile;
  // Any fixed scramble will do, as long as a building always gets the same colour.
  const pick = Math.abs(Math.imul(x * 73856093 ^ y * 19349663 ^ index * 83492791, 2654435761 | 0));
  return out.setHex(colours[pick % colours.length]!).offsetHSL(0, 0, ((pick >> 8) % 100) / 1600 - 0.03);
}

function shapeWalls(block: Block, corners: Float32Array, up: Vector3): BlockArrays['walls'] {
  const count = block.edges.length / 2;
  // Whatever starts above the ground needs an underside too: its roof again, lower down and facing the other way.
  const undersides = block.buildings.filter(({ owned, raised }) => owned && raised > 0);
  const extra = undersides.reduce((sum, { triangles: [from, to] }) => sum + (to - from) * 3, 0);
  const position = new Float32Array(count * 12 + extra * 3);
  const normal = new Int8Array(count * 16 + extra * 4);
  const colour = new Uint8Array(count * 16 + extra * 4);
  // Windows across, metres up from the ground, and metres of wall above the ground here.
  const wall = new Float32Array(count * 12 + extra * 3);
  const index = new Uint32Array(count * 6 + extra);
  const [a, b, along] = [new Vector3(), new Vector3(), new Vector3()];
  const tint = new Color();

  for (let n = 0; n < block.buildings.length; n++) {
    const building = block.buildings[n]!;
    if (!building.owned) continue;
    wallColour(building, n, tint);
    const [red, green, blue] = [tint.r * 255, tint.g * 255, tint.b * 255];
    // Only outside walls get windows, spaced evenly along the whole front.
    const fronts = facades(building)
      .map((f) => ({ ...f, width: Math.hypot(f.bx - f.ax, f.by - f.ay) }))
      .filter((f) => f.width > 1.8);
    const depth = building.raised > 0 ? -building.raised : building.base - building.foot + FOUNDATION;

    for (let e = building.edges[0]; e < building.edges[1]; e++) {
      const from = block.edges[e * 2]!;
      const to = block.edges[e * 2 + 1]!;
      a.fromArray(corners, from * 3);
      b.fromArray(corners, to * 3);
      along.subVectors(b, a).cross(up).normalize().multiplyScalar(127);
      const ax = block.corners[from * 2]! * block.metres;
      const ay = block.corners[from * 2 + 1]! * block.metres;
      const bx = block.corners[to * 2]! * block.metres;
      const by = block.corners[to * 2 + 1]! * block.metres;
      let front: (typeof fronts)[number] | null = null;
      for (let i = 0; i < fronts.length && !front; i++) if (isOn(fronts[i]!, ax, ay) && isOn(fronts[i]!, bx, by)) front = fronts[i]!;

      for (let i = 0; i < 2; i++) {
        const corner = i === 0 ? a : b;
        const height = block.heights[i === 0 ? from : to]!;
        const column = front ? columnOn(front, i === 0 ? ax : bx, i === 0 ? ay : by) : 0;
        for (let j = 0; j < 2; j++) {
          const at = e * 4 + i * 2 + j;
          const drop = j === 0 ? 0 : height + depth;
          position[at * 3] = corner.x - up.x * drop;
          position[at * 3 + 1] = corner.y - up.y * drop;
          position[at * 3 + 2] = corner.z - up.z * drop;
          normal[at * 4] = along.x;
          normal[at * 4 + 1] = along.y;
          normal[at * 4 + 2] = along.z;
          colour[at * 4] = red;
          colour[at * 4 + 1] = green;
          colour[at * 4 + 2] = blue;
          colour[at * 4 + 3] = 255;
          wall[at * 3] = column;
          wall[at * 3 + 1] = height - drop;
          wall[at * 3 + 2] = front ? height : 0;
        }
      }
      const at = e * 4;
      index[e * 6] = at;
      index[e * 6 + 1] = index[e * 6 + 4] = at + 1;
      index[e * 6 + 2] = index[e * 6 + 3] = at + 2;
      index[e * 6 + 5] = at + 3;
    }
  }

  let at = count * 4;
  let next = count * 6;
  for (const building of undersides) {
    wallColour(building, block.buildings.indexOf(building), tint);
    for (let t = building.triangles[0]; t < building.triangles[1]; t++) {
      for (const n of [0, 2, 1]) {
        const corner = block.triangles[t * 3 + n]!;
        a.fromArray(corners, corner * 3).addScaledVector(up, building.raised - block.heights[corner]!).toArray(position, at * 3);
        normal.set([-up.x * 127, -up.y * 127, -up.z * 127], at * 4);
        colour.set([tint.r * 255, tint.g * 255, tint.b * 255, 255], at * 4);
        wall[at * 3 + 1] = building.raised;
        index[next++] = at++;
      }
    }
  }

  return { position, normal, colour, wall, index };
}

/** How many windows along a front a point is. */
function columnOn(f: { ax: number; ay: number; bx: number; by: number; width: number }, x: number, y: number): number {
  const share = ((x - f.ax) * (f.bx - f.ax) + (y - f.ay) * (f.by - f.ay)) / f.width ** 2;
  return share * Math.max(1, Math.round(f.width / WINDOW_SPACING));
}

function isOn(f: { ax: number; ay: number; bx: number; by: number; width: number }, x: number, y: number): boolean {
  const [dx, dy] = [(f.bx - f.ax) / f.width, (f.by - f.ay) / f.width];
  const along = (x - f.ax) * dx + (y - f.ay) * dy;
  const off = Math.abs((x - f.ax) * dy - (y - f.ay) * dx);
  return off < 0.15 && along > -0.1 && along < f.width + 0.1;
}
