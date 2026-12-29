import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform } from 'three';
import { AIR, type AirUniforms } from './air';
import { chance } from './chance';

/** Something that hits the ground: when, as a share of the step, where, how hard, and which way it throws up the ground. */
export interface Kick {
  on: number;
  at: readonly [number, number, number];
  much: number;
  way: number;
}

/**
 * Dust and clods of earth that feet kick up, or drops of water. Where each of them is follows from the moment alone, so
 * that they fly back as well when time goes back. `seconds` is how long the step lasts.
 */
export class Kicks {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly now = { value: 0 };

  /** `size` and `spread` are for smaller animals, and `drops` makes the clods drops of water. */
  constructor(kicks: readonly Kick[], seconds: number, air: AirUniforms, { dust = 5, clods = 16, colour = [0.3, 0.23, 0.155], lasts = 5.5, size = 1, spread = 0.5, drops = false }: { dust?: number; clods?: number; colour?: readonly [number, number, number]; lasts?: number; size?: number; spread?: number; drops?: boolean } = {}) {
    const random = chance(55);
    const [starts, goes, own] = [[] as number[], [] as number[], [] as number[]];
    for (const { on, at, much, way } of kicks) {
      const count = (of: number) => Math.round(of * Math.min(1.6, 0.35 + much));
      for (let i = 0; i < count(dust) + count(clods); i++) {
        const clod = i >= count(dust);
        const turn = way + (clod ? 2.2 : 5) * (random() - 0.5);
        const fast = much * (clod ? 1.2 + 3.6 * random() : 0.5 + 0.9 * random());
        starts.push(at[0] + spread * (random() - 0.5), at[1] + spread * (random() - 0.5), at[2], on * seconds + (drops ? 0.25 * random() : 0));
        goes.push(fast * Math.cos(turn), fast * Math.sin(turn), clod ? much * (1.6 + 3.4 * random()) : 0.35 + 0.55 * much * random(), clod ? 1 : 0);
        own.push(random(), random(), clod ? size * (0.012 + 0.04 * random() ** 3) : (0.5 + 0.7 * random()) * (0.6 + 0.6 * much));
      }
    }
    const shape = new InstancedBufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    shape.setIndex([0, 1, 2, 0, 2, 3]);
    shape.setAttribute('start', new InstancedBufferAttribute(new Float32Array(starts), 4));
    shape.setAttribute('goes', new InstancedBufferAttribute(new Float32Array(goes), 4));
    shape.setAttribute('own', new InstancedBufferAttribute(new Float32Array(own), 3));
    shape.instanceCount = starts.length / 4;
    const material = new ShaderMaterial({
      uniforms: { ...(air as Record<string, IUniform>), now: this.now },
      vertexShader: /* glsl */ `
        attribute vec4 start;
        attribute vec4 goes;
        attribute vec3 own;
        uniform float now;
        uniform mat4 toStage;
        varying vec2 vFlat;
        varying vec3 vStage;
        varying vec3 vOwn;
        varying float vThick;
        varying float vAway;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          float age = now - start.w;
          float lasts = goes.w > 0.5 ? 1.7 : ${lasts.toFixed(2)} * (0.6 + 0.6 * own.x);
          float clod = goes.w;
          vec3 at = start.xyz;
          float size = own.z;
          if (clod > 0.5) {
            at += goes.xyz * age - vec3(0.0, 0.0, 4.9 * age * age);
            // It lies where it falls.
            float falls = goes.z / 4.9;
            if (age > falls) at = start.xyz + vec3(goes.xy * falls, 0.012);
            vThick = ${drops ? 'step(age, max(falls, sqrt(max(0.0, start.z) / 4.9)))' : 'smoothstep(1.7, 1.2, age)'};
          } else {
            // Dust slows down at once, and drifts away with the wind while it gets thinner.
            float slowed = 1.0 - exp(-2.2 * age);
            at += vec3(goes.xy * 0.75 * slowed + vec2(0.55, -0.14) * age * age * 0.09, goes.z * (slowed * 0.8 + 0.12 * age) + 0.3 * size);
            size *= 0.45 + 1.5 * (1.0 - exp(-1.1 * age));
            vThick = smoothstep(0.0, 0.12, age) * pow(max(0.0, 1.0 - age / lasts), 1.7);
          }
          if (age < 0.0 || age > lasts) size = vThick = 0.0;
          float turn = own.y * 6.283 + age * (own.x - 0.5) * 0.7;
          vec2 turned = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
          vFlat = position.xy;
          vOwn = vec3(own.xy * 40.0, clod);
          vec4 seen = modelViewMatrix * vec4(at, 1.0);
          seen.xy += turned * size;
          vStage = (toStage * seen).xyz;
          vAway = -seen.z;
          gl_Position = projectionMatrix * seen;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vFlat;
        varying vec3 vStage;
        varying vec3 vOwn;
        varying float vThick;
        varying float vAway;
        #include <logdepthbuf_pars_fragment>
        ${AIR}
        void main() {
          #include <logdepthbuf_fragment>
          float off = length(vFlat);
          vec3 ground = vec3(${colour.map((part) => part.toFixed(3)).join(', ')});
          vec3 lit = sunlight * 0.5 + zenith * 0.9 + horizon * 0.35;
          if (vOwn.z > 0.5) {
            if (off > 0.75 + grainAt(vec3(vFlat * 0.4 + vOwn.xy, 0.5)).x * 0.6) discard;
            ${drops ? '// A drop shows the sky upside down, and the Sun in one spot.\n            gl_FragColor = vec4(developed(throughAir(mix(horizon, zenith, 0.5 - 0.5 * vFlat.y) * 0.8 + sunlight * smoothstep(0.5, 0.1, length(vFlat - vec2(0.3, 0.35))), vStage)), vThick * (0.35 + 0.55 * off));\n            return;' : ''}
            float up = 0.45 + 0.55 * vFlat.y;
            gl_FragColor = vec4(developed(throughAir(ground * 0.42 * lit * (0.5 + 0.7 * up), vStage)), vThick);
            return;
          }
          vec4 curls = grainAt(vec3(vFlat * 0.2 + vOwn.xy, vOwn.y));
          vec4 wisps = grainAt(vec3(vFlat * 0.62 + vOwn.yx, vOwn.x));
          float thick = smoothstep(1.0, 0.15, off + 0.42 * curls.x + 0.24 * wisps.x) * vThick;
          // Light that goes through dust makes its edges shine against the Sun.
          float towards = max(dot(normalize(vStage - eye), sunWay), 0.0);
          vec3 light = ground * (lit * (0.85 + 0.35 * curls.x) + sunlight * 1.3 * pow(towards, 5.0) * (1.0 - 0.5 * thick));
          gl_FragColor = vec4(developed(throughAir(light, vStage)), 0.52 * thick * smoothstep(0.4, 2.2, vAway));
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new Mesh(shape, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** `now` in seconds since the step began. */
  update(now: number): void {
    this.now.value = now;
  }
}
