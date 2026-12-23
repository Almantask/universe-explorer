import { AmbientLight, BackSide, Color, CustomBlending, FogExp2, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { smoothstep, type ViewState } from '@universe/engine';

const HORIZON = new Color(0.56, 0.71, 0.86);
const ZENITH = new Color(0.09, 0.23, 0.58);
/** The air thins out by a factor of e over this height, in metres. */
const AIR_HEIGHT = 8500;
/** Below this many metres the daytime sky hides everything behind it. Above, it slowly clears. */
const OPAQUE_BELOW = 30_000;
/** Haze close to the ground: half of what is 70 km away shows through. */
const HAZE = 1.2e-5;

/**
 * Daylight near the ground: a blue sky that fades to black with height, haze in
 * the distance, and a sun that is always up, wherever on Earth you land, unless
 * daylight is switched off. From space, day and night are where they should be.
 */
export class Sky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  /** Light from the sky, which reaches walls the sun does not. */
  readonly glow = new AmbientLight(0xffffff, 0);
  readonly fog = new FogExp2(HORIZON.getHex(), 0);
  /** Whether it is always day near the ground. If not, the air is clear and dark, and the stars are out. */
  daylight = true;

  constructor() {
    this.fog.color.copy(HORIZON);
    this.mesh = new Mesh(new SphereGeometry(1000, 32, 24), skyMaterial());
    this.mesh.frustumCulled = false;
    // Behind everything in its layer.
    this.mesh.renderOrder = -1;
  }

  /** Whether nothing beyond the air can be seen from this many metres up. */
  hidesStars(height: number): boolean {
    return this.daylight && height < OPAQUE_BELOW;
  }

  update({ local, scene, sun }: ViewState, up: Vector3, height: number): void {
    const air = Math.exp(-Math.max(0, height) / AIR_HEIGHT);
    this.mesh.visible = this.daylight && height < 150_000;
    this.mesh.position.copy(local.position);
    this.mesh.material.uniforms.up!.value.copy(up);
    this.mesh.material.uniforms.air!.value = air;
    this.mesh.material.uniforms.glare!.value = 1 - smoothstep((height - OPAQUE_BELOW) / 90_000);
    this.fog.density = this.daylight ? HAZE * air : 0;
    scene.fog = this.fog;

    const near = 1 - smoothstep((Math.log10(Math.max(1, height)) - 4.7) / 1.3);
    // By day these together show level ground exactly as bright as it is in the photo. By night it is a dim outline.
    const [direct, around] = this.daylight ? [2, 1.29] : [0.1, 0];
    sun.intensity = 3 + (direct - 3) * near;
    this.glow.intensity = around * near;
    if (near === 0) return;
    const toView = local.orientation.clone().conjugate();
    const east = new Vector3(-up.y, up.x, 0).normalize();
    const north = new Vector3().crossVectors(up, east);
    const day = up.clone().multiplyScalar(0.75).addScaledVector(east, 0.45).addScaledVector(north, -0.5);
    sun.position.lerp(day.normalize().applyQuaternion(toView), near).normalize();
  }
}

function skyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { up: { value: new Vector3(0, 0, 1) }, air: { value: 1 }, glare: { value: 1 }, horizon: { value: HORIZON }, zenith: { value: ZENITH } },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 up;
      uniform vec3 horizon;
      uniform vec3 zenith;
      uniform float air;
      uniform float glare;
      varying vec3 vDirection;
      void main() {
        float rise = max(dot(normalize(vDirection), up), 0.0);
        // Looking towards the horizon goes through far more air than looking up.
        float alpha = 1.0 - exp(-3.5 * air / (rise + 0.09));
        // By day the eye cannot see stars, even where the thin air leaves the sky nearly black.
        // High up, even the horizon is a deep blue.
        float depth = max(1.0 - exp(-3.2 * rise), 1.0 - pow(air, 0.35));
        gl_FragColor = vec4(mix(horizon, zenith, depth) * alpha, max(alpha, glare));
      }`,
    side: BackSide,
    depthTest: false,
    depthWrite: false,
    // Blended, yet drawn before the ground rather than after it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
}
