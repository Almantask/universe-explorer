import { Matrix2 } from 'three';

/**
 * How something that was scanned moved while it was alive. The scan is a still picture, so its places are shifted in it,
 * each to where it was at that moment. All of it starts from the scan as it is, and what is in the middle of the opening
 * stays there, because the camera goes along with it.
 */
export type Life = 'beats' | 'breathes' | 'throbs' | 'rots';

/** What went on in one of the pictures on the walls. Each knows its picture, and where in it things are. */
export type Act = 'pulses' | 'twinkles' | 'fires' | 'signals' | 'sweeps' | 'lashes' | 'slides' | 'feeds' | 'soaks';

const eased = (share: number) => {
  const part = Math.min(1, Math.max(0, share));
  return part * part * (3 - 2 * part);
};
/** From 1, while something is further away than this many metres, to 0. */
const beyond = (metres: number, near: number, far: number) => eased(Math.log(metres / near) / Math.log(far / near));

/** How far a heart has pulled itself together, from 0 to 1. At rest it beats about once a second, and works for a third of that. */
export function beat(seconds: number): number {
  const at = seconds % 1;
  return eased(at / 0.3) * (1 - eased((at - 0.34) / 0.22));
}
/** How full a lung is beyond its rest, from 0 to 1: 15 breaths a minute, and it takes longer to breathe out than in. */
export function breath(seconds: number): number {
  const at = seconds % 4;
  return at < 1.6 ? eased(at / 1.6) : 1 - eased((at - 1.6) / 2);
}
/** How far rot has come around the middle of the rotten part, in millimetres. It starts where it was in the scan, goes on for 4.8 days in 8 seconds, waits and starts anew. */
const ROTTEN = [18, 62] as const;
export function rot(seconds: number): number {
  const at = seconds % 12;
  return ROTTEN[0] + (ROTTEN[1] - ROTTEN[0]) * Math.min(1, at / 8);
}

/** How wide the pores of a leaf are, as a share of the usual: in the dark they close by half in 5.5 minutes, and in light they take 22 to open. 400 times faster. */
export function pores(seconds: number): number {
  const at = (seconds * 400) / 60 % 88;
  const shut = (minutes: number) => 0.5 ** (minutes / 5.5);
  return at < 22 ? shut(at) : 1 - ((1 - shut(22)) * (0.5 ** ((at - 22) / 22) - 0.125)) / 0.875;
}

/** The pumping chambers of a heart get a fifth shorter with each beat, and its fibres a tenth. What gets shorter gets thicker, because its volume stays the same. */
const [CHAMBERS, FIBRES] = [0.197, 0.105];
/** The way from the tip of the heart to its valves, and the way the fibres run in the wall, as angles from x. */
const [LONG_AXIS, FIBRES_RUN] = [1.24, -1.05];
/** Half a litre comes to two and a half, which makes everything in a lung longer by this share. */
const BREATHS = (3 / 2.5) ** (1 / 3) - 1;

export interface Alive {
  /** What was here at rest, for what lies around the middle, as a matrix. */
  strain: Matrix2;
  /** For the whole of it: how far it has gone, from 0 to 1, or in millimetres if it rots. */
  whole: number;
}

/** Seen from as far as this it lies still, and is one of many things on a bench. From here on only what is right in front of the camera has to be drawn anew. */
export const STILL_FROM = 0.238;
const MOVES_FROM = 0.18;
/** Whether all of something moves, seen from so many metres. */
export function lives(life: Life, metres: number): boolean {
  return metres < STILL_FROM && metres > { beats: 1e-6, breathes: 3.6e-4, throbs: 0.02, rots: 0.0071 }[life];
}

