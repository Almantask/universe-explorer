import { words } from './classic';
import { circle, rectangle, shaded, skin, type Model, type Point, type Point3, type Skin } from './model';
import { block, BRONZE, DARK_GRANITE, floor, GOLD, GRANITE, GRASS, legs, lines, mound, PAVING } from './parts';

/** Statues and monuments in Birštonas. They all face -y, unless they say otherwise. */

/** Head and shoulders of stone, cut off below the chest. */
function portrait(m: Model, y: number, z: number, height: number, look: Skin, { beard = false, long = false, coat = true }: { beard?: boolean; long?: boolean; coat?: boolean } = {}): void {
  const h = height;
  const at = (dx: number, dy: number, dz: number): Point3 => [dx * h, y + dy * h, z + dz * h];
  const ball = (dx: number, dy: number, dz: number, rx: number, ry: number, rz: number) => m.ball(...at(dx, dy, dz), rx * h, ry * h, rz * h, look);
  const bar = (a: Point3, b: Point3, ra: number, rb: number) => m.limb(at(...a), at(...b), ra * h, rb * h, look);
  m.sculpt(h / 44, h / 45, () => {
    if (coat) {
      bar([0, 0.02, 0.02], [0, 0, 0.3], 0.13, 0.2);
      bar([-0.25, 0.02, 0.36], [0.25, 0.02, 0.36], 0.12, 0.12);
      ball(0, 0, 0.3, 0.33, 0.17, 0.16);
      for (const s of [-1, 1]) {
        bar([s * 0.3, 0.02, 0.3], [s * 0.2, 0, 0.12], 0.1, 0.08);
        bar([s * 0.12, -0.13, 0.46], [s * 0.02, -0.19, 0.2], 0.035, 0.025);
      }
    } else {
      m.box(-0.3 * h, y - 0.2 * h, 0.3 * h, y + 0.2 * h, z, z + 0.26 * h, look);
      bar([-0.18, 0, 0.25], [0.18, 0, 0.25], 0.16, 0.16);
      ball(0, 0.02, 0.34, 0.2, 0.17, 0.14);
    }
    bar([0, 0.03, 0.34], [0, 0, 0.6], coat ? 0.11 : 0.15, coat ? 0.1 : 0.13);
    // The skull, jaw, brow, nose, cheeks, mouth and ears.
    ball(0, 0, 0.8, 0.145, 0.175, 0.18);
    ball(0, -0.06, 0.66, 0.105, 0.115, 0.11);
    bar([-0.075, -0.158, 0.8], [0.075, -0.158, 0.8], 0.026, 0.026);
    bar([0, -0.17, 0.79], [0, -0.205, 0.7], 0.018, 0.028);
    for (const s of [-1, 1]) {
      ball(s * 0.075, -0.125, 0.69, 0.035, 0.03, 0.03);
      ball(s * 0.06, -0.15, 0.755, 0.024, 0.016, 0.014);
      ball(s * 0.15, 0.01, 0.72, 0.018, 0.035, 0.05);
    }
    bar([-0.04, -0.165, 0.638], [0.04, -0.165, 0.638], 0.014, 0.014);
    ball(0, -0.145, 0.59, 0.04, 0.035, 0.032);
    // Hair, in a few thick locks.
    const top = long ? 0.05 : 0.025;
    ball(0, 0.045, 0.84, 0.15 + top, 0.17 + top * 0.6, 0.155 + top * 0.5);
    for (const s of [-1, 1]) {
      bar([s * 0.03, -0.11, 0.955], [s * 0.14, -0.04, 0.9], 0.045, 0.045);
      bar([s * 0.14, -0.04, 0.9], [s * 0.145, 0.05, long ? 0.66 : 0.74], long ? 0.055 : 0.045, long ? 0.06 : 0.03);
    }
    if (beard) {
      bar([-0.07, -0.18, 0.655], [0.07, -0.18, 0.655], 0.022, 0.022);
      for (const s of [-1, 0, 1]) bar([s * 0.06, -0.14, 0.62], [s * 0.03, -0.165, 0.48], 0.052, 0.03);
    }
  });
}

