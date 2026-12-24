import { facing, type Landmark } from './landmark';
import { arc, circle, grow, rectangle, skin, type Model, type Point, type Skin } from './model';
import { PAVING, WHITE } from './parts';

const OLD_BRICK = skin(0xab7358, 'gothic');
const SLATE = skin(0x3a3a3c, 'smooth');
const FIELDSTONE = skin(0x8d8377, 'boulders');
const IRON = skin(0x222426);

/** Gediminas' Tower: three storeys, each a little further in, eight uneven sides, and a stair turret. */
function gediminas(m: Model): void {
  const outline: Point[] = [[-6.5, 2.8], [-6.9, -1.8], [-3.2, -6.3], [2.3, -6.7], [6.4, -3], [6.6, 2.4], [3.5, 6.1], [-2.6, 6.6]];
  const stages = [[0, 8.2, 0], [8.2, 13.9, -0.32], [13.9, 18.9, -0.6]] as const;
  m.glow = 0.85;
  m.solid(outline, 19);
  // Its foot shows the fieldstones that the brick stands on.
  m.walls(grow(outline, 0.06), 0, 1.5, FIELDSTONE, { stands: false });
  const door = 4;
  for (const [i, [low, high, inset]] of stages.entries()) {
    const ring = grow(outline, inset);
    m.walls(ring, low, high, OLD_BRICK, { cap: null, stands: false }).forEach((side, s) => {
      const middle = side.width / 2;
      if (s === door) {
        if (i === 2) side.window(middle, 14.3, 1.05, 2.2, { top: 'round', depth: 0.55, bars: SLATE });
        return;
      }
      const tall = i === 0 && s === 2;
      side.window(middle, [4.9, 9.2, 14.3][i]! - (tall ? 1.6 : 0), [1.3, 1.05, 1.05][i]! + (tall ? 0.3 : 0), [2.6, 2.2, 2.2][i]! + (tall ? 1.6 : 0), { top: 'round', depth: 0.6, bars: SLATE, panes: [1, i === 0 ? 3 : 2] });
      // Holes that the builders' beams left behind.
      if (i === 1) for (const u of [middle - 1.5, middle + 1.5]) if (u > 0.5 && u < side.width - 0.5) side.window(u, 12.6, 0.22, 0.22, { glass: SLATE, depth: 0.2 });
    });
    if (i > 0) m.moulding(grow(outline, stages[i - 1]![2]), [[0, low - 0.22], [0.12, low - 0.16], [0.12, low - 0.04], [inset - stages[i - 1]![2], low + 0.05]], SLATE);
  }
  // The platform on top, and a parapet with an opening in each side.
  const top = grow(outline, -0.6);
  m.moulding(top, [[0, 18.6], [0.1, 18.66], [0.1, 18.8], [0, 18.9]], SLATE);
  m.flat(grow(top, -0.5), 18.9, skin(0x7d7a74, 'ashlar'), { roof: true });
  const inner = grow(top, -0.5);
  top.forEach((a, i) => {
    const [b, c, d] = [top[(i + 1) % 8]!, inner[(i + 1) % 8]!, inner[i]!];
    const on = (p: Point, q: Point, t: number): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (const [from, to] of [[0, 0.36], [0.62, 1]] as const) {
      const ring = [on(a, b, from), on(a, b, to), on(d, c, to), on(d, c, from)];
      m.walls(ring, 18.9, 20, OLD_BRICK, { cap: null, stands: false });
      m.walls(grow(ring, 0.05), 19.94, 20.02, SLATE, { stands: false });
    }
    m.fine(() => {
      for (const z of [19.2, 19.5, 19.8]) m.limb([...on(a, b, 0.36), z], [...on(a, b, 0.62), z], 0.02, 0.02, IRON, 5);
    });
  });
  // A glass hatch over the stairs, and the flag.
  m.loft(rectangle(1.2, -3.2, 4, -0.8), 18.9, [[1.2, -3.2], [1.4, -3.2], [1.4, -0.8], [1.2, -0.8]], 21, skin(0x5b6a70, 'glass'), { stands: false });
  m.glow = 0.7;
  m.limb([-0.3, 0.2, 18.9], [-0.3, 0.2, 25], 0.07, 0.04, WHITE);
  m.ball(-0.3, 0.2, 25, 0.09, 0.09, 0.09, WHITE, { detail: 8 });
  for (const [k, colour] of [0xd8262c, 0x14703f, 0xf2b61e].entries()) flag(m, [-0.3, 0.2], 23.1 + k * 0.55, 0.55, 2.7, skin(colour));

  // The stair turret beside the door, up to the second ledge.
  m.glow = 0.85;
  const side = m.faces(outline)[door]!;
  const [tx, ty] = side.point(3.75, 0, 0.05);
  m.solid(circle(tx, ty, 1.5, 14), 13.5);
  m.lathe(tx, ty, [[1.52, -3], [1.52, 8], [1.6, 8.05], [1.6, 8.2], [1.42, 8.3], [1.42, 13.3]], OLD_BRICK, { sides: 28 });
  m.lathe(tx, ty, [[1.42, 13.3], [1.75, 13.4], [1.75, 13.55], [0.9, 14], [0.01, 14.1]], SLATE, { sides: 28 });
  for (const z of [5.4, 10.2]) m.fine(() => m.at(tx, ty, -8, () => m.box(1.3, -0.1, z > 9 ? 1.45 : 1.55, 0.1, z, z + 1.1, skin(0x15100d))));
  side.door(1.35, 0, 1.15, 2.5, skin(0x2c2723, 'boards'), { top: 'round', leaves: 1, depth: 0.5 });
  side.block(0.2, 1.5, 0.62, 2.3, 0.04, skin(0xcfd0cc));

  // What is left of the castle wall on both sides, along the lines on the map.
  m.glow = 0.35;
  ruin(m, [[3.4, 6.1], [6.3, 14.2], [17.8, 16.3], [30, 16.3]], [2.4, 1.6, 1.9, 1.1]);
  ruin(m, [[-3.2, -6.3], [-0.8, -10], [6.3, -19.8], [16, -29]], [2.6, 1.7, 1.2, 0.9]);
}

