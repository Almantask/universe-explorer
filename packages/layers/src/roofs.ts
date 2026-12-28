import { ShapeUtils, Vector2 } from 'three';

/**
 * Raises roofs over any outline. The sides move inwards together, like water draining from a pond,
 * and the roof rises as they go. Where two of them meet there is a ridge, a hip or a valley.
 * A side that stays where it is becomes a gable.
 */
export interface RoofPlan {
  /** Metres inwards and metres up: how high the roof is where the sides have come so far. It starts at 0, 0, and ends flat after the last one. */
  profile: readonly (readonly [inwards: number, up: number])[];
  /** How fast each side moves compared with the others, for each step of the profile. */
  speeds: readonly (readonly number[])[];
}

/** Corners as x, y, z, three for each triangle, anticlockwise from outside. */
export interface Roof {
  slopes: number[];
  /** Upright pieces over the sides that did not move. */
  gables: { side: number; corners: number[] }[];
  /** Where it is highest. */
  peak: readonly [x: number, y: number, z: number];
  /** How far the sides came. */
  depth: number;
  /** How each corner moves at first, for each metre: the other way, it leads to the edge of an overhanging roof. */
  drift: [number, number][];
}

/** Closer than this, in metres, two corners are the same. */
const SAME = 0.02;
const MOST_EVENTS = 400;

interface Side {
  /** Its number in the outline, and its direction. */
  side: number;
  dx: number;
  dy: number;
  /** Where it starts now, and how fast that corner moves. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  next: Side;
  before: Side;
  /** The two ends and the height where the piece of roof that is being drawn began. */
  from: { ax: number; ay: number; bx: number; by: number; z: number; still: boolean };
}

/**
 * `rings` are outlines in metres, x east and y north, the first anticlockwise from above and
 * holes clockwise. Gives null where that does not work out, as with outlines that cross themselves.
 */
