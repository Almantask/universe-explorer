import { MeshStandardMaterial, type BufferGeometry } from 'three';
import { inAir, UNEVEN, type AirUniforms, type Painted } from './air';
import { mix } from './chance';
import { LEDGE } from './hearth';
import { Shape, trunk } from './plants';
import { LIMESTONE } from './rocks';

/** Dry grass as far as one sees, bare rock where it is steep, and on the ledge dust that many feet have trodden, with ash around the fire. */
export const SAVANNA: Painted = {
  shared: 'varying vec2 vLook;',
  vertexTop: 'attribute vec2 look;',
  bend: 'vLook = look;',
  fragmentTop: `${UNEVEN}${LIMESTONE}`,
  colour: /* glsl */ `
    float away = length(vStage - eye);
    vec4 patches = grainAt(vec3(vStage.xy * 0.0011, 0.3));
    vec4 broad = grainAt(vStage * vec3(0.012, 0.012, 0.05) + 0.3);
    vec4 lumps = grainAt(vStage * 0.31);
    vec4 crumbs = grainAt(vStage * 1.7) * exp(-away / 40.0);
    vec4 sand = grainAt(vStage * 8.0) * exp(-away / 7.0);
    vec3 face = mat3(toStage) * normalize(vNormal);
    float steep = 1.0 - face.z;
    float fire = length(vStage.xy);
    float onLedge = smoothstep(${(LEDGE - 1.2).toFixed(1)}, ${(LEDGE - 0.4).toFixed(1)}, vStage.z) * smoothstep(9.0, 5.0, fire);
    vec3 straw = mix(vec3(0.25, 0.155, 0.058), vec3(0.46, 0.31, 0.13), clamp(0.5 + 0.9 * broad.x + 0.45 * lumps.x + 0.5 * patches.x, 0.0, 1.0));
    straw *= 1.0 + 0.55 * grainAt(vStage * vec3(0.23, 0.23, 0.1)).x * exp(-away / 260.0) + 0.35 * crumbs.x;
    // Greener where the ground is damp, and dark with bushes here and there.
    straw = mix(straw, vec3(0.13, 0.13, 0.045), 0.75 * smoothstep(0.1, 0.55, patches.x + 0.5 * broad.x) + 0.5 * smoothstep(2.4, 0.9, vStage.z + 0.5 * broad.x));
    vec3 earth = mix(vec3(0.24, 0.13, 0.065), vec3(0.38, 0.235, 0.13), clamp(0.5 + lumps.x + 0.5 * crumbs.x, 0.0, 1.0)) * (1.0 + 0.4 * sand.x);
    diffuseColor.rgb = mix(earth, straw, smoothstep(0.15, 0.6, vLook.x + 0.35 * lumps.x + 0.2 * crumbs.x));
    float bare = max(smoothstep(0.1, 0.26, steep + 0.06 * lumps.x), 0.75 * onLedge * smoothstep(-0.1, 0.3, lumps.x + 0.3 * broad.x));
    bare *= smoothstep(120.0, 60.0, fire);
    diffuseColor.rgb = mix(diffuseColor.rgb, limestone(vStage, broad, lumps, crumbs, sand), bare);
    // Trodden dust, then ash and black bits of wood.
    vec3 dust = mix(vec3(0.27, 0.19, 0.125), vec3(0.39, 0.295, 0.205), clamp(0.5 + 0.7 * lumps.x + 0.4 * crumbs.x, 0.0, 1.0)) * (1.0 + 0.45 * sand.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, dust, 0.85 * onLedge * smoothstep(3.6, 2.2, fire + 0.9 * lumps.x));
    float ash = smoothstep(1.05, 0.45, fire + 0.3 * lumps.x + 0.12 * crumbs.x);
    vec3 burnt = mix(vec3(0.018, 0.015, 0.014), vec3(0.15, 0.14, 0.13), smoothstep(-0.1, 0.5, crumbs.x + 0.6 * sand.x + 0.4 * lumps.x));
    diffuseColor.rgb = mix(diffuseColor.rgb, burnt, 0.85 * ash);
    diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(0.02, 0.5, vStage.z));
    // Hills far away are bare.
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.145, 0.105), smoothstep(4500.0, 9000.0, away));`,
  normal: /* glsl */ `
    // Blades of grass stand up, so a low Sun lights them from the side.
    normal = normalize(normal + 0.2 * smoothstep(0.2, 0.7, vLook.x) * (1.0 - bare) * (sunWay * mat3(toStage)) * step(0.0, sunWay.z));
    normal = uneven(normal, broad.yzw * 0.004 * exp(-away / 700.0) + lumps.yzw * 0.007 * exp(-away / 90.0) + crumbs.yzw * 0.012 + sand.yzw * 0.018);`,
};

