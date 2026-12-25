import { DataTexture, DepthFormat, DoubleSide, GreaterEqualCompare, LinearFilter, Matrix4, MeshLambertMaterial, UnsignedShortType, type DataArrayTexture, type IUniform, type PixelFormat } from 'three';
import { GRAIN } from './model';
import type { ShadeMap } from './shade';
import { AVERAGE, noSurfaces } from './surfaces';

type Grain = keyof typeof GRAIN;
const is = (grain: Grain) => `abs(vPattern.z - ${GRAIN[grain].toFixed(1)}) < 0.5`;

/** Which photo shows a surface, how many metres of it wide and high, how strongly it shows, and how deep its joints are. */
const PHOTOS: Partial<Record<Grain, { row: number; wide: number; high: number; strength: number; deep: number; turned?: boolean }>> = {
  brick: { row: 0, wide: 2, high: 2, strength: 1, deep: 0.012 },
  gothic: { row: 1, wide: 2.9, high: 1.45, strength: 0.9, deep: 0.02 },
  boulders: { row: 2, wide: 4, high: 2, strength: 1, deep: 0.06 },
  tiles: { row: 3, wide: 2.6, high: 2.6, strength: 1, deep: 0.05 },
  scales: { row: 4, wide: 2, high: 2, strength: 0.75, deep: 0.02 },
  plaster: { row: 5, wide: 4.2, high: 4.2, strength: 0.4, deep: 0.004 },
  concrete: { row: 6, wide: 5, high: 2.5, strength: 0.9, deep: 0.004 },
  ashlar: { row: 7, wide: 1.1, high: 1.1, strength: 0.45, deep: 0.002 },
  rough: { row: 7, wide: 0.9, high: 0.9, strength: 0.75, deep: 0.003 },
  cobbles: { row: 8, wide: 1.35, high: 1.35, strength: 1, deep: 0.03 },
  boards: { row: 9, wide: 1.9, high: 1.9, strength: 0.9, deep: 0.008 },
  slats: { row: 9, wide: 1.9, high: 1.9, strength: 0.9, deep: 0.012, turned: true },
};

const photoCode = Object.entries(PHOTOS)
  .map(([grain, { row, wide, high, strength, deep, turned }]) => {
    const [size, order] = [`vec2(${wide.toFixed(2)}, ${high.toFixed(2)})`, turned ? '.yx' : ''];
    return `if (${is(grain as Grain)}) { spot = vec3(at${order} / ${size}, ${row.toFixed(1)}); across = across${order} / ${size}; down = down${order} / ${size}; strength = ${strength.toFixed(2)}; deep = ${deep.toFixed(4)}; }`;
  })
  .join('\n          else ');

/** As a depth texture, so that the graphics card itself compares the four nearest heights and blends the answers. */
function shadeTexture(heights: Uint16Array, width: number, height: number): DataTexture {
  const texture = new DataTexture(heights, width, height, DepthFormat as PixelFormat, UnsignedShortType);
  texture.internalFormat = 'DEPTH_COMPONENT16';
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return Object.assign(texture, { compareFunction: GreaterEqualCompare });
}

/** Shared by all landmarks: the photos of their surfaces, and whether it is night. */
export interface LandmarkLook {
  photos: IUniform<DataArrayTexture>;
  night: IUniform<number>;
  /** Stand-ins for landmarks whose shade is not worked out. */
  none: DataTexture;
}
export const createLandmarkLook = (): LandmarkLook => ({ photos: { value: noSurfaces() }, night: { value: 0 }, none: shadeTexture(new Uint16Array(1), 1, 1) });

/** Where the sun and the sky reach a landmark. */
export interface Shade {
  sun: ShadeMap;
  sky: ShadeMap;
}