/** So many seconds after it began to move, seen from so many metres. */
export function alive(life: Life, seconds: number, metres: number): Alive {
  const strain = new Matrix2(1, 0, 0, 1);
  const much = 1 - beyond(metres, MOVES_FROM, STILL_FROM);
  if (life === 'beats') {
    // From afar one sees the whole chamber get shorter, and in the wall the fibres.
    const pull = much * beat(seconds) * beyond(metres, 1e-6, 2.2e-6);
    const far = beyond(metres, 0.012, 0.03);
    stretch(strain, LONG_AXIS, 1 / (1 - CHAMBERS * pull * far), 1);
    const short = 1 - FIBRES * pull * (1 - far);
    stretch(strain, FIBRES_RUN, 1 / short, Math.sqrt(short));
    return { strain, whole: pull * far };
  }
  if (life === 'breathes') {
    const wide = 1 / (1 + BREATHS * much * breath(seconds) * beyond(metres, 3.6e-4, 6e-4));
    strain.set(wide, 0, 0, wide);
    return { strain, whole: 0 };
  }
  return { strain, whole: life === 'throbs' ? much * beat(seconds) : ROTTEN[0] + much * (rot(seconds) - ROTTEN[0]) };
}

/** Stretches along a direction, and across it. */
function stretch(matrix: Matrix2, angle: number, along: number, across: number): void {
  const [x, y] = [Math.cos(angle), Math.sin(angle)];
  const [a, b, c, d] = matrix.elements as unknown as [number, number, number, number];
  const [p, q, r] = [along * x * x + across * y * y, (along - across) * x * y, along * y * y + across * x * x];
  // One after the other, in columns as three.js keeps them.
  matrix.set(a * p + c * q, a * q + c * r, b * p + d * q, b * q + d * r);
}

/** The widest picture of something that shrinks has to reach further, up to its edge. */
export const edgeOf = (life: Life | undefined): [number, number] => (life === 'beats' ? [0.466, 0.498] : [0.38, 0.49]);

/**
 * For the shaders of the whole thing, in millimetres: `before` tells what was at a place at rest, and `after` where that has got to.
 * Whatever is the same all over is in the matrix `strain`.
 */
export const lifeCode: Record<Life, string> = {
  // The valves come down to the tip, and what lies above them stretches, so that all of the heart hardly gets smaller.
  beats: /* glsl */ `
    const vec2 AXIS = vec2(${Math.cos(LONG_AXIS).toFixed(5)}, ${Math.sin(LONG_AXIS).toFixed(5)});
    const float VALVES = 30.0;
    const float TOP = 95.0;
    float shortened() { return 1.0 - ${CHAMBERS} * whole; }
    vec2 before(vec2 at) {
      at = strain * at;
      // The matrix has the chambers in it already, all the way up.
      float high = dot(at, AXIS);
      float now = high * shortened();
      float above = max(now - VALVES * shortened(), 0.0);
      float was = now > TOP ? now : above > 0.0 ? VALVES + above * (TOP - VALVES) / (TOP - VALVES * shortened()) : high;
      return at + AXIS * (was - high);
    }
    vec2 after(vec2 at) {
      float high = dot(at, AXIS);
      float now = high > TOP ? high : high > VALVES ? VALVES * shortened() + (high - VALVES) * (TOP - VALVES * shortened()) / (TOP - VALVES) : high * shortened();
      return inverse(strain) * (at + AXIS * (now / shortened() - high));
    }`,
  breathes: /* glsl */ `
    vec2 before(vec2 at) { return strain * at; }
    vec2 after(vec2 at) { return inverse(strain) * at; }`,
  // Blood rushes in, and what lies deep inside is pressed together around the hollows, twenty times as far here as in truth. Its rim stays.
  throbs: /* glsl */ `
    vec2 before(vec2 at) {
      vec2 off = (at - vec2(0.0, -50.0)) / 22.0;
      return at + 3.0 * whole * off * exp(0.5 - 0.5 * dot(off, off)) * smoothstep(8.0, 40.0, length(at));
    }
    vec2 after(vec2 at) { return at; }`,
  rots: /* glsl */ `
    vec2 before(vec2 at) { return at; }
    vec2 after(vec2 at) { return at; }
    // How much of the sound flesh here has gone bad. The edge of the rot is sharp, but not even.
    float rotten(vec3 at) {
      vec3 off = at - vec3(12.0, -15.0, 0.0);
      float far = length(off);
      vec3 way = off / max(far, 0.1);
      float edge = whole + min(1.0, 0.1 * (whole - ${ROTTEN[0].toFixed(1)})) * (2.2 * sin(3.0 * way.x + 5.0 * way.y + 1.0) + 1.4 * sin(9.0 * way.y - 4.0 * way.x + 6.0 * way.z));
      return smoothstep(${ROTTEN[0].toFixed(1)} - 0.5, ${ROTTEN[0].toFixed(1)}, far) * (1.0 - smoothstep(edge - 1.6, edge, far));
    }`,
};

