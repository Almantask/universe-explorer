import { Matrix4, Quaternion, Vector3, Vector4 } from 'three';
import { Bodies, type Body } from '@universe/layers';
import { seededRandom } from '../clouds';
import { anyTrait, between, fourOf, wallAt, type Crowd } from './crowd';
import { ball, lump, moleculeShape, REACH, rod, shaped } from './shapes';

/** The clear fluid in the cell of a leaf. */
const SAP = 0x24401a;

/** Green lenses. The dark spots in them are stacks of membranes full of chlorophyll. */
const CHLOROPLAST_LOOK = /* glsl */ `
  clear = 0.9;
  gloss = 0.4;
  vec3 cell = own * vec3(12.0, 12.0, 16.0) + trait.xyz * 30.0;
  float stacks = smoothstep(0.35, 0.85, uneven(cell));
  // A grain of starch or two shows through.
  float starch = smoothstep(0.34, 0.2, distance(own.xy, 0.9 * (trait.xy - 0.5))) * step(0.4, trait.z);
  bump = rough(cell, 0.06) + rough(own * 5.0 + trait.xyz * 20.0, 0.16);
  vec3 color = mix(vec3(0.12, 0.33, 0.04), vec3(0.03, 0.15, 0.012), stacks);
  return mix(color, vec3(0.24, 0.42, 0.13), 0.45 * starch) * (0.8 + 0.35 * trait.w);`;
const GRANULE_LOOK = /* glsl */ `
  clear = 0.85;
  gloss = 0.5;
  bump = rough(own * 5.0 + trait.xyz * 30.0, 0.03);
  return mix(vec3(0.62, 0.66, 0.42), vec3(0.66, 0.52, 0.3), trait.x);`;

interface Drifter {
  /** How far from the middle it goes round, where on the way it is, and how high above the wall. */
  out: number;
  turn: number;
  high: number;
  size: number;
  pace: number;
  phase: number;
  green: boolean;
}

/** What streams around in a living cell of a leaf: green bodies, power plants and bubbles, all in the thin layer of fluid along its wall. */
export function leafStream(depth: number): Crowd {
  const random = seededRandom(81);
  const all = Array.from({ length: 118 }, (_, i): Drifter => {
    const green = i < 9;
    return {
      green, out: green ? 6.4 + 5.5 * random() : 2.4 + 8.8 * Math.sqrt(random()), turn: green ? (i / 9) * 2 * Math.PI : random() * 2 * Math.PI,
      high: green ? 0.5 + 0.7 * random() : 0.15 + 0.9 * random(), size: green ? 1.9 + 0.5 * random() : 0.1 + 0.22 * random() ** 2, pace: 0.7 + 0.6 * random(), phase: random() * 6.28,
    };
  });
  const [greens, long, round] = [all.filter(({ green }) => green), all.filter(({ green }, i) => !green && i % 3 === 0), all.filter(({ green }, i) => !green && i % 3 !== 0)];
  const bodies = (own: Drifter[]) => own.map(({ size }): Body => ({ at: new Vector3(), size, turn: new Vector4(0, 0, 0, 1), trait: anyTrait(random) }));
  const common = { haze: SAP, thick: 0.45, depth };
  const drawn: [Bodies, Drifter[]][] = [
    [new Bodies({ shape: shaped(ball(8), ({ x, y, z }) => ({ far: 1 / Math.sqrt(x * x + y * y / 0.72 + (z * z) / 0.17) })), bodies: bodies(greens), look: CHLOROPLAST_LOOK, ...common }), greens],
    [new Bodies({ shape: rod(2.6, 4), bodies: bodies(long), look: GRANULE_LOOK, ...common }), long],
    [new Bodies({ shape: lump(3, 0.12), bodies: bodies(round), look: GRANULE_LOOK, ...common }), round],
  ];
  const [at, ahead, up] = [new Vector3(), new Vector3(), new Vector3(0, 0, 1)];
  const turn = new Quaternion();
  const roll = new Quaternion();
  let clock = 0;
  const step = (seconds: number) => {
    clock += seconds;
    // It speeds up and slows down, all together, and near the wall of the cell it is slower.
    const flow = 1 + 0.35 * Math.sin(0.5 * clock) + 0.2 * Math.sin(1.3 * clock + 1);
    for (const one of all) one.turn += ((one.green ? 0.35 : 2.1) * one.pace * flow * seconds) / one.out;
  };
  const write = () => {
    for (const [own, drifters] of drawn) {
      drifters.forEach(({ out, turn: where, high, size, phase, green }, i) => {
        const wide = out * (1 + 0.1 * Math.sin(3 * where + 1) + 0.05 * Math.sin(2 * where + 0.4 * clock + phase)) + (green ? 0.1 : 0.16) * Math.sin(1.9 * clock + phase);
        at.set(Math.cos(where) * wide * 1.1, Math.sin(where) * wide, 0);
        at.z = wallAt(at.x, at.y, depth) + high + 0.05 * Math.sin(2.3 * clock + 2 * phase);
        ahead.set(-Math.sin(where), Math.cos(where), 0);
        turn.setFromAxisAngle(up, Math.atan2(ahead.y, ahead.x) + 0.3 * Math.sin(0.6 * clock + phase));
        turn.multiply(roll.setFromAxisAngle(ahead.set(1, 0, 0), green ? -0.45 + 0.25 * Math.sin(0.5 * clock + phase) : clock * 0.7 + phase));
        own.put(i, at, size, turn.x, turn.y, turn.z, turn.w);
      });
      own.moved();
    }
  };
  write();
  return {
    thing: 'leaf',
    within: 'grain',
    objects: drawn.map(([{ mesh }]) => mesh),
    update({ shown, metres, seconds, light, up: above, brightness }) {
      const there = shown * between(metres, 4.6e-5, 2.6e-6);
      if (there > 0 && seconds > 0) {
        step(Math.min(seconds, 0.5));
        write();
      }
      for (const [bodies] of drawn) bodies.show({ shown: there, light, up: above, brightness, time: clock, away: metres * 1e6, reach: 15 });
      return there > 0.01;
    },
  };
}

