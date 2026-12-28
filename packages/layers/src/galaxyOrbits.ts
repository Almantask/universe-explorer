import { Vector3 } from 'three';

/** Everything here is in parsecs and millions of years, along the axes of our galaxy. */
export const PER_MYR = 1.0227;
/** How fast things go round the middle of our galaxy (Eilers et al. 2019), and up to where that stays about the same. */
export const ROUND = 229 * PER_MYR;
const FLAT_TO = 20_000;
/** Nearer to the middle, it is slower. */
const SOFT = 900;

/** How fast something on a circle goes round, in radians. */
export const turning = (r: number): number => ROUND / Math.hypot(r, SOFT);

/** How strongly our galaxy pulls at a distance from its middle, as it is today. */
export function pullAt(r: number): number {
  return (ROUND * ROUND * r) / (r * r + SOFT * SOFT) / Math.sqrt(Math.max(1, r / FLAT_TO));
}

/** How much of our galaxy's weight there was. It got most of it early on, as far as is known from others like it. */
export const weightAt = (time: number): number => {
  const share = Math.min(1, Math.max(0, (time - 300) / 7000));
  return 0.12 + 0.88 * share * (2 - share);
};

/** How deep down something is at a distance: the energy it takes to get from there to the reference distance. */
const DEPTHS: number[] = [];
const DEPTH_STEP = 0.02;
const DEPTH_FROM = Math.log(50);
for (let i = 0, sum = 0; i <= 500; i++) {
  DEPTHS.push(sum);
  const r = Math.exp(DEPTH_FROM + (i + 0.5) * DEPTH_STEP);
  sum += pullAt(r) * r * DEPTH_STEP;
}
function depthAt(r: number): number {
  const at = Math.min(499.999, Math.max(0, (Math.log(Math.max(r, 1)) - DEPTH_FROM) / DEPTH_STEP));
  const low = Math.floor(at);
  return DEPTHS[low]! + (DEPTHS[low + 1]! - DEPTHS[low]!) * (at - low);
}

/** A path round the middle that never closes: how far out it is on average, how much that varies, and how fast it goes. */
export interface Rosette {
  middle: number;
  /** 0 for a circle, and nearly 1 for a plunge through the middle. */
  stretch: number;
  /** Radians of its way in and out in a million years, and at the start: 0 where it is nearest. */
  rate: number;
  start: number;
  /** How far round it goes while it goes out and in once, as a share of a full turn. */
  round: number;
}

/** The path of something at a distance that moves outwards and sideways so fast. */
export function rosetteOf(r: number, outwards: number, sideways: number): Rosette {
  const spin = Math.max(r * Math.abs(sideways), 40);
  const energy = 0.5 * outwards * outwards + 0.5 * (spin / r) ** 2 + depthAt(r);
  /** The square of how fast it goes outwards. */
  const left = (at: number) => 2 * (energy - depthAt(at)) - (spin / at) ** 2;
  const turn = (inside: number, outside: number) => {
    for (let i = 0; i < 40; i++) {
      const at = Math.sqrt(inside * outside);
      if (left(at) > 0) inside = at;
      else outside = at;
    }
    return Math.sqrt(inside * outside);
  };
  // It turns somewhere on both sides of where it is.
  const near = turn(r, 1);
  const far = turn(r, 1e6);
  const middle = (near + far) / 2;
  const stretch = Math.min(0.97, (far - near) / (far + near));
  let time = 0;
  let angle = 0;
  const parts = 24;
  for (let i = 0; i < parts; i++) {
    const at = middle * (1 - stretch * Math.cos((Math.PI * (i + 0.5)) / parts));
    const step = (middle * stretch * Math.sin((Math.PI * (i + 0.5)) / parts) * (Math.PI / parts)) / Math.sqrt(Math.max(left(at), 1e-3 * energy + 1));
    time += step;
    angle += (spin / (at * at)) * step;
  }
  // A circle takes no time to go out and in, so it is as fast as one that hardly does.
  if (!(time > 0) || stretch < 0.01) {
    time = (Math.PI / turning(middle)) * 0.71;
    angle = Math.PI * 0.71;
  }
  const cos = stretch < 0.001 ? 1 : Math.min(1, Math.max(-1, (1 - r / middle) / stretch));
  return { middle, stretch, rate: Math.PI / time, start: Math.acos(cos) * (outwards < 0 ? -1 : 1), round: Math.min(2, angle / Math.PI) };
}

/** The angle from where a path is nearest, for how far through its way out and in it is. */
export function angleOn(stretch: number, through: number): number {
  const beta = stretch / (1 + Math.sqrt(1 - stretch * stretch));
  return through + 2 * Math.atan2(beta * Math.sin(through), 1 - beta * Math.cos(through));
}

/** Millions of years between the places on a path that are kept. */
export const PATH_STEP = 10;

/** Where something was, every 10 million years. */
export interface Path {
  from: number;
  places: Float32Array;
}

export function placeOn({ from, places }: Path, time: number, out = new Vector3()): Vector3 {
  const last = places.length / 3 - 1;
  const at = Math.min(last - 1e-6, Math.max(0, (time - from) / PATH_STEP));
  const low = Math.floor(at);
  return out.fromArray(places, low * 3).lerp(NEXT.fromArray(places, low * 3 + 3), at - low);
}
const NEXT = new Vector3();

/** Lets our galaxy pull on something from one moment to another, forwards or backwards. `drag` is how much its own weight slows it down, in parsecs. */
export function pathOf(at: Vector3, speed: Vector3, from: number, to: number, drag: number): Path {
  const way = Math.sign(to - from);
  const place = at.clone();
  const going = speed.clone();
  const kept = [place.toArray()];
  const inner = 10;
  const step = (way * PATH_STEP) / inner;
  const pull = new Vector3();
  const pulled = (time: number) => {
    const r = Math.max(1, place.length());
    const weight = weightAt(time);
    pull.copy(place).multiplyScalar((-weight * pullAt(r)) / r);
    // What it flies through piles up behind it and holds it back.
    return pull.addScaledVector(going, (-drag * weight * pullAt(r)) / (r * Math.max(60, going.length())));
  };
  const count = Math.round(Math.abs(to - from) / PATH_STEP);
  for (let i = 0; i < count * inner; i++) {
    const time = from + i * step;
    going.addScaledVector(pulled(time), step / 2);
    place.addScaledVector(going, step);
    going.addScaledVector(pulled(time + step), step / 2);
    if ((i + 1) % inner === 0) kept.push(place.toArray());
  }
  if (way < 0) kept.reverse();
  // Whole steps may not lead to `to` exactly.
  return { from: way < 0 ? from - count * PATH_STEP : from, places: Float32Array.from(kept.flat()) };
}
