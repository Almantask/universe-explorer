import { DataTexture, FloatType, HalfFloatType, Mesh, NearestFilter, NoBlending, OrthographicCamera, PlaneGeometry, RedFormat, RGBAFormat, Scene, ShaderMaterial, WebGLRenderTarget, type IUniform, type WebGLRenderer } from 'three';

/** Atoms in a row of the textures. It has to be a power of two. */
const ROW = 256;

/**
 * Where a crowd of atoms is, as pictures that a vertex shader can look up. How far each has moved is worked out once for each view.
 * The graphics card would otherwise do it for every corner of all that is drawn between them, hundreds of thousands of times.
 */
export class Places {
  /** For each atom its place in nanometres, and four times its kind plus how loosely it is held. */
  atoms = new Float32Array(0);
  /** Which atom of its block each is. */
  numbers = new Float32Array(0);
  /** What a vertex shader with `placesCode` needs. */
  readonly uniforms: Record<string, IUniform>;
  private readonly rows: number;
  private textures: DataTexture[] = [];
  private readonly target: WebGLRenderTarget | null = null;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly numbered: IUniform = { value: null };
  private count = 0;

  /** `way` is code with a function `vec3 wayOf(int number, int kind, vec3 place, float loose)`, and `lit` one with `float litAt(vec3 place, int kind)`. Without `way` nothing moves. */
  constructor(most: number, defines: Record<string, unknown>, moving: { uniforms: Record<string, IUniform>; way: string; lit: string } | null) {
    const rows = (this.rows = Math.ceil(most / ROW));
    this.uniforms = { places: { value: null }, moved: { value: null }, moves: { value: 0 } };
    if (!moving) return;
    // Every graphics card can draw into numbers of 16 bits, but not into those of 32. Two of them are exact enough: a rough one, and what that leaves over.
    this.target = new WebGLRenderTarget(2 * ROW, rows, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
    this.uniforms.moved!.value = this.target.texture;
    const page = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        defines,
        uniforms: { ...moving.uniforms, places: this.uniforms.places!, numbers: this.numbered },
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform highp sampler2D places;
          uniform highp sampler2D numbers;
          ${moving.way}
          ${moving.lit}
          void main() {
            ivec2 here = ivec2(gl_FragCoord.xy);
            ivec2 spot = ivec2(here.x >> 1, here.y);
            vec4 atom = texelFetch(places, spot, 0);
            int kind = int(atom.w * 0.25);
            vec3 way = wayOf(int(texelFetch(numbers, spot, 0).r + 0.5), kind, atom.xyz, atom.w - 4.0 * float(kind));
            vec3 rough = vec3(unpackHalf2x16(packHalf2x16(way.xy)), unpackHalf2x16(packHalf2x16(vec2(way.z, 0.0))).x);
            gl_FragColor = (here.x & 1) == 0 ? vec4(rough, litAt(atom.xyz + way, kind)) : vec4(way - rough, 0.0);
          }`,
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    page.frustumCulled = false;
    this.scene.add(page);
  }

  /** Makes room for the atoms. It takes a few megabytes. */
  reserve(): void {
    if (this.textures.length > 0) return;
    const { rows } = this;
    this.atoms = new Float32Array(ROW * rows * 4);
    this.numbers = new Float32Array(ROW * rows);
    this.textures = [new DataTexture(this.atoms, ROW, rows, RGBAFormat, FloatType), new DataTexture(this.numbers, ROW, rows, RedFormat, FloatType)];
    [this.uniforms.places!.value, this.numbered.value] = this.textures;
  }

  /** Gives that back. */
  release(): void {
    for (const texture of this.textures) texture.dispose();
    this.target?.dispose();
    this.textures = [];
    this.uniforms.places!.value = this.numbered.value = null;
    this.atoms = this.numbers = new Float32Array(0);
    this.count = 0;
  }

  /** Call after new atoms were put in. */
  changed(count: number): void {
    this.count = count;
    for (const texture of this.textures) texture.needsUpdate = true;
    // Only as many rows as there are atoms.
    const rows = Math.max(1, Math.ceil(count / ROW));
    this.target?.viewport.set(0, 0, 2 * ROW, rows);
    this.target?.scissor.set(0, 0, 2 * ROW, rows);
  }

  /** Works out where all of them are now. If they do not move, they are where they were put. */
  move(gl: WebGLRenderer, moves: boolean): void {
    const { target, uniforms } = this;
    uniforms.moves!.value = moves && target && this.count > 0 ? 1 : 0;
    if (!uniforms.moves!.value) return;
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    gl.render(this.scene, this.camera);
    gl.setRenderTarget(before);
  }
}

/** For a vertex shader: the atom with a number, where it is now, and how much it is lit up. */
export const placesCode = /* glsl */ `
  uniform highp sampler2D places;
  uniform highp sampler2D moved;
  uniform float moves;
  vec4 atomAt(int i) {
    return texelFetch(places, ivec2(i & ${ROW - 1}, i / ${ROW}), 0);
  }
  int kindOf(vec4 atom) {
    return int(atom.w * 0.25);
  }
  vec3 placeOf(int i, vec4 atom, out float lit) {
    lit = 0.0;
    if (moves <= 0.0) return atom.xyz;
    ivec2 spot = ivec2(2 * (i & ${ROW - 1}), i / ${ROW});
    vec4 rough = texelFetch(moved, spot, 0);
    lit = rough.w;
    return atom.xyz + (rough.xyz + texelFetch(moved, spot + ivec2(1, 0), 0).xyz);
  }`;
