import { BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedMesh, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Vector3, type DataTexture } from 'three';
import { GRAIN } from '../grainTexture';
import { inAir, UNEVEN, type AirUniforms } from './air';
import { chance, mix, smooth } from './chance';
import { strip, type Leaf } from './leaves';

type Point = readonly [number, number, number];

/** Collects the corners and faces of a shape. */
export class Shape {
  readonly places: number[] = [];
  readonly normals: number[] = [];
  readonly spots: number[] = [];
  readonly colours: number[] = [];
  /** How far each corner gives way to the wind, in metres for a strong one. */
  readonly gives: number[] = [];
  readonly faces: number[] = [];

  corner(at: Vector3, normal: Vector3, u: number, v: number, dark: number, gives: number): number {
    this.places.push(at.x, at.y, at.z);
    this.normals.push(normal.x, normal.y, normal.z);
    this.spots.push(u, v);
    this.colours.push(dark, dark, dark);
    this.gives.push(gives);
    return this.gives.length - 1;
  }

  geometry(): BufferGeometry {
    const shape = new BufferGeometry();
    const set = (name: string, values: number[], size: number) => shape.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
    set('position', this.places, 3);
    set('normal', this.normals, 3);
    set('uv', this.spots, 2);
    set('color', this.colours, 3);
    set('gives', this.gives, 1);
    shape.setIndex(this.faces);
    return shape;
  }
}

const UP = new Vector3(0, 0, 1);

export interface Bough {
  from: Vector3;
  /** Which way it grows, seen from above, and how steeply at its foot and at its end, in radians. */
  round: number;
  steep: readonly [number, number];
  long: number;
  wide: number;
  parts: number;
  leaf: Leaf;
  /** How far its two halves are folded up, as a share of its width. 0 leaves it flat, with half the faces. */
  fold?: number;
  /** How far it is turned about itself. */
  roll?: number;
  dark?: readonly [number, number];
  /** How much its foot gives way to the wind already. */
  gives?: number;
  /** How much its light comes from above rather than from where it faces. */
  soft?: number;
}

/** A leaf or a branch full of leaves: a strip that bends down under its own weight. */
export function bough(shape: Shape, { from, round, steep, long, wide, parts, leaf, fold = 0, roll = 0, dark = [0.45, 1], gives = 0, soft = 0.5 }: Bough): Vector3 {
  const { u, v } = strip(leaf);
  const at = from.clone();
  const [out, side] = [new Vector3(Math.cos(round), Math.sin(round), 0), new Vector3(-Math.sin(round), Math.cos(round), 0)];
  const rows: number[][] = [];
  for (let i = 0; i <= parts; i++) {
    const t = i / parts;
    const lean = steep[0] + (steep[1] - steep[0]) * t;
    const along = out.clone().multiplyScalar(Math.cos(lean)).addScaledVector(UP, Math.sin(lean));
    if (i > 0) at.addScaledVector(along, long / parts);
    const across = side.clone().applyAxisAngle(along, roll);
    const face = new Vector3().crossVectors(along, across);
    const give = gives + (0.12 * long * t * t) / 1.2;
    const shade = dark[0] + (dark[1] - dark[0]) * t;
    const row: number[] = [];
    for (const k of fold > 0 ? [-1, 0, 1] : [-1, 1]) {
      const place = at.clone().addScaledVector(across, (k * wide) / 2).addScaledVector(face, Math.abs(k) * fold * wide * 0.5);
      const normal = face.clone().addScaledVector(across, -k * fold).normalize().lerp(UP, soft).normalize();
      row.push(shape.corner(place, normal, u[0] + (u[1] - u[0]) * t, v[0] + (v[1] - v[0]) * (0.5 + k / 2), shade, give));
    }
    const before = rows.at(-1);
    if (before) for (let k = 1; k < row.length; k++) shape.faces.push(before[k - 1]!, row[k - 1]!, row[k]!, before[k - 1]!, row[k]!, before[k]!);
    rows.push(row);
  }
  return at;
}

