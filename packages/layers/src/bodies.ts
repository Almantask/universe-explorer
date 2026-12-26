import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, Vector4, type BufferGeometry } from 'three';
import { OPENING_SLOPE } from './crystal';

/** Where one body is, its radius, which way it is turned, and four numbers from 0 to 1 that make it differ from others. */
export interface Body {
  at: Vector3;
  size: number;
  /** A quaternion. */
  turn: Vector4;
  trait: Vector4;
}

export interface BodiesOptions {
  /** Its radius is about 1. Two numbers from 0 to 1 can say what is where on it, called `mark`, and where it is hollow, so that less light gets there, called `hollow`. */
  shape: BufferGeometry;
  /** The same with fewer triangles, for when the camera is further away than this. */
  simple?: { shape: BufferGeometry; from: number };
  bodies: readonly Body[];
  /**
   * Its surface, as the body of a function for shaders. It gets `own`, the place on the shape, `normal`, `mark` and
   * `trait`, and returns the colour. It can set `gloss`, how strongly wet light shines on it, and `clear`, how much
   * light goes through it, both from 0 to 1, and `bump`, for which there is `rough(place, height)`.
   */
  look: string;
  /** How the shape bends, also for a shader. It changes `own` and `normal`, and gets `trait` and `time`. */
  bend?: string;
  /** What they lie in: its colour, and how soon it hides them. */
  haze: number;
  thick?: number;
  /** How far each wanders around its place in all directions, as a share of its size, how far it turns, in radians, and how fast. */
  wander?: { far: number; turn: number; pace: number };
  /** The depth of the opening in the same unit. They lie on its walls. */
  depth: number;
}

export interface BodiesView {
  /** From 0 to 1. */
  shown: number;
  /** Where the light comes from, and which way is up, in camera axes. */
  light: Vector3;
  up: Vector3;
  brightness: number;
  time: number;
  /** How far the camera is from the middle, and how far from there bodies are drawn. */
  away: number;
  reach: number;
  /** Something else is drawn within this distance from a place. */
  hole?: { at: Vector3; reach: number } | null;
}

/** For shaders: which way something is pushed after some time, up to 1 in each direction. It never repeats, and never jumps. */
export const wanderCode = /* glsl */ `
  vec3 wandered(vec4 trait, float t) {
    return 0.5 * sin(t * vec3(0.71, 0.83, 0.62) + trait.xyz * 6.283)
      + 0.31 * sin(t * vec3(1.93, 1.61, 2.17) + trait.yzw * 12.57)
      + 0.19 * sin(t * vec3(4.37, 5.11, 4.73) + trait.zwx * 18.85);
  }`;

/**
 * Many bodies of one kind around the opening of something small: cells, molecules, grains of dust. All in three dimensions, with
 * light on them and through them. The graphics card moves them, unless somebody else says where they are.
 */
export class Bodies {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly places: InstancedBufferAttribute;
  private readonly turns: InstancedBufferAttribute;
  /** How far each is from the middle, if they stay where they are. Then the nearest come first, and only those that can be seen are drawn. */
  private readonly far: number[] | null;
  private readonly fine: InstancedBufferGeometry;
  private readonly simple: { geometry: InstancedBufferGeometry; from: number } | null;

