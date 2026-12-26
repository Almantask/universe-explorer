import { BufferAttribute, BufferGeometry, CylinderGeometry, IcosahedronGeometry, Quaternion, Vector3, Vector4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Bodies, type Body } from '@universe/layers';
import type { ThingName } from '../../things';
import { seededRandom } from '../clouds';
import { anyTrait, anyTurn, between, bodyAt, packed, wallAt, type Crowd } from './crowd';
import { ball, lump, rod, shaped, tube } from './shapes';

/** Rain water that has stood for a while. */
export const RAIN = 0x1d3a3c;

type KindName = 'alga' | 'hunter' | 'diatom' | 'bacterium' | 'speck';
interface Kind {
  count: number;
  /** Micrometres from the middle to its furthest side, and how much that differs. */
  size: [number, number];
  /** Micrometres in a second. */
  speed: [number, number];
  /** Seconds until it turns, and how sharply. */
  turns: [number, number];
  sharply: number;
  /** Times it rolls around itself in a second. */
  rolls: number;
  /** How far above the wall of the opening it stays, in micrometres. */
  high: [number, number];
}
const POND: Partial<Record<KindName, Kind>> = {
  alga: { count: 9, size: [4.4, 1], speed: [55, 55], turns: [1.5, 5], sharply: 2.6, rolls: 1.8, high: [5, 13] },
  hunter: { count: 1, size: [23, 2], speed: [62, 1], turns: [1.2, 2], sharply: 1.5, rolls: 0.35, high: [15, 18] },
  diatom: { count: 3, size: [13, 4], speed: [7, 5], turns: [4, 6], sharply: 0.7, rolls: 0, high: [2.6, 3.4] },
  bacterium: { count: 46, size: [0.46, 0.08], speed: [18, 14], turns: [0.4, 1.2], sharply: 4.5, rolls: 0, high: [0.8, 12] },
  speck: { count: 60, size: [0.18, 0.5], speed: [0, 0], turns: [9, 9], sharply: 0, rolls: 0, high: [0.5, 13] },
};
/** In the film of water on a crumb of soil. */
const CRUMB: Partial<Record<KindName, Kind>> = {
  bacterium: { count: 52, size: [0.42, 0.06], speed: [9, 13], turns: [0.4, 1.4], sharply: 4.5, rolls: 0, high: [0.35, 1.5] },
  speck: { count: 26, size: [0.12, 0.35], speed: [0, 0], turns: [9, 9], sharply: 0, rolls: 0, high: [0.1, 1.2] },
};
/** What is in the middle can be seen in the scan. The large ones keep this many micrometres away from it. */
const CLEAR = 17;

/** How an alga sees light and turns it into sugar: a green cup open to the front, an orange eye, and a store of starch. */
const ALGA_LOOK = /* glsl */ `
  clear = 0.8;
  gloss = 0.4;
  float cup = smoothstep(0.42, 0.1, own.x + 0.35 * uneven(own * 3.0 + trait.xyz * 20.0));
  vec3 color = mix(vec3(0.42, 0.56, 0.3), vec3(0.055, 0.26, 0.03), cup);
  // Folds full of chlorophyll.
  color *= 0.72 + 0.56 * uneven(own * vec3(5.0, 9.0, 9.0) + trait.xyz * 30.0);
  color = mix(color, vec3(0.16, 0.36, 0.06), smoothstep(0.34, 0.2, distance(own, vec3(-0.5, 0.0, 0.62))));
  color = mix(color, vec3(0.8, 0.2, 0.02), smoothstep(0.17, 0.12, distance(own, vec3(0.18, 0.78, 0.18))));
  bump = rough(own * 7.0 + trait.xyz * 20.0, 0.22);
  return color;`;