/** A ruined wall of fieldstone along a line, whose top goes up and down. */
function ruin(m: Model, line: Point[], heights: number[]): void {
  const wide = 0.75;
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    m.at(a[0], a[1], angle, () => {
      m.solid(rectangle(-0.3, -wide, length + 0.3, wide), Math.min(heights[i]!, heights[i + 1]!));
      const count = Math.ceil(length / 1.1);
      const at = (k: number) => heights[i]! + (heights[i + 1]! - heights[i]!) * (k / count) + 0.35 * Math.sin(k * 2.3 + i) * Math.sin(k * 0.9);
      for (let k = 0; k < count; k++) {
        const [x0, x1] = [(k / count) * length - (k ? 0 : 0.3), ((k + 1) / count) * length + (k + 1 < count ? 0 : 0.3)];
        const [z0, z1] = [at(k), at(k + 1)];
        for (const s of [-1, 1]) {
          const [p, q] = s < 0 ? [x0, x1] : [x1, x0];
          const [zp, zq] = s < 0 ? [z0, z1] : [z1, z0];
          m.quad([p, s * wide, -m.depth], [q, s * wide, -m.depth], [q, s * wide * 0.8, zq], [p, s * wide * 0.8, zp], FIELDSTONE);
        }
        m.quad([x0, -wide * 0.8, z0], [x1, -wide * 0.8, z1], [x1, wide * 0.8, z1], [x0, wide * 0.8, z0], FIELDSTONE);
        if (k === 0) m.quad([x0, wide, -m.depth], [x0, -wide, -m.depth], [x0, -wide * 0.8, z0], [x0, wide * 0.8, z0], FIELDSTONE);
        if (k === count - 1) m.quad([x1, -wide, -m.depth], [x1, wide, -m.depth], [x1, wide * 0.8, z1], [x1, -wide * 0.8, z1], FIELDSTONE);
      }
    });
  }
}

