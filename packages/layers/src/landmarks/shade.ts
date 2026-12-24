import type { Point3 } from './model';

/**
 * How far from a distant light the nearest surface is, seen from that light: a grid of
 * heights towards it. Whatever is lower than its spot on the grid is in the shade.
 */
export interface ShadeMap {
  /** From 1 at the farthest to 65535 at the nearest. 0 where the light meets nothing. */
  heights: Uint16Array;
  width: number;
  height: number;
  /** From metres along the landmark's axes to a place on the grid and a height from 0 to 65535, column by column. */
  matrix: number[];
  /** Metres between spots on the grid. */
  spacing: number;
}

/** Works out what the light reaches. `towards` points to the light. */
export function castShade(position: Float32Array, towards: Point3, finest: number, most: number): ShadeMap {
  const size = Math.hypot(...towards);
  const [lx, ly, lz] = towards.map((value) => value / size) as [number, number, number];
  // Across and up, as seen from the light.
  const level = Math.hypot(lx, ly) || 1;
  const [ax, ay] = [-ly / level, lx / level];
  const [ux, uy, uz] = [-lz * ay, lz * ax, lx * ay - ly * ax];

  let [s0, s1, t0, t1, w0, w1] = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  const seen = new Float32Array(position.length);
  for (let i = 0; i < position.length; i += 3) {
    const [x, y, z] = [position[i]!, position[i + 1]!, position[i + 2]!];
    const s = (seen[i] = x * ax + y * ay);
    const t = (seen[i + 1] = x * ux + y * uy + z * uz);
    const w = (seen[i + 2] = x * lx + y * ly + z * lz);
    if (s < s0) s0 = s;
    if (s > s1) s1 = s;
    if (t < t0) t0 = t;
    if (t > t1) t1 = t;
    if (w < w0) w0 = w;
    if (w > w1) w1 = w;
  }
  const spacing = Math.max(finest, (s1 - s0) / (most - 4), (t1 - t0) / (most - 4));
  const [width, height] = [Math.ceil((s1 - s0) / spacing) + 4, Math.ceil((t1 - t0) / spacing) + 4];
  const scale = 65533 / Math.max(1e-6, w1 - w0);
  const heights = new Uint16Array(width * height);

  for (let i = 0; i < seen.length; i += 9) {
    const [px, py, pw] = [(seen[i]! - s0) / spacing + 2, (seen[i + 1]! - t0) / spacing + 2, (seen[i + 2]! - w0) * scale + 1];
    const [qx, qy, qw] = [(seen[i + 3]! - s0) / spacing + 2, (seen[i + 4]! - t0) / spacing + 2, (seen[i + 5]! - w0) * scale + 1];
    const [rx, ry, rw] = [(seen[i + 6]! - s0) / spacing + 2, (seen[i + 7]! - t0) / spacing + 2, (seen[i + 8]! - w0) * scale + 1];
    const area = (qx - px) * (ry - py) - (rx - px) * (qy - py);
    if (Math.abs(area) < 1e-9) continue;
    // Spots lie at the middle of each square of the grid.
    const [x0, x1] = [Math.max(0, Math.ceil(Math.min(px, qx, rx) - 0.5)), Math.min(width - 1, Math.floor(Math.max(px, qx, rx) - 0.5))];
    const [y0, y1] = [Math.max(0, Math.ceil(Math.min(py, qy, ry) - 0.5)), Math.min(height - 1, Math.floor(Math.max(py, qy, ry) - 0.5))];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const [cx, cy] = [x + 0.5, y + 0.5];
        const b = ((cx - px) * (ry - py) - (rx - px) * (cy - py)) / area;
        const c = ((qx - px) * (cy - py) - (cx - px) * (qy - py)) / area;
        if (b < 0 || c < 0 || b + c > 1) continue;
        const w = pw + b * (qw - pw) + c * (rw - pw);
        const at = y * width + x;
        if (w > heights[at]!) heights[at] = w;
      }
    }
  }
  const matrix = [
    ax / spacing, ux / spacing, lx * scale, 0,
    ay / spacing, uy / spacing, ly * scale, 0,
    0, uz / spacing, lz * scale, 0,
    2 - s0 / spacing, 2 - t0 / spacing, 1 - w0 * scale, 1,
  ];
  return { heights, width, height, matrix, spacing };
}
