import { MeshLambertMaterial, type IUniform, type Texture, type Vector3 } from 'three';
import { MATERIALS, type Material } from './buildings';

/** Metres of ground in a pixel of a photo that still shows a roof well, and that shows nothing of it any more. */
const SHARP = 0.9;
const BLURRED = 4;

export interface RoofingOptions {
  /** Which square of the block to draw, and which one the photo covers: a corner and a size in block widths. */
  clip: Vector3;
  photo: Vector3;
  axes: { east: Vector3; north: Vector3; up: Vector3 };
  /** How wide the block is. */
  metres: number;
  /** How wide a pixel of the photo is. */
  pixel: number;
}

const is = (material: Material) => `abs(made - ${MATERIALS.indexOf(material).toFixed(1)}) < 0.5`;

/**
 * Roofs show their own aerial photo. Close up, its pixels are larger than a roof tile, so tiles, seams
 * and gravel are drawn into it. Where there is only a satellite's picture, whose pixels are as wide as a
 * house, the roof has the colour that it has on the map or that is usual there, with a hint of the picture.
 */
export function createRoofMaterial(texture: Texture, { clip, photo, axes, metres, pixel }: RoofingOptions): MeshLambertMaterial {
  const sharp = Math.min(1, Math.max(0, (BLURRED - pixel) / (BLURRED - SHARP)));
  const uniforms: Record<string, IUniform> = {
    clipSquare: { value: clip },
    photoSquare: { value: photo },
    blockEast: { value: axes.east },
    blockNorth: { value: axes.north },
    blockUp: { value: axes.up },
    blockMetres: { value: metres },
    photoSharp: { value: sharp },
  };
  const material = new MeshLambertMaterial({ map: texture });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec2 place;
        attribute vec4 tint;
        uniform vec3 clipSquare;
        uniform vec3 photoSquare;
        uniform vec3 blockEast;
        uniform vec3 blockNorth;
        uniform vec3 blockUp;
        uniform float blockMetres;
        varying vec2 vClip;
        varying vec4 vTint;
        /** Metres across the slope and down it, and how steep it is: 1 for a level roof, 0 for a wall. */
        varying vec3 vSlope;`,
      )
      .replace(
        '#include <uv_vertex>',
        /* glsl */ `vMapUv = (place - photoSquare.xy) / photoSquare.z;
        vClip = (place - clipSquare.xy) / clipSquare.z;
        vTint = tint;
        {
          vec2 lean = vec2(dot(normal, blockEast), -dot(normal, blockNorth));
          float flatness = clamp(dot(normal, blockUp), 0.05, 1.0);
          vec2 down = length(lean) > 0.05 ? normalize(lean) : vec2(1.0, 0.0);
          vec2 at = place * blockMetres;
          vSlope = vec3(dot(at, vec2(-down.y, down.x)), dot(at, down) / flatness, flatness);
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 vClip;
        varying vec4 vTint;
        varying vec3 vSlope;
        uniform float photoSharp;
        float hashOf(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        /** A thin line at each whole number, that fades where it would be thinner than a pixel. */
        float lineAt(float x, float half_, float soft) {
          return (1.0 - smoothstep(half_, half_ + soft, abs(fract(x + 0.5) - 0.5))) * (1.0 - smoothstep(0.2, 0.6, soft));
        }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `if (any(lessThan(vClip, vec2(0.0))) || any(greaterThanEqual(vClip, vec2(1.0)))) discard;
        {
          vec3 pictured = texture2D(map, vMapUv).rgb;
          vec3 own = pow(vTint.rgb / 255.0, vec3(2.2));
          float made = floor(vTint.a + 0.5);
          vec2 at = vSlope.xy;
          vec2 soft = max(fwidth(at), 1e-4);
          // Up to 1 where a tile can be made out.
          float close = 1.0 - smoothstep(0.03, 0.16, max(soft.x, soft.y));
          float grain = 1.0;
          if (close > 0.0) {
            if (${is('tiles')}) {
              vec2 tile = at / vec2(0.22, 0.34);
              vec2 one = floor(tile);
              float wave = sin(tile.x * 6.2832) * 0.5 + 0.5;
              grain = 0.82 + 0.2 * wave - 0.32 * lineAt(tile.y, 0.06, soft.y / 0.34) + 0.14 * (hashOf(one) - 0.5);
            } else if (${is('slate')}) {
              vec2 tile = at / vec2(0.32, 0.26);
              tile.x += 0.5 * mod(floor(tile.y), 2.0);
              grain = 1.0 - 0.3 * lineAt(tile.y, 0.04, soft.y / 0.26) - 0.2 * lineAt(tile.x, 0.03, soft.x / 0.32) + 0.2 * (hashOf(floor(tile)) - 0.5);
            } else if (${is('metal')} || ${is('copper')}) {
              grain = 1.0 - 0.28 * lineAt(at.x / 0.55, 0.03, soft.x / 0.55) + 0.06 * (hashOf(vec2(floor(at.x / 0.55), 3.0)) - 0.5);
            } else if (${is('glass')}) {
              grain = 0.9 + 0.5 * max(lineAt(at.x / 1.1, 0.03, soft.x / 1.1), lineAt(at.y / 1.7, 0.02, soft.y / 1.7));
            } else {
              // Felt in long strips, with gravel on it.
              grain = 0.93 + 0.14 * hashOf(floor(at / 0.05)) - 0.1 * lineAt(at.x / 1.05, 0.015, soft.x / 1.05);
            }
          }
          // A photo from above says nothing about what is nearly upright.
          float trust = photoSharp * smoothstep(0.3, 0.6, vSlope.z);
          // Weather leaves patches of its own.
          vec2 patchAt = at / 2.3;
          float worn = mix(mix(hashOf(floor(patchAt)), hashOf(floor(patchAt) + vec2(1.0, 0.0)), smoothstep(0.0, 1.0, fract(patchAt.x))), mix(hashOf(floor(patchAt) + vec2(0.0, 1.0)), hashOf(floor(patchAt) + 1.0), smoothstep(0.0, 1.0, fract(patchAt.x))), smoothstep(0.0, 1.0, fract(patchAt.y)));
          own *= 0.9 + 0.2 * worn;
          // The satellite's picture tells how bright a street is on the whole, not a roof.
          own = mix(own, pictured, 0.2);
          diffuseColor.rgb *= mix(own, pictured, trust) * mix(1.0, grain, close * mix(1.0, 0.75, trust));
        }`,
      );
  };
  material.customProgramCacheKey = () => 'roofs';
  return material;
}