/** Two tails that reach forward, beat back to the sides, and come forward again close to the body. */
const TAIL_BENDS = /* glsl */ `
  float beat = 6.283 * time * (2.3 + 0.5 * trait.y) + 6.283 * trait.x;
  float s = own.x * 2.35;
  float side = mark * 2.0 - 1.0;
  float from = 0.95 - 0.72 * cos(beat);
  float bent = 0.95 * sin(beat) + 0.35;
  bent = abs(bent) < 0.05 ? 0.05 : bent;
  float turn = from + bent * s;
  vec2 along = vec2((sin(turn) - sin(from)) / bent, (cos(from) - cos(turn)) / bent);
  vec2 across = vec2(-sin(turn), cos(turn));
  float thick = 0.035 * (1.0 - 0.5 * own.x);
  vec3 ring = vec3(across * own.y, own.z);
  own = vec3(0.86 + along.x, 0.12 + along.y, 0.0) + thick * ring;
  own.y *= side;
  ring.y *= side;
  normal = normalize(ring);`;
const HUNTER_LOOK = /* glsl */ `
  clear = 0.9;
  gloss = 0.4;
  if (mark > 0.5) return vec3(0.62, 0.7, 0.62);
  // Clear, with what it has eaten in bubbles, and a large pale nucleus.
  vec3 color = vec3(0.36, 0.43, 0.35) * (0.75 + 0.5 * uneven(own * 13.0));
  vec3 cell = own * 3.4 + 7.0;
  float meal = smoothstep(0.62, 0.72, uneven(cell));
  color = mix(color, mix(vec3(0.16, 0.3, 0.06), vec3(0.36, 0.27, 0.12), uneven(cell * 0.6 + 3.0)), meal);
  color = mix(color, vec3(0.62, 0.66, 0.6), 0.7 * smoothstep(0.26, 0.2, distance(own * vec3(1.0, 1.4, 1.0), vec3(0.05, 0.1, 0.3))));
  // Rows of hairs run along it.
  float rows = 0.5 + 0.5 * cos(30.0 * atan(own.z, own.y));
  bump = tilted(0.35 * rows * (1.0 - smoothstep(0.5, 1.5, fwidth(30.0 * atan(own.z, own.y)))), vSeen, normalize(vNormal));
  return color * (0.85 + 0.2 * rows);`;
/** Each hair beats back and comes forward again, a little later than the one before it, so that waves run along it. */
const HUNTER_BENDS = /* glsl */ `
  if (mark > 0.5) {
    float beat = 11.0 * time - 13.0 * own.x + 1.4 * atan(own.z, own.y);
    own.x += (hollow - 1.0) * (0.03 + 0.055 * sin(beat));
    own.yz *= 1.0 + (hollow - 1.0) * 0.05 * cos(beat);
  } else {
    float squeeze = 0.03 * sin(2.0 * time + 4.0 * own.x);
    own.yz *= 1.0 + squeeze;
  }`;
/** A box of glass with fine grooves, and golden brown inside. */
const DIATOM_LOOK = /* glsl */ `
  clear = 0.95;
  gloss = 1.0;
  float out_ = abs(own.y) / max(0.27 * (1.0 - own.x * own.x), 0.02);
  float plates = smoothstep(0.35, 0.5, out_) * smoothstep(0.82, 0.7, abs(own.x)) * smoothstep(0.03, 0.08, abs(own.x));
  vec3 color = mix(vec3(0.46, 0.5, 0.42), vec3(0.42, 0.24, 0.03), 0.9 * plates);
  float line = 190.0 * own.x;
  float grooves = 0.5 + 0.5 * cos(line + 6.0 * own.y * sign(own.x));
  float fine = 1.0 - smoothstep(1.0, 2.6, fwidth(line));
  bump = tilted(0.1 * grooves * fine * step(0.08, abs(own.y)), vSeen, normalize(vNormal));
  color *= mix(1.0, 0.7 + 0.45 * grooves, fine * smoothstep(0.03, 0.06, abs(own.y)));
  // The slit that it glides along.
  return color * (0.55 + 0.45 * smoothstep(0.008, 0.03, abs(own.y)));`;
export const BACTERIUM_LOOK = /* glsl */ `
  clear = 0.9;
  gloss = 0.35;
  bump = rough(own * 5.0 + trait.xyz * 30.0, 0.03);
  return mix(vec3(0.55, 0.58, 0.44), vec3(0.7, 0.68, 0.5), trait.y) * (0.75 + 0.5 * uneven(own * 2.2 + trait.xyz * 9.0));`;