/** A trunk or a branch without leaves, through some places, as thick as they say. */
export function trunk(shape: Shape, line: readonly { at: Point; thick: number }[], sides: number, { dark = 1, gives = 0 }: { dark?: number; gives?: number } = {}): void {
  let along = new Vector3();
  let long = 0;
  line.forEach(({ at, thick }, i) => {
    const here = new Vector3(...at);
    const [before, after] = [new Vector3(...line[Math.max(0, i - 1)]!.at), new Vector3(...line[Math.min(line.length - 1, i + 1)]!.at)];
    along = after.sub(before).normalize();
    if (i > 0) long += here.distanceTo(new Vector3(...line[i - 1]!.at));
    const side = Math.abs(along.z) > 0.9 ? new Vector3(1, 0, 0).cross(along).normalize() : new Vector3().crossVectors(UP, along).normalize();
    const other = new Vector3().crossVectors(along, side);
    for (let k = 0; k <= sides; k++) {
      const turn = (2 * Math.PI * k) / sides;
      const normal = side.clone().multiplyScalar(Math.cos(turn)).addScaledVector(other, Math.sin(turn));
      shape.corner(here.clone().addScaledVector(normal, thick), normal, k / sides, long, dark, (gives * i) / line.length);
      if (i > 0 && k > 0) {
        const last = shape.gives.length - 1;
        const [a, b, c, d] = [last - sides - 2, last - sides - 1, last - 1, last];
        shape.faces.push(a, b, d, a, d, c);
      }
    }
  });
}

/** A rosette of fronds around one place. */
export function rosette(shape: Shape, { leaf, count, long, wide, parts, steep, fold = 0, at = new Vector3(), gives = 0, soft, dark }: Pick<Bough, 'leaf' | 'long' | 'wide' | 'parts' | 'steep' | 'fold' | 'gives' | 'soft' | 'dark'> & { count: number; at?: Vector3 }, random: () => number): void {
  for (let i = 0; i < count; i++) {
    const size = 0.72 + 0.42 * random();
    // The inner ones are younger and stand up more.
    const inner = (i % 3) / 3;
    bough(shape, {
      from: at, round: (2 * Math.PI * (i + 0.7 * random())) / count, steep: [steep[0] + 0.25 * inner + 0.2 * (random() - 0.5), steep[1] + 0.45 * inner + 0.3 * (random() - 0.5)],
      long: long * size, wide: wide * size, parts, leaf, fold, gives, roll: 0.5 * (random() - 0.5), ...(soft === undefined ? {} : { soft }), ...(dark ? { dark } : {}),
    });
  }
}

const plant = (seed: number, make: (shape: Shape, random: () => number) => void): BufferGeometry => {
  const shape = new Shape();
  make(shape, chance(seed));
  return shape.geometry();
};

/** Ferns, from close by, from a few steps away, and from afar. */
export const ferns = (): BufferGeometry[] => [
  ...[3, 4, 5].map((seed) => plant(seed, (shape, random) => rosette(shape, { leaf: 'fern', count: 13, long: 1.05, wide: 0.34, parts: 7, steep: [1.12, -0.5], fold: 0.22 }, random))),
  plant(6, (shape, random) => rosette(shape, { leaf: 'fern', count: 9, long: 1.05, wide: 0.36, parts: 4, steep: [1.12, -0.5] }, random)),
  plant(7, (shape, random) => rosette(shape, { leaf: 'fern', count: 6, long: 1.1, wide: 0.46, parts: 2, steep: [0.95, -0.35] }, random)),
];

export const deadFern = (): BufferGeometry => plant(8, (shape, random) => rosette(shape, { leaf: 'deadFern', count: 8, long: 0.95, wide: 0.3, parts: 4, steep: [0.5, -0.5] }, random));

export const cycad = (parts = 6): BufferGeometry => plant(9, (shape, random) => rosette(shape, { leaf: 'cycad', count: 26, long: 1.7, wide: 0.42, parts, steep: [1.15, -0.05], fold: 0.3, at: new Vector3(0, 0, 0.55), dark: [0.4, 1] }, random));
export const cycadTrunk = (): BufferGeometry => plant(10, (shape) => trunk(shape, [[0, 0.24], [0.15, 0.32], [0.4, 0.3], [0.62, 0.12]].map(([z, thick]) => ({ at: [0, 0, z!], thick: thick! })), 10, { dark: 0.8 }));

/** Creeps over the ground, long before there was any grass. */
export const clubmoss = (parts = 3): BufferGeometry => plant(15, (shape, random) => rosette(shape, { leaf: 'clubmoss', count: 9, long: 0.5, wide: 0.3, parts, steep: [0.75, -0.35], dark: [0.35, 1] }, random));

