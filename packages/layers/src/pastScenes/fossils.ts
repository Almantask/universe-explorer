import { chance, hills, mix, rough, smooth } from './chance';

/** What is left of an animal in the rock. Shapes are flat, and 1 from the middle to the edge. */
type Kind = 'ammonite' | 'belemnite' | 'clam' | 'lamp' | 'stem' | 'star';

interface Shell {
  kind: Kind;
  u: number;
  v: number;
  /** Metres from the middle to the edge, how it is turned, and how far it stands out for its size. */
  size: number;
  turn: number;
  out: number;
}

const FULL = 2 * Math.PI;
/** How high a shell is at a place, for its size, and how pale it is there, or nothing outside of it. */
function shellAt(kind: Kind, x: number, y: number): readonly [high: number, tone: number] | undefined {
  const r = Math.hypot(x, y);
  if (r > 1.05) return undefined;
  if (kind === 'ammonite') {
    // A tube that winds around itself and gets wider, with ribs across.
    const turn = (Math.atan2(y, x) + FULL) % FULL;
    const wound = Math.log(1 / Math.max(r, 1e-4)) / Math.log(1.86) - turn / FULL;
    if (wound < 0) return undefined;
    if (r < 0.022) return [0.02, 0.4];
    const across = 2 * (wound % 1) - 1;
    const tube = Math.sqrt(Math.max(0, 1 - across * across));
    const along = turn + FULL * Math.floor(wound);
    // Every other rib splits in two on its way out.
    const lean = 0.5 * (1 - across) ** 2;
    const rib = Math.cos(22 * (along + 0.11 * lean));
    const split = Math.cos(44 * (along + 0.11 * lean));
    const ribs = mix(rib, split, smooth(-across, -0.1, 0.5));
    return [r * (0.4 * tube ** 0.75 + 0.045 * ribs * tube), 0.45 + 0.4 * tube + 0.22 * ribs * tube];
  }
  if (kind === 'belemnite') {
    // Like a bullet of stone.
    const thick = 0.13 * Math.min(1, Math.sqrt(Math.max(0, (1 - x) / 0.55))) * (x < -0.9 ? 0 : 1);
    if (Math.abs(y) >= thick) return undefined;
    const tube = Math.sqrt(1 - (y / thick) ** 2);
    return [0.14 * tube * (thick / 0.13), 0.35 + 0.35 * tube + 0.08 * Math.sin(40 * x)];
  }
  if (kind === 'clam' || kind === 'lamp') {
    // Both grow outwards from a hinge. A lamp shell has ribs from there, and a clam rings around it.
    const [dx, dy] = [x, (y + 0.72) / 1.6];
    const far = Math.hypot(dx * (kind === 'lamp' ? 0.86 : 1), dy);
    const turn = Math.atan2(dx, dy);
    const edge = 0.98 * Math.cos(0.62 * turn) ** 0.6 * (kind === 'clam' ? 1 + 0.12 * Math.sin(turn) : 1);
    if (Math.abs(turn) > 1.75 || !(far < edge)) return undefined;
    const share = far / edge;
    const dome = Math.sqrt(Math.max(0, 1 - (2 * share - 0.75) ** 2 / 1.5625)) * Math.sqrt(Math.max(0, 1 - (turn / 1.8) ** 2));
    const ribs = kind === 'lamp' ? Math.cos(26 * turn) * smooth(share, 0.1, 0.4) : 0.8 * Math.cos(46 * share ** 1.2);
    return [0.34 * dome + 0.028 * ribs * dome, 0.4 + 0.4 * dome + 0.2 * ribs];
  }
  if (kind === 'stem') {
    // The stalk of a sea lily: a stack of little wheels.
    const bend = 0.12 * Math.sin(2.2 * x);
    const wheel = Math.abs(((x * 11 + 40) % 1) - 0.5) * 2;
    const thick = 0.105 * (1 - 0.13 * wheel ** 6) * (Math.floor(x * 11 + 40) % 4 === 0 ? 1.16 : 1);
    const off = (y - bend) / thick;
    if (Math.abs(off) >= 1 || Math.abs(x) > 0.96) return undefined;
    const tube = Math.sqrt(1 - off * off);
    return [thick * tube, 0.5 + 0.4 * tube - 0.45 * wheel ** 5];
  }
  // One of those wheels, lying flat: five petals around a hole.
  if (r > 0.96) return undefined;
  const petal = Math.cos(5 * Math.atan2(y, x));
  const inner = smooth(r, 0.62 + 0.18 * petal, 0.5 + 0.18 * petal);
  return [r < 0.13 ? 0.02 : 0.2 * smooth(1 - r, 0, 0.12) - 0.07 * inner + 0.02 * Math.cos(60 * Math.atan2(y, x)) * smooth(r, 0.7, 0.9), r < 0.13 ? 0.1 : 0.75 - 0.35 * inner];
}