/** Vytautas the Great on his horse. The cloak and the back of the horse are one heavy block. */
export function vytautas(m: Model): void {
  const stone = skin(0xb5a38f, 'rough');
  mound(m, 0, 0, 9, 1.7, GRASS);
  m.at(0, 0, 0, () => {
    const plinth = skin(0xa3968a, 'concrete');
    m.box(-1.15, -1.75, 1.15, 2.35, 0, 0.72, plinth);
    m.box(-1.3, -1.9, 1.3, 2.5, 0, 0.34, plinth);
    m.solid(rectangle(-1.05, -1.6, 1.05, 2.2), 4.5);
    m.sculpt(0.085, 0.13, () => {
      const z = 0.72;
      const bar = (a: Point3, b: Point3, p: number, q: number) => m.limb([a[0], a[1], a[2] + z], [b[0], b[1], b[2] + z], p, q, stone);
      const ball = (x: number, y: number, up: number, rx: number, ry: number, rz: number) => m.ball(x, y, up + z, rx, ry, rz, stone);
      // The horse: a broad chest, straight front legs, and a neck that bends down.
      ball(0, -0.75, 2.55, 0.78, 0.75, 0.85);
      ball(0, 0.4, 2.6, 0.85, 1.4, 0.75);
      for (const s of [-1, 1]) {
        bar([s * 0.42, -1, 2.2], [s * 0.4, -1.08, 1.15], 0.31, 0.2);
        bar([s * 0.4, -1.08, 1.15], [s * 0.39, -1.02, 0.2], 0.2, 0.17);
        bar([s * 0.39, -1.02, 0.2], [s * 0.39, -1.08, 0.05], 0.2, 0.25);
        ball(s * 0.4, -1.12, 1.15, 0.2, 0.19, 0.22);
      }
      bar([0, -0.8, 2.9], [0, -1.05, 4.05], 0.56, 0.36);
      bar([0, -1.05, 4.05], [0, -1.3, 4.5], 0.36, 0.29);
      bar([0, -1.35, 4.5], [0, -1.75, 3.62], 0.31, 0.19);
      ball(0, -1.8, 3.55, 0.2, 0.2, 0.2);
      for (const s of [-1, 1]) {
        bar([s * 0.17, -1.22, 4.68], [s * 0.19, -1.26, 4.98], 0.1, 0.035);
        ball(s * 0.24, -1.5, 4.32, 0.05, 0.08, 0.06);
        ball(s * 0.12, -1.93, 3.55, 0.04, 0.04, 0.05);
      }
      bar([0, -1.2, 4.85], [0, -0.5, 3.7], 0.11, 0.13);
      // The cloak hangs down to the ground behind.
      m.box(-0.88, 0.1, 0.88, 1.95, z, z + 2.6, stone);
      for (const s of [-1, 1]) {
        bar([s * 0.85, 0.15, 3.3], [s * 0.86, -0.1, 0.35], 0.22, 0.26);
        bar([s * 0.8, 1.6, 2.6], [s * 0.82, 1.85, 0.25], 0.25, 0.22);
        // A leg against the side of the horse.
        bar([s * 0.72, -0.2, 3.1], [s * 0.9, -0.55, 2.3], 0.3, 0.22);
        bar([s * 0.9, -0.55, 2.3], [s * 0.88, -0.45, 1.4], 0.2, 0.15);
      }
      // The rider.
      ball(0, 0.55, 3.25, 0.85, 0.75, 0.65);
      bar([0, 0.45, 3.3], [0, 0.4, 4.8], 0.62, 0.5);
      bar([-0.5, 0.4, 4.85], [0.5, 0.4, 4.85], 0.25, 0.25);
      for (const s of [-1, 1]) {
        bar([s * 0.68, 0.38, 4.75], [s * 0.84, 0.12, 4], 0.22, 0.18);
        bar([s * 0.84, 0.12, 4], [s * 0.26, -0.45, 3.8], 0.17, 0.12);
        // The edge of the cape over his shoulders.
        bar([s * 0.88, 0.36, 4.62], [s * 0.3, -0.12, 4.68], 0.07, 0.07);
        bar([s * 0.88, 0.36, 4.62], [s * 0.55, 0.85, 4.55], 0.07, 0.07);
      }
      // His head in a hood of chain mail, under a cap with a crown.
      m.at(0, 0.02, 0, () => {
        bar([0, 0.36, 5], [0, 0.27, 5.45], 0.33, 0.33);
        ball(0, 0.2, 5.7, 0.35, 0.38, 0.45);
        ball(0, -0.08, 5.6, 0.21, 0.14, 0.3);
        bar([0, -0.21, 5.72], [0, -0.28, 5.54], 0.035, 0.055);
        for (const s of [-1, 1]) {
          bar([s * 0.03, -0.2, 5.76], [s * 0.17, -0.16, 5.75], 0.04, 0.035);
          ball(s * 0.12, -0.16, 5.55, 0.06, 0.05, 0.06);
        }
        ball(0, -0.18, 5.37, 0.1, 0.08, 0.08);
        ball(0, 0.2, 6.02, 0.39, 0.41, 0.14);
        for (let k = 0; k < 6; k++) ball(0.31 * Math.cos(k * 1.047), 0.2 + 0.33 * Math.sin(k * 1.047), 6.16, 0.13, 0.13, 0.14);
        ball(0, 0.2, 6.26, 0.18, 0.18, 0.18);
      });
    });
  }, 1.6);
}

