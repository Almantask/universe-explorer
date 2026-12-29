import { DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshPhysicalMaterial, Quaternion, Vector3, Color, type BufferGeometry } from 'three';
import { inAir, shadowIn, UNEVEN, type AirUniforms, type Painted } from './air';
import { chance, mix, rough, smooth } from './chance';
import { Model, tinted, type Point, type Tint } from './forms';

/*
 * A trilobite, one metre long here and made as small as it was where it stands. It looks along x, and its back is up.
 * Its shell has a head with two eyes of many lenses, thirteen rings that move on each other, and a small tail.
 */

/** Where along it, from its brow at 0 to its tail at 1, the head ends and the tail begins. */
const [HEAD, TAIL] = [0.3, 0.84];
const RINGS = 13;
/** From here on back it can roll up, and by so much in all, in radians. */
const ROLLS = 0.25;
const ROUND = 5.75;
/** What it bends around, above the ground. */
const HINGE = 0.05;
/** What the parts are, for the shader. */
const [SHELL, LEG, FEELER, LENSES] = [0, 1, 2, 3];

const wide = (s: number): number => {
  if (s < HEAD) return 0.335 * Math.max(0, 1 - ((HEAD - s) / HEAD) ** 2.1) ** 0.52;
  if (s < TAIL) return mix(0.335, 0.215, ((s - HEAD) / (TAIL - HEAD)) ** 1.5);
  return 0.215 * Math.max(0, 1 - ((s - TAIL) / (1 - TAIL)) ** 2.2) ** 0.55;
};

/** How high the shell is, `v` going from its right edge at -1 to its left at 1. */
function high(s: number, v: number): number {
  const side = Math.abs(v);
  const arch = 0.105 * (1 - 0.35 * smooth(s, 0.6, 1)) * (1 - side ** 2.6) ** 0.72 * smooth(s, -0.02, 0.13) ** 0.6 * (1 - 0.75 * smooth(s, TAIL, 1.01));
  // The raised middle, with a furrow to each side of it: broad at the brow, narrow at the tail.
  const middle = s < HEAD ? mix(0.36, 0.27, smooth(s, 0.08, 0.27)) : mix(0.29, 0.17, smooth(s, HEAD, 0.97));
  const off = side / middle;
  const lobe = Math.max(0, 1 - off * off) ** 0.65 * smooth(s, 0.03, 0.09) * (1 - smooth(s, 0.93, 0.985));
  let up = arch + 0.05 * lobe - 0.012 * Math.exp(-(((off - 1.06) / 0.16) ** 2)) * smooth(s, 0.05, 0.12);
  if (s < HEAD) {
    // Furrows across the brow, cheeks, and a rim.
    for (const at of [0.13, 0.185, 0.235]) up -= 0.011 * Math.exp(-(((s - at + 0.05 * (off - 0.6)) / 0.008) ** 2)) * smooth(off, 0.25, 0.7) * (1 - smooth(off, 0.95, 1.1));
    up -= 0.014 * Math.exp(-(((s - 0.272) / 0.009) ** 2));
    up += 0.02 * Math.exp(-(((side - 0.56) / 0.13) ** 2) - ((s - 0.18) / 0.075) ** 2);
    const edge = Math.max(side, 1 - s / 0.075);
    up += 0.013 * smooth(edge, 0.86, 0.95) - 0.01 * Math.exp(-(((edge - 0.83) / 0.05) ** 2));
  } else if (s < TAIL) {
    // Each ring slides under the one before it, and has a slanting groove on either side.
    const ring = ((s - HEAD) / (TAIL - HEAD)) * RINGS;
    const through = ring - Math.floor(ring);
    up += 0.013 * (Math.sin(Math.PI * through ** 0.7) - 0.6 * smooth(through, 0.86, 1)) * (1 - 0.35 * side);
    if (off > 1.1) up -= 0.011 * Math.exp(-(((through - 0.32 - 0.34 * side) / 0.1) ** 2)) * (1 - smooth(side, 0.72, 0.9));
    up += lobe * 0.012 * Math.exp(-(((through - 0.62) / 0.12) ** 2)) * Math.exp(-((v / 0.05) ** 2));
  } else {
    const ring = ((s - TAIL) / (1 - TAIL)) * 4.6;
    up += 0.007 * Math.sin(2 * Math.PI * (ring - 0.5 * side)) * (1 - smooth(s, 0.94, 0.99)) * (1 - side ** 4);
  }
  return Math.max(0, up);
}