/**
 * For the shader of the walls. Each gets `picture`, and `at` in it, from 0 to 1 from its left and from its top. It sets `off`, how far away
 * lies what is to be seen here, and `over`, a colour to lay over it and how much of that. `time` is in seconds.
 */
export const actCode: Record<Act, string> = {
  // An artery between two folds, wider with each beat, twenty times as much as in truth.
  pulses: /* glsl */ `
    vec2 way = at - vec2(0.505, 0.24);
    vec2 own = mat2(0.93, 0.37, -0.37, 0.93) * way / vec2(0.128, 0.07);
    float far = length(own);
    // It starts with the heart, and the pulse gets here a little later.
    float wide = 1.0 + 0.256 * pulse;
    float was = far < wide ? far / wide : mix(1.0, 1.75, clamp((far - wide) / (1.75 - wide), 0.0, 1.0));
    if (far < 1.75 && far > 0.0) off = way * (was / far - 1.0);`,
  // Cells in the grey matter, each only a dot. They send about one signal a second.
  twinkles: /* glsl */ `
    vec2 cells = at * 58.0;
    vec2 cell = floor(cells);
    vec2 luck = scatter(cell);
    float dot_ = 1.0 - smoothstep(0.12, 0.3, distance(fract(cells), 0.3 + 0.4 * luck));
    // Not in the fluid, nor in the skin of the brain.
    float grey = smoothstep(0.02, 0.07, at.y - 0.62 + 0.55 * at.x) * step(luck.x, 0.55);
    if (dot_ * grey > 0.0) over = vec4(1.0, 0.75, 0.28, 0.9 * dot_ * grey * spark(luck.y * 37.0 + luck.x, 1.0, 0.16));`,
  fires: /* glsl */ `
    const vec3 CELLS[10] = vec3[10](vec3(0.4, 0.41, 0.062), vec3(0.27, 0.6, 0.07), vec3(0.68, 0.49, 0.06), vec3(0.34, 0.74, 0.055), vec3(0.62, 0.7, 0.06), vec3(0.74, 0.74, 0.055), vec3(0.7, 0.82, 0.055), vec3(0.4, 0.85, 0.055), vec3(0.23, 0.91, 0.055), vec3(0.58, 0.94, 0.05));
    float glow = 0.0;
    for (int i = 0; i < 10; i++) {
      float far = distance(at, CELLS[i].xy) / CELLS[i].z;
      if (far < 1.5) glow = max(glow, (1.0 - smoothstep(0.55, 1.5, far)) * spark(float(i) * 7.31 + 1.0, 1.0, 0.18));
    }
    over = vec4(1.0, 0.75, 0.28, 0.62 * glow);`,
  // Branches cut across. All of what one sees of a branch lights up at once, because a signal is far longer than this picture is wide.
  signals: /* glsl */ `
    const vec4 FIBRES[13] = vec4[13](vec4(0.67, 0.155, 0.026, 0.032), vec4(0.805, 0.145, 0.03, 0.042), vec4(0.905, 0.1, 0.018, 0.02), vec4(0.05, 0.42, 0.024, 0.022), vec4(0.262, 0.317, 0.04, 0.022), vec4(0.385, 0.315, 0.01, 0.034), vec4(0.765, 0.597, 0.018, 0.024),
      vec4(0.592, 0.683, 0.016, 0.022), vec4(0.95, 0.497, 0.022, 0.024), vec4(0.043, 0.786, 0.042, 0.038), vec4(0.13, 0.812, 0.024, 0.016), vec4(0.92, 0.93, 0.018, 0.036), vec4(0.165, 0.235, 0.05, 0.05));
    float glow = 0.0;
    for (int i = 0; i < 13; i++) {
      vec2 way = (at - FIBRES[i].xy) / FIBRES[i].zw;
      float far = dot(way, way);
      if (far < 2.0) glow = max(glow, (1.0 - smoothstep(0.8, 1.4, far)) * spark(float(i) * 5.17 + 2.0, 5.0, 0.9));
    }
    // One lies lengthwise.
    const vec2 LONG[4] = vec2[4](vec2(0.295, 0.722), vec2(0.4, 0.755), vec2(0.56, 0.825), vec2(0.69, 0.853));
    for (int i = 0; i < 3; i++) {
      vec2 way = LONG[i + 1] - LONG[i];
      float far = distance(at, LONG[i] + way * clamp(dot(at - LONG[i], way) / dot(way, way), 0.0, 1.0));
      if (far < 0.026) glow = max(glow, (1.0 - smoothstep(0.012, 0.026, far)) * spark(99.0, 5.0, 0.8));
    }
    if (glow > 0.0) over = vec4(1.0, 0.72, 0.2, 0.8 * glow * smoothstep(0.12, 0.4, textureLod(picture, vec2(at.x, 1.0 - at.y), 2.0).g));`,
  // The fringe of an airway, a hundred micrometres of it. The cells below it stand still, and their edge has bays.
  sweeps: /* glsl */ `
    vec4 bays = (vec4(at.y) - vec4(0.14, 0.35, 0.48, 0.78)) / vec4(0.02, 0.035, 0.06, 0.05);
    float edge = 0.505 + dot(vec4(0.045, 0.085, 0.034, 0.105), exp(-bays * bays));
    off.y = 0.01 * (along * swing(MIDDLE, 0.0) - swing(100.0 * (edge - at.x), 100.0 * (at.y - 0.5)) * smoothstep(0.3, 0.42, at.x));`,
  // The same from close by, nine micrometres of it.
  lashes: /* glsl */ `
    float edge = 0.885 + 0.03 * (1.0 - smoothstep(0.0, 0.45, at.y)) - 0.19 * smoothstep(0.52, 0.92, at.y);
    off.y = (along * swing(MIDDLE, 0.0) - swing(9.0 * (edge - at.x), 9.0 * (at.y - 0.5))) / 9.0;`,
  // Tubes and fibres stay as long as they are. If the tail bends, they slip along each other, the more the further apart they are.
  slides: /* glsl */ `
    float slip = mix(mix(0.0, -0.27, smoothstep(0.15, 0.175, at.y)), mix(-0.183, -0.05, smoothstep(0.34, 0.41, at.y)), smoothstep(0.285, 0.3, at.y));
    slip = mix(mix(slip, 0.0, smoothstep(0.49, 0.5, at.y)), 0.17, smoothstep(0.5, 0.6, at.y)) * (1.0 - smoothstep(0.745, 0.785, at.y));
    // As far as if it bent by twenty degrees each way.
    off.x = -0.35 * slip * stroke(0.0);`,
  // Starch shrinks at night and grows by day, on the side where it touches the membranes.
  feeds: /* glsl */ `
    vec2 fix = vec2(0.5, 0.585);
    vec2 way = at - fix;
    float far = length(way);
    if (far > 0.0) {
      vec2 one = way / far;
      vec2 rest = fix - vec2(0.4, 0.85);
      // Where the way from the fixed place out of the grain of starch crosses its edge, which is almost an ellipse.
      const vec3 SHAPE = vec3(7.095, 10.524, 7.06);
      const vec2 SHIFT = vec2(0.2094, -1.7378);
      float a = SHAPE.x * one.x * one.x + SHAPE.y * one.x * one.y + SHAPE.z * one.y * one.y;
      float b = 2.0 * SHAPE.x * rest.x * one.x + SHAPE.y * (rest.x * one.y + rest.y * one.x) + 2.0 * SHAPE.z * rest.y * one.y + dot(SHIFT, one);
      float c = SHAPE.x * rest.x * rest.x + SHAPE.y * rest.x * rest.y + SHAPE.z * rest.y * rest.y + dot(SHIFT, rest) - 1.0;
      float edge = (sqrt(max(b * b - 4.0 * a * c, 0.0)) - b) / (2.0 * a);
      // Half a day in six seconds, and its volume goes down evenly.
      float night = abs(mod(time / 6.0 + 1.0, 2.0) - 1.0);
      float left = pow(1.0 - 0.94 * night, 1.0 / 3.0);
      float share = far / max(edge, 1e-4);
      float was = share < left ? share / left : mix(1.0, 2.6, clamp((share - left) / (2.6 - left), 0.0, 1.0));
      if (share < 2.6) off = way * (was / share - 1.0);
    }`,
  // Water in the gaps of the soil. After rain the wide ones run empty first, and the narrow ones hold on to it.
  soaks: /* glsl */ `
    vec2 where = vec2(at.x, 1.0 - at.y);
    float dark = 1.0 - smoothstep(0.012, 0.03, textureLod(picture, where, 1.0).r);
    if (dark > 0.0) {
      // How wide the gap is: what is still dark in smaller and smaller copies of the picture.
      float wide = 0.0;
      for (int i = 2; i < 7; i++) wide += 1.0 - smoothstep(0.012, 0.04, textureLod(picture, where, float(i)).r);
      // Two days in ten seconds, and then it rains again.
      float at_ = mod(time, 13.0);
      float dry = 5.3 * (at_ < 10.0 ? 1.0 - pow(1.0 - at_ / 10.0, 2.0) : 1.0 - (at_ - 10.0) / 3.0);
      float wet = smoothstep(-0.25, 0.25, 5.2 - dry - wide) * smoothstep(0.0, 1.0, time);
      over = vec4(0.04, 0.17, 0.33, 0.9 * dark * wet);
    }`,
};

