import { BackSide, LinearFilter, Mesh, RepeatWrapping, ShaderMaterial, SphereGeometry, Texture, TextureLoader } from 'three';

/** Megaparsecs to where the oldest light set out from, when the universe became clear. Planck 2018. */
export const OLDEST_LIGHT = 13884;

/**
 * The microwave background: a globe around the Sun with Planck's map of its
 * temperature on the inside, in made-up colours. Only the far side is drawn, so
 * from outside you look into it.
 */
export class Background {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  /** Whether the picture is still on its way. */
  busy = true;

  /** The picture covers the whole sky, as described in pipeline/background.py. */
  constructor(url: string, onChange: () => void) {
    const material = new ShaderMaterial({
      uniforms: { sky: { value: new Texture() }, shown: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vPlace;
        void main() {
          vPlace = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D sky;
        uniform float shown;
        varying vec3 vPlace;
        void main() {
          vec3 place = normalize(vPlace);
          float heat = texture2D(sky, vec2(atan(place.y, place.x) / ${(2 * Math.PI).toFixed(8)}, asin(place.z) / ${Math.PI.toFixed(8)} + 0.5)).r * 2.0 - 1.0;
          vec3 middle = vec3(0.004, 0.0045, 0.008);
          vec3 color = heat < 0.0 ? mix(middle, vec3(0.002, 0.014, 0.06), -heat) : mix(middle, vec3(0.07, 0.024, 0.006), heat);
          gl_FragColor = vec4(color * shown, 1.0);
        }`,
      side: BackSide,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new Mesh(new SphereGeometry(OLDEST_LIGHT, 128, 64), material);
    this.mesh.renderOrder = -1;
    // Everything seen from inside it is inside it.
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    const done = () => {
      this.busy = false;
      onChange();
    };
    material.uniforms.sky!.value = new TextureLoader().load(
      url,
      (texture) => {
        texture.wrapS = RepeatWrapping;
        texture.minFilter = LinearFilter;
        texture.generateMipmaps = false;
        this.mesh.visible = true;
        done();
      },
      undefined,
      () => {
        console.warn('No microwave background');
        done();
      },
    );
  }

  /** How strongly it shows, from 0 to 1. */
  set shown(value: number) {
    this.mesh.material.uniforms.shown!.value = value;
    this.mesh.material.visible = value > 0;
  }
}
