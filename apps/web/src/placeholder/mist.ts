import { HalfFloatType, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type IUniform } from 'three';
import type { LayeredRenderer } from '@universe/engine';

/** Something without edges looks the same if it is worked out for fewer points: for so many on each pixel of the page, along each side. */
const POINTS_PER_PIXEL = 0.55;

/**
 * Something that glows and has no edges, worked out for each line of sight. That takes long, so it is done for a small picture,
 * which is then stretched over the whole view.
 */
export class Mist {
  /** Lies over the whole view, wherever it is put. */
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  protected readonly uniforms: Record<string, IUniform>;
  private readonly target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();

  /** `look` is a function in GLSL, `vec4 look(vec3 ray)`: the light that comes from there, and how much of what is behind is hidden. `eye` is where the camera is. */
  constructor(uniforms: Record<string, IUniform>, look: string) {
    this.uniforms = { ...uniforms, eye: { value: new Vector3() }, turn: { value: new Quaternion() }, wide: { value: new Vector2(1, 1) } };
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = position.xy;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 eye;
        uniform vec4 turn;
        uniform vec2 wide;
        varying vec2 vAt;
        // Each point starts a little further on than the one beside it, so that no layers can be seen.
        float shift() {
          return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        }
        ${look}
        void main() {
          vec3 ray = normalize(vec3(vAt * wide, -1.0));
          gl_FragColor = look(ray + 2.0 * cross(turn.xyz, cross(turn.xyz, ray) + turn.w * ray));
        }`,
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    const page = new PlaneGeometry(2, 2);
    const drawn = new Mesh(page, material);
    drawn.frustumCulled = false;
    this.scene.add(drawn);
    this.mesh = new Mesh(
      page,
      new ShaderMaterial({
        uniforms: { picture: { value: this.target.texture }, opacity: { value: 1 } },
        vertexShader: /* glsl */ `
          varying vec2 vAt;
          void main() {
            vAt = 0.5 + 0.5 * position.xy;
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D picture;
          uniform float opacity;
          varying vec2 vAt;
          void main() {
            gl_FragColor = texture2D(picture, vAt) * opacity;
          }`,
        transparent: true,
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
  }

  /** Call before drawing the view. `eye` is where the camera is, and `turn` how it is turned, both in the axes of the mist. */
  protected draw({ gl, view }: LayeredRenderer, eye: Vector3, turn: Quaternion, opacity: number): void {
    const { uniforms, target, mesh } = this;
    const [width, height] = [view.width, view.height].map((pixels) => Math.max(1, Math.round(pixels * POINTS_PER_PIXEL))) as [number, number];
    if (target.width !== width || target.height !== height) target.setSize(width, height);
    const high = Math.tan(view.fovY / 2);
    uniforms.eye!.value.copy(eye);
    uniforms.turn!.value.copy(turn);
    uniforms.wide!.value.set((high * view.width) / view.height, high);
    mesh.material.uniforms.opacity!.value = opacity;
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.render(this.scene, this.camera);
    gl.setRenderTarget(before);
  }

  /** Prepares the program for it before it comes into view. */
  async prepare({ gl }: LayeredRenderer): Promise<void> {
    const before = gl.getRenderTarget();
    gl.setRenderTarget(this.target);
    const done = gl.compileAsync(this.scene, this.camera);
    gl.setRenderTarget(before);
    await done;
  }
}