/** What several of those above need. `along` is how far the camera goes along with the cilium in the middle, from 0 to 1, and `pulse` is `beat` from above. */
export const actHelpers = /* glsl */ `
  // How brightly something glows that sends a signal about every so many seconds, at a time that nobody can foresee.
  float spark(float one, float often, float lasts) {
    float at = time / often + fract(one * 0.6180);
    float since = (fract(at) - 0.6 * scatter(vec2(floor(at), one)).x) * often;
    return since < 0.0 ? 0.0 : smoothstep(0.0, 0.12 * lasts + 0.02, since) * exp(-since / lasts) * (1.0 - smoothstep(0.85, 1.0, fract(at)));
  }
  // So many micrometres from its cell is the place on a cilium that the way in leads to.
  const float MIDDLE = 3.47;
  // How far a cilium leans, from -1 to 1: over quickly, and slowly back. A wave runs along them, 110 micrometres long.
  float stroke(float along_) {
    float at = fract(time - along_ / 110.0);
    return min(time, 1.0) * (at < 0.35 ? -cos(at * ${(Math.PI / 0.35).toFixed(4)}) : cos((at - 0.35) * ${(Math.PI / 0.65).toFixed(4)}));
  }
  // How many micrometres it has gone at some distance from its cell. Its tip lags behind a little.
  float swing(float out_, float along_) {
    float far = clamp(out_, 0.0, 7.0);
    return 0.5 * far * stroke(along_ + 1.6 * far);
  }`;
