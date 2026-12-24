import { DoubleSide, MeshLambertMaterial } from 'three';
import { GRAIN } from './model';

const is = (grain: keyof typeof GRAIN) => `abs(vPattern.z - ${GRAIN[grain].toFixed(1)}) < 0.5`;

/** Plain colours with a pattern on top: courses of brick, boards, leaves. The patterns are drawn in, not photographed. */
export function createLandmarkMaterial(): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 pattern;\nvarying vec3 vPattern;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPattern = pattern;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vPattern;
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
        }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          vec2 at = vPattern.xy;
          float fine = 1.0 - smoothstep(0.2, 0.7, max(fwidth(at.x), fwidth(at.y)) / 0.1);
          float tone = 1.0;
          if (${is('brick')}) {
            float course = at.y / 0.085;
            float along = at.x / 0.27 + 0.5 * mod(floor(course), 2.0);
            tone = 1.0 + (scatter(vec2(floor(along), floor(course))) - 0.5) * 0.3 * fine + (clouds(at * 0.6) - 0.5) * 0.16;
            float mortar = max(joint(course, 0.07), joint(along, 0.025) * step(0.07, fract(course)));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.45, 0.4), mortar * 0.45);
          } else if (${is('boards')}) {
            tone = (1.0 - 0.5 * joint(at.y / 0.16, 0.06)) * (1.0 + (scatter(vec2(floor(at.y / 0.16), 1.0)) - 0.5) * 0.14 * fine);
          } else if (${is('slats')}) {
            tone = (1.0 - 0.72 * joint(at.x / 0.2, 0.16)) * (1.0 + (scatter(vec2(floor(at.x / 0.2), 2.0)) - 0.5) * 0.3 * fine);
          } else if (${is('rough')}) {
            tone = 1.0 + (clouds(at * 2.3) - 0.5) * 0.3 + (clouds(at * 13.0) - 0.5) * 0.24 * fine;
          } else if (${is('seams')}) {
            tone = 1.0 - 0.3 * joint(at.x / 0.55, 0.035);
          } else if (${is('leaves')}) {
            tone = 0.55 + clouds(at * 1.7) * 0.5 + clouds(at * 7.0) * 0.6;
          } else if (${is('cobbles')}) {
            vec2 stone = at / 0.22;
            tone = (1.0 - 0.45 * max(joint(stone.x, 0.08), joint(stone.y, 0.08))) * (1.0 + (scatter(floor(stone)) - 0.5) * 0.3 * fine);
          }
          diffuseColor.rgb *= tone;
        }`,
      );
  };
  material.customProgramCacheKey = () => 'landmarks';
  return material;
}
