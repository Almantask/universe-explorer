import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, SRGBColorSpace } from 'three';
import { chance } from './chance';

type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** What is painted on the sheet that all leaves are cut from, each in a strip of its own, four times as long as it is wide. It grows from left to right. */
export const LEAVES = ['fern', 'cycad', 'monkeyPuzzle', 'conifer', 'horsetail', 'deadFern', 'clubmoss', 'litter', 'broadleaf', 'palmetto', 'blossom', 'grass', 'fan', 'stems', 'acacia', 'dryGrass'] as const;
export type Leaf = (typeof LEAVES)[number];
const COLUMNS = 2;
const ROWS = LEAVES.length / COLUMNS;

/** Where on the sheet a leaf is: from left to right and from its lower to its upper edge, a little inside its strip. */
export function strip(leaf: Leaf): { u: readonly [number, number]; v: readonly [number, number] } {
  const i = LEAVES.indexOf(leaf);
  const [column, row] = [i % COLUMNS, Math.floor(i / COLUMNS)];
  return { u: [(column + 0.004) / COLUMNS, (column + 0.996) / COLUMNS], v: [(row + 0.02) / ROWS, (row + 0.98) / ROWS] };
}

const green = (hue: number, full: number, bright: number) => `hsl(${hue.toFixed(1)} ${full.toFixed(1)}% ${bright.toFixed(1)}%)`;

/** A pointed leaflet from one place to another. */
function leaflet(pen: Pen, x: number, y: number, long: number, turn: number, wide: number, colour: string): void {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  pen.fillStyle = colour;
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.bezierCurveTo(long * 0.2, -wide, long * 0.65, -wide * 0.8, long, 0);
  pen.bezierCurveTo(long * 0.65, wide * 0.8, long * 0.2, wide, 0, 0);
  pen.fill();
  pen.restore();
}

function stalk(pen: Pen, from: readonly [number, number], to: readonly [number, number], wide: number, colour: string): void {
  pen.strokeStyle = colour;
  pen.lineWidth = wide;
  pen.lineCap = 'round';
  pen.beginPath();
  pen.moveTo(...from);
  pen.lineTo(...to);
  pen.stroke();
}

