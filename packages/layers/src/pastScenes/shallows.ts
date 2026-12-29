import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, FloatType, LinearFilter, Mesh, RGBAFormat, ShaderMaterial, Vector4, type IUniform } from 'three';
import { AIR, UNEVEN, type AirUniforms, type Painted } from './air';
import { CLOUDED, type Land } from './land';

/** Something that has touched the water: where, and from which moment on rings run away from it, in seconds, and how strong they are. */
export interface Touch {
  at: readonly [x: number, y: number];
  when: number;
  much: number;
}
const RINGS = 20;

/** Shallow, clear water, through which one sees the ground and whatever swims there. Rings run over it from whatever touches it. */
export class Shallows {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly rings = { value: Array.from({ length: RINGS }, () => new Vector4()) };
  private readonly touches: readonly Touch[];

  constructor(air: AirUniforms, land: Land, touches: readonly Touch[], { rings, sectors, middle, far }: { rings: number; sectors: number; middle: readonly [number, number]; far: number }) {
    this.touches = [...touches].sort((a, b) => a.when - b.when);
    const [places, depths, faces] = [[] as number[], [] as number[], [] as number[]];
    const steep = 9.6;
    for (let ring = 0; ring <= rings; ring++) {
      const away = (far * (Math.exp((steep * ring) / rings) - 1)) / (Math.exp(steep) - 1);
      for (let sector = 0; sector < sectors; sector++) {
        const turn = (2 * Math.PI * sector) / sectors;
        const [x, y] = [middle[0] + away * Math.cos(turn), middle[1] + away * Math.sin(turn)];
        places.push(x, y, -(away ** 2) / 1.28e7);
        depths.push(-land.high(x, y));
        if (ring === rings) continue;
        const next = (sector + 1) % sectors;
        const [a, b, c, d] = [ring * sectors + sector, ring * sectors + next, (ring + 1) * sectors + sector, (ring + 1) * sectors + next];
        // Nothing where all of it is land.
        faces.push(a, c, d, a, d, b);
      }
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
    shape.setAttribute('depth', new BufferAttribute(new Float32Array(depths), 1));
    shape.setIndex(faces.filter((_, i) => { const first = i - (i % 3); return [0, 1, 2].some((k) => depths[faces[first + k]!]! > -0.05); }));
    const material = new ShaderMaterial({
      uniforms: { ...(air as Record<string, IUniform>), rings: this.rings },
      vertexShader: /* glsl */ `
        attribute float depth;
        varying vec3 vStage;
        varying float vDepth;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          vStage = position;
          vDepth = depth;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vStage;
        varying float vDepth;
        uniform vec4 rings[${RINGS}];
        #include <logdepthbuf_pars_fragment>
        ${AIR}
        ${CLOUDED}
        void main() {
          #include <logdepthbuf_fragment>
          vec3 gap = vStage - eye;
          float away = length(gap);
          vec3 way = gap / away;
          vec2 at = vStage.xy;
          vec4 swell = grainAt(vec3(at * 0.05 + breeze * vec2(0.004, 0.002), breeze * 0.012));
          vec4 ripples = grainAt(vec3(at * 0.27 - breeze * vec2(0.012, 0.009), breeze * 0.035));
          vec4 fine = grainAt(vec3(at * 1.1 + breeze * vec2(0.02, -0.016), breeze * 0.07));
          float calm = smoothstep(-0.35, 0.3, swell.x + 0.1);
          vec2 lean = swell.yz * 0.0022 + (ripples.yz * 0.0042 * exp(-away / 60.0) + fine.yz * 0.0036 * exp(-away / 9.0)) * mix(0.25, 1.0, calm);
          for (int i = 0; i < ${RINGS}; i++) {
            vec4 ring = rings[i];
            if (ring.w <= 0.0) continue;
            vec2 off = at - ring.xy;
            float far = length(off) + 1e-4;
            float front = far - 0.42 * ring.z;
            float wave = exp(-front * front * 26.0 / (1.0 + 0.9 * ring.z)) * cos(front * 34.0 / (1.0 + 0.25 * ring.z));
            lean += off / far * wave * ring.w * exp(-0.62 * ring.z) / (1.0 + 1.3 * far);
          }
          vec3 normal = normalize(vec3(-lean, 1.0));
          vec3 back = reflect(way, normal);
          back.z = abs(back.z);
          vec3 shown = cloudedSky(back, 0.0);
          float shore = 0.032 + 0.04 * grainAt(vec3(atan(back.y, back.x) * 1.1, 0.2, 0.4)).x + 0.03 * grainAt(vec3(atan(back.y, back.x) * 4.7, 0.7, 0.1)).x;
          shown = mix(throughAir(vec3(0.02, 0.026, 0.012), vStage + back * 260.0), shown, smoothstep(shore - 0.02, shore + 0.02, back.z));
          float bounce = 0.02 + 0.98 * pow(1.0 - max(dot(-way, normal), 0.0), 5.0);
          // It is a little brown, so that the ground is lost where it is deep.
          float murk = 1.0 - exp(-1.5 * max(vDepth, 0.0) / max(0.25, -way.z));
          vec3 silt = vec3(0.066, 0.056, 0.028) * (sunlight * sunWay.z + zenith) * 0.55;
          vec3 light = shown * bounce + silt * murk * (1.0 - bounce);
          light += sunlight * 5.0 * bounce * pow(max(dot(back, sunWay), 0.0), 900.0);
          float thick = 1.0 - (1.0 - bounce) * (1.0 - murk);
          float edge = smoothstep(-0.004, 0.012, vDepth);
          gl_FragColor = vec4(developed(throughAir(light / max(thick, 1e-3), vStage)), thick * edge);
        }`,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
    this.mesh = new Mesh(shape, material);
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
  }

  /** Has the rings be where they are after so many seconds. */
  update(seconds: number): void {
    let i = 0;
    for (let k = this.touches.length - 1; k >= 0 && i < RINGS; k--) {
      const { at, when, much } = this.touches[k]!;
      const age = seconds - when;
      if (age < 0) continue;
      if (age > 9) break;
      this.rings.value[i++]!.set(at[0], at[1], age, much * Math.min(1, 5 * age));
    }
    for (; i < RINGS; i++) this.rings.value[i]!.set(0, 0, 0, 0);
  }
}

/** What an animal has pressed into the mud: how deep it is and since when, seen from above. */
export interface Trail {
  /** West and south edge, and how many metres it is wide. */
  from: readonly [number, number];
  wide: number;
  /** The place a share of the way along, and from which share on it is there. */
  dents: readonly { at: readonly [number, number]; turn: number; long: number; wide: number; deep: number; on: number; rays?: boolean }[];
}

/** Paints a trail: how deep, and from when. */
export function trailSheet({ from, wide, dents }: Trail, size: number): DataTexture {
  const data = new Float32Array(4 * size * size);
  for (let i = 0; i < size * size; i++) data[4 * i + 1] = 9;
  const pixel = wide / size;
  for (const { at, turn, long, wide: across, deep, on, rays } of dents) {
    const reach = 1.5 * Math.max(long, across);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [i0, i1, j0, j1] = [(at[0] - reach - from[0]) / pixel, (at[0] + reach - from[0]) / pixel, (at[1] - reach - from[1]) / pixel, (at[1] + reach - from[1]) / pixel].map(Math.round) as [number, number, number, number];
    for (let j = Math.max(1, j0); j <= Math.min(size - 2, j1); j++) {
      for (let i = Math.max(1, i0); i <= Math.min(size - 2, i1); i++) {
        const [dx, dy] = [from[0] + (i + 0.5) * pixel - at[0], from[1] + (j + 0.5) * pixel - at[1]];
        const [u, v] = [(c * dx + s * dy) / long, (-s * dx + c * dy) / across];
        const off = Math.hypot(u, v);
        // A hollow with a low wall around it.
        let high = off < 1 ? -deep * (1 - off ** 4) : 0.45 * deep * Math.exp(-(((off - 1.1) / 0.16) ** 2));
        if (rays && off < 1) high *= 0.65 + 0.35 * Math.cos(13 * Math.atan2(v, u + 0.6));
        const k = 4 * (j * size + i);
        if (Math.abs(high) < 1e-4) continue;
        if (high < 0) {
          if (high < data[k]!) data[k] = high;
          data[k + 1] = Math.min(data[k + 1]!, on);
        } else if (data[k]! >= 0) {
          data[k] = Math.max(data[k]!, high);
          data[k + 1] = Math.min(data[k + 1]!, on);
        }
      }
    }
  }
  const high = (i: number, j: number) => data[4 * (Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i)))]!;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = 4 * (j * size + i);
      data[k + 2] = (high(i + 1, j) - high(i - 1, j)) / (2 * pixel);
      data[k + 3] = (high(i, j + 1) - high(i, j - 1)) / (2 * pixel);
    }
  }
  const sheet = new DataTexture(data, size, size, RGBAFormat, FloatType);
  Object.assign(sheet, { magFilter: LinearFilter, minFilter: LinearFilter, needsUpdate: true });
  return sheet;
}

