import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Group, Mesh, Points, ShaderMaterial, SphereGeometry, type IUniform } from 'three';
import { AIR, type AirUniforms } from './air';
import { chance } from './chance';

/** Which way the Milky Way's pole points on this stage, and its middle. */
const [POLE, MIDDLE] = [[0.768, -0.538, 0.349], [0.28, 0.773, 0.569]] as const;
const vec = (parts: readonly number[]) => `vec3(${parts.map((part) => part.toFixed(4)).join(', ')})`;

/** The sky of a night without any other light: thousands of stars, and the Milky Way. It goes along with whoever looks. */
export class Stars {
  readonly group = new Group();
  private readonly night = { value: 0 };

  constructor(air: AirUniforms, count: number) {
    const random = chance(300);
    const [places, own] = [new Float32Array(3 * count), new Float32Array(2 * count)];
    for (let i = 0; i < count; i++) {
      const [turn, up] = [6.2832 * random(), 2 * random() - 1];
      const flat = Math.sqrt(1 - up * up);
      let at = [flat * Math.cos(turn), flat * Math.sin(turn), up];
      // More of them near the Milky Way.
      if (random() < 0.45) {
        const off = at[0]! * POLE[0] + at[1]! * POLE[1] + at[2]! * POLE[2];
        at = at.map((value, k) => value - 0.78 * off * POLE[k]!);
      }
      const long = Math.hypot(...at);
      places.set(at.map((value) => (9 * value) / long), 3 * i);
      // Few are bright.
      own.set([Math.min(7, 0.3 * random() ** -0.66), random()], 2 * i);
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(places, 3));
    shape.setAttribute('own', new BufferAttribute(own, 2));
    const uniforms = { ...(air as Record<string, IUniform>), night: this.night };
    const plain = { depthTest: false, depthWrite: false, blending: AdditiveBlending } as const;
    const stars = new Points(
      shape,
      new ShaderMaterial({
        ...plain,
        uniforms,
        vertexShader: /* glsl */ `
          attribute vec2 own;
          uniform float night;
          uniform float breeze;
          uniform vec2 screen;
          varying vec3 vGlow;
          void main() {
            float up = position.z / 9.0;
            // Near the horizon the air swallows most of them, and makes the rest twinkle.
            float air = smoothstep(0.0, 0.35, up);
            float twinkle = 1.0 + mix(0.45, 0.12, air) * sin(breeze * (3.0 + 5.0 * own.y) + 60.0 * own.y);
            float bright = own.x * night * air * twinkle;
            vec3 hue = mix(mix(vec3(1.0, 0.72, 0.5), vec3(1.0, 0.96, 0.9), smoothstep(0.05, 0.4, own.y)), vec3(0.68, 0.8, 1.0), smoothstep(0.6, 0.95, own.y));
            float wide = screen.y / 900.0 * (1.5 + 0.9 * sqrt(own.x));
            float drawn = max(1.6, wide);
            vGlow = hue * bright * (wide * wide) / (drawn * drawn);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = up > 0.0 ? drawn * 1.6 : 0.0;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vGlow;
          void main() {
            float off = 2.0 * length(gl_PointCoord - 0.5);
            gl_FragColor = vec4(vGlow * (exp(-5.0 * off * off) - 0.0067), 1.0);
          }`,
      }),
    );
    const band = new Mesh(
      new SphereGeometry(9.5, 32, 24),
      new ShaderMaterial({
        ...plain,
        uniforms,
        side: BackSide,
        vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          varying vec3 vWay;
          uniform float night;
          ${AIR}
          void main() {
            vec3 way = normalize(vWay);
            float off = dot(way, ${vec(POLE)});
            float towards = dot(way, ${vec(MIDDLE)});
            float cloudy = grainAt(way * 0.33).x + 0.6 * grainAt(way * 0.9 + 0.4).x + 0.35 * grainAt(way * 2.3).x;
            float dust = grainAt(way * 0.5 + 0.7).x + 0.7 * grainAt(way * 1.3 + 0.1).x + 0.4 * grainAt(way * 3.1).x;
            float wide = mix(0.13, 0.24, smoothstep(0.0, 1.0, towards));
            float grains = grainAt(way * 5.0).x + 0.8 * grainAt(way * 13.0).x;
            float band = exp(-pow(off / wide, 2.0)) * (0.4 + 0.9 * smoothstep(-0.2, 1.0, towards)) * (1.0 + 1.2 * cloudy) * (1.0 + 0.3 * grains);
            // Dark dust lies along its middle.
            float lane = exp(-pow((off + 0.05 * cloudy) / 0.05, 2.0)) * smoothstep(-0.6, 0.5, towards);
            band *= 1.0 - 0.8 * clamp(lane + 0.9 * smoothstep(0.05, 0.6, dust) * exp(-pow(off / 0.13, 2.0)), 0.0, 1.0);
            vec3 hue = mix(vec3(0.62, 0.74, 1.0), vec3(1.0, 0.86, 0.68), smoothstep(0.3, 1.0, towards) * exp(-pow(off / 0.14, 2.0)));
            gl_FragColor = vec4(hue * max(0.0, band) * 0.05 * night * smoothstep(0.0, 0.4, way.z), 1.0);
          }`,
      }),
    );
    band.renderOrder = -99;
    stars.renderOrder = -98;
    band.frustumCulled = stars.frustumCulled = false;
    this.group.add(band, stars);
  }

  /** From 0 to 1, how much of them one sees. */
  set much(night: number) {
    this.night.value = night;
    this.group.visible = night > 0.004;
  }
}