/** Corners in rows for a mesh, closer together in the middle, and what the light does there. */
export interface Close {
  across: number;
  up: number;
  /** Where each is, in metres. */
  places: Float32Array;
  normals: Float32Array;
  /** How much of it is shell, how pale, whether the Sun gets there, and how much of the sky it sees. */
  bits: Float32Array;
  /** How much snow is on it, from 0 to 1. If it is less than 0, that much of the piece itself is missing. */
  snow: Float32Array;
}

export interface SlabTask {
  kind: 'slab';
  /** Metres from side to side, and from the bottom to the top, and how many corners. */
  wide: number;
  high: number;
  across: number;
  up: number;
  /** How large everything on it is, where 1 is that of large ammonites. */
  scale: number;
  shells: 'sea' | 'summit';
  /** Where the Sun is: out from the wall, to the right as one looks along +x, and up. */
  sun: readonly [number, number, number];
}
export interface CragTask {
  kind: 'crag';
  /** Metres from the middle to each side, and corners from side to side. */
  reach: number;
  across: number;
  /** How high the ground is in even steps from corner to corner, row by row to the north, so many in each row. In metres above the top. */
  ground: Float32Array;
  steps: number;
  sun: readonly [number, number, number];
  /** Where the slab stands, and how far around there has to be room for it. */
  slab: readonly [x: number, y: number, room: number];
}

/** From -1 to 1, closer together in the middle: \`even\` is how much closer. */
const gathered = (at: number, even: number) => even * at + (1 - even) * at ** 5;

/** Light and shade on ground that is given by how high it is at each corner. */
function finished(us: Float32Array, vs: Float32Array, high: Float32Array, [sunU, sunV, sunUp]: readonly [number, number, number], near: number): { normals: Float32Array; sunny: Float32Array; open: Float32Array } {
  const [across, up] = [us.length, vs.length];
  const count = across * up;
  const [normals, sunny, open] = [new Float32Array(3 * count), new Float32Array(count), new Float32Array(count)];
  const indexOf = (all: Float32Array, value: number) => {
    let [low, top] = [0, all.length - 1];
    while (top - low > 1) {
      const half = (low + top) >> 1;
      if (all[half]! > value) top = half;
      else low = half;
    }
    return low + (value - all[low]!) / (all[top]! - all[low]!);
  };
  const highAt = (u: number, v: number) => {
    const [x, y] = [indexOf(us, u), indexOf(vs, v)];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const at = j * across + i;
    return (high[at]! * (1 - x + i) + high[at + 1]! * (x - i)) * (1 - y + j) + (high[at + across]! * (1 - x + i) + high[at + across + 1]! * (x - i)) * (y - j);
  };
  const flat = Math.hypot(sunU, sunV);
  for (let j = 0, at = 0; j < up; j++) {
    for (let i = 0; i < across; i++, at++) {
      const [w, e, s, n] = [Math.max(0, i - 1), Math.min(across - 1, i + 1), Math.max(0, j - 1), Math.min(up - 1, j + 1)];
      const [du, dv] = [(high[j * across + e]! - high[j * across + w]!) / (us[e]! - us[w]!), (high[n * across + i]! - high[s * across + i]!) / (vs[n]! - vs[s]!)];
      const long = Math.hypot(du, dv, 1);
      normals.set([-du / long, -dv / long, 1 / long], 3 * at);
      // Steps towards the Sun, each longer than the last.
      let lit = 1;
      for (let step = near; step < 90 * near; step *= 1.32) {
        const [u, v] = [us[i]! + (step * sunU) / flat, vs[j]! + (step * sunV) / flat];
        if (u <= us[0]! || u >= us[across - 1]! || v <= vs[0]! || v >= vs[up - 1]!) break;
        lit = Math.min(lit, 0.5 + (high[at]! + (step * sunUp) / flat - highAt(u, v)) / (0.16 * step + 0.3 * near));
        if (lit <= 0) break;
      }
      sunny[at] = Math.min(1, Math.max(0, lit));
      // How much higher it is around, close by and farther away.
      let less = 0;
      for (const step of [near, 3 * near, 9 * near]) {
        let sum = 0;
        for (let k = 0; k < 6; k++) {
          const [u, v] = [us[i]! + step * Math.cos(1.0472 * k + 0.3), vs[j]! + step * Math.sin(1.0472 * k + 0.3)];
          if (u <= us[0]! || u >= us[across - 1]! || v <= vs[0]! || v >= vs[up - 1]!) continue;
          sum += Math.min(1.4, Math.max(-0.35, (highAt(u, v) - high[at]!) / step));
        }
        less += sum / 18;
      }
      open[at] = Math.min(1.05, Math.max(0.12, 0.94 - 0.85 * less));
    }
  }
  return { normals, sunny, open };
}