/** Stems that stand close together: some crossed cards. */
export const tuft = (leaf: Leaf, high: number, wide: number, cards = 3): BufferGeometry =>
  plant(11, (shape, random) => {
    for (let i = 0; i < cards; i++) {
      const round = (Math.PI * (i + 0.5 * random())) / cards;
      const from = new Vector3(0.12 * wide * (random() - 0.5), 0.12 * wide * (random() - 0.5), -0.02);
      bough(shape, { from, round, steep: [1.45, 1.1], long: high, wide, parts: 2, leaf, dark: [0.3, 1], soft: 0.75 });
    }
  });

/** Dead leaves flat on the ground. */
export const litter = (): BufferGeometry => plant(12, (shape) => void bough(shape, { from: new Vector3(-0.8, 0, 0.03), round: 0, steep: [0.02, -0.02], long: 1.6, wide: 0.9, parts: 1, leaf: 'litter', dark: [1, 1], soft: 0 }));

/** A tree fern, whose trunk is what is left of its old fronds. */
export const treeFern = (high: number, parts = 7, leaf: Leaf = 'fern'): { leaves: BufferGeometry; wood: BufferGeometry } => ({
  leaves: plant(13, (shape, random) => {
    const at = new Vector3(0.12, 0, high);
    rosette(shape, { leaf, count: 17, long: 2.7, wide: 0.86, parts, steep: [0.95, -0.75], fold: 0.16, at, gives: 0.06, dark: [0.5, 1] }, random);
    rosette(shape, { leaf: 'deadFern', count: 6, long: 1.7, wide: 0.5, parts: 3, steep: [-0.5, -1.45], at, gives: 0.04 }, random);
  }),
  wood: plant(14, (shape) => trunk(shape, [[0, 0.3], [0.3, 0.2], [0.5, 0.15], [0.9, 0.13], [1, 0.16]].map(([share, thick]) => ({ at: [0.12 * share! ** 2, 0, share! * high], thick: thick! })), 9, { dark: 0.55, gives: 0.05 })),
});

/** A tree like a monkey puzzle: a bare trunk, and a crown of branches that hang down and turn up at their ends. */
export function monkeyPuzzle(seed: number, high: number, { whorls, each, parts }: { whorls: number; each: number; parts: number }): { leaves: BufferGeometry; wood: BufferGeometry } {
  const [leaves, wood] = [new Shape(), new Shape()];
  const random = chance(seed);
  const lean = 0.35 * (random() - 0.5);
  const middle = (share: number) => new Vector3(lean * share * share * 2, 0.4 * Math.sin(3 * share) * lean, share * high);
  const thick = (share: number) => high * (0.0105 + 0.014 * (1 - share) ** 1.4 + 0.012 * Math.exp(-share * 34));
  trunk(wood, Array.from({ length: 13 }, (_, i) => (i / 12) ** 1.15).map((share) => ({ at: middle(share).toArray(), thick: share === 1 ? 0.02 : thick(share) })), 12, { gives: 0.12 });
  for (let w = 0; w < whorls; w++) {
    const up = w / (whorls - 1);
    const share = 0.52 + 0.47 * up;
    // As wide as an umbrella below its top, and thinner further down where light hardly gets.
    const reach = high * (0.2 * Math.sqrt(1 - (0.93 * up) ** 2.6) * (0.72 + 0.28 * Math.min(1, up * 4)));
    for (let k = 0; k < each; k++) {
      if (up < 0.35 && random() < 0.22) continue;
      const round = (2 * Math.PI * (k + 0.4 * w + 0.3 * random())) / each;
      const long = reach * (0.78 + 0.34 * random());
      const from = middle(share).addScaledVector(UP, 0.25 * (random() - 0.5));
      const steep = [0.35 * up + 0.1 - 0.35 * (1 - up), 0.35 + 0.4 * up] as const;
      // The branch itself, and what grows on it.
      const line: { at: Point; thick: number }[] = [];
      const at = from.clone();
      const way = (t: number) => steep[0] - 0.55 * Math.sin(Math.PI * t) * (1 - 0.6 * up) + (steep[1] - steep[0]) * t * t;
      const joints = 5;
      for (let i = 0; i <= joints; i++) {
        const t = i / joints;
        line.push({ at: at.toArray() as unknown as Point, thick: 0.004 * high * (1 - 0.8 * t) });
        const here = at.clone();
        const angle = way(t);
        at.add(new Vector3(Math.cos(round) * Math.cos(angle), Math.sin(round) * Math.cos(angle), Math.sin(angle)).multiplyScalar(long / joints));
        if (i < 1) continue;
        const give = 0.1 * t;
        const dark = [0.42 + 0.25 * up, 0.72 + 0.28 * up] as const;
        for (const side of i === joints ? [0] : [-1, 1]) {
          const size = 0.075 * high * (1 - 0.32 * t) * (0.8 + 0.4 * random());
          for (const roll of [0.25, -1.1]) bough(leaves, { from: here, round: round + side * (0.75 + 0.3 * random()), steep: [angle + 0.05, angle + 0.55 + 0.3 * random()], long: size, wide: size * 0.36, parts, leaf: 'monkeyPuzzle', roll: roll + 0.4 * random(), gives: give, dark, soft: 0.3 });
        }
      }
      trunk(wood, line, 4, { dark: 0.8, gives: 0.1 });
    }
  }
  return { leaves: leaves.geometry(), wood: wood.geometry() };
}

