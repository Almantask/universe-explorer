import { Color, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, Vector4, type IUniform } from 'three';
import { inAir, UNEVEN, type AirUniforms, type Painted } from './air';
import { chance, rough } from './chance';
import type { Point } from './forms';
import { groundMesh } from './land';
import { FLOOR, offLane, TRAILS, type Lane } from './seaActs';
import { grown, GROWS, lump, lumpShape, spongeLook, type Grown, type Growing } from './seaGarden';

/** Mud with a skin of microbes, ripples, crumbs of shell, and the trails of whoever crawls over it. */
const mud = (trails: IUniform, lengths: IUniform): Painted => ({
  shared: 'varying vec2 vLook;',
  uniforms: { trails, lengths },
  vertexTop: 'attribute vec2 look;',
  bend: 'vLook = look;',
  fragmentTop: /* glsl */ `
    ${UNEVEN}
    uniform vec4 trails[${2 * TRAILS}];
    uniform float lengths[${TRAILS}];
    /** How much higher the mud is where something has ploughed it, and in the second number how freshly. */
    vec2 ploughed(vec2 at) {
      vec2 sum = vec2(0.0);
      for (int i = 0; i < ${TRAILS}; i++) {
        vec4 from = trails[2 * i];
        float wide = trails[2 * i + 1].x;
        float bends = abs(from.w) < 1e-3 ? 1e-3 : from.w;
        vec2 off = at - from.xy;
        float c = cos(from.z), s = sin(from.z);
        vec2 local = vec2(dot(off, vec2(c, s)), dot(off, vec2(-s, c))) * bends;
        float along = atan(local.x, 1.0 - local.y) / bends;
        float aside = (1.0 - length(vec2(local.x, 1.0 - local.y))) / bends / wide;
        if (abs(aside) > 1.6) continue;
        float there = smoothstep(-2.6, -2.2, along) * smoothstep(lengths[i], lengths[i] - 0.4 * wide, along);
        float fresh = there * exp(-(lengths[i] - along) * 0.45);
        float side = abs(aside);
        // Two furrows with a ridge between them, banks outside, and scratches that point ahead like a herringbone.
        float groove = -exp(-pow((side - 0.42) / 0.3, 2.0)) + 0.55 * exp(-pow((side - 1.05) / 0.2, 2.0)) + 0.25 * exp(-pow(side / 0.12, 2.0));
        float scratch = sin((along / wide - 0.7 * side) * 34.0) * smoothstep(0.06, 0.2, side) * smoothstep(0.95, 0.7, side);
        sum.x += (groove + 0.24 * scratch) * (0.35 * there + 0.65 * fresh) * wide * 0.16;
        sum.y = max(sum.y, fresh * smoothstep(1.25, 0.9, side));
      }
      return sum;
    }`,
  colour: /* glsl */ `
    float away = length(vStage - eye);
    float near = exp(-away / 14.0);
    vec4 broad = grainAt(vec3(vStage.xy * 0.034, 0.3));
    vec4 clods = grainAt(vec3(vStage.xy * 0.23, 0.6));
    vec4 crumbs = grainAt(vec3(vStage.xy * 1.9, vStage.z * 1.9)) * near;
    vec4 sand = grainAt(vec3(vStage.xy * 11.0, vStage.z * 7.0)) * exp(-away / 2.4);
    vec4 dust = grainAt(vec3(vStage.xy * 43.0, 0.4)) * exp(-away / 0.9);
    vec4 grit = grainAt(vec3(vStage.xy * 171.0, 0.9)) * exp(-away / 0.32);
    vec2 trail = vec2(0.0);
    vec2 leans = vec2(0.0);
    if (away < 9.0) {
      trail = ploughed(vStage.xy);
      leans = vec2(ploughed(vStage.xy + vec2(0.0012, 0.0)).x - trail.x, ploughed(vStage.xy + vec2(0.0, 0.0012)).x - trail.x) / 0.0012 * exp(-away / 3.5);
    }
    // A skin of microbes, torn open where the mud is bare.
    float skin = smoothstep(0.12, 0.42, vLook.x * 0.7 + 0.45 * clods.x + 0.32 * crumbs.x + 0.12 * broad.x) * (1.0 - trail.y);
    float edge = 1.0 - smoothstep(0.0, 0.3, abs(skin - 0.5));
    vec3 bare = mix(vec3(0.17, 0.14, 0.098), vec3(0.3, 0.255, 0.18), clamp(0.5 + 0.7 * broad.x + 0.5 * clods.x, 0.0, 1.0));
    bare *= 0.8 + 0.3 * crumbs.x + 0.24 * sand.x + 0.42 * dust.x + 0.55 * grit.x;
    // Crumbs of shells, paler and darker than the mud.
    bare = mix(bare, vec3(0.55, 0.47, 0.36), smoothstep(0.5, 0.62, dust.x + 0.25 * sand.x + 0.2 * grit.x));
    bare = mix(bare, vec3(0.06, 0.045, 0.036), smoothstep(0.46, 0.6, -dust.x + 0.2 * sand.x + 0.25 * grit.x) * 0.7);
    vec3 mat = mix(vec3(0.045, 0.065, 0.025), vec3(0.13, 0.105, 0.035), clamp(0.5 + crumbs.x + 0.5 * clods.x + 0.4 * sand.x, 0.0, 1.0));
    mat = mix(mat, vec3(0.17, 0.05, 0.045), smoothstep(0.1, 0.5, broad.x + 0.5 * crumbs.x) * 0.6);
    diffuseColor.rgb = mix(bare, mat, skin) * (1.0 + 0.25 * edge);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.13, 0.09) * (1.0 + 0.5 * sand.x + 0.4 * dust.x), 0.7 * trail.y);
    diffuseColor.rgb *= 1.0 + 9.0 * trail.x;`,
  rough: 'roughnessFactor = mix(0.95, 0.75, skin);',
  normal: /* glsl */ `
    normal = uneven(normal, clods.yzw * vec3(0.02, 0.02, 0.0) * exp(-away / 40.0) + crumbs.yzw * vec3(0.03, 0.03, 0.0) + sand.yzw * vec3(0.03, 0.03, 0.0) + dust.yzw * vec3(0.036, 0.036, 0.0) + grit.yzw * vec3(0.03, 0.03, 0.0) + vec3(leans, 0.0));`,
});