export function basanavicius(m: Model): void {
  const pale = skin(0xa88d80, 'rough');
  const black = skin(0x26272b);
  floor(m, 0, 0, 3.4, 0.06, PAVING);
  block(m, 0, -0.2, 3.5, 2.9, 0, 0.16, black);
  block(m, 0, -0.2, 3.35, 2.75, 0.16, 0.24, shaded(black, 1.3), false);
  block(m, 0, 0, 0.95, 0.85, 0.24, 0.42, black);
  block(m, 0, 0, 0.84, 0.74, 0.42, 0.56, black);
  const ring = rectangle(-0.32, -0.29, 0.32, 0.29);
  const [front] = m.walls(ring, 0, 2.2, black);
  lines(front!, 2, 2, 0.13, shaded(black, 2.2));
  m.moulding(ring, [[0, 2.1], [0.05, 2.14], [0.05, 2.24], [-0.2, 2.26]], black);
  portrait(m, 0, 2.24, 1.3, pale, { beard: true });
}

export function sruoga(m: Model): void {
  const dark = skin(0x4c4f4d, 'rough');
  const pillar = skin(0xa08a80, 'rough');
  floor(m, 0, 0, 2.75, 0.08, PAVING);
  m.solid(rectangle(-0.24, -0.2, 0.24, 0.2), 2.4);
  m.loft(rectangle(-0.22, -0.18, 0.22, 0.18), 0, rectangle(-0.25, -0.19, 0.25, 0.19), 1.5, pillar, { stands: false });
  const sign = rectangle(-0.32, -0.23, 0.32, 0.23);
  const [front] = m.walls(sign, 1.5, 1.76, skin(0x3c403f), { stands: false });
  lines(front!, 1.68, 2, 0.08, skin(0x9ea39c));
  portrait(m, 0, 1.76, 0.78, dark, { long: true, coat: false });
}

