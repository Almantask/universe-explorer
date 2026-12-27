import { AddEquation, BackSide, Color, CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, Quaternion, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

/** How far such a disc is thick: at the star, as a share of its radius, and how much faster than its width that grows. */
const THICK = 0.04;
const FLARES = 1.15;
/** How much light it stops where it begins, and how fast that fades outwards. */
const DENSE = 4;
const THINS = 3.2;

/**
 * The disc of gas around a star that turns so fast that it throws some off. It glows by itself, mostly in the red
 * light of hydrogen, and dims what is behind it. Telescopes together have seen such discs around Tianguan and others.
 */
export class StarDisc {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly turned: Quaternion;

  /** `reach` is in radii of the star, and `flat` how far its poles are from its middle. The group it is in has a scale of one radius. */
  constructor(axis: Vector3, color: Color, reach: number, flat: number, seed: number) {
    this.turned = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), axis);
    this.mesh = new Mesh(
      new SphereGeometry(1.02 * reach, 32, 16),
      new ShaderMaterial({
        uniforms: { color: { value: color }, camera: { value: new Vector3() }, reach: { value: reach }, flatness: { value: flat }, seed: { value: seed } },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        // Seen from inside too, and always drawn after the star, which it can be in front of.
        side: BackSide,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
    );
    this.mesh.quaternion.copy(this.turned);
    this.mesh.renderOrder = 2;
  }

  /** `camera` is where the camera is, in radii of the star. */
  update(camera: Vector3): void {
    this.mesh.material.uniforms.camera!.value.copy(camera).applyQuaternion(this.turned.clone().conjugate());
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const VERTEX = /* glsl */ `
  varying vec3 vAt;
  void main() {
    vAt = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform vec3 camera;
  uniform float reach;
  uniform float flatness;
  uniform float seed;
  varying vec3 vAt;
  /** From where to where a line goes through a ball around the middle. */
  vec2 through(vec3 from, vec3 way, float radius) {
    float along = dot(from, way);
    float inside = along * along - dot(from, from) + radius * radius;
    return inside < 0.0 ? vec2(1e9, -1e9) : vec2(-along - sqrt(inside), -along + sqrt(inside));
  }
  void main() {
    vec3 way = normalize(vAt - camera);
    vec2 path = through(camera, way, reach);
    // Only where the gas is thick enough to matter.
    float high = 2.4 * ${THICK} * pow(reach, ${FLARES});
    vec2 layer = (vec2(-high, high) - camera.z) / (abs(way.z) < 1e-5 ? 1e-5 : way.z);
    path = vec2(max(max(path.x, 0.0), min(layer.x, layer.y)), min(path.y, max(layer.x, layer.y)));
    // The star hides what is behind it. Stretched until it is round, straight lines stay straight.
    vec3 round = vec3(1.0, 1.0, 1.0 / flatness);
    float longer = length(way * round);
    vec2 star = through(camera * round, way * round / longer, 1.0) / longer;
    if (star.x < star.y && star.y > 0.0) path.y = min(path.y, max(star.x, 0.0));
    if (path.y <= path.x) discard;
    // Straight through the disc, the gas hardly differs on the way, and a few steps do.
    int steps = clamp(3 + int(2.0 * (path.y - path.x) * length(way.xy)), 3, STEPS);
    float step = (path.y - path.x) / float(steps);
    // Starting anywhere within a step hides where the steps are.
    float at = path.x + step * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    vec3 light = vec3(0.0);
    float left = 1.0;
    float steep = max(abs(way.z), 1e-3);
    for (int i = 0; i < steps; i++) {
      vec3 p = camera + way * (at + step * float(i));
      float away = max(length(p.xy), 1.0);
      float far = log2(away);
      float thick = ${THICK} * exp2(${FLARES} * far);
      // There is more gas on one side, wound up into an arm, as in the disc of Tianguan.
      float turn = ${(2.6 * Math.LN2).toFixed(4)} * far + seed;
      float arm = 1.0 + 0.45 * (p.x * cos(turn) - p.y * sin(turn)) / away;
      // The gas thins out up and down like a bell. How much of it is in this step is worked out, not sampled, so few steps are enough.
      vec2 ends = (abs(p.z) + vec2(-0.5, 0.5) * step * steep) / thick;
      vec2 below = tanh(0.86 * ends);
      float bell = 1.2533 * thick * (below.y - below.x) / (step * steep);
      float gas = ${DENSE.toFixed(1)} * arm * exp2(-${THINS} * far) * bell * smoothstep(reach, 0.55 * reach, away) * smoothstep(0.97, 1.06, away);
      float stopped = 1.0 - exp(-gas * step);
      // Close to the star it is hot and nearly white, and farther out hydrogen glows red.
      vec3 glow = mix(0.95 * color, vec3(1.0, 0.26, 0.34), smoothstep(1.0, 0.45 * reach, away)) * (0.4 + 0.6 / away);
      light += left * stopped * glow;
      left *= 1.0 - stopped;
    }
    gl_FragColor = vec4(light, 1.0 - left);
  }`.replaceAll('STEPS', '9');
