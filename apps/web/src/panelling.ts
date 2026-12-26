import { CanvasTexture, Color, LinearMipmapLinearFilter, MeshStandardMaterial, SRGBColorSpace, Vector4, type IUniform, type Texture, type WebGLRenderer } from 'three';
import { Darkroom } from './surfaces';

/**
 * What the panel of the ship is made of. Everything small on it, such as seams, screws, scales and worn paint, is drawn
 * onto a picture of the panel from above when the ship is built. Drawing the ship then only looks it up, so that all of
 * this detail costs no more than a blank panel.
 */

/** What a part is made of. */
export interface Finish {
  color: string;
  rough: number;
  metal: number;
  /** How uneven it is, how much of its paint has come off at the edges, and how small its pattern is. */
  grain: number;
  wear: number;
  fine?: number;
  /** How far its colour and shine differ from place to place, from years of hands and dust. */
  used?: number;
  /** Whether it shows what is drawn on the panel. Its geometry has to be in the place where it belongs, then. */
  drawn?: boolean;
}

/** Part of the panel as seen from above: x goes right, y away from whoever sits there. */
export interface Area {
  left: number;
  near: number;
  width: number;
  depth: number;
}

/** Coated metal from close by: how it slopes, how light it is, and where it is scratched. */
const COATED = /* glsl */ `
  float heightAt(vec2 at) { return 0.65 * tiled(at * 190.0, vec2(190.0), 1.0) + 0.35 * tiled(at * 97.0, vec2(97.0), 2.0); }
  vec4 look(vec2 at) {
    float step = 1.0 / 512.0;
    vec2 slope = vec2(heightAt(at + vec2(step, 0.0)) - heightAt(at - vec2(step, 0.0)), heightAt(at + vec2(0.0, step)) - heightAt(at - vec2(0.0, step)));
    float scratches = 0.0;
    for (int i = 0; i < 34; i++) {
      vec3 r = hash3(vec3(float(i), 3.0, 8.0));
      vec3 s = hash3(vec3(float(i), 19.0, 2.0));
      vec2 off = fract(at - r.xy + 0.5) - 0.5;
      float turn = 6.283 * r.z;
      vec2 along = vec2(cos(turn), sin(turn));
      float side = dot(off, vec2(-along.y, along.x)) + 0.6 * s.y * dot(off, along) * dot(off, along);
      scratches = max(scratches, (1.0 - smoothstep(0.0, 0.0016, abs(side))) * smoothstep(0.02 + 0.13 * s.x * s.x, 0.0, abs(dot(off, along))) * (0.25 + 0.75 * s.z));
    }
    float tone = 0.5 + 0.75 * tiledCloud(at, vec2(5.0), 6, 4.0) + 0.06 * heightAt(at);
    return vec4(clamp(0.5 + 0.9 * slope, 0.0, 1.0), clamp(tone, 0.0, 1.0), scratches);
  }`;

/** Turns what was drawn into slopes, how open to the light each place lies, and where the metal is bare. */
const DEVELOP = /* glsl */ `
  uniform sampler2D drawing;
  uniform vec2 pixel;
  vec4 look(vec2 at) {
    vec4 here = texture2D(drawing, at);
    vec2 slope = vec2(
      texture2D(drawing, at + vec2(pixel.x, 0.0)).r - texture2D(drawing, at - vec2(pixel.x, 0.0)).r,
      texture2D(drawing, at + vec2(0.0, pixel.y)).r - texture2D(drawing, at - vec2(0.0, pixel.y)).r);
    // What lies lower than all around it gets less light, close by and further away.
    float hollow = 2.4 * max(0.0, textureLod(drawing, at, 2.0).r - here.r);
    hollow += 1.5 * max(0.0, textureLod(drawing, at, 3.0).g - here.g) + 1.3 * max(0.0, textureLod(drawing, at, 4.5).g - here.g);
    return vec4(clamp(0.5 + slope, 0.0, 1.0), 1.0 - min(0.86, hollow), here.b);
  }`;

const VERTEX = /* glsl */ `
  varying vec3 place, side;
  varying vec2 tileAt;`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D pattern;
  uniform float grain, wear, fine, used;
  uniform vec3 lampLight, glow;
  uniform vec4 glowAt;
  uniform mat3 normalMatrix;
  varying vec3 place, side;
  varying vec2 tileAt;
  #ifdef DRAWN
    uniform sampler2D relief, print;
    uniform vec4 area;
  #endif`;

