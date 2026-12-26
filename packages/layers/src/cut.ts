import { OPENING_SLOPE } from './crystal';

/**
 * How a solid breaks. Crystals such as salt split along flat steps, glass and quartz in shells, iron tears and leaves
 * small bowls behind, and wood parts into fibres.
 */
export type Cut = 'steps' | 'shells' | 'bowls' | 'fibres';

/**
 * A broken surface looks much the same at every size, from a tenth of a millimetre down to a few nanometres. So its shape is put
 * together out of four sizes, always those that fit the view, and it never gets blurred on the way in.
 *
 * `broken` gets a place in micrometres from the middle of the opening, and how far it is from the camera. It says how high the surface is there,
 * in micrometres, and how much brighter it is than the rest.
 */
export const cutCode = /* glsl */ `
  // One size of it: height and brightness, both from 0 to 1 or a little beyond. 'at' counts in that size, and 'thin' is a few pixels.
  vec2 cut_steps(vec2 at, float thin, float seed) {
    // Large flat faces. Here and there a slab broke off, long and narrow or wide, and its sides run along the crystal.
    vec2 cell = at * vec2(0.16, 0.31);
    float row = floor(cell.y);
    cell.x = cell.x * (0.5 + 1.3 * scatter(vec2(row, seed + 3.0)).x) + 9.0 * scatter(vec2(row, seed)).x;
    vec2 luck = scatter(floor(cell) + seed);
    vec2 part = fract(cell);
    vec2 border = min(part, 1.0 - part) / vec2(0.16, 0.31);
    float gone = step(0.58, luck.x);
    float bevel = smoothstep(0.0, 0.05 + 2.0 * thin, min(border.x, border.y));
    // The way down to the middle is a stair, with its edges along the crystal too.
    float stair = fract(0.55 * max(abs(at.x), abs(at.y)) * ${OPENING_SLOPE.toFixed(4)} + 0.31);
    float riser = 0.03 + thin;
    float high = stair < 1.0 - riser ? stair / (1.0 - riser) : (1.0 - stair) / riser;
    return vec2(-1.5 * high - 0.3 * gone * bevel * (0.4 + luck.y), 0.5 - 0.22 * gone * bevel * luck.y + 0.16 * (1.0 - bevel) * step(0.58, luck.x) + 0.12 * (stair - 0.5));
  }
  vec2 cut_shells(vec2 at, float thin, float seed) {
    // Each hit left a shallow bowl, with ripples that run away from it.
    vec4 shell = patches(at * 0.31 + seed, 0.95);
    float far = shell.w;
    float ripple = sin(34.0 * far * (1.0 + 0.4 * far) + 6.0 * scatter(shell.xy + 1.0).x) * smoothstep(0.0, 0.12, shell.z);
    return vec2(1.5 * far * far + 0.012 * ripple * smoothstep(0.1, 0.5, far), 0.5 + 0.35 * (scatter(shell.xy).y - 0.5) + 0.1 * ripple * far);
  }
  vec2 cut_bowls(vec2 at, float thin, float seed) {
    vec4 bowl = patches(at * 0.45 + seed, 0.9);
    // Between two bowls a thin edge was pulled up before it tore.
    float edge = 1.0 - smoothstep(0.0, 0.1, bowl.z);
    return vec2(1.15 * bowl.w * bowl.w + 0.16 * edge, 0.24 + 0.75 * bowl.w + 0.3 * edge);
  }
  vec2 cut_fibres(vec2 at, float thin, float seed) {
    vec2 along = mat2(0.906, 0.423, -0.423, 0.906) * at + seed;
    along.y += 0.5 * waves(vec2(along.x * 0.09, along.y * 0.2));
    float row = along.y * 0.8;
    float round_ = abs(fract(row) - 0.5);
    float luck = scatter(vec2(floor(row), seed)).x;
    // Each lies higher in some places than in others, and dives below its neighbours.
    float rises = waves(vec2(along.x * 0.11 + 9.0 * luck, floor(row) * 3.0 + seed));
    float high = 2.0 * sqrt(max(0.25 - round_ * round_, 0.0));
    return vec2((0.35 + 0.75 * rises) * high, 0.1 + 0.55 * high * (0.45 + 0.55 * rises) + 0.2 * luck);
  }

  // Which way a surface faces that is so many micrometres higher or lower here. 'at' and 'unit' are as in 'finish'.
  vec3 leaning(vec3 normal, vec3 at, float unit, float high) {
    vec3 dx = dFdx(at) * unit;
    vec3 dy = dFdy(at) * unit;
    vec3 one = cross(dy, normal);
    float area = dot(dx, one);
    return normalize(abs(area) * normal - sign(area) * (dFdx(high) * one + dFdy(high) * cross(normal, dx)));
  }

  vec2 broken(vec2 place, float away) {
    // About a pixel.
    float pixel = log2(away * 0.0012) * 0.5;
    float base = floor(pixel);
    float part = pixel - base;
    vec2 found = vec2(0.0);
    for (int i = 0; i < 4; i++) {
      float step_ = base + 2.0 + float(i);
      float size = exp2(2.0 * step_);
      // The smallest fades in, and the largest out. Among the atoms there is none of it left.
      float within = float(i) - part;
      float there = min(1.0, within + 1.0) * min(1.0, 3.0 - within) * mix(FINE, 1.0, smoothstep(0.0, 2.0, within)) * smoothstep(0.0009, 0.0036, size);
      if (there <= 0.0) continue;
      vec2 one = CUT(place / size, away * 0.004 / size, mod(step_, 17.0) * 3.7);
      found += there * vec2(size * one.x * 0.5, one.y - 0.5);
    }
    return found;
  }
`;
