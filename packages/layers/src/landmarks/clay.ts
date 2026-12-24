import type { Point3, Skin } from './model';

/** Something round or square, as how far a point is from its surface: negative inside. */
interface Lump {
  low: Point3;
  high: Point3;
  look: Skin;
  distance: (x: number, y: number, z: number) => number;
}

/** At most this many cells for one figure, so that a mistake cannot use up all memory. */
const MOST_CELLS = 1_500_000;

/**
 * Shapes that melt into one another, for figures of people and animals. Each cell of a fine grid
 * gets its distance to the nearest shape, and the surface is drawn where that is zero.
 */
export class Clay {
  private readonly cell: number;
  private readonly blend: number;
  private readonly lumps: Lump[] = [];

  constructor(cell: number, blend: number) {
    this.cell = cell;
    this.blend = blend;
  }

  /** An egg shape. The axes are unit vectors, and the radii are along them. */
  ball(at: Point3, axes: [Point3, Point3, Point3], radii: Point3, look: Skin): void {
    const reach = [0, 1, 2].map((i) => Math.hypot(...axes.map((axis, k) => axis[i]! * radii[k]!))) as unknown as Point3;
    const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = axes;
    const [rx, ry, rz] = radii;
    const least = Math.min(...radii);
    this.add(at, at, reach, look, (x, y, z) => {
      const [dx, dy, dz] = [x - at[0], y - at[1], z - at[2]];
      const [p, q, r] = [(dx * ax + dy * ay + dz * az) / rx, (dx * bx + dy * by + dz * bz) / ry, (dx * cx + dy * cy + dz * cz) / rz];
      const near = Math.sqrt(p * p + q * q + r * r);
      if (near < 1e-6) return -least;
      return (near * (near - 1)) / Math.sqrt((p / rx) ** 2 + (q / ry) ** 2 + (r / rz) ** 2);
    });
  }