/** One stripe of a flag that waves a little, seen from both sides. */
function flag(m: Model, [x, y]: Point, low: number, high: number, long: number, look: Skin): void {
  const steps = 10;
  const at = (k: number): Point => [x + 0.05 + (k / steps) * long, y + 0.22 * Math.sin(k * 0.85) * (k / steps)];
  for (let k = 0; k < steps; k++) {
    const [a, b] = [at(k), at(k + 1)];
    const [da, db] = [0.12 * Math.sin(k * 0.6) * (k / steps), 0.12 * Math.sin((k + 1) * 0.6) * ((k + 1) / steps)];
    m.quad([...a, low + da], [...b, low + db], [...b, low + high + db], [...a, low + high + da], look);
    m.quad([...b, low + db], [...a, low + da], [...a, low + high + da], [...b, low + high + db], look);
  }
}

/** The Three Crosses: the middle one looks at the Old Town, and the others turn away from it on both sides. */
function crosses(m: Model): void {
  const white = skin(0xe9e7e0, 'plaster');
  m.glow = 1;
  const square = (half: number, deep = half): Point[] => rectangle(-half, -deep, half, deep);
  /** One cross on its stepped pillar, `tall` metres high, with ledges at the given heights. */
  const cross = (tall: number, shoulder: number, ledge: number, foot = -1.7) => {
    // Its foot leans in, up to the first ledge.
    m.loft([[-1.45, foot], [1.45, foot], [1.2, 0.9], [-1.2, 0.9]], 0, [[-1.02, -1.02], [1.02, -1.02], [0.9, 0.8], [-0.9, 0.8]], ledge, white);
    m.fine(() => m.moulding([[-1.02, -1.02], [1.02, -1.02], [0.9, 0.8], [-0.9, 0.8]], [[0, ledge - 0.45], [0.12, ledge - 0.4], [0.12, ledge - 0.2], [0.05, ledge - 0.1], [0, ledge]], white));
    m.loft(rectangle(-0.86, -0.82, 0.86, 0.72), ledge, rectangle(-0.72, -0.62, 0.72, 0.62), shoulder, white, { stands: false });
    for (const s of [-1, 1]) m.box(s * 0.62 - 0.17, -0.7, s * 0.62 + 0.17, 0.66, shoulder - 0.22, shoulder, white);
    m.loft(square(0.5, 0.52), ledge, square(0.4, 0.4), tall - 1.55, white, { stands: false });
    // A long flat panel on the front.
    m.fine(() => m.loft([[-0.3, -0.92], [0.3, -0.92], [0.3, -0.5], [-0.3, -0.5]], ledge + 0.5, [[-0.27, -0.47], [0.27, -0.47], [0.27, -0.3], [-0.27, -0.3]], tall - 2.6, white, { stands: false }));
    m.box(-0.42, -0.42, 0.42, 0.42, tall - 1.6, tall, white);
    m.box(-1.08, -0.38, 1.08, 0.38, tall - 1.35, tall - 0.65, white);
    m.fine(() => {
      for (const s of [-1, 1]) m.box(s * 1.08 - 0.09, -0.44, s * 1.08 + 0.09, 0.44, tall - 1.42, tall - 0.58, white);
      m.box(-0.48, -0.48, 0.48, 0.48, tall - 0.18, tall, white);
      for (const [x, z] of [[0, tall - 0.4], [-0.62, tall - 1], [0.62, tall - 1]] as const) m.box(x - 0.14, -0.5, x + 0.14, -0.3, z - 0.12, z + 0.12, white);
    });
  };
  cross(13, 7.4, 4.3, -3.3);
  const [out, back, turn] = [2.05, 1.75, 52];
  for (const s of [-1, 1]) {
    m.at(s * out, back, s * turn, () => cross(10.9, 6.5, 4.3));
    // The wall between the middle cross and this one.
    const ends = [[s * 0.35, 0.1], [s * out, back + 0.1]] as const;
    const [dx, dy] = [ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]];
    m.at(ends[0][0], ends[0][1], (Math.atan2(dy, dx) * 180) / Math.PI, () => {
      m.loft(rectangle(0, -0.7, Math.hypot(dx, dy), 0.7), 0, rectangle(0, -0.4, Math.hypot(dx, dy), 0.4), 5.85, white);
      m.box(0, -0.46, Math.hypot(dx, dy), 0.46, 5.85, 6.02, white);
    });
    // The wing that sinks into the hill in a curve, with a block at its end.
    m.at(s * (out + 0.5), back + 0.5, s > 0 ? 38 : 142, () => {
      const [long, steps] = [5.1, 14];
      const top = (x: number) => 0.5 + 2.75 * Math.sqrt(Math.max(0, 1 - (x / long) ** 2));
      m.solid(rectangle(0, -0.45, long, 0.45), 2.2);
      for (let k = 0; k < steps; k++) {
        const [x0, x1] = [(k / steps) * long, ((k + 1) / steps) * long];
        m.quad([x0, -0.4, -m.depth], [x1, -0.4, -m.depth], [x1, -0.4, top(x1)], [x0, -0.4, top(x0)], white);
        m.quad([x1, 0.4, -m.depth], [x0, 0.4, -m.depth], [x0, 0.4, top(x0)], [x1, 0.4, top(x1)], white);
        m.quad([x0, -0.52, top(x0)], [x1, -0.52, top(x1)], [x1, 0.52, top(x1)], [x0, 0.52, top(x0)], white);
        for (const y of [-0.52, 0.52]) m.quad([y < 0 ? x0 : x1, y, top(y < 0 ? x0 : x1) - 0.22], [y < 0 ? x1 : x0, y, top(y < 0 ? x1 : x0) - 0.22], [y < 0 ? x1 : x0, y, top(y < 0 ? x1 : x0)], [y < 0 ? x0 : x1, y, top(y < 0 ? x0 : x1)], white);
      }
      m.loft(rectangle(long - 0.4, -0.8, long + 1.3, 0.8), 0, rectangle(long - 0.1, -0.45, long + 0.9, 0.45), 1.5, white);
    });
  }
  // The round foot between the fronts of the three.
  const curve = (radius: number): Point[] => [...arc(0, 1.9, radius, 195, 345, 22)];
  m.loft(curve(4.05), 0, curve(3.25), 3.1, white, { cap: null });
  m.moulding(curve(3.25), [[0, 2.95], [0.16, 3], [0.16, 3.2], [0, 3.28]], white, { closed: false });
  m.loft(curve(3.2), 3.2, curve(1.2), 5.6, white, { stands: false });
  // The words on the front: too small to read, so only lines.
  m.fine(() => {
    for (let i = 0; i < 8; i++) m.box(-0.6 + (i % 3) * 0.06, -3.31 + (2.9 - i * 0.22) * 0.53, 0.6 - (i % 2) * 0.1, -1.3, 2.9 - i * 0.22, 2.97 - i * 0.22, skin(0xb9b5ab));
  });
  m.glow = 0.2;
  m.walls(circle(0, 0.6, 9.5, 32), 0, 0.08, PAVING, { stands: false });
}

