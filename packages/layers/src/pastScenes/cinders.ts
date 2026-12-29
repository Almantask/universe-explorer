import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Points, ShaderMaterial, Vector3, type IUniform } from 'three';
import { limb, sculpt, without } from '../sculpt';
import { AIR, inAir, UNEVEN, type AirUniforms, type Painted } from './air';
import { ASHLAND, BANK, BURROW, inBank, LOG, STUMP } from './ashland';
import { chance, mix, rough, smooth } from './chance';
import type { Glow } from './glow';
import { Shape, trunk } from './plants';

/**
 * Something that is as rough from close by as from far away: hills of all sizes from the smallest that can be seen, which is `size`, to
 * eight times that. While one gets nearer, ever smaller ones appear.
 */
export const ENDLESS = /* glsl */ `
  vec4 endless(vec3 at, float size) {
    float level = log2(size);
    float whole = floor(level);
    float part = level - whole;
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 4; i++) {
      float each = whole + float(i);
      float much = i == 0 ? 1.0 - part : i == 3 ? part : 1.0;
      sum += much * grainAt(at * exp2(-3.0 - each) + 0.137 * mod(each, 8.0));
    }
    return sum;
  }
`;

/** Ash that has come down on everything, with what is burnt showing through. */
export const ASH: Painted = {
  shared: 'varying vec2 vLook;',
  vertexTop: 'attribute vec2 look;',
  bend: 'vLook = look;',
  fragmentTop: `${UNEVEN}${ENDLESS}`,
  colour: /* glsl */ `
    float away = max(length(vStage - eye), 1e-5);
    vec4 broad = grainAt(vStage * 0.13);
    vec4 clods = grainAt(vStage * 0.8) * exp(-away / 30.0);
    vec4 fine = endless(vStage, 0.003 * away);
    vec4 specks = endless(vStage + 0.31, 0.011 * away);
    vec3 grey = mix(vec3(0.17, 0.158, 0.148), vec3(0.37, 0.35, 0.33), clamp(0.5 + 0.35 * fine.x + 0.25 * specks.x, 0.0, 1.0));
    // In between lie bits of coal, and of clay that was thrown up.
    grey = mix(grey, vec3(0.035, 0.031, 0.029), 0.5 * smoothstep(0.35, 0.95, specks.x + 0.25 * clods.x));
    grey = mix(grey, vec3(0.3, 0.215, 0.145), 0.4 * smoothstep(0.35, 0.95, -specks.x));
    float bare = smoothstep(0.35, 0.75, vLook.x + 0.5 * broad.x + 0.4 * clods.x + 0.16 * fine.x);
    diffuseColor.rgb = mix(grey, vec3(0.045, 0.04, 0.037) * (1.0 + 0.8 * fine.x), 0.8 * bare) * (1.0 + 0.25 * broad.x);
    diffuseColor.rgb *= 1.0 - vLook.y;`,
  rough: 'roughnessFactor = 1.0;',
  normal: 'normal = uneven(normal, fine.yzw * 0.019 + clods.yzw * 0.02 * exp(-away / 12.0));',
};

