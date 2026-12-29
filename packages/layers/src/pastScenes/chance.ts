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
