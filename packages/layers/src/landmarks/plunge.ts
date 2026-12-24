import { facing, type Landmark } from './landmark';
import { plungeClockTower, plungePalace, plungeStables } from './plunge-palace';
import { plungeBellTower, plungeChapel, plungeChurch } from './plunge-churches';
import { CORNICE, circle, GLASS, profile, rectangle, shaded, skin, type Model, type Point, type Point3, type Skin } from './model';
import { block, BRONZE, DARK_GRANITE, DARK_METAL, floor, GRANITE, GRASS, PAVING, robed, steps } from './parts';

/** Any fixed scatter from 0 to 1 will do. */
const pick = (i: number, n: number): number => Math.abs(Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1;

/** An angel with raised wings who holds up a wreath, facing -y. */
function victory(m: Model, x: number, y: number, z: number, height: number, look: Skin): void {
  const h = height;
  m.sculpt(h / 34, h / 70, () => {
    robed(m, x, y, z, h, look);
    // Folds of her dress, blown to one side.
    for (const [dx, lean] of [[-0.08, 0.02], [-0.02, 0], [0.05, -0.03], [0.1, -0.02]] as const) m.limb([x + dx * h * 0.8, y - 0.1 * h, z + 0.5 * h], [x + (dx + lean) * h * 1.4, y - 0.15 * h, z + 0.02 * h], 0.03 * h, 0.045 * h, look);
    m.limb([x + 0.13 * h, y, z + 0.78 * h], [x + 0.2 * h, y - 0.05 * h, z + 0.98 * h], 0.035 * h, 0.028 * h, look);
    m.limb([x + 0.2 * h, y - 0.05 * h, z + 0.98 * h], [x + 0.06 * h, y - 0.08 * h, z + 1.12 * h], 0.028 * h, 0.022 * h, look);
  });
  // Feathers in three rows on each wing.
  for (const s of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 7; k++) {
        const t = k / 6;
        const root: Point3 = [x + s * (0.1 + 0.2 * t) * h, y + 0.07 * h, z + (0.72 + 0.32 * t) * h];
        const length = (0.5 - 0.13 * row) * (0.75 + 0.5 * t) * h;
        const tip: Point3 = [root[0] + s * length * (0.28 + 0.2 * t), y + (0.09 - row * 0.018) * h, root[2] - length * (0.95 - 0.35 * t)];
        const w = 0.036 * h;
        const side: Point3[] = [[root[0] - w, root[1] - row * 0.012 * h, root[2]], [root[0] + w, root[1] - row * 0.012 * h, root[2]], tip];
        m.triangle(side[0]!, side[2]!, side[1]!, look);
        m.triangle(side[0]!, side[1]!, side[2]!, look);
      }
    }
    m.limb([x + s * 0.09 * h, y + 0.07 * h, z + 0.74 * h], [x + s * 0.31 * h, y + 0.08 * h, z + 1.05 * h], 0.03 * h, 0.016 * h, look, 8);
  }
  // The wreath.
  const [cx, cz, r] = [x + 0.03 * h, z + 1.21 * h, 0.075 * h];
  for (let k = 0; k < 14; k++) {
    const [a, b] = [(k / 14) * 2 * Math.PI, ((k + 1) / 14) * 2 * Math.PI];
    m.limb([cx + r * Math.cos(a), y - 0.08 * h, cz + r * Math.sin(a)], [cx + r * Math.cos(b), y - 0.08 * h, cz + r * Math.sin(b)], 0.022 * h, 0.022 * h, look, 6);
  }
}

function freedom(m: Model): void {
  // Its shadow says that it is 15 m tall. The 18 m that are published are those of the first monument.
  m.size = 0.835;
  const white = skin(0xb9b6ad, 'concrete');
  const letters = skin(0x4a4744);
  steps(m, 0, 0, 7.6, 7.6, 4, 0.2, 0.5, white);
  const from = 0.8;
  // Every storey is narrower than the last, and ribs on its sides step up as well.
  const storeys = [[2, from, 6.2], [1.5, 6.2, 8.6], [1.2, 8.6, 11], [0.86, 11, 13.1], [0.57, 13.1, 14.9], [0.4, 14.9, 16.3], [0.25, 16.3, 17.2], [0.12, 17.2, 18]] as const;
  for (const [half, low, high] of storeys) m.box(-half, -half, half, half, low, high, white);
  m.solid(rectangle(-2, -2, 2, 2), 6.2);
  for (const face of m.faces(rectangle(-2, -2, 2, 2))) {
    for (const [u0, u1, top] of [[0, 0.42, 5.8], [0.42, 0.78, 5.2], [3.22, 3.58, 5.2], [3.58, 4, 5.8], [1.62, 2.38, 5.9], [1.3, 1.62, 5.2], [2.38, 2.7, 5.2]] as const) face.block(u0, from, u1, top, 0.22, white);
    face.block(0, from, 4, 2.7, 0.22, white);
    face.block(0.42, 2.7, 3.58, 3, 0.22, white);
  }
  for (const face of m.faces(rectangle(-1.5, -1.5, 1.5, 1.5))) face.block(0.75, 6.2, 2.25, 8.1, 0.22, white);
  // 1918-1928, in raised numbers.
  const front = m.faces(rectangle(-2, -2, 2, 2))[0]!;
  const digits: Record<string, readonly Point[]> = {
    1: [[1, 5], [2.4, 6], [2.4, 0]],
    2: [[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [0, 0], [4, 0]],
    8: [[1, 3.1], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3.1], [1, 3.1], [0, 2.2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.2], [3, 3.1]],
    9: [[4, 3.6], [3, 2.8], [1, 2.8], [0, 3.8], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1.4], [3, 0], [1, 0]],
    '-': [[0.5, 3], [3.5, 3]],
  };
  m.fine(() => {
    const unit = 0.6 / 6;
    [...'1918-1928'].forEach((sign, k) => {
      const line = digits[sign]!;
      const u = 2 + (k - 4) * 0.4 - 2 * unit * 0.72;
      for (let i = 0; i + 1 < line.length; i++) m.limb(front.point(u + line[i]![0] * unit * 0.72, 1.6 + line[i]![1] * unit, 0.25), front.point(u + line[i + 1]![0] * unit * 0.72, 1.6 + line[i + 1]![1] * unit, 0.25), 0.03, 0.03, letters, 4);
    });
  });
  // The bronze figure stands on a small ledge high up on the front.
  m.lathe(0, -1.75, [[0.1, 5.75], [0.42, 6.2], [0.42, 6.35]], BRONZE, { sides: 12 });
  m.box(-0.36, -2.1, 0.36, -1.5, 6.35, 6.5, BRONZE);
  victory(m, 0, -1.8, 6.5, 3.5, BRONZE);
  // Low stepped posts stand on the corners of a square platform, in a round of paving.
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    block(m, s * 4.6, t * 4.6, 0.85, 0.85, 0, 1.75, white);
    block(m, s * 4.6, t * 4.6, 0.6, 0.6, 1.75, 2.2, white, false);
  }
  m.walls(rectangle(-5.1, -5.1, 5.1, 5.1), 0, 0.12, shaded(white, 1.1), { stands: false });
  floor(m, 0, 0, 7.4, 0.05, PAVING);
}

