import { Color, DoubleSide, Group, Mesh, MeshPhysicalMaterial, Quaternion, Vector3, type IUniform } from 'three';
import { inAir, shadowIn, UNEVEN, type AirUniforms, type Painted } from './air';
import { mix, rough, smooth } from './chance';
import { Model, tinted, type Own, type Point, type Tint } from './forms';

/*
 * Anomalocaris, the largest hunter of its time, after the fossils from the Burgess Shale. One unit is the length of its
 * trunk. It looks along x, its left is y and its back is z.
 */

/** What the parts are, for the shader. */
const [TRUNK, FLAP, ARM, EYE, TAIL] = [0, 1, 2, 3, 4];
const FLAPS = 13;
const [RUST, DARK, CREAM, FLAME, BLUE] = [[0.4, 0.085, 0.03], [0.07, 0.018, 0.02], [0.74, 0.5, 0.27], [0.6, 0.17, 0.035], [0.045, 0.1, 0.3]] as const;

/** Half of how wide and how high its trunk is, from its brow at 0 to its end at 1. */
const wideAt = (u: number) => 0.112 * Math.sin(Math.PI * Math.min(1, 0.16 + 0.95 * u) ** 0.8) ** 0.7 * (1 - 0.55 * smooth(u, 0.45, 1)) * smooth(u, -0.05, 0.06) + 0.012;
const highAt = (u: number) => 0.066 * (1 - 0.62 * smooth(u, 0.35, 1)) * smooth(u, -0.06, 0.09) + 0.008;
const spineAt = (u: number) => 0.012 * Math.sin(2.6 * u) - 0.02 * u * u;

function trunk(model: Model, fine: number): void {
  const at = (u: number, v: number): Point => {
    const turn = 2 * Math.PI * v;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    // Rings along its back, each a little over the next, and a flat belly.
    const ring = smooth(u, 0.17, 0.2) * (u * 1.25 * FLAPS);
    const through = ring - Math.floor(ring);
    const rings = smooth(u, 0.19, 0.24) * (1 - smooth(u, 0.93, 0.99)) * 0.05 * (Math.sin(Math.PI * through ** 0.6) - 0.5);
    const flat = s < 0 ? 0.62 : 1;
    const lift = s > 0 ? 1 + rings : 1;
    return [0.5 - u, wideAt(u) * Math.sign(c) * Math.abs(c) ** 0.86 * lift, spineAt(u) + highAt(u) * s * flat * lift];
  };
  model.sheet({
    parts: [Math.round(170 * fine), Math.round(56 * fine)], round: true, inside: true, at,
    colour: (u, v) => {
      const s = Math.sin(2 * Math.PI * v);
      const ring = u * 1.25 * FLAPS;
      const through = ring - Math.floor(ring);
      const spots = rough(u * 17, 6 * Math.cos(2 * Math.PI * v) + 9, 3);
      let colour: Tint = tinted(RUST, FLAME, smooth(spots, 0.38, 0.62));
      // Bands of dark gills across its back, and a pale line where each ring ends.
      const back = smooth(s, 0.15, 0.6) * smooth(u, 0.2, 0.24) * (1 - smooth(u, 0.9, 0.96));
      colour = tinted(colour, DARK, 0.85 * back * smooth(through, 0.1, 0.24) * (1 - smooth(through, 0.62, 0.74)));
      colour = tinted(colour, CREAM, 0.6 * back * smooth(through, 0.8, 0.9));
      colour = tinted(colour, DARK, 0.7 * smooth(spots, 0.58, 0.7) * smooth(s, 0, 0.5));
      return tinted(colour, CREAM, 0.85 * smooth(-s, 0.0, 0.55));
    },
    own: (u) => [TRUNK, u, 0, 0], spots: [1.25 * FLAPS, 26],
  });
  // A small shield on its head.
  model.sheet({
    parts: [Math.round(20 * fine), Math.round(22 * fine)],
    at: (u, v) => {
      const [x, w] = [0.505 - 0.155 * u, (2 * v - 1) * 0.072 * Math.sin(Math.PI * (0.06 + 0.9 * u)) ** 0.55];
      return [x, w, spineAt(0) + highAt(0.5 - x) * 1.04 + 0.018 * Math.sin(Math.PI * (0.1 + 0.85 * u)) - 1.8 * w * w + 0.002];
    },
    colour: (u, v) => tinted(tinted(FLAME, DARK, smooth(rough(u * 6, v * 6, 2), 0.45, 0.6) * 0.7), CREAM, 0.7 * smooth(Math.max(Math.abs(2 * v - 1), Math.abs(2 * u - 1)), 0.8, 0.98)),
    own: [TRUNK, 0.05, 1, 0],
  });
  // Its mouth: a ring of plates below its head.
  const plates = 32;
  model.sheet({
    parts: [Math.round(8 * fine), Math.round(plates * 4 * fine)], round: true,
    at: (u, v) => {
      const turn = 2 * Math.PI * v;
      const r = 0.012 + 0.034 * u + 0.004 * Math.cos(turn * 4) * u;
      return [0.375 + r * Math.cos(turn), r * Math.sin(turn), spineAt(0.12) - 0.049 - 0.012 * Math.sin(Math.PI * u) - 0.0025 * Math.abs(Math.sin((plates / 2) * turn)) + 0.02 * (1 - u) ** 3];
    },
    colour: (u) => tinted(DARK, [0.8, 0.55, 0.38], smooth(u, 0.05, 0.4)), own: [TRUNK, 0.1, 1, 0],
  });
}