/** The colour, before any light falls on it. */
const COLOUR = /* glsl */ `
  vec4 tile = texture2D(pattern, tileAt * fine);
  tile.b = mix(0.5, tile.b, used);
  vec3 axes = abs(side);
  // Boxes only face in between their sides where they are rounded, which is where hands and sleeves rub. Corners that go round something do not count.
  float rounded = (1.0 - max(axes.x, max(axes.y, axes.z))) * smoothstep(0.1, 0.35, axes.z);
  float bare = wear * max(smoothstep(0.5, 0.62, 2.1 * rounded + 0.9 * (tile.b - 0.5)), 0.5 * tile.a);
  vec2 slope = grain * (tile.rg - 0.5);
  float open = 1.0;
  #ifdef DRAWN
    vec2 at = (place.xy - area.xy) / area.zw;
    vec4 cut = texture2D(relief, at);
    vec4 ink = texture2D(print, at);
    float top = smoothstep(0.55, 0.9, side.z);
    slope += 2.6 * top * (cut.rg - 0.5);
    open = mix(0.3 + 0.7 * smoothstep(-2.0, 13.0, place.z), cut.b, top);
    diffuseColor.rgb = diffuseColor.rgb * (1.0 - top * ink.a) + top * ink.rgb;
    bare = max(bare * (1.0 - top * 0.6 * ink.a), top * cut.a);
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.62 + 0.76 * tile.b), vec3(0.5, 0.49, 0.47) * (0.75 + 0.5 * tile.b), bare);`;

/** Each piece of the shader that comes with the material, and what goes after it. */
const CHANGES: readonly (readonly ['vertexShader' | 'fragmentShader', string, string])[] = [
  ['vertexShader', '#include <common>', VERTEX],
  ['vertexShader', '#include <begin_vertex>', 'place = position; side = normal; tileAt = uv;'],
  ['fragmentShader', '#include <common>', FRAGMENT],
  ['fragmentShader', '#include <color_fragment>', COLOUR],
  ['fragmentShader', '#include <roughnessmap_fragment>', 'roughnessFactor = mix(clamp(roughnessFactor + 0.34 * (0.5 - tile.b), 0.05, 1.0), 0.34, bare);'],
  ['fragmentShader', '#include <metalnessmap_fragment>', 'metalnessFactor = mix(metalnessFactor, 0.9, bare);'],
  [
    'fragmentShader',
    '#include <normal_fragment_maps>',
    /* glsl */ `
    vec3 push = axes.z >= max(axes.x, axes.y) ? vec3(slope, 0.0) : axes.x >= axes.y ? vec3(0.0, slope) : vec3(slope.x, 0.0, slope.y);
    normal = normalize(normalMatrix * (normalize(side) - push));`,
  ],
  [
    'fragmentShader',
    '#include <emissivemap_fragment>',
    /* glsl */ `
    #ifdef DRAWN
      // The strip of light along the far edge shines on what is near it, and so do the screens.
      float beam = exp(-max(0.0, glowAt.w - place.y) / 34.0) * (0.35 + 0.65 * max(0.0, side.y + 0.5 * side.z - 0.6 * slope.y));
      float around = max(0.0, length((place.xy - glowAt.xy)) - glowAt.z);
      totalEmissiveRadiance += open * diffuseColor.rgb * (lampLight * beam + glow * exp(-around / 13.0));
    #endif`,
  ],
  [
    'fragmentShader',
    '#include <aomap_fragment>',
    /* glsl */ `
    reflectedLight.indirectDiffuse *= open;
    reflectedLight.indirectSpecular *= open * open;
    reflectedLight.directDiffuse *= 0.4 + 0.6 * open;
    reflectedLight.directSpecular *= open;`,
  ],
];

/** What has been drawn on a panel, and where it lies. */
export interface Surface {
  relief: Texture;
  print: Texture;
  area: Vector4;
  /** A screen that shines on the panel: its middle, its radius, and after that where the strip of light is. */
  glowAt: Vector4;
}

/** Makes the materials of the ship, and keeps the pictures that they look at. */
export class Panelling {
  /** The strip of light at the far edge, and what it lights up. */
  readonly lampLight: IUniform<Color> = { value: new Color() };
  private readonly shared: Record<string, IUniform>;
  private readonly darkroom: Darkroom;