const WIND = /* glsl */ `
  attribute float gives;
  ${GRAIN}
  vec3 blown(float gives, vec3 at) {
    #ifdef USE_INSTANCING
      vec3 foot = instanceMatrix[3].xyz;
      mat3 turned = mat3(instanceMatrix);
    #else
      vec3 foot = vec3(modelMatrix[3].xyz);
      mat3 turned = mat3(1.0);
    #endif
    float gust = grainAt(vec3(foot.xy * 0.011 - breeze * vec2(0.021, -0.006), 0.4)).x;
    float flutter = sin(breeze * 2.1 + 2.3 * foot.x + 1.7 * foot.y + 3.0 * at.x) + 0.6 * sin(breeze * 3.7 + 4.1 * at.y + foot.x);
    vec2 push = vec2(0.9, -0.3) * (0.45 + 0.9 * gust) + 0.16 * flutter * vec2(0.4, 1.0);
    vec3 sway = vec3(push, -0.35 * dot(push, push)) * gives;
    return sway * turned / dot(turned[0], turned[0]);
  }
`;

export interface PlantLooks {
  leaves: MeshStandardMaterial;
  wood: MeshStandardMaterial;
}

export function plantLooks(sheet: DataTexture, air: AirUniforms): PlantLooks {
  const leaves = inAir(new MeshPhysicalMaterial({ map: sheet, vertexColors: true, side: DoubleSide, roughness: 0.7, specularIntensity: 0.35, alphaTest: 0.42, alphaToCoverage: true }), air, {
    vertexTop: WIND,
    bend: 'transformed += blown(gives, position);',
    // Thin leaves would vanish from afar, where several of them share one pixel.
    colour: /* glsl */ `
      vec2 texels = fwidth(vMapUv) * vec2(textureSize(map, 0));
      diffuseColor.a *= 1.0 + 0.55 * max(0.0, log2(max(texels.x, texels.y)));`,
    through: 0.85,
  });
  const wood = inAir(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), air, {
    shared: 'varying vec2 vRound; varying vec3 vOwn;',
    vertexTop: WIND,
    bend: 'transformed += blown(gives, position); vRound = uv; vOwn = position;',
    fragmentTop: UNEVEN,
    colour: /* glsl */ `
      vec4 bark = grainAt(vec3(vOwn.xy * 0.9, vOwn.z * 0.16));
      vec4 cracks = grainAt(vec3(vOwn.xy * 3.1, vOwn.z * 0.7));
      vec4 moss = grainAt(vOwn * 0.21);
      diffuseColor.rgb *= mix(vec3(0.075, 0.052, 0.036), vec3(0.25, 0.19, 0.14), clamp(0.5 + bark.x + 0.7 * cracks.x, 0.0, 1.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.095, 0.03), 0.6 * smoothstep(0.0, 0.5, moss.x + 0.3 - 0.06 * vOwn.z));`,
    normal: 'normal = uneven(normal, bark.yzw * vec3(0.12, 0.12, 0.03) + cracks.yzw * vec3(0.07, 0.07, 0.02));',
  });
  return { leaves, wood };
}