const SPECK_LOOK = /* glsl */ `
  clear = 0.3;
  gloss = 0.3;
  bump = rough(own * 6.0 + trait.xyz * 30.0, 0.06);
  return mix(vec3(0.3, 0.24, 0.14), vec3(0.45, 0.44, 0.38), trait.x);`;

/** Two tails beside each other, that the program then bends. */
function tails(): BufferGeometry {
  const pair = [0, 1].map((side) => {
    const one = tube(6, 22);
    one.setAttribute('mark', new BufferAttribute(new Float32Array(one.getAttribute('position').count).fill(side), 1));
    return one;
  });
  return mergeGeometries(pair);
}

/** An egg with a mouth at the side, and hundreds of short hairs. Of a hair, `hollow` says how far out along it: 1 is at the body. */
function hunter(random: () => number): BufferGeometry {
  const egg = (way: Vector3) => {
    const x = way.x;
    const wide = 0.42 * (1 + 0.18 * x) * (1 - 0.18 * Math.exp(-((x - 0.62) ** 2) / 0.03) * Math.max(0, way.y));
    return 1 / Math.sqrt(x * x + (way.y ** 2 + way.z ** 2) / (wide * wide));
  };
  const body = shaped(ball(11), (way) => ({ far: 0.94 * egg(way) }));
  body.setAttribute('hollow', new BufferAttribute(new Float32Array(body.getAttribute('position').count), 1));
  const at: number[] = [];
  const normals: number[] = [];
  const marks: number[] = [];
  const hollow: number[] = [];
  const faces: number[] = [];
  const COUNT = 620;
  const STEPS = 3;
  for (let i = 0; i < COUNT; i++) {
    const z = 1 - (2 * (i + random())) / COUNT;
    const turn = i * 2.399963;
    const way = new Vector3(z, Math.cos(turn) * Math.sqrt(1 - z * z), Math.sin(turn) * Math.sqrt(1 - z * z));
    const root = way.clone().multiplyScalar(0.93 * egg(way));
    const out = new Vector3(0.25 * way.x, way.y, way.z).normalize();
    const side = new Vector3(1, 0, 0).cross(out).normalize();
    const first = at.length / 3;
    for (let k = 0; k <= STEPS; k++) {
      const middle = root.clone().addScaledVector(out, (0.13 * k) / STEPS);
      const thick = 0.0055 * (1 - (0.7 * k) / STEPS);
      for (const [a, b] of [[1, 0], [-0.5, 0.87], [-0.5, -0.87]] as const) {
        const round = side.clone().multiplyScalar(a).add(new Vector3(b, 0, 0));
        const point = middle.clone().addScaledVector(round, thick);
        at.push(point.x, point.y, point.z);
        normals.push(round.x, round.y, round.z);
        marks.push(1);
        hollow.push(1 - k / STEPS);
      }
      if (k === 0) continue;
      for (let j = 0; j < 3; j++) {
        const [a, b] = [first + (k - 1) * 3 + j, first + (k - 1) * 3 + ((j + 1) % 3)];
        faces.push(a, b, a + 3, b, b + 3, a + 3);
      }
    }
  }
  const hairs = new BufferGeometry();
  hairs.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  hairs.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  hairs.setAttribute('mark', new BufferAttribute(new Float32Array(marks), 1));
  hairs.setAttribute('hollow', new BufferAttribute(new Float32Array(hollow), 1));
  hairs.setIndex(faces);
  return mergeGeometries([body, hairs]);
}

/** A boat with pointed ends. */
const diatom = () => shaped(ball(13), ({ x, y, z }) => {
  const long = Math.abs(x);
  // As a ray from the middle meets its side.
  let [near, far] = [0, 1.01];
  for (let i = 0; i < 24; i++) {
    const middle = (near + far) / 2;
    const at = middle * long;
    const inside = at < 1 && Math.hypot((middle * y) / Math.max(0.27 * (1 - at * at), 1e-3), (middle * z) / Math.max(0.16 * (1 - at ** 4), 1e-3)) < 1;
    if (inside) near = middle;
    else far = middle;
  }
  return { far: near };
});

interface Swimmer extends Kind {
  kind: KindName;
  at: Vector3;
  own: number;
  way: number;
  pitch: number;
  fast: number;
  left: number;
  toTurn: number;
  phase: number;
}