/** Wood that has burnt until it was all coal: in cracked blocks, with ash on whatever faces up. `hot` is GLSL for how much it still glows. */
export function charred(air: AirUniforms, glow: Glow, hot = '0.0', fine = 1): MeshStandardMaterial {
  return inAir(new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), air, {
    uniforms: glow as unknown as Record<string, IUniform>,
    vertexTop: 'varying float vOwn;',
    bend: /* glsl */ `
      #ifdef USE_INSTANCING
        vOwn = fract(37.3 * instanceMatrix[3].x + 11.7 * instanceMatrix[3].y);
      #else
        vOwn = 0.0;
      #endif`,
    fragmentTop: `varying float vOwn; uniform vec3 glowAt; uniform float glows;${UNEVEN}${ENDLESS}`,
    colour: /* glsl */ `
      float away = max(length(vStage - eye), 1e-4);
      vec3 lengthways = vec3(1.0, 1.0, 0.55);
      vec4 blocks = grainAt(vStage * ${(1.7 * fine).toFixed(2)} * lengthways) * exp(-away / 60.0);
      vec4 small = grainAt(vStage * ${(6.4 * fine).toFixed(2)} * lengthways) * exp(-away / 16.0);
      vec4 fine = endless(vStage, 0.006 * away);
      float crack = max(1.0 - smoothstep(0.0, 0.1, abs(blocks.x)), 0.8 * (1.0 - smoothstep(0.0, 0.11, abs(small.x))));
      vec3 faces = mat3(toStage) * normalize(vNormal);
      vec3 coal = mix(vec3(0.012, 0.011, 0.011), vec3(0.06, 0.055, 0.052), clamp(0.45 + 0.7 * small.x + 0.4 * fine.x, 0.0, 1.0)) * (1.0 - 0.8 * crack);
      float ashen = smoothstep(0.3, 1.05, faces.z + 0.2 * fine.x + 0.22 * small.x + 0.2 * blocks.x);
      diffuseColor.rgb *= mix(coal, vec3(0.27, 0.255, 0.24) * (1.0 + 0.4 * fine.x), 0.9 * ashen);
      float hot = ${hot};
      // Air comes and goes, and so does the glow.
      float breathes = 0.72 + 0.5 * grainAt(vec3(vStage.xy * 0.9, breeze * 0.04)).x + 0.16 * sin(1.9 * breeze + 7.0 * blocks.x);
      float shines = clamp(hot * (0.25 * smoothstep(0.3, -0.2, small.x) + 1.1 * crack) * breathes, 0.0, 1.6);
      totalEmissiveRadiance += mix(vec3(1.0, 0.07, 0.006), vec3(1.0, 0.4, 0.09), clamp(shines, 0.0, 1.0)) * shines * shines * 3.6 * (1.0 - 0.8 * ashen);`,
    rough: 'roughnessFactor = mix(0.62, 1.0, ashen);',
    normal: 'normal = uneven(normal, (blocks.yzw * 0.03 + small.yzw * 0.03 + fine.yzw * 0.016) * lengthways);',
  });
}

/** What is left of a tree: a black trunk with a splintered end, and the stumps of its thicker branches. */
export function snag(seed: number, high: number, { sides, branches }: { sides: number; branches: number }): BufferGeometry {
  const shape = new Shape();
  const random = chance(seed);
  const foot = 0.026 * high + 0.06;
  const [leanX, leanY] = [0.1 * (random() - 0.5), 0.1 * (random() - 0.5)];
  const at = (t: number): [number, number, number] => [high * (leanX * t + 0.014 * Math.sin(5 * t + seed)), high * (leanY * t + 0.014 * Math.sin(4.1 * t + 2 * seed)), high * t - 0.15];
  const thick = (t: number) => foot * (0.34 + 0.66 * (1 - t) ** 0.8 + 0.75 * Math.exp(-26 * t));
  const steps = sides > 6 ? 16 : 6;
  trunk(shape, Array.from({ length: steps + 1 }, (_, i) => (i / steps) ** 1.4).map((t) => ({ at: at(t), thick: thick(t) * (1 + 0.1 * (random() - 0.5)) })), sides);
  // Its end is torn into splinters.
  const [tx, ty, tz] = at(1);
  const end = thick(1);
  for (let i = 0; i < (sides > 6 ? 9 : 4); i++) {
    const turn = 2.4 * i + random();
    const [cx, sy] = [Math.cos(turn), Math.sin(turn)];
    const long = high * (0.02 + 0.06 * random());
    trunk(shape, [{ at: [tx + 0.55 * end * cx, ty + 0.55 * end * sy, tz - 0.1], thick: 0.5 * end }, { at: [tx + 0.75 * end * cx, ty + 0.75 * end * sy, tz + 0.5 * long], thick: 0.26 * end }, { at: [tx + 0.8 * end * cx, ty + 0.9 * end * sy, tz + long], thick: 0.004 }], 4);
  }
  for (let i = 0; i < branches; i++) {
    const t = 0.3 + 0.66 * ((i + 0.7 * random()) / branches);
    const turn = 2.4 * i + 1.5 * random();
    const long = high * (0.05 + 0.24 * random() ** 1.7) * (1.25 - 0.8 * t);
    let here = new Vector3(...at(t));
    let steep = 0.1 + 0.6 * random();
    let round = turn;
    const line: { at: readonly [number, number, number]; thick: number }[] = [];
    const joints = sides > 6 ? 6 : 3;
    const from = 0.42 * thick(t) * (0.5 + 0.6 * random());
    for (let k = 0; k <= joints; k++) {
      line.push({ at: here.toArray() as [number, number, number], thick: Math.max(0.006, from * (1 - 0.86 * (k / joints))) });
      here = here.clone().add(new Vector3(Math.cos(round) * Math.cos(steep), Math.sin(round) * Math.cos(steep), Math.sin(steep)).multiplyScalar(long / joints));
      steep += 0.5 * (random() - 0.35);
      round += 0.7 * (random() - 0.5);
      // Twigs, a few of which are left.
      if (k > 0 && k < joints && random() < 0.75) {
        const [side, up, reach] = [round + (random() < 0.5 ? -1 : 1) * (0.6 + 0.5 * random()), steep + 0.5 * random(), long * (0.14 + 0.3 * random())];
        const middle = here.clone().add(new Vector3(Math.cos(side) * Math.cos(up), Math.sin(side) * Math.cos(up), Math.sin(up)).multiplyScalar(0.55 * reach));
        const tip = middle.clone().add(new Vector3(Math.cos(side + 0.3) * Math.cos(up + 0.3), Math.sin(side + 0.3) * Math.cos(up + 0.3), Math.sin(up + 0.3)).multiplyScalar(0.45 * reach));
        trunk(shape, [{ at: here.toArray() as [number, number, number], thick: 0.35 * from }, { at: middle.toArray() as [number, number, number], thick: 0.2 * from }, { at: tip.toArray() as [number, number, number], thick: 0.004 }], 4);
      }
    }
    trunk(shape, line, sides > 6 ? 7 : 4);
  }
  return shape.geometry();
}