function ciurlionis(m: Model): void {
  // The ring round it is 5.4 m from its middle in the aerial photo.
  m.size = 0.74;
  // As tall as its shadow says.
  m.stretch(0.86, () => gate(m));
}

function gate(m: Model): void {
  const black = skin(0x26272a, 'rough');
  const polished = skin(0x3b3d42);
  const cobbles = skin(0x74716c, 'cobbles');
  // A dome of cobbles, with a ring of water round it.
  const [radius, high] = [6.3, 0.95];
  const dome = (r: number) => high * Math.cos((Math.min(1, r / radius) * Math.PI) / 2) ** 0.9;
  m.lathe(0, 0, [[7.25, -0.3], [7.25, 0.14], [6.85, 0.14], [6.85, -0.1]], skin(0x7d7973, 'concrete'), { sides: 48 });
  m.lathe(0, 0, [[6.85, -0.02], [6.2, -0.02]], GLASS, { sides: 48 });
  m.lathe(0, 0, [1, 0.94, 0.85, 0.72, 0.55, 0.36, 0.18, 0.001].map((r) => [r * radius, r === 1 ? -0.05 : dome(r * radius)] as const), cobbles, { sides: 48, roof: false });
  // A channel leads from the gate down to the ring.
  for (let k = 0; k < 9; k++) {
    const [a, b] = [1.2 + k * 0.6, 1.2 + (k + 1) * 0.6];
    const z = [dome(a) + 0.05, dome(b) + 0.05] as const;
    for (const x of [-0.34, 0.22]) m.quad([x, -a, z[0]], [x, -b, z[1]], [x + 0.12, -b, z[1]], [x + 0.12, -a, z[0]], black);
    m.quad([-0.22, -a, z[0] - 0.035], [-0.22, -b, z[1] - 0.035], [0.22, -b, z[1] - 0.035], [0.22, -a, z[0] - 0.035], GLASS);
  }
  // The gate: wide at the foot, narrow at the top, with a deep hollow in front and a window through it.
  const foot = high - 0.1;
  m.solid(rectangle(-1.55, -1.1, 1.55, 1.1), foot + 4.4);
  m.box(-1.6, -1.15, 1.6, 1.15, 0, foot + 0.55, black);
  const at = (t: number) => ({ w: 1.42 - 0.42 * t, d: 0.95 - 0.3 * t, z: foot + 0.55 + t * 3.3 });
  const slab = (x0: (w: number) => number, x1: (w: number) => number, t0: number, t1: number, deep = 1) => {
    const [a, b] = [at(t0), at(t1)];
    const ring = (o: typeof a) => rectangle(x0(o.w), -o.d * deep, x1(o.w), o.d);
    m.loft(ring(a), a.z, ring(b), b.z, black, { stands: false });
  };
  for (const s of [-1, 1]) slab((w) => (s < 0 ? -w : 0.4), (w) => (s < 0 ? -0.4 : w), 0, 1);
  slab(() => -0.41, () => 0.41, 0, 0.52, 0.45);
  slab((w) => -w, (w) => w, 0.86, 1);
  // Its crown has many points, and signs are cut into its sides.
  const top = at(1);
  m.loft(rectangle(-top.w, -top.d, top.w, top.d), top.z, rectangle(-top.w - 0.16, -top.d - 0.14, top.w + 0.16, top.d + 0.14), top.z + 0.42, black, { stands: false });
  const [w, d] = [top.w + 0.16, top.d + 0.14];
  for (const face of m.faces(rectangle(-w, -d, w, d))) {
    face.row(Math.round(face.width / 0.33), (u) => {
      const h = 0.33 + 0.12 * pick(Math.round(u * 10), 3);
      face.slab([[u - 0.165, top.z + 0.4], [u + 0.165, top.z + 0.4], [u + 0.02, top.z + 0.42 + h]], 0, black, -0.14);
    });
  }
  m.fine(() => {
    for (const s of [-1, 1]) {
      const [face] = m.faces(s > 0 ? [[1.3, -0.8], [1.3, 0.8]] : [[-1.3, 0.8], [-1.3, -0.8]]);
      face!.slab(circle(0.8, 3.2, 0.24, 20), 0.06, polished, -0.1).slab(circle(0.8, 2.3, 0.15, 16), 0.12, polished, -0.1);
    }
    const [front] = m.faces([[-1.6, -1.15], [1.6, -1.15]]);
    front!.block(2.2, foot + 0.12, 3, foot + 0.42, 0.02, polished);
  });
}