/** Swimming lobes along its sides, that lie over each other like tiles and beat one after another. */
function flaps(model: Model, fine: number): void {
  for (const side of [1, -1]) {
    for (let i = 0; i < FLAPS; i++) {
      const from = 0.2 + (0.735 * i) / FLAPS;
      const large = Math.sin(Math.PI * (0.2 + 0.72 * (i / (FLAPS - 1)))) ** 0.8;
      const [reach, chord] = [0.05 + 0.185 * large, 0.075 + 0.045 * large];
      const root: Point = [0.5 - from - 0.03, side * wideAt(from) * 0.93, spineAt(from) - 0.01];
      model.sheet({
        parts: [Math.round(26 * fine), Math.round(18 * fine)], inside: side > 0,
        at: (u, v) => {
          // Swept back, rounded at its end, and overlapping the next.
          const front = -0.06 * u ** 1.6 * (1 + large) - 0.03 * u;
          const deep = chord * (1 - 0.35 * u) * Math.sqrt(Math.max(0, 1 - u ** 5));
          return [root[0] + 0.03 + front - v * deep, root[1] + side * reach * u * (1 - 0.18 * v * u), root[2] + 0.007 * (1 - 2 * v) - 0.01 * u * u + 0.006 * Math.sin(Math.PI * v) * (1 - u)];
        },
        colour: (u, v) => {
          const spots = rough(u * 5 + i, v * 3 + 20, 3);
          let colour: Tint = tinted(FLAME, RUST, smooth(spots, 0.35, 0.6));
          // Rods that stiffen its front part, dark at its foot and blue toward its end.
          colour = tinted(colour, DARK, 0.65 * (1 - smooth(u, 0, 0.3)));
          colour = tinted(colour, BLUE, 0.75 * smooth(u, 0.6, 0.86) * (0.6 + 0.4 * smooth(spots, 0.4, 0.6)));
          return tinted(colour, CREAM, 0.8 * smooth(Math.max(u, v), 0.93, 0.99) * smooth(u, 0.1, 0.3));
        },
        own: (u, v): Own => [FLAP, u, i, side * (0.02 + v)], root, spots: [1, 20],
      });
    }
    // Three blades to each side of its end, that stand up like the tail of an aeroplane.
    for (let i = 0; i < 3; i++) {
      const [x, long, steep] = [-0.405 - 0.035 * i, 0.13 - 0.012 * i, 0.72 + 0.2 * i];
      const root: Point = [x, side * 0.02, spineAt(0.93) + 0.008];
      model.sheet({
        parts: [Math.round(16 * fine), Math.round(9 * fine)], inside: side > 0,
        at: (u, v) => {
          const deep = 0.05 * (1 - 0.4 * u) * Math.sqrt(Math.max(0, 1 - u ** 4));
          const back = 0.1 * u ** 1.3 + v * deep;
          return [x - back, root[1] + side * long * u * Math.cos(steep), root[2] + long * u * Math.sin(steep)];
        },
        colour: (u) => tinted(tinted(RUST, FLAME, u), BLUE, 0.8 * smooth(u, 0.55, 0.85)),
        own: (u, v): Own => [TAIL, u, i, side * (0.02 + v)], root, spots: [1, 14],
      });
    }
  }
}

