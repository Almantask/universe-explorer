/** How narrow a journey is: a little more than what people like best, by van Wijk and Nuij 2003, for a calmer view. */
export const BEND = 1.3;

/** The way of a camera from one thing to another. */
export interface Journey {
  /** How long it is, in steps that all look equally long. */
  long: number;
  /** Decades that it goes out and in. */
  decades: number;
  /** Where one is after a share of it: how much of the way between the two things is left, and the log distance. */
  at(share: number): { left: number; log: number };
}

/**
 * The smoothest way to go from one view to another, for something `apart` metres away: far enough out to see both, and
 * in again. Distances are log10 of metres.
 */
export function journey(from: number, to: number, apart: number): Journey {
  const [near, far] = [10 ** from, 10 ** to];
  const straight = Math.abs(to - from);
  if (apart < 1e-4 * Math.min(near, far)) {
    return { long: (straight * Math.LN10) / BEND, decades: straight, at: (share) => ({ left: 1 - share, log: from + (to - from) * share }) };
  }
  const bend = BEND * BEND;
  const wide = bend * bend * apart * apart;
  const start = -Math.asinh((far * far - near * near + wide) / (2 * near * bend * apart));
  const end = -Math.asinh((far * far - near * near - wide) / (2 * far * bend * apart));
  const long = (end - start) / BEND;
  const logAt = (on: number) => from + Math.log10(Math.cosh(start) / Math.cosh(BEND * on + start));
  const top = Math.min(long, Math.max(0, -start / BEND));
  return {
    long,
    decades: Math.abs(logAt(top) - from) + Math.abs(logAt(top) - to),
    at(share) {
      const on = long * share;
      // Counted from the end, so that it is exact where it matters: the nearer, the more.
      const left = (far / bend / apart) * (Math.sinh(end) - Math.cosh(end) * Math.tanh(BEND * on + start));
      return { left: share >= 1 ? 0 : Math.min(1, Math.max(0, left)), log: share >= 1 ? to : logAt(on) };
    },
  };
}

/** Starts and ends gently. The fastest it gets is 1.875 times as fast as on average. */
export const ease = (share: number): number => {
  const x = Math.min(1, Math.max(0, share));
  return x * x * x * (x * (6 * x - 15) + 10);
};
export const FASTEST = 1.875;