function oak(m: Model): void {
  const bark = skin(0x6a6050, 'rough');
  const moss = skin(0x6d7440, 'rough');
  const greens = [skin(0x4f6b2c, 'leaves'), skin(0x5c7a33, 'leaves'), skin(0x6b8a3c, 'leaves')];
  // The trunk is 4.9 m round. It spreads into roots below, and splits into heavy limbs at 4 m.
  m.solid(circle(0, 0, 0.85, 12), 5);
  const limbs: { to: Point3; mid: Point3; thick: number }[] = [
    { mid: [-2.6, 0.4, 7], to: [-7.6, 1.6, 12.5], thick: 0.46 },
    { mid: [1, 0.8, 8.6], to: [2.2, 2, 18], thick: 0.5 },
    { mid: [2.4, -1.2, 7], to: [7, -3.2, 12.8], thick: 0.44 },
    { mid: [-0.9, 1.8, 8.4], to: [-2.6, 5.6, 16.5], thick: 0.4 },
    { mid: [-0.8, -1.8, 7.8], to: [-2.2, -6, 15.5], thick: 0.4 },
    { mid: [2.9, 1.9, 6.2], to: [7.4, 5.2, 10.5], thick: 0.34 },
    { mid: [-3.1, -1.2, 5.6], to: [-7.8, -4, 8.6], thick: 0.32 },
    { mid: [0, 0, 9], to: [-0.6, -0.4, 21], thick: 0.42 },
  ];
  m.sculpt(0.17, 0.22, () => {
    m.lathe(0, 0, [[1.05, -0.4], [0.92, 0.5], [0.76, 1.5], [0.74, 2.8], [0.9, 3.9], [0.7, 4.8]], bark);
    for (let k = 0; k < 7; k++) {
      const angle = (k / 7) * 2 * Math.PI + 0.3;
      const reach = 1.35 + pick(k, 1) * 0.6;
      m.limb([0.62 * Math.cos(angle), 0.62 * Math.sin(angle), 1.1], [reach * Math.cos(angle), reach * Math.sin(angle), -0.2], 0.26, 0.2, bark);
    }
    for (let k = 0; k < 6; k++) m.ball(0.8 * Math.cos(k * 2.1), 0.8 * Math.sin(k * 2.1), 1.2 + pick(k, 2) * 2.8, 0.22, 0.22, 0.3, bark);
    for (const { mid, thick } of limbs) {
      const near: Point3 = [mid[0] * 0.35, mid[1] * 0.35, 4.1];
      m.limb([0, 0, 3.4], near, 0.6, thick * 1.25, bark);
      m.limb(near, mid, thick * 1.25, thick, mid[2] > 7.5 ? moss : bark);
    }
  });
  const tips: Point3[] = [];
  limbs.forEach(({ mid, to, thick }, i) => {
    // Each limb goes on with a bend, and divides three times.
    const bend: Point3 = [(mid[0] + to[0]) / 2 + pick(i, 4) - 0.5, (mid[1] + to[1]) / 2 + pick(i, 5) - 0.5, (mid[2] + to[2]) / 2 + 0.5];
    m.limb(mid, bend, thick, thick * 0.72, bark);
    m.limb(bend, to, thick * 0.72, thick * 0.4, bark);
    tips.push(to);
    for (let k = 0; k < 4; k++) {
      const t = 0.25 + k * 0.22;
      const start: Point3 = [bend[0] + (to[0] - bend[0]) * t, bend[1] + (to[1] - bend[1]) * t, bend[2] + (to[2] - bend[2]) * t];
      const angle = pick(i * 7 + k, 6) * 2 * Math.PI;
      const end: Point3 = [start[0] + 3 * Math.cos(angle), start[1] + 3 * Math.sin(angle), start[2] + 1 + pick(i * 7 + k, 7) * 2.2];
      m.fine(() => m.limb(start, end, thick * 0.32, 0.05, bark, 6));
      tips.push(end);
    }
  });
  // Leaves in loose clouds round the ends of the branches, the highest at 26 m.
  const clouds: [number, number, number, number][] = tips.map(([x, y, z], i) => [x, y, z + 0.6, 2.1 + pick(i, 8) * 1.1]);
  clouds.push([-0.4, 0, 23, 3], [1.8, 1.6, 21, 3], [-2.6, -1, 20.5, 2.9]);
  // More between them, so that they join into one crown of 25 m across.
  for (let i = 0; i < 26; i++) {
    const [angle, t] = [i * 2.4, Math.sqrt((i + 0.5) / 26)];
    clouds.push([Math.cos(angle) * t * 10.2, Math.sin(angle) * t * 10.2, 21.5 - 9.5 * t * t + (pick(i, 14) - 0.5) * 2, 2.2 + pick(i, 15) * 0.9]);
  }
  clouds.forEach(([x, y, z, r], i) => {
    const look = greens[i % 3]!;
    if (m.detail !== 'near') return m.ball(x, y, z, r * 1.06, r * 1.06, Math.min(r, 26 - z), look, { detail: 9 });
    m.ball(x, y, z, r * 0.72, r * 0.72, r * 0.62, shaded(look, 0.62), { detail: 9 });
    for (let k = 0; k < 170; k++) {
      const [u, turn, spin] = [pick(i * 991 + k, 9) * 2 - 1, pick(i * 991 + k, 10) * 2 * Math.PI, pick(i * 991 + k, 11) * 2 * Math.PI];
      const flat = Math.sqrt(1 - u * u);
      const n: Point3 = [flat * Math.cos(turn), flat * Math.sin(turn), u];
      const out = r * (0.68 + 0.34 * pick(i * 991 + k, 12));
      const c: Point3 = [x + n[0] * out, y + n[1] * out, z + n[2] * out * 0.86];
      const size = 0.3 + 0.24 * pick(i * 991 + k, 13);
      // Any two directions across n.
      const e: Point3 = flat > 0.1 ? [-n[1] / flat, n[0] / flat, 0] : [1, 0, 0];
      const f: Point3 = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]];
      const corner = (angle: number, lift: number): Point3 => [0, 1, 2].map((a) => c[a]! + size * (Math.cos(angle) * e[a]! + Math.sin(angle) * f[a]! + lift * n[a]!)) as unknown as Point3;
      const [p, q, s] = [corner(spin, 0.35), corner(spin + 2.1, -0.2), corner(spin + 4.2, -0.1)];
      m.triangle(p, q, s, look, { normals: [n, n, n] });
      m.triangle(p, s, q, look, { normals: [n, n, n] });
    }
  });
}

