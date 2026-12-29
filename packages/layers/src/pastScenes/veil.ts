import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Matrix4, type Data3DTexture } from 'three';
import type { ViewState } from '@universe/engine';
import { GRAIN } from '../grainTexture';
import type { Weather } from './air';

/** Metres from a close-up between which clouds close in on the way down. Each close-up has its own height at which they open again. */
export const CLOSES = [1.5e6, 5e5] as const;
export type Opens = readonly [from: number, to: number];

const between = (from: number, to: number, value: number) => {
  const share = Math.min(1, Math.max(0, Math.log(value / from) / Math.log(to / from)));
  return share * share * (3 - 2 * share);
};

/** From 0 to 1, how much of the view clouds cover at a distance from a close-up. */
export const covered = (metres: number, opens: Opens): number => Math.min(between(...CLOSES, metres), 1 - between(...opens, metres));

/**
 * Clouds that the view falls through on its way from the globe down to the ground. The globe above and the ground below
 * have nothing in common, so in between there is nothing else to see. They follow from how far away the ground is, and
 * from nothing else.
 */
export class Veil {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(grains: Data3DTexture) {
    const material = new ShaderMaterial({
      uniforms: { grains: { value: grains }, toStage: { value: new Matrix4() }, sunWay: { value: new Vector3(0, 0, 1) }, bright: { value: new Color(1, 1, 1) }, dark: { value: new Color(0.5, 0.5, 0.5) }, cover: { value: 0 }, fall: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vLook;
        void main() {
          vLook = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0);
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform mat4 toStage;
        uniform vec3 sunWay, bright, dark;
        uniform float cover, fall;
        varying vec3 vLook;
        ${GRAIN}
        /** Clouds that get ever larger as one falls, and ever finer ones come after them. */
        float puffs(vec2 at) {
          float sum = 0.0, all = 0.0;
          float first = ceil(fall);
          for (float i = 0.0; i < 6.0; i++) {
            float layer = first + i;
            float size = layer - fall;
            float much = smoothstep(0.0, 1.2, size) * exp(-0.62 * size);
            sum += much * grainAt(vec3(at * exp2(size) * 0.13 + fract(layer * vec2(0.37, 0.71)), fract(layer * 0.613))).x;
            all += much;
          }
          return sum / all;
        }
        void main() {
          vec3 way = normalize(mat3(toStage) * vLook);
          vec2 at = way.xy / (abs(way.z) + 0.3);
          float d = puffs(at);
          float towards = puffs(at + 0.16 * sunWay.xy);
          float open = 1.0 - cover;
          float thick = smoothstep(0.0, 0.42, d * 1.1 + 0.5 - 1.5 * open + 0.42 * step(1.0, cover));
          if (cover >= 1.0) thick = 1.0;
          float lit = clamp(0.62 + 0.55 * d - 0.95 * towards, 0.0, 1.0);
          vec3 shown = mix(dark, bright, lit);
          shown += bright * 0.3 * pow(max(0.0, dot(way, sunWay)), 6.0);
          gl_FragColor = vec4(shown, thick);
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000;
  }

  /** `there` is how much of what is below has been made, from 0 to 1. Until then, the clouds stay. */
  update({ local }: ViewState, metres: number, opens: Opens, weather: Weather | null, there: number): void {
    const { mesh } = this;
    const { uniforms } = mesh.material;
    const cover = Math.max(covered(metres, opens), metres < CLOSES[1] ? 1 - there : 0);
    mesh.visible = cover > 0;
    if (!mesh.visible) return;
    uniforms.cover!.value = cover;
    // Twice as near is one more.
    uniforms.fall!.value = -Math.log2(metres) * 0.8 + 40;
    uniforms.toStage!.value.compose(local.position, local.orientation, ONE);
    const { sun, horizon, sunlight, exposure, smoky = 0 }: Pick<Weather, 'sun' | 'horizon' | 'sunlight' | 'exposure' | 'smoky'> = weather ?? PLAIN;
    uniforms.sunWay!.value.set(...sun).normalize();
    // White from above, and the colour of the air below them on the way out.
    const low = 1 - between(Math.max(2e4, opens[0]), 6e5, metres);
    const haze = (much: number) => horizon.clone().add(sunlight.clone().multiplyScalar(0.12)).multiplyScalar(exposure * much);
    uniforms.bright!.value.setRGB(0.86, 0.88, 0.9).lerp(SMOKE.bright, smoky).lerp(asShown(haze(1.15 - 0.6 * smoky)), low);
    uniforms.dark!.value.setRGB(0.42, 0.47, 0.54).lerp(SMOKE.dark, smoky).lerp(asShown(haze(0.55 - 0.35 * smoky)), low);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const ONE = new Vector3(1, 1, 1);
/** Clouds of dust and soot, as they look from above. */
const SMOKE = { bright: new Color(0.37, 0.31, 0.26), dark: new Color(0.13, 0.105, 0.09) } as const;
/** For as long as nobody knows what is below. */
const PLAIN = { sun: [-0.5, 0.2, 0.6], horizon: new Color(0.8, 0.85, 0.9), sunlight: new Color(2, 2, 2), exposure: 0.62 } as const;
/** The same curve as in the air of a stage. */
const film = (light: number) => Math.min(1, (light * (2.51 * light + 0.03)) / (light * (2.43 * light + 0.59) + 0.14));
const asShown = (light: Color): Color => light.setRGB(film(light.r), film(light.g), film(light.b));
