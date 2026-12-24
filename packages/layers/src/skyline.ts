import { Quaternion, Vector3 } from 'three';
import { EQUATOR_RADIUS, locate, smoothstep } from '@universe/engine';
import { toMap } from './mercator';

const DIRECTIONS = 72;
/** Distances looked at: from 2 m to about 25 km, each 12% farther than the last. */
const STEPS = Array.from({ length: 84 }, (_, i) => 2 * 1.12 ** i);
/** Metres to stay above anything on the way. */
const MARGIN = 2.5;
const STEEPEST = 1.45;

/**
 * How steeply the camera has to look down on a place, in each direction and
 * from each distance, for no building or hill to be in the way.
 *
 * `axes` turns level axes at the place (z up) into the planet frame, and
 * `surfaceAt` gives the height of the roof or ground at a place on the map.
 */
export function skyline(anchor: Vector3, axes: Quaternion, surfaceAt: (u: number, v: number) => number) {
  const { height } = locate(anchor);
  const point = new Vector3();
  return lookout(axes, (direction, reach) => {
    const { u, v } = toMap(locate(point.copy(anchor).addScaledVector(direction, reach)));
    return surfaceAt(u, v) - height - reach ** 2 / (2 * EQUATOR_RADIUS);
  });
}

/** The same on any body. `riseAt` tells how far the ground reaches above the level of the place, some metres away in a direction. */
export function lookout(axes: Quaternion, riseAt: (direction: Vector3, reach: number) => number) {
  const angles = new Float32Array(DIRECTIONS * STEPS.length);
  for (let d = 0; d < DIRECTIONS; d++) {
    const yaw = (d / DIRECTIONS) * 2 * Math.PI;
    const direction = new Vector3(Math.sin(yaw), -Math.cos(yaw), 0).applyQuaternion(axes);
    STEPS.forEach((reach, s) => {
      angles[d * STEPS.length + s] = Math.min(STEEPEST, Math.max(0, Math.atan2(riseAt(direction, reach) + MARGIN, reach)));
    });
  }
  // Things are wider than the lines that hit them, so count each one for its neighbours too.
  const wide = angles.map((_, i) => {
    const s = i % STEPS.length;
    const d = (i - s) / STEPS.length;
    return Math.max(...[-1, 0, 1].map((n) => angles[((d + n + DIRECTIONS) % DIRECTIONS) * STEPS.length + s]!));
  });

  return (yaw: number, log: number): number => {
    const turn = ((yaw / (2 * Math.PI)) % 1 + 1) % 1 * DIRECTIONS;
    const d = Math.floor(turn) % DIRECTIONS;
    const share = turn - Math.floor(turn);
    const reach = 10 ** log;
    let lowest = 0;
    for (let s = 0; s < STEPS.length; s++) {
      const ratio = reach / STEPS[s]!;
      if (ratio < 0.5) break;
      // Start rising well before reaching something, and forget about it once it is far below.
      const weight = smoothstep((ratio - 0.5) / 0.4) * (1 - smoothstep(Math.log10(ratio) - 1));
      const angle = wide[d * STEPS.length + s]! * (1 - share) + wide[((d + 1) % DIRECTIONS) * STEPS.length + s]! * share;
      lowest = Math.max(lowest, angle * weight);
    }
    return lowest;
  };
}