  limb(a: Point3, b: Point3, ra: number, rb: number, look: Skin): void {
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const size = dx * dx + dy * dy + dz * dz || 1e-9;
    const wide = Math.max(ra, rb);
    this.add(a, b, [wide, wide, wide], look, (x, y, z) => {
      const share = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / size));
      return Math.hypot(x - a[0] - share * dx, y - a[1] - share * dy, z - a[2] - share * dz) - ra - (rb - ra) * share;
    });
  }

  /** Something turned on a lathe. If it is a robe, wide at the foot, its cloth falls in folds. */
  lathe(at: Point3, profile: readonly (readonly [radius: number, z: number])[], look: Skin): void {
    const wide = Math.max(...profile.map(([r]) => r));
    const [low, high] = [profile[0]![1], profile.at(-1)![1]];
    const robe = high - low > 2.2 * wide;
    const folds = 9;
    this.add([at[0], at[1], at[2] + low], [at[0], at[1], at[2] + high], [wide * 1.1, wide * 1.1, 0], look, (x, y, z) => {
      const [dx, dy, up] = [x - at[0], y - at[1], z - at[2]];
      let i = 0;
      while (i + 2 < profile.length && up > profile[i + 1]![1]) i++;
      const [[r0, z0], [r1, z1]] = [profile[i]!, profile[i + 1]!];
      const share = z1 > z0 ? Math.min(1, Math.max(0, (up - z0) / (z1 - z0))) : 0;
      let radius = r0 + (r1 - r0) * share;
      if (robe) {
        const loose = Math.max(0, 1 - (up - low) / ((high - low) * 0.8));
        radius *= 1 + 0.085 * loose * Math.sin(Math.atan2(dy, dx) * folds + Math.sin((up / wide) * 1.1) * 0.9);
      }
      const slope = z1 > z0 ? (r1 - r0) / (z1 - z0) : 0;
      return Math.max((Math.hypot(dx, dy) - radius) / Math.sqrt(1 + slope * slope), low - up, up - high);
    });
  }

  /** A block, turned about the vertical. */
  box(middle: Point3, half: Point3, cos: number, sin: number, look: Skin): void {
    const reach: Point3 = [Math.abs(half[0] * cos) + Math.abs(half[1] * sin), Math.abs(half[0] * sin) + Math.abs(half[1] * cos), half[2]];
    this.add(middle, middle, reach, look, (x, y, z) => {
      const [dx, dy] = [x - middle[0], y - middle[1]];
      const [p, q, r] = [Math.abs(dx * cos + dy * sin) - half[0], Math.abs(dy * cos - dx * sin) - half[1], Math.abs(z - middle[2]) - half[2]];
      return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(r, 0)) + Math.min(0, Math.max(p, q, r));
    });
  }

  private add(a: Point3, b: Point3, reach: Point3, look: Skin, distance: Lump['distance']): void {
    const side = (pick: typeof Math.min, sign: number) => [0, 1, 2].map((i) => pick(a[i]!, b[i]!) + sign * reach[i]!) as unknown as Point3;
    this.lumps.push({ low: side(Math.min, -1), high: side(Math.max, 1), look, distance });
  }

  /** Hands over the triangles of the surface, anticlockwise from outside. */
  shape(draw: (corners: [Point3, Point3, Point3], normals: [Point3, Point3, Point3], look: Skin) => void): void {
    const { lumps, blend } = this;
    if (lumps.length === 0) return;
    const edge = (pick: 'low' | 'high', most: typeof Math.min, i: number) => most(...lumps.map((lump) => lump[pick][i]!));
    const size = [0, 1, 2].map((i) => edge('high', Math.max, i) - edge('low', Math.min, i));
    const cell = Math.max(this.cell, Math.cbrt((size[0]! * size[1]! * size[2]!) / MOST_CELLS));
    const from = [0, 1, 2].map((i) => edge('low', Math.min, i) - 2 * cell) as [number, number, number];
    const count = size.map((value) => Math.ceil(value / cell) + 5) as [number, number, number];
    const [nx, ny, nz] = count;
    const field = new Float32Array(nx * ny * nz).fill(1e3);
    /** Which shape is nearest, for its colour. */
    const nearest = new Uint8Array(field.length);
    const closest = new Float32Array(field.length).fill(1e3);

    lumps.forEach(({ low, high, distance }, index) => {
      const margin = blend + 2 * cell;
      const first = [0, 1, 2].map((i) => Math.max(0, Math.floor((low[i]! - margin - from[i]!) / cell)));
      const last = [0, 1, 2].map((i) => Math.min(count[i]! - 1, Math.ceil((high[i]! + margin - from[i]!) / cell)));
      for (let k = first[2]!; k <= last[2]!; k++) {
        for (let j = first[1]!; j <= last[1]!; j++) {
          for (let i = first[0]!; i <= last[0]!; i++) {
            const at = (k * ny + j) * nx + i;
            const here = distance(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell);
            const before = field[at]!;
            // Where two are about as close, both are pulled together.
            const share = Math.max(0, blend - Math.abs(here - before)) / blend;
            field[at] = Math.min(here, before) - share * share * blend * 0.25;
            if (here < closest[at]!) {
              closest[at] = here;
              nearest[at] = index;
            }
          }
        }
      }
    });

    // One corner in each cell that the surface passes through, in the middle of where it crosses the cell's edges.
    const corner = new Int32Array(field.length).fill(-1);
    const places: Point3[] = [];
    const normals: Point3[] = [];
    const looks: Skin[] = [];
    const steps = [1, nx, nx * ny] as const;
    for (let k = 0; k + 1 < nz; k++) {
      for (let j = 0; j + 1 < ny; j++) {
        for (let i = 0; i + 1 < nx; i++) {
          const at = (k * ny + j) * nx + i;
          let [sx, sy, sz, crossings] = [0, 0, 0, 0];
          for (let axis = 0; axis < 3; axis++) {
            const [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
            for (let c = 0; c < 4; c++) {
              const start = at + (c & 1) * steps[p]! + (c >> 1) * steps[q]!;
              const [a, b] = [field[start]!, field[start + steps[axis]!]!];
              if (a < 0 === b < 0) continue;
              const offset = [0, 0, 0];
              offset[axis] = a / (a - b);
              offset[p] = c & 1;
              offset[q] = c >> 1;
              sx += offset[0]!;
              sy += offset[1]!;
              sz += offset[2]!;
              crossings++;
            }
          }
          if (crossings === 0) continue;
          corner[at] = places.length;
          places.push([from[0] + (i + sx / crossings) * cell, from[1] + (j + sy / crossings) * cell, from[2] + (k + sz / crossings) * cell]);
          let [gx, gy, gz] = [0, 0, 0];
          for (let c = 0; c < 8; c++) {
            const value = field[at + (c & 1) + ((c >> 1) & 1) * nx + (c >> 2) * nx * ny]!;
            gx += c & 1 ? value : -value;
            gy += (c >> 1) & 1 ? value : -value;
            gz += c >> 2 ? value : -value;
          }
          const length = Math.hypot(gx, gy, gz) || 1;
          normals.push([gx / length, gy / length, gz / length]);
          looks.push(lumps[nearest[at]!]!.look);
        }
      }
    }

    // Four cells meet at each edge that the surface crosses, and make two triangles.
    const face = (a: number, b: number, c: number) => draw([places[a]!, places[b]!, places[c]!], [normals[a]!, normals[b]!, normals[c]!], looks[a]!);
    for (let k = 1; k + 1 < nz; k++) {
      for (let j = 1; j + 1 < ny; j++) {
        for (let i = 1; i + 1 < nx; i++) {
          const at = (k * ny + j) * nx + i;
          for (let axis = 0; axis < 3; axis++) {
            const [a, b] = [field[at]!, field[at + steps[axis]!]!];
            if (a < 0 === b < 0) continue;
            const [p, q] = [steps[(axis + 1) % 3]!, steps[(axis + 2) % 3]!];
            const ring = [corner[at - p - q]!, corner[at - q]!, corner[at]!, corner[at - p]!];
            if (ring.some((index) => index < 0)) continue;
            const [w, x, y, z] = (a < 0 ? ring : [...ring].reverse()) as [number, number, number, number];
            face(w, x, y);
            face(w, y, z);
          }
        }
      }
    }
  }
}