export function raiseRoof(rings: readonly (readonly number[])[], { profile, speeds }: RoofPlan): Roof | null {
  const slopes: number[] = [];
  const gables: Roof['gables'] = [];
  const drift: [number, number][] = [];
  const alive = new Set<Side>();
  let [time, step, area] = [0, 0, 0];
  const last = profile.length - 1;
  const heightAt = (t: number): number => {
    const [[t0, z0], [t1, z1]] = [profile[step]!, profile[Math.min(last, step + 1)]!];
    return t1 > t0 ? z0 + ((z1 - z0) * (t - t0)) / (t1 - t0) : z0;
  };
  const speedOf = ({ side }: Side): number => speeds[Math.min(step, speeds.length - 1)]![side]!;

  let number = 0;
  for (const ring of rings) {
    const count = ring.length / 2;
    const sides = Array.from({ length: count }, (_, i): Side => {
      const [x, y] = [ring[i * 2]!, ring[i * 2 + 1]!];
      const [bx, by] = [ring[((i + 1) % count) * 2]!, ring[((i + 1) % count) * 2 + 1]!];
      const length = Math.hypot(bx - x, by - y);
      area += (x * by - bx * y) / 2;
      return { side: number++, dx: (bx - x) / length, dy: (by - y) / length, x, y, vx: 0, vy: 0, from: { ax: x, ay: y, bx, by, z: 0, still: true } } as Side;
    });
    sides.forEach((side, i) => {
      side.next = sides[(i + 1) % count]!;
      side.before = sides[(i + count - 1) % count]!;
      alive.add(side);
    });
  }
  let covered = 0;
  let peak: [number, number, number] = [0, 0, 0];

  /** Draws what a side has swept over since the last time. */
  const draw = (side: Side) => {
    const { ax, ay, bx, by, z } = side.from;
    const [cx, cy, dx, dy, high] = [side.next.x, side.next.y, side.x, side.y, heightAt(time)];
    side.from = { ax: dx, ay: dy, bx: cx, by: cy, z: high, still: speedOf(side) === 0 };
    if (high - z < 1e-6 && Math.hypot(cx - bx, cy - by) + Math.hypot(dx - ax, dy - ay) < 1e-6) return;
    if (high > peak[2]) peak = [(cx + dx) / 2, (cy + dy) / 2, high];
    const corners: number[] = [];
    if (Math.hypot(bx - ax, by - ay) > 1e-4) corners.push(ax, ay, z, bx, by, z, cx, cy, high);
    if (Math.hypot(cx - dx, cy - dy) > 1e-4) corners.push(ax, ay, z, cx, cy, high, dx, dy, high);
    // How far it leans tells a gable from a slope.
    const swept = ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay) + (cx - ax) * (dy - ay) - (dx - ax) * (cy - ay)) / 2;
    if (Math.abs(swept) < 1e-3) {
      if (corners.length && high - z > 1e-6) gables.push({ side: side.side, corners });
      return;
    }
    covered += swept;
    slopes.push(...corners);
  };

  /** Works out how all corners move from here on. Where that changes, a new piece of roof begins. */
  const steer = (all: boolean): boolean => {
    const turned = new Set<Side>();
    for (const side of alive) {
      const { before } = side;
      const across = before.dx * side.dy - side.dx * before.dy;
      const [p, q] = [speedOf(before), speedOf(side)];
      let [vx, vy] = [0, 0];
      const along = before.dx * side.dx + before.dy * side.dy;
      if (along > 0 && Math.abs(across) < 0.03) {
        // Two sides in line can only move together.
        if (Math.abs(p - q) > 0.01) return false;
        [vx, vy] = [-side.dy * q, side.dx * q];
      } else if (Math.abs(across) < 1e-3) {
        // Two sides that are about to meet all along.
        [vx, vy] = [(-side.dy * (q - p)) / 2, (side.dx * (q - p)) / 2];
      } else {
        [vx, vy] = [(p * side.dx - q * before.dx) / across, (p * side.dy - q * before.dy) / across];
      }
      if (all || !(Math.hypot(vx - side.vx, vy - side.vy) < 1e-6)) {
        turned.add(side).add(before);
        [side.vx, side.vy] = [vx, vy];
      }
    }
    for (const side of turned) draw(side);
    return true;
  };

  const leave = (side: Side) => {
    draw(side);
    side.before.next = side.next;
    side.next.before = side.before;
    alive.delete(side);
  };

  /** Takes out sides that have shrunk to nothing, and rings that have closed. */
  const tidy = () => {
    for (let again = true; again; ) {
      again = false;
      for (const side of alive) {
        if (!alive.has(side)) continue;
        const { next } = side;
        if (next === side || next.next === side) {
          // Two sides that lie on each other: a ridge.
          for (const one of new Set([side, next])) {
            draw(one);
            alive.delete(one);
          }
          again = true;
          continue;
        }
        const length = (next.x - side.x) * side.dx + (next.y - side.y) * side.dy;
        if (length < SAME) {
          leave(side);
          again = true;
          continue;
        }
        // A spike without width.
        if (side.dx * next.dx + side.dy * next.dy < -0.9995 && Math.abs((next.next.x - side.x) * side.dy - (next.next.y - side.y) * side.dx) < SAME) {
          const other = (next.next.x - next.x) * next.dx + (next.next.y - next.y) * next.dy;
          draw(side);
          draw(next);
          if (length > other) {
            alive.delete(next);
            side.next = next.next;
            side.next.before = side;
          } else {
            alive.delete(side);
            [next.x, next.y] = [side.x, side.y];
            next.before = side.before;
            next.before.next = next;
          }
          for (const one of [side, next]) one.from = { ax: one.x, ay: one.y, bx: one.next.x, by: one.next.y, z: heightAt(time), still: false };
          again = true;
        }
      }
    }
  };

  if (!steer(true)) return null;
  for (const { vx, vy } of alive) drift.push([vx, vy]);

  for (let events = 0; alive.size > 0; events++) {
    if (events > MOST_EVENTS) return null;
    if (step >= last && profile.length > 1) break;
    const until = profile[step + 1]?.[0] ?? Infinity;
    let wait = until - time;
    let split: { corner: Side; wall: Side } | null = null;
    for (const side of alive) {
      const closing = (side.vx - side.next.vx) * side.dx + (side.vy - side.next.vy) * side.dy;
      if (closing > 1e-9) {
        const length = (side.next.x - side.x) * side.dx + (side.next.y - side.y) * side.dy;
        const after = Math.max(0, length / closing);
        if (after < wait) [wait, split] = [after, null];
      }
      // Only a corner that points inwards can run into a side across from it.
      if (side.before.dx * side.dy - side.dx * side.before.dy > -0.03) continue;
      for (const wall of alive) {
        if (wall === side || wall === side.before || wall.next === side.before || side.next === wall) continue;
        const [nx, ny] = [-wall.dy, wall.dx];
        const away = (side.x - wall.x) * nx + (side.y - wall.y) * ny;
        const speed = speedOf(wall) - (side.vx * nx + side.vy * ny);
        if (away < -SAME || speed < 1e-9) continue;
        const after = Math.max(0, away / speed);
        if (after >= wait) continue;
        const [x, y] = [side.x + side.vx * after, side.y + side.vy * after];
        const start = (x - wall.x - wall.vx * after) * wall.dx + (y - wall.y - wall.vy * after) * wall.dy;
        const end = (wall.next.x + wall.next.vx * after - x) * wall.dx + (wall.next.y + wall.next.vy * after - y) * wall.dy;
        if (start < -SAME || end < -SAME) continue;
        [wait, split] = [after, { corner: side, wall }];
      }
    }
    if (!Number.isFinite(wait)) return null;
    for (const side of alive) {
      side.x += side.vx * wait;
      side.y += side.vy * wait;
    }
    time += wait;
    if (split) {
      const { corner, wall } = split;
      const { before } = corner;
      draw(wall);
      const rest: Side = { ...wall, x: corner.x, y: corner.y, vx: NaN, vy: NaN, next: wall.next, before, from: { ...wall.from, ax: corner.x, ay: corner.y } };
      wall.from.bx = corner.x;
      wall.from.by = corner.y;
      wall.next.before = rest;
      before.next = rest;
      wall.next = corner;
      corner.before = wall;
      alive.add(rest);
    }
    tidy();
    if (time >= until - 1e-9) {
      // Up to here the old slope counts.
      for (const side of alive) draw(side);
      step++;
      if (step >= last) break;
    }
    if (alive.size && !steer(false)) return null;
  }

  const top = heightAt(time);
  if (alive.size > 0) {
    const flat = cap(alive);
    for (const [x, y] of flat) slopes.push(x, y, top);
    for (let i = 0; i < flat.length; i += 3) covered += ((flat[i + 1]![0] - flat[i]![0]) * (flat[i + 2]![1] - flat[i]![1]) - (flat[i + 2]![0] - flat[i]![0]) * (flat[i + 1]![1] - flat[i]![1])) / 2;
  }
  if (!(Math.abs(covered - area) < 0.02 * area + 0.3)) return null;
  return { slopes, gables, peak, depth: time, drift };
}