/** The TV Tower: a hollow concrete shaft, the round restaurant that turns, and a steel mast. */
function tvTower(m: Model): void {
  const concrete = skin(0x9d9a8d, 'concrete');
  const dark = skin(0x5a5e5a, 'seams');
  const plates = skin(0x7d8377, 'seams');
  const [red, white] = [skin(0xb5382c), skin(0xdedfda)];
  const [cx, cy] = [-0.9, -0.8];
  // The round hall at its foot, partly in the hill.
  m.solid(circle(0, 0.2, 19.1, 32), 4.4);
  m.solid(circle(cx, cy, 7.5, 24), 150);
  const hall = m.walls(circle(0, 0.2, 19.1, 40), 0, 4, concrete, { cap: null, stands: false });
  hall.forEach((side) => side.window(side.width / 2, 0.5, side.width - 0.5, 2.9, { panes: [2, 1], bars: dark, depth: 0.3 }).block(-0.12, 0, 0.12, 4, 0.35, concrete));
  m.moulding(circle(0, 0.2, 19.1, 40), [[0, 3.6], [1.2, 3.8], [1.2, 4.35], [0, 4.4]], concrete);
  m.flat(circle(0, 0.2, 19.2, 40), 4.4, skin(0x6d6f6c, 'seams'), { roof: true });
  // The shaft: 15 m wide at the ground and 8 m at 140 m, and just as wide from there up.
  const shaft = (z: number) => (z >= 140 ? 4 : 4 + 3.5 * (1 - z / 140) ** 1.25);
  m.glow = 0.3;
  const stages = Array.from({ length: 21 }, (_, i) => (i / 20) * 158);
  m.lathe(cx, cy, stages.map((z) => [shaft(z), z - (z ? 0 : 3)] as const), concrete, { sides: 40 });
  m.fine(() => {
    // Rings where one day's concrete ended, and round windows up the stairs.
    for (let z = 6; z < 146; z += 5.8) m.lathe(cx, cy, [[shaft(z) + 0.01, z], [shaft(z) + 0.05, z + 0.04], [shaft(z) + 0.05, z + 0.1], [shaft(z) + 0.01, z + 0.14]], skin(0x89877b, 'concrete'), { sides: 40 });
    for (let k = 0; k < 24; k++) {
      const z = 9 + k * 5.8;
      for (const turn of k < 14 ? [20, 65, 110, 155, 200, 245, 290, 335] : [65, 155, 245, 335]) {
        m.at(cx, cy, turn, () => {
          const r = shaft(z);
          m.limb([r - 0.35, 0, z], [r + 0.07, 0, z], 0.55, 0.55, skin(0x77756a, 'concrete'), 14);
          m.limb([r - 0.3, 0, z], [r + 0.09, 0, z], 0.42, 0.42, skin(0x14171a, 'glass'), 14);
          const ring = circle(0, z, 0.42, 14);
          for (let i = 1; i + 1 < ring.length; i++) m.triangle([r + 0.09, ...ring[0]!], [r + 0.09, ...ring[i]!], [r + 0.09, ...ring[i + 1]!], skin(0x14171a, 'glass'));
        });
      }
    }
  });
  // Open galleries round the shaft for aerials.
  for (const z of [147.5, 150.5, 153.5, 156.5]) {
    m.lathe(cx, cy, [[4, z - 0.35], [5.2, z - 0.1], [5.2, z + 0.1], [4, z + 0.1]], concrete, { sides: 32 });
    m.fine(() => {
      for (let i = 0; i < 24; i++) m.at(cx, cy, i * 15, () => m.limb([5.12, 0, z + 0.1], [5.12, 0, z + (z > 156 ? 1.1 : 3)], 0.035, 0.035, dark, 4));
      m.lathe(cx, cy, [[5.09, z + 1.1], [5.15, z + 1.1], [5.15, z + 1.17], [5.09, z + 1.17]], dark, { sides: 32 });
    });
  }
  // The saucer: ribs below, a ring of windows, and the open deck round the drum above it.
  m.glow = 0.55;
  const bowl = [[4.3, 157.6], [8, 158.1], [12.5, 159.7], [16, 162], [17.9, 164.3], [18.4, 165.6]] as const;
  m.lathe(cx, cy, bowl, plates, { sides: 48 });
  m.fine(() => {
    for (let i = 0; i < 24; i++) m.at(cx, cy, i * 15, () => {
      for (let k = 0; k + 1 < bowl.length; k++) m.limb([bowl[k]![0], 0, bowl[k]![1]], [bowl[k + 1]![0], 0, bowl[k + 1]![1]], 0.09, 0.09, dark, 5);
    });
  });
  m.lathe(cx, cy, [[18.4, 165.6], [18.5, 165.7], [18.5, 165.95], [18.1, 166]], concrete, { sides: 48 });
  m.lathe(cx, cy, [[18.1, 166], [17.9, 168]], skin(0x1d272c, 'lamp'), { sides: 48 });
  m.lathe(cx, cy, [[18.3, 168], [18.4, 168.1], [18.2, 168.5], [16.5, 169.1], [13, 169.4]], plates, { sides: 48, roof: true });
  m.fine(() => {
    for (let i = 0; i < 48; i++) m.at(cx, cy, i * 7.5, () => m.box(17.92, -0.07, 18.16, 0.07, 165.9, 168.05, dark));
    for (const z of [169.6, 170.1, 170.6]) m.lathe(cx, cy, [[16.45, z], [16.5, z], [16.5, z + 0.05], [16.45, z + 0.05]], dark, { sides: 40 });
    for (let i = 0; i < 40; i++) m.at(cx, cy, i * 9, () => m.limb([16.47, 0, 169], [16.47, 0, 170.65], 0.03, 0.03, dark, 4));
  });
  m.lathe(cx, cy, [[12.6, 169.2], [12.2, 174.4], [12.3, 174.5]], concrete, { sides: 48 });
  m.lathe(cx, cy, [[12.3, 174.5], [12, 176]], skin(0x1d272c, 'lamp'), { sides: 48 });
  m.lathe(cx, cy, [[12.2, 176], [12.2, 176.2], [11.6, 178.6], [11.8, 178.7], [11.8, 179], [9.5, 179.1]], concrete, { sides: 48 });
  m.fine(() => {
    for (let i = 0; i < 48; i++) m.at(cx, cy, i * 7.5, () => m.limb([12.68, 0, 169.2], [12.2, 0, 174.5], 0.06, 0.06, concrete, 4));
  });
  // Machine rooms, with the red ledge where the round aerials stand.
  m.flat(circle(cx, cy, 11.7, 40), 179, plates, { roof: true });
  m.lathe(cx, cy, [[7.4, 179], [7.4, 181.6], [7.8, 181.8], [7.8, 182.5], [5, 182.6]], red, { sides: 36 });
  m.lathe(cx, cy, [[4.7, 182.5], [4.7, 188.6], [5.6, 189.4], [5.6, 190], [0.1, 190.1]], concrete, { sides: 36 });
  for (const [turn, r, z, size] of [[250, 7, 183.8, 1.5], [310, 8.6, 181, 1.2], [70, 7.2, 183.6, 1.4], [150, 8.8, 180.9, 1.1], [200, 3.2, 191.6, 1.5]] as const) {
    m.at(cx, cy, turn, () => {
      m.ball(r, 0, z, size * 0.75, size, size, skin(0xc9d3d6), { detail: 14 });
      m.limb([r - 1, 0, z - size], [r, 0, z], 0.12, 0.12, dark, 6);
    });
  }
  // The mast: red and white, thinner at every ring.
  const mast = [[190, 205, 2.1, red], [205, 226.5, 2, white], [226.5, 238.5, 1.55, white], [238.5, 263, 1.5, red], [263, 289.5, 1.35, white], [289.5, 310, 0.65, red]] as const;
  for (const [low, high, r, look] of mast) m.lathe(cx, cy, [[r * 1.03, low], [r, high]], look, { sides: 20 });
  for (const [z, r] of [[205, 2.4], [226.5, 3.1], [263, 2.5], [289.5, 2.4], [310, 1.5]] as const) m.lathe(cx, cy, [[r * 0.6, z - 0.7], [r, z - 0.3], [r, z + 0.15], [0.3, z + 0.2]], dark, { sides: 20 });
  m.lathe(cx, cy, [[0.9, 310], [0.9, 314.5], [0.25, 315.2], [0.2, 322], [0.1, 326.4]], red, { sides: 12 });
  m.limb([cx - 1, cy, 321.5], [cx + 1, cy, 321.5], 0.07, 0.07, red, 6);
  m.fine(() => {
    for (let z = 210; z < 288; z += 2.6) {
      if (Math.abs(z - 226.5) < 2 || Math.abs(z - 263) < 2) continue;
      const r = z < 226 ? 2 : z < 263 ? 1.5 : 1.35;
      for (const turn of [0, 90, 180, 270]) m.at(cx, cy, turn, () => {
        m.limb([r, 0, z], [r + 1, 0, z], 0.05, 0.05, dark, 4);
        m.limb([r + 1, -0.75, z], [r + 1, 0.75, z], 0.045, 0.045, dark, 4);
      });
    }
  });
}