/** How long each of its two arms is, and where they begin. They curl down and in. */
const REACH = 0.4;
const SHOULDER = [0.485, 0.03, -0.014] as const;
const JOINTS = 14;
function arms(model: Model, fine: number): void {
  for (const side of [1, -1]) {
    const root: Point = [SHOULDER[0], side * SHOULDER[1], SHOULDER[2]];
    const thick = (u: number) => 0.0245 * (1 - 0.8 * u ** 1.15) + 0.0015;
    model.sheet({
      parts: [Math.round(JOINTS * 9 * fine), Math.round(18 * fine)], round: true,
      at: (u, v) => {
        const turn = 2 * Math.PI * v;
        const through = u * JOINTS - Math.floor(u * JOINTS);
        // Hard rings with soft skin in between.
        const r = u >= 1 ? 0 : thick(u) * (0.8 + 0.27 * Math.sin(Math.PI * Math.min(1, through * 1.18)) ** 0.5);
        return [root[0] + u * REACH, root[1] + 0.8 * r * Math.cos(turn), root[2] + r * Math.sin(turn)];
      },
      colour: (u, v) => {
        const through = u * JOINTS - Math.floor(u * JOINTS);
        const back = smooth(Math.sin(2 * Math.PI * v), -0.5, 0.5);
        const colour = tinted(tinted(CREAM, FLAME, back), RUST, 0.8 * back * smooth(rough(u * 25, v * 6, 2), 0.4, 0.6));
        return tinted(tinted(colour, DARK, 0.8 * back * smooth(through, 0.55, 0.8)), CREAM, 0.7 * smooth(through, 0.85, 0.95));
      },
      own: (u) => [ARM, u, side, 0], root,
    });
    // A pair of spines below each joint, long and short by turns, and each with thorns of its own.
    for (let j = 1; j < JOINTS; j++) {
      const u = (j + 0.45) / JOINTS;
      const long = (j % 2 ? 0.056 : 0.036) * (1 - 0.62 * u) * (j === 1 ? 0.7 : 1);
      for (const half of [1, -1]) {
        const foot: Point = [root[0] + u * REACH, root[1] + half * 0.5 * thick(u), root[2] - 0.75 * thick(u)];
        const tip = (t: number): Point => [foot[0] + long * (0.12 * t + 0.32 * t * t), foot[1] + half * 0.14 * long * t, foot[2] - long * t];
        const spine = (from: Point, to: Point, wide: number, parts: number) => model.tube([{ at: from, thick: wide }, { at: from.map((part, axis) => mix(part, to[axis]!, 0.55)) as unknown as Point, thick: wide * 0.62 }, { at: to, thick: 0 }], { parts, sides: Math.max(3, Math.round(6 * fine)), colour: (t) => tinted(RUST, CREAM, 0.3 + 0.7 * t), own: [ARM, u, side, 1], root });
        spine(foot, tip(1), 0.0052 * (1 - 0.6 * u), Math.max(2, Math.round(5 * fine)));
        if (fine < 0.4) continue;
        for (const [t, way] of [[0.45, 1], [0.6, -1]] as const) spine(tip(t), [tip(t)[0] + way * long * 0.3, tip(t)[1] + half * 0.05 * long, tip(t)[2] - long * 0.18], 0.0024 * (1 - 0.6 * u), 2);
      }
      // And thorns on its back near the end.
      if (j > 7) model.tube([{ at: [root[0] + u * REACH, root[1], root[2] + 0.7 * thick(u)], thick: 0.0032 }, { at: [root[0] + u * REACH + 0.014, root[1], root[2] + thick(u) + 0.011], thick: 0 }], { parts: 2, sides: 4, colour: CREAM, own: [ARM, u, side, 1], root });
    }
  }
}

