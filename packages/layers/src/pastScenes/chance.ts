/** The same row of numbers between 0 and 1 for everybody. */
export function chance(seed: number): () => number {
  let at = (seed * 48_271) % 2_147_483_647 || 1;
  return () => ((at = (at * 16_807) % 2_147_483_647) - 1) / 2_147_483_646;
}

const corner = (i: number, j: number) => {
  let h = Math.imul(i, 374_761_393) + Math.imul(j, 668_265_263);
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_295;
};

/** Smooth hills between 0 and 1, about one for each step. */
export function hills(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [x - i, y - j].map((t) => t * t * t * (t * (6 * t - 15) + 10)) as [number, number];
  return (corner(i, j) * (1 - u) + corner(i + 1, j) * u) * (1 - v) + (corner(i, j + 1) * (1 - u) + corner(i + 1, j + 1) * u) * v;
}

/** Hills with smaller ones on them, between 0 and 1. */
export function rough(x: number, y: number, times = 4): number {
  let [sum, much, total] = [0, 1, 0];
  for (let i = 0; i < times; i++) {
    sum += much * hills(x, y);
    total += much;
    much *= 0.5;
    [x, y] = [2.03 * x + 17.3, 2.03 * y - 9.1];
  }
  return sum / total;
}

export const smooth = (value: number, from: number, to: number): number => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};
export const mix = (a: number, b: number, share: number): number => a + (b - a) * share;

/**
 * Goes smoothly through values that are given for some moments, and never beyond them. The first number of each row is
 * the moment, and what follows are the values.
 */
export function track(rows: readonly (readonly number[])[]): (on: number) => number[] {
  const many = rows[0]!.length - 1;
  const slopes = rows.map(() => new Array<number>(many).fill(0));
  for (let k = 0; k < many; k++) {
    for (let i = 1; i < rows.length - 1; i++) {
      const [before, here, after] = [rows[i - 1]!, rows[i]!, rows[i + 1]!];
      const [a, b] = [(here[k + 1]! - before[k + 1]!) / (here[0]! - before[0]!), (after[k + 1]! - here[k + 1]!) / (after[0]! - here[0]!)];
      // Flat where it turns back, and otherwise somewhere between the two.
      slopes[i]![k] = a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    }
  }
  return (on) => {
    if (on <= rows[0]![0]!) return rows[0]!.slice(1);
    if (on >= rows.at(-1)![0]!) return rows.at(-1)!.slice(1);
    let i = 1;
    while (rows[i]![0]! < on) i++;
    const [from, to, a, b] = [rows[i - 1]!, rows[i]!, slopes[i - 1]!, slopes[i]!];
    const long = to[0]! - from[0]!;
    const t = (on - from[0]!) / long;
    const [t2, t3] = [t * t, t * t * t];
    return a.map((slope, k) => (2 * t3 - 3 * t2 + 1) * from[k + 1]! + (t3 - 2 * t2 + t) * long * slope + (3 * t2 - 2 * t3) * to[k + 1]! + (t3 - t2) * long * b[k]!);
  };
}