/**
 * What lives in old rain water. Algae pull themselves along with two tails and roll while they do, bacteria run and tumble, diatoms
 * glide, and a hunter covered with hairs looks for all of them. What cannot swim is still pushed around by the water.
 */
export const waterLife = (depth: number) => swarm({ thing: 'barrel', kinds: POND, depth, haze: RAIN, field: 62, free: 0, from: 6e-4, until: 5e-6, seed: 5 });
/** Bacteria in a crumb of soil. Those that do not swim hold on to it, and tremble. */
export const soilLife = (depth: number) => swarm({ thing: 'heap', kinds: CRUMB, depth, haze: 0x1a1008, field: 24, free: 1.6, from: 1.6e-4, until: 4.4e-6, seed: 7 });

/** `field` is how far from the middle they come back on the other side, and closer than `free` there are none, both in micrometres. */
function swarm({ thing, kinds, depth, haze, field, free: middle, from, until, seed }: { thing: ThingName; kinds: Partial<Record<KindName, Kind>>; depth: number; haze: number; field: number; free: number; from: number; until: number; seed: number }): Crowd {
  const random = seededRandom(seed);
  const any = ([least, more]: readonly [number, number]) => least + more * random();
  const all = (Object.entries(kinds) as [KindName, Kind][]).flatMap(([kind, facts]) => Array.from({ length: facts.count }, (_, i): Swimmer => {
    const large = facts.size[0] > 2;
    const [turn, far] = [random() * 2 * Math.PI, large ? 26 + 32 * random() : middle + (0.95 * field - middle) * Math.sqrt(random())];
    const high = facts.high[0] + (facts.high[1] - facts.high[0]) * random();
    return {
      ...facts, kind, own: any(facts.size), way: random() * 2 * Math.PI, pitch: 0, left: any(facts.turns), toTurn: 0, phase: random() * 2 * Math.PI,
      at: new Vector3(Math.cos(turn) * far, Math.sin(turn) * far, high),
      // One of the algae rests, and half of the bacteria.
      fast: (kind === 'alga' && i === 0) || (kind === 'bacterium' && i % 2 === 0) ? 0 : any(facts.speed),
    };
  }));
  const of = (kind: KindName) => all.filter((one) => one.kind === kind);
  const bodyOf = ({ at, own }: Swimmer): Body => ({ at, size: own, turn: new Vector4(0, 0, 0, 1), trait: anyTrait(random) });
  const algae = of('alga').map(bodyOf);
  const common = { haze, thick: 0.42, depth };
  const drawn = ([

    { own: of('alga'), bodies: new Bodies({ shape: shaped(ball(7), ({ x, y, z }) => ({ far: 1 / Math.sqrt(x * x + (y * y + z * z) / 0.74) + 0.03 * Math.exp(-((x - 1) ** 2) / 0.01) })), bodies: algae, look: ALGA_LOOK, ...common }) },
    // The one that rests does not beat either, but that is not seen from where it is.
    { own: of('alga'), bodies: new Bodies({ shape: tails(), bodies: algae, look: 'clear = 0.9; return vec3(0.62, 0.74, 0.55);', bend: TAIL_BENDS, ...common }) },
    { own: of('hunter'), bodies: new Bodies({ shape: hunter(random), bodies: of('hunter').map(bodyOf), look: HUNTER_LOOK, bend: HUNTER_BENDS, ...common }) },
    { own: of('diatom'), bodies: new Bodies({ shape: diatom(), bodies: of('diatom').map(bodyOf), look: DIATOM_LOOK, ...common }) },
    { own: of('bacterium'), bodies: new Bodies({ shape: rod(2.4, 4), bodies: of('bacterium').map(bodyOf), look: BACTERIUM_LOOK, ...common }) },
    { own: of('speck'), bodies: new Bodies({ shape: lump(3, 0.5), bodies: of('speck').map(bodyOf), look: SPECK_LOOK, ...common }) },
  ] satisfies { bodies: Bodies; own: Swimmer[] }[]).filter(({ own }) => own.length > 0);

  const [heading, roll] = [new Quaternion(), new Quaternion()];
  const [Z, X, side] = [new Vector3(0, 0, 1), new Vector3(1, 0, 0), new Vector3()];
  let clock = 0;
  const step = (seconds: number) => {
    clock += seconds;
    for (const one of all) {
      const { at, own, fast, rolls, phase, kind } = one;
      const large = own > 2;
      // The smaller something is, the further the water pushes it. For a ball of one micrometre that is about 0.9 micrometres in a second.
      const jolt = Math.sqrt((0.43 / Math.max(own, 0.1)) * seconds) * 1.22;
      at.x += jolt * (random() - random());
      at.y += jolt * (random() - random());
      at.z += 0.5 * jolt * (random() - random());
      one.way += (large ? 0.05 : 1.2 / Math.max(own, 0.3) ** 1.5) * Math.sqrt(seconds) * (random() - random());
      one.pitch += (0.6 * Math.sin(phase + 0.4 * clock) * (large ? 0.25 : 1) - one.pitch) * Math.min(1, seconds);
      if (fast > 0) {
        if ((one.left -= seconds) < 0) {
          one.left = any(one.turns);
          one.toTurn = (random() - 0.5) * one.sharply;
        }
        const far = Math.hypot(at.x, at.y);
        const outward = Math.cos(one.way) * at.x + Math.sin(one.way) * at.y;
        const free = CLEAR + (kind === 'hunter' ? 20 : kind === 'diatom' ? 8 : 6);
        // Around the one in the middle, on the side it is on already.
        if (large && far < free && outward < 0) one.toTurn += (kind === 'hunter' ? 5 : 8) * seconds * Math.sign(Math.cos(one.way) * at.y - Math.sin(one.way) * at.x || 1);
        const turned = one.toTurn * Math.min(1, (kind === 'alga' || kind === 'bacterium' ? 7 : 1.6) * seconds);
        one.way += turned;
        one.toTurn -= turned;
        // Rolling around itself makes the way of an alga a screw.
        const way = one.way + (kind === 'alga' ? 0.32 * Math.sin(2 * Math.PI * rolls * clock + phase) : 0);
        at.x += Math.cos(way) * fast * seconds;
        at.y += Math.sin(way) * fast * seconds;
        const edge = field + (large ? own : 0);
        if (far > edge && outward > 0) {
          at.x *= -0.99;
          at.y *= -0.99;
          one.way += (random() - 0.5) * 0.8;
        }
      }
      at.z = Math.min(one.high[1], Math.max(one.high[0], at.z));
      const far = Math.hypot(at.x, at.y);
      if (far < middle) at.multiplyScalar(1 + (0.02 * middle) / Math.max(far, 0.1));
    }
  };
  const write = () => {
    for (const { bodies, own } of drawn) {
      own.forEach((one, i) => {
        const { at, way, pitch, rolls, phase, kind, fast } = one;
        heading.setFromAxisAngle(Z, way);
        side.set(0, 1, 0);
        heading.multiply(roll.setFromAxisAngle(side, pitch)).multiply(roll.setFromAxisAngle(X, kind === 'diatom' ? 0.25 * Math.sin(phase + 0.3 * clock) : rolls && fast ? 2 * Math.PI * rolls * clock + phase : phase + pitch));
        side.set(at.x, at.y, wallAt(at.x, at.y, depth) + at.z);
        bodies.put(i, side, one.own, heading.x, heading.y, heading.z, heading.w);
      });
      bodies.moved();
    }
  };
  write();
  return {
    thing,
    within: 'grain',
    objects: drawn.map(({ bodies }) => bodies.mesh),
    update({ shown, metres, seconds, light, up, brightness }) {
      const there = shown * between(metres, from, until);
      if (there > 0 && seconds > 0) {
        for (let left = Math.min(seconds, 0.5); left > 1e-4; left -= 0.02) step(Math.min(left, 0.02));
        write();
      }
      for (const { bodies } of drawn) bodies.show({ shown: there, light, up, brightness, time: clock, away: metres * 1e6, reach: 1.42 * field });
      return there > 0.01;
    },
  };
}