/** Large eyes on stalks, each with thousands of lenses. */
export const EYES = { at: [0.41, 0.128, 0.052] as const, size: 0.034 };
function eyes(model: Model, fine: number): void {
  for (const side of [1, -1]) {
    const [x, y, z] = EYES.at;
    model.tube([{ at: [0.425, side * 0.05, 0.03], thick: 0.026 }, { at: [0.42, side * 0.082, 0.041], thick: 0.0205 }, { at: [0.412, side * 0.108, 0.049], thick: 0.0225 }, { at: [0.41, side * 0.122, 0.052], thick: 0.0305 }], { parts: Math.round(14 * fine), sides: Math.round(22 * fine), colour: (u) => tinted(tinted(FLAME, DARK, 0.5 * smooth(u, 0.2, 0.7)), CREAM, 0.7 * smooth(u, 0.86, 0.98)), own: [TRUNK, 0.05, 1, 0] });
    model.sheet({
      parts: [Math.round(30 * fine), Math.round(44 * fine)], round: true, inside: side < 0,
      at: (u, v) => {
        const [up, turn] = [Math.PI * u * 0.72, 2 * Math.PI * v];
        const r = EYES.size;
        return [x + 0.98 * r * Math.sin(up) * Math.cos(turn) * 1.12, side * (y + 0.72 * r * Math.cos(up)), z + 0.94 * r * Math.sin(up) * Math.sin(turn)];
      },
      colour: [0.03, 0.03, 0.035],
      own: (u, v): Own => { const [up, turn] = [Math.PI * u * 0.72, 2 * Math.PI * v]; return [EYE, up * Math.cos(turn), up * Math.sin(turn), side]; },
      root: [x, side * y, z],
    });
  }
}

