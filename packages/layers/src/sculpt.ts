export type Form = (x: number, y: number, z: number) => number;
export type Paint = (x: number, y: number, z: number) => readonly [number, number, number];

/** Corners with where they are, which way the surface faces there and its colour, three numbers each, and three corners for each face. */
export interface Sculpture {
  places: Float32Array<ArrayBuffer>;
  normals: Float32Array<ArrayBuffer>;
  colours: Float32Array<ArrayBuffer>;
  faces: Uint32Array<ArrayBuffer>;
}

const BLOCK = 4;

/** Makes a mesh of a shape that is given by how far each place is from its surface, below zero inside. */
export function sculpt(shape: Form, paint: Paint, from: readonly [number, number, number], to: readonly [number, number, number], cell: number): Sculpture {
  const [nx, ny, nz] = [0, 1, 2].map((axis) => Math.ceil((to[axis]! - from[axis]!) / cell / BLOCK) * BLOCK + 1) as [number, number, number];
  const field = new Float32Array(nx * ny * nz).fill(1);
  const index = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // Whole blocks that the surface does not come near are left out. Half the diagonal, and a little more, as distances are not exact.
  const reach = 0.5 * Math.sqrt(3) * BLOCK * cell * 1.35;
  for (let k = 0; k < nz; k += BLOCK) {
    for (let j = 0; j < ny; j += BLOCK) {
      for (let i = 0; i < nx; i += BLOCK) {
        const middle = shape(from[0] + (i + BLOCK / 2) * cell, from[1] + (j + BLOCK / 2) * cell, from[2] + (k + BLOCK / 2) * cell);
        const near = Math.abs(middle) < reach;
        for (let c = k; c < Math.min(nz, k + BLOCK); c++) {
          for (let b = j; b < Math.min(ny, j + BLOCK); b++) {
            for (let a = i; a < Math.min(nx, i + BLOCK); a++) field[index(a, b, c)] = near ? shape(from[0] + a * cell, from[1] + b * cell, from[2] + c * cell) : middle;
          }
        }
      }
    }
  }

  // One corner in each cell that the surface goes through, in the middle of where it does.
  const corners = new Int32Array(nx * ny * nz).fill(-1);
  const places: number[] = [];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let [x, y, z, crossings] = [0, 0, 0, 0];
        for (let edge = 0; edge < 12; edge++) {
          const [a, b] = EDGES[edge]!;
          const [ax, ay, az, bx, by, bz] = [a & 1, (a >> 1) & 1, a >> 2, b & 1, (b >> 1) & 1, b >> 2];
          const [start, end] = [field[index(i + ax, j + ay, k + az)]!, field[index(i + bx, j + by, k + bz)]!];
          if (start < 0 === end < 0) continue;
          const share = start / (start - end);
          x += ax + (bx - ax) * share;
          y += ay + (by - ay) * share;
          z += az + (bz - az) * share;
          crossings++;
        }
        if (crossings === 0) continue;
        corners[index(i, j, k)] = places.length / 3;
        places.push(from[0] + (i + x / crossings) * cell, from[1] + (j + y / crossings) * cell, from[2] + (k + z / crossings) * cell);
      }
    }
  }

  const faces: number[] = [];
  const steps = [1, nx, nx * ny] as const;
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const here = index(i, j, k);
        const inside = field[here]! < 0;
        for (let axis = 0; axis < 3; axis++) {
          if (inside === field[here + steps[axis]!]! < 0) continue;
          const [u, v] = [steps[(axis + 1) % 3]!, steps[(axis + 2) % 3]!];
          const [a, b, c, d] = [corners[here]!, corners[here - u]!, corners[here - u - v]!, corners[here - v]!];
          if (Math.min(a, b, c, d) < 0) continue;
          if (inside) faces.push(a, b, c, a, c, d);
          else faces.push(a, c, b, a, d, c);
        }
      }
    }
  }

  const count = places.length / 3;
  const [normals, colours] = [new Float32Array(3 * count), new Float32Array(3 * count)];
  const little = 0.4 * cell;
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [places[3 * i]!, places[3 * i + 1]!, places[3 * i + 2]!];
    const slope = [shape(x + little, y, z) - shape(x - little, y, z), shape(x, y + little, z) - shape(x, y - little, z), shape(x, y, z + little) - shape(x, y, z - little)] as const;
    const long = Math.hypot(...slope) || 1;
    normals.set([slope[0] / long, slope[1] / long, slope[2] / long], 3 * i);
    colours.set(paint(x, y, z), 3 * i);
  }
  return { places: new Float32Array(places), normals, colours, faces: new Uint32Array(faces) };
}

/** The corners of a cell, counted in binary, that are next to each other. */
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

/** Joins two shapes, with a seam as soft as `soft`. */
export const joined = (a: number, b: number, soft: number): number => {
  const near = Math.max(soft - Math.abs(a - b), 0) / soft;
  return Math.min(a, b) - near * near * soft * 0.25;
};

/** Takes the second shape out of the first. */
export const without = (a: number, b: number, soft: number): number => -joined(-a, b, soft);

export const egg = (x: number, y: number, z: number, a: number, b: number, c: number): number => {
  const near = Math.hypot(x / a, y / b, z / c);
  const slope = Math.hypot(x / (a * a), y / (b * b), z / (c * c));
  return slope === 0 ? -Math.min(a, b, c) : (near * (near - 1)) / slope;
};

/** A limb between two places, as thick as `r` at its start and `s` at its end. */
export const limb = (x: number, y: number, z: number, [ax, ay, az]: readonly [number, number, number], [bx, by, bz]: readonly [number, number, number], r: number, s = r): number => {
  const [ux, uy, uz, vx, vy, vz] = [x - ax, y - ay, z - az, bx - ax, by - ay, bz - az];
  const along = Math.min(1, Math.max(0, (ux * vx + uy * vy + uz * vz) / (vx * vx + vy * vy + vz * vz)));
  return Math.hypot(ux - vx * along, uy - vy * along, uz - vz * along) - (r + (s - r) * along);
};