export const VILNIUS_HILLS: readonly Landmark[] = [
  {
    id: 'vilnius-gediminas-tower',
    name: "Gediminas' Tower",
    localName: 'Gedimino pilies bokštas',
    also: ['Gedimino bokštas', 'Gediminas Castle Tower', 'Upper Castle', 'Aukštutinė pilis', 'Gedimino pilis', 'Gedimino kalnas', 'Castle Hill'],
    town: 'Vilnius',
    site: { latitude: 54.6867593, longitude: 25.2906848 },
    placedBy: 'overture',
    axis: 36,
    front: 28,
    distance: 36,
    made: 'Early 15th century, its top floor rebuilt in the 1930s',
    about: 'The western tower of the Upper Castle, and the best-known sign of Vilnius. The flag of Lithuania flies on it.',
    height: { metres: 20, mast: 5, from: 'published', source: 'openStreetMap', page: 'https://www.openstreetmap.org/way/24569542' },
    measured: 'the lines of the ruined castle walls beside it',
    guessed: 'how high each stretch of the ruined walls is',
    replaces: [{ latitude: 54.6867593, longitude: 25.2906848 }],
    build: gediminas,
  },
  {
    id: 'vilnius-three-crosses',
    name: 'Three Crosses',
    localName: 'Trys kryžiai',
    also: ['Trijų Kryžių kalnas', 'Hill of Three Crosses', 'Trijų kryžių paminklas', 'Three Crosses Monument'],
    town: 'Vilnius',
    site: { latitude: 54.686731, longitude: 25.297543 },
    placedBy: 'openStreetMap',
    axis: facing(234),
    turned: 'seen',
    front: -90,
    distance: 26,
    made: '1916, blown up in 1950 and built again in 1989',
    maker: 'Antoni Wiwulski',
    about: 'Three white crosses on a hill over the Old Town, in memory of Franciscan monks who, as a legend says, were killed here.',
    height: { metres: 13, from: 'photos', range: [12, 14] },
    guessed: 'how deep the pillars are',
    build: crosses,
  },
  {
    id: 'vilnius-tv-tower',
    name: 'Vilnius TV Tower',
    localName: 'Vilniaus televizijos bokštas',
    also: ['TV bokštas', 'Televizijos bokštas', 'Paukščių takas', 'Television Tower'],
    town: 'Vilnius',
    site: { latitude: 54.6871685, longitude: 25.2147074 },
    placedBy: 'overture',
    axis: 28.8,
    front: -60,
    distance: 330,
    made: '1974–1980',
    about: 'The tallest building in Lithuania, with a restaurant that slowly turns. On 13 January 1991, people who had come to protect it were killed here by the Soviet army.',
    height: { metres: 326.4, from: 'published', source: 'vle', page: 'https://www.vle.lt/straipsnis/televizijos-ir-radijo-bokstas/' },
    measured: 'how wide the shaft is, and the heights of the shaft, the restaurant and the deck',
    guessed: 'the round hall at its foot',
    replaces: [{ latitude: 54.6871685, longitude: 25.2147074 }],
    build: tvTower,
  },
];