function lourdes(m: Model): void {
  const rock = skin(0x7f7a70, 'rough');
  const brown = skin(0x86705f, 'rough');
  const moss = skin(0x5b6a2c, 'leaves');
  const iron = skin(0x343230);
  const [half, spring] = [1.75, 2];
  // What can be walked into: the two sides and the back of the hollow.
  m.solid([[-6.5, -1.9], [-3.4, -0.7], [-half, -0.4], [-half, 1.7], [half, 1.7], [half, -0.4], [3.4, -0.7], [6.5, -1.9], [6.7, 0], [3.4, 3.2], [-3.4, 3.2], [-6.7, 0]], 2.4);
  const stone = (x: number, y: number, z: number, size: number, i: number, look?: Skin) => m.ball(x, y, z, size * (0.85 + 0.5 * pick(i, 1)), size * (0.8 + 0.3 * pick(i, 2)), size * (0.65 + 0.3 * pick(i, 3)), look ?? (pick(i, 4) > 0.62 ? moss : pick(i, 5) > 0.5 ? brown : rock), { detail: 7, turn: pick(i, 6) * 180, lean: (pick(i, 7) - 0.5) * 50 });
  m.sculpt(0.16, 0.05, () => {
    // Stones in a half circle point to the middle of the arch.
    for (let k = 0; k <= 16; k++) {
      const angle = (k / 16) * Math.PI;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const [r0, r1] = [half, half + 0.62 + 0.25 * pick(k, 8)];
      m.limb([c * r0, -0.35 + 0.15 * pick(k, 9), spring + s * r0], [c * r1, -0.3, spring + s * r1], 0.14, 0.2, pick(k, 10) > 0.5 ? brown : rock);
    }
    // Smaller stones fill the gaps behind them.
    for (let k = 0; k <= 26; k++) {
      const angle = (k / 26) * Math.PI;
      const r = half + 0.42;
      m.ball(Math.cos(angle) * r, 0.05, spring + Math.sin(angle) * r, 0.36, 0.34, 0.36, k % 3 ? rock : brown, { detail: 7 });
      m.ball(Math.cos(angle) * (r + 0.4), 0.3, spring + Math.sin(angle) * (r + 0.35), 0.42, 0.4, 0.42, k % 4 ? moss : rock, { detail: 7 });
    }
    for (const s of [-1, 1]) for (let row = 0; row < 5; row++) for (let k = 0; k < 2; k++) stone(s * (half + 0.3 + k * 0.6), -0.35, 0.2 + row * 0.45, 0.36, 40 + row * 4 + k + (s + 1) * 30, pick(row * 3 + k, 11) > 0.5 ? brown : rock);
    // A bank of mossy boulders over it and beside it.
    for (let i = 0; i < 120; i++) {
      const x = (pick(i, 12) * 2 - 1) * 5.2;
      const y = 0.1 + pick(i, 13) * 2.6;
      const top = 4.75 - Math.max(0, Math.abs(x) - 1.6) * 0.95 - y * 0.1;
      if (Math.abs(x) < half + 0.75 && top > 0) stone(x, y * 0.9 + 0.2, top - 0.15, 0.5, i, pick(i, 14) > 0.35 ? moss : undefined);
      else if (top > 0.2) stone(x, y, top * (0.35 + 0.65 * pick(i, 15)), 0.52, i, pick(i, 14) > 0.4 ? moss : undefined);
    }
  });
  // The inside of the hollow, rough and dark.
  const line = Array.from({ length: 13 }, (_, k): Point => [half * Math.cos((k / 12) * Math.PI), spring + half * Math.sin((k / 12) * Math.PI)]);
  const inside: Point[] = [[half, 0], ...line, [-half, 0]];
  for (let i = 0; i + 1 < inside.length; i++) m.quad([inside[i + 1]![0], -0.3, inside[i + 1]![1]], [inside[i]![0], -0.3, inside[i]![1]], [inside[i]![0], 1.5, inside[i]![1]], [inside[i + 1]![0], 1.5, inside[i + 1]![1]], skin(0x5a4c40, 'boulders'));
  for (let i = 1; i + 1 < inside.length; i++) m.triangle([inside[0]![0], 1.45, inside[0]![1]], [inside[i]![0], 1.45, inside[i]![1]], [inside[i + 1]![0], 1.45, inside[i + 1]![1]], skin(0x584d44, 'boulders'));
  // Dry walls go down along the path on both sides.
  const wall = skin(0x847d72, 'boulders');
  for (const s of [-1, 1]) {
    const path: Point[] = [[2.7, -0.55], [3.8, -0.95], [5.2, -1.9], [6.3, -3.2]];
    for (let k = 0; k + 1 < path.length; k++) {
      const [a, b] = [path[k]!, path[k + 1]!];
      const high = 1.15 - k * 0.18;
      const ring: Point[] = [[s * a[0], a[1]], [s * b[0], b[1]], [s * (b[0] + 0.4), b[1] + 0.35], [s * (a[0] + 0.3), a[1] + 0.45]];
      m.walls(s > 0 ? ring : [...ring].reverse(), 0, high, wall, { cap: moss });
    }
    for (let k = 0; k < 12; k++) stone(s * (2.8 + k * 0.32), -0.45 - Math.max(0, k - 3) * 0.27, 1.12 - k * 0.045, 0.24, 300 + k + s * 20, moss);
  }
  // Mary in white with a blue sash, on a shelf with flowers.
  block(m, 0, 0.75, 1.3, 0.8, 0, 0.75, rock, false);
  const white = skin(0xeceae4);
  m.sculpt(0.045, 0.02, () => {
    robed(m, 0, 0.75, 0.75, 1.5, white, { arms: 'folded', head: skin(0xe2c8b5), hood: true });
    m.limb([-0.03, 0.55, 1.65], [-0.08, 0.5, 0.95], 0.045, 0.05, skin(0x4f9cc6));
    for (const s of [-1, 1]) m.limb([s * 0.12, 0.72, 2.15], [s * 0.2, 0.68, 0.95], 0.07, 0.09, white);
  });
  m.fine(() => {
    const petals = [0xd2574f, 0xe6e2da, 0xd98aa0, 0xe0b04c].map((colour) => skin(colour));
    for (let i = 0; i < 46; i++) m.ball((pick(i, 16) * 2 - 1) * 1.1, 0.25 + pick(i, 17) * 0.5, 0.2 + pick(i, 18) * 0.6, 0.06, 0.06, 0.05, i % 3 ? petals[i % 4]! : skin(0x3f6b33), { detail: 5 });
    // An iron gate with scrolls on top.
    const [y, low, high] = [-0.55, 0.32, 2];
    for (let k = 0; k <= 20; k++) {
      const x = -1.6 + k * 0.16;
      const open = Math.abs(x) < 0.45 ? 0.5 : 0;
      m.limb([x, y, low], [x, y, high + open * Math.cos((x / 0.45) * 1.5)], k % 10 ? 0.011 : 0.024, k % 10 ? 0.011 : 0.024, iron, 5);
    }
    for (const z of [low + 0.06, 1.05, high]) m.limb([-1.6, y, z], [1.6, y, z], 0.018, 0.018, iron, 5);
    for (const s of [-1, 1]) {
      for (const [cx, cz, r] of [[0.5, 2.28, 0.26], [0.95, 2.2, 0.18], [1.3, 2.12, 0.11], [0.24, 2.72, 0.16]] as const) {
        for (let k = 0; k < 11; k++) {
          const [a, b] = [k * 0.5, (k + 1) * 0.5];
          const [ra, rb] = [r * (1 - k / 16), r * (1 - (k + 1) / 16)];
          m.limb([s * (cx + ra * Math.cos(a)), y, cz + ra * Math.sin(a)], [s * (cx + rb * Math.cos(b)), y, cz + rb * Math.sin(b)], 0.012, 0.012, iron, 4);
        }
      }
    }
    m.limb([0, y, 2.5], [0, y, 3.1], 0.014, 0.014, iron, 4);
  });
  for (let i = 0; i < 2; i++) m.box(-2.3 - i * 0.35, -1.25 - i * 0.55, 2.3 + i * 0.35, -0.3, -1, 0.3 - i * 0.15, skin(0x8d877e, 'concrete'));
  m.flat([[-2.6, -1.2], [-6, -4], [-4.5, -7], [4.5, -7], [6, -4], [2.6, -1.2]], 0.04, PAVING);
  // A green bench, and a green stand for prayer books.
  const green = skin(0x1f9468, 'boards');
  for (const [x, y, turn] of [[-4.3, -3.9, 62], [4.3, -4.2, -62]] as const) {
    m.at(x, y, turn, () => {
      for (const d of [-0.16, 0, 0.16]) m.box(-1.1, d - 0.07, 1.1, d + 0.07, 0.42, 0.46, green);
      for (const dx of [-0.8, 0.8]) m.box(dx - 0.05, -0.18, dx + 0.05, 0.18, 0, 0.42, DARK_METAL);
    });
  }
  m.box(-0.55, -2.35, 0.55, -2.05, 0.95, 1, green);
  m.box(-0.55, -2.75, 0.55, -2.5, 0.25, 0.3, green);
  for (const x of [-0.5, 0.5]) for (const [y0, y1] of [[-2.6, -2.1], [-2.3, -2.3]] as const) m.limb([x, y0, 0.05], [x, y1, 0.95], 0.02, 0.02, DARK_METAL, 5);
}

