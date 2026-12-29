import { AdditiveBlending, Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshPhysicalMaterial, Quaternion, ShaderMaterial, Vector3, type BufferGeometry, type IUniform } from 'three';
import { inAir, shadowIn, WATER, type AirUniforms, type Painted } from './air';
import { smooth } from './chance';
import { Model, tinted, type Point } from './forms';

/**
 * Pikaia, one unit long: a flat ribbon of an animal with a stiff rod along its back, as we have one before we are
 * born. It looks along x, and its back is z.
 */
function pikaiaShape(fine: number): BufferGeometry {
  const model = new Model();
  const [highAt, wideAt] = [(u: number) => 0.085 * Math.sin(Math.PI * Math.min(1, 0.06 + 0.98 * u ** 0.8)) ** 0.7 + 0.004, (u: number) => 0.034 * Math.sin(Math.PI * Math.min(1, 0.1 + 0.95 * u ** 0.7)) ** 0.8 + 0.002];
  model.sheet({
    parts: [Math.round(46 * fine), Math.round(18 * fine)], round: true, inside: true,
    at: (u, v) => { const turn = 2 * Math.PI * v; return [0.5 - u, wideAt(u) * Math.cos(turn), highAt(u) * Math.sin(turn)]; },
    colour: (u, v) => {
      const up = Math.sin(2 * Math.PI * v);
      // Muscles in the shape of an S, one behind the other.
      const band = 0.5 + 0.5 * Math.sin(2 * Math.PI * (u * 26 + 0.55 * Math.sin(up * 3)));
      const body = tinted([0.62, 0.3, 0.25], [0.8, 0.58, 0.44], band * smooth(u, 0.08, 0.2));
      return tinted(body, [0.86, 0.74, 0.55], 0.7 * Math.exp(-(((up - 0.45) / 0.16) ** 2)));
    },
    own: (u) => [0, u, 0, 0],
  });
  // A fin around its end, and two feelers.
  model.sheet({ parts: [Math.round(18 * fine), 2], at: (u, v) => [-0.12 - 0.42 * u, 0, (highAt(0.62 + 0.38 * u) + 0.05 * Math.sin(Math.PI * u ** 0.7)) * (2 * v - 1)], colour: [0.7, 0.5, 0.4], own: (u) => [0, 0.62 + 0.42 * u, 0, 0] });
  for (const side of [1, -1]) model.tube([{ at: [0.48, side * 0.012, 0.01], thick: 0.006 }, { at: [0.53, side * 0.026, 0.028], thick: 0.004 }, { at: [0.57, side * 0.045, 0.03], thick: 0 }], { parts: 3, sides: 4, colour: [0.8, 0.5, 0.4], own: [0, 0, 0, 0] });
  return model.geometry();
}

const WRIGGLES: Painted = {
  shared: 'varying vec4 vOwn;',
  vertexTop: /* glsl */ `
    attribute vec4 own;
    /** How far its beats have come, and how strong they are. */
    attribute vec2 beat;`,
  bend: 'vOwn = own; transformed.y += beat.y * (0.03 + 0.15 * own.y * own.y) * sin(6.2831853 * (beat.x - own.y * 1.05));',
  through: 0.9,
};

export interface Darting {
  at: Vector3;
  way: Vector3;
  size: number;
  beats: number;
  strong: number;
}

/** A shoal of them. */
export class Shoal {
  readonly mesh: InstancedMesh;
  private readonly beat: InstancedBufferAttribute;

  constructor(count: number, fine: number, air: AirUniforms) {
    const shape = pikaiaShape(fine);
    this.beat = new InstancedBufferAttribute(new Float32Array(2 * count), 2).setUsage(DynamicDrawUsage);
    shape.setAttribute('beat', this.beat);
    this.mesh = new InstancedMesh(shape, inAir(new MeshPhysicalMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.3 }), air, WRIGGLES), count);
    this.mesh.customDepthMaterial = shadowIn(air, WRIGGLES);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  pose(i: number, { at, way, size, beats, strong }: Darting): void {
    SIDE.crossVectors(Z, way).normalize();
    BASIS.makeBasis(AHEAD.copy(way).normalize(), SIDE, UP.crossVectors(AHEAD, SIDE));
    this.mesh.setMatrixAt(i, MATRIX.compose(at, TURN.setFromRotationMatrix(BASIS), SIZE.setScalar(size)));
    this.beat.setXY(i, beats, strong);
    this.mesh.instanceMatrix.needsUpdate = this.beat.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.customDepthMaterial?.dispose();
  }
}