/** All of them are 4 long and 1 wide, from -0.5 to 0.5. */
const PAINT: Readonly<Record<Leaf, (pen: Pen, random: () => number) => void>> = {
  fern: (pen, random) => frond(pen, random, 92, 46, 25),
  deadFern: (pen, random) => frond(pen, random, 32, 42, 24),
  cycad(pen, random) {
    for (let i = 0; i < 74; i++) {
      const t = 0.05 + (0.94 * i) / 74;
      const long = 0.47 * Math.sin(Math.PI * Math.min(1, 0.14 + 0.88 * t)) ** 0.6;
      for (const side of [-1, 1]) {
        const lean = side * (1.18 - 0.62 * t + 0.08 * (random() - 0.5));
        leaflet(pen, 4 * t, 0, long / Math.abs(Math.sin(lean)) ** 0.75, lean, 0.017, green(98 + 14 * random(), 38 + 10 * random(), 20 + 11 * random()));
      }
    }
    stalk(pen, [0, 0], [3.9, 0], 0.035, green(70, 38, 34));
  },
  monkeyPuzzle(pen, random) {
    // Hard, pointed leaves all around a shoot, with side shoots.
    const shoot = (x: number, y: number, long: number, turn: number, size: number) => {
      const [cx, sx] = [Math.cos(turn), Math.sin(turn)];
      stalk(pen, [x, y], [x + cx * long, y + sx * long], 0.05 * size, green(48, 30, 20));
      const count = Math.round(long * 30 / size);
      for (let i = 0; i < count; i++) {
        const t = i / count;
        for (const lean of [-1, -0.55, 0, 0.55, 1]) {
          const shade = 14 + 12 * random() + 7 * (1 - Math.abs(lean));
          leaflet(pen, x + cx * long * t, y + sx * long * t, 0.2 * size * (1 - 0.35 * t) * (0.85 + 0.3 * random()), turn + lean * 0.95, 0.034 * size, green(88 + 18 * random(), 36 + 10 * random(), shade));
        }
      }
    };
    for (let i = 0; i < 9; i++) {
      const t = 0.1 + 0.78 * (i / 9);
      const side = i % 2 ? 1 : -1;
      shoot(4 * t, 0, 0.62 * (1 - 0.45 * t), side * (0.72 - 0.25 * t), 0.72);
    }
    shoot(0, 0, 3.85, 0, 1);
  },
  conifer(pen, random) {
    for (let i = 0; i < 30; i++) {
      const t = 0.04 + (0.9 * i) / 30;
      for (const side of [-1, 1]) {
        const long = 0.56 * Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * t)) ** 0.7;
        const turn = side * (0.95 - 0.35 * t);
        const [cx, sx] = [Math.cos(turn), Math.sin(turn)];
        for (let k = 0; k < 17; k++) {
          const on = k / 17;
          for (const lean of [-0.7, 0.7]) leaflet(pen, 4 * t + cx * long * on, sx * long * on, 0.085 * (1 - 0.5 * on), turn + lean, 0.013, green(104 + 22 * random(), 32 + 10 * random(), 16 + 11 * random()));
        }
      }
    }
    stalk(pen, [0, 0], [3.8, 0], 0.035, green(36, 34, 24));
  },
  horsetail(pen, random) {
    stalk(pen, [0, 0], [3.8, 0], 0.06, green(88, 34, 30));
    for (let i = 0; i < 24; i++) {
      const t = 0.16 + (0.8 * i) / 24;
      stalk(pen, [4 * t, -0.03], [4 * t, 0.03], 0.03, green(40, 30, 20));
      for (let k = 0; k < 9; k++) leaflet(pen, 4 * t, 0, 0.5 * (1.12 - t) * (0.7 + 0.4 * random()), (k / 8 - 0.5) * 2.5, 0.011, green(90 + 14 * random(), 40, 25 + 12 * random()));
    }
  },
  clubmoss(pen, random) {
    // Ever finer sprigs that fork, with tiny leaves like scales all along them.
    const sprig = (x: number, y: number, long: number, turn: number, forks: number) => {
      const steps = Math.max(3, Math.round(long * 26));
      for (let i = 0; i < steps; i++) {
        const on = i / steps;
        const [px, py] = [x + Math.cos(turn) * long * on, y + Math.sin(turn) * long * on];
        for (const side of [-1, 1]) leaflet(pen, px, py, 0.075 * (1.15 - 0.6 * on), turn + side * 0.8, 0.016, green(86 + 26 * random(), 40 + 12 * random(), 18 + 9 * random() + 6 * on));
      }
      if (forks === 0) return;
      for (let i = 0; i < 6; i++) {
        const on = 0.2 + 0.13 * i;
        sprig(x + Math.cos(turn) * long * on, y + Math.sin(turn) * long * on, long * (0.5 - 0.35 * on) * (0.85 + 0.3 * random()), turn + (i % 2 ? 1 : -1) * (0.75 + 0.2 * random()), forks - 1);
      }
    };
    stalk(pen, [0, 0], [3.4, 0], 0.03, green(64, 32, 24));
    for (let i = 0; i < 13; i++) {
      const t = 0.05 + (0.82 * i) / 13;
      sprig(4 * t, 0, 0.62 * (1 - 0.55 * t) * (0.9 + 0.2 * random()), (i % 2 ? 1 : -1) * (0.85 - 0.25 * t), 1);
    }
    sprig(3.2, 0, 0.7, 0, 1);
  },
  broadleaf(pen, random) {
    // Twigs to both sides, with pointed oval leaves that have a pale rib.
    const leaf = (x: number, y: number, turn: number, long: number) => {
      const bright = 17 + 13 * random();
      leaflet(pen, x, y, long, turn, 0.3 * long, green(84 + 26 * random(), 38 + 12 * random(), bright));
      stalk(pen, [x, y], [x + 0.86 * long * Math.cos(turn), y + 0.86 * long * Math.sin(turn)], 0.008, green(76, 34, bright + 9));
    };
    for (let i = 0; i < 9; i++) {
      const t = 0.08 + 0.8 * (i / 9);
      const side = i % 2 ? 1 : -1;
      const [turn, long] = [side * (0.72 - 0.2 * t), 0.7 * (1.05 - 0.45 * t)];
      const [cx, sx] = [Math.cos(turn), Math.sin(turn)];
      stalk(pen, [4 * t, 0], [4 * t + cx * long, sx * long * 0.75], 0.016, green(40, 26, 22));
      for (let k = 0; k < 6; k++) {
        const on = 0.22 + 0.15 * k;
        leaf(4 * t + cx * long * on, sx * long * on * 0.75, turn + (k === 5 ? 0 : (k % 2 ? 1 : -1) * (0.75 + 0.3 * random())), 0.3 + 0.08 * random());
      }
    }
    stalk(pen, [0, 0], [3.6, 0], 0.03, green(36, 28, 20));
    for (const turn of [-0.6, 0, 0.6]) leaf(3.5, 0, turn, 0.36);
  },
  palmetto(pen, random) {
    // A fan on a stalk, as wide as it is long. It is four times too long here, as every strip is.
    pen.scale(4, 1);
    stalk(pen, [0, 0], [0.36, 0], 0.022, green(76, 34, 28));
    for (let i = 0; i < 25; i++) {
      const turn = (i / 24 - 0.5) * 3.9 + 0.05 * (random() - 0.5);
      leaflet(pen, 0.34, 0, (0.62 - 0.17 * Math.abs(i / 12 - 1)) * (0.92 + 0.12 * random()), turn, 0.026, green(88 + 16 * random(), 32 + 10 * random(), 20 + 11 * random()));
    }
  },
  blossom(pen, random) {
    pen.scale(4, 1);
    for (const [count, long, bright] of [[7, 0.46, 82], [6, 0.34, 90]] as const) {
      for (let i = 0; i < count; i++) leaflet(pen, 0.5, 0, long, (6.283 * (i + 0.5 * random())) / count, 0.4 * long, `hsl(${(24 + 20 * random()).toFixed(0)} 42% ${(bright - 5 * random()).toFixed(0)}%)`);
    }
    for (let i = 0; i < 26; i++) leaflet(pen, 0.5, 0, 0.11, 6.283 * random(), 0.012, 'hsl(44 72% 48%)');
  },
  grass(pen, random) {
    for (let i = 0; i < 64; i++) {
      const from = 0.72 * (random() - 0.5);
      leaflet(pen, 0, from * 0.55, 2.2 + 1.75 * random(), 0.16 * from + 0.07 * (random() - 0.5), 0.017 + 0.012 * random(), green(70 + 24 * random(), 34 + 14 * random(), 21 + 15 * random()));
    }
  },
  dryGrass(pen, random) {
    // Blades as yellow as straw, with ears on long stalks.
    const straw = () => `hsl(${(36 + 12 * random()).toFixed(0)} ${(34 + 12 * random()).toFixed(0)}% ${(36 + 24 * random()).toFixed(0)}%)`;
    for (let i = 0; i < 58; i++) {
      const from = 0.8 * (random() - 0.5);
      leaflet(pen, 0, from * 0.5, 1.5 + 1.5 * random(), 0.2 * from + 0.1 * (random() - 0.5), 0.014 + 0.01 * random(), straw());
    }
    for (let i = 0; i < 17; i++) {
      const from = 0.7 * (random() - 0.5);
      const [long, turn] = [2.5 + 1.25 * random(), 0.2 * from + 0.06 * (random() - 0.5)];
      const [x, y] = [long * Math.cos(turn), from * 0.5 + long * Math.sin(turn)];
      const colour = straw();
      stalk(pen, [0, from * 0.5], [x, y], 0.007, colour);
      for (let k = 0; k < 13; k++) leaflet(pen, x - 0.034 * k, y - 0.034 * k * Math.sin(turn), 0.11, turn + (k % 2 ? 1 : -1) * 0.28, 0.013, straw());
    }
  },
  acacia(pen, random) {
    // Twigs with feathers of tiny leaves.
    for (let i = 0; i < 24; i++) {
      const t = 0.03 + 0.92 * (i / 24);
      const [turn, long] = [(i % 2 ? 1 : -1) * (1.15 - 0.4 * t), 0.5 * (1.05 - 0.35 * t) * (0.8 + 0.3 * random())];
      const [cx, sx] = [Math.cos(turn), Math.sin(turn)];
      const bright = 16 + 11 * random();
      stalk(pen, [4 * t, 0], [4 * t + cx * long, sx * long], 0.01, green(52, 24, 26));
      for (let k = 0; k < 17; k++) {
        const on = 0.06 + 0.055 * k;
        for (const side of [-1, 1]) leaflet(pen, 4 * t + cx * long * on, sx * long * on, 0.085, turn + side * 1.15, 0.02, green(74 + 20 * random(), 30 + 12 * random(), bright + 5 * random()));
      }
    }
    stalk(pen, [0, 0], [3.9, 0], 0.026, green(34, 22, 24));
  },
  fan(pen, random) {
    // Twigs to both sides, close beside each other, with small leaves like fans.
    const leaf = (x: number, y: number, turn: number, long: number) => {
      pen.save();
      pen.translate(x, y);
      pen.rotate(turn);
      const bright = 18 + 13 * random();
      for (let i = 0; i < 6; i++) leaflet(pen, 0, 0, long * (0.9 + 0.15 * random()), (i / 5 - 0.5) * 0.95, 0.16 * long, green(82 + 22 * random(), 36 + 12 * random(), bright + 3 * random()));
      pen.restore();
    };
    for (let i = 0; i < 26; i++) {
      const t = 0.05 + (0.9 * i) / 26;
      const side = i % 2 ? 1 : -1;
      const long = 0.56 * Math.sin(Math.PI * Math.min(1, 0.22 + 0.78 * t)) ** 0.6;
      const turn = side * (1.05 - 0.4 * t);
      const [cx, sx] = [Math.cos(turn), Math.sin(turn)];
      stalk(pen, [4 * t, 0], [4 * t + cx * long, sx * long], 0.011, green(44, 26, 24));
      for (let k = 0; k < 9; k++) {
        const on = 0.12 + 0.1 * k;
        leaf(4 * t + cx * long * on, sx * long * on, turn + (k === 8 ? 0 : (k % 2 ? 1 : -1) * 0.8), 0.12 * (1.1 - 0.4 * on));
      }
    }
    stalk(pen, [0, 0], [3.8, 0], 0.032, green(36, 28, 22));
  },
  stems(pen, random) {
    // Bare stems that fork, without any leaves, with a grain at each end: what plants were like before.
    const fork = (x: number, y: number, long: number, turn: number, forks: number) => {
      const [tx, ty] = [x + Math.cos(turn) * long, y + Math.sin(turn) * long];
      stalk(pen, [x, y], [tx, ty], 0.012 + 0.006 * forks, green(82 + 16 * random(), 34 + 10 * random(), 26 + 9 * random()));
      if (forks === 0) return leaflet(pen, tx - 0.02, ty, 0.09, turn, 0.028, green(34 + 14 * random(), 48, 34));
      for (const side of [-1, 1]) fork(tx, ty, long * (0.72 + 0.2 * random()), turn + side * (0.16 + 0.16 * random()), forks - 1);
    };
    for (let i = 0; i < 17; i++) fork(0, 0.34 * (random() - 0.5), 0.75 + 0.5 * random(), 0.16 * (random() - 0.5), 3);
  },
  litter(pen, random) {
    for (let i = 0; i < 170; i++) {
      const [x, y] = [0.1 + 3.6 * random(), 0.86 * (random() - 0.5)];
      if ((x / 2 - 1) ** 2 + (2.2 * y) ** 2 > 1.05) continue;
      leaflet(pen, x, y, 0.16 + 0.4 * random(), 6.28 * random(), 0.012 + 0.03 * random(), green(22 + 24 * random(), 30 + 18 * random(), 13 + 17 * random()));
    }
  },
};

