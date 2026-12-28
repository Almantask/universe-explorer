import { BufferAttribute, BufferGeometry, Color, Matrix2, Matrix3, Mesh, ShaderMaterial, Vector3, Vector4, type Texture } from 'three';
import { actCode, actHelpers, edgeOf, type Act, type Life } from './alive';
import { OPENING_SLOPE, type Crystal } from './crystal';
import { cutCode, type Cut } from './cut';
import { skinCode, type Skin } from './skin';

/** How what is on a picture jostles, because it is alive or lies in water. */
export interface Stir {
  /** Micrometres: how far things go, and how far apart they are to go different ways. */
  far: number;
  wide: number;
  /** How often they go back and forth, compared with about every four seconds. */
  pace?: number;
  /** Only what is dark does, and the rest holds still. */
  dark?: boolean;
}

/** How a picture lies on the walls. */
export interface Laid {
  /** How strongly what is dark on it looks deeper, compared with 1. A picture that was drawn with light on it needs less. */
  relief?: number;
  /** It is behind something that is drawn in three dimensions: out of focus, and with less light. */
  deep?: boolean;
}

/** Many small bodies that lie side by side everywhere on the walls, such as the molecules in a cell. */
export interface Filling {
  /** Micrometres from the middle of one to the next, and from the middle of the opening to where they end. */
  size: number;
  within: number;
  /** They lie in rows, such as in a stack of membranes, turned by so many radians. */
  rows?: number;
  /** Up to this many micrometres from the middle others lie in front of them, and take their light. */
  behind?: number;
  /** Two colours that they have, and that of what is between them. */
  colors: readonly [number, number, number];
}

export interface GrainOptions {
  crystal: Crystal;
  /** How far the middle of the opening lies below the top, in micrometres. */
  depth: number;
  /** Distance from the middle to the edge of the flat top, in micrometres, for an angle in radians. */
  outline: (angle: number) => number;
  /** The sides, from the top down: how wide compared with the top, and how high above the middle of the opening. */
  sides: { scale: number; z: number }[];
  /** What it looks like to the eye. */
  color: number;
  /** Its colour inside, where it is broken, and among the atoms, where that is another one than on the surface. */
  within?: number;
  /** What the top shows from close by, such as many small crystals side by side. */
  skin?: Skin;
  /** How wide the pictures on the walls of the opening are, in micrometres, from the widest to the narrowest. */
  pictures?: readonly number[];
  /** What moves on each of them, if anything. */
  stirs?: readonly (Stir | null)[];
  /** What went on in each of them while it was alive or in use, if anything. */
  acts?: readonly (Act | null)[];
  /** How all of it moved. */
  life?: Life;
  /** One for each picture, where it differs. */
  laid?: readonly (Laid | null)[];
  /** What is inside is wet, and shines. */
  wet?: boolean;
  /** Waves on the water above gather the light into a net that moves, with meshes of so many micrometres. */
  ripples?: number;
  filling?: Filling;
  /** How it breaks, which shows on the walls wherever there is no picture. */
  cut?: Cut;
  /** The pictures were made without light, so they go on where there is nothing to see with it. */
  beyondLight?: boolean;
}

/** Everything the look of a grain depends on, besides where it is. */
export interface GrainView {
  /** From 0, closed, to 1. */
  open: number;
  /** From 0 to 1, how clearly the pictures are there. */
  pictured: number;
  /** From 0 to 1, how far the colours of the elements have taken over from the look of the material. */
  convention: number;
  /** From 0 to 1, how clearly the atoms around `centre` are drawn as balls of their own, up to `reach`. In nanometres. */
  atoms: number;
  centre: Vector3;
  reach: number;
  /** Where the light comes from, in camera axes, and how much there is. */
  light: Vector3;
  /** Which way is up, away from the ground, in camera axes. */
  up: Vector3;
  brightness: number;
  /** For how many seconds things have been moving. */
  time: number;
  /** What was where at rest, and how far the heart is with its beat, from 0 to 1. */
  strain: Matrix2;
  pulse: number;
  /** From 0 to 1, how far the camera goes along with what is in the middle. */
  along: number;
  /** How far the pores of a leaf are open, from 0 to 1. */
  pores: number;
  /** Micrometres from the camera to the middle of the opening, which is in focus. */
  focus: number;
}

