import { InstancedBufferAttribute, InstancedBufferGeometry, MeshStandardMaterial, type BufferGeometry, type SkinnedMesh } from 'three';
import { inAir, UNEVEN, type AirUniforms } from './air';
import type { Rig } from './rig';

export interface Coat {
  /** How long the longest hairs are, in the measures of the animal, and about how far apart. */
  long: number;
  apart: number;
  /** How many times its skin is drawn, each time a little further out. */
  layers: number;
  /** How far it reaches from its middle, whatever it does. */
  reach: number;
  /** Which way its hairs lie, along the axes of the resting animal, and from 0 to 1 how flat. */
  lies: readonly [number, number, number];
  flat: number;
  /** How bright the ends of its hairs are beside its skin, for each colour. */
  ends: readonly [number, number, number];
}

const num = (value: number) => value.toFixed(5);

/** Bare skin, as it is on ears, paws and noses, and below the fur. */
export const bareLook = (air: AirUniforms, fine: number): MeshStandardMaterial =>
  inAir(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), air, {
    vertexTop: 'attribute vec4 skin; varying vec4 vSkin; varying vec3 vRest;',
    bend: 'vSkin = skin; vRest = position;',
    fragmentTop: `varying vec4 vSkin; varying vec3 vRest;${UNEVEN}`,
    colour: /* glsl */ `
      vec4 pores = grainAt(vRest * ${num(1.1 * fine)});
      vec4 folds = grainAt(vRest * ${num(0.3 * fine)});
      diffuseColor.rgb *= (1.0 + 0.35 * pores.x + 0.3 * folds.x) * mix(0.35, 1.0, vSkin.w);`,
    rough: 'roughnessFactor = mix(0.9, 0.5, vSkin.w);',
    normal: 'normal = uneven(normal, pores.yzw * 0.014 + folds.yzw * 0.012);',
    flesh: true,
  });

function coatLook(air: AirUniforms, { long, apart, lies, flat, ends }: Coat): MeshStandardMaterial {
  const fine = num(1 / 8 / apart);
  return inAir(new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, alphaTest: 0.5, alphaToCoverage: true }), air, {
    vertexTop: 'attribute vec4 skin; attribute float layer; varying vec4 vSkin; varying vec3 vRest; varying float vLayer;',
    bend: /* glsl */ `
      vSkin = skin;
      vRest = position;
      vLayer = layer;
      vec3 lie = vec3(${lies.map(num).join(', ')});
      lie = normalize(lie - normal * dot(lie, normal) + normal * 0.02);
      float hair = ${num(long)} * skin.x * (1.0 - skin.w);
      transformed += hair * layer * (normal * (1.0 - ${num(0.6 * flat)} * layer) + lie * ${num(flat)} * layer);`,
    fragmentTop: `varying vec4 vSkin; varying vec3 vRest; varying float vLayer;${UNEVEN}`,
    colour: /* glsl */ `
      vec4 tufts = grainAt(vRest * ${num(0.17 / 8 / apart)});
      vec4 each = grainAt(vRest * ${fine} + tufts.x * 0.2);
      // Hairs are thick at their feet and end at different heights.
      float strand = each.x + 0.4 * tufts.x;
      float need = mix(-0.5, 0.52, pow(vLayer, 0.8));
      float sharp = max(0.05, 0.75 * fwidth(strand));
      diffuseColor.a = smoothstep(need - sharp, need + sharp, strand) * step(0.02, vSkin.x * (1.0 - vSkin.w));
      diffuseColor.rgb *= mix(vec3(0.3), vec3(${ends.map(num).join(', ')}), smoothstep(0.0, 0.95, vLayer)) * (1.0 + 0.5 * tufts.x + 0.35 * each.y * 0.1);
      // Some hairs are dark all the way.
      diffuseColor.rgb *= mix(1.0, 0.35, smoothstep(0.1, 0.35, grainAt(vRest * ${num(0.93 / 8 / apart)} + 0.5).x) * smoothstep(0.35, 0.9, vLayer));`,
    normal: 'normal = uneven(normal, tufts.yzw * 0.018 + each.yzw * 0.02);',
    through: 0.6,
    tinge: [1.25, 1, 0.72],
  });
}

/** Draws only every other layer of fur, for something that is further away. */
export const thinned = (coats: readonly SkinnedMesh[], { layers }: Pick<Coat, 'layers'>, thin: boolean): void => {
  for (const { geometry } of coats) (geometry as InstancedBufferGeometry).instanceCount = thin ? Math.ceil(layers / 2) : layers;
};

/** Puts fur on the skin of an animal: the same skin over and over, each time further out and with fewer hairs left. */
export function furred(rig: Rig, shapes: readonly BufferGeometry[], air: AirUniforms, coat: Coat): SkinnedMesh[] {
  const look = coatLook(air, coat);
  return shapes.map((shape) => {
    const layers = new InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(shape.attributes)) layers.setAttribute(name, attribute);
    layers.setIndex(shape.index);
    // Every other one comes first, so that half of them will do from further away. They go from outside in, so that whatever is hidden need not be drawn.
    const half = Math.ceil(coat.layers / 2);
    layers.setAttribute('layer', new InstancedBufferAttribute(Float32Array.from({ length: coat.layers }, (_, i) => 1 - (i < half ? 2 * i : 2 * (i - half) + 1) / coat.layers), 1));
    layers.instanceCount = coat.layers;
    const mesh = rig.wear(layers, look, coat.reach);
    mesh.castShadow = false;
    return mesh;
  });
}