/** A wall of rock with shells in it. It faces towards -x, with y to the left as one looks at it, and z up. */
export function slab({ wide, high, across, up, scale, shells: which, sun }: SlabTask): Close {
  const random = chance(which === 'sea' ? 91 : 1953);
  // The one at the top has broken along a layer, so there are fewer steps.
  const even = which === 'sea' ? 1 : 2.6;
  // Layers of uneven thickness, each broken into blocks of its own.
  const beds: { top: number; out: number; gap: number; shift: number }[] = [];
  for (let top = -high / 2 - scale; top < high / 2 + 2 * scale; ) {
    top += scale * (0.22 + 1.15 * random() ** 2) * even;
    beds.push({ top, out: scale * 0.42 * random(), gap: scale * (1.4 + 3.2 * random()) * even, shift: 9 * random() });
  }
  const shells: Shell[] = [];
  const add = (kind: Kind, u: number, v: number, size: number, turn = FULL * random(), out = 1) => shells.push({ kind, u: u * scale, v: v * scale, size: size * scale, turn, out });
  const kinds: Kind[] = which === 'sea' ? ['ammonite', 'ammonite', 'ammonite', 'belemnite', 'belemnite', 'clam', 'clam', 'lamp'] : ['stem', 'stem', 'star', 'star', 'lamp', 'lamp', 'clam', 'stem'];
  if (which === 'sea') {
    add('ammonite', 0, 0, 0.62, 2.1);
    add('ammonite', 1.32, -0.62, 0.3, 4.4);
    add('ammonite', -1.25, 0.72, 0.24, 0.6);
    add('belemnite', -0.95, -0.72, 0.36, 0.35);
    add('clam', 0.86, 0.72, 0.17, 0.4);
    add('ammonite', -2.35, -0.5, 0.42, 5.2);
  } else {
    add('stem', -0.2, 0.05, 1, 0.42);
    add('lamp', 1.05, -0.3, 0.42, 0.3);
    add('star', -0.95, 0.62, 0.22, 0.2);
    add('lamp', 0.55, 0.95, 0.34, -0.5);
    add('star', 0.18, -0.72, 0.2, 0.9);
    add('stem', -1.6, -0.62, 0.72, -0.6);
    add('clam', -0.55, -0.85, 0.27, 2.7);
  }
  for (let tries = 0; tries < 900 && shells.length < 74; tries++) {
    const [u, v] = [(random() - 0.5) * 11 * (0.35 + 0.65 * random()), (random() - 0.5) * 6.5 * (0.35 + 0.65 * random())];
    const kind = kinds[Math.floor(random() * kinds.length)]!;
    const size = (kind === 'ammonite' ? 0.08 + 0.26 * random() ** 2 : kind === 'belemnite' || kind === 'stem' ? 0.14 + 0.24 * random() : 0.05 + 0.13 * random()) * (which === 'sea' ? 1.15 : 1.75);
    if (shells.some((one) => Math.hypot(one.u / scale - u, one.v / scale - v) < one.size / scale + size + 0.03)) continue;
    add(kind, u, v, size, FULL * random(), 0.6 + 0.4 * random());
  }

  const wallAt = (u: number, v: number): number => {
    const bent = v + scale * 0.16 * (hills(u / (4 * scale) + 3, 0.5) - 0.5);
    const k = Math.max(1, beds.findIndex(({ top }) => top > bent));
    const [below, bed] = [beds[k - 1]!, beds[k]!];
    // Blocks between the joints stand out more or less.
    const along = u / bed.gap + bed.shift + 0.05 * (hills(v / (0.4 * scale), k) - 0.5);
    const own = hills(Math.floor(along) + 0.5, 7.7 * k) - 0.5;
    const joint = Math.min(along - Math.floor(along), 1 - along + Math.floor(along)) * bed.gap;
    const seam = Math.min(bent - below.top, bed.top - bent);
    const round = 1 - smooth(seam, -0.01 * scale, 0.075 * scale) * smooth(joint, 0, 0.06 * scale);
    const crack = Math.exp(-((joint / (0.018 * scale)) ** 2)) * (own > -0.12 ? 1 : 0.2) + Math.exp(-((seam / (0.02 * scale)) ** 2));
    return bed.out + scale * (0.34 * own - 0.1 * round - 0.1 * crack + 0.13 * (rough(u / (0.9 * scale) + 20, v / (0.9 * scale), 5) - 0.5) + 0.025 * (rough(u / (0.11 * scale), v / (0.11 * scale) + 9, 3) - 0.5));
  };

  const us = Float32Array.from({ length: across }, (_, i) => (wide / 2) * gathered((2 * i) / (across - 1) - 1, 0.3));
  const vs = Float32Array.from({ length: up }, (_, j) => (high / 2) * gathered((2 * j) / (up - 1) - 1, 0.34));
  const count = across * up;
  const [outs, places, bits, fades] = [new Float32Array(count), new Float32Array(3 * count), new Float32Array(4 * count), new Float32Array(count)];
  const flats = shells.map(({ u, v, size }) => {
    let sum = 0;
    for (let k = 0; k < 8; k++) sum += wallAt(u + 0.7 * size * Math.cos(k), v + 0.7 * size * Math.sin(k)) / 8;
    return sum;
  });
  for (let j = 0, at = 0; j < up; j++) {
    for (let i = 0; i < across; i++, at++) {
      const [u, v] = [us[i]!, vs[j]!];
      let [out, mask, tone] = [wallAt(u, v), 0, 0];
      shells.forEach(({ kind, u: su, v: sv, size, turn, out: much }, k) => {
        const [dx, dy] = [(u - su) / size, (v - sv) / size];
        const far = Math.hypot(dx, dy);
        if (far > 1.5) return;
        // The rock around it has been smoothed by whoever, or whatever, laid it open.
        const flat = flats[k]! + 0.3 * (out - flats[k]!);
        out = mix(flat - 0.05 * size, out, smooth(far, 1, 1.45));
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        const found = shellAt(kind, cos * dx + sin * dy, cos * dy - sin * dx);
        if (!found) return;
        out += size * much * found[0] * 0.92;
        [mask, tone] = [1, found[1]];
      });
      const edge = (1 - Math.hypot((2 * u) / wide, (2 * v) / high)) * 0.4 * high + 3.4 * scale * (rough(u / (3.1 * scale) + 3, v / (3.1 * scale), 5) - 0.5);
      out -= 3.4 * scale * (1 - smooth(edge, 0, 3 * scale)) ** 2;
      outs[at] = out;
      places.set([-out, u, v], 3 * at);
      bits.set([mask, tone], 4 * at);
      // Its edge gives way to the rock behind it.
      fades[at] = -1 + smooth(edge, 0.2 * scale, 2.6 * scale);
    }
  }
  const { normals: found, sunny, open } = finished(us, vs, outs, [sun[1], sun[2], sun[0]], 0.02 * scale);
  const normals = new Float32Array(3 * count);
  for (let at = 0; at < count; at++) {
    normals.set([-found[3 * at + 2]!, found[3 * at]!, found[3 * at + 1]!], 3 * at);
    bits[4 * at + 2] = sunny[at]!;
    bits[4 * at + 3] = open[at]!;
  }
  return { across, up, places, normals, bits, snow: fades };
}