/** A virus that preys on bacteria: a head with twenty sides, a tail, and six thin legs. */
function phage(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (shape: BufferGeometry, mark: number) => {
    const plain = shape.index ? shape.toNonIndexed() : shape;
    plain.deleteAttribute('uv');
    plain.computeVertexNormals();
    plain.setAttribute('mark', new BufferAttribute(new Float32Array(plain.getAttribute('position').count).fill(mark), 1));
    parts.push(plain);
  };
  add(new IcosahedronGeometry(0.44, 0).scale(1, 1, 1.18).translate(0, 0, 0.55), 0);
  add(new CylinderGeometry(0.1, 0.1, 0.9, 10, 14).rotateX(Math.PI / 2).translate(0, 0, -0.36), 0.6);
  add(new CylinderGeometry(0.2, 0.16, 0.07, 6).rotateX(Math.PI / 2).translate(0, 0, -0.84), 0.6);
  for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * 2 * Math.PI;
    const knee = new Vector3(Math.cos(turn) * 0.55, Math.sin(turn) * 0.55, -0.32);
    const [foot, hip] = [new Vector3(Math.cos(turn) * 0.86, Math.sin(turn) * 0.86, -0.95), new Vector3(Math.cos(turn) * 0.14, Math.sin(turn) * 0.14, -0.82)];
    for (const [from, to] of [[hip, knee], [knee, foot]] as const) {
      const long = from.distanceTo(to);
      add(new CylinderGeometry(0.016, 0.016, long, 5).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2), 1);
    }
  }
  return mergeGeometries(parts);
}