function florian(m: Model): void {
  const [cloak, armour, gold] = [skin(0x9c2f2a), skin(0x9fa58f), skin(0xb98d3c, 'gold')];
  const white = skin(0xe6e4dc, 'plaster');
  const face = skin(0xd3a98a);
  m.walls(circle(0, 0, 2.6, 8, 22.5), 0, 0.12, skin(0x9a5340, 'brick'), { cap: skin(0x5d5644, 'rough'), stands: false });
  block(m, 0, 0, 1.9, 1.9, 0, 0.75, skin(0x8b7f70, 'rough'));
  // A white column, slightly thinner at the top.
  m.box(-0.68, -0.68, 0.68, 0.68, 0.75, 1, white);
  m.moulding(rectangle(-0.62, -0.62, 0.62, 0.62), [[0, 1], [0, 1.2], [0.1, 1.25], [0.1, 1.38], [-0.1, 1.42]], white);
  m.lathe(0, 0, [[0.52, 1.4], [0.55, 1.5], [0.46, 1.62], [0.45, 3], [0.41, 6.1], [0.45, 6.14], [0.45, 6.24], [0.41, 6.28], [0.41, 6.45], [0.56, 6.65], [0.56, 6.75]], white, { sides: 28 });
  m.solid(rectangle(-0.62, -0.62, 0.62, 0.62), 6.75);
  m.lathe(0, 0, [[0.6, 6.75], [0.6, 6.85], [0.01, 6.86]], skin(0x3a3532), { sides: 24 });
  // He pours water on a small burning house at his feet.
  const house = skin(0x8d3f34);
  m.box(-0.42, -0.44, -0.04, -0.14, 6.85, 7.12, house);
  m.gable(-0.42, -0.44, -0.04, -0.14, 7.12, 7.26, skin(0x5c3a30), { along: 'x', ends: house, over: 0.03 });
  m.fine(() => {
    for (const x of [-0.33, -0.13]) m.box(x - 0.045, -0.452, x + 0.045, -0.44, 6.93, 7.05, skin(0xe8e2d2));
    // Flames come out of its roof.
    for (const x of [-0.32, -0.2, -0.12]) m.lathe(x, -0.29, [[0.05, 7.16], [0.035, 7.26], [0.001, 7.4]], skin(0xd9822b), { sides: 6 });
  });
  m.sculpt(0.045, 0.02, () => {
    const z = 6.86;
    for (const s of [-1, 1]) {
      m.limb([s * 0.12, 0.12, z + 0.05], [s * 0.12, 0.1, z + 0.45], 0.08, 0.08, skin(0x5a4030));
      m.limb([s * 0.12, 0.1, z + 0.45], [s * 0.1, 0.08, z + 0.85], 0.09, 0.12, armour);
    }
    // A skirt of leather strips, armour, and a red cloak on his back.
    m.lathe(0, 0.08, [[0.27, z + 0.62], [0.22, z + 0.95]], cloak);
    m.lathe(0, 0.08, [[0.2, z + 0.92], [0.25, z + 1.2], [0.23, z + 1.38], [0.09, z + 1.48]], armour);
    m.limb([-0.18, 0.26, z + 1.4], [-0.22, 0.34, z + 0.2], 0.09, 0.16, cloak);
    m.limb([0.18, 0.26, z + 1.4], [0.16, 0.34, z + 0.2], 0.09, 0.16, cloak);
    m.limb([-0.25, 0.05, z + 1.36], [0.25, 0.05, z + 1.36], 0.1, 0.1, cloak);
    m.ball(0, 0.04, z + 1.64, 0.105, 0.115, 0.14, face);
    m.lathe(0, 0.06, [[0.13, z + 1.68], [0.135, z + 1.78], [0.02, z + 1.88]], gold);
    m.limb([0, -0.04, z + 1.86], [0, 0.22, z + 1.72], 0.04, 0.05, skin(0xe9e4d4));
    m.limb([0.26, 0.05, z + 1.34], [0.36, -0.06, z + 1.08], 0.07, 0.06, armour);
    m.limb([0.36, -0.06, z + 1.08], [0.52, -0.24, z + 1.12], 0.055, 0.045, face);
    m.limb([-0.26, 0.05, z + 1.34], [-0.34, -0.1, z + 1.06], 0.07, 0.06, armour);
    m.limb([-0.34, -0.1, z + 1.06], [-0.2, -0.3, z + 0.95], 0.055, 0.045, face);
    m.lathe(-0.16, -0.34, [[0.07, z + 0.84], [0.1, z + 1.02]], skin(0x6d4a30));
  });
  // His spear with a red flag.
  m.limb([0.42, -0.2, 7.3], [0.78, -0.3, 9.05], 0.018, 0.014, gold, 6);
  const [a, b, c, d]: [Point3, Point3, Point3, Point3] = [[0.7, -0.28, 8.62], [1.12, -0.3, 8.6], [1.16, -0.32, 8.86], [0.75, -0.29, 8.9]];
  m.quad(a, b, c, d, cloak);
  m.quad(d, c, b, a, cloak);
}