function frond(pen: Pen, random: () => number, hue: number, full: number, bright: number): void {
  const pairs = 27;
  for (let i = 0; i < pairs; i++) {
    const t = 0.09 + (0.89 * i) / pairs;
    const long = 0.49 * Math.sin(Math.PI * Math.min(1, 0.3 + 0.7 * t)) ** 0.85;
    for (const side of [-1, 1]) {
      const turn = side * (1.32 - 0.5 * t + 0.07 * (random() - 0.5));
      const [cx, sx] = [Math.cos(turn), Math.sin(turn)];
      const shade = bright * (0.8 + 0.4 * random());
      const lobes = 15;
      for (let k = 0; k < lobes; k++) {
        const on = k / lobes;
        const colour = green(hue + 12 * (random() - 0.5) - 8 * on, full, shade + 6 * on);
        for (const other of [-1, 1]) leaflet(pen, 4 * t + cx * long * on, sx * long * on, 0.115 * (1 - 0.72 * on) * (1.1 - 0.35 * t), turn + other * 1.02, 0.021 * (1 - 0.4 * on), colour);
      }
      stalk(pen, [4 * t, 0], [4 * t + cx * long * 0.96, sx * long * 0.96], 0.011, green(hue - 14, full * 0.8, bright * 1.35));
    }
  }
  stalk(pen, [0, 0], [3.95, 0], 0.036, green(hue - 34, full * 0.8, bright * 0.95));
}

