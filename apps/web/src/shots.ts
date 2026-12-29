import { Matrix4, Quaternion, Vector3 } from 'three';
import { smoothstep } from '@universe/engine';
import { ease, journey } from './journey';

/** What a view of a history is of: something by its name, the middle of it all, or a place on the ground by latitude and longitude. */
export type Of = string | readonly [latitude: number, longitude: number];

/** How to look at something that matters just then. All angles are in degrees. */
export interface Shot {
  /** The share of its step that has gone by once the view has got there. Less than 0 is before it begins. */
  at?: number;
  of: Of;
  /** From which side. For what is on the ground: from which point of the compass, and how high above the ground. For anything else: how far round, and how high above the plane of it all. */
  from: readonly [round: number, high: number];
  /** From how far away, as a log distance in metres. */
  log: number;
  /** How far it goes round, and how many powers of ten nearer it comes, while it stays there. */
  turn?: number;
  closer?: number;
  /** Where light comes from on the ancient Earth, along the axes of the view: right, up, and towards whoever looks. */
  light?: readonly [right: number, up: number, near: number];
}

/** Exactly where a view is from, along the axes of the frame of its history. */
export interface View {
  /** What is in the middle. */
  at: Vector3;
  /** How it is turned, as cameras are: x to the right, y up, and z towards whoever looks. */
  facing: Quaternion;
  /** How high above the level it is, in radians. */
  pitch: number;
  log: number;
  light: Vector3;
  /** Whether it is known where that is. If not, this is a view of all of it. */
  known: boolean;
  /** If it is of a close-up on the ground, or on its way to or from one: how many metres above the water it stays at least. Otherwise 0. */
  low: number;
}

/** Where things of a history are at its moment. */
export interface Stage {
  /** The place, and which way is up there if it is on the ground. Null if it is not there. `low` is for what is in a close-up: how many metres above the water one may go down there. */
  where(of: Of): { at: Vector3; up: Vector3 | null; low?: number } | null;
  /** Turns level axes, with z up, into those of the frame. */
  level: Quaternion;
  metresPerUnit: number;
  /** How far from the middle the view has to stay, in units of the frame, so that it never comes too near to the ground. */
  keep: number;
  /** How far from the middle the ground itself is, for close-ups. */
  ground: number;
  /** How many times as wide as high the view is. */
  aspect?: number;
  /** The piece of ground of the close-up that the view is near, or null. It drifts with its plate, and takes along whoever is on it. */
  under?(): Ground | null;
}

/** Where a piece of ground is, and how it is turned. */
export interface Ground {
  name: string;
  at: Vector3;
  turned: Quaternion;
}

/** A shot, and from and until which shares of the slider the view stays with it. Then it goes on to the next. */
export interface Stay {
  shot: Shot;
  from: number;
  until: number;
}

/** The share of each stay in which the view goes on to the next, and that if it goes all the way down to a close-up or up again. */
const [GOES_ON, FALLS_ON] = [0.38, 0.5];
/** Which close-up something is in, or an empty text. */
const closeUpOf = (of: Of | undefined): string => (typeof of === 'string' && of.includes('/') ? of.split('/')[0]! : '');
/** Light usually comes from over the left shoulder. */
export const LIGHT = [-0.62, 0.42, 0.66] as const;

/** All shots of a history, one after another. `steps` are the shares at which its steps begin. */
export function planOf(steps: readonly number[], shots: readonly (readonly Shot[])[]): Stay[] {
  const all = steps.flatMap((from, i) => shots[i]!.map((shot) => ({ shot, from: from + (shot.at ?? 0) * ((steps[i + 1] ?? 1) - from) })));
  return all.map(({ shot, from }, i) => {
    const next = all[i + 1];
    const goes = closeUpOf(shot.of) === closeUpOf(next?.shot.of) ? GOES_ON : FALLS_ON;
    return { shot, from, until: next ? next.from - goes * (next.from - from) : Infinity };
  });
}