  constructor(gl: WebGLRenderer) {
    this.darkroom = new Darkroom(gl);
    this.shared = {
      pattern: { value: this.darkroom.tile(COATED, 512) },
      relief: { value: null },
      print: { value: null },
      area: { value: new Vector4(0, 0, 1, 1) },
      lampLight: this.lampLight,
      glow: { value: new Color('#2a9fd0').multiplyScalar(0.55) },
      glowAt: { value: new Vector4() },
    };
  }

  material({ color, rough, metal, grain, wear, fine = 1, used = 1, drawn = false }: Finish): MeshStandardMaterial {
    const material = new MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    if (drawn) material.defines = { ...material.defines, DRAWN: '' };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.shared, { grain: { value: grain }, wear: { value: wear }, fine: { value: fine }, used: { value: used } });
      for (const [stage, after, code] of CHANGES) shader[stage] = shader[stage].replace(after, `${after}\n${code}`);
    };
    material.customProgramCacheKey = () => `panelling ${drawn}`;
    return material;
  }

  /** Turns a drawing into what the materials need of it. */
  develop({ relief, print, area }: Engraving, glowAt: Vector4): Surface {
    const drawing = new CanvasTexture(relief.canvas);
    drawing.minFilter = LinearMipmapLinearFilter;
    const { width, height } = relief.canvas;
    const slopes = this.darkroom.tile(DEVELOP, width, height, { drawing: { value: drawing }, pixel: { value: { x: 1 / width, y: 1 / height } } });
    drawing.dispose();
    const paint = new CanvasTexture(print.canvas);
    paint.colorSpace = SRGBColorSpace;
    paint.premultiplyAlpha = true;
    paint.minFilter = LinearMipmapLinearFilter;
    paint.anisotropy = 4;
    return { relief: slopes, print: paint, area: new Vector4(area.left, area.near, area.width, area.depth), glowAt };
  }

  /** Puts it on everything that is made of these materials. */
  show(surface: Surface): void {
    for (const name of ['relief', 'print', 'area', 'glowAt'] as const) this.shared[name]!.value = surface[name];
  }
}

/** The most pixels that a drawing is wide. */
const WIDEST = 2048;
const FONT = '600 1px "Helvetica Neue", Arial, sans-serif';
/** Paint for lettering and scales. */
export const WHITE = 'rgb(214 218 216 / 0.86)';
export const FAINT = 'rgb(200 206 206 / 0.5)';
const BLACK = 'rgb(8 9 11 / 0.9)';

type Outline = (pen: CanvasRenderingContext2D) => void;

export const box =
  (x: number, y: number, width: number, depth: number, round = 0): Outline =>
  (pen) =>
    pen.roundRect(x - width / 2, y - depth / 2, width, depth, round);
export const disc =
  (x: number, y: number, radius: number): Outline =>
  (pen) =>
    pen.arc(x, y, radius, 0, 2 * Math.PI);

/**
 * A drawing of the panel from above, in the same measures as the panel itself. One picture holds its colours. The other
 * holds, as red, green and blue, how far something sticks out a little, how tall the parts on it are, and bare metal.
 */
export class Engraving {
  readonly area: Area;
  readonly relief: CanvasRenderingContext2D;
  readonly print: CanvasRenderingContext2D;

