import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, Quaternion, ShaderMaterial, Vector3, Vector4 } from 'three';
import { smoothstep, EQUATOR_RADIUS } from '@universe/engine';
import { NOISE, turnOver } from './starBall';

const DEGREE = Math.PI / 180;
/** Where the axis of Earth's magnetic field comes out in the north. */
const POLE = { latitude: 80.7, longitude: -72.7 };
/** Curtains of light hang between these heights, in metres. */
const LOWEST = 1e5;
const HIGHEST = 3.2e5;
/** How far from the magnetic pole they hang, in degrees: nearer at noon, and farther at midnight. */
const NOON = 14;
const MIDNIGHT = 23;
/** Several hang behind each other, so many degrees apart. */
const CURTAINS = 5;
const APART = 0.9;
const STEPS = 640;
const ROWS = 4;
/** Seconds that their folds last. */
const FOLDS_LAST = 3600;
/** From the ground and low above it they are left out, because they only look right from afar. */
const FROM = 1.2e6;
const CLEAR = 3e6;

/** The light around both poles of the Earth, on its night side, where particles from the Sun hit the air. */
export class Aurora {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly toMagnetic: Quaternion;

  constructor() {
    const [latitude, longitude] = [POLE.latitude * DEGREE, POLE.longitude * DEGREE];
    const axis = new Vector3(Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude));
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), axis);
    this.toMagnetic = turn.clone().conjugate();
    this.mesh = new Mesh(
      curtains(),
      new ShaderMaterial({
        uniforms: { sun: { value: new Vector3() }, change: { value: new Vector4() }, strength: { value: 0 } },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.mesh.quaternion.copy(turn);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** `sun` points towards the Sun in Earth's own axes, `height` is that of the camera, and `age` how many seconds have gone by. */
  update(sun: Vector3, height: number, age: number): void {
    const { uniforms } = this.mesh.material;
    const strength = smoothstep((height - FROM) / (CLEAR - FROM));
    this.mesh.visible = strength > 0;
    uniforms.strength!.value = strength;
    uniforms.sun!.value.copy(sun).applyQuaternion(this.toMagnetic);
    turnOver((age / FOLDS_LAST) % 1e5, 11, uniforms.change!.value);
  }
}

/** Upright bands round both poles. How far from the pole each part belongs depends on where the Sun is, so that is added when drawing. */
function curtains(): BufferGeometry {
  const places: number[] = [];
  const index: number[] = [];
  for (const side of [1, -1]) {
    for (let curtain = 0; curtain < CURTAINS; curtain++) {
      const first = places.length / 4;
      for (let i = 0; i <= STEPS; i++) for (let row = 0; row < ROWS; row++) places.push((i / STEPS) * 2 * Math.PI, row / (ROWS - 1), curtain - (CURTAINS - 1) / 2, side);
      for (let i = 0; i < STEPS; i++) {
        for (let row = 0; row < ROWS - 1; row++) {
          const at = first + i * ROWS + row;
          index.push(at, at + 1, at + ROWS, at + ROWS, at + 1, at + ROWS + 1);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array((places.length / 4) * 3), 3));
  geometry.setAttribute('place', new BufferAttribute(new Float32Array(places), 4));
  geometry.setIndex(index);
  return geometry;
}

const VERTEX = /* glsl */ `
  uniform vec3 sun;
  uniform vec4 change;
  /** Angle round the pole, share of the height, which curtain, and which pole. */
  attribute vec4 place;
  varying vec4 vPlace;
  varying float vNight;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  ${NOISE}
  float folds(vec2 about, float n) {
    vec3 p = vec3(about * 5.0, place.z * 0.7 + 9.0 * place.w + n);
    return noise(p) * 1.4 + 0.28 * noise(p * 3.3);
  }
  void main() {
    vec2 about = vec2(cos(place.x), sin(place.x));
    float midnight = 0.5 - 0.5 * dot(about, normalize(sun.xy + vec2(1e-5, 0.0)));
    float away = mix(${NOON.toFixed(1)}, ${MIDNIGHT.toFixed(1)}, midnight) + ${APART.toFixed(2)} * place.z;
    away += 1.6 * (folds(about, change.x) * change.z + folds(about, change.y) * change.w);
    away *= ${DEGREE.toFixed(8)};
    vec3 up = vec3(sin(away) * about, cos(away) * place.w);
    vPlace = vec4(about * 1.0, place.y, place.z + 9.0 * place.w);
    vNight = (1.0 - smoothstep(-0.22, 0.02, dot(up, sun)));
    vec3 at = up * (${EQUATOR_RADIUS.toFixed(1)} + mix(${LOWEST.toFixed(1)}, ${HIGHEST.toFixed(1)}, place.y));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const FRAGMENT = /* glsl */ `
  uniform vec4 change;
  uniform float strength;
  varying vec4 vPlace;
  varying float vNight;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${NOISE}
  float glow(float n) {
    vec3 p = vec3(vPlace.xy * 3.0, vPlace.w + n);
    return smoothstep(-0.12, 0.4, noise(p)) * (0.75 + 0.8 * noise(vec3(vPlace.xy * 60.0, vPlace.w + n)));
  }
  void main() {
    #include <logdepthbuf_fragment>
    float bright = glow(change.x) * change.z + glow(change.y) * change.w;
    float height = vPlace.z;
    // Oxygen glows green low down, and red where the air is thinner.
    vec3 light = mix(vec3(0.08, 1.0, 0.36), vec3(0.75, 0.1, 0.18), smoothstep(0.25, 0.75, height));
    float fade = smoothstep(0.0, 0.08, height) * pow(1.0 - height, 1.6);
    gl_FragColor = vec4(light * max(bright, 0.0) * fade * vNight * strength * 0.42, 1.0);
  }`;