/** The view of a moment. */
export function viewOf(plan: readonly Stay[], share: number, stage: Stage): View {
  const i = Math.max(0, plan.findLastIndex(({ from }) => from <= share + 1e-12));
  const [stay, next] = [plan[i]!, plan[i + 1]];
  const on = (i: number) => (share - plan[i]!.from) / Math.max(1e-9, (plan[i + 1]?.from ?? 1) - plan[i]!.from);
  const here = still(stay.shot, on(i), stage);
  // On the way there, it already goes round as it will once it is there.
  if (!next || share <= stay.until) return clear(here, stage);
  const there = still(next.shot, on(i + 1), stage);
  shorterWay(there, here, stage);
  return between(here, there, ease((share - stay.until) / (next.from - stay.until)), stage);
}

/** How far a view may have been on its way round before it gets there, as a share of its stay. */
const EARLIER = 0.4;

const DEGREE = Math.PI / 180;
const Z = new Vector3(0, 0, 1);

/** The view that a shot has, `on` being how much of its stay has gone by. */
function still({ of, from: [round, high], log, turn = 0, closer = 0, light = LIGHT }: Shot, on: number, stage: Stage): View {
  // What is not there yet, or has not loaded, is where everything else is.
  const place = stage.where(of);
  const { at, up } = place ?? stage.where('middle')!;
  // Before it gets there, it comes from ever less far round, or a short stay after a long way would begin with a whirl.
  const gone = on < 0 ? EARLIER * Math.tanh(on / EARLIER) : on;
  const [about, above] = [(round + turn * gone) * DEGREE, high * DEGREE];
  const upright = up ?? Z.clone().applyQuaternion(stage.level);
  const [flat, over] = [Math.cos(above), Math.sin(above)];
  const side = new Vector3();
  if (up) {
    const east = new Vector3().crossVectors(Z, up).normalize();
    const north = new Vector3().crossVectors(up, east);
    side.addScaledVector(east, flat * Math.sin(about)).addScaledVector(north, flat * Math.cos(about)).addScaledVector(up, over);
  } else side.set(flat * Math.cos(about), flat * Math.sin(about), over).applyQuaternion(stage.level);
  const near = log - closer * gone;
  return { at, facing: facingFrom(side, upright), pitch: above, log: place?.low ? near + stepBack(near, stage.aspect) : near, light: new Vector3(...light).normalize(), known: place !== null, low: place?.low ?? 0 };
}

/** How much farther away a close-up is seen from in a view that is higher than wide, or its sides would cut off what it is of. Whole landscapes may be cut. */
export function stepBack(log: number, aspect = 2): number {
  const near = Math.min(1, Math.max(0, 3.4 - log));
  return near * Math.max(0, 0.65 * Math.log10(1.25 / aspect));
}

/** How a camera is turned that looks from one side of something, with something else as its upright. */
export const facingFrom = (side: Vector3, up: Vector3): Quaternion => new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(side, new Vector3(), up));

/** There are two ways round from one facing to another. This makes that which leads there the shorter one, or the one that led to `near` before. */
export function sameWay(facing: Quaternion, near: Quaternion): void {
  if (facing.dot(near) < 0) facing.set(-facing.x, -facing.y, -facing.z, -facing.w);
}

/** Has a view turn towards another by the shorter way. */
export function shorterWay(to: View, from: View, stage: Pick<Stage, 'ground'>): void {
  sameWay(to.facing, carried(from, to.at, round(from, to, stage)));
}

/** How a camera is turned that has been taken round the globe to somewhere else, and there sees the horizon just as before. */
function carried({ at, facing }: View, there: Vector3, much: number): Quaternion {
  if (much === 0) return facing;
  return new Quaternion().slerp(new Quaternion().setFromUnitVectors(at.clone().normalize(), there.clone().normalize()), much).multiply(facing);
}

