import { Vector3 } from 'three';
import { mix, smooth } from './chance';
import { childAt, PLACES, strikeAt, tellerAt, WORK, type Somebody } from './hearth';
import { footTurn, handTurn, type Hold, type Pose } from './people';

/*
 * How everybody around the fire sits, stands and moves. In the axes of each of them, as if they were 1.65 metres tall: x ahead,
 * y to their left, z up.
 */

type Three = readonly [number, number, number];
const arm = (side: 1 | -1, at: Three, along: Three, palm: Three, elbow: Three = [-0.35, 0.8 * side, -0.7]): Hold => ({ at, turn: handTurn(side, along, palm), side: elbow });
const foot = (side: 1 | -1, at: Three, out = 0.2, down = 0, knee: Three = [1, 0.12 * side, 0.1]): Hold => ({ at, turn: footTurn(side * out, down), side: knee });
/** Something that sways a little by itself. */
const sway = (breeze: number, own: number) => Math.sin(0.7 * breeze + own) + 0.5 * Math.sin(1.13 * breeze + 2.3 * own);

/** On a stone, with both feet on the ground. */
const SEATED = (hips: number): Pick<Pose, 'hips' | 'legs'> => ({ hips, legs: [foot(1, [0.44, 0.2, 0.078], 0.28, 0, [0.3, 0.42, 1]), foot(-1, [0.38, -0.17, 0.078], 0.22, 0, [0.3, -0.42, 1])] });