const place = (s: number, v: number, off = 0): Point => {
  const side = Math.abs(v);
  let [ahead, half] = [0.5 - s, wide(s)];
  if (s > HEAD && s < TAIL) {
    // The ends of its rings are spines that point back.
    const ring = ((s - HEAD) / (TAIL - HEAD)) * RINGS;
    const tip = smooth(side, 0.72, 1);
    ahead -= 0.03 * tip * side;
    half *= 1 + tip * (0.15 * (ring - Math.floor(ring)) - 0.1);
  }
  return [ahead, v * half, HINGE - 0.014 + high(s, v) + off];
};

const [AMBER, DARK, CREAM, RUST] = [[0.27, 0.115, 0.035], [0.05, 0.022, 0.016], [0.6, 0.4, 0.19], [0.24, 0.05, 0.02]] as const;
function shellColour(s: number, v: number): Tint {
  const side = Math.abs(v);
  const blots = rough(s * 13 + 4, side * 5.5, 3);
  let colour: Tint = tinted(AMBER, RUST, smooth(blots, 0.4, 0.65));
  colour = tinted(colour, DARK, 0.8 * smooth(rough(s * 21, side * 9 + 7, 2), 0.52, 0.66));
  if (s > HEAD && s < TAIL) {
    const ring = ((s - HEAD) / (TAIL - HEAD)) * RINGS;
    const through = ring - Math.floor(ring);
    colour = tinted(colour, CREAM, 0.75 * smooth(through, 0.7, 0.86) * (1 - smooth(through, 0.92, 1)));
    colour = tinted(colour, DARK, 0.8 * smooth(through, 0.93, 1) + 0.6 * smooth(0.08 - through, 0, 0.08));
    // A pale band on each side.
    colour = tinted(colour, CREAM, 0.55 * Math.exp(-(((side - 0.62) / 0.08) ** 2)) * smooth(through, 0.1, 0.4));
  }
  colour = tinted(colour, CREAM, 0.7 * smooth(side, 0.9, 0.99));
  return tinted(colour, DARK, 0.45 * smooth(0.03 - s, -0.02, 0.03));
}

export function trilobiteShape(fine: number, seed = 1): BufferGeometry {
  const model = new Model();
  const [along, across] = [Math.round(180 * fine), Math.round(84 * fine)];
  // More of its corners where it bends sharply: at the brow and at the edges.
  const spread = (v: number) => Math.sin((v - 0.5) * Math.PI * 0.98) / Math.sin(0.49 * Math.PI);
  const from = (u: number) => u ** 1.12;
  model.sheet({ parts: [along, across], at: (u, v) => place(from(u), spread(v)), colour: (u, v) => shellColour(from(u), spread(v)), own: (u) => [SHELL, from(u), 0, 0], spots: [1, 1] });
  // Its belly, paler and a little hollow.
  model.sheet({ parts: [Math.round(28 * fine), Math.round(16 * fine)], inside: true, at: (u, v) => { const [x, y] = place(u, 2 * v - 1); return [x, y * 0.985, HINGE - 0.016 + 0.03 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u)]; }, colour: [0.16, 0.09, 0.05], own: (u) => [SHELL, u, 1, 0] });
  const random = chance(seed);
  for (const side of [1, -1]) {
    // Spines at the back corners of its head.
    model.tube([{ at: [0.23, side * 0.318, HINGE + 0.004], thick: 0.022 }, { at: [0.12, side * 0.352, HINGE + 0.002], thick: 0.0145 }, { at: [0, side * 0.362, HINGE], thick: 0.009 }, { at: [-0.13, side * 0.345, HINGE - 0.004], thick: 0 }], { parts: Math.round(16 * fine), sides: Math.max(4, Math.round(9 * fine)), colour: (u) => tinted(CREAM, RUST, u), own: [SHELL, 0.2, 0, 0] });
    // Eyes like half moons, that look to all sides.
    const bow = (u: number): Point => {
      const angle = (0.12 + 0.76 * u) * Math.PI;
      const [s, v] = [0.182 + 0.062 * Math.cos(angle), side * (0.46 + 0.175 * Math.sin(angle))];
      const [x, y, z] = place(s, v);
      return [x, y, z + 0.006];
    };
    const line = Array.from({ length: 7 }, (_, i) => ({ at: bow(i / 6), thick: 0.02 * Math.sin(Math.PI * (0.1 + (0.8 * i) / 6)) ** 0.5, flat: 1.2 }));
    model.tube([{ at: line[0]!.at, thick: 0 }, ...line, { at: line.at(-1)!.at, thick: 0 }], { parts: Math.round(24 * fine), sides: Math.max(5, Math.round(16 * fine)), colour: [0.05, 0.035, 0.03], own: [LENSES, 0.18, 0, 0], spots: [38, 22] });
    // Feelers.
    model.tube(Array.from({ length: 8 }, (_, i) => { const t = i / 7; return { at: [0.46 + 0.42 * t, side * (0.05 + 0.2 * t ** 1.4), HINGE + 0.01 + 0.09 * Math.sin(2.4 * t)] as Point, thick: i === 7 ? 0 : 0.009 * (1 - 0.8 * t) }; }), { parts: Math.round(22 * fine), sides: Math.max(3, Math.round(6 * fine)), colour: (u) => tinted(RUST, CREAM, u), own: (u) => [FEELER, u, side, 0], root: [0.46, side * 0.05, HINGE] });
    const legs = fine > 0.5 ? 14 : 8;
    for (let i = 0; i < legs; i++) {
      const s = 0.2 + (0.66 * i) / legs;
      const reach = wide(s) * 1.12 + 0.02;
      const root: Point = [0.5 - s, side * 0.075, HINGE + 0.02];
      const back = 0.03 + 0.02 * random();
      model.tube([{ at: root, thick: 0.013 }, { at: [root[0] + 0.01, side * reach * 0.55, HINGE + 0.012], thick: 0.0125 }, { at: [root[0] - back * 0.5, side * reach * 0.86, HINGE - 0.012], thick: 0.0085 }, { at: [root[0] - back, side * reach, 0.0], thick: 0.0035 }], { parts: Math.round(9 * fine), sides: Math.max(3, Math.round(7 * fine)), colour: (u) => tinted([0.62, 0.36, 0.2], [0.3, 0.14, 0.08], u), own: (u) => [LEG, u, i / legs, side], root });
    }
  }
  return model.geometry();
}

