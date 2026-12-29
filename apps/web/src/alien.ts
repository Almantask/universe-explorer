import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, type IUniform } from 'three';
import { ELBOW, EYE, type AlienShapes } from './anatomy';
import type { Sculpture } from '@universe/layers/sculpt';

export interface AlienParts {
  head: BufferGeometry;
  body: BufferGeometry;
  arm: BufferGeometry;
}

/** Has an alien sculpted in the background, and gives its shapes to all that will ever come. */
export function sculptedAlien(): Promise<AlienParts> {
  return new Promise((resolve, reject) => {
    const sculptor = new Worker(new URL('./sculptor.ts', import.meta.url), { type: 'module' });
    sculptor.onmessage = ({ data }: MessageEvent<AlienShapes>) => {
      sculptor.terminate();
      resolve({ head: geometryOf(data.head), body: geometryOf(data.body), arm: geometryOf(data.arm) });
    };
    sculptor.onerror = ({ message }) => reject(new Error(`The sculptor stopped: ${message}`));
  });
}

export function geometryOf({ places, normals, colours, faces }: Sculpture): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(places, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setIndex(new BufferAttribute(faces, 1));
  return geometry;
}

export interface Alien {
  group: Group;
  /** Looks to the right and up, raises its hand, waves it, and shuts its eyes, all as shares. */
  pose: (right: number, up: number, raise: number, wave: number, shut: number) => void;
}

/** Which way the lamps of the desk in front of an alien are from it, and what they look like. Only those who sit there see them. */
export type Lamps = Record<'lamps' | 'lampColour', IUniform>;

export function buildAlien({ head, body, arm }: AlienParts, skinned: MeshStandardMaterial, lamps: Lamps): Alien {
  const group = new Group();
  const neckAt = [0, -0.62, -0.09] as const;
  const top = new Group();
  top.position.set(...neckAt);
  const face = new Group();
  face.position.set(-neckAt[0], -neckAt[1], -neckAt[2]);
  top.add(face);
  face.add(new Mesh(head, skinned));
  const shut: IUniform<number> = { value: 0 };
  const eye = eyeMaterial(shut, lamps);
  for (const side of [-1, 1]) {
    const ball = new Mesh(new SphereGeometry(1, 32, 20), eye);
    ball.scale.set(EYE.long, EYE.high, EYE.deep);
    ball.position.set(side * EYE.x, EYE.y, EYE.z);
    ball.rotation.set(0, side * EYE.turn, side * EYE.tilt, 'YZX');
    face.add(ball);
  }
  const raised = new Group();
  raised.position.set(...ELBOW);
  const lower = new Mesh(arm, skinned);
  lower.position.set(-ELBOW[0], -ELBOW[1], -ELBOW[2]);
  raised.add(lower);
  group.add(top, new Mesh(body, skinned), raised);
  return {
    group,
    pose: (right, up, raise, wave, closed) => {
      top.rotation.set(-0.22 * up, 0.42 * right, -0.07 * right);
      raised.rotation.set(0.05 * wave, 0.12 * wave, 0.16 * wave - 2.3 * (1 - raise));
      shut.value = closed;
    },
  };
}

/** Skin that is a little moist, with fine wrinkles that light catches on. */
export function skinMaterial(lamps: Lamps): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lamps);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 placeOnSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nplaceOnSkin = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 placeOnSkin;
        uniform mat3 normalMatrix;
        uniform vec3 lamps, lampColour;
        float pores(vec3 p) {
          p += 0.8 * sin(p.yzx * 0.37 + 1.3 * sin(p.zxy * 0.21));
          return abs(sin(p.x) * sin(p.y + 0.6 * sin(p.z)) * sin(p.z)) + 0.35 * sin(2.3 * p.y + 1.7 * sin(0.8 * p.x)) * sin(1.9 * p.z);
        }
        float bumps(vec3 p) { return pores(p * 34.0) / 34.0 + 0.8 * pores(p * 79.0) / 79.0; }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        {
          // Left out where it would be finer than a pixel.
          float fine = 0.11 * (1.0 - smoothstep(0.003, 0.012, length(fwidth(placeOnSkin))));
          if (fine > 0.0) {
            vec2 e = vec2(0.002, 0.0);
            float here = bumps(placeOnSkin);
            vec3 slope = (vec3(bumps(placeOnSkin + e.xyy), bumps(placeOnSkin + e.yxy), bumps(placeOnSkin + e.yyx)) - here) / e.x;
            normal = normalize(normal - fine * normalMatrix * slope / length(normalMatrix[0]));
          }
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        // Some of the light goes through thin skin, and comes out redder.
        float rim = 1.0 - max(0.0, dot(normal, normalize(vViewPosition)));
        outgoingLight += diffuseColor.rgb * vec3(0.5, 0.22, 0.16) * rim * rim * 0.35 * length(reflectedLight.directDiffuse);
        // The light of its desk falls on it from below, softly round every edge.
        float near = max(0.0, 0.3 + 0.7 * dot(normal, lamps));
        outgoingLight += diffuseColor.rgb * lampColour * near * near * (1.0 + vec3(0.25, 0.05, 0.0) * rim);
        outgoingLight += lampColour * 0.05 * pow(max(0.0, dot(normal, normalize(lamps + normalize(vViewPosition)))), 24.0);
        #include <opaque_fragment>`,
      );
  };
  return material;
}

/** Black and wet, with lids that close over it. */
function eyeMaterial(shut: IUniform<number>, lamps: Lamps): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: '#050506', roughness: 0.045, metalness: 0.0, envMapIntensity: 2.2 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { shut }, lamps);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float heightOnEye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nheightOnEye = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float heightOnEye;\nuniform float shut;\nuniform vec3 lamps, lampColour;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat lid = smoothstep(-0.03, 0.03, max(heightOnEye - 1.05 + 1.35 * shut, -heightOnEye - 1.05 + 0.75 * shut));\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.115, 0.112), lid);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.55, lid);')
      .replace('#include <opaque_fragment>', 'outgoingLight += lampColour * (lid * diffuseColor.rgb * max(0.0, 0.3 + 0.7 * dot(normal, lamps)) + (1.0 - lid) * 0.5 * pow(max(0.0, dot(reflect(-normalize(vViewPosition), normal), lamps)), 70.0));\n#include <opaque_fragment>');
  };
  return material;
}