/** What is still open at the top, as corners of level triangles. */
function cap(alive: Set<Side>): [number, number][] {
  const left = new Set(alive);
  const rings: Vector2[][] = [];
  for (const first of alive) {
    if (!left.has(first)) continue;
    const ring: Vector2[] = [];
    for (let side = first; left.delete(side); side = side.next) ring.push(new Vector2(side.x, side.y));
    rings.push(ring);
  }
  const outer = rings.filter((ring) => ShapeUtils.area(ring) > 0);
  const holes = rings.filter((ring) => ShapeUtils.area(ring) < 0);
  return outer.flatMap((ring) => {
    const inside = outer.length === 1 ? holes : holes.filter(([corner]) => contains(ring, corner!));
    return flatRoof([ring, ...inside]);
  });
}

function contains(ring: Vector2[], { x, y }: Vector2): boolean {
  let inside = false;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  });
  return inside;
}

/** Cuts a shape with holes into triangles that run anticlockwise. */
export function flatRoof([ring, ...holes]: Vector2[][]): [number, number][] {
  const all = [ring!, ...holes].flat();
  return ShapeUtils.triangulateShape(ring!, holes).flatMap(([i, j, k]): [number, number][] => {
    const [a, b, c] = [all[i!]!, all[j!]!, all[k!]!];
    const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (area === 0) return [];
    return (area > 0 ? [a, b, c] : [a, c, b]).map(({ x, y }) => [x, y]);
  });
}

export const asPoints = (ring: ArrayLike<number>): Vector2[] => Array.from({ length: ring.length / 2 }, (_, i) => new Vector2(ring[i * 2], ring[i * 2 + 1]));
