import { Quaternion, Vector3, Vector4 } from 'three';
import { Bodies, type Body } from '@universe/layers';
import { seededRandom } from '../clouds';
import { anyTurn, between, bodyAt, packed, wallAt, type Crowd } from './crowd';
import { ball, RED_CELL, redCell, shaped, whiteCell } from './shapes';

/** Plasma, the clear yellow liquid between the cells, with so much blood behind it. */
export const PLASMA = 0x5a1408;

/** Of a red cell: more light gets through its middle, where it is thin. */
const RED_LOOK = /* glsl */ `
  float out_ = length(own.xy);
  clear = 0.85 - 0.35 * smoothstep(0.2, 0.8, out_);
  gloss = 0.42;
  vec3 color = mix(vec3(0.6, 0.085, 0.045), vec3(0.4, 0.016, 0.012), smoothstep(0.1, 0.75, out_));
  // No two hold quite as much oxygen.
  color *= mix(vec3(0.8, 0.8, 1.0), vec3(1.15, 1.1, 0.95), trait.w);
  bump = rough(own * 9.0 + trait.xyz * 40.0, 0.05);
  return color;`;
/** Each is bent in its own way, and its skin flickers with the warmth. */
const RED_BENDS = /* glsl */ `
  float fold = 0.75 * (trait.x - 0.35);
  float cup = 0.3 * (trait.y - 0.5);
  own.z += fold * (own.x * own.x - 0.3) + cup * (dot(own.xy, own.xy) - 0.5);
  normal.xy -= normal.z * (vec2(2.0 * fold * own.x, 0.0) + 2.0 * cup * own.xy);
  float ripple = 6.5 * own.x + 4.0 * own.y + 7.0 * time * (0.8 + 0.4 * trait.z) + 40.0 * trait.y;
  own.z += 0.012 * sin(ripple);
  normal.xy -= normal.z * 0.012 * cos(ripple) * vec2(6.5, 4.0);
  normal = normalize(normal);`;
const PLATELET_LOOK = /* glsl */ `
  clear = 0.8;
  gloss = 0.5;
  bump = rough(own * 6.0 + trait.xyz * 40.0, 0.08);
  return mix(vec3(0.72, 0.62, 0.52), vec3(0.55, 0.4, 0.42), uneven(own * 4.0 + 9.0));`;

/** Folds and little fingers all over it, that never quite rest. */
const WHITE_LOOK = /* glsl */ `
  clear = 0.75;
  gloss = 0.3;
  bump = rough(own * 16.0, 0.28) + rough(own * 34.0, 0.12);
  return mix(vec3(0.6, 0.56, 0.7), vec3(0.8, 0.76, 0.78), mark);`;
const WHITE_BENDS = /* glsl */ `
  own *= 1.0 + 0.018 * sin(5.0 * own.x + 3.0 * own.y + 0.9 * time) + 0.014 * sin(6.0 * own.y - 4.0 * own.z - 1.3 * time);`;

interface Cell {
  at: Vector3;
  turn: Quaternion;
  /** Above the wall. */
  high: number;
  size: number;
  /** Radians in a second, around its own axis. */
  spin: Vector3;
  /** The one that it sticks to, in a stack like coins. */
  behind: Cell | null;
  platelet: boolean;
  phase: number;
}

/** Micrometres from the middle to where cells come into view, and to where they are gone. */
const FIELD = 44;
/** How far the middles of two cells keep apart, and from one in a stack to the next. */
const APART = 5;
const STACKED = 2.35;
/** Micrometres in a second. */
const FLOW = 5;

/**
 * Red cells and platelets in a drop of blood, as they drift along with it, turn over and push each other aside. The one in
 * the middle that is cut open stays.
 */