/** For the shader: how bright it is, how much that differs from one part to the next, how much there is of the smaller half of its sizes, how much of the light is thrown straight back, and how sharply. */
const CUTS: Record<Cut, { SHADE: string; CONTRAST: string; FINE: string; GLEAM: string; POLISH: string }> = {
  steps: { SHADE: '0.76', CONTRAST: '0.8', FINE: '0.35', GLEAM: '0.05', POLISH: '110.0' },
  shells: { SHADE: '0.85', CONTRAST: '0.6', FINE: '1.0', GLEAM: '0.05', POLISH: '900.0' },
  bowls: { SHADE: '1.0', CONTRAST: '1.0', FINE: '1.0', GLEAM: '0.42', POLISH: '26.0' },
  fibres: { SHADE: '0.9', CONTRAST: '1.0', FINE: '1.2', GLEAM: '0.02', POLISH: '20.0' },
};

/** With more atoms than this in a block, working out their pattern for each pixel takes too long. */
const MOST_IN_PATTERN = 60;
const SEGMENTS = 64;
/** The rings of the opening get closer together towards the middle, down to a hundredth of a nanometre, so that all of it stays exact. */
const INNERMOST = 1e-5;

/**
 * A single grain or crystal, with an opening that lets the camera in. Far too many atoms
 * to draw, so from beyond a few hundred nanometres it is a smooth surface, and in between
 * the pattern of the atoms is worked out for each pixel. The walls can show pictures, each
 * around the middle of the opening and in the middle of the one before.
 */
export class Grain {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly depth: number;
  /** How far the edge of the opening is from its middle, at most. */
  private readonly rim: number;
  /** The largest circle on the flat top that has none of its edge inside. */
  private readonly room: number;

  constructor(options: GrainOptions) {
    const { crystal, depth, outline } = options;
    this.depth = depth;
    this.rim = (depth / OPENING_SLOPE) * (crystal.square ? Math.SQRT2 : 1);
    this.room = Math.min(...Array.from({ length: SEGMENTS }, (_, i) => outline((i / SEGMENTS) * 2 * Math.PI))) * Math.cos(Math.PI / SEGMENTS);
    this.mesh = new Mesh(grainGeometry(options), grainMaterial(options));
    this.mesh.frustumCulled = false;
  }

  /**
   * Whether nothing but this grain can be seen: from a place in its own axes, in micrometres,
   * and with a view that has these rays along its border, its corners among them.
   */
  fills(from: Vector3, rays: readonly Vector3[]): boolean {
    const above = from.z - this.depth;
    // From above, all of the view has to land on the top. What is between its corners then does as well.
    if (above > 0) return rays.every((ray) => ray.z < 0 && Math.hypot(from.x - (ray.x * above) / ray.z, from.y - (ray.y * above) / ray.z) < this.room);
    // Inside the opening, nothing may point higher than the far side of its edge.
    const lowest = -above / (this.rim + Math.hypot(from.x, from.y));
    return rays.every((ray) => ray.z < lowest * Math.hypot(ray.x, ray.y));
  }

  update({ open, pictured, convention, atoms, centre, reach, light, up, brightness, time, strain, pulse, along, pores, focus }: GrainView): void {
    const { uniforms } = this.mesh.material;
    uniforms.open!.value = open;
    uniforms.pictured!.value = pictured;
    uniforms.convention!.value = convention;
    uniforms.atomsShown!.value = atoms;
    uniforms.centre!.value.copy(centre);
    uniforms.reach!.value = reach;
    uniforms.light!.value.copy(light);
    uniforms.up!.value.copy(up);
    uniforms.brightness!.value = brightness;
    uniforms.time!.value = time;
    uniforms.strain!.value = strain;
    uniforms.pulse!.value = pulse;
    uniforms.along!.value = along;
    uniforms.pores!.value = pores;
    uniforms.focus!.value = focus;
  }

  /** Puts a picture on the walls, or takes it away. Without it they are plain. */
  setPicture(index: number, picture: Texture | null): void {
    const { uniforms } = this.mesh.material;
    uniforms[`picture${index}`]!.value = picture;
    uniforms.loaded!.value[index] = picture ? 1 : 0;
  }
}