/** Mounds of the reef: where, how wide and how high they are, in metres, and which of the shapes. */
const MOUNDS = [
  [-3.1, 2.9, 1.15, 1.05, 0, 0.4], [3.4, 3.6, 1.5, 1.3, 1, 2.2], [0.6, 7.4, 2.5, 2.4, 2, 1.1], [-7.6, 7.2, 3.0, 3.0, 1, 4.1], [8.6, 8.4, 3.4, 3.6, 0, 3.0],
  [-14.5, 12.5, 4.6, 5.2, 2, 0.2], [2.4, 16, 4.8, 5.6, 0, 5.2], [16.5, 13, 5.2, 6.4, 1, 0.9], [-9, 24, 6.5, 8, 0, 2.6], [11, 27, 7.5, 9.5, 2, 3.7], [-26, 20, 7, 9, 1, 1.7], [29, 22, 8, 10, 0, 4.8],
  [-6.3, -4.6, 0.75, 0.6, 2, 2.0], [6.9, -2.6, 0.9, 0.75, 0, 5.5], [-12.5, -1.5, 1.7, 1.6, 0, 1.3], [14, 0.5, 2.1, 2.2, 2, 2.9],
] as const;

export interface Garden {
  meshes: (Mesh | InstancedMesh)[];
  /** The trails that the mud shows: two rows of numbers for each. */
  trails: { value: Vector4[] };
  lengths: { value: number[] };
}