export function partisans(m: Model): void {
  const grey = skin(0xaba79e, 'concrete');
  const plaque = skin(0x2f3338);
  const red = skin(0x7f443c);
  const letters = skin(0xb8b8b4);
  floor(m, 0, -0.8, 5.4, 0.05, skin(0x9b6757, 'cobbles'));
  floor(m, 0, -0.9, 3.4, 0.08, skin(0xcfc7ba, 'ashlar'));
  // Two slabs side by side. The right one is wider and taller, and a bar crosses both.
  m.walls(rectangle(-0.52, -0.02, -0.06, 0.36), 0, 3.95, grey);
  const [right] = m.walls(rectangle(0, -0.12, 0.66, 0.36), 0, 4.15, grey);
  m.box(-0.36, -0.15, 0.36, -0.02, 3.72, 3.79, BRONZE);
  // A bronze cross with a figure on it.
  right!.block(0.29, 2.6, 0.37, 3.6, 0.06, BRONZE).block(0.08, 3.28, 0.58, 3.35, 0.06, BRONZE);
  m.sculpt(0.02, 0.02, () => {
    const at = (x: number, z: number, y = -0.21): Point3 => [x, y, z];
    m.limb(at(0.33, 3.18), at(0.33, 2.98), 0.035, 0.03, BRONZE);
    m.limb(at(0.33, 2.98), at(0.34, 2.76, -0.23), 0.032, 0.018, BRONZE);
    m.ball(...at(0.325, 3.28), 0.03, 0.033, 0.04, BRONZE);
    for (const s of [-1, 1]) m.limb(at(0.33 + s * 0.03, 3.2), at(0.33 + s * 0.21, 3.31), 0.018, 0.012, BRONZE);
  });
  // A low wall on each side, with dark plaques and a shield.
  for (const [x0, x1] of [[-3.1, -0.62], [0.76, 4.1]] as const) {
    const [wide] = m.walls(rectangle(x0, 0, x1, 0.5), 0.32, 1.3, grey, { stands: false });
    m.solid(rectangle(x0, 0, x1, 0.5), 1.3);
    m.box(x0 + (x0 < 0 ? 0.55 : 0.1), 0.05, x1 - (x0 < 0 ? 0.1 : 0.55), 0.45, 0, 0.33, grey);
    if (x0 < 0) {
      wide!.block(0.75, 0.5, 1.4, 1.12, 0.05, plaque);
      lines(wide!, 0.95, 3, 0.11, letters);
      wide!.slab([[1.62, 1.1], [1.62, 0.72], [1.7, 0.56], [1.88, 0.45], [2.06, 0.56], [2.14, 0.72], [2.14, 1.1]], 0.06, skin(0x5a5c5b));
      m.fine(() => {
        // The rider of the coat of arms, in low relief.
        const at = (u: number, z: number): Point3 => wide!.point(u, z, 0.07);
        const iron = skin(0x7d807e);
        for (const [a, b, r] of [[[1.75, 0.78], [1.98, 0.8], 0.045], [[1.78, 0.76], [1.72, 0.62], 0.02], [[1.95, 0.76], [2.02, 0.64], 0.02], [[1.75, 0.82], [1.69, 0.93], 0.03], [[1.88, 0.83], [1.88, 0.97], 0.035], [[1.88, 0.95], [1.98, 1.04], 0.016]] as const) m.limb(at(a[0], a[1]), at(b[0], b[1]), r, r * 0.8, iron, 6);
      });
    } else {
      wide!.block(0.35, 0.78, 3, 1.18, 0.05, plaque).block(0.35, 0.42, 3, 0.74, 0.05, plaque);
      lines(wide!, 1.1, 3, 0.1, letters);
      lines(wide!, 0.66, 2, 0.1, letters);
    }
  }
  // A split wedge of red granite lies in front.
  for (const [x0, x1] of [[-0.62, 0.1], [0.16, 0.86]] as const) {
    m.box(x0, -0.75, x1, -0.12, 0, 0.62, red);
    m.box(x0 - 0.03, -1.25, x1 + 0.03, -0.75, 0, 0.3, red);
  }
  m.fine(() => {
    for (const [x, z, colour] of [[-0.3, 0.62, 0xc23a35], [0.55, 0.62, 0xe6e2da]] as const) {
      m.lathe(x, -0.45, [[0.07, z], [0.1, z + 0.17]], skin(0x7a4a34), { sides: 10 });
      for (let i = 0; i < 12; i++) m.ball(x + 0.11 * Math.cos(i * 2.4), -0.45 + 0.11 * Math.sin(i * 2.4), z + 0.22 + (i % 3) * 0.04, 0.05, 0.05, 0.045, i % 3 ? skin(colour) : skin(0x46682f), { detail: 5 });
    }
  });
}