/** An antelope with long horns, as one sees it from afar: standing, or with its head in the grass. */
export function antelope(grazes: boolean): BufferGeometry {
  const shape = new Shape();
  const tube = (sides: number, dark: number, line: readonly (readonly [number, number, number, number])[]) => trunk(shape, line.map(([x, y, z, thick]) => ({ at: [x, y, z] as const, thick })), sides, { dark });
  const [hx, hz] = grazes ? [0.98, 0.22] : [0.88, 1.42];
  tube(9, 1, [[-0.68, 0, 1.0, 0.02], [-0.6, 0, 0.98, 0.13], [-0.4, 0, 0.95, 0.2], [-0.1, 0, 0.91, 0.21], [0.2, 0, 0.92, 0.22], [0.42, 0, 0.98, 0.18], [0.55, 0, 1.03, 0.1], [0.6, 0, 1.04, 0.01]]);
  tube(7, 0.95, [[0.4, 0, 1.0, 0.15], [0.58, 0, grazes ? 0.86 : 1.16, 0.1], [grazes ? 0.82 : 0.76, 0, grazes ? 0.48 : 1.36, 0.065], [hx, 0, hz, 0.06], [hx + (grazes ? 0.05 : 0.14), 0, hz - (grazes ? 0.12 : 0.07), 0.045], [hx + (grazes ? 0.08 : 0.24), 0, hz - (grazes ? 0.19 : 0.12), 0.022]]);
  for (const side of [-1, 1]) {
    tube(5, 0.9, [[0.4, 0.09 * side, 0.92, 0.09], [0.45, 0.09 * side, 0.48, 0.04], [0.41, 0.09 * side, 0.02, 0.028]]);
    tube(5, 0.9, [[-0.45, 0.1 * side, 0.95, 0.12], [-0.36, 0.1 * side, 0.52, 0.05], [-0.5, 0.1 * side, 0.38, 0.036], [-0.46, 0.1 * side, 0.02, 0.028]]);
    const [tx, tz] = grazes ? [hx - 0.42, hz + 0.42] : [hx - 0.24, hz + 0.62];
    tube(4, 0.12, [[hx - 0.02, 0.03 * side, hz + 0.05, 0.024], [mix(hx, tx, 0.55), 0.1 * side, mix(hz, tz, 0.45), 0.017], [tx, 0.13 * side, tz, 0.004]]);
    tube(3, 0.8, [[hx - 0.03, 0.05 * side, hz + 0.02, 0.022], [hx - 0.07, 0.14 * side, hz + 0.05, 0.004]]);
  }
  tube(4, 0.4, [[-0.66, 0, 1.03, 0.03], [-0.73, 0, 0.6, 0.018]]);
  return shape.geometry();
}
/** Brown on top and pale below, as most animals that live in the open. */
export const hideOf = (air: AirUniforms): MeshStandardMaterial =>
  inAir(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), air, {
    vertexTop: 'varying vec3 vOwn;',
    bend: 'vOwn = position;',
    fragmentTop: 'varying vec3 vOwn;',
    colour: /* glsl */ `
      float pale = smoothstep(0.84, 0.76, vOwn.z) * smoothstep(0.6, 0.68, vOwn.z);
      diffuseColor.rgb *= mix(mix(vec3(0.3, 0.165, 0.08), vec3(0.62, 0.55, 0.46), pale), vec3(0.05, 0.035, 0.028), smoothstep(0.05, 0.02, abs(vOwn.z - 0.87)) * smoothstep(0.1, 0.16, abs(vOwn.y)));`,
  });