/** Turns from one facing to another, whichever way round `to` has been told to be. */
function turned(from: Quaternion, to: Quaternion, share: number): Quaternion {
  const apart = Math.acos(Math.min(1, Math.max(-1, from.dot(to))));
  const [a, b] = Math.sin(apart) < 1e-6 ? [1 - share, share] : [Math.sin((1 - share) * apart) / Math.sin(apart), Math.sin(share * apart) / Math.sin(apart)];
  return new Quaternion(from.x * a + to.x * b, from.y * a + to.y * b, from.z * a + to.z * b, from.w * a + to.w * b).normalize();
}

/** The view after a share of the way from one to another: out until both can be seen, round, and in again. */
export function between(from: View, to: View, share: number, stage: Stage): View {
  const { left, log } = journey(from.log, to.log, apart(from, to, stage) * stage.metresPerUnit).at(share);
  const low = from.low && to.low ? from.low + (to.low - from.low) * share : from.low || to.low;
  const at = along(from, to, left, stage);
  const much = round(from, to, stage);
  return clear(
    {
      at,
      facing: turned(carried(from, at, much), carried(to, at, much), share),
      pitch: from.pitch + (to.pitch - from.pitch) * share,
      log,
      light: from.light.clone().lerp(to.light, share).normalize(),
      known: from.known && to.known,
      low,
    },
    stage,
  );
}

/** From 0 to 1, how much the way between two views goes round the globe rather than straight on: all of it if both are of places on the ground. */
function round(from: View, to: View, { ground }: Pick<Stage, 'ground'>): number {
  if (ground === 0) return 0;
  const [a, b] = [from.at.length(), to.at.length()];
  const [low, high] = [Math.min(a, b) / ground, Math.max(a, b) / ground];
  return smoothstep((low - 0.4) / 0.5) * smoothstep((1.6 - high) / 0.5);
}

/** How far it is from what one view is of to what another is of. */
function apart(from: View, to: View, stage: Pick<Stage, 'ground'>): number {
  const straight = from.at.distanceTo(to.at);
  const much = round(from, to, stage);
  return much === 0 ? straight : straight + much * (from.at.angleTo(to.at) * stage.ground - straight) * smoothstep((straight / stage.ground - 1e-3) / 1e-2);
}

/** The place on the way between them with a share of it left. */
function along(from: View, to: View, left: number, stage: Pick<Stage, 'ground'>): Vector3 {
  const straight = to.at.clone().lerp(from.at, left);
  const much = round(from, to, stage);
  const angle = much === 0 ? 0 : to.at.angleTo(from.at);
  if (angle < 1e-7) return straight;
  const [a, b] = [to.at.length(), from.at.length()];
  const at = to.at.clone().multiplyScalar(Math.sin((1 - left) * angle) / a).addScaledVector(from.at, Math.sin(left * angle) / b);
  return straight.lerp(at.setLength(a + (b - a) * left), much);
}

/** On the way to a close-up, whoever looks comes down at least so steeply, over hills and between trees. */
const GLIDES = 0.08;

/** Backs away from the ground if it has to. */
function clear(view: View, { keep, ground, metresPerUnit }: Stage): View {
  if (keep === 0) return view;
  const side = sideOf(view);
  const away = 10 ** view.log / metresPerUnit;
  if (view.low) {
    // Close to the ground, it goes over it rather than away from it, and rises softly before it would get too low.
    const eye = view.at.clone().addScaledVector(side, away);
    const far = eye.length();
    const above = (far - ground) * metresPerUnit - view.low - GLIDES * Math.max(0, away * metresPerUnit - 20);
    const raised = (Math.hypot(above, view.low / 2, Math.min(4, 0.01 * away * metresPerUnit)) - above) / 2;
    return { ...view, at: view.at.clone().addScaledVector(eye, raised / metresPerUnit / far) };
  }
  if (view.at.clone().addScaledVector(side, away).length() >= keep) return view;
  const along = view.at.dot(side);
  return { ...view, log: Math.log10((Math.sqrt(along * along + keep * keep - view.at.lengthSq()) - along) * metresPerUnit) };
}