const MOVES = /* glsl */ `
  attribute vec4 own;
  attribute vec3 root;
  /** How far its beat has come, how strongly it beats, and how far its arms are curled in. */
  uniform vec3 beat;
  uniform float bend;
  /** Turned about an axis along its body. */
  vec3 about(vec3 at, float turn) { float c = cos(turn), s = sin(turn); return vec3(at.x, c * at.y - s * at.z, s * at.y + c * at.z); }
  float beating(float along, float out_) {
    // The wave runs from its head to its tail, and the end of a flap comes after its foot.
    return beat.y * (0.52 * sin(beat.x - along * 0.62 - 1.15 * out_) * (0.45 + 0.75 * out_) - 0.1);
  }
  float curled(float u) { return beat.z * (0.45 * u + 0.75 * u * u); }
  vec3 posed(vec3 at) {
    if (own.x == ${FLAP.toFixed(1)}) {
      float side = sign(own.w);
      at = root + about(at - root, side * beating(own.z + abs(own.w) * 0.8, own.y));
    } else if (own.x == ${TAIL.toFixed(1)}) {
      at = root + about(at - root, sign(own.w) * 0.09 * sin(beat.x * 0.5 - own.z * 0.6 - own.y) * beat.y);
      at.y += 0.05 * bend * own.y;
    } else if (own.x == ${ARM.toFixed(1)}) {
      // Bent along its whole length, the more the nearer to its end.
      vec3 off = at - root;
      float u = own.w > 0.5 ? own.y : clamp(off.x / ${REACH.toFixed(3)}, 0.0, 1.0);
      vec3 mid = root;
      float each = ${REACH.toFixed(3)} * u / 8.0;
      for (int i = 0; i < 8; i++) {
        float turn = curled(u * (float(i) + 0.5) / 8.0);
        mid += each * vec3(cos(turn), 0.0, -sin(turn));
      }
      float turn = curled(u);
      float past = off.x - u * ${REACH.toFixed(3)};
      at = mid + vec3(cos(turn) * past + sin(turn) * off.z, off.y - own.z * 0.03 * u * beat.z, -sin(turn) * past + cos(turn) * off.z);
      at.y += own.z * 0.012 * u;
    }
    // The whole of it bends a little to the side when it turns.
    float back = 0.35 - at.x;
    at.y += bend * back * back * sign(back) * 0.55;
    return at;
  }
  vec3 posedNormal(vec3 at, vec3 normal) {
    if (own.x == ${FLAP.toFixed(1)}) return about(normal, sign(own.w) * beating(own.z + abs(own.w) * 0.8, own.y));
    if (own.x == ${ARM.toFixed(1)}) {
      float turn = curled(own.w > 0.5 ? own.y : clamp((at.x - root.x) / ${REACH.toFixed(3)}, 0.0, 1.0));
      return vec3(cos(turn) * normal.x + sin(turn) * normal.z, normal.y, -sin(turn) * normal.x + cos(turn) * normal.z);
    }
    return normal;
  }
`;
const SKIN: Painted = {
  shared: 'varying vec4 vOwn; varying vec2 vWall; varying vec3 vPlace;',
  vertexTop: MOVES,
  turn: 'objectNormal = posedNormal(position, objectNormal);',
  bend: 'vOwn = own; vWall = uv; vPlace = position; transformed = posed(transformed);',
  fragmentTop: `${UNEVEN}\nfloat facet; float shine;`,
  colour: /* glsl */ `
    float away = length(vStage - eye);
    vec4 broad = grainAt(vPlace * 0.9);
    vec4 spots = grainAt(vPlace * 3.7);
    vec4 grit = grainAt(vPlace * 14.0) * exp(-away * 0.5);
    vec4 fine = grainAt(vPlace * 47.0) * exp(-away * 1.4);
    facet = 0.0;
    shine = 0.0;
    vec2 folds = vec2(0.0);
    if (vOwn.x > 2.5 && vOwn.x < 3.5) {
      // Lenses in a net of six-sided cells.
      vec2 at = vOwn.yz * 26.0;
      vec2 cell = vec2(1.0, 1.7320508);
      vec2 a = mod(at, cell) - 0.5 * cell, b = mod(at - 0.5 * cell, cell) - 0.5 * cell;
      vec2 off = dot(a, a) < dot(b, b) ? a : b;
      off = abs(off);
      float edge = max(off.x, dot(off, vec2(0.5, 0.8660254)));
      float each = max(fwidth(at.x), fwidth(at.y));
      facet = mix(smoothstep(0.5, 0.36, edge), 0.75, smoothstep(0.35, 1.1, each));
      // Whoever is looked at sees a dark spot, that follows them around.
      vec3 to = normalize(-vViewPosition);
      float straight = abs(dot(normalize(vNormal), to));
      float spot = smoothstep(0.965, 0.99, straight);
      vec3 glow = mix(vec3(0.02, 0.1, 0.11), vec3(0.2, 0.09, 0.02), smoothstep(0.2, 0.9, straight));
      glow = mix(glow, vec3(0.06, 0.16, 0.05), smoothstep(-0.1, 0.4, sin(vOwn.z * 5.0 + 1.0)) * 0.6);
      diffuseColor.rgb = mix(vec3(0.008), glow * (1.0 - 0.9 * spot), facet);
    } else {
      diffuseColor.rgb *= 1.0 + 0.4 * broad.x + 0.4 * spots.x + 0.3 * grit.x + 0.25 * fine.x;
      if (vOwn.x > 0.5 && vOwn.x < 1.5) {
        // Fine rods in the front half of each flap.
        float rod = sin(vWall.y * 6.2831853 * 1.0);
        folds.x = rod * smoothstep(0.62, 0.35, abs(vOwn.w)) * smoothstep(0.98, 0.7, vOwn.y);
        diffuseColor.rgb *= 1.0 + 0.3 * folds.x;
        shine = smoothstep(0.45, 0.9, vOwn.y);
      } else if (vOwn.x < 0.5 && vOwn.z < 0.5) {
        // Gills: thin leaves side by side in the dark bands of its back.
        float through = fract(vWall.x);
        float band = smoothstep(0.1, 0.2, through) * smoothstep(0.76, 0.62, through) * smoothstep(0.0, 0.05, vPlace.z - 0.02) * step(0.2, vOwn.y);
        folds.y = sin(vPlace.y * 900.0) * band * exp(-away * 0.9);
        diffuseColor.rgb *= 1.0 + 0.45 * folds.y;
      }
    }`,
  rough: 'roughnessFactor = vOwn.x > 2.5 && vOwn.x < 3.5 ? mix(0.4, 0.1, facet) : clamp(0.46 + 0.25 * grit.x + 0.2 * fine.x, 0.2, 0.9);',
  normal: /* glsl */ `
    if (vOwn.x < 2.5 || vOwn.x > 3.5) {
      normal = uneven(normal, spots.yzw * 0.005 + grit.yzw * 0.012 + fine.yzw * 0.014);
      vec3 along = normalize(dFdx(vPlace) + 1e-6);
      normal = normalize(normal + 0.25 * folds.y * vec3(along.x, along.y, 0.0));
    }`,
  through: 0.75,
};

