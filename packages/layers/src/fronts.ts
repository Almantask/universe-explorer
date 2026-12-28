import { MeshLambertMaterial, type IUniform } from 'three';
import { FRONT, type Front } from './architect';
import { PLINTH } from './buildingTiles';
import { MATERIALS, type Material } from './buildings';
import { NO_DOOR, WALL_STEPS } from './buildingShapes';

const is = (front: Front) => `type == ${FRONT[front]}`;
const made = (material: Material) => `material == ${MATERIALS.indexOf(material)}`;

/**
 * The fronts of buildings. Windows, doors and joints are worked out for each pixel from where it is on
 * the wall, so they are sharp from any distance and take no memory. How wide the windows are, how
 * they are divided and so on differs from building to building. All of this is an illustration, not data.
 * `evening` is the share of the lights that people switch on in the evening which are on now.
 */
export function createFrontMaterial(evening: IUniform<number>): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.evening = evening;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 wall;\nattribute vec4 style;\nvarying vec3 vWall;\nflat varying vec4 vStyle;\nflat varying float vSeed;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWall = wall.xyz / ${WALL_STEPS.toFixed(1)};\nvStyle = style;\nvSeed = color.a;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vWall;
        flat varying vec4 vStyle;
        flat varying float vSeed;
        uniform float evening;
        float hashOf(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        /** 1 inside a stretch, 0 outside, with an edge as wide as a pixel. */
        float between(float x, float low, float high, float soft) {
          return clamp((x - low) / soft + 0.5, 0.0, 1.0) * clamp((high - x) / soft + 0.5, 0.0, 1.0);
        }
        float inside(vec2 p, vec2 low, vec2 high, vec2 soft) {
          return between(p.x, low.x, high.x, soft.x) * between(p.y, low.y, high.y, soft.y);
        }
        /** A joint at every whole number. Where it would be thinner than a pixel, only a trace of it is left. */
        float joint(float x, float half_, float soft) {
          float share = min(1.0, half_ * 2.0 / max(soft, 1e-5));
          return clamp((half_ - abs(fract(x + 0.5) - 0.5)) / max(soft, 1e-5) + 0.5, 0.0, 1.0) * (soft > 0.5 ? share : 1.0);
        }`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat lit = 0.0;\nvec3 lamp = vec3(0.0);\n${FRONTS}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lamp * lit;');
  };
  material.customProgramCacheKey = () => 'fronts';
  return material;
}

const FRONTS = /* glsl */ `
{
  int type = int(vStyle.x + 0.5);
  float storey = vStyle.y / 20.0;
  float bay = vStyle.z / 20.0;
  int material = int(mod(vStyle.w + 0.5, 128.0));
  bool shop = vStyle.w > 127.5;
  // Different for each building.
  float s1 = hashOf(vec2(vSeed * 255.0, 1.7));
  float s2 = hashOf(vec2(vSeed * 255.0, 5.3));
  float s3 = hashOf(vec2(vSeed * 255.0, 9.1));
  float s4 = hashOf(vec2(vSeed * 255.0, 13.9));

  vec2 metre = vec2(vWall.x * bay, vWall.y);
  vec2 soft = max(fwidth(metre), 1e-4);
  float pixel = max(soft.x, soft.y);
  float above = vWall.y - ${PLINTH.toFixed(2)};
  float room = vWall.z - ${PLINTH.toFixed(2)};
  vec3 paint = pow(diffuseColor.rgb, vec3(2.2));
  vec3 trim = mix(vec3(0.72, 0.70, 0.65), paint * 1.25, step(0.7, s4) * 0.6);
  if (s3 > 0.82) trim = vec3(0.10, 0.09, 0.08);

  // --- What the wall is made of ------------------------------------------------
  float close = 1.0 - smoothstep(0.02, 0.09, pixel);
  if (${made('brick')}) {
    vec2 brick = metre / vec2(0.25, 0.077);
    float row = floor(brick.y);
    brick.x += 0.5 * mod(row, 2.0);
    vec2 fuzz = soft / vec2(0.25, 0.077);
    float mortar = max(joint(brick.x, 0.024, fuzz.x), joint(brick.y, 0.08, fuzz.y));
    paint *= mix(1.0, 0.86 + 0.28 * hashOf(vec2(floor(brick.x), row)), close);
    paint = mix(paint, vec3(0.42, 0.39, 0.35), mortar * 0.55 * close);
  } else if (${made('boards')}) {
    bool upright = s1 < 0.35;
    float across = (upright ? metre.x : metre.y) / 0.16;
    float fuzz = (upright ? soft.x : soft.y) / 0.16;
    paint *= 1.0 - 0.4 * joint(across, 0.05, fuzz) * (1.0 - smoothstep(0.5, 1.5, fuzz));
    paint *= mix(1.0, 0.92 + 0.16 * hashOf(vec2(floor(across), 2.0)), 1.0 - smoothstep(0.5, 1.5, fuzz));
  } else if (${made('stone')}) {
    vec2 stone = metre / vec2(0.62, 0.31);
    float row = floor(stone.y);
    stone.x += 0.37 * mod(row, 3.0);
    vec2 fuzz = soft / vec2(0.62, 0.31);
    float seam = max(joint(stone.x, 0.012, fuzz.x), joint(stone.y, 0.022, fuzz.y)) * (1.0 - smoothstep(0.05, 0.25, pixel));
    paint *= mix(1.0, 0.9 + 0.2 * hashOf(vec2(floor(stone.x), row)), 1.0 - smoothstep(0.05, 0.25, pixel));
    paint *= 1.0 - 0.35 * seam;
  } else if (${made('metal')} && ${is('shed')}) {
    paint *= 1.0 - 0.22 * joint(metre.x / 0.3, 0.12, soft.x / 0.3) * (1.0 - smoothstep(0.1, 0.35, soft.x));
  }

  // --- Windows and doors ---------------------------------------------------------
  float column = floor(vWall.x);
  float level = floor(above / storey);
  // Metres from the middle of the window's share of the wall, and from the floor.
  vec2 p = vec2((vWall.x - column - 0.5) * bay, above - level * storey);
  // Only whole floors below the eaves.
  float fits = step(0.0, above) * step((level + 1.0) * storey, room + 0.3);
  float chance = hashOf(vec2(column + vSeed * 97.0, level + 3.0));
  float glass = 0.0;
  float frame = 0.0;
  /** Metres from the upper edge of the window, for the shade under it. */
  float under = 1.0;
  /** What is left of it from far away. */
  float share = 0.0;
  vec3 pane = vec3(0.045, 0.06, 0.075);
  bool hasDoors = vWall.x < ${NO_DOOR.toFixed(1)};

  if (${is('house')} || ${is('flats')} || ${is('panels')}) {
    float wide = min(bay - 0.5, ${is('panels')} ? 1.35 + 0.25 * s1 : 0.95 + 0.6 * s1);
    float low = 0.86 + 0.12 * s2;
    float high = min(storey - 0.3, low + (${is('panels')} ? 1.42 : 1.3 + 0.45 * s3));
    float some = 1.0;
    bool stairs = false;
    if (${is('house')}) {
      // Not every room of a house has a window on every side.
      some = step(0.16, chance);
      if (chance > 0.8 && level < 0.5) { wide = min(bay - 0.4, wide * 1.5); low = 0.45; }
      if (chance < 0.3) { wide *= 0.65; low += 0.35; }
    } else if (${is('panels')}) {
      // The same few panels again and again.
      float kind = mod(column, 3.0);
      if (kind > 1.5) wide = min(bay - 0.4, wide + 0.7);
      stairs = hasDoors && mod(column, 6.0) < 0.5;
    }
    bool door = hasDoors && level < 0.5 && (${is('house')} ? column == 0.0 : mod(column, 6.0) < 0.5);
    vec2 q = p;
    if (stairs && !door) {
      // Windows of the stairs lie between two floors.
      q.y = mod(above + storey * 0.5, storey);
      wide = 1.2;
      low = 0.95;
      high = 1.9;
    }
    if (door) {
      float half_ = ${is('house')} ? 0.5 : 0.85;
      float leaf = inside(p, vec2(-half_, -0.35), vec2(half_, 2.1), soft);
      frame = inside(p, vec2(-half_ - 0.1, -0.35), vec2(half_ + 0.1, 2.2), soft);
      vec3 wood = s2 < 0.35 ? vec3(0.16, 0.08, 0.04) : s2 < 0.6 ? vec3(0.05, 0.09, 0.07) : s2 < 0.8 ? vec3(0.17, 0.18, 0.19) : vec3(0.2, 0.05, 0.04);
      paint = mix(paint, trim, frame);
      paint = mix(paint, wood, leaf);
      glass = inside(p, vec2(-half_ * 0.6, 1.25), vec2(half_ * 0.6, 1.9), soft);
      under = 2.1 - p.y;
      frame = 0.0;
      some = 0.0;
    }
    if (some > 0.5) {
      float half_ = wide * 0.5;
      vec2 a = vec2(-half_, low);
      vec2 b = vec2(half_, high);
      // Old houses have rounded tops or a painted border around each window.
      float arch = s4 > 0.88 && !(${is('panels')}) ? 0.22 : 0.0;
      float top = high - arch * (q.x * q.x) / (half_ * half_);
      float border = s4 < 0.45 && !(${is('panels')}) ? 0.13 : 0.0;
      if (border > 0.0) paint = mix(paint, trim, inside(q, a - border, vec2(b.x + border, top + border), soft) * fits);
      // The sill sticks out and catches the light.
      paint = mix(paint, paint * 1.25 + 0.05, inside(q, vec2(a.x - 0.08, a.y - 0.07), vec2(b.x + 0.08, a.y), soft) * fits);
      float hole = inside(q, a, vec2(b.x, top), soft) * fits;
      frame = hole;
      float parts = wide > 1.7 ? 3.0 : wide > 0.8 ? 2.0 : 1.0;
      float rail = 0.055;
      float bars = 0.0;
      float along = (q.x + half_) / wide * parts;
      bars = joint(along, rail * parts / wide, soft.x * parts / wide);
      if (s2 > 0.55) bars = max(bars, between(q.y, mix(low, high, 0.7) - rail * 0.7, mix(low, high, 0.7) + rail * 0.7, soft.y));
      glass = inside(q, a + rail, vec2(b.x - rail, top - rail), soft) * fits * (1.0 - bars);
      under = top - q.y;
      share = 0.0;
      float cover = fits * wide * (high - low) / (bay * storey);
      share = cover * (${is('house')} ? 0.8 : 1.0);
    }
    if (${is('panels')}) {
      // Joints between the panels.
      float seams = max(joint(vWall.x, 0.018 / bay, soft.x / bay), joint(above / storey, 0.02 / storey, soft.y / storey));
      paint *= 1.0 - 0.38 * seams * step(0.0, above);
    } else if (s1 > 0.72 && ${is('flats')}) {
      // A moulding along each floor.
      paint = mix(paint, trim, between(p.y, storey - 0.16, storey, soft.y) * fits * 0.8);
    }
  } else if (${is('ribbon')}) {
    float low = 0.85;
    float high = min(storey - 0.4, 2.5);
    float band = between(p.y, low, high, soft.y) * fits;
    frame = band;
    float bars = max(joint(vWall.x * 2.0, 0.05 / bay, soft.x * 2.0 / bay), between(p.y, high - 0.6, high - 0.54, soft.y) * step(0.5, s2));
    glass = between(p.y, low + 0.05, high - 0.05, soft.y) * fits * (1.0 - bars);
    under = high - p.y;
    share = fits * (high - low) / storey;
    trim = s1 < 0.5 ? vec3(0.5, 0.5, 0.49) : vec3(0.08, 0.085, 0.09);
  } else if (${is('curtain')}) {
    float bars = max(joint(vWall.x, 0.035 / bay, soft.x / bay), max(joint(above / storey, 0.04 / storey, soft.y / storey), between(p.y, 0.86, 0.92, soft.y)));
    glass = (1.0 - bars) * step(0.0, above);
    frame = step(0.0, above);
    share = 0.9 * frame;
    trim = mix(vec3(0.09, 0.1, 0.11), vec3(0.45, 0.47, 0.48), step(0.55, s1));
    // In front of each floor the glass is blind, and it takes the colour of the building.
    pane = mix(pane, paint * 0.55, p.y < 0.86 ? 0.75 : 0.35);
    under = 1.0;
  } else if (${is('shed')}) {
    bool gate = hasDoors && mod(column, 4.0) < 0.5;
    float high = min(room - 0.4, 4.2);
    if (gate && room > 2.4) {
      vec2 half_ = vec2(min(bay * 0.42, 1.9), high);
      float leaf = inside(vec2(p.x, above), vec2(-half_.x, -0.35), half_, soft);
      paint = mix(paint, mix(vec3(0.42, 0.44, 0.45), vec3(0.1, 0.16, 0.24), step(0.5, s2)), leaf);
      paint *= 1.0 - 0.25 * leaf * joint(above / 0.55, 0.03, soft.y / 0.55);
    } else if (s3 > 0.4 && room > 3.0) {
      // A row of windows under the roof.
      float hole = inside(vec2(p.x, room - above), vec2(-bay * 0.38, 0.6), vec2(bay * 0.38, 1.7), soft);
      frame = hole;
      glass = hole * (1.0 - joint((p.x / bay + 0.5) * 4.0, 0.06, soft.x * 4.0 / bay));
      under = above - (room - 1.7) < 0.0 ? 1.0 : room - 0.6 - above;
      share = 0.0;
    }
  } else if (${is('church')}) {
    // Tall windows with pointed or round tops, each as high as the wall allows.
    float half_ = min(0.8, bay * 0.22);
    float low = min(2.2, room * 0.25);
    float high = max(low + 1.0, room * 0.82);
    float bend = s1 < 0.5 ? 1.0 : 1.7;
    float off = abs(p.x);
    float top = high - half_ * bend * (1.0 - sqrt(max(0.0, 1.0 - pow(off / half_, bend > 1.5 ? 1.3 : 2.0))));
    bool door = hasDoors && column == 0.0;
    float hole = between(p.x, -half_, half_, soft.x) * between(above, door ? -0.35 : low, door ? min(3.4, high) : top, soft.y) * step(1.5, room - 1.0);
    if (door) {
      paint = mix(paint, vec3(0.13, 0.07, 0.04), hole);
    } else {
      paint = mix(paint, trim, between(p.x, -half_ - 0.18, half_ + 0.18, soft.x) * between(above, low - 0.18, top + 0.18, soft.y) * step(1.5, room - 1.0) * 0.7);
      frame = hole;
      glass = hole * (1.0 - max(joint((p.x + half_) / half_, 0.03 / half_, soft.x / half_), 0.8 * joint(above / 0.7, 0.03, soft.y / 0.7)));
      under = top - above;
    }
  } else if (${is('garage')}) {
    if (hasDoors && room > 1.9) {
      float half_ = min(1.25, bay * 0.43);
      float leaf = inside(vec2(p.x, above), vec2(-half_, -0.35), vec2(half_, min(room - 0.25, 2.1)), soft);
      vec3 door = s2 < 0.4 ? vec3(0.4, 0.4, 0.38) : s2 < 0.7 ? vec3(0.17, 0.1, 0.06) : vec3(0.12, 0.16, 0.13);
      paint = mix(paint, door * (1.0 - 0.3 * joint(above / 0.42, 0.03, soft.y / 0.42)), leaf);
    }
  } else if (${is('attic')}) {
    // A window in a gable, as wide as there is room for. Here storey is how high the gable is.
    vec2 q = vec2(vWall.x, vWall.y - vWall.z);
    vec2 fuzz = max(fwidth(vWall.xy), 1e-4);
    float half_ = min(0.75, storey * 0.16);
    float low = max(0.35, storey * 0.16);
    float high = min(low + 1.35, storey * 0.6);
    if (storey > 5.0) q.x = abs(q.x) - half_ * 1.7;
    float hole;
    if (s4 > 0.75) {
      float radius = min(0.5, storey * 0.13);
      hole = 1.0 - smoothstep(radius - fuzz.y, radius + fuzz.y, length(vec2(vWall.x, q.y - low - radius)));
      glass = hole * (1.0 - joint(vWall.x, 0.03, fuzz.x));
    } else {
      hole = inside(q, vec2(-half_, low), vec2(half_, high), fuzz);
      glass = inside(q, vec2(-half_ + 0.055, low + 0.055), vec2(half_ - 0.055, high - 0.055), fuzz) * (1.0 - joint(q.x, 0.03, fuzz.x));
    }
    frame = hole;
    under = high - q.y;
    chance = s2;
    share = 0.0;
  } else if (${is('balcony')}) {
    float rail = 1.05;
    float slab = between(p.y, -0.02, 0.14, soft.y);
    bool glazed = hashOf(vec2(level + 11.0, vSeed * 61.0 + floor(vWall.y * 0.0))) < s3 * 0.8;
    float gap = between(p.y, rail, storey - 0.05, soft.y);
    // Railings are solid, or bars that one can see through.
    float bars = s2 < 0.6 ? 1.0 : 0.35 + 0.65 * joint(vWall.x * 22.0, 0.22, soft.x * 22.0 / bay);
    paint = mix(vec3(0.05), paint, bars);
    paint = mix(paint, vec3(0.5, 0.49, 0.47), slab);
    if (glazed) {
      frame = gap;
      trim = vec3(0.7);
      glass = gap * (1.0 - max(joint(vWall.x * 4.0, 0.06, soft.x * 4.0 / bay), between(p.y, storey - 0.12, storey, soft.y)));
      under = storey - 0.05 - p.y;
    } else {
      paint = mix(paint, paint * 0.12 + 0.012, gap);
    }
    chance = hashOf(vec2(level, vSeed * 40.0));
    share = 0.35;
  }

  if (shop && above < min(storey, 4.2) && above > -0.4 && ${is('attic')} == false) {
    // A shop: glass from the pavement up, with a sign over it.
    float high = min(storey, 4.2);
    float sign_ = between(above, high - 0.75, high - 0.15, soft.y);
    float unit = floor(column / 3.0);
    float colour = hashOf(vec2(unit, vSeed * 31.0));
    vec3 board = colour < 0.2 ? vec3(0.35, 0.05, 0.05) : colour < 0.4 ? vec3(0.04, 0.12, 0.25) : colour < 0.55 ? vec3(0.05, 0.2, 0.1) : colour < 0.7 ? vec3(0.45, 0.3, 0.05) : colour < 0.85 ? vec3(0.06) : vec3(0.6);
    paint = mix(paint, vec3(0.2, 0.2, 0.19), step(above, high));
    paint = mix(paint, board, sign_);
    float hole = between(p.x, -bay * 0.46, bay * 0.46, soft.x) * between(above, 0.25, high - 0.85, soft.y);
    frame = hole;
    trim = vec3(0.09);
    glass = between(p.x, -bay * 0.46 + 0.06, bay * 0.46 - 0.06, soft.x) * between(above, 0.32, high - 0.92, soft.y);
    under = high - 0.85 - above;
    share = 0.5;
    chance = fract(chance * 0.5 + 0.45);
  }

  // --- Put together ----------------------------------------------------------------
  // Too small to make out: an average instead of a shimmer.
  float blur = smoothstep(0.3, 0.75, max(soft.x / bay, soft.y / max(storey, 1.0)));
  frame = mix(frame, share, blur);
  glass = mix(glass, share * 0.82, blur);
  chance = mix(chance, 0.5, blur);
  // Curtains in some, and the sky mirrored in all of them, more of it further up.
  vec3 sky = mix(vec3(0.16, 0.2, 0.25), vec3(0.34, 0.42, 0.52), clamp(above / 40.0 + 0.35 * s2, 0.0, 1.0));
  pane = mix(pane, sky, 0.18 + 0.3 * fract(chance * 7.3));
  pane = mix(pane, vec3(0.42, 0.4, 0.36), step(0.72, chance) * 0.45 * (1.0 - blur));
  // The upper edge of the hole in the wall shades what is set back into it.
  float shade_ = mix(1.0, 0.45, (1.0 - smoothstep(0.0, 0.16, under)) * (1.0 - blur));
  paint = mix(paint, trim * shade_, frame);
  paint = mix(paint, pane * shade_, glass);

  // Splashes at the foot of the wall, the shade of the eaves, and stains in between.
  if (${is('balcony')} == false && ${is('attic')} == false) {
    float foot = 1.0 - smoothstep(0.0, 0.12, above);
    if (!(${is('blank')}) && !(${is('curtain')})) paint = mix(paint, paint * 0.55 + 0.035, foot * (1.0 - glass));
    paint *= mix(0.78, 1.0, smoothstep(-0.3, 2.2, vWall.y));
    float eaves = vWall.z - vWall.y;
    if (vWall.z > 0.0) paint *= mix(0.72, 1.0, smoothstep(0.0, 0.55, eaves + step(eaves, 0.0) * 9.0));
  }
  float stain = hashOf(floor(metre / vec2(0.7, 2.6) + vSeed * 50.0));
  paint *= 0.97 + 0.05 * stain * (1.0 - blur);

  // In the evening there is light in some of the windows. They go on and off one by one.
  float awake = ${is('shed')} || ${is('church')} ? 0.12 : ${is('curtain')} || ${is('ribbon')} ? 0.2 : 0.36;
  awake *= evening;
  // From far away, where single windows are too small, whole patches of a few pixels are lit or dark.
  float patch_ = exp2(ceil(log2(max(pixel * 2.0, 1.0))));
  float distant = step(hashOf(floor(metre / patch_) + vSeed * 53.0), awake);
  lit = glass * mix(step(fract(chance * 5.7 + s1), awake), 0.75 * distant + 0.1 * awake, blur);
  lamp = mix(vec3(1.0, 0.62, 0.28), vec3(0.95, 0.88, 0.72), fract(chance * 13.1)) * (0.45 + 0.5 * fract(chance * 3.9));
  diffuseColor.rgb = paint;
}
`;