function deported(m: Model): void {
  // As tall as its shadow says.
  m.size = 0.78;
  const stone = skin(0x6d6458, 'rough');
  block(m, 0, 0, 2.1, 1.6, 0, 0.35, GRANITE);
  m.solid(circle(0, 0.05, 0.75, 10), 2.6);
  // One boulder, cut only as far as it takes to see somebody on their knees under a heavy cloak.
  m.sculpt(0.07, 0.16, () => {
    m.limb([0, 0.3, 0.45], [0, 0.18, 1.7], 0.62, 0.42, stone);
    m.limb([0, 0.18, 1.7], [0, -0.08, 2.5], 0.4, 0.23, stone);
    m.ball(0, -0.12, 2.55, 0.25, 0.27, 0.32, stone);
    m.limb([-0.26, -0.35, 0.55], [0.26, -0.35, 0.55], 0.3, 0.3, stone);
    m.ball(0, -0.42, 0.95, 0.42, 0.3, 0.32, stone);
    for (const s of [-1, 1]) m.limb([s * 0.34, 0, 1.75], [s * 0.08, -0.46, 1.5], 0.15, 0.1, stone);
    m.limb([0, -0.46, 1.42], [0, -0.44, 1.75], 0.09, 0.07, stone);
  });
  m.fine(() => m.ball(0, -0.31, 2.52, 0.13, 0.07, 0.18, shaded(stone, 1.2), { detail: 12 }));
  m.box(-0.62, -0.82, 0.62, -0.8, 0.08, 0.28, DARK_GRANITE);
}

