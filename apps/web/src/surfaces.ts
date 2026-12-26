import {
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
  type CubeTexture,
  type IUniform,
  type Texture,
  type WebGLRenderer,
} from 'three';

/**
 * What rock, ice, foil and metal look like close by. The graphics chip works it out once, a small piece for each
 * picture, and from then on it is only looked up. That is what lets things have so much detail at so little cost.
 */

/** A lump as seen from its middle: which way its surface faces, how far out it is, its colour, and how open it lies. */
export interface Lump {
  surface: CubeTexture;
  colour: CubeTexture;
}

/** How far out a surface can be, which is kept as a share between these two. The shaders need it as well. */
export const LUMP_GLSL = /* glsl */ `
  float heightOf(float share) { return 0.35 + share; }`;

const NOISE = /* glsl */ `
  vec3 hash3(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }
  float noise(vec3 p) {
    vec3 cell = floor(p), f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 o = vec2(0.0, 1.0);
    vec4 low = vec4(hash3(cell).x, hash3(cell + o.yxx).x, hash3(cell + o.xyx).x, hash3(cell + o.yyx).x);
    vec4 high = vec4(hash3(cell + o.xxy).x, hash3(cell + o.yxy).x, hash3(cell + o.xyy).x, hash3(cell + o.yyy).x);
    vec4 z = mix(low, high, f.z);
    vec2 y = mix(z.xy, z.zw, f.y);
    return mix(y.x, y.y, f.x) * 2.0 - 1.0;
  }
  float cloud(vec3 p, int octaves, float gain) {
    float sum = 0.0, part = 0.5;
    for (int i = 0; i < octaves; i++) {
      sum += part * noise(p);
      p = p.yzx * 2.03 + 17.1;
      part *= gain;
    }
    return sum;
  }`;

const LUMPS = {
  /** Broken off something larger, chipped, and hit by smaller ones ever since. */
  rock: /* glsl */ `
    vec4 lump(vec3 way) {
      float height = 1.0 + 0.34 * cloud(way * 1.15 + seed, 3, 0.5);
      height = chipped(way, height, 11, 0.74, 0.34, 0.09);
      vec2 dents = craters(way * 1.7 + seed, 0.55) * 0.42 + craters(way * 4.3 + seed, 0.5) * 0.19 + craters(way * 10.0 + seed, 0.42) * 0.085;
      height += dents.x;
      // Loose stones and gravel lie on it.
      float stones = stonesAt(way * 9.0 + seed, 0.34) * 0.05 + stonesAt(way * 21.0 + seed, 0.45) * 0.021;
      float grit = cloud(way * 7.0 + seed, 6, 0.56);
      height += stones + 0.05 * grit;
      return vec4(height, dents.y, grit, stones * 20.0);
    }
    vec4 paint(vec4 at, vec3 way, float hollow) {
      float patches = cloud(way * 1.6 + seed + 40.0, 4, 0.55);
      vec3 colour = mix(vec3(0.115, 0.1, 0.088), vec3(0.2, 0.172, 0.146), smoothstep(-0.35, 0.4, patches));
      colour *= 1.0 + 0.5 * at.z + 0.35 * at.y;
      colour = mix(colour, vec3(0.25, 0.232, 0.21), 0.4 * smoothstep(0.2, 0.9, at.w));
      return vec4(colour, hollow);
    }`,
  /** Dirty ice, split along flat faces, with frost where it is worn. */
  ice: /* glsl */ `
    vec4 lump(vec3 way) {
      float height = 1.0 + 0.26 * cloud(way * 1.3 + seed, 3, 0.5);
      height = chipped(way, height, 20, 0.7, 0.32, 0.022);
      float split = 1.0 - abs(cloud(way * 2.6 + seed, 3, 0.5)) * 9.0;
      height -= 0.045 * smoothstep(0.35, 1.0, split);
      float worn = cloud(way * 5.0 + seed, 6, 0.6);
      height += 0.045 * worn + stonesAt(way * 12.0 + seed, 0.25) * 0.03 + craters(way * 5.0 + seed, 0.3).x * 0.1;
      return vec4(height, smoothstep(0.1, 1.0, split), worn, 0.0);
    }
    vec4 paint(vec4 at, vec3 way, float hollow) {
      float dirt = smoothstep(0.02, 0.4, cloud(way * 2.1 + seed + 40.0, 5, 0.6));
      vec3 colour = mix(vec3(0.72, 0.79, 0.84), vec3(0.9, 0.92, 0.93), smoothstep(-0.2, 0.3, at.z));
      colour = mix(colour, vec3(0.3, 0.5, 0.62), 0.75 * at.y);
      return vec4(mix(colour, vec3(0.33, 0.29, 0.25), 0.62 * dirt), hollow);
    }`,
};