/** Comb jellies: clear bags of water that row with eight bands of tiny hairs, which split light into colours. */
export function combJellies(uniforms: Record<string, IUniform>, all: readonly { at: Point; size: number }[], fine: number): InstancedMesh<BufferGeometry, ShaderMaterial> {
  const model = new Model();
  model.sheet({
    parts: [Math.round(40 * fine), Math.round(64 * fine)], round: true, inside: true,
    at: (u, v) => {
      const [up, turn] = [Math.PI * u, 2 * Math.PI * v];
      const lobes = 1 + 0.055 * Math.cos(8 * turn) * Math.sin(up);
      const r = 0.36 * Math.sin(up) ** 0.85 * lobes * (1 + 0.12 * Math.cos(up));
      return [r * Math.cos(turn), r * Math.sin(turn), 0.5 * Math.cos(up) - (u > 0.94 ? 0.06 * (1 - u) : 0)];
    },
    own: (u, v) => [u, v, 0, 0],
  });
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 own;
      varying vec4 vOwn;
      varying vec3 vStage;
      varying vec3 vFacing;
      uniform float breeze;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec3 foot = instanceMatrix[3].xyz;
        float pulse = 1.0 + 0.045 * sin(breeze * 1.1 + 5.0 * foot.x) * sin(3.14159 * own.x);
        vOwn = vec4(own.xy, foot.x, foot.y);
        vec4 at = instanceMatrix * vec4(position * vec3(pulse, pulse, 2.0 - pulse), 1.0);
        at.xyz += 0.12 * vec3(sin(breeze * 0.21 + foot.y), cos(breeze * 0.17 + foot.x), sin(breeze * 0.26 + 2.0 * foot.x));
        vStage = at.xyz;
        vFacing = normalize(mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * at;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vOwn;
      varying vec3 vStage;
      varying vec3 vFacing;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${WATER}
      void main() {
        #include <logdepthbuf_fragment>
        vec3 to = normalize(eye - vStage);
        float slant = 1.0 - abs(dot(to, normalize(vFacing)));
        float rim = pow(slant, 2.4);
        // Eight bands, with waves of colour that run down them.
        float row = abs(fract(vOwn.y * 8.0) - 0.5) * 2.0;
        float band = smoothstep(0.17, 0.08, row) * smoothstep(0.1, 0.2, vOwn.x) * smoothstep(0.86, 0.76, vOwn.x);
        float hairs = 0.6 + 0.4 * sin(vOwn.x * 260.0);
        float wave = fract(vOwn.x * 2.2 - breeze * 0.34 + 0.13 * floor(vOwn.y * 8.0) + vOwn.z);
        vec3 colour = 0.5 + 0.5 * cos(6.2831853 * (vec3(0.0, 0.33, 0.67) + wave * 1.1 + 0.7 * slant));
        float near = pow(max(dot(-to, sunWay), 0.0), 3.0);
        vec3 light = sunlight * vec3(0.55, 0.9, 1.0) * (0.1 * rim + 0.012 + 0.09 * near * rim) + colour * band * hairs * (0.25 + 1.1 * smoothstep(0.0, 0.2, wave) * smoothstep(0.55, 0.25, wave));
        float far = length(eye - vStage);
        gl_FragColor = vec4(light * exp(-(loses + haze) * far), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
  const mesh = new InstancedMesh(model.geometry(), material, all.length);
  all.forEach(({ at, size }, i) => mesh.setMatrixAt(i, MATRIX.compose(AHEAD.set(...at), TURN.setFromAxisAngle(SIDE.set(Math.sin(3 * i), Math.cos(3 * i), 0), 0.5), SIZE.setScalar(size))));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Hallucigenia, one unit long: a worm on seven pairs of soft legs, with long thorns on its back. It climbs about on sponges. */
export function hallucigenia(fine: number): BufferGeometry {
  const model = new Model();
  const back = (u: number): Point => [0.5 - u, 0.02 * Math.sin(7 * u), 0.27 + 0.05 * Math.sin(5 * u) + 0.12 * smooth(0.16 - u, 0, 0.16) - 0.1 * smooth(u, 0.85, 1)];
  model.tube(Array.from({ length: 9 }, (_, i) => ({ at: back(i / 8), thick: [0.03, 0.026, 0.034, 0.037, 0.037, 0.036, 0.034, 0.028, 0][i]! })), { parts: Math.round(60 * fine), sides: Math.round(14 * fine), colour: (u) => tinted([0.66, 0.36, 0.42], [0.85, 0.62, 0.5], 0.5 + 0.5 * Math.sin(u * 90)), own: [0, 1, 1, 0], spots: [30, 10] });
  for (let i = 0; i < 7; i++) {
    const at = back(0.2 + i * 0.105);
    for (const side of [1, -1]) {
      model.tube([{ at, thick: 0.016 }, { at: [at[0] + 0.02, side * 0.07, 0.15], thick: 0.013 }, { at: [at[0] + 0.05 * Math.sin(i * 2 + side), side * 0.1, 0.0], thick: 0.008 }], { parts: Math.round(12 * fine), sides: Math.max(4, Math.round(7 * fine)), colour: [0.72, 0.45, 0.42], own: [0, 1, 0.8, 0] });
      model.tube([{ at: [at[0], side * 0.014, at[2] + 0.02], thick: 0.0135 }, { at: [at[0] - 0.02, side * 0.05, at[2] + 0.14], thick: 0.009 }, { at: [at[0] - 0.07, side * 0.085, at[2] + 0.31], thick: 0 }], { parts: Math.round(8 * fine), sides: Math.max(4, Math.round(7 * fine)), colour: (u) => tinted([0.2, 0.1, 0.12], [0.92, 0.82, 0.62], u), own: [0, 1, 1, 0] });
    }
  }
  return model.geometry();
}

/** Wiwaxia, one unit long: a slug in a coat of shining scales, with two rows of blades on its back. */
export function wiwaxia(fine: number): BufferGeometry {
  const model = new Model();
  const at = (u: number, v: number, off = 0): Point => {
    // From its left foot over its back to its right.
    const [x, turn] = [0.5 - u, Math.PI * v];
    const size = Math.sin(Math.PI * (0.06 + 0.88 * u)) ** 0.6;
    return [x, (0.3 * size + off) * Math.cos(turn), 0.01 + (0.3 * size + off) * Math.sin(turn)];
  };
  model.sheet({ parts: [Math.round(26 * fine), Math.round(30 * fine)], inside: true, at: (u, v) => at(u, v), colour: [0.2, 0.13, 0.08], own: [0, 1, 0.6, 0] });
  const [rows, each] = fine > 0.6 ? [13, 17] : [8, 9];
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < each; k++) {
      const [u, v] = [0.05 + (0.86 * (i + 0.5 * (k % 2))) / rows, (k + 0.5) / each];
      const [foot, tip] = [at(u, v, 0.004), at(Math.min(1, u + 0.13), v, 0.05)];
      const next = at(u, v + 0.045, 0.004);
      const across = [next[0] - foot[0], next[1] - foot[1], next[2] - foot[2]] as const;
      model.sheet({
        parts: [4, 2],
        at: (t, s) => { const w = (2 * s - 1) * Math.sin(Math.PI * (0.22 + 0.76 * t)) ** 0.8; const puff = 0.012 * Math.sin(Math.PI * t) * (1 - w * w); return [foot[0] + (tip[0] - foot[0]) * t + across[0] * w, foot[1] + (tip[1] - foot[1]) * t + across[1] * w + puff * Math.cos(Math.PI * v), foot[2] + (tip[2] - foot[2]) * t + across[2] * w + puff * Math.sin(Math.PI * v)]; },
        colour: (t, s) => tinted(tinted([0.2, 0.16, 0.05], [0.16, 0.3, 0.2], 0.5 + 0.5 * Math.sin(i * 1.7 + k)), [0.8, 0.66, 0.3], 0.7 * t * (1 - Math.abs(2 * s - 1))), own: [0, 1, 1, 0],
      });
    }
    if (i % 2) continue;
    for (const v of [0.36, 0.64]) {
      const [foot, tip] = [at(0.12 + (0.7 * i) / rows, v), at(0.24 + (0.7 * i) / rows, v, 0.24 + 0.12 * Math.sin((Math.PI * i) / rows))];
      model.tube([{ at: foot, thick: 0.02, flat: 0.45 }, { at: tip.map((part, axis) => 0.5 * (part + foot[axis]!)) as unknown as Point, thick: 0.026, flat: 0.4 }, { at: tip, thick: 0 }], { parts: 5, sides: 5, colour: (t) => tinted([0.3, 0.22, 0.08], [0.9, 0.78, 0.45], t), own: [0, 1, 1, 0] });
    }
  }
  return model.geometry();
}

/** A worm that sits in a burrow, one unit long, with a crown of hooks around its mouth. */
export function burrower(fine: number): BufferGeometry {
  const model = new Model();
  const line = Array.from({ length: 8 }, (_, i): { at: Point; thick: number } => { const t = i / 7; return { at: [0.16 * t ** 2.4, 0.03 * Math.sin(5 * t), -0.4 + 1.1 * t], thick: [0.07, 0.075, 0.07, 0.074, 0.068, 0.07, 0.085, 0.05][i]! }; });
  model.tube(line, { parts: Math.round(90 * fine), sides: Math.round(18 * fine), colour: (u) => tinted([0.55, 0.22, 0.2], [0.85, 0.52, 0.42], 0.5 + 0.35 * Math.sin(u * 150) + 0.3 * smooth(u, 0.85, 1)), own: (u) => [0, u, 1, 0.035 * u * u], spots: [40, 12] });
  const end = line.at(-1)!.at;
  for (let i = 0; i < (fine > 0.6 ? 34 : 14); i++) {
    const [turn, u] = [i * 2.4, i / 34];
    const r = 0.052 + 0.03 * Math.sin(Math.PI * u);
    model.tube([{ at: [end[0] + r * Math.cos(turn), end[1] + r * Math.sin(turn), end[2] - 0.07 * u], thick: 0.007 }, { at: [end[0] + 1.75 * r * Math.cos(turn), end[1] + 1.75 * r * Math.sin(turn), end[2] + 0.035 - 0.12 * u], thick: 0 }], { parts: 1, sides: 4, colour: [0.95, 0.85, 0.6], own: [0, 1, 1, 0.035] });
  }
  return model.geometry();
}

export const PINK = new Color(1.1, 0.85, 0.9);
const Z = new Vector3(0, 0, 1);
const [AHEAD, SIDE, UP, SIZE, BASIS, MATRIX, TURN] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Matrix4(), new Matrix4(), new Quaternion()];