/** A slim man in a long coat and a flat cap, with a book against his chest. */
export function mazvydas(m: Model): void {
  const dark = skin(0x34363a);
  const stone = skin(0x3a3b3f, 'rough');
  const ring = rectangle(-0.48, -0.45, 0.48, 0.45);
  const [front] = m.walls(ring, 0, 0.66, stone);
  words(m, front!, 'MAŽVYDAS', 0.48, 0.36, 0.1, skin(0x8f9294), 0.02);
  block(m, 0, 0, 0.72, 0.68, 0.66, 0.76, stone, false);
  m.solid(circle(0, 0, 0.3, 10), 2.8);
  m.sculpt(0.04, 0.035, () => {
    const z = 0.76;
    const bar = (a: Point3, b: Point3, p: number, q: number) => m.limb([a[0], a[1], a[2] + z], [b[0], b[1], b[2] + z], p, q, dark);
    for (const s of [-1, 1]) {
      bar([s * 0.1, 0, 0.42], [s * 0.11, -0.02, 0.06], 0.06, 0.05);
      bar([s * 0.11, 0.02, 0.05], [s * 0.13, -0.15, 0.04], 0.055, 0.045);
    }
    // A long coat that opens a little in front, with a wide collar.
    m.lathe(0, 0, [[0.28, z + 0.3], [0.24, z + 0.7], [0.19, z + 1.1], [0.21, z + 1.45], [0.12, z + 1.62]], dark);
    bar([-0.04, -0.2, 1.5], [-0.05, -0.27, 0.34], 0.03, 0.04);
    bar([0.05, -0.2, 1.5], [0.06, -0.27, 0.34], 0.03, 0.04);
    bar([-0.2, 0, 1.52], [0.2, 0, 1.52], 0.085, 0.085);
    bar([-0.12, -0.1, 1.58], [0.12, -0.1, 1.58], 0.05, 0.05);
    bar([0, 0, 1.58], [0, -0.02, 1.75], 0.055, 0.055);
    m.ball(0, -0.03, z + 1.87, 0.088, 0.105, 0.125, dark);
    bar([0, -0.13, 1.89], [0, -0.155, 1.85], 0.012, 0.018);
    m.ball(0, -0.1, z + 1.77, 0.05, 0.05, 0.05, dark);
    m.ball(0, -0.01, z + 1.99, 0.18, 0.19, 0.045, dark);
    m.ball(0, 0.03, z + 1.93, 0.1, 0.1, 0.09, dark);
    // One hand holds the book, the other is open and low.
    bar([0.24, 0, 1.5], [0.33, 0.02, 1.18], 0.08, 0.07);
    bar([0.33, 0.02, 1.18], [0.1, -0.24, 1.22], 0.065, 0.045);
    m.box(-0.06, -0.31, 0.16, -0.24, z + 1.12, z + 1.42, dark);
    bar([-0.24, 0, 1.5], [-0.31, 0, 1.15], 0.08, 0.065);
    bar([-0.31, 0, 1.15], [-0.4, -0.16, 0.92], 0.06, 0.04);
    m.ball(-0.43, -0.2, z + 0.88, 0.05, 0.05, 0.03, dark);
  });
}

/** A thick oak post with the face of an old man carved in it, under a wide roof of shingles. */
export function chapelColumn(m: Model): void {
  const wood = skin(0x84776a);
  const groove = skin(0x5e5146);
  const dark = skin(0x5b4d40, 'scales');
  floor(m, 0, 0, 1.15, 0.06, skin(0x86807a, 'cobbles'));
  m.solid(circle(0, 0, 0.32, 10), 3.2);
  m.sculpt(0.032, 0.028, () => {
    m.lathe(0, 0.03, [[0.36, 0], [0.31, 0.35], [0.29, 1.9], [0.29, 3.25]], wood);
    const bar = (a: Point3, b: Point3, p: number, q: number, look = wood) => m.limb(a, b, p, q, look);
    m.ball(0, -0.2, 2.68, 0.17, 0.14, 0.32, wood);
    for (const s of [-1, 1]) {
      // The hood, and a sunken eye under a heavy brow.
      bar([s * 0.02, -0.33, 3.16], [s * 0.26, -0.25, 2.9], 0.065, 0.075);
      bar([s * 0.26, -0.25, 2.9], [s * 0.3, -0.2, 2.05], 0.075, 0.06);
      bar([s * 0.025, -0.36, 2.86], [s * 0.15, -0.32, 2.83], 0.03, 0.028);
      m.ball(s * 0.08, -0.33, 2.77, 0.035, 0.022, 0.018, groove);
      m.ball(s * 0.11, -0.32, 2.66, 0.045, 0.04, 0.045, wood);
      // A drooping moustache and a beard in strands.
      bar([s * 0.02, -0.4, 2.57], [s * 0.16, -0.35, 2.42], 0.035, 0.02);
      for (const [x, z] of [[0.04, 1.86], [0.11, 1.98], [0.17, 2.14]] as const) bar([s * x, -0.32, 2.48], [s * x * 0.8, -0.34, z], 0.045, 0.018);
      bar([s * 0.075, -0.368, 2.42], [s * 0.06, -0.362, 2.05], 0.008, 0.008, groove);
    }
    bar([0, -0.36, 2.86], [0, -0.43, 2.64], 0.024, 0.042);
  });
  // A few carved lines of writing, and a sun.
  const face = m.faces([[-0.2, -0.315], [0.2, -0.315]])[0]!;
  lines(face, 1.8, 7, 0.13, skin(0x5b4f44));
  m.fine(() => {
    for (let k = 0; k < 8; k++) {
      const angle = (k / 8) * 2 * Math.PI;
      m.limb([0.03 * Math.cos(angle), -0.33, 0.62 + 0.03 * Math.sin(angle)], [0.1 * Math.cos(angle), -0.33, 0.62 + 0.1 * Math.sin(angle)], 0.01, 0.014, skin(0x5b4f44), 4);
    }
  });
  m.lathe(0, 0.02, [[0.6, 3.14], [0.62, 3.16], [0.4, 3.34], [0.01, 3.55]], dark, { sides: 12, smooth: false });
  m.lathe(0, 0.02, [[0.3, 3.2], [0.6, 3.12]], shaded(dark, 0.7), { sides: 12, smooth: false });
}