/** The burnt tree above the burrow, whose roots hold the bank together, and one that has fallen and glows. */
export function roots(sides: number): BufferGeometry {
  const shape = new Shape();
  const random = chance(77);
  const [sx, sy, sz] = STUMP;
  const foot = 0.23;
  trunk(shape, Array.from({ length: 15 }, (_, i) => i / 14).map((t) => ({ at: [sx - 0.25 * t * t, sy + 0.12 * t, sz - 0.25 + 3.4 * t], thick: foot * (0.62 + 0.9 * Math.exp(-7 * t)) * (1 + 0.05 * (random() - 0.5)) * (t === 1 ? 0.3 : 1) })), 2 * sides);
  // Each runs over the ground, and in and out of it. The first two lie to the left and to the right of the burrow, and one above it.
  const ways: readonly (readonly [turn: number, long: number, thick: number, bends: number])[] = [[-0.33, 1.05, 0.05, 0.42], [0.42, 1.0, 0.056, -0.5], [0.02, 0.62, 0.036, 0.24], [1.15, 1.25, 0.066, 0.4], [-1.15, 1.15, 0.06, -0.5], [2.1, 1.3, 0.07, 0.3], [3.2, 1.2, 0.06, -0.4], [-2.2, 1.35, 0.07, 0.35], [0.78, 0.8, 0.03, 0.8], [-0.72, 0.85, 0.034, -0.7]];
  ways.forEach(([turn, long, thick, bends], n) => {
    const line = Array.from({ length: 23 }, (_, i) => {
      const t = i / 22;
      const off = 0.08 + long * t;
      const round = turn + bends * t * t + 0.12 * Math.sin(9 * t + 2 * n);
      const [x, y] = [sx + off * Math.cos(round), sy + off * Math.sin(round)];
      const wide = thick * (1.35 - 1.15 * t) * (1 + 0.12 * Math.sin(17 * t + n));
      // It sinks in towards its end.
      const out = mix(0.5, -0.9, t ** 1.6) + 0.35 * Math.sin(7 * t + 1.7 * n);
      return { at: [x, y, ASHLAND.high(x, y) + wide * out + 0.18 * (1 - smooth(t, 0, 0.3))] as const, thick: wide };
    });
    trunk(shape, line, sides);
  });
  // Thin ones hang down over the opening.
  for (let i = 0; i < 12; i++) {
    const y = 0.085 * (random() - 0.5) * 1.6;
    const [x, top] = [-0.645 + 0.03 * random(), 0.115 + 0.02 * random()];
    const long = 0.018 + 0.05 * random();
    trunk(shape, Array.from({ length: 7 }, (_, k) => ({ at: [x + 0.018 * Math.sin(0.5 * k + i) + 0.004 * k, y + 0.012 * Math.sin(0.8 * k + 2 * i), top + 0.012 - (long * k) / 6] as const, thick: 0.0024 * (1 - 0.13 * k) })), 5);
  }
  return shape.geometry();
}
export function fallen(sides: number): BufferGeometry {
  const shape = new Shape();
  const random = chance(12);
  const { from, to, thick } = LOG;
  const steps = 36;
  const line = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return { at: [mix(from[0], to[0], t), mix(from[1], to[1], t) + 0.03 * Math.sin(5 * t), mix(from[2], to[2], t) + 0.012 * Math.sin(9 * t)] as const, thick: thick * (0.72 + 0.45 * t + 0.07 * (rough(14 * t, 2, 3) - 0.5)) };
  });
  // Its near end is broken.
  trunk(shape, [{ at: [line[0]!.at[0] + 0.05, line[0]!.at[1] - 0.008, line[0]!.at[2]], thick: 0.02 }, ...line], sides);
  for (let i = 0; i < 9; i++) {
    const turn = 0.7 * i;
    const [y, z, long] = [0.045 * Math.cos(turn), 0.045 * Math.sin(turn), 0.05 + 0.09 * random()];
    trunk(shape, [{ at: [from[0] + 0.06, from[1] + y, from[2] + z], thick: 0.026 }, { at: [from[0] - 0.4 * long, from[1] + 1.1 * y, from[2] + 1.1 * z], thick: 0.013 }, { at: [from[0] - long, from[1] + 1.2 * y, from[2] + 1.2 * z], thick: 0.001 }], 5);
  }
  for (const [t, turn, long] of [[0.24, 0.9, 0.34], [0.5, -2.2, 0.42], [0.7, 1.4, 0.55]] as const) {
    const { at } = line[Math.round(t * steps)]!;
    trunk(shape, Array.from({ length: 6 }, (_, k) => ({ at: [at[0] + 0.3 * long * (k / 5), at[1] + long * (k / 5) * Math.cos(turn), at[2] + long * (k / 5) * Math.abs(Math.sin(turn))] as const, thick: 0.03 * (1 - 0.15 * k) })), 7);
  }
  return shape.geometry();
}