/** Rolls it up, and has its legs walk and its feelers feel. `doing` is how far it is rolled up, its steps so far, how much it walks, and a number of its own. */
const MOVES = /* glsl */ `
  attribute vec4 own;
  attribute vec3 root;
  attribute vec4 doing;
  /** How far a place along it is turned down. */
  float rolled(float s) { return doing.x * ${(ROUND / (1 - ROLLS)).toFixed(4)} * max(s - ${ROLLS.toFixed(3)}, 0.0); }
  vec3 posed(vec3 at) {
    float shy = smoothstep(0.02, 0.3, doing.x);
    if (own.x == ${LEG.toFixed(1)}) {
      float step = 6.2831853 * (doing.y - 1.6 * own.z + 0.5 * step(0.0, own.w));
      float swings = own.y * doing.z;
      at.x += 0.04 * cos(step) * swings;
      at.z += 0.03 * max(0.0, sin(step)) * swings * own.y;
      at = mix(at, root, shy);
    } else if (own.x == ${FEELER.toFixed(1)}) {
      float time = breeze * 1.3 + 9.0 * doing.w + own.z;
      at.y += own.y * own.y * (0.07 * sin(time) + 0.03 * sin(2.3 * time));
      at.z += own.y * own.y * 0.05 * sin(1.7 * time + 1.0);
      at = mix(at, root, shy);
    }
    float s = 0.5 - at.x;
    float a = rolled(s);
    if (a > 1e-4) {
      float each = a / (s - ${ROLLS.toFixed(3)});
      float up = at.z - ${HINGE.toFixed(3)};
      at.x = ${(0.5 - ROLLS).toFixed(3)} - sin(a) / each - sin(a) * up;
      at.z = ${HINGE.toFixed(3)} - (1.0 - cos(a)) / each + cos(a) * up;
    }
    return at;
  }
  vec3 posedNormal(vec3 at, vec3 normal) {
    float a = rolled(0.5 - at.x);
    return vec3(cos(a) * normal.x - sin(a) * normal.z, normal.y, sin(a) * normal.x + cos(a) * normal.z);
  }
`;
const SHELLED: Painted = {
  shared: 'varying vec4 vOwn; varying vec2 vWall; varying vec3 vPlace;',
  vertexTop: MOVES,
  turn: 'objectNormal = posedNormal(position, objectNormal);',
  bend: 'vOwn = own; vWall = uv; vPlace = position; transformed = posed(transformed);',
  fragmentTop: UNEVEN,
  colour: /* glsl */ `
    float away = length(vStage - eye);
    vec4 spots = grainAt(vPlace * vec3(2.3, 2.3, 0.7));
    vec4 grit = grainAt(vPlace * 9.0) * exp(-away * 0.7);
    vec4 fine = grainAt(vPlace * 31.0) * exp(-away * 2.0);
    float lens = 0.0;
    if (vOwn.x > 2.5) {
      vec2 cell = vWall * vec2(1.0, 1.0);
      vec2 off = fract(cell + vec2(0.5 * mod(floor(cell.y), 2.0), 0.0)) - 0.5;
      lens = smoothstep(0.52, 0.2, length(off));
      diffuseColor.rgb = mix(vec3(0.05, 0.026, 0.014), vec3(0.012, 0.01, 0.014), lens);
    } else diffuseColor.rgb *= 1.0 + 0.45 * spots.x + 0.35 * grit.x + 0.3 * fine.x;
    // Mud stays in its furrows.
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.29, 0.2), 0.35 * smoothstep(0.05, 0.5, spots.x + 0.6 * grit.x) * step(vOwn.x, 0.5));`,
  rough: 'roughnessFactor = vOwn.x > 2.5 ? mix(0.35, 0.12, lens) : clamp(0.42 + 0.3 * grit.x + 0.25 * fine.x, 0.2, 0.9);',
  normal: 'if (vOwn.x < 2.5) normal = uneven(normal, spots.yzw * 0.004 + grit.yzw * 0.012 + fine.yzw * 0.012);',
};