/** How it swims at a moment. Angles are in radians. */
export interface Swimming {
  at: Vector3;
  heading: number;
  /** How far its head is up, and how far it leans to its left. */
  climbs: number;
  leans: number;
  /** Beats so far, how strong they are from 0 to 1, how far its arms are curled in, and how much it bends to its left. */
  beats: number;
  strong: number;
  curl: number;
  bend: number;
}

export class Anomalocaris {
  readonly group = new Group();
  private readonly beat: IUniform<Vector3> = { value: new Vector3() };
  private readonly bend: IUniform<number> = { value: 0 };
  private readonly mesh: Mesh;

  constructor(air: AirUniforms, size: number, fine: number) {
    const model = new Model();
    trunk(model, fine);
    flaps(model, fine);
    arms(model, fine);
    eyes(model, fine);
    const painted = { ...SKIN, uniforms: { beat: this.beat, bend: this.bend } };
    const look = inAir(new MeshPhysicalMaterial({ vertexColors: true, side: DoubleSide, clearcoat: 0.3, clearcoatRoughness: 0.4, iridescence: 0.35, iridescenceIOR: 1.6, specularColor: new Color(0.9, 0.95, 1) }), air, painted);
    this.mesh = new Mesh(model.geometry(), look);
    this.mesh.customDepthMaterial = shadowIn(air, painted);
    this.mesh.customDepthMaterial.side = DoubleSide;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.group.scale.setScalar(size);
    this.group.add(this.mesh);
  }

  pose({ at, heading, climbs, leans, beats, strong, curl, bend }: Swimming): void {
    this.group.position.copy(at);
    this.group.quaternion.setFromAxisAngle(Z, heading).multiply(TURN.setFromAxisAngle(Y, -climbs)).multiply(TURN.setFromAxisAngle(X, -leans));
    this.beat.value.set(2 * Math.PI * beats, strong, curl);
    this.bend.value = bend;
  }

  dispose(): void {
    this.mesh.customDepthMaterial?.dispose();
  }
}
const [X, Y, Z] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const TURN = new Quaternion();