/** A black whale. It swims towards +x. */
export function whale(m: Model): void {
  const black = skin(0x15171d);
  const belly = skin(0x85898c, 'rough');
  m.solid(circle(0.1, 0, 1.35, 14), 1.6);
  m.sculpt(0.07, 0.1, () => {
    m.ball(0.35, 0, 0.8, 1.55, 0.92, 0.83, black, { lean: 4 });
    m.limb([-0.6, 0, 0.78], [-1.75, 0, 0.72], 0.66, 0.3, black);
    m.limb([-1.7, 0, 0.7], [-2.5, 0, 1.18], 0.31, 0.12, black);
    for (const y of [-1, 1]) {
      m.ball(-2.7, y * 0.35, 1.28, 0.26, 0.48, 0.07, black, { turn: y * 28 });
      m.ball(0.5, y * 0.98, 0.35, 0.6, 0.1, 0.28, black, { lean: -28 });
    }
  });
  m.sculpt(0.07, 0.08, () => {
    m.ball(0.62, 0, 0.44, 1.36, 0.88, 0.48, belly);
    m.limb([1.5, -0.42, 0.62], [1.5, 0.42, 0.62], 0.2, 0.2, belly);
  });
  m.fine(() => {
    for (const y of [-1, 1]) m.ball(1.35, y * 0.7, 0.88, 0.07, 0.05, 0.07, skin(0xe9e7e0), { detail: 10 });
  });
  m.lathe(0.5, 0, [[0.12, 1.55], [0.14, 1.72], [0.05, 1.74]], GOLD, { sides: 12 });
  m.fine(() => {
    // A small spout of water.
    const water = skin(0xe9eef0);
    for (let k = 0; k < 7; k++) {
      const [c, s] = [Math.cos(k * 0.9), Math.sin(k * 0.9)];
      m.limb([0.5, 0, 1.72], [0.5 + c * 0.1, s * 0.1, 2.1], 0.012, 0.01, water, 4);
      m.limb([0.5 + c * 0.1, s * 0.1, 2.1], [0.5 + c * 0.26, s * 0.26, 1.95], 0.01, 0.006, water, 4);
    }
  });
}

/** A small bison. It looks towards +x. */
export function bison(m: Model): void {
  const stone = skin(0x4a5159, 'rough');
  block(m, 0, 0, 1.15, 0.7, 0, 0.42, skin(0x57504a, 'rough'));
  block(m, 0, 0, 1.5, 0.85, 0.42, 0.85, GRANITE);
  block(m, 0, 0, 1.4, 0.62, 0.85, 1.22, DARK_GRANITE);
  m.solid(rectangle(-0.75, -0.42, 0.75, 0.42), 1.22);
  m.sculpt(0.032, 0.05, () => {
    legs(m, -0.02, 1.22, 0.78, 0.46, 0.075, stone);
    m.ball(-0.16, 0, 1.84, 0.5, 0.19, 0.22, stone, { lean: 6 });
    m.ball(0.2, 0, 1.98, 0.33, 0.22, 0.32, stone);
    m.ball(0.3, 0, 1.8, 0.24, 0.17, 0.3, stone);
    m.limb([0.42, 0, 1.9], [0.72, 0, 1.6], 0.18, 0.1, stone);
    m.limb([0.52, 0, 1.68], [0.5, 0, 1.42], 0.1, 0.03, stone);
    for (const y of [-1, 1]) {
      m.limb([0.52, y * 0.12, 1.92], [0.56, y * 0.24, 1.96], 0.04, 0.03, stone);
      m.limb([0.56, y * 0.24, 1.96], [0.6, y * 0.23, 2.1], 0.03, 0.012, stone);
      m.ball(0.44, y * 0.2, 1.86, 0.03, 0.06, 0.03, stone);
    }
    m.limb([-0.62, 0, 1.9], [-0.74, 0, 1.5], 0.03, 0.025, stone);
    m.ball(-0.745, 0, 1.46, 0.035, 0.035, 0.07, stone);
  });
}