/** Wet mud with ripples in it, that shines near the water and cracks farther up. A trail in it appears bit by bit. */
export function mud(sheet: DataTexture, { from, wide }: Pick<Trail, 'from' | 'wide'>, on: IUniform<number>): Painted {
  return {
    shared: 'varying vec2 vLook;',
    uniforms: { trailSheet: { value: sheet }, trailOn: on },
    vertexTop: 'attribute vec2 look;',
    bend: 'vLook = look;',
    fragmentTop: `uniform sampler2D trailSheet; uniform float trailOn;${UNEVEN}`,
    colour: /* glsl */ `
      float away = length(vStage - eye);
      float near = exp(-away / 40.0);
      float close = exp(-away / 7.0);
      vec4 broad = grainAt(vStage * 0.021 + 0.3);
      vec4 clods = grainAt(vStage * 0.16);
      vec4 crumbs = grainAt(vStage * 1.1) * near;
      vec4 sand = grainAt(vStage * 6.3) * close;
      vec4 trail = texture2D(trailSheet, (vStage.xy - vec2(${from[0].toFixed(3)}, ${from[1].toFixed(3)})) / ${wide.toFixed(3)});
      trail *= smoothstep(trail.y, trail.y + 0.004, trailOn) * step(abs(vStage.x - ${(from[0] + wide / 2).toFixed(3)}), ${(wide / 2 - 0.02).toFixed(3)}) * step(abs(vStage.y - ${(from[1] + wide / 2).toFixed(3)}), ${(wide / 2 - 0.02).toFixed(3)});
      // Small waves have left ripples in it.
      float wavy = vStage.y * 52.0 + 5.0 * grainAt(vec3(vStage.xy * 0.13, 0.4)).x + 2.2 * grainAt(vec3(vStage.xy * 0.6, 0.9)).x;
      float rippled = smoothstep(0.42, 0.12, vStage.z + 0.1 * clods.x) * smoothstep(-0.3, 0.15, grainAt(vec3(vStage.xy * 0.09, 2.2)).x + 0.1) * exp(-away / 14.0) * (1.0 - min(1.0, 60.0 * abs(trail.x)));
      float covered = clamp(vLook.x * 1.3 + 0.5 * broad.x + 0.35 * clods.x - 0.12 + 0.6 * smoothstep(40.0, 200.0, away), 0.0, 1.0);
      float damp = 1.0 - smoothstep(0.05, 0.5, vStage.z + 0.16 * broad.x + 0.1 * clods.x);
      damp = max(damp, min(1.0, 45.0 * max(0.0, -trail.x)) * 0.85);
      vec3 silt = mix(vec3(0.24, 0.165, 0.1), vec3(0.32, 0.235, 0.15), 0.5 + 0.8 * broad.x + 0.4 * clods.x);
      silt *= 1.0 + 0.4 * crumbs.x + 0.22 * sand.x + 0.1 * rippled * sin(wavy);
      vec3 litter = mix(vec3(0.07, 0.046, 0.026), vec3(0.15, 0.088, 0.044), clamp(0.5 + crumbs.x + 0.8 * sand.x, 0.0, 1.0));
      vec3 moss = mix(vec3(0.034, 0.058, 0.016), vec3(0.085, 0.125, 0.034), clamp(0.5 + 0.9 * clods.x + 0.7 * crumbs.x, 0.0, 1.0));
      vec3 floorOf = mix(litter, moss, smoothstep(-0.25, 0.35, clods.x + 0.6 * crumbs.x + 0.5 * broad.x));
      diffuseColor.rgb = mix(silt, floorOf, smoothstep(0.25, 0.75, covered));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.026, 0.038, 0.015) * (1.0 + 0.7 * clods.x), smoothstep(90.0, 700.0, away) * smoothstep(0.3, 1.2, vStage.z));
      diffuseColor.rgb *= mix(1.0, 0.36, damp);
      // Below the water, light gathers in bright lines, and slime has settled.
      if (vStage.z < 0.0) {
        float under = smoothstep(0.0, -0.05, vStage.z);
        vec2 net = vStage.xy * 0.62 + 0.012 * grainAt(vec3(vStage.xy * 0.4, breeze * 0.05)).yz;
        float lines = exp(-11.0 * abs(grainAt(vec3(net, 0.3 + breeze * 0.045)).x)) + exp(-11.0 * abs(grainAt(vec3(net * 1.31 + 0.4, 0.8 - breeze * 0.052)).x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.062, 0.022), 0.5 * under * smoothstep(-0.2, 0.3, clods.x));
        diffuseColor.rgb *= 1.0 + 0.25 * under + 1.5 * lines * smoothstep(0.0, -0.1, vStage.z) * exp(-away / 25.0);
      }`,
    rough: 'roughnessFactor = mix(1.0, 0.5 - 0.22 * smoothstep(0.1, -0.3, clods.x), damp * step(0.0, vStage.z));',
    normal: /* glsl */ `
      normal = uneven(normal, vec3(trail.zw, 0.0) * 0.9 + vec3(0.0, 0.22 * rippled * cos(wavy), 0.0) + broad.yzw * 0.006 + clods.yzw * 0.012 + crumbs.yzw * mix(0.02, 0.007, damp) + sand.yzw * mix(0.02, 0.006, damp));`,
  };
}