export async function seaFloor(air: AirUniforms, sparing: boolean, lanes: readonly Lane[], rest: () => Promise<void>): Promise<Garden> {
  const trails = { value: Array.from({ length: 2 * TRAILS }, () => new Vector4(1e4, 1e4, 0, 1)) };
  const lengths = { value: Array.from({ length: TRAILS }, () => 0) };
  const meshes: Garden['meshes'] = [groundMesh(FLOOR, air, { rings: sparing ? 80 : 150, sectors: sparing ? 90 : 200, middle: [0, 0], far: 160, painted: mud(trails, lengths) })];
  await rest();

  const stone = inAir(new MeshStandardMaterial({ roughness: 0.95 }), air, {
    shared: 'varying vec4 vOwn; varying vec3 vPlace;',
    vertexTop: 'attribute vec4 own;',
    bend: 'vOwn = own; vPlace = (instanceMatrix * vec4(position, 1.0)).xyz;',
    fragmentTop: UNEVEN,
    // Grey rock under a skin of many colours: green and red microbes, and crusts of sponge.
    colour: /* glsl */ `
      float away = length(vStage - eye);
      vec4 broad = grainAt(vPlace * 0.071);
      vec4 lumps = grainAt(vPlace * 0.37);
      vec4 knobs = grainAt(vPlace * 1.7) * exp(-away / 25.0);
      vec4 pits = grainAt(vPlace * 8.3) * exp(-away / 5.0);
      vec3 rock = mix(vec3(0.2, 0.18, 0.15), vec3(0.45, 0.41, 0.33), clamp(0.5 + lumps.x + 0.6 * knobs.x, 0.0, 1.0));
      vec3 skin = mix(vec3(0.13, 0.17, 0.07), vec3(0.36, 0.3, 0.12), clamp(0.5 + knobs.x + 0.6 * pits.x, 0.0, 1.0));
      skin = mix(skin, vec3(0.42, 0.13, 0.14), smoothstep(0.05, 0.3, broad.x + 0.5 * lumps.x));
      skin = mix(skin, vec3(0.62, 0.42, 0.2), smoothstep(0.25, 0.4, lumps.x - 0.5 * broad.x + 0.3 * knobs.x));
      skin = mix(skin, vec3(0.4, 0.26, 0.46), smoothstep(0.28, 0.42, -lumps.x + 0.3 * broad.x + 0.35 * knobs.x));
      diffuseColor.rgb = mix(rock, skin, smoothstep(-0.25, 0.2, knobs.x + 0.6 * lumps.x + 0.8 * broad.x + 0.1)) * (1.0 + 0.4 * knobs.x + 0.4 * pits.x) * vOwn.z;`,
    normal: 'normal = uneven(normal, lumps.yzw * 0.02 + knobs.yzw * 0.035 + pits.yzw * 0.03);',
  });
  const [matrix, turn, tilt] = [new Matrix4(), new Quaternion(), new Vector3(0, 0, 1)];
  const standing = MOUNDS.map(([x, y, wide, high, kind, round]) => ({ kind, close: Math.hypot(x, y) < 8, matrix: matrix.clone().compose(new Vector3(x, y, FLOOR.high(x, y) - 0.06 * high), turn.clone().setFromAxisAngle(tilt, round), new Vector3(wide, wide, high)) }));
  for (const kind of [0, 1, 2]) {
    for (const close of [true, false]) {
      const all = standing.filter((one) => one.kind === kind && one.close === close);
      const mesh = new InstancedMesh(lumpShape(kind + 1, (close ? 0.8 : 0.42) * (sparing ? 0.55 : 1)), stone, all.length);
      all.forEach((one, i) => mesh.setMatrixAt(i, one.matrix));
      mesh.castShadow = close;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      meshes.push(mesh);
    }
  }
  await rest();

  const random = chance(150);
  // Fine ones close to where the view goes, and plainer ones farther away.
  const beds = new Map<string, Grown[]>();
  const tints = [new Color(1, 1, 1), new Color(1.15, 0.9, 0.75), new Color(0.8, 0.95, 1.1), new Color(1.1, 1.05, 0.7), new Color(1.05, 0.75, 0.95)];
  const plant = (kind: Growing, at: Point, up: Grown['up'], size: number) => {
    const away = Math.hypot(at[0], at[1]);
    const near = away < (sparing ? 0.8 : 1.25) ? 'near' : away < (sparing ? 1.5 : 2.5) ? 'middle' : away < (sparing ? 4 : 7) ? 'plain' : 'far';
    const tint = tints[Math.floor(random() * tints.length)]!.clone().lerp(tints[0]!, random()).multiplyScalar(0.8 + 0.35 * random());
    const key = `${kind} ${near}`;
    if (!beds.has(key)) beds.set(key, []);
    beds.get(key)!.push({ at, up, size, round: 6.283 * random(), tint });
  };
  const pick = (from: readonly (readonly [Growing, number])[]): Growing => {
    let left = random() * from.reduce((sum, [, much]) => sum + much, 0);
    return (from.find(([, much]) => (left -= much) < 0) ?? from[0]!)[0];
  };

  // On the mud.
  const onMud = [['oneCup', 2], ['threeCups', 2], ['vases', 4], ['barrel', 1.4], ['net', 2], ['spiny', 2], ['shield', 4], ['thorny', 3], ['stalked', 3.5], ['shells', 4], ['greens', 2.6], ['reds', 3]] as const;
  const much = sparing ? 0.4 : 1;
  for (const [many, from, to, thin] of [[420, 0.3, 2.6, 0.3], [700, 2.2, 13, 0.38], [420, 10, 30, 0.35]] as const) {
    for (let i = 0; i < many * much; i++) {
      const [away, round] = [from + (to - from) * Math.sqrt(random()), 6.283 * random()];
      const [x, y] = [away * Math.cos(round), away * Math.sin(round)];
      if (y < -15 || rough(x * 0.55 + 21, y * 0.55, 2) < thin + 0.12 * random() || lanes.some((lane) => offLane(x, y, lane) < 0)) continue;
      // They grow in clumps, each with something smaller beside it.
      const kind = pick(onMud);
      plant(kind, [x, y, FLOOR.high(x, y)], [0.2 * (random() - 0.5), 0.2 * (random() - 0.5), 1], 0.75 + 0.85 * random() ** 2);
      for (let k = 0; k < 3; k++) {
        const [u, v] = [x + 0.26 * (random() - 0.5), y + 0.26 * (random() - 0.5)];
        if (random() < 0.6 && !lanes.some((lane) => offLane(u, v, lane) < 0)) plant(random() < 0.6 ? kind : pick(onMud), [u, v, FLOOR.high(u, v)], [0.4 * (random() - 0.5), 0.4 * (random() - 0.5), 1], 0.35 + 0.4 * random());
      }
    }
  }
  await rest();

  // All over the mounds, where there is most to catch.
  const onRock = [['oneCup', 4], ['threeCups', 6], ['manyCups', 7], ['vases', 1.6], ['barrel', 2.4], ['net', 4], ['spiny', 2.4], ['thorny', 1.4], ['stalked', 1.6], ['greens', 1.5], ['reds', 3]] as const;
  const lumps = [1, 2, 3].map(lump);
  const [at, beside, below, normal] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  MOUNDS.forEach(([x, y, wide, high, kind], i) => {
    const { matrix } = standing[i]!;
    const away = Math.hypot(x, y);
    const many = Math.min(260, 70 * wide * Math.sqrt(high)) * much * (away > 20 ? 0.4 : away > 12 ? 0.6 : 0.9);
    for (let k = 0; k < many; k++) {
      const [up, turned] = [Math.asin(0.02 + 0.97 * random()), 6.283 * random()];
      const place = lumps[kind]!;
      at.copy(place(up, turned)).applyMatrix4(matrix);
      beside.copy(place(up, turned + 0.03)).applyMatrix4(matrix).sub(at);
      below.copy(place(up + 0.03, turned).applyMatrix4(matrix)).sub(at);
      normal.crossVectors(beside, below).normalize();
      if (lanes.some((lane) => offLane(at.x, at.y, lane) < 0)) continue;
      plant(pick(onRock), [at.x, at.y, at.z], [normal.x, normal.y, normal.z + 0.7], (0.7 + 0.8 * random() ** 2) * (away > 12 ? 1.7 : 1.05));
    }
  });
  await rest();

  const look = spongeLook(air);
  const fine = { near: sparing ? 0.36 : 0.62, middle: sparing ? 0.18 : 0.25, plain: sparing ? 0.08 : 0.13, far: 0.08 };
  for (const [key, all] of beds) {
    const [kind, near] = key.split(' ') as [Growing, keyof typeof fine];
    meshes.push(grown(GROWS[kind](fine[near]), look, all, near === 'near' || (near === 'middle' && !sparing)));
  }
  return { meshes, trails, lengths };
}