/** The walls of Mount Everest at the very top: which way each faces, and how steep it is. To the southwest, the north, and the east. */
const WALLS = [[-0.62, -0.78, 1.02], [-0.36, 0.93, 0.9], [0.98, 0.18, 1.35]] as const;
/** The very top: ledges of limestone with snow on them. It is in metres from there, with x to the east, y to the north and z up. */
export function crag({ reach, across, ground, steps, sun, slab: [sx, sy, room] }: CragTask): Close {
  const us = Float32Array.from({ length: across }, (_, i) => reach * gathered((2 * i) / (across - 1) - 1, 0.16));
  const groundAt = (u: number, v: number) => {
    const [x, y] = [u, v].map((at) => Math.min(steps - 1.001, Math.max(0, ((at / reach + 1) / 2) * (steps - 1)))) as [number, number];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [a, b] = [x - i, y - j];
    return (ground[j * steps + i]! * (1 - a) + ground[j * steps + i + 1]! * a) * (1 - b) + (ground[(j + 1) * steps + i]! * (1 - a) + ground[(j + 1) * steps + i + 1]! * a) * b;
  };
  const count = across * across;
  const [rock, high, snow] = [new Float32Array(count), new Float32Array(count), new Float32Array(count)];
  const softAt = (u: number, v: number) => {
    const wide = smooth(Math.hypot(u, v), 32, 78);
    // Three walls lean against each other and make sharp ridges.
    const walls = -Math.max(...WALLS.map(([x, y, steep]) => steep * (u * x + v * y)));
    if (wide === 0) return walls;
    let sum = 0;
    for (let k = 0; k < 12; k++) sum += groundAt(u + (k % 2 ? 19 : 9) * Math.cos(0.5236 * k), v + (k % 2 ? 19 : 9) * Math.sin(0.5236 * k)) / 12;
    return mix(walls, sum, wide);
  };
  const rockAt = (u: number, v: number) => {
    const wild = 11 * smooth(Math.hypot(u, v), 0, 9) * (rough(u / 19 + 5, v / 19 + 8, 5) - 0.5) + 1.6 * (rough(u / 3.1, v / 3.1 + 4, 4) - 0.5);
    const base = softAt(u, v) + wild;
    // Flat layers break off in steps.
    const each = 1.35;
    const dip = 0.16 * u + 0.1 * v + 0.5 * (hills(u / 7, v / 7) - 0.5);
    const layer = (base - dip) / each;
    const [step, part] = [Math.floor(layer), layer - Math.floor(layer)];
    const crisp = 0.55 + 0.45 * hills(u / 9 + 30, v / 9);
    return mix(base, (step + smooth(part, 0.62, 0.97)) * each + dip, crisp) + 0.1 * (rough(u / 0.5, v / 0.5, 3) - 0.5);
  };
  for (let j = 0, at = 0; j < across; j++) for (let i = 0; i < across; i++, at++) rock[at] = rockAt(us[i]!, us[j]!);
  for (let j = 0, at = 0; j < across; j++) {
    for (let i = 0; i < across; i++, at++) {
      const [u, v] = [us[i]!, us[j]!];
      const away = Math.hypot(u - sx, v - sy);
      // Wind from the west piles snow up behind the edge, and leaves drifts between the ledges.
      const drift = softAt(u, v) + 2.6 * (rough(0.06 * u + 2, 0.045 * v + 6, 4) - 0.5) + 2.3 * smooth(u + 0.35 * v, -4, 9) * (1 - smooth(u + 0.35 * v, 14, 30)) + 0.12 * Math.sin(1.7 * u + 2.2 * hills(u / 6, v / 6)) * hills(u / 11 + 4, v / 11) - 2.4 * (1 - smooth(away, room, 2.6 * room)) - 0.9;
      const deep = drift - rock[at]!;
      high[at] = deep > 0 ? rock[at]! + deep * smooth(deep, 0, 0.25) : rock[at]!;
      snow[at] = Math.max(smooth(deep, 0.02, 0.2), 0);
      // Room for the slab, and an edge that goes down into the ground.
      const edge = reach - Math.hypot(u, v);
      high[at]! -= 26 * (1 - smooth(edge, 0, 0.28 * reach)) ** 2;
    }
  }
  const { normals, sunny, open } = finished(us, us, high, sun, 0.12);
  const [places, bits] = [new Float32Array(3 * count), new Float32Array(4 * count)];
  for (let j = 0, at = 0; j < across; j++) {
    for (let i = 0; i < across; i++, at++) {
      places.set([us[i]!, us[j]!, high[at]!], 3 * at);
      bits.set([0, 0, sunny[at]!, open[at]!], 4 * at);
      // Thin snow holds on wherever it is flat.
      const flat = smooth(normals[3 * at + 2]!, 0.72, 0.93);
      snow[at] = Math.max(snow[at]!, 0.9 * flat * smooth(rough(us[i]! / 1.3, us[j]! / 1.3, 4), 0.38, 0.6));
    }
  }
  return { across, up: across, places, normals, bits, snow };
}

/** Makes such a piece beside the page, or on it where there are no workers. */
export function closeUp(task: SlabTask | CragTask): Promise<Close> {
  const here = () => (task.kind === 'slab' ? slab(task) : crag(task));
  if (typeof Worker === 'undefined') return Promise.resolve(here());
  return new Promise((done) => {
    const worker = new Worker(new URL('./fossils.worker.ts', import.meta.url), { type: 'module' });
    const finish = (close: Close) => {
      worker.terminate();
      done(close);
    };
    worker.onmessage = ({ data }: MessageEvent<Close>) => finish(data);
    worker.onerror = ({ message }) => {
      console.warn('Shaping rock without a worker', message);
      finish(here());
    };
    worker.postMessage(task);
  });
}