export function girlWithFifes(m: Model): void {
  block(m, 0, 0, 0.55, 0.55, 0, 2.2, DARK_GRANITE);
  m.sculpt(0.05, 0.08, () => {
    const line: Point3[] = [[1, 0, 2.6], [0.45, 0, 2.32], [-0.15, 0, 2.5], [-0.42, 0, 3], [-0.42, 0, 3.6], [-0.15, 0, 4.1]];
    const width = [0.24, 0.32, 0.26, 0.2, 0.18, 0.13];
    for (let i = 0; i + 1 < line.length; i++) m.limb(line[i]!, line[i + 1]!, width[i]!, width[i + 1]!, BRONZE);
    m.limb([-0.15, 0, 4.1], [0, 0, 4.3], 0.07, 0.065, BRONZE);
    m.ball(0.04, 0, 4.42, 0.14, 0.12, 0.17, BRONZE);
    m.ball(0.17, 0, 4.4, 0.035, 0.025, 0.035, BRONZE);
    m.limb([-0.06, 0, 4.5], [-0.3, 0, 4.2], 0.09, 0.05, BRONZE);
    m.limb([-0.12, -0.12, 4.02], [0.36, -0.16, 4.02], 0.065, 0.045, BRONZE);
    m.limb([0.36, -0.16, 4.02], [0.42, -0.06, 4.46], 0.045, 0.035, BRONZE);
    m.limb([-0.12, 0.12, 4.02], [0.22, 0.2, 3.92], 0.06, 0.045, BRONZE);
    m.limb([0.22, 0.2, 3.92], [0.34, 0.07, 4.36], 0.045, 0.035, BRONZE);
  });
  for (const y of [-1, 1]) m.limb([0.18, y * 0.02, 4.37], [0.74, y * 0.12, 4.62], 0.02, 0.024, BRONZE, 10);
}