/** One picture with all leaves on it that a scene needs, painted once when that is made. */
export function leafSheet(wide: number, only: readonly Leaf[] = LEAVES): DataTexture {
  const high = (wide / COLUMNS / 4) * ROWS;
  const canvas = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: wide, height: high }) : new OffscreenCanvas(wide, high);
  const pen = canvas.getContext('2d', { willReadFrequently: true }) as Pen;
  const unit = wide / COLUMNS / 4;
  LEAVES.forEach((leaf, i) => {
    if (!only.includes(leaf)) return;
    const [column, row] = [i % COLUMNS, Math.floor(i / COLUMNS)];
    pen.save();
    pen.beginPath();
    pen.rect(column * 4 * unit + 2, row * unit + 2, 4 * unit - 4, unit - 4);
    pen.clip();
    pen.translate(column * 4 * unit + 3, (row + 0.5) * unit);
    pen.scale(unit, unit);
    PAINT[leaf](pen, chance(31 + i));
    pen.restore();
  });
  const { data } = pen.getImageData(0, 0, wide, high);
  // Between the leaves it has the colour of the leaves too, or they would get dark edges from afar.
  for (let i = 0; i < LEAVES.length; i++) {
    if (!only.includes(LEAVES[i]!)) continue;
    const [column, row] = [i % COLUMNS, Math.floor(i / COLUMNS)];
    const sum = [0, 0, 0, 0];
    const all = (each: (at: number) => void) => {
      for (let y = row * unit; y < (row + 1) * unit; y++) for (let x = column * 4 * unit; x < (column + 1) * 4 * unit; x++) each(4 * (y * wide + x));
    };
    all((at) => {
      if (data[at + 3]! < 200) return;
      for (let k = 0; k < 3; k++) sum[k]! += data[at + k]!;
      sum[3]!++;
    });
    all((at) => {
      const clear = 1 - data[at + 3]! / 255;
      if (clear > 0) for (let k = 0; k < 3; k++) data[at + k] = data[at + k]! * (1 - clear) + (sum[k]! / Math.max(1, sum[3]!)) * clear;
    });
  }
  const texture = new DataTexture(new Uint8Array(data.buffer), wide, high, RGBAFormat);
  Object.assign(texture, { colorSpace: SRGBColorSpace, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4, needsUpdate: true });
  return texture;
}