const SHAPES = /* glsl */ `
  float smallest(float a, float b, float soft) {
    float h = max(soft - abs(a - b), 0.0) / soft;
    return min(a, b) - h * h * soft * 0.25;
  }
  /** Cut off by flat planes, as things that broke are. */
  float chipped(vec3 way, float height, int planes, float near, float spread, float soft) {
    for (int i = 0; i < planes; i++) {
      vec3 r = hash3(vec3(float(i) * 7.3 + 1.7, seed * 3.1, float(i) + 11.0));
      vec3 facing = normalize(hash3(vec3(seed, float(i) * 5.7, 3.3)) - 0.5);
      height = smallest(height, (near + spread * r.x) / max(dot(way, facing), 0.02), soft);
    }
    return height;
  }
  /** Bowls with a rim, by how deep they are and how freshly made they look. */
  vec2 craters(vec3 p, float chance) {
    vec3 cell = floor(p);
    vec2 sum = vec2(0.0);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 there = cell + vec3(x, y, z);
      vec3 r = hash3(there + 5.0);
      if (r.x > chance) continue;
      float size = 0.2 + 0.42 * r.y * r.y;
      float away = length(p - there - 0.5 - 0.6 * (hash3(there + 71.0) - 0.5)) / size;
      if (away > 1.7) continue;
      float rim = exp(-14.0 * (away - 1.02) * (away - 1.02));
      sum += vec2(size * (0.5 * min(0.0, away * away - 1.0) + 0.13 * rim), r.z * (rim - 0.5 * step(away, 0.8)));
    }
    return sum;
  }
  float stonesAt(vec3 p, float chance) {
    vec3 cell = floor(p);
    float highest = 0.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 there = cell + vec3(x, y, z);
      vec3 r = hash3(there + 23.0);
      if (r.x > chance) continue;
      float size = 0.2 + 0.4 * r.y;
      vec3 off = (p - there - 0.5 - 0.5 * (hash3(there + 131.0) - 0.5)) / size;
      // Each is squashed its own way, so that they do not look like balls.
      off *= 0.75 + 0.6 * r.zxy;
      highest = max(highest, size * sqrt(max(0.0, 1.0 - dot(off, off))));
    }
    return highest;
  }`;

/** Which way a place on each side of a cube is, by the rules that graphics chips use for looking it up again. */
const WAYS = /* glsl */ `
  uniform int side;
  varying vec2 at;
  vec3 wayOf() {
    if (side == 0) return normalize(vec3(1.0, -at.y, -at.x));
    if (side == 1) return normalize(vec3(-1.0, -at.y, at.x));
    if (side == 2) return normalize(vec3(at.x, 1.0, at.y));
    if (side == 3) return normalize(vec3(at.x, -1.0, -at.y));
    if (side == 4) return normalize(vec3(at.x, -at.y, 1.0));
    return normalize(vec3(-at.x, -at.y, -1.0));
  }`;

const LUMP_SIZE = 256;

/** Draws onto textures instead of the page. */
export class Darkroom {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly sheet = new Mesh(new PlaneGeometry(2, 2));
  private readonly gl: WebGLRenderer;

  constructor(gl: WebGLRenderer) {
    this.gl = gl;
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
  }

  /** Prepares a lump of rock or ice, in small steps. */
  *lump(kind: keyof typeof LUMPS, seed: number): Generator<void, Lump> {
    const across = { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false } as const;
    const heights = new WebGLCubeRenderTarget(LUMP_SIZE, { ...across, type: HalfFloatType });
    const surface = new WebGLCubeRenderTarget(LUMP_SIZE, across);
    const colour = new WebGLCubeRenderTarget(LUMP_SIZE, across);
    const seeded = `const float seed = ${seed.toFixed(1)};`;
    const all: IUniform = { value: heights.texture };
    const steps = [
      [heights, `${NOISE}${seeded}${SHAPES}${LUMPS[kind]} void main() { gl_FragColor = lump(wayOf()); }`],
      [
        surface,
        /* glsl */ `
        uniform samplerCube heights;
        vec3 placeOf(vec3 way) { way = normalize(way); return way * textureCube(heights, way).r; }
        void main() {
          vec3 way = wayOf();
          vec3 right = normalize(cross(way, abs(way.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
          vec3 up = cross(way, right);
          float step = 2.2 / ${LUMP_SIZE.toFixed(1)};
          vec3 facing = normalize(cross(placeOf(way + step * right) - placeOf(way - step * right), placeOf(way + step * up) - placeOf(way - step * up)));
          gl_FragColor = vec4(facing * 0.5 + 0.5, clamp(textureCube(heights, way).r - 0.35, 0.0, 1.0));
        }`,
      ],
      [
        colour,
        /* glsl */ `
        uniform samplerCube heights;
        ${NOISE}${seeded}${SHAPES}${LUMPS[kind]}
        void main() {
          vec3 way = wayOf();
          vec4 there = textureCube(heights, way);
          // What lies lower than all around it gets less light from the sides.
          float hollow = 7.0 * max(0.0, textureLod(heights, way, 3.0).r - there.r) + 3.0 * max(0.0, textureLod(heights, way, 5.0).r - there.r);
          gl_FragColor = clamp(paint(there, way, 1.0 - min(0.85, hollow)), 0.0, 1.0);
        }`,
      ],
    ] as const;
    for (const [target, body] of steps) {
      const material = this.material(`${WAYS}${body}`, { side: { value: 0 }, heights: all });
      for (let side = 0; side < 6; side++) {
        material.uniforms.side!.value = side;
        this.print(material, target, side);
        // The heights take the most work by far.
        if (target === heights || side === 5) yield;
      }
      material.dispose();
    }
    heights.dispose();
    return { surface: surface.texture, colour: colour.texture };
  }