/** Wood that has lain in water and on the shore for years: grey, with cracks along it, and moss on top. */
export function driftwood(shape: Shape, air: AirUniforms): Mesh {
  const wood = shape.geometry();
  // Which way its fibres run.
  const { places, spots: uvs, faces } = shape;
  const along = new Float32Array(places.length);
  for (let i = 0; i < faces.length; i++) {
    const [a, b] = [faces[i]!, faces[i % 3 === 2 ? i - 2 : i + 1]!];
    if (Math.abs(uvs[2 * a]! - uvs[2 * b]!) > 1e-6) continue;
    const way = Math.sign(uvs[2 * b + 1]! - uvs[2 * a + 1]!);
    for (let k = 0; k < 3; k++) for (const corner of [a, b]) along[3 * corner + k]! += way * (places[3 * b + k]! - places[3 * a + k]!);
  }
  wood.setAttribute('along', new BufferAttribute(along, 3));
  const look = inAir(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), air, {
    shared: 'varying vec2 vRound; varying vec3 vOut; varying vec3 vAlong;',
    vertexTop: 'attribute vec3 along;',
    bend: 'vRound = uv; vOut = normal; vAlong = along;',
    fragmentTop: UNEVEN,
    colour: /* glsl */ `
      float round = vRound.x * 6.2832;
      vec3 bark = vec3(cos(round), sin(round), 0.0);
      vec4 broad = grainAt(vec3(bark.xy * 0.13, vRound.y * 0.12));
      vec4 cracks = grainAt(vec3(bark.xy * 0.42, vRound.y * 0.17 + 0.1 * broad.x));
      vec4 fibres = grainAt(vec3(bark.xy * 1.5, vRound.y * 0.45));
      vec4 crumbs = grainAt(vStage * 2.3);
      vec4 dust = grainAt(vStage * 14.0) * exp(-length(vStage - eye) / 1.5);
      float deep = smoothstep(-0.1, -0.42, cracks.x);
      diffuseColor.rgb *= mix(vec3(0.1, 0.07, 0.046), vec3(0.3, 0.245, 0.18), clamp(0.5 + 0.6 * cracks.x + 0.7 * fibres.x + 0.5 * broad.x, 0.0, 1.0));
      diffuseColor.rgb *= 1.0 - 0.75 * deep;
      float mossy = smoothstep(0.2, 0.75, vOut.z + 1.1 * broad.x + 0.7 * crumbs.x + 0.5 * dust.x - 0.45);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.035, 0.05, 0.012), vec3(0.11, 0.13, 0.035), clamp(0.5 + 1.2 * crumbs.x + 1.1 * dust.x, 0.0, 1.0)), 0.85 * mossy);
      diffuseColor.rgb *= 1.0 + 0.5 * dust.x;
      diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(-0.02, 0.09, vStage.z + 0.05 * broad.x));`,
    rough: 'roughnessFactor = mix(0.4, 0.95, smoothstep(-0.02, 0.09, vStage.z));',
    normal: /* glsl */ `
      vec3 lie = normalize(vAlong);
      vec3 across = normalize(cross(lie, normalize(vOut)));
      vec2 lines = vec2(dot(cracks.yz, vec2(-bark.y, bark.x)) * 0.16 + dot(fibres.yz, vec2(-bark.y, bark.x)) * 0.05, cracks.w * 0.03 + fibres.w * 0.012);
      normal = uneven(normal, (across * lines.x + lie * lines.y) * (1.0 - 0.7 * mossy) + crumbs.yzw * 0.03 * mossy + dust.yzw * mix(0.012, 0.03, mossy));`,
  });
  const mesh = new Mesh(wood, look);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export interface Standing {
  at: Point;
  size: number;
  round: number;
  /** How it leans, and its colour beside others. */
  lean?: number;
  tint?: Color;
}