/** Plain colours with photos of brick, plaster and so on over them, and patterns that are drawn in. */
export function createLandmarkMaterial(look: LandmarkLook, shade: Shade | null = null): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const uniforms: Record<string, IUniform> = { photos: look.photos, night: look.night, shaded: { value: shade ? 1 : 0 } };
  for (const name of ['sun', 'sky'] as const) {
    const map = shade?.[name];
    let texture = look.none;
    if (map) {
      texture = shadeTexture(map.heights, map.width, map.height);
      material.addEventListener('dispose', () => texture.dispose());
    }
    uniforms[`${name}Map`] = { value: texture };
    uniforms[`${name}Matrix`] = { value: new Matrix4().fromArray(map?.matrix ?? new Matrix4().toArray()) };
    uniforms[`${name}Spacing`] = { value: map?.spacing ?? 1 };
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 pattern;\nvarying vec4 vPattern;\nvarying vec3 vPlace;\nvarying vec3 vFacing;\nvarying vec3 vToEye;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPattern = pattern;\nvPlace = position;\nvFacing = normal;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvToEye = transpose(mat3(modelViewMatrix)) * -mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${TOOLS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${RELIEF}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${LIGHT}`);
  };
  material.customProgramCacheKey = () => 'landmarks';
  return material;
}

const TOOLS = /* glsl */ `
varying vec4 vPattern;
varying vec3 vPlace;
varying vec3 vFacing;
varying vec3 vToEye;
uniform highp sampler2DArray photos;
uniform highp sampler2DShadow sunMap;
uniform highp sampler2DShadow skyMap;
uniform mat4 sunMatrix;
uniform mat4 skyMatrix;
uniform float sunSpacing;
uniform float skySpacing;
uniform float shaded;
uniform float night;
float scatter(vec2 cell) {
  return fract(sin(dot(mod(cell, 289.0), vec2(12.9898, 78.233))) * 43758.5453);
}
float clouds(vec2 at) {
  vec2 cell = floor(at);
  vec2 f = smoothstep(0.0, 1.0, at - cell);
  return mix(mix(scatter(cell), scatter(cell + vec2(1.0, 0.0)), f.x), mix(scatter(cell + vec2(0.0, 1.0)), scatter(cell + vec2(1.0, 1.0)), f.x), f.y);
}
// 1 on the lines between cells of size 1, fading to its average where the lines are too fine to see.
float joint(float at, float width) {
  float soft = max(fwidth(at), 1e-4);
  float away = abs(fract(at + 0.5) - 0.5);
  return mix(1.0 - smoothstep(width - soft, width + soft, away), 2.0 * width, smoothstep(0.3, 0.8, soft));
}
// How much of the light gets to a spot on the grid, from 0 to 1. There is nothing around the edge, so what is outside is lit.
float reaches(highp sampler2DShadow map, vec3 at) {
  return textureLod(map, vec3(at.xy / vec2(textureSize(map, 0)), at.z / 65535.0), 0.0);
}
// The sky as a window or gilding mirrors it: bright at the horizon, with the dark line of trees and houses under it.
vec3 mirrored(vec3 way) {
  vec3 day = mix(vec3(0.62, 0.74, 0.86), vec3(0.13, 0.28, 0.6), smoothstep(0.05, 0.85, way.z));
  vec3 dusk = mix(vec3(0.03, 0.035, 0.05), vec3(0.008, 0.01, 0.02), smoothstep(0.0, 0.6, way.z));
  vec3 ground = mix(vec3(0.16, 0.17, 0.14), vec3(0.012, 0.012, 0.014), night);
  float skyline = 0.06 + 0.05 * clouds(vec2(atan(way.y, way.x) * 9.0, 3.0));
  return mix(ground, mix(day, dusk, night), smoothstep(skyline - 0.02, skyline + 0.02, way.z));
}
float bump = 0.0;
vec2 bumpSlope = vec2(0.0);
float shine = 0.0;
vec2 tilt = vec2(0.0);
`;

const COLOUR = /* glsl */ `
{
  vec2 at = vPattern.xy;
  vec2 across = dFdx(at);
  vec2 down = dFdy(at);
  vec3 stepAcross = dFdx(vPlace) / 0.9;
  vec3 stepDown = dFdy(vPlace) / 0.9;
  float wide = max(max(abs(across.x) + abs(down.x), abs(across.y) + abs(down.y)), 1e-5);
  float fine = 1.0 - smoothstep(0.02, 0.07, wide);
  float tone = 1.0;
  vec3 spot = vec3(0.0);
  float strength = 0.0;
  float deep = 0.0;
  ${photoCode}
  if (strength > 0.0) {
    vec4 photo;
    if (${is('rough')}) {
      // Rounded stone has no flat side to lay a photo on, so it comes from three sides at once.
      vec3 share = pow(abs(normalize(vFacing)), vec3(4.0));
      share /= share.x + share.y + share.z;
      vec3 p = vPlace / 0.9;
      photo = textureGrad(photos, vec3(p.yz, spot.z), stepAcross.yz, stepDown.yz) * share.x
        + textureGrad(photos, vec3(p.xz, spot.z), stepAcross.xz, stepDown.xz) * share.y
        + textureGrad(photos, vec3(p.xy, spot.z), stepAcross.xy, stepDown.xy) * share.z;
    } else {
      photo = textureGrad(photos, spot, across, down);
      float near = 1.0 - smoothstep(0.012, 0.03, wide);
      if (near > 0.0) {
        bump = near;
        bumpSlope = deep * near * vec2(textureGrad(photos, spot + vec3(across, 0.0), across, down).a - photo.a, textureGrad(photos, spot + vec3(down, 0.0), across, down).a - photo.a);
      }
    }
    diffuseColor.rgb *= mix(vec3(1.0), photo.rgb / ${AVERAGE.toFixed(2)}, strength);
    // The same photo over and over would show, so some places are a little lighter than others.
    tone = 1.0 + (clouds(at * 0.23) - 0.5) * 0.16 + (clouds(at * 0.9 + 7.0) - 0.5) * 0.1;
  }
  if (${is('plaster')}) {
    // Rain leaves streaks, and splashes dirt on the foot of a wall.
    float streaks = clouds(vec2(at.x * 2.6, at.y * 0.16)) * clouds(vec2(at.x * 0.5, at.y * 0.09 + 4.0));
    tone *= 1.0 - 0.13 * smoothstep(0.3, 0.8, streaks) - 0.1 * (1.0 - smoothstep(0.1, 1.3, vPlace.z));
  } else if (${is('concrete')}) {
    float streaks = clouds(vec2(at.x * 1.4, at.y * 0.07));
    tone *= 1.0 - 0.14 * smoothstep(0.45, 0.9, streaks);
  } else if (${is('ashlar')}) {
    float course = at.y / 0.46;
    float along = at.x / 0.94 + 0.5 * mod(floor(course), 2.0);
    tone *= (1.0 + (scatter(vec2(floor(along), floor(course))) - 0.5) * 0.12) * (1.0 - 0.35 * max(joint(course, 0.018), joint(along, 0.009)));
  } else if (${is('smooth')}) {
    tone = 1.0 + (clouds(at * 0.8) - 0.5) * 0.06 + (clouds(at * 23.0) - 0.5) * 0.05 * fine;
  } else if (${is('slats')}) {
    tone *= 1.0 - 0.72 * joint(at.x / 0.2, 0.16);
  } else if (${is('seams')}) {
    tone = (1.0 - 0.3 * joint(at.x / 0.55, 0.035)) * (1.0 + (clouds(at * vec2(1.8, 0.35)) - 0.5) * 0.16 + (scatter(vec2(floor(at.x / 0.55 + 0.5), 3.0)) - 0.5) * 0.07);
    shine = 0.05;
  } else if (${is('copper')}) {
    // Green where the rain runs, brown where it is sheltered.
    float worn = clouds(at * vec2(1.3, 0.3)) * 0.6 + clouds(at * 2.1 + 5.0) * 0.4;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.1, 0.075), 0.55 * smoothstep(0.5, 0.85, worn));
    tone = (1.0 - 0.3 * joint(at.x / 0.6, 0.03)) * (0.9 + 0.2 * clouds(at * 0.7));
  } else if (${is('leaves')}) {
    tone = 0.55 + clouds(at * 1.7) * 0.5 + clouds(at * 7.0) * 0.6;
  } else if (${is('lawn')}) {
    // Patches that are greener or drier, clumps, and close by the single blades.
    float dry = clouds(at * 0.19 + 3.0) * 0.6 + clouds(at * 0.7) * 0.4;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.42, 1.16, 0.95), 0.6 * smoothstep(0.45, 0.8, dry));
    float clumps = clouds(at * 5.0) * 0.55 + clouds(at * 13.0 + 3.0) * 0.45;
    float blades = clouds(at * vec2(150.0, 34.0)) * clouds(at * vec2(41.0, 170.0) + 9.0);
    tone = 0.78 + 0.36 * clumps * (1.0 - smoothstep(0.1, 0.4, wide)) + 0.18 * smoothstep(0.1, 0.4, wide) + (0.6 * blades - 0.15) * (1.0 - smoothstep(0.004, 0.02, wide));
  } else if (${is('earth')}) {
    float lumps = clouds(at * 9.0) * 0.5 + clouds(at * 31.0 + 5.0) * 0.5;
    float pebbles = smoothstep(0.72, 0.8, clouds(at * 58.0)) * (1.0 - smoothstep(0.006, 0.03, wide));
    tone = 0.84 + 0.3 * mix(0.5, lumps, 1.0 - smoothstep(0.03, 0.15, wide)) + 0.3 * pebbles + (clouds(at * 0.8) - 0.5) * 0.18;
  } else if (${is('foliage')}) {
    tone = 0.82 + 0.36 * clouds(at * 2.3);
  } else if (${is('bronze')}) {
    vec3 p = vPlace * 3.0;
    float worn = clouds(p.xz + p.y) * 0.6 + clouds(p.yz * 2.7 + p.x) * 0.4;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.16, 0.13), 0.5 * smoothstep(0.45, 0.8, worn));
    tone = 0.85 + 0.3 * clouds(p.xy * 5.0 + p.z);
    shine = 0.12;
  } else if (${is('gold')}) {
    shine = 0.75;
  } else if (${is('glass')} || ${is('lamp')}) {
    // No pane is set perfectly straight.
    vec2 pane = floor(at / 0.55);
    tilt = (vec2(scatter(pane), scatter(pane + 31.0)) - 0.5) * 0.05;
    shine = 1.0;
  } else if (${is('leaded')}) {
    vec2 pane = at / vec2(0.15, 0.2);
    float lead = max(joint(pane.x, 0.045), joint(pane.y, 0.035));
    tilt = (vec2(scatter(floor(pane + 0.5)), scatter(floor(pane + 0.5) + 17.0)) - 0.5) * 0.16 * fine;
    shine = 0.8 * (1.0 - lead);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), lead);
  }
  diffuseColor.rgb *= tone;
}`;

// Joints and dents turn the surface a little, as in the bumpmap of three.js.
const RELIEF = /* glsl */ `
// Leaves are lit as part of their crown, whichever side of them is seen.
if (${is('foliage')}) normal *= faceDirection;
if (bump > 0.0) {
  vec3 across = dFdx(-vViewPosition);
  vec3 down = dFdy(-vViewPosition);
  vec3 r1 = cross(down, normal);
  vec3 r2 = cross(normal, across);
  float turn = dot(across, r1) * faceDirection;
  normal = normalize(abs(turn) * normal - sign(turn) * (bumpSlope.x * r1 + bumpSlope.y * r2));
}`;

const LIGHT = /* glsl */ `
{
  vec3 facing = normalize(vFacing) * (${is('foliage')} ? 1.0 : faceDirection);
  float sky = 1.0;
  if (shaded > 0.5) {
    vec3 sun = (sunMatrix * vec4(vPlace + facing * sunSpacing * 1.6, 1.0)).xyz;
    float lit = 0.0;
    for (int i = 0; i < 4; i++) lit += reaches(sunMap, sun + vec3(i < 2 ? -0.8 : 0.8, i % 2 == 0 ? -0.8 : 0.8, 60.0));
    reflectedLight.directDiffuse *= lit * 0.25;
    // The sky lights everything that sees much of it. This looks from one side only, so it counts for part.
    vec3 above = (skyMatrix * vec4(vPlace + facing * skySpacing * 1.4, 1.0)).xyz;
    sky = 0.0;
    for (int i = 0; i < 9; i++) sky += reaches(skyMap, above + vec3(float(i % 3 - 1) * 1.5, float(i / 3 - 1) * 1.5, 60.0));
    sky = mix(0.62, 1.04, sky / 9.0);
  }
  // Seen from below, there is only the light that the ground sends back. Walls that face away from the sun face the brighter part of the sky.
  reflectedLight.indirectDiffuse *= sky * (facing.z < 0.0 ? 1.0 + 0.3 * facing.z : 1.0);

  // Lamps at its foot at night. That there are lamps is real for most, but where they stand is made up.
  if (night > 0.0) {
    float height = max(0.0, vPlace.z);
    float beam = (0.2 + 0.8 * exp(-height / 22.0)) * clamp(0.62 - 0.75 * facing.z, 0.0, 1.0);
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.76, 0.46) * beam * vPattern.w * night * (0.45 + 0.55 * sky);
    if (${is('lamp')}) totalEmissiveRadiance += vec3(1.0, 0.68, 0.34) * 0.75 * night;
  }

  if (shine > 0.0) {
    vec3 eye = normalize(vToEye);
    vec3 leaning = normalize(facing + tilt.x * vec3(-facing.y, facing.x, 0.0) + vec3(0.0, 0.0, tilt.y));
    vec3 way = reflect(-eye, leaning);
    float glancing = 0.06 + 0.94 * pow(1.0 - max(0.0, dot(eye, leaning)), 5.0);
    vec3 seen = mirrored(way);
    if (${is('gold')}) {
      reflectedLight.directDiffuse *= 0.6;
      reflectedLight.indirectDiffuse *= 0.35;
      totalEmissiveRadiance += diffuseColor.rgb * seen * 1.3;
      vec3 day = normalize(vec3(0.45, -0.5, 0.75));
      totalEmissiveRadiance += diffuseColor.rgb * pow(max(0.0, dot(way, day)), 24.0) * 1.6 * (1.0 - night);
    } else if (${is('bronze')} || ${is('seams')}) {
      totalEmissiveRadiance += seen * shine * (0.35 + glancing);
    } else {
      totalEmissiveRadiance += seen * shine * min(1.0, glancing * 1.6 + 0.16);
    }
  }
}`;