/** The bank with the burrow in it. Below it, the ground is a little lower than it would be. */
export function burrow(air: AirUniforms, cell: number): Mesh {
  const { from, to, end, wide } = BURROW;
  const form = (x: number, y: number, z: number): number => {
    const top = ASHLAND.high(x, y) + 0.012 * inBank(x, y, 0.04) - 0.012 + 0.006 * (rough(34 * x, 34 * y + 60 * z, 2) - 0.5);
    const hole = Math.min(limb(x, y, z, from, to, wide * 1.12, wide * 0.94), limb(x, y, z, to, end, wide * 0.94, wide)) + 0.012 * (rough(26 * x + 3, 26 * (y + z), 2) - 0.5);
    return without(0.72 * (z - top), hole, 0.014);
  };
  const paint = (x: number, y: number, z: number) => {
    // Light hardly gets into it.
    const deep = smooth(-x, 0.63, 0.82) * smooth(ASHLAND.high(x, y) - z, 0.02, 0.05);
    return [smooth(ASHLAND.high(x, y) - z, 0.012, 0.03) * 0.8, 0.96 * deep, 0] as const;
  };
  const { places, normals, colours, faces } = sculpt(form, paint, [BANK.from[0], BANK.from[1], -0.09], [BANK.to[0], BANK.to[1], 0.42], cell);
  const looks = new Float32Array((2 * places.length) / 3);
  for (let i = 0; i < looks.length / 2; i++) looks.set([colours[3 * i]!, colours[3 * i + 1]!], 2 * i);
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(places, 3));
  shape.setAttribute('normal', new BufferAttribute(normals, 3));
  shape.setAttribute('look', new BufferAttribute(looks, 2));
  shape.setIndex(new BufferAttribute(faces, 1));
  const mesh = new Mesh(shape, inAir(new MeshStandardMaterial({ roughness: 1 }), air, ASH));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export interface Falling {
  count: number;
  /** Metres from whoever looks to each side of the box that they fall in, how wide a flake is, and how many metres it falls in a second. */
  reach: number;
  wide: number;
  falls: number;
  /** How much of the glow of the embers it throws on. */
  glints: number;
}