function kausenai(m: Model): void {
  const concrete = skin(0xa7a59f, 'concrete');
  const brick = skin(0x9f5a44, 'brick');
  const oakWood = skin(0x6d543c, 'rough');
  m.box(-7.6, -1.1, 7.6, 1.1, -1, 0.45, concrete);
  // A brick wall with empty windows, like what is left of a house.
  const piers = [-7, -4.2, -1.4, 1.4, 4.2, 7];
  m.solid(rectangle(-7, -0.3, 7, 0.3), 3.6);
  piers.forEach((x, i) => {
    m.box(x - 0.55, -0.28, x + 0.55, 0.28, 0.4, 3, brick);
    if (i === piers.length - 1) return;
    m.box(x + 0.5, -0.28, x + 2.3, 0.28, 0.4, 1.25, brick);
    m.faces(rectangle(x + 0.5, -0.28, x + 2.3, 0.28))[0]!.block(0.3, 0.5, 1.5, 1.15, 0.05, DARK_GRANITE);
  });
  m.box(-7.55, -0.28, 7.55, 0.28, 2.75, 3.6, brick);
  m.moulding(rectangle(-7.55, -0.28, 7.55, 0.28), profile(CORNICE, 0.1, 3.4, 3.62), concrete);
  // Carved oak figures stand beside it.
  for (const [x, y, height, hood] of [[-9.6, -1.6, 2.6, true], [-11.2, -2.6, 2.3, false], [9.6, -1.6, 2.6, true], [11.3, -2.7, 2.4, false]] as const) {
    block(m, x, y, 0.8, 0.8, 0, 0.5, oakWood);
    m.sculpt(0.07, 0.05, () => robed(m, x, y, 0.5, height, oakWood, { arms: 'folded', hood }));
  }
  m.flat(rectangle(-6, -5, 6, -1.1), 0.05, GRASS);
}

const town = 'Plungė' as const;

