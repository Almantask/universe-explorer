import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial, type IUniform } from 'three';
import type { AirUniforms } from './air';
import { chance } from './chance';

/** Dust and small insects that drift around whoever looks, and light up against the Sun. */
export function motes(air: AirUniforms, count: number, reach = 9): Points<BufferGeometry, ShaderMaterial> {
  const random = chance(5);
  const places = Float32Array.from({ length: 3 * count }, random);
  const own = Float32Array.from({ length: 2 * count }, random);
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(places, 3));
  shape.setAttribute('own', new BufferAttribute(own, 2));
  const material = new ShaderMaterial({
    uniforms: air as Record<string, IUniform>,
    vertexShader: /* glsl */ `
      attribute vec2 own;
      varying float vBright;
      uniform float breeze;
      uniform vec3 eye;
      uniform vec3 sunWay;
      uniform vec2 screen;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        // The same few go round and round in a box that comes along.
        float side = ${(2 * reach).toFixed(1)};
        float insect = step(0.86, own.x);
        vec3 drift = breeze * vec3(0.16, -0.07, 0.015 + 0.03 * own.y);
        vec3 dance = 0.35 * vec3(sin(breeze * 3.1 + 40.0 * own.y), sin(breeze * 2.3 + 70.0 * own.y), 0.7 * sin(breeze * 4.3 + 20.0 * own.y));
        vec3 at = eye + side * (fract(position + (drift + insect * dance - eye) / side) - 0.5);
        vec3 gap = at - eye;
        float away = length(gap);
        float towards = max(dot(gap / away, sunWay), 0.0);
        float near = smoothstep(0.35, 1.2, away) * smoothstep(${reach.toFixed(1)}, ${(0.5 * reach).toFixed(1)}, away) * step(0.1, at.z);
        float glint = 0.55 + 0.45 * sin(breeze * (2.0 + 5.0 * own.y) + 50.0 * own.x);
        vBright = near * glint * (0.02 + 0.32 * pow(towards, 3.0)) * mix(1.0, 2.0, insect);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        #include <logdepthbuf_vertex>
        gl_PointSize = clamp(screen.y * mix(0.0045, 0.011, insect) / max(away, 0.4), 1.2, screen.y * 0.012);
      }`,
    fragmentShader: /* glsl */ `
      varying float vBright;
      uniform vec3 sunlight;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float off = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(sunlight * vBright * smoothstep(1.0, 0.2, off), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points = new Points(shape, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}