export function threeWomen(m: Model): void {
  const stone = skin(0xd3c8a2, 'rough');
  m.box(-3.4, -0.45, -2.25, 0.45, 0, 0.25, GRANITE);
  m.solid(circle(-2.8, 0, 0.55, 10), 2.9);
  m.solid(rectangle(-1.6, -0.55, 1, 0.55), 1);
  m.solid(circle(2.9, 0.1, 0.62, 10), 1.6);
  m.sculpt(0.07, 0.12, () => {
    // One stands, with a hand on her hip.
    m.lathe(-2.8, 0, [[0.38, 0.2], [0.44, 0.7], [0.34, 1.2], [0.42, 1.6], [0.36, 2.1], [0.17, 2.35]], stone);
    for (const s of [-1, 1]) m.ball(-2.8 + s * 0.17, -0.28, 1.95, 0.17, 0.15, 0.17, stone);
    m.ball(-2.8, -0.02, 2.66, 0.22, 0.23, 0.28, stone);
    m.ball(-2.8, 0.12, 2.76, 0.23, 0.2, 0.2, stone);
    m.limb([-3.14, 0, 2.12], [-3.3, -0.05, 1.7], 0.14, 0.12, stone);
    m.limb([-3.3, -0.05, 1.7], [-2.95, -0.36, 1.45], 0.12, 0.09, stone);
    m.limb([-2.46, 0, 2.12], [-2.4, -0.1, 1.3], 0.14, 0.1, stone);
    // One lies on her side.
    for (const [x, z, r] of [[-1.05, 0.46, 0.5], [-0.35, 0.42, 0.4], [0.2, 0.44, 0.38]] as const) m.ball(x, 0, z, r, r * 0.85, r, stone);
    m.limb([-1.2, -0.1, 0.4], [-1.95, -0.25, 0.25], 0.3, 0.17, stone);
    m.limb([0.2, 0, 0.55], [0.5, 0, 0.72], 0.2, 0.16, stone);
    m.ball(0.68, 0, 0.86, 0.22, 0.22, 0.26, stone);
    m.limb([0.35, -0.25, 0.6], [0.9, -0.35, 0.15], 0.13, 0.1, stone);
    // One sits with her arms round her knees.
    m.ball(2.9, 0.15, 0.42, 0.6, 0.52, 0.45, stone);
    m.limb([2.9, 0.2, 0.6], [2.9, 0.18, 1.15], 0.36, 0.28, stone);
    m.ball(2.87, 0.08, 1.52, 0.22, 0.23, 0.26, stone);
    for (const s of [-1, 1]) {
      m.limb([2.9 + s * 0.2, 0, 0.4], [2.9 + s * 0.17, -0.48, 0.78], 0.2, 0.16, stone);
      m.limb([2.9 + s * 0.17, -0.48, 0.78], [2.9 + s * 0.17, -0.55, 0.1], 0.15, 0.11, stone);
      m.limb([2.9 + s * 0.28, 0.12, 1.2], [2.9 + s * 0.36, -0.25, 0.92], 0.12, 0.1, stone);
      m.limb([2.9 + s * 0.36, -0.25, 0.92], [2.9 + s * 0.05, -0.64, 0.75], 0.1, 0.08, stone);
    }
  });
}

export function stoneWithDates(m: Model): void {
  const red = skin(0x9b6a5c, 'rough');
  m.solid(rectangle(-1.3, -0.45, 1.3, 0.45), 2.3);
  // A boulder that is highest on the right, and split flat in front.
  m.sculpt(0.07, 0.2, () => {
    m.ball(0, 0, 0.55, 1.36, 0.5, 1, red);
    m.ball(0.22, 0.02, 1.25, 1.02, 0.46, 0.85, red);
    m.ball(0.62, 0.02, 1.95, 0.52, 0.4, 0.64, red);
    m.box(-0.92, -0.5, 1.08, 0.3, -0.3, 1.15, red);
    m.box(-0.45, -0.49, 1.02, 0.28, 1, 1.75, red);
  });
  const face = m.faces([[-1.25, -0.54], [1.25, -0.54]])[0]!;
  const gold = skin(0xb59a5e, 'gold');
  const digits: Record<string, readonly Point[]> = {
    1: [[1, 5], [2.4, 6], [2.4, 0]],
    2: [[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [0, 0], [4, 0]],
    3: [[0, 5.4], [1, 6], [3, 6], [4, 5], [4, 4], [2.6, 3.1], [4, 2.2], [4, 1], [3, 0], [1, 0], [0, 0.8]],
    4: [[3.2, 0], [3.2, 6], [0, 2], [4, 2]],
    6: [[3.6, 5.6], [2.6, 6], [1, 5.6], [0, 4], [0, 1.2], [1, 0], [3, 0], [4, 1.2], [3.4, 2.8], [1.4, 3.1], [0, 2]],
    8: [[1, 3.1], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3.1], [1, 3.1], [0, 2.2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.2], [3, 3.1]],
    9: [[4, 3.6], [3, 2.8], [1, 2.8], [0, 3.8], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1.4], [3, 0], [1, 0]],
  };
  m.fine(() => {
    for (const [text, u, z] of [['1382', 0.85, 1.12], ['1846', 1.3, 0.76], ['1966', 1.75, 0.4]] as const) {
      const unit = 0.23 / 6;
      [...text].forEach((sign, k) => {
        const line = digits[sign]!;
        for (let i = 0; i + 1 < line.length; i++) m.limb(face.point(u + (k - 1.5) * 0.2 + (line[i]![0] - 2) * unit * 0.8, z + line[i]![1] * unit, 0.02), face.point(u + (k - 1.5) * 0.2 + (line[i + 1]![0] - 2) * unit * 0.8, z + line[i + 1]![1] * unit, 0.02), 0.014, 0.014, gold, 4);
      });
    }
  });
}