  constructor(options: BodiesOptions) {
    const { shape, simple, wander } = options;
    const farOf = ({ at }: Body) => Math.hypot(at.x, at.y);
    const bodies = wander ? [...options.bodies].sort((one, other) => farOf(one) - farOf(other)) : options.bodies;
    this.far = wander ? bodies.map(farOf) : null;
    const four = (values: (body: Body) => readonly number[]) => new InstancedBufferAttribute(new Float32Array(bodies.flatMap(values)), 4);
    this.places = four(({ at, size }) => [at.x, at.y, at.z, size]).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.turns = four(({ turn }) => turn.toArray()).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    const traits = four(({ trait }) => trait.toArray());
    const many = (one: BufferGeometry) => {
      const geometry = new InstancedBufferGeometry();
      geometry.index = one.index;
      for (const [name, attribute] of Object.entries({ ...one.attributes, place: this.places, turn: this.turns, trait: traits })) geometry.setAttribute(name, attribute);
      geometry.instanceCount = bodies.length;
      return geometry;
    };
    this.fine = many(shape);
    this.simple = simple ? { geometry: many(simple.shape), from: simple.from } : null;
    this.mesh = new Mesh(this.fine, bodyMaterial(options));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  get count(): number {
    return this.mesh.geometry.instanceCount;
  }

  /** Puts one of them somewhere else. Call `moved` after all of them. */
  put(index: number, at: Vector3, size: number, x: number, y: number, z: number, w: number): void {
    this.places.setXYZW(index, at.x, at.y, at.z, size);
    this.turns.setXYZW(index, x, y, z, w);
  }

  moved(): void {
    this.places.needsUpdate = this.turns.needsUpdate = true;
  }

  show({ shown, light, up, brightness, time, away, reach, hole }: BodiesView): void {
    this.mesh.visible = shown > 0.01;
    if (!this.mesh.visible) return;
    this.mesh.geometry = this.simple && away > this.simple.from ? this.simple.geometry : this.fine;
    if (this.far) {
      const { far } = this;
      let [low, high] = [0, far.length];
      while (low < high) {
        const middle = (low + high) >> 1;
        if (far[middle]! < reach) low = middle + 1;
        else high = middle;
      }
      this.mesh.geometry.instanceCount = low;
    }
    const { uniforms } = this.mesh.material;
    uniforms.shown!.value = shown;
    uniforms.light!.value.copy(light);
    uniforms.up!.value.copy(up);
    uniforms.brightness!.value = brightness;
    uniforms.time!.value = time;
    uniforms.away!.value = away;
    uniforms.reach!.value = reach;
    if (hole) uniforms.hole!.value.set(hole.at.x, hole.at.y, hole.at.z, hole.reach);
    else uniforms.hole!.value.w = 0;
  }
}

function bodyMaterial({ look, bend, haze, thick = 0.5, wander, depth }: BodiesOptions): ShaderMaterial {
  return new ShaderMaterial({
    defines: { ...(wander && { WANDER: 1 }), ...(bend && { BENDS: 1 }) },
    uniforms: {
      shown: { value: 0 },
      light: { value: new Vector3(0, 0, 1) },
      up: { value: new Vector3(0, 1, 0) },
      brightness: { value: 1 },
      time: { value: 0 },
      away: { value: 1 },
      reach: { value: 1 },
      hole: { value: new Vector4() },
      haze: { value: new Color(haze) },
      thick: { value: thick },
      depth: { value: depth },
      wander: { value: new Vector3(wander?.far ?? 0, wander?.turn ?? 0, wander?.pace ?? 0) },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float mark;
      attribute float hollow;
      attribute vec4 place;
      attribute vec4 turn;
      attribute vec4 trait;
      uniform float shown;
      uniform float time;
      uniform float away;
      uniform float reach;
      uniform vec4 hole;
      uniform float depth;
      uniform vec3 wander;
      varying vec3 vOwn;
      varying vec3 vOwnNormal;
      varying vec3 vNormal;
      varying vec3 vSeen;
      varying float vMark;
      varying float vHollow;
      varying float vFade;
      varying float vHigh;
      flat varying vec4 vTrait;
      ${wanderCode}
      vec3 turned(vec4 by, vec3 way) {
        return way + 2.0 * cross(by.xyz, cross(by.xyz, way) + by.w * way);
      }
      #ifdef BENDS
        void bend(inout vec3 own, inout vec3 normal, vec4 trait, float time) {
          ${bend ?? ''}
        }
      #endif
      void main() {
        vec3 own = position;
        vec3 way = normal;
        #ifdef BENDS
          bend(own, way, trait, time);
        #endif
        vOwn = own;
        vOwnNormal = way;
        vMark = mark;
        vHollow = hollow;
        vTrait = trait;
        vec3 at = turned(turn, own);
        way = turned(turn, way);
        vec3 middle = place.xyz;
        #ifdef WANDER
          vec3 spin = wander.y * wandered(trait.wzyx, time * wander.z * 0.8 + 40.0);
          float angle = max(length(spin), 1e-4);
          vec4 by = vec4(spin / angle * sin(0.5 * angle), cos(0.5 * angle));
          at = turned(by, at);
          way = turned(by, way);
          middle += place.w * wander.x * wandered(trait, time * wander.z);
        #endif
        at = middle + at * place.w;
        // How high above the wall of the opening, in its own size. Low down it is darker.
        vHigh = (at.z - min(${OPENING_SLOPE.toFixed(6)} * length(at.xy), depth)) / place.w;
        vec4 seen = modelViewMatrix * vec4(at, 1.0);
        float unit = length(modelViewMatrix[0].xyz);
        vSeen = seen.xyz / unit;
        vNormal = mat3(modelViewMatrix) * way / unit;
        gl_Position = projectionMatrix * seen;
        #include <logdepthbuf_vertex>
        // Whatever comes too close to the camera would hide all else.
        float near = length((modelViewMatrix * vec4(middle, 1.0)).xyz) / unit;
        vFade = shown * (1.0 - smoothstep(0.75, 1.0, length(middle.xy) / reach)) * smoothstep(0.42, 0.6, near / away) * smoothstep(0.9, 1.5, near / place.w);
        if (hole.w > 0.0) vFade *= smoothstep(0.78, 0.96, distance(middle, hole.xyz) / hole.w);
        if (vFade <= 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 light;
      uniform vec3 up;
      uniform float brightness;
      uniform float time;
      uniform float away;
      uniform vec3 haze;
      uniform float thick;
      varying vec3 vOwn;
      varying vec3 vOwnNormal;
      varying vec3 vNormal;
      varying vec3 vSeen;
      varying float vMark;
      varying float vHollow;
      varying float vFade;
      varying float vHigh;
      flat varying vec4 vTrait;
      float gloss = 0.0;
      float clear = 0.0;
      // Bumps on it that are too small for its shape: which way they tilt it.
      vec3 bump = vec3(0.0);
      ${noiseCode}
      // Bumps in 'at', so many units of the frame high. They go away once they are too small to be seen.
      vec3 rough(vec3 at, float high) {
        float fine = 1.0 - smoothstep(0.3, 0.8, length(fwidth(at)));
        return tilted(fine > 0.0 ? high * fine * uneven(at) : 0.0, vSeen, normalize(vNormal));
      }
      vec3 look(vec3 own, vec3 normal, float mark, vec4 trait) {
        ${look}
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 color = look(vOwn, normalize(vOwnNormal), vMark, vTrait);
        vec3 normal = normalize(vNormal + bump);
        vec3 back = normalize(-vSeen);
        float facing = clamp(dot(normal, back), 0.0, 1.0);
        float sunny = dot(normal, light);
        // Light gets into what is soft, and comes out on the side in the shade as well.
        float lit = clamp((sunny + 0.55 * clear) / (1.0 + 0.55 * clear), 0.0, 1.0);
        float shade = smoothstep(-0.75, 0.45, vHigh) * (1.0 - 0.7 * vHollow);
        vec3 seen = color * (0.3 + 0.16 * dot(normal, up) + 0.86 * lit) * mix(0.3, 1.0, shade);
        // Thin edges are lit from behind, in a stronger colour.
        seen += color * mix(color, vec3(1.0), 0.15) * clear * pow(1.0 - facing, 2.0) * 0.9 * mix(0.4, 1.0, shade);
        vec3 middle = normalize(back + light);
        float shine = max(dot(normal, middle), 0.0);
        seen += vec3(1.0, 0.97, 0.92) * gloss * (0.75 * pow(shine, 90.0) + 0.12 * pow(shine, 12.0) + 0.1 * pow(1.0 - facing, 4.0)) * mix(0.3, 1.0, shade);
        // The further away, the more there is in between.
        float far = 1.0 - exp(-thick * max(length(vSeen) / away - 0.75, 0.0));
        seen = mix(seen, haze, far) * brightness;
        gl_FragColor = vec4(seen, vFade);
      }`,
    alphaToCoverage: true,
  });
}

/** For shaders: something uneven in three dimensions, from 0 to 1, and which way it rises. */
export const noiseCode = /* glsl */ `
  float chance(vec3 cell) {
    cell = fract(cell * 0.3183099 + vec3(0.71, 0.113, 0.419));
    cell *= 17.0;
    return fract(cell.x * cell.y * cell.z * (cell.x + cell.y + cell.z));
  }
  float uneven(vec3 at) {
    vec3 cell = floor(at);
    vec3 part = at - cell;
    part *= part * (3.0 - 2.0 * part);
    return mix(
      mix(mix(chance(cell), chance(cell + vec3(1, 0, 0)), part.x), mix(chance(cell + vec3(0, 1, 0)), chance(cell + vec3(1, 1, 0)), part.x), part.y),
      mix(mix(chance(cell + vec3(0, 0, 1)), chance(cell + vec3(1, 0, 1)), part.x), mix(chance(cell + vec3(0, 1, 1)), chance(cell + vec3(1, 1, 1)), part.x), part.y), part.z);
  }
  // Tilts the surface by the slope of a height on the screen. The height is in units of the camera's distance.
  vec3 tilted(float height, vec3 seen, vec3 normal) {
    vec3 dx = dFdx(seen);
    vec3 dy = dFdy(seen);
    vec3 one = cross(dy, normal);
    vec3 two = cross(normal, dx);
    float area = dot(dx, one);
    return -sign(area) * (dFdx(height) * one + dFdy(height) * two) / max(abs(area), 1e-12);
  }`;