function grainGeometry({ crystal, depth, outline, sides }: GrainOptions): BufferGeometry {
  const rim = depth / OPENING_SLOPE;
  /** Each ring: a corner for every angle, and how high it lies while the opening is open. */
  const rings: { corner: (angle: number) => [number, number]; z: number; inside: boolean }[] = [];
  const round = (angle: number, size: number): [number, number] => {
    const stretch = crystal.square ? Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))) : 1;
    return [(Math.cos(angle) / stretch) * size, (Math.sin(angle) / stretch) * size];
  };
  const steps = Math.ceil(2 * Math.log10(rim / INNERMOST));
  rings.push({ corner: () => [0, 0], z: 0, inside: true });
  for (let i = 0; i <= steps; i++) {
    const size = rim * 10 ** ((i - steps) / 2);
    rings.push({ corner: (angle) => round(angle, size), z: size * OPENING_SLOPE, inside: true });
  }
  for (const { scale, z } of [{ scale: 1, z: depth }, ...sides]) {
    rings.push({ corner: (angle) => [Math.cos(angle) * outline(angle) * scale, Math.sin(angle) * outline(angle) * scale], z, inside: false });
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const inside: number[] = [];
  const corner = ({ corner: at, z }: (typeof rings)[number], i: number) => {
    const [x, y] = at((i / SEGMENTS) * 2 * Math.PI);
    return new Vector3(x, y, z);
  };
  const face = (points: Vector3[], within: boolean[]) => {
    const [a, b, c] = points as [Vector3, Vector3, Vector3];
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    if (normal.lengthSq() === 0) return;
    normal.normalize();
    points.forEach((point, i) => {
      positions.push(point.x, point.y, point.z);
      normals.push(normal.x, normal.y, normal.z);
      inside.push(within[i] ? 1 : 0);
    });
  };
  for (let ring = 1; ring < rings.length; ring++) {
    const [inner, outer] = [rings[ring - 1]!, rings[ring]!];
    for (let i = 0; i < SEGMENTS; i++) {
      const [a, b, c, d] = [corner(inner, i), corner(outer, i), corner(outer, i + 1), corner(inner, i + 1)];
      face([a, b, c], [inner.inside, outer.inside, outer.inside]);
      face([a, c, d], [inner.inside, outer.inside, inner.inside]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('inside', new BufferAttribute(new Float32Array(inside), 1));
  return geometry;
}

function grainMaterial({ crystal, depth, color, within = color, skin, pictures = [], stirs = [], acts = [], life, laid = [], wet = false, ripples, filling, cut, beyondLight = false }: GrainOptions): ShaderMaterial {
  const { data, looks } = crystal;
  const kinds = Array.from(crystal.kinds);
  const [a, b, c] = data.sides.map((side) => new Vector3().fromArray(side)) as [Vector3, Vector3, Vector3];
  const block = new Matrix3().set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z);
  const colors = looks.map((look) => new Color(look.color));
  // What the balls look like from too far away to tell them apart. Where most atoms are still to come, it is the look of the material.
  const average = crystal.complete ? kinds.reduce((sum, kind) => sum.add(colors[kind]!.clone().multiplyScalar(0.62 / kinds.length)), new Color(0)) : new Color(within).multiplyScalar(0.7);
  const pattern = crystal.complete && kinds.length <= MOST_IN_PATTERN;
  const stirred = stirs.some((stir) => stir);
  const played = [...new Set(acts.filter((act) => act !== null))];
  /** What lies on hairs that swing goes along with them. */
  const rides = (i: number) => acts.slice(0, i).includes('lashes');
  /** Everything as shares of the width of the picture, and as radians for each second. The next picture in the middle has to stay where it is. */
  const stirOf = (i: number) => {
    const stir = stirs[i];
    if (!stir) return 'none';
    const [wide, next] = [pictures[i]!, pictures[i + 1] ?? 0];
    const calm = (0.5 * next) / wide;
    return `Stir(${[stir.far / wide, (2 * Math.PI * wide) / stir.wide, 1.6 * (stir.pace ?? 1), calm, calm + (stir.wide * (next ? 2 : 0.7)) / wide, stir.dark ? 1 : 0].map((value) => value.toFixed(6)).join(', ')})`;
  };
  const each = (line: (index: number) => string) => pictures.map((_, i) => line(i)).join('\n');
  return new ShaderMaterial({
    defines: {
      KINDS: looks.length,
      ATOMS: data.atoms.length,
      PICTURES: pictures.length,
      ...(crystal.square && { SQUARE: 1 }),
      ...(pattern && { PATTERN: 1 }),
      ...(beyondLight && { BEYOND_LIGHT: 1 }),
      ...(stirred && { STIRRED: 1 }),
      ...(played.length > 0 && { PLAYED: 1 }),
      ...(wet && { WET: 1 }),
      ...(ripples && { RIPPLES: ripples.toFixed(2) }),
      ...(filling && { FILLED: 1 }),
      ...(filling?.rows !== undefined && { ROWS: filling.rows.toFixed(5) }),
      ...(skin && { SKIN: skin }),
      ...(cut && { CUT: `cut_${cut}`, RIM: (OPENING_SLOPE / depth).toFixed(7), ...CUTS[cut] }),
    },
    uniforms: {
      depth: { value: depth },
      open: { value: 0 },
      pictured: { value: 0 },
      convention: { value: 0 },
      atomsShown: { value: 0 },
      centre: { value: new Vector3() },
      reach: { value: 1 },
      light: { value: new Vector3(0, 0, 1) },
      up: { value: new Vector3(0, 1, 0) },
      brightness: { value: 1 },
      time: { value: 0 },
      strain: { value: new Matrix2(1, 0, 0, 1) },
      pulse: { value: 0 },
      along: { value: 1 },
      pores: { value: 1 },
      focus: { value: 1 },
      filling: { value: new Vector3(filling?.size ?? 1, filling?.within ?? 0, filling?.behind ?? 0) },
      fillings: { value: (filling?.colors ?? []).map((value) => new Color(value)) },
      material: { value: new Color(color) },
      inner: { value: new Color(within) },
      average: { value: average },
      colors: { value: colors },
      radii: { value: looks.map(({ radius }) => radius) },
      block: { value: block },
      shares: { value: block.clone().invert() },
      nearest: { value: data.nearest },
      places: { value: data.atoms.map((_, i) => new Vector4(...crystal.atom([0, 0, 0], i)!.position.toArray(), kinds[i])) },
      loaded: { value: pictures.map(() => 0) },
      ...Object.fromEntries(pictures.map((_, i) => [`picture${i}`, { value: null }])),
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute float inside;
      uniform float depth;
      uniform float open;
      varying vec3 vPlace;
      varying vec3 vView;
      varying float vUnit;
      varying vec3 vNormal;
      varying vec3 vNormalInside;
      varying float vInside;
      flat varying mat3 normalToView;
      void main() {
        normalToView = normalMatrix / length(normalMatrix[0]);
        vec3 at = position;
        // Written this way round, the middle stays exact once it is fully open.
        at.z += inside * (depth - at.z) * (1.0 - open);
        vPlace = at;
        vInside = inside;
        vNormalInside = normalize(mix(normal, mix(vec3(0.0, 0.0, 1.0), normal, open), inside));
        vNormal = normalMatrix * vNormalInside;
        vec4 seen = modelViewMatrix * vec4(at, 1.0);
        vView = seen.xyz;
        vUnit = 1.0 / length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * seen;
        // The walls reach past the eye. A corner almost exactly beside it is neither before nor behind it, and some renderers
        // then lose the triangle. So it goes behind, by far less than anyone could see.
        float least = 1e-5 * length(seen.xyz);
        if (abs(gl_Position.w) < least) gl_Position.w = -least;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform float open;
      uniform float convention;
      uniform float atomsShown;
      uniform vec3 centre;
      uniform float reach;
      uniform vec3 light;
      uniform vec3 up;
      uniform float brightness;
      uniform vec3 material;
      uniform vec3 inner;
      uniform vec3 average;
      uniform vec3 colors[KINDS];
      uniform float radii[KINDS];
      uniform vec4 places[ATOMS];
      uniform mat3 block;
      uniform mat3 shares;
      uniform float nearest;
      uniform float time;
      uniform mat2 strain;
      uniform float pulse;
      uniform float along;
      uniform float focus;
      #if PICTURES > 0
        uniform float loaded[PICTURES];
        uniform float pictured;
        ${each((i) => `uniform sampler2D picture${i};`)}
      #endif
      varying vec3 vPlace;
      varying vec3 vView;
      varying float vUnit;
      varying vec3 vNormal;
      varying vec3 vNormalInside;
      varying float vInside;
      flat varying mat3 normalToView;

      float size(vec2 p) {
        #ifdef SQUARE
          return max(abs(p.x), abs(p.y));
        #else
          return length(p);
        #endif
      }

      ${skinCode}
      ${cut ? cutCode : ''}

      #if PICTURES > 0
        struct Stir { float far; float close; float pace; float calm; float full; float dark; };
        const Stir none = Stir(0.0, 1.0, 0.0, 0.0, 1.0, 0.0);
        #ifdef STIRRED
          // A few waves that never come together in the same way again. The longer ones go further, so that nothing gets out of shape.
          vec2 swayed(vec2 at) {
            float t = time;
            return 0.62 * vec2(sin(dot(at, vec2(0.31, 0.22)) + 0.61 * t), sin(dot(at, vec2(-0.24, 0.29)) - 0.53 * t + 1.7))
              + 0.42 * vec2(sin(dot(at, vec2(-0.45, 0.52)) + 1.07 * t + 4.1), sin(dot(at, vec2(0.61, 0.33)) - 0.97 * t + 0.6))
              + 0.27 * vec2(sin(dot(at, vec2(0.93, -0.41)) - 1.73 * t + 2.2), sin(dot(at, vec2(0.38, 0.97)) + 1.51 * t + 5.3));
          }
        #endif
        #ifdef PLAYED
          ${actHelpers}
          ${played.map((act) => `void ${act}(sampler2D picture, vec2 at, inout vec2 off, inout vec4 over) {\n${actCode[act]}\n}`).join('\n')}
        #endif
        // What goes on in one of them: how far away lies what is to be seen at a place, and what colour lies over it.
        void play(int act, sampler2D picture, vec2 at, inout vec2 off, inout vec4 over) {
          ${played.map((act, i) => `if (act == ${i}) ${act}(picture, vec2(at.x, 1.0 - at.y), off, over);`).join('\n')}
          off.y = -off.y;
        }
        // Lays a picture under those that are there already, so many micrometres wide, where any of it is still to be seen: 'left' is how much.
        // Counts how much of the view it still has something to show for.
        void lay(sampler2D picture, float wide, vec2 place, vec2 edge, int act, float there, float strength, Stir stir, float high, bool deep, float blur, inout vec3 seen, inout float told, inout float left, inout vec3 bump) {
          vec2 at = place / wide + 0.5;
          vec2 dx = dFdx(at);
          vec2 dy = dFdy(at);
          float share = left * there * strength * (1.0 - smoothstep(edge.x, edge.y, distance(at, vec2(0.5))));
          if (share < 0.004) return;
          float across = float(textureSize(picture, 0).x);
          // Pixels on the screen for one in the picture.
          float blown = 1.0 / max(length(abs(dx) + abs(dy)) * across, 1e-6);
          #ifdef CUT
            float tells = 1.0 - smoothstep(1.5, 9.0, blown);
          #else
            float tells = 1.0 - smoothstep(4.0, 24.0, blown);
          #endif
          #ifndef BEYOND_LIGHT
            // Once the colours of the atoms have taken over, nothing else of it is seen.
            if (convention >= 1.0) {
              told = max(told, share * tells);
              left -= share;
              return;
            }
          #endif
          vec2 from = at;
          #ifdef STIRRED
            if (stir.far > 0.0 && time > 0.0) {
              float away = distance(at, vec2(0.5));
              float free = smoothstep(stir.calm, stir.full, away) * (1.0 - smoothstep(0.33, 0.45, away)) * min(time, 1.0);
              // From a small copy, so that all of something moves alike.
              if (stir.dark > 0.0) free *= 1.0 - smoothstep(0.36, 0.62, textureLod(picture, at, log2(across) - 5.0).r);
              if (free > 0.0) from += swayed(at * stir.close + vec2(0.0, 1.3)) * stir.far * free;
            }
          #endif
          vec4 over = vec4(0.0);
          if (act >= 0 && time > 0.0) {
            vec2 off = vec2(0.0);
            play(act, picture, at, off, over);
            from += off;
            // What was moved from beyond its edges shows in the next wider one.
            vec2 within = smoothstep(vec2(0.0), vec2(0.03), min(from, 1.0 - from));
            share *= within.x * within.y;
          }
          float soft = deep ? 5.0 + blur : blur;
          // Where a pixel of it is larger than one on the screen, there is nothing to average, and that takes less time.
          vec4 found = soft * max(length(dx), length(dy)) * across < 1.0 ? textureLod(picture, from, 0.0) : textureGrad(picture, from, dx * soft, dy * soft);
          found.rgb = mix(found.rgb, over.rgb, over.a);
          if (deep) found.rgb *= 0.42;
          share *= found.a;
          seen += found.rgb * share;
          left -= share;
          // The sharper it is seen, the less it needs.
          float strong = high * 3.2 / (1.0 + 0.25 * max(blown - 2.0, 0.0));
          if (share * strong > 0.03) {
            // What is darker lies a little deeper, so light from one side shows its shape. Never finer than the picture is.
            float grain = 1.0 / across;
            float level = max(0.0, log2(max(soft / blown, 1.0))) + 1.0;
            float step = exp2(level) * grain;
            float here = sqrt(textureLod(picture, from, level).g);
            vec2 slope = vec2(sqrt(textureLod(picture, from + vec2(step, 0.0), level).g), sqrt(textureLod(picture, from + vec2(0.0, step), level).g)) - here;
            bump.xy -= slope * share * strong;
          }
          told = max(told, share * tells);
        }
      #endif

      #ifdef FILLED
        uniform vec3 filling;
        uniform vec3 fillings[3];
        // The nearest of many balls that jostle, as seen from above: which way its surface faces there, and which one it is.
        // Returns whether there is one.
        bool ballAt(vec2 at, float seed, bool near, out vec3 way, out float one) {
          // None reaches further than into the half of a cell beside its own.
          vec2 home = floor(at - 0.5);
          float best = 9.0;
          vec2 gap = vec2(0.0);
          for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) {
            vec2 cell = home + vec2(float(i), float(j));
            vec2 luck = scatter(cell + seed);
            #ifdef ROWS
              luck.y = 0.5 + 0.2 * (luck.y - 0.5);
              vec2 middle = cell + 0.5 + vec2(0.9, 1.0) * (luck - 0.5) + 0.05
            #else
              vec2 middle = cell + 0.5 + 0.36 * (luck - 0.5) + 0.13
            #endif
              * vec2(sin(1.3 * time + 40.0 * luck.x), cos(1.1 * time + 40.0 * luck.y));
            vec2 off = at - middle;
            float far = dot(off, off);
            if (far < best) { best = far; gap = off; one = luck.x; }
          }
          float round_ = 0.27 - best;
          way = vec3(gap, sqrt(max(round_, 0.0)));
          // They are lumps rather than balls.
          if (near) {
            vec2 fine = gap * 9.0 + 30.0 * one;
            way.xy += 0.3 * vec2(waves(fine) - 0.5, waves(fine + 17.0) - 0.5);
          }
          return round_ > 0.0;
        }
      #endif

      #ifdef RIPPLES
        // How much light comes together here, from 0 to 1.
        float gathered(vec2 at) {
          vec2 from = mod(at, 6.28319) - 250.0;
          vec2 bent = from;
          float sum = 1.0;
          for (int i = 0; i < 3; i++) {
            float t = 0.5 * time * (1.0 - 3.5 / float(i + 1)) + 23.0;
            bent = from + vec2(cos(t - bent.x) + sin(t + bent.y), sin(t - bent.y) + cos(t + bent.x));
            sum += 1.0 / length(vec2(from.x * 0.005 / sin(bent.x + t), from.y * 0.005 / cos(bent.y + t)));
          }
          return clamp(pow(abs(1.17 - pow(sum / 3.0, 1.4)), 8.0), 0.0, 1.0);
        }
      #endif

      void main() {
        vec3 normal = normalize(vNormal);
        #ifdef WET
          // Cut smoothly, without the edges of the shape that it is drawn with.
          if (vInside > 0.99) normal = normalize(normalToView * mix(vec3(0.0, 0.0, 1.0), vec3(-${OPENING_SLOPE.toFixed(6)} * normalize(vPlace.xy + 1e-9), 1.0), open));
        #endif
        vec3 seen = material;
        vec3 bump = vec3(0.0);
        #ifdef CUT
          // Within the opening, and not on top.
          float broke = open * (1.0 - smoothstep(0.97, 1.0, size(vPlace.xy) * RIM));
        #endif
        // Only what is as far away as the middle is quite sharp, as under any microscope.
        float blur = 1.0 + 4.0 * vInside * open * smoothstep(0.35, 1.7, abs(log2(length(vView) * vUnit / focus)));

        // How much there is to see already, without lines to judge the way by.
        float told = 0.0;
        float covered = 0.0;
        #if PICTURES > 0
          float left = 1.0;
          vec3 laid = vec3(0.0);
          vec2 rest = strain * vPlace.xy;
          ${played.includes('lashes') ? 'vec2 ride = vec2(0.0, (1.0 - along) * swing(MIDDLE, 0.0));' : ''}
          // From the narrowest, which lies on top of all others.
          ${pictures.map((_, n) => pictures.length - 1 - n).map((i) => `lay(picture${i}, ${pictures[i]!.toFixed(4)}, ${rides(i) ? 'rest + ride' : 'rest'}, vec2(${(i === 0 ? edgeOf(life) : edgeOf(undefined)).map((value) => value.toFixed(3)).join(', ')}), ${acts[i] ? played.indexOf(acts[i]) : -1}, loaded[${i}], pictured, ${stirOf(i)}, ${(laid[i]?.relief ?? 1).toFixed(2)}, ${Boolean(laid[i]?.deep)}, blur, laid, told, left, bump);`).join('\n')}
          covered = 1.0 - left;
          if (left > 0.004) {
            #ifdef SKIN
              seen = SKIN(material, vPlace);
            #endif
            #ifdef CUT
              seen = mix(seen, inner, broke);
            #endif
            seen = laid + left * seen;
          } else seen = laid / covered;
        #elif defined(SKIN)
          seen = SKIN(material, vPlace);
          #ifdef CUT
            seen = mix(seen, inner, broke);
          #endif
        #endif

        #ifdef RIPPLES
          float plays = smoothstep(0.06, 0.5, length(vPlace.xy) / RIPPLES) * seenAt(vPlace, RIPPLES);
          if (plays > 0.0) seen *= 1.0 + plays * (1.5 * gathered(vPlace.xy * (6.28319 / (3.0 * RIPPLES))) - 0.12);
        #endif

        #ifdef FILLED
          vec2 at = vPlace.xy / filling.x;
          #ifdef ROWS
            at = mat2(cos(ROWS), -sin(ROWS), sin(ROWS), cos(ROWS)) * at;
          #endif
          // From far away they are an even colour, then a grain, and then one can tell them apart.
          float fine = 1.0 - smoothstep(0.3, 0.85, length(fwidth(at)));
          float fills = fine * pictured * vInside * open * (1.0 - smoothstep(0.6, 1.0, length(vPlace.xy) / filling.y));
          if (fills > 0.0) {
            vec3 body = fillings[2];
            vec3 way;
            float one = 0.0;
            bool near = length(fwidth(at)) < 0.12;
            // What the picture shows as dark is dark among them too.
            float own = clamp(dot(seen, vec3(0.333)) / dot(fillings[0] + fillings[1], vec3(0.1667)), 0.35, 1.5);
            if (ballAt(at, 3.0, near, way, one)) {
              body = own * mix(fillings[0], fillings[1], one) * (0.55 + 0.9 * way.z);
              bump = mix(bump, vec3(way.xy * 2.6, 0.0), fills);
            } else if (ballAt(at * 0.93 + 0.37, 71.0, near, way, one)) {
              // Through the gaps one sees those behind.
              body = own * mix(fillings[0], fillings[1], one) * (0.18 + 0.4 * way.z);
              bump = mix(bump, vec3(way.xy * 2.0, 0.0), fills);
            }
            if (filling.z > 0.0) body *= mix(0.3, 1.0, smoothstep(0.72, 1.0, length(vPlace.xy) / filling.z));
            seen = mix(seen, body, fills);
            told = max(told, fills);
            covered = max(covered, fills);
          }
        #endif

        #ifdef CUT
          float raw = broke * (1.0 - told);
          vec2 shape = vec2(0.0);
          if (raw > 0.0) {
            shape = broken(vPlace.xy, length(vView) * vUnit);
            seen *= mix(1.0, SHADE, raw) * max(0.2, 1.0 + CONTRAST * raw * shape.y);
            // Whoever sees how it broke needs no lines.
            told = max(told, raw);
          }
        #endif
        vec3 place = vPlace * 1000.0;
        float lines = 0.0;
        if (vInside > 0.0) {
          // Steps in the crystal at 1, 2 and 5 of every size, to have something to judge the way by.
          float scale = log(max(size(place.xy), 1e-3)) / log(10.0);
          float part = fract(scale);
          float wide = 1.3 * fwidth(scale);
          float near = min(min(part, 1.0 - part), min(abs(part - 0.30103), abs(part - 0.69897)));
          float strong = min(part, 1.0 - part) < 0.1 ? 0.3 : 0.14;
          lines = strong * (1.0 - smoothstep(0.5 * wide, wide, near)) * open * vInside * (1.0 - told);
          seen *= 1.0 + 0.05 * (fract(scale * 9.0) - 0.5) * open * vInside * (1.0 - told);
        }
        // The walls of the opening are cut, and do not shine.
        float skinned = (1.0 - covered) * (1.0 - vInside * open);
        relief *= skinned;
        shine *= skinned;
        #ifdef CUT
          normal = normalize(mix(normal, leaning(normal, vView, vUnit, shape.x), raw));
          shine = mix(shine, GLEAM, raw);
          polish = mix(polish, POLISH, raw);
        #endif
        #if PICTURES > 0
          if (covered > 0.0) {
            #ifdef WET
              // Where nothing is uneven, one sees the cut itself, which does not shine.
              shine = max(shine, 0.03 * covered * smoothstep(0.02, 0.2, length(bump.xy)));
              polish = mix(polish, 60.0, covered);
            #endif
            normal = normalize(normal + normalToView * bump * covered);
          }
        #endif
        #ifndef BEYOND_LIGHT
          if (convention < 1.0)
        #endif
        seen = finish(seen, normal, vView, vUnit, light, up) * (1.0 - lines) * mix(brightness, 1.0, convention);

        if (convention > 0.0) {
          #ifdef BEYOND_LIGHT
            vec3 pattern = seen;
          #else
            vec3 pattern = average * (1.0 - lines);
          #endif
          #ifdef PATTERN
            float detail = 1.0 - smoothstep(0.3, 0.9, length(fwidth(place)) / nearest);
            if (detail > 0.0) {
              float closest = 9.0;
              int kind = 0;
              for (int i = 0; i < ATOMS; i++) {
                vec3 gap = place - places[i].xyz;
                gap -= block * floor(shares * gap + 0.5);
                int own = int(places[i].w + 0.5);
                float share = length(gap) / radii[own];
                if (share < closest) { closest = share; kind = own; }
              }
              vec3 ball = colors[kind] * (closest < 1.0 ? 0.35 + 0.55 * sqrt(1.0 - closest * closest) : 0.25);
              pattern = mix(pattern, ball, detail);
            }
          #endif
          // Below the balls that are really there, it is dark.
          pattern *= 1.0 - 0.8 * atomsShown * (1.0 - smoothstep(0.75, 1.0, distance(place, centre) / reach));
          seen = mix(seen, pattern, convention);
        }
        gl_FragColor = vec4(seen, 1.0);
        #include <logdepthbuf_fragment>
      }`,
  });
}