/** What one of them does. */
export interface Crawling {
  at: Point;
  heading: number;
  /** How the ground leans there. */
  up: Point;
  size: number;
  /** From 0, stretched out, to 1, rolled up. */
  roll: number;
  steps: number;
  walks: number;
  /** How deep it has dug itself in, as a share of its height. */
  dug: number;
}

/** Many trilobites with one shape. */
export class Trilobites {
  readonly group = new Group();
  private readonly mesh: InstancedMesh;
  private readonly doing: InstancedBufferAttribute;

  constructor(shape: BufferGeometry, tints: readonly Color[], air: AirUniforms) {
    const look = inAir(new MeshPhysicalMaterial({ vertexColors: true, clearcoat: 0.35, clearcoatRoughness: 0.35 }), air, SHELLED);
    this.doing = new InstancedBufferAttribute(new Float32Array(4 * tints.length), 4).setUsage(DynamicDrawUsage);
    shape.setAttribute('doing', this.doing);
    this.mesh = new InstancedMesh(shape, look, tints.length);
    this.mesh.customDepthMaterial = shadowIn(air, SHELLED);
    tints.forEach((tint, i) => this.mesh.setColorAt(i, tint));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }

  pose(all: readonly Crawling[]): void {
    all.forEach(({ at, heading, up, size, roll, steps, walks, dug }, i) => {
      TURN.setFromUnitVectors(Z, NORMAL.set(...up).normalize()).multiply(SPIN.setFromAxisAngle(Z, heading)).multiply(TIP.setFromAxisAngle(Y, -0.5 * roll));
      PLACE.set(...at).addScaledVector(NORMAL, size * (liftOf(roll) - 0.12 * dug));
      this.mesh.setMatrixAt(i, MATRIX.compose(PLACE, TURN, SIZE.setScalar(size)));
      this.doing.setXYZW(i, roll, steps, walks, (i * 0.618) % 1);
    });
    this.mesh.instanceMatrix.needsUpdate = this.doing.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.customDepthMaterial?.dispose();
  }
}

/** How far it has to rise so that nothing of it is in the ground while it rolls up. */
export function liftOf(roll: number): number {
  if (roll < 1e-3) return 0;
  const each = (roll * ROUND) / (1 - ROLLS);
  let lowest = 0;
  for (let i = 0; i <= 24; i++) {
    const s = ROLLS + ((1 - ROLLS) * i) / 24;
    const a = each * (s - ROLLS);
    const shell = 0.11 * (1 - 0.6 * smooth(s, 0.8, 1));
    // Tipped back a little, as it is in `pose`.
    const [x, z] = [0.5 - ROLLS - Math.sin(a) / each - Math.sin(a) * shell, HINGE - (1 - Math.cos(a)) / each + Math.cos(a) * shell];
    lowest = Math.min(lowest, z * Math.cos(0.5 * roll) + x * Math.sin(0.5 * roll));
  }
  return -lowest;
}

const [Y, Z] = [new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const [TURN, SPIN, TIP, NORMAL, PLACE, SIZE, MATRIX] = [new Quaternion(), new Quaternion(), new Quaternion(), new Vector3(), new Vector3(), new Vector3(), new Matrix4()];