const POSES: Record<Somebody, (on: number, breeze: number) => Pose> = {
  watcher: (on, breeze) => {
    const s = 0.01 * sway(breeze, 1);
    // Towards the end, somebody who keeps watch looks back to the fire.
    const back = smooth(on, 0.5, 0.6) * (1 - smooth(on, 0.72, 0.8));
    return {
      hips: 0.945, lean: -0.02, bend: 0.04, sway: 0.03 + s, twist: -0.1 - 0.35 * back, nod: 0.02, turn: 0.25 * Math.sin(5 * on) - 0.7 * back, tilt: 0, look: [0.1, 0], closed: 0,
      arms: [arm(1, [0.06, 0.43, 0.955], [0.35, 0.7, -0.5], [-0.1, -0.45, -0.85], [-0.6, 0.8, 0.1]), arm(-1, [0.17, -0.37, 1.12], [0.96, 0.2, 0], [-0.2, 0.97, 0], [-0.5, -0.7, -0.6])],
      legs: [foot(1, [0.05, 0.115, 0.078], 0.22), foot(-1, [-0.06, -0.13, 0.078], 0.3)],
    };
  },
  small: (on, breeze) => {
    const s = 0.02 * sway(breeze, 4);
    // Points at something out on the plain.
    const points = smooth(on, 0.14, 0.19) * (1 - smooth(on, 0.4, 0.47));
    return {
      hips: 0.94, lean: 0, bend: 0.04, sway: s, twist: 0.12 * points, nod: -0.05, turn: mix(-0.1, 0.12, points) - 0.5 * smooth(on, 0.3, 0.36) * (1 - smooth(on, 0.4, 0.46)), tilt: 0.06, look: [0, 0.05], closed: 0,
      arms: [
        arm(1, [mix(0.05, 0.5, points), mix(0.24, 0.24, points), mix(0.83, 1.28, points)], [mix(0.15, 0.97, points), 0.05, mix(-1, 0.12, points)], [0, -0.6, mix(-0.1, -0.8, points)], [-0.3, 0.6, -0.8]),
        arm(-1, [0.07, -0.225, 0.835], [0.2, 0.02, -1], [0, 1, 0]),
      ],
      legs: [foot(1, [0.03, 0.1, 0.078]), foot(-1, [-0.02, -0.11, 0.078], 0.3)],
    };
  },
  maker: (on, breeze) => {
    const { up, since, count } = strikeAt(on);
    // After some blows she turns the stone over and looks at it.
    const looks = Math.max(...[0.262, 0.415].map((when) => smooth(on, when - 0.014, when - 0.004) * (1 - smooth(on, when + 0.012, when + 0.022))), smooth(on, 0.6, 0.64));
    const hit = Math.exp(-since / 0.0022) * 0.006;
    const roll = 0.35 * Math.sin(2.1 * count) * (1 - looks) + 0.9 * looks;
    const [x, y, z] = WORK;
    return {
      ...SEATED(0.52), lean: 0.06, bend: 0.52 - 0.04 * up - 0.06 * looks, sway: 0.02, twist: 0.02 + 0.1 * up, nod: 0.36 - 0.12 * looks, turn: 0.04 + 0.05 * up, tilt: 0.05 * Math.sin(1.7 * count) + 0.004 * sway(breeze, 2), look: [0.02, -0.34 + 0.08 * looks], closed: 0,
      arms: [
        arm(1, [x - 0.035, y + 0.085, z - 0.055 - hit + 0.1 * looks], [0.42, -0.86, 0.1 + 0.2 * looks], [0.15 * roll, 0.12 + 0.3 * roll, 1], [-0.45, 0.8, -0.6]),
        arm(-1, [x - 0.1 - 0.03 * up, y - 0.085 - 0.07 * up, z + 0.075 + 0.17 * up], [mix(0.62, 0.5, up), mix(0.62, 0.45, up), mix(-0.42, 0.62, up)], [mix(0.35, 0.7, up), mix(0.25, 0.4, up), mix(-0.92, -0.45, up)], [-0.4, -0.85, -0.45]),
      ],
    };
  },
  teller: (on, breeze) => {
    const [la, ll, lu, ra, rr, ru, turn, nod, bend] = tellerAt(on) as [number, number, number, number, number, number, number, number, number];
    const s = 0.012 * sway(breeze, 7);
    const lifted = (up: number) => smooth(up, 0.68, 1.05);
    const hand = (side: 1 | -1, ahead: number, aside: number, up: number) => {
      const l = lifted(up);
      return arm(side, [ahead, side * aside, up + s * l], [mix(0.8, 0.5, l), side * mix(-0.25, 0.3, l), mix(-0.25, 0.75, l)], [mix(0, 0.5, l), side * mix(0, -0.75, l), mix(-1, -0.2, l)], [-0.3, 0.9 * side, -0.6]);
    };
    return { ...SEATED(0.47), lean: 0.05, bend, sway: s, twist: 0.4 * turn, nod, turn: 0.6 * turn, tilt: 0.05, look: [0.1 * turn, -0.05], closed: 0, arms: [hand(1, la, ll, lu), hand(-1, ra, rr, ru)] };
  },
  child: (on, breeze) => {
    const [turn, nod, side, up, bend, pokes] = childAt(on) as [number, number, number, number, number, number];
    const s = 0.012 * sway(breeze, 3);
    return {
      hips: 0.2, lean: 0.12, bend, sway: s, twist: 0.3 * turn, nod, turn: 0.7 * turn, tilt: 0.05 * Math.sin(3 * on), look: [side, up], closed: 0,
      legs: [foot(1, [0.36, -0.06, 0.075], -0.9, 0.35, [0.35, 1, 0.55]), foot(-1, [0.27, 0.1, 0.07], -0.9, 0.35, [0.35, -1, 0.55])],
      arms: [
        arm(1, [0.34, 0.24, 0.36], [0.75, -0.55, -0.35], [0.1, -0.15, -1], [-0.35, 1, -0.35]),
        arm(-1, [mix(0.36, 0.43, pokes), -0.21, mix(0.4, 0.37, pokes) + 0.4 * s], [0.82, 0.42, -0.38], [-0.3, 0.9, 0.3], [-0.35, -1, -0.45]),
      ],
    };
  },
  tender: (on, breeze) => {
    const s = 0.01 * sway(breeze, 9);
    // Lays a branch on the fire.
    const lays = smooth(on, 0.46, 0.53) * (1 - smooth(on, 0.57, 0.63));
    return {
      hips: 0.4, lean: 0.02, bend: 0.3 + 0.2 * lays, sway: s, twist: 0.12 + 0.25 * lays, nod: 0.1, turn: 0.1 - 0.35 * smooth(on, 0.6, 0.68), tilt: 0, look: [0, -0.08], closed: 0,
      legs: [foot(1, [0.36, 0.14, 0.078], 0.15, 0, [0.6, 0.15, 1]), foot(-1, [-0.4, -0.13, 0.1], 0.1, 1.05, [1, -0.1, -0.6])],
      arms: [
        arm(1, [0.36, 0.17, 0.58], [0.75, -0.35, -0.5], [0.05, -0.25, -1], [-0.5, 0.9, -0.2]),
        arm(-1, [mix(0.36, 0.56, lays), mix(-0.22, -0.12, lays), mix(0.56, 0.5, lays) + s], [0.86, 0.28, -0.3], [-0.2, 0.9, 0.2], [-0.5, -0.9, -0.4]),
      ],
    };
  },
};
export const poseOf = (who: Somebody, on: number, breeze: number): Pose => POSES[who](on, breeze);
export const placeOf = (who: Somebody, high: number, into = new Vector3()): Vector3 => into.set(PLACES[who].at[0], PLACES[who].at[1], high);