/** Takes a view along with the ground below it, from where that was to where it is now. */
export function takenAlong(view: View, from: Ground, to: Ground): View {
  const turn = to.turned.clone().multiply(from.turned.clone().conjugate());
  return { ...view, at: view.at.clone().sub(from.at).applyQuaternion(turn).add(to.at), facing: turn.multiply(view.facing) };
}

/** From what is in the middle towards whoever looks. */
export const sideOf = ({ facing }: View): Vector3 => new Vector3(0, 0, 1).applyQuaternion(facing);

/** The axes in which a view is level, seen from straight ahead: x to the right, y away, and z up. */
export function levelOf({ facing, pitch }: View): Quaternion {
  const [right, up, side] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((axis) => axis.applyQuaternion(facing)) as [Vector3, Vector3, Vector3];
  const above = up.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(side, Math.sin(pitch));
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, new Vector3().crossVectors(above, right), above));
}

/** The fastest that the view ever goes in or out, in powers of ten, how fast it turns, in radians, and how fast things go by. All of it is for a second. */
export const FASTEST = { decades: 2.5, radians: 40 * DEGREE, by: 2.4 } as const;

/** The fewest seconds in which the view may go from one to another that is just beside it. */
export function secondsBetween(from: View, to: View, { metresPerUnit }: Pick<Stage, 'metresPerUnit'>): number {
  const { long, decades } = journey(from.log, to.log, from.at.distanceTo(to.at) * metresPerUnit);
  return Math.max(decades / FASTEST.decades, from.facing.angleTo(to.facing) / FASTEST.radians, long / FASTEST.by);
}

/** How many pieces a way is looked at in, to tell how fast it may go. */
const PIECES = 24;

/**
 * How to go all of the way that `between` takes as fast as the view may at any point of it, and no faster: the seconds
 * for that, and how far along it one is after a share of them. Whoever flies half round the globe turns nearly all of
 * the time while it is farthest away, so that is what takes longest.
 */
export function paced(from: View, to: View, stage: Stage): { seconds: number; at(share: number): number } {
  const near = 1e-3;
  // Seconds for all of it if it went on as it goes there.
  const slow = Array.from({ length: PIECES + 1 }, (_, i) => {
    const [a, b] = [Math.max(0, i / PIECES - near), Math.min(1, i / PIECES + near)];
    return secondsBetween(between(from, to, a, stage), between(from, to, b, stage), stage) / (b - a);
  });
  const gone = [0];
  for (let i = 0; i < PIECES; i++) gone.push(gone[i]! + (slow[i]! + slow[i + 1]!) / 2 / PIECES);
  const seconds = gone[PIECES]!;
  return {
    seconds,
    at(share) {
      if (share <= 0 || share >= 1 || seconds < 1e-6) return Math.min(1, Math.max(0, share));
      const wanted = share * seconds;
      const i = Math.max(0, gone.findIndex((by, i) => i > 0 && by >= wanted) - 1);
      const [begins, ends] = [slow[i]!, slow[i + 1]!];
      const left = (wanted - gone[i]!) * PIECES;
      // From `begins` to `ends`, it gets evenly slower or faster.
      const on = (2 * left) / Math.max(1e-12, begins + Math.sqrt(Math.max(0, begins * begins + 2 * (ends - begins) * left)));
      return (i + Math.min(1, on)) / PIECES;
    },
  };
}

/** From how far away a moment is best seen as a whole, for rows of shares of the slider and log distances. */
export function awayAt(away: readonly (readonly [share: number, logDistance: number])[], share: number): number {
  const next = away.findIndex(([at]) => at >= share);
  if (next < 0) return away.at(-1)![1];
  if (next === 0) return away[0]![1];
  const [[from, low], [to, high]] = [away[next - 1]!, away[next]!];
  return low + (high - low) * smoothstep((share - from) / (to - from));
}