/** Ash that comes down like snow, around whoever looks. */
export function ashFall(air: AirUniforms, glow: Glow, { count, reach, wide, falls, glints }: Falling, seed: number): Points<BufferGeometry, ShaderMaterial> {
  const random = chance(seed);
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(Float32Array.from({ length: 3 * count }, random), 3));
  shape.setAttribute('own', new BufferAttribute(Float32Array.from({ length: 3 * count }, random), 3));
  const num = (value: number) => value.toFixed(7);
  const material = new ShaderMaterial({
    uniforms: { ...(air as Record<string, IUniform>), ...(glow as unknown as Record<string, IUniform>) },
    vertexShader: /* glsl */ `
      attribute vec3 own;
      uniform float breeze;
      uniform vec3 eye;
      uniform vec2 screen;
      uniform vec3 glowAt;
      uniform float glows;
      varying vec3 vStage;
      varying float vThere;
      varying float vLit;
      varying vec4 vOwn;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        float side = ${num(2 * reach)};
        float t = breeze * (0.7 + 0.6 * own.y);
        vec3 drift = ${num(falls)} * vec3(0.55 * breeze, -0.2 * breeze, -t);
        // It rocks from side to side while it falls.
        drift.xy += ${num(0.05 * reach)} * vec2(sin(1.3 * t + 40.0 * own.x), cos(1.1 * t + 60.0 * own.z));
        vec3 at = eye + side * (fract(position + (drift - eye) / side) - 0.5);
        vStage = at;
        float away = length(at - eye);
        float size = ${num(wide)} * (0.45 + 1.1 * own.x * own.x);
        float pixels = 1.2 * screen.y * size / away;
        float drawn = max(pixels, 1.6);
        vThere = smoothstep(${num(0.035 * reach)}, ${num(0.14 * reach)}, away) * smoothstep(${num(reach)}, ${num(0.6 * reach)}, away) * min(1.0, pixels * pixels / (drawn * drawn) * 1.8);
        float off = length(glowAt - at);
        vLit = glows * ${num(glints)} / (0.06 + off * off);
        vOwn = vec4(own, 1.5 * t + 30.0 * own.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        #include <logdepthbuf_vertex>
        gl_PointSize = min(drawn, 0.09 * screen.y);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vStage;
      varying float vThere;
      varying float vLit;
      varying vec4 vOwn;
      ${AIR}
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 at = 2.0 * gl_PointCoord - 1.0;
        float c = cos(vOwn.w), s = sin(vOwn.w);
        at = vec2(c * at.x - s * at.y, s * at.x + c * at.y);
        // A thin flake that turns over, with a torn edge.
        at.y /= 0.35 + 0.6 * abs(cos(1.7 * vOwn.w + vOwn.x * 9.0));
        float torn = grainAt(vec3(at * 0.17 + vOwn.xy, vOwn.z)).x;
        float there = smoothstep(0.75, 0.6, length(at) + 0.5 * torn) * vThere;
        if (there < 0.01) discard;
        vec3 light = mix(horizon, zenith, 0.35) * (0.95 + 0.5 * torn) + vec3(1.0, 0.42, 0.13) * vLit * (0.3 + 0.2 * torn);
        gl_FragColor = vec4(developed(throughAir(light, vStage)), there);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const points = new Points(shape, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}