/** Many of the same, each at its own place. */
export function planted(shape: BufferGeometry, look: MeshStandardMaterial, all: readonly Standing[], shadows = true): InstancedMesh {
  const mesh = new InstancedMesh(shape, look, all.length);
  const one = new Object3D();
  one.rotation.order = 'ZYX';
  all.forEach(({ at, size, round, lean = 0, tint }, i) => {
    one.position.set(...at);
    one.rotation.set(0, lean, round);
    one.scale.setScalar(size);
    one.updateMatrix();
    mesh.setMatrixAt(i, one.matrix);
    if (tint) mesh.setColorAt(i, tint);
  });
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

export interface Tree {
  leaves: BufferGeometry;
  wood: BufferGeometry;
}

/** A tree with broad leaves: a trunk that forks again and again, and leaves around the ends of its branches. `many` is how full it is. */
export function broadTree(seed: number, high: number, many: number, bare = false): Tree {
  const [leaves, wood] = [new Shape(), new Shape()];
  const random = chance(seed);
  const middle = new Vector3(0, 0, 0.62 * high);
  const ends: { at: Vector3; way: Vector3 }[] = [];
  const grow = (from: Vector3, way: Vector3, long: number, thick: number, forks: number, gives: number) => {
    const line: { at: Point; thick: number }[] = [];
    const [at, along] = [from.clone(), way.clone()];
    const joints = forks > 1 ? 5 : 3;
    for (let i = 0; i <= joints; i++) {
      const t = i / joints;
      line.push({ at: at.toArray() as unknown as Point, thick: thick * (1 - 0.42 * t) });
      // They wind, and bend up towards the light.
      along.add(new Vector3(0.28 * (random() - 0.5), 0.28 * (random() - 0.5), 0.13)).normalize();
      if (i < joints) at.addScaledVector(along, long / joints);
      if (forks < 3 && i > 0) ends.push({ at: at.clone(), way: along.clone() });
    }
    trunk(wood, line, forks > 2 ? 11 : forks > 1 ? 6 : 4, { dark: 0.9, gives });
    if (forks === 0) return;
    const count = forks > 2 ? 5 : 3;
    const turned = 6.283 * random();
    for (let i = 0; i < count; i++) {
      const round = turned + (6.283 * (i + 0.35 * random())) / count;
      const out = new Vector3(Math.cos(round), Math.sin(round), 0);
      out.addScaledVector(along, -out.dot(along)).normalize();
      const spread = i === 0 ? 0.2 : 0.55 + 0.45 * random();
      grow(at, along.clone().addScaledVector(out, spread).normalize(), long * (0.62 + 0.2 * random()), thick * 0.5, forks - 1, gives + 0.05);
    }
  };
  grow(new Vector3(0, 0, -0.1), new Vector3(0.12 * (random() - 0.5), 0.12 * (random() - 0.5), 1).normalize(), 0.33 * high, 0.021 * high, 3, 0.02);
  if (bare) return { leaves: leaves.geometry(), wood: wood.geometry() };
  for (let i = 0; i < many; i++) {
    const { at, way } = ends[Math.floor(random() ** 0.8 * ends.length)]!;
    const from = at.clone().add(new Vector3(random() - 0.5, random() - 0.5, 1.7 * (random() - 0.62)).multiplyScalar(0.075 * high));
    const out = from.clone().sub(middle);
    const round = Math.atan2(out.y + way.y, out.x + way.x) + 1.7 * (random() - 0.5);
    const inside = Math.min(1, out.length() / (0.36 * high));
    const steep = 0.25 * (out.z / high) + 0.5 * (random() - 0.35);
    bough(leaves, { from, round, steep: [steep, steep - 0.55], long: 1.5 + 0.8 * random(), wide: 0.62 + 0.25 * random(), parts: 1, leaf: 'broadleaf', roll: 1.7 * (random() - 0.5), dark: [0.3 + 0.35 * inside, 0.5 + 0.5 * inside], gives: 0.12, soft: 0.35 });
  }
  return { leaves: leaves.geometry(), wood: wood.geometry() };
}

/** A tree of the savanna: a trunk that forks low, boughs that spread like the ribs of an umbrella, and a flat roof of small leaves. */
export function acacia(seed: number, high: number, many: number): Tree {
  const [leaves, wood] = [new Shape(), new Shape()];
  const random = chance(seed);
  const wide = high * (0.72 + 0.2 * random());
  const ends: Vector3[] = [];
  const reach = (from: Vector3, to: Vector3, thick: number, sides: number, gives: number) => {
    const line = Array.from({ length: 6 }, (_, i) => {
      const t = i / 5;
      // First up, then outwards.
      const at = new Vector3(mix(from.x, to.x, t ** 1.35), mix(from.y, to.y, t ** 1.35), mix(from.z, to.z, t ** 0.72));
      if (i > 0 && i < 5) at.add(new Vector3(random() - 0.5, random() - 0.5, 0.6 * (random() - 0.5)).multiplyScalar(0.035 * high));
      return { at: at.toArray() as unknown as Point, thick: thick * (1 - 0.6 * t) };
    });
    trunk(wood, line, sides, { dark: 0.85, gives });
    return line.map(({ at }) => new Vector3(...at));
  };
  const fork = new Vector3(0.05 * high * (random() - 0.5), 0.05 * high * (random() - 0.5), high * (0.24 + 0.1 * random()));
  trunk(wood, [{ at: [0, 0, -0.2], thick: 0.042 * high }, { at: [0, 0, 0.05 * high], thick: 0.029 * high }, { at: fork.toArray() as unknown as Point, thick: 0.024 * high }], 9, { dark: 0.8 });
  const boughs = 4 + Math.floor(2 * random());
  for (let i = 0; i < boughs; i++) {
    const turn = (6.283 * (i + 0.5 * random())) / boughs;
    const far = wide * (0.42 + 0.28 * random());
    const line = reach(fork, new Vector3(far * Math.cos(turn), far * Math.sin(turn), high * (0.86 + 0.07 * random())), 0.018 * high, 6, 0.02);
    for (let k = 0; k < 5; k++) {
      const [round, off] = [turn + 1.5 * (random() - 0.5), wide * (0.35 + 0.66 * Math.sqrt(random()))];
      const end = new Vector3(off * Math.cos(round), off * Math.sin(round), high * (0.9 + 0.07 * random() - 0.05 * (off / wide) ** 2));
      reach(line[2 + Math.floor(3 * random())]!, end, 0.0075 * high, 3, 0.04);
      ends.push(end);
    }
  }
  for (let i = 0; i < many; i++) {
    const end = ends[Math.floor(random() * ends.length)]!;
    const [round, off] = [6.283 * random(), 0.27 * wide * Math.sqrt(random())];
    const from = end.clone().add(new Vector3(off * Math.cos(round), off * Math.sin(round), high * 0.055 * (random() - 0.35)));
    const top = smooth(from.z, 0.86 * high, 0.98 * high);
    bough(leaves, { from, round: 6.283 * random(), steep: [0.25 * (random() - 0.2), -0.2], long: high * (0.12 + 0.07 * random()), wide: high * (0.05 + 0.025 * random()), parts: 1, leaf: 'acacia', roll: 0.9 * (random() - 0.5), dark: [0.4 + 0.45 * top, 0.55 + 0.45 * top], gives: 0.07, soft: 0.35 });
  }
  return { leaves: leaves.geometry(), wood: wood.geometry() };
}

/** A tall conifer like a redwood: one straight trunk, and branches that get shorter towards its top. */
export function redwood(seed: number, high: number, { whorls, each, parts }: { whorls: number; each: number; parts: number }): Tree {
  const [leaves, wood] = [new Shape(), new Shape()];
  const random = chance(seed);
  // Its foot is broad, with roots that run into the ground.
  const thick = (share: number) => high * (0.0125 * (1 - share) + 0.0125 * Math.exp(-share * 30) + 0.0006);
  trunk(wood, [0, 0.012, 0.03, 0.06, 0.12, 0.25, 0.4, 0.6, 0.8, 1].map((share) => ({ at: [0.15 * Math.sin(2.2 * share), 0, share * high - 0.1], thick: thick(share) })), 13, { gives: 0.09 });
  for (let w = 0; w < whorls; w++) {
    const up = (w + 0.6 * random()) / whorls;
    const share = 0.2 + 0.79 * up;
    const reach = high * 0.17 * (1 - up) ** 0.75 * (0.35 + 0.65 * Math.min(1, 4 * up)) + 0.5;
    for (let k = 0; k < each; k++) {
      const round = (6.283 * (k + 0.61 * w + 0.4 * random())) / each;
      const long = reach * (0.7 + 0.5 * random());
      const from = new Vector3(0.15 * Math.sin(2.2 * share), 0, share * high);
      const steep = 0.45 * up - 0.2 + 0.2 * (random() - 0.5);
      const tip = bough(leaves, { from: from.clone().add(new Vector3(0.12 * long * Math.cos(round), 0.12 * long * Math.sin(round), 0)), round, steep: [steep, steep - 0.5], long, wide: 0.42 * long + 0.5, parts, leaf: 'conifer', roll: 0.7 * (random() - 0.5), dark: [0.32, 0.6 + 0.4 * up], gives: 0.08, soft: 0.45 });
      if (parts > 1) for (const side of [-1, 1]) bough(leaves, { from: from.clone().lerp(tip, 0.35 + 0.2 * random()), round: round + side * 0.65, steep: [steep - 0.1, steep - 0.6], long: 0.6 * long, wide: 0.27 * long + 0.3, parts: parts - 1, leaf: 'conifer', roll: side * 0.5, dark: [0.35, 0.65 + 0.35 * up], gives: 0.1, soft: 0.45 });
      if (w % 2 === 0) trunk(wood, [{ at: from.toArray(), thick: 0.0022 * high }, { at: from.clone().lerp(tip, 0.8).toArray(), thick: 0.0006 * high }], 4, { dark: 0.7, gives: 0.09 });
    }
  }
  return { leaves: leaves.geometry(), wood: wood.geometry() };
}

/** Archaeopteris, one of the first trees: the trunk of a conifer, and flat sprays of small leaves like those of a fern. */
export function archaeopteris(seed: number, high: number, { whorls, each, sprays }: { whorls: number; each: number; sprays: number }): Tree {
  const [leaves, wood] = [new Shape(), new Shape()];
  const random = chance(seed);
  const lean = 0.5 * (random() - 0.5);
  const middle = (share: number) => new Vector3(lean * share * share * 2, 0.3 * Math.sin(2.6 * share), share * high - 0.1);
  const thick = (share: number) => high * (0.014 * (1 - share) + 0.016 * Math.exp(-share * 32) + 0.0008);
  trunk(wood, [0, 0.012, 0.03, 0.07, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((share) => ({ at: middle(share).toArray(), thick: thick(share) })), 12, { gives: 0.08 });
  for (let w = 0; w < whorls; w++) {
    const up = (w + 0.6 * random()) / whorls;
    const share = 0.36 + 0.63 * up;
    const reach = high * 0.21 * (1 - 0.9 * up) ** 0.8 * (0.55 + 0.45 * Math.min(1, 4 * up)) + 0.35;
    for (let k = 0; k < each; k++) {
      const round = (6.283 * (k + 0.61 * w + 0.5 * random())) / each;
      const long = reach * (0.75 + 0.45 * random());
      const from = middle(share);
      const steep = 0.12 + 0.75 * up + 0.2 * (random() - 0.5);
      const out = new Vector3(Math.cos(round) * Math.cos(steep), Math.sin(round) * Math.cos(steep), Math.sin(steep));
      const at = (t: number) => from.clone().addScaledVector(out, long * t).add(new Vector3(0, 0, -0.2 * long * t * t));
      trunk(wood, [0, 0.5, 1].map((t) => ({ at: at(0.92 * t).toArray(), thick: 0.0042 * high * (1 - 0.75 * t) * (1 - 0.5 * up) })), 4, { dark: 0.8, gives: 0.08 });
      const dark = [0.36, 0.62 + 0.38 * up] as const;
      for (let i = 0; i < sprays; i++) {
        const t = 0.3 + (0.7 * i) / sprays;
        const side = i % 2 ? 1 : -1;
        bough(leaves, { from: at(t), round: round + side * (0.75 + 0.3 * random()), steep: [steep - 0.3 * t + 0.1, steep - 0.75], long: (0.62 - 0.22 * t) * long + 0.45, wide: 0.3 * long + 0.3, parts: 2, leaf: 'fan', roll: side * 0.25 + 0.4 * (random() - 0.5), dark, gives: 0.09, soft: 0.5 });
      }
      bough(leaves, { from: at(0.75), round, steep: [steep - 0.35, steep - 0.9], long: 0.5 * long + 0.5, wide: 0.3 * long + 0.3, parts: 2, leaf: 'fan', roll: 0.4 * (random() - 0.5), dark, gives: 0.1, soft: 0.5 });
    }
  }
  return { leaves: leaves.geometry(), wood: wood.geometry() };
}

/** A low palm without a trunk. */
export const palmetto = (parts = 3): BufferGeometry => plant(16, (shape, random) => rosette(shape, { leaf: 'palmetto', count: 13, long: 1.35, wide: 1.15, parts, steep: [1.25, 0.05], fold: 0.12, dark: [0.35, 1] }, random));

/** A bush with large pale flowers. */
export const magnolia = (many: number): BufferGeometry => plant(17, (shape, random) => {
  for (let i = 0; i < many; i++) {
    const [round, up] = [6.283 * random(), 1.35 * Math.sqrt(random())];
    const from = new Vector3(0.75 * Math.cos(round) * Math.cos(up) * random(), 0.75 * Math.sin(round) * Math.cos(up) * random(), 0.15 + 1.15 * Math.sin(up) * (0.35 + 0.65 * random()));
    bough(shape, { from, round, steep: [0.35 + 0.7 * up * random(), -0.2], long: 0.85 + 0.35 * random(), wide: 0.4, parts: 1, leaf: 'broadleaf', roll: 1.4 * (random() - 0.5), dark: [0.35, 1], soft: 0.4 });
    if (i % 9 === 0) for (const turn of [0, 0.9]) bough(shape, { from: from.clone().multiplyScalar(1.08).add(new Vector3(0.5 * Math.cos(round), 0.5 * Math.sin(round), 0.22)), round: round + turn, steep: [0.5, 0.35], long: 0.24, wide: 0.24, parts: 1, leaf: 'blossom', dark: [1, 1], soft: 0.6 });
  }
});