export const PLUNGE: Landmark[] = [
  {
    id: 'plunge-palace',
    name: 'Oginski Palace',
    localName: 'Mykolo Oginskio rūmai',
    also: ['Samogitian Art Museum', 'Žemaičių dailės muziejus', 'manor'],
    town,
    site: { latitude: 55.918005, longitude: 21.844554 },
    placedBy: 'overture',
    axis: -82.4,
    front: 0,
    distance: 85,
    made: '1873–1879',
    maker: 'Karl Lorenz',
    about: 'The neo-Renaissance palace of Duke Mykolas Oginskis, now the Samogitian Art Museum. The composer Čiurlionis went to its orchestra school.',
    height: { metres: 16.6, mast: 3.9, from: 'photos', range: [15.5, 17] },
    measured: 'the heights of its storeys and roofs, from photos',
    guessed: 'the sides of the end blocks, and the poses of the statues',
    replaces: [{ latitude: 55.918005, longitude: 21.844554 }],
    build: plungePalace,
  },
  {
    id: 'plunge-clock-tower',
    name: 'Clock Tower and Orangery',
    localName: 'Laikrodinė-oranžerija',
    also: ['conservatory', 'Laikrodžio bokštas', 'library'],
    town,
    site: { latitude: 55.916254, longitude: 21.846806 },
    placedBy: 'overture',
    axis: 169,
    front: 90,
    distance: 70,
    made: '1846',
    about: 'A brick clock tower modelled on the Palazzo Vecchio in Florence, with a glass house for exotic plants beside it. It is now the public library.',
    height: { metres: 18, mast: 3, from: 'photos', range: [16.5, 19.5] },
    guessed: 'the glass roof, the cross wing at the far end and the time on the clock',
    replaces: [{ latitude: 55.916254, longitude: 21.846806 }, { latitude: 55.916127, longitude: 21.847332 }],
    build: plungeClockTower,
  },
  {
    id: 'plunge-stables',
    name: 'Palace Stables',
    localName: 'Dvaro žirgynas',
    town,
    site: { latitude: 55.919523, longitude: 21.844155 },
    placedBy: 'overture',
    axis: 8.7,
    front: -90,
    distance: 100,
    made: '1879',
    about: 'The brick stables of the Oginski palace. Their gables are edged with many small steps.',
    height: { metres: 15.7, mast: 1.6, from: 'photos', range: [14, 16] },
    guessed: 'the side to the yard',
    replaces: [{ latitude: 55.919523, longitude: 21.844155 }],
    build: plungeStables,
  },
  {
    id: 'plunge-church',
    name: "St John the Baptist's Church",
    localName: 'Šv. Jono Krikštytojo bažnyčia',
    town,
    site: { latitude: 55.913756, longitude: 21.838583 },
    placedBy: 'overture',
    axis: 167.4,
    front: 180,
    distance: 110,
    made: '1933',
    about: 'A large neo-Romanesque church of red brick, with two towers and a rose window.',
    height: { metres: 49, mast: 5.5, from: 'photos', range: [44, 54] },
    measured: 'the heights of its towers, gables and rose window, from photos',
    guessed: 'the back and the small windows',
    replaces: [{ latitude: 55.913756, longitude: 21.838583 }],
    build: plungeChurch,
  },
  {
    id: 'plunge-bell-tower',
    name: 'Bell Tower',
    localName: 'Bažnyčios varpinė',
    town,
    site: { latitude: 55.913277, longitude: 21.839574 },
    placedBy: 'overture',
    axis: -104.5,
    front: 90,
    distance: 50,
    made: '1850',
    about: 'The white bell tower beside the church, in three tiers. It is older than the church itself.',
    height: { metres: 28.4, mast: 1.8, from: 'shadow', range: [27, 30] },
    measured: 'the heights of its three tiers, from a photo',
    replaces: [{ latitude: 55.913277, longitude: 21.839574 }],
    build: plungeBellTower,
  },
  {
    id: 'plunge-chapel',
    name: "All Saints' Chapel",
    localName: 'Visų Šventųjų koplyčia',
    town,
    site: { latitude: 55.915509, longitude: 21.829357 },
    placedBy: 'overture',
    axis: -95.7,
    front: 0,
    distance: 50,
    made: '1858',
    about: 'A white chapel with a red roof, in the old cemetery.',
    height: { metres: 23.1, mast: 3.2, from: 'shadow', range: [21, 24] },
    guessed: 'the back',
    replaces: [{ latitude: 55.915509, longitude: 21.829357 }],
    build: plungeChapel,
  },
  {
    id: 'plunge-freedom',
    name: 'Freedom Monument',
    localName: 'Lietuvos nepriklausomybės paminklas',
    also: ['Laisvės paminklas', 'Independence Monument'],
    town,
    site: { latitude: 55.914798, longitude: 21.844466 },
    placedBy: 'openStreetMap',
    axis: facing(195),
    turned: 'seen',
    front: -90,
    distance: 40,
    made: '1931, rebuilt in 1992',
    maker: 'Kleinauskas, rebuilt by Vilimas Ketvirtis',
    about: 'A pale stepped column with a winged figure of bronze on its front, for ten years of independence from 1918 to 1928. It was destroyed under the Soviet occupation and built again.',
    height: { metres: 15, from: 'shadow', range: [14, 16] },
    guessed: 'the sides and the back',
    build: freedom,
  },
  {
    id: 'plunge-ciurlionis',
    name: 'Čiurlionis Monument',
    localName: 'Paminklas M. K. Čiurlioniui',
    also: ['Mikalojus Konstantinas Čiurlionis'],
    town,
    site: { latitude: 55.917854, longitude: 21.846943 },
    placedBy: 'visitTowns',
    axis: facing(234),
    turned: 'seen',
    front: -90,
    distance: 17,
    maker: 'Dalia Matulaitė',
    about: 'A gate of black granite with a crown, for the painter and composer Čiurlionis, who learned music here.',
    height: { metres: 3.5, from: 'shadow', range: [3, 4] },
    build: ciurlionis,
  },
  {
    id: 'plunge-oak',
    name: "Perkūnas' Oak",
    localName: 'Perkūno ąžuolas',
    also: ['Thunder Oak', 'Perkūnas Oak'],
    town,
    site: { latitude: 55.91759, longitude: 21.8437 },
    placedBy: 'visitTowns',
    axis: 0,
    turned: 'round',
    front: -90,
    distance: 55,
    about: 'An old oak in the palace park, named after the god of thunder.',
    height: { metres: 26, from: 'published', source: 'wikipedia', page: 'https://lt.wikipedia.org/wiki/Perk%C5%ABno_%C4%85%C5%BEuolas' },
    measured: 'how thick the trunk is and how wide the crown is, from Wikipedia',
    guessed: 'every branch and leaf',
    build: oak,
  },
  {
    id: 'plunge-lourdes',
    name: 'Lourdes Grotto',
    localName: 'Lurdo grota',
    also: ['Lurdas'],
    town,
    site: { latitude: 55.91434, longitude: 21.82573 },
    placedBy: 'visitTowns',
    axis: facing(180),
    front: -90,
    distance: 16,
    made: '1905–1906',
    about: 'A grotto of boulders with a statue of Mary, after the one at Lourdes in France.',
    guessed: 'how each stone lies',
    build: lourdes,
  },
  {
    id: 'plunge-florian',
    name: 'St Florian',
    localName: 'Šv. Florijonas',
    town,
    site: { latitude: 55.913192, longitude: 21.843639 },
    placedBy: 'openStreetMap',
    axis: facing(194),
    turned: 'seen',
    front: -90,
    distance: 17,
    made: '1894',
    about: 'The patron saint of firefighters, painted, on a white column.',
    height: { metres: 9, from: 'shadow', range: [8.5, 9.5] },
    build: florian,
  },
  {
    id: 'plunge-deported',
    name: 'Monument to the Deported',
    localName: 'Paminklas tremtiniams',
    town,
    site: { latitude: 55.9134124, longitude: 21.8391394 },
    placedBy: 'openStreetMap',
    axis: facing(140),
    front: -90,
    distance: 9,
    about: 'A praying figure in stone beside the church, for the people deported to Siberia.',
    height: { metres: 2.2, from: 'shadow', range: [1.9, 2.6] },
    guessed: 'most of its shape, which can only be seen small in photos',
    build: deported,
  },
  {
    id: 'plunge-kausenai',
    name: 'Kaušėnai Holocaust Memorial',
    localName: 'Kaušėnų memorialas',
    town,
    site: { latitude: 55.9206835, longitude: 21.7831051 },
    placedBy: 'openStreetMap',
    axis: facing(180),
    front: -90,
    distance: 32,
    maker: 'Jakovas Bunka',
    about: 'In July 1941 the Jews of Plungė were murdered here. The brick wall and the carved oak figures remember them.',
    guessed: 'most sizes and the figures',
    build: kausenai,
  },
];