export function bloodFlow(thing: 'blood' | 'white', depth: number, free: number, seed: number): Crowd {
  const random = seededRandom(seed);
  const cells: Cell[] = [];
  const add = (at: Vector3, high: number, behind: Cell | null, platelet = false): Cell => {
    const cell: Cell = {
      at, high, behind, platelet,
      turn: behind ? behind.turn.clone() : anyTurn(random),
      size: platelet ? 1.1 + 0.4 * random() : RED_CELL * (0.93 + 0.14 * random()),
      spin: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(platelet ? 1.6 : 0.9),
      phase: random() * 2 * Math.PI,
    };
    cells.push(cell);
    return cell;
  };
  const middles = packed({ most: 290, reach: FIELD, apart: 4.4, above: 5.4, below: 0, depth, free, random });
  for (let i = 0; i < middles.length; i++) {
    const at = middles[i]!;
    let last = add(at, at.z - wallAt(at.x, at.y, depth), null);
    // Red cells of humans like to stick to each other with their flat sides, until something pulls them apart.
    for (let more = random() < 0.13 ? 2 + Math.floor(3 * random()) : 0; more > 0 && i + 1 < middles.length; more--) {
      i++;
      last = add(last.at.clone().add(new Vector3(0, 0, STACKED).applyQuaternion(last.turn)), last.high, last);
    }
  }
  for (const at of packed({ most: 16, reach: FIELD, apart: 9, above: 4, below: -1, depth, free, random })) add(at, at.z - wallAt(at.x, at.y, depth), null, true);

  const bodyOf = ({ at, size, turn }: Cell): Body => bodyAt(at, size, random, turn);
  const [reds, platelets] = [cells.filter(({ platelet }) => !platelet), cells.filter(({ platelet }) => platelet)];
  const common = { haze: PLASMA, thick: 0.55, depth };
  const red = new Bodies({ shape: redCell(26, 8), simple: { shape: redCell(16, 5), from: 90 }, bodies: reds.map(bodyOf), look: RED_LOOK, bend: RED_BENDS, ...common });
  const small = new Bodies({
    // Flat, and since the blood has met something other than a vessel, with a few feet.
    shape: shaped(ball(5), ({ x, y, z }) => ({ far: (0.42 + 0.5 * (1 - z * z) ** 2) * (1 + 0.42 * Math.max(0, Math.cos(5 * Math.atan2(y, x) + 0.8 * Math.sin(3 * Math.atan2(y, x)))) ** 6 * (1 - z * z) ** 3) })),
    bodies: platelets.map(bodyOf), look: PLATELET_LOOK, ...common,
  });

  // The one in the middle stays, and one goes into it. The red one lies flat, and one gets in where it is thinnest.
  const one = thing === 'blood'
    ? new Bodies({ shape: redCell(64, 20), bodies: [{ at: new Vector3(0, 0, 2.9), size: RED_CELL, turn: new Vector4(0.06, 0.04, 0, 0.997), trait: new Vector4(0.42, 0.55, 0.3, 0.6) }], look: RED_LOOK, bend: RED_BENDS, ...common })
    : new Bodies({ shape: whiteCell(26), bodies: [{ at: new Vector3(0, 0, 2.2), size: 6.1, turn: new Vector4(0, 0, 0, 1), trait: new Vector4(0.5, 0.5, 0.5, 0.5) }], look: WHITE_LOOK, bend: WHITE_BENDS, ...common });
  const [gap, push, spun, target] = [new Vector3(), new Vector3(), new Quaternion(), new Quaternion()];
  const write = () => {
    for (const [bodies, own] of [[red, reds], [small, platelets]] as const) {
      own.forEach(({ at, size, turn }, i) => bodies.put(i, at, size, turn.x, turn.y, turn.z, turn.w));
      bodies.moved();
    }
  };
  const step = (seconds: number, time: number) => {
    for (const cell of cells) {
      const { at, turn, spin, behind, phase } = cell;
      // Blood sticks to what is below it, so it flows faster higher up. It never flows quite evenly.
      const speed = FLOW * (0.35 + 0.2 * cell.high) * (1 + 0.35 * Math.sin(0.13 * at.y + 0.21 * time));
      at.x += speed * seconds;
      at.y += FLOW * 0.3 * Math.sin(0.09 * at.x + 0.17 * time + 0.05 * at.y) * seconds;
      // Molecules of water keep bumping into it.
      const jolt = 0.42 * Math.sqrt(seconds);
      at.x += jolt * (random() - random());
      at.y += jolt * (random() - random());
      cell.high = Math.min(6.4, Math.max(0.2, cell.high + jolt * 0.6 * (random() - random())));
      if (behind) {
        // Along with the one before it, a little loose.
        gap.set(0.25 * Math.sin(phase + time), 0.25 * Math.cos(phase + 0.8 * time), STACKED).applyQuaternion(behind.turn).add(behind.at);
        at.lerp(gap, Math.min(1, 6 * seconds));
        turn.slerp(target.copy(behind.turn), Math.min(1, 5 * seconds));
        cell.high = behind.high;
      } else {
        // What flows faster above than below makes it roll over.
        const roll = 0.5 + 0.35 * Math.sin(phase + 0.3 * time);
        gap.set(spin.x, spin.y + roll, spin.z);
        const angle = gap.length() * seconds;
        turn.premultiply(spun.setFromAxisAngle(gap.normalize(), angle)).normalize();
      }
      if (at.x > FIELD + 3) {
        // Out of sight. It comes in again on the other side.
        const width = 2 * (FIELD + 3);
        for (const one of behind ? [] : [cell, ...cells.filter((other) => stackOf(other) === cell && other !== cell)]) {
          one.at.x -= width;
          one.at.y = -one.at.y;
        }
      }
      if (Math.abs(at.y) > FIELD) at.y -= Math.sign(at.y) * seconds * 6;
    }
    for (let i = 0; i < cells.length; i++) {
      const one = cells[i]!;
      const far = Math.hypot(one.at.x, one.at.y);
      if (far < free + 1) {
        // Around the one in the middle.
        const away = Math.min(1, (free + 1 - far) * 4 * seconds) / Math.max(far, 0.1);
        one.at.y += (one.at.y === 0 ? 0.1 : one.at.y) * away * 1.6;
        one.at.x += one.at.x * away * 0.5;
      }
      for (let j = i + 1; j < cells.length; j++) {
        const other = cells[j]!;
        const wide = (one.platelet ? 0.32 : 0.5) + (other.platelet ? 0.32 : 0.5);
        gap.subVectors(one.at, other.at);
        const room = APART * wide;
        const squared = gap.x * gap.x + gap.y * gap.y + gap.z * gap.z * 1.6;
        if (squared >= room * room || stackOf(one) === stackOf(other)) continue;
        const apart = Math.sqrt(squared) || 0.01;
        push.copy(gap).multiplyScalar(((room - apart) / apart) * Math.min(0.5, 2.2 * seconds));
        one.at.add(push);
        other.at.sub(push);
        const lift = 0.5 * push.z;
        one.high = Math.min(6.4, Math.max(0.2, one.high + lift));
        other.high = Math.min(6.4, Math.max(0.2, other.high - lift));
      }
    }
    for (const cell of cells) if (!cell.behind) cell.at.z = wallAt(cell.at.x, cell.at.y, depth) + cell.high;
  };
  const stackOf = (cell: Cell): Cell => {
    let first = cell;
    while (first.behind) first = first.behind;
    return first;
  };
  // They have pushed each other aside before anybody comes to look.
  let clock = 0;
  for (; clock < 3; clock += 0.05) step(0.05, clock);
  write();

  return {
    thing,
    within: 'grain',
    objects: [red.mesh, small.mesh, one.mesh],
    update({ shown, metres, seconds, light, up, brightness }) {
      const there = shown * between(metres, 5e-4, 2.4e-6);
      if (there > 0 && seconds > 0) {
        for (let left = Math.min(seconds, 0.25); left > 1e-4; left -= 0.04) {
          clock += Math.min(left, 0.04);
          step(Math.min(left, 0.04), clock);
        }
        write();
      }
      const view = { light, up, brightness, time: clock, away: metres * 1e6, reach: FIELD };
      for (const bodies of [red, small]) bodies.show({ shown: there, ...view });
      one.show({ shown: there * (thing === 'white' ? between(metres, 1, 2.1e-5, 0.2) : between(metres, 1, 3.5e-6, 0.2)), ...view });
      return red.mesh.visible;
    },
  };
}