  constructor(area: Area, sharpness: number) {
    this.area = area;
    const scale = Math.min(sharpness, WIDEST / area.width);
    const [relief, print] = [0, 1].map(() => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [Math.round(area.width * scale), Math.round(area.depth * scale)];
      const pen = canvas.getContext('2d')!;
      pen.setTransform(scale, 0, 0, -scale, -area.left * scale, (area.near + area.depth) * scale);
      return pen;
    }) as [CanvasRenderingContext2D, CanvasRenderingContext2D];
    relief.fillStyle = 'rgb(128 0 0)';
    relief.fillRect(area.left, area.near, area.width, area.depth);
    [this.relief, this.print] = [relief, print];
  }

  private inRelief(mode: GlobalCompositeOperation, colour: string, outline: Outline, width?: number): void {
    const { relief: pen } = this;
    pen.globalCompositeOperation = mode;
    pen.beginPath();
    outline(pen);
    if (width === undefined) {
      pen.fillStyle = colour;
      pen.fill();
    } else {
      pen.strokeStyle = colour;
      pen.lineWidth = width;
      pen.stroke();
    }
  }

  /** Cuts a groove along an outline, or all of the inside of it. `depth` is from 0 to 1. */
  cut(outline: Outline, depth: number, width?: number): void {
    this.inRelief('multiply', `rgb(${255 * (1 - depth)} 255 255)`, outline, width);
  }

  /** Lets something stick out a little. */
  lift(outline: Outline, height: number, width?: number): void {
    this.inRelief('lighter', `rgb(${127 * height} 0 0)`, outline, width);
  }

  /** Says that a part stands there, from 0 to 1 as tall, so that it gets dark at its foot. */
  stand(outline: Outline, height: number): void {
    this.inRelief('lighten', `rgb(0 ${255 * height} 0)`, outline);
  }

  /** Bares the metal. */
  bare(outline: Outline, much: number, width?: number): void {
    this.inRelief('lighten', `rgb(0 0 ${255 * much})`, outline, width);
  }

  paint(outline: Outline, colour: string, width?: number): void {
    const { print: pen } = this;
    pen.beginPath();
    outline(pen);
    if (width === undefined) {
      pen.fillStyle = colour;
      pen.fill();
    } else {
      pen.strokeStyle = colour;
      pen.lineWidth = width;
      pen.stroke();
    }
  }

  line(from: readonly [number, number], to: readonly [number, number], colour: string, width: number): void {
    this.paint((pen) => (pen.moveTo(...from), pen.lineTo(...to)), colour, width);
  }

  /** Small lettering, cut into the panel and filled with paint. */
  label(text: string, x: number, y: number, size: number, { colour = WHITE, align = 'center' as CanvasTextAlign, turn = 0 } = {}): void {
    for (const [pen, style] of [[this.print, colour], [this.relief, 'rgb(170 255 255)']] as const) {
      pen.save();
      pen.globalCompositeOperation = pen === this.relief ? 'multiply' : 'source-over';
      pen.translate(x, y);
      pen.rotate(turn);
      // Seen at an angle, letters have to be a little taller to look right.
      pen.scale(size, -size / 0.84);
      pen.font = FONT;
      pen.letterSpacing = '0.06px';
      pen.textAlign = align;
      pen.textBaseline = 'middle';
      pen.fillStyle = style;
      pen.fillText(text, 0, 0);
      pen.restore();
    }
  }

  /** A dark plate for lettering that the page puts there. */
  placard(x: number, y: number, width: number, depth: number): void {
    this.paint(box(x, y, width, depth, 2.5), 'rgb(20 23 27 / 0.94)');
    this.paint(box(x, y, width - 1.6, depth - 1.8, 2), 'rgb(190 196 200 / 0.35)', 0.6);
    this.cut(box(x, y, width, depth, 2.5), 0.35, 0.9);
  }

  /** A screw in a dip, with a cross in its head. No two of them are turned the same way. */
  screw(x: number, y: number, radius: number): void {
    this.cut(disc(x, y, radius * 1.42), 0.4);
    this.lift(disc(x, y, radius), 0.42);
    this.lift(disc(x, y, radius * 0.66), 0.2);
    this.paint(disc(x, y, radius * 1.35), 'rgb(10 11 13 / 0.55)', radius * 0.3);
    this.bare(disc(x, y, radius), 0.85);
    const turn = (12.9898 * x + 78.233 * y) % Math.PI;
    for (const way of [turn, turn + Math.PI / 2]) {
      const [across, down] = [0.62 * radius * Math.cos(way), 0.62 * radius * Math.sin(way)];
      const slot: Outline = (pen) => (pen.moveTo(x - across, y - down), pen.lineTo(x + across, y + down));
      this.cut(slot, 0.6, radius * 0.34);
      this.paint(slot, BLACK, radius * 0.3);
    }
  }

  /** Yellow and black stripes inside an outline. */
  stripes(outline: Outline, across: number): void {
    const { print: pen, area } = this;
    pen.save();
    pen.beginPath();
    outline(pen);
    pen.clip('evenodd');
    pen.fillStyle = '#c99a1c';
    pen.fillRect(area.left, area.near, area.width, area.depth);
    pen.fillStyle = '#141414';
    for (let x = area.left - area.depth; x < area.left + area.width; x += 2 * across) {
      pen.beginPath();
      for (const [right, up] of [[0, 0], [across, 0], [across + area.depth, area.depth], [area.depth, area.depth]] as const) pen.lineTo(x + right, area.near + up);
      pen.fill();
    }
    pen.restore();
  }
}