  /** Prepares a flat pattern that fits together with itself. `body` has to define `vec4 look(vec2 at)`, from 0 to 1 both ways. */
  tile(body: string, width: number, height = width): Texture {
    const target = new WebGLRenderTarget(width, height, { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 4 });
    const material = this.material(`varying vec2 at; ${NOISE}${TILES}${body} void main() { gl_FragColor = look(at * 0.5 + 0.5); }`, {});
    this.print(material, target);
    material.dispose();
    return target.texture;
  }

  private material(fragmentShader: string, uniforms: Record<string, IUniform>): ShaderMaterial {
    return new ShaderMaterial({ fragmentShader, uniforms, vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', blending: NoBlending, depthTest: false, depthWrite: false, toneMapped: false });
  }

  private print(material: ShaderMaterial, target: WebGLRenderTarget, side = 0): void {
    const { gl } = this;
    const before = gl.getRenderTarget();
    this.sheet.material = material as never;
    gl.setRenderTarget(target, side);
    gl.render(this.scene, this.camera);
    gl.setRenderTarget(before);
  }
}

/** Noise that repeats, for patterns that have to fit together with themselves. */
const TILES = /* glsl */ `
  float tiled(vec2 p, vec2 period, float layer) {
    vec2 cell = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec3 next = vec3(mod(cell + 1.0, period), layer);
    cell = mod(cell, period);
    float low = mix(hash3(vec3(cell, layer)).x, hash3(vec3(next.x, cell.y, layer)).x, f.x);
    float high = mix(hash3(vec3(cell.x, next.yz)).x, hash3(next).x, f.x);
    return mix(low, high, f.y) * 2.0 - 1.0;
  }
  float tiledCloud(vec2 at, vec2 period, int octaves, float layer) {
    float sum = 0.0, part = 0.5;
    for (int i = 0; i < octaves; i++) {
      sum += part * tiled(at * period, period, layer + float(i));
      period *= 2.0;
      part *= 0.55;
    }
    return sum;
  }
  /** What the nearest of many scattered points has drawn, and how far from the border to the next one this is. */
  vec4 nearest(vec2 at, vec2 period, float layer) {
    vec2 p = at * period, cell = floor(p);
    float first = 9.0, second = 9.0;
    vec3 drawn = vec3(0.0);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
      vec2 there = cell + vec2(x, y);
      vec3 r = hash3(vec3(mod(there, period), layer));
      float away = length(there + 0.15 + 0.7 * r.xy - p);
      if (away < first) { second = first; first = away; drawn = hash3(vec3(mod(there, period), layer + 50.0)); }
      else second = min(second, away);
    }
    return vec4(drawn, second - first);
  }`;

/** Foil that was crumpled and smoothed out again, as satellites are wrapped in. For use as a normal map. */
export const FOIL = /* glsl */ `
  vec4 look(vec2 at) {
    vec2 bent = at + 0.03 * vec2(tiledCloud(at, vec2(5.0), 3, 3.0), tiledCloud(at, vec2(5.0), 3, 9.0));
    vec2 tilt = 0.95 * (nearest(bent, vec2(5.0), 1.0).xy - 0.5) + 0.75 * (nearest(bent, vec2(13.0), 2.0).xy - 0.5) + 0.4 * (nearest(bent, vec2(31.0), 3.0).xy - 0.5);
    return vec4(normalize(vec3(tilt, 1.0)) * 0.5 + 0.5, 1.0);
  }`;

/** Dark cells with thin wires, none exactly like the next. */
export const CELLS = /* glsl */ `
  vec4 look(vec2 at) {
    vec2 cell = floor(at * vec2(6.0, 12.0)), f = fract(at * vec2(6.0, 12.0));
    vec3 r = hash3(vec3(cell, 4.0));
    vec3 colour = mix(vec3(0.008, 0.014, 0.05), vec3(0.016, 0.034, 0.105), r.x) + 0.01 * r.y * vec3(0.6, 0.3, 1.0);
    float wires = smoothstep(0.42, 0.5, abs(fract(f.x * 9.0) - 0.5)) * 0.1 + step(abs(f.y - 0.5), 0.025) * 0.5;
    float gap = max(step(0.47, abs(f.x - 0.5)), step(0.455, abs(f.y - 0.5)));
    colour = mix(colour, vec3(0.42), wires);
    return vec4(mix(colour, vec3(0.16, 0.15, 0.14), gap), 1.0);
  }`;

/** Plates round a hull, with gaps between them, bolts, and marks of long use. `x` goes round it. */
const PLATES = /* glsl */ `
  // How far from the nearest gap, in shares of the whole.
  float gapAt(vec2 at) {
    float ring = floor(at.y * 4.0);
    float count = ring < 1.0 ? 5.0 : ring < 3.0 ? 10.0 : 20.0;
    float along = fract(at.x * count + 0.13 * ring);
    float across = fract(at.y * 4.0);
    return min(min(along, 1.0 - along) / count * 3.0, min(across, 1.0 - across) / 4.0);
  }`;
export const HULL_SHAPE = /* glsl */ `
  ${PLATES}
  float heightAt(vec2 at) {
    vec2 bolts = (fract(at * vec2(144.0, 49.0)) - 0.5) / vec2(1.6, 1.0);
    float near = smoothstep(0.005, 0.008, gapAt(at)) * (1.0 - smoothstep(0.012, 0.016, gapAt(at)));
    return 0.6 * smoothstep(0.0, 0.0024, gapAt(at)) + 0.25 * near * (1.0 - smoothstep(0.22, 0.32, length(bolts))) + 0.1 * tiledCloud(at, vec2(9.0, 4.0), 5, 2.0);
  }
  vec4 look(vec2 at) {
    vec2 step = vec2(1.0 / 1024.0, 1.0 / 512.0);
    vec2 slope = vec2(heightAt(at + vec2(step.x, 0.0)) - heightAt(at - vec2(step.x, 0.0)), heightAt(at + vec2(0.0, step.y)) - heightAt(at - vec2(0.0, step.y)));
    return vec4(normalize(vec3(-0.9 * slope, 1.0)) * 0.5 + 0.5, 1.0);
  }`;
export const HULL_LOOK = /* glsl */ `
  ${PLATES}
  vec4 look(vec2 at) {
    // Turned on a lathe, so that fine lines go round.
    float brushed = tiled(at * vec2(6.0, 240.0), vec2(6.0, 240.0), 1.0) * 0.5 + tiled(at * vec2(14.0, 110.0), vec2(14.0, 110.0), 2.0) * 0.5;
    float stains = tiledCloud(at, vec2(8.0, 3.0), 6, 5.0);
    float streaks = tiledCloud(at, vec2(60.0, 2.0), 4, 9.0);
    float ring = floor(at.y * 4.0) + 5.0 * floor(at.x * 5.0);
    float tone = 0.6 + 0.06 * brushed + 0.24 * stains + 0.12 * streaks + 0.05 * sin(ring * 9.7);
    tone *= mix(0.35, 1.0, smoothstep(0.0, 0.0028, gapAt(at)));
    return vec4(vec3(1.02, 1.0, 0.97) * clamp(tone, 0.05, 1.0), 1.0);
  }`;

/** Paint or powder coating on metal that has been handled for years: fine grain, scratches and smudges. */
export const WORN = /* glsl */ `
  vec4 look(vec2 at) {
    float grain = tiledCloud(at, vec2(120.0), 2, 1.0);
    float smudges = tiledCloud(at, vec2(4.0), 5, 4.0);
    float scratches = 0.0;
    for (int i = 0; i < 26; i++) {
      vec3 r = hash3(vec3(float(i), 3.0, 8.0));
      vec3 s = hash3(vec3(float(i), 19.0, 2.0));
      vec2 off = fract(at - r.xy + 0.5) - 0.5;
      float turn = 6.283 * r.z;
      vec2 along = vec2(cos(turn), sin(turn));
      float side = dot(off, vec2(-along.y, along.x)) + 0.6 * s.y * dot(off, along) * dot(off, along);
      scratches = max(scratches, (1.0 - smoothstep(0.0, 0.0012, abs(side))) * smoothstep(0.04 + 0.2 * s.x, 0.0, abs(dot(off, along))) * (0.3 + 0.7 * s.z));
    }
    float tone = 0.74 + 0.16 * grain + 0.3 * smudges;
    return vec4(vec3(clamp(tone + 0.35 * scratches, 0.0, 1.0)), 1.0);
  }`;