/** How the membranes lie in the scan around it: from their edge, and this much from level. The same is in pipeline/molecules.py. */
export const TILT = (14 * Math.PI) / 180;
/** Nanometres from the middle of one membrane to the next. They lie in pairs. */
const MEMBRANES = [9.6, 8.2] as const;

/** The machines that catch light and split water, side by side in a stack of membranes inside a chloroplast. */
export function photosystems(): Crowd {
  const random = seededRandom(82);
  const reach = 195;
  const [along, across, out] = [new Vector3(Math.cos(TILT), Math.sin(TILT), 0), new Vector3(-Math.sin(TILT), Math.cos(TILT), 0), new Vector3(0, 0, 1)];
  const slope = (x: number, y: number) => wallAt(x, y, Infinity);
  const [even, flipped] = [new Quaternion(), new Quaternion()];
  // Its longest side lies along the membrane, and its shortest across it.
  even.setFromRotationMatrix(new Matrix4().makeBasis(along, new Vector3().crossVectors(across, along), across));
  flipped.setFromRotationMatrix(new Matrix4().makeBasis(along, new Vector3().crossVectors(across, along).negate(), across.clone().negate()));
  const found: Body[] = [];
  const at = new Vector3();
  const pair = MEMBRANES[0] + MEMBRANES[1];
  for (let layer = -30; layer <= 30; layer++) {
    const high = Math.floor(layer / 2) * pair + (layer & 1 ? MEMBRANES[0] : 0);
    const shift = 33 * random();
    for (let step = -9; step <= 9; step++) {
      const far = step * 33 + (layer === 0 ? 0 : shift) + 3 * (random() - 0.5);
      at.set(0, 0, 0).addScaledVector(along, far).addScaledVector(across, high);
      if (Math.hypot(at.x, at.y) > reach) continue;
      const top = slope(at.x, at.y);
      for (let deep = 0; deep < 2; deep++) {
        const place = at.clone().addScaledVector(out, top - 2 - 22 * deep - 5 * random());
        found.push({ at: place, size: REACH.photosystem, turn: fourOf((layer & 1 ? flipped : even).clone()), trait: anyTrait(random) });
      }
    }
  }
  // Between them each membrane is full of fats, and of smaller proteins.
  const small: Body[] = [];
  for (let i = 0; i < 1500; i++) {
    const layer = Math.floor((random() - 0.5) * 46);
    const high = Math.floor(layer / 2) * pair + (layer & 1 ? MEMBRANES[0] : 0);
    at.set(0, 0, 0).addScaledVector(along, (random() - 0.5) * 2 * reach).addScaledVector(across, high + 1.4 * (random() - 0.5));
    if (Math.hypot(at.x, at.y) > reach) continue;
    small.push({ at: at.clone().addScaledVector(out, slope(at.x, at.y) - 12 * random()), size: 2.4 + 1.6 * random(), turn: fourOf(even.clone()), trait: anyTrait(random) });
  }
  const common = { haze: 0x0a1c08, thick: 0.7, depth: 1e9 };
  const crowds = [
    new Bodies({
      shape: moleculeShape('photosystem', 4), simple: { shape: moleculeShape('photosystem', 2), from: 330 }, bodies: found, wander: { far: 0.05, turn: 0.14, pace: 0.8 }, ...common,
      look: /* glsl */ `
        clear = 0.4;
        gloss = 0.3;
        bump = rough(own * 12.0 + trait.xyz * 30.0, 0.8) + rough(own * 30.0, 0.3);
        // Green where chlorophyll is close below, and pale where it reaches out of the membrane.
        float inside = smoothstep(0.42, 0.2, abs(own.z));
        vec3 color = mix(vec3(0.44, 0.5, 0.3), vec3(0.1, 0.34, 0.06), inside * (0.6 + 0.4 * uneven(own * 7.0)));
        return color * mix(0.85, 1.12, trait.y);`,
    }),
    new Bodies({
      shape: lump(1, 0.3), simple: { shape: lump(0, 0.1), from: 130 }, bodies: small, wander: { far: 0.5, turn: 1.5, pace: 1.2 }, ...common,
      look: /* glsl */ `
        clear = 0.6;
        gloss = 0.3;
        return trait.x < 0.4 ? vec3(0.62, 0.5, 0.12) : trait.x < 0.75 ? vec3(0.16, 0.4, 0.1) : vec3(0.5, 0.52, 0.36);`,
    }),
  ];
  return {
    thing: 'leaf',
    within: 'lattice',
    objects: crowds.map(({ mesh }) => mesh),
    update({ shown, metres, light, up, brightness, time, atoms }) {
      const there = shown * between(metres, 1.5e-6, 3e-9, 0.35);
      const away = metres * 1e9;
      const hole = { at: atoms.at, reach: atoms.shown > 0.25 ? atoms.reach * Math.min(1, 1.7 * (atoms.shown - 0.25)) : 0 };
      for (const crowd of crowds) crowd.show({ shown: there, light, up, brightness, time, away, reach: Math.min(reach, 3 * away), hole });
      return there > 0.01;
    },
  };
}