/** What still floats in a drop where hardly anything else is: grains of clay, bits of what once lived, and viruses. Many more than there really are, and as `uneven` as it says, where 0 is a ball. */
export function floating({ thing, haze, viruses = false, look, uneven, seed }: { thing: ThingName; haze: number; viruses?: boolean; look: string; uneven: number; seed: number }): Crowd {
  const random = seededRandom(seed);
  const place = (most: number, apart: number, free: number) => packed({ most, reach: 2.6, apart, above: 1.2, below: -0.06, depth: Infinity, free, random });
  const common = { haze, thick: 0.5, depth: 1e9 };
  // As many in the innermost tenth as in all the rest, and smaller there, so that some are in view all the way in.
  const grains = Array.from({ length: 230 }, () => {
    const [far, turn] = [0.05 * 52 ** random(), random() * 2 * Math.PI];
    const at = new Vector3(Math.cos(turn) * far, Math.sin(turn) * far, 0);
    at.z = wallAt(at.x, at.y, Infinity) + far * (random() * 1.1 - 0.03);
    return bodyAt(at, Math.min(0.062, (0.012 + 0.05 * random() ** 3) * Math.min(1, 0.35 + far)), random);
  });
  const crowds = [
    new Bodies({ shape: lump(3, uneven), bodies: grains, look, wander: { far: 2.6, turn: 3, pace: 1.3 }, ...common }),
    new Bodies({
      shape: phage(), bodies: place(viruses ? 9 : 0, 0.7, 0.3).map((at) => bodyAt(at, 0.1, random, anyTurn(random))),
      wander: { far: 1.1, turn: 1.6, pace: 0.7 },
      look: /* glsl */ `
        clear = 0.6;
        gloss = 0.45;
        // Its skin is made of many equal pieces.
        bump = rough(own * 16.0, 0.0035);
        float rings = 0.8 + 0.2 * cos(own.z * 90.0) * step(0.3, mark) * step(mark, 0.8) * (1.0 - smoothstep(0.8, 2.5, fwidth(own.z * 90.0)));
        return mix(vec3(0.5, 0.56, 0.62), vec3(0.62, 0.55, 0.42), mark) * rings;`,
      ...common,
    }),
  ];
  return {
    thing,
    within: 'grain',
    objects: crowds.map(({ mesh }) => mesh),
    update({ shown, metres, light, up, brightness, time }) {
      const there = shown * between(metres, 1e-5, 4e-8);
      const away = metres * 1e6;
      for (const crowd of crowds) crowd.show({ shown: there, light, up, brightness, time, away, reach: Math.min(2.6, 4 * away) });
      return there > 0.01;
    },
  };
}
export const DUST = SPECK_LOOK;
