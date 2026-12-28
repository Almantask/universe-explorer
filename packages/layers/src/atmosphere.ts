import { ClampToEdgeWrapping, DataTexture, HalfFloatType, LinearFilter, RGBAFormat, DataUtils } from 'three';

/**
 * How sunlight is scattered in the air, from measured properties of the air. Molecules
 * scatter blue light most, which makes the sky blue and the low Sun red. Dust and
 * droplets scatter all colours, mostly onwards, which makes the glow around the Sun.
 * Ozone takes out orange, which keeps the sky blue after sunset.
 *
 * The method is that of S. Hillaire, "A Scalable and Production Ready Sky and Atmosphere
 * Rendering Technique" (2020), after E. Bruneton and F. Neyret (2008), and so are the numbers, but
 * for light of 620, 550 and 450 nanometres. Theirs is for a deeper red, which ozone hardly takes out, and after sunset that looks purple.
 * Lengths here are in kilometres and light is given as red, green and blue, as a share of the sunlight above the air.
 */
export type Light = [red: number, green: number, blue: number];

const GROUND = 6371;
/** Above this there is next to no air. */
export const AIR_TOP = 100;
/** Scattered per kilometre by the molecules at sea level. */
const MOLECULES: Light = [8.31e-3, 13.558e-3, 30.7e-3];
/** The same for dust and droplets in clear air, and how much of it they take away. */
const DUST = 3.996e-3;
const DUST_LOSS = 8.396e-3;
/** Taken away by ozone where there is most of it. */
const OZONE: Light = [2.25e-3, 1.881e-3, 0.097e-3];
/** How far up molecules and dust thin out by a factor of e. */
const MOLECULES_HIGH = 8;
const DUST_HIGH = 1.2;
/** The share of its light that average ground sends back. */
const GROUND_SHINE = 0.3;
/** How much dust scatters light onwards rather than to the sides. */
const ONWARDS = 0.8;

const RADIAN = Math.PI / 180;
/** Half the width of the Sun in the sky. */
const SUN_WIDTH = 0.2666 * RADIAN;

const PASSED_WIDE = 128;
const PASSED_HIGH = 32;
const SPREAD_WIDE = 32;
const SPREAD_HIGH = 8;
/** The table of what is scattered many times starts with the Sun this far below the horizon. */
const SPREAD_FROM = -18 * RADIAN;
const PASSED_STEPS = 40;
const SPREAD_STEPS = 16;
/** Along each line of sight. More of them near its start, where the air is thickest. */
const STEPS = 20;

const molecules = (height: number) => Math.exp(-height / MOLECULES_HIGH);
const dust = (height: number) => Math.exp(-height / DUST_HIGH);
const ozone = (height: number) => Math.max(0, 1 - Math.abs(height - 25) / 15);
const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** How far the horizon lies below level from up there, as an angle. */
export const dipAt = (height: number): number => Math.atan2(Math.sqrt(Math.max(0, height) * (2 * GROUND + Math.max(0, height))), GROUND);

/** How far it is from a height, in a direction with this sine of its altitude, to the ground, or else to where the air ends. */
function reach(height: number, sine: number): number {
  const from = GROUND + height;
  const along = from * sine;
  const toGround = along ** 2 - from ** 2 + GROUND ** 2;
  if (sine < 0 && toGround > 0) return -along - Math.sqrt(toGround);
  return -along + Math.sqrt(Math.max(0, along ** 2 - from ** 2 + (GROUND + AIR_TOP) ** 2));
}

/** The height a distance further on, and the sine of the altitude of something there that is infinitely far away in a direction. */
const heightAlong = (height: number, sine: number, distance: number) => Math.sqrt((GROUND + height) ** 2 + distance ** 2 + 2 * (GROUND + height) * sine * distance) - GROUND;

/** A table with four numbers in each place, that is smooth in between. */
class Table {
  readonly values: Float32Array;

  constructor(
    readonly wide: number,
    readonly high: number,
    of: (x: number, y: number) => Light,
  ) {
    this.values = new Float32Array(wide * high * 4);
    for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) this.values.set([...of(i / (wide - 1), j / (high - 1)), 1], (j * wide + i) * 4);
  }

  at(x: number, y: number): Light {
    const [u, v] = [clamp(x) * (this.wide - 1), clamp(y) * (this.high - 1)];
    const [i, j] = [Math.min(this.wide - 2, Math.floor(u)), Math.min(this.high - 2, Math.floor(v))];
    const [s, t] = [u - i, v - j];
    const value = (k: number) => {
      const low = (j * this.wide + i) * 4 + k;
      const high = low + this.wide * 4;
      return (this.values[low]! * (1 - s) + this.values[low + 4]! * s) * (1 - t) + (this.values[high]! * (1 - s) + this.values[high + 4]! * s) * t;
    };
    return [value(0), value(1), value(2)];
  }

  texture(): DataTexture {
    const half = Uint16Array.from(this.values, (value) => DataUtils.toHalfFloat(value));
    const texture = new DataTexture(half, this.wide, this.high, RGBAFormat, HalfFloatType);
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
    texture.needsUpdate = true;
    return texture;
  }
}

let made: { passed: Table; spread: Table } | null = null;
/** Worked out once, when first needed. */
const tables = () => {
  if (made) return made;
  const passed = new Table(PASSED_WIDE, PASSED_HIGH, throughAir);
  made = { passed, spread: new Table(SPREAD_WIDE, SPREAD_HIGH, (x, y) => manyTimes(passed, x, y)) };
  return made;
};
export const airTextures = () => ({ passed: tables().passed.texture(), spread: tables().spread.texture() });

function throughAir(x: number, y: number): Light {
  const height = AIR_TOP * y ** 2;
  const sine = Math.sin(x ** 2 * (Math.PI / 2 + dipAt(height)) - dipAt(height));
  // Never through the ground: what is below the horizon is left out when the table is read.
  const from = GROUND + height;
  const distance = -from * sine + Math.sqrt(Math.max(0, (from * sine) ** 2 - from ** 2 + (GROUND + AIR_TOP) ** 2));
  const depth = [0, 0, 0];
  for (let i = 0; i < PASSED_STEPS; i++) {
    const [a, b] = [(i / PASSED_STEPS) ** 2, ((i + 1) / PASSED_STEPS) ** 2];
    const at = Math.max(0, heightAlong(height, sine, ((a + b) / 2) * distance));
    const [m, d, o] = [molecules(at), dust(at), ozone(at)];
    for (const k of [0, 1, 2] as const) depth[k]! += (MOLECULES[k] * m + DUST_LOSS * d + OZONE[k] * o) * (b - a) * distance;
  }
  return depth.map((value) => Math.exp(-value)) as Light;
}

/** What is left of the light of something at an altitude, seen from a height, or of the part of the Sun that is above the horizon. */
function sunlight(passed: Table, height: number, altitude: number): Light {
  const dip = dipAt(height);
  const above = altitude + dip;
  const risen = clamp((above + SUN_WIDTH) / (2 * SUN_WIDTH));
  if (risen === 0) return [0, 0, 0];
  const part = risen * risen * (3 - 2 * risen);
  return passed.at(Math.sqrt(clamp(above / (Math.PI / 2 + dip))), Math.sqrt(clamp(height / AIR_TOP))).map((value) => value * part) as Light;
}

/** What is left of sunlight on its way to a height in kilometres, with the Sun at an altitude in radians. */
export const sunlightAt = (height: number, altitude: number): Light => sunlight(tables().passed, height, altitude);

/** The fourth root of the light that has been scattered more than once, taken to come evenly from all sides. */
function manyTimes(passed: Table, x: number, y: number): Light {
  const height = AIR_TOP * y ** 2 + 0.01;
  const sun = SPREAD_FROM + x ** 2 * (Math.PI / 2 - SPREAD_FROM);
  const second = [0, 0, 0];
  const again = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < 8; i++) {
    // Evenly over the sphere.
    const sine = (i + 0.5) / 4 - 1;
    for (let j = 0; j < 4; j++) {
      const [once, passedOn] = alongRay(passed, height, sun, sine, ((j + 0.5) * Math.PI) / 4, SPREAD_STEPS);
      for (const k of [0, 1, 2] as const) {
        second[k]! += once[k];
        again[k]! += passedOn[k];
      }
      count++;
    }
  }
  // Its fourth root, because it spans so many sizes that a texture could not hold it.
  return second.map((value, k) => (value / count / (1 - again[k]! / count)) ** 0.25) as Light;
}

/** What comes along a line of sight if all is scattered evenly to all sides, and the share of a glow all around that would do so. */
function alongRay(passed: Table, height: number, sun: number, sine: number, azimuth: number, steps: number): [Light, Light] {
  const cosine = Math.sqrt(1 - sine ** 2);
  const towards = sine * Math.sin(sun) + cosine * Math.cos(sun) * Math.cos(azimuth);
  const distance = reach(height, sine);
  const left: Light = [1, 1, 1];
  const once: Light = [0, 0, 0];
  const on: Light = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const [a, b] = [(i / steps) ** 2 * distance, ((i + 1) / steps) ** 2 * distance];
    const t = (a + b) / 2;
    const at = Math.max(0, heightAlong(height, sine, t));
    const sunThere = Math.asin(Math.min(1, Math.max(-1, ((GROUND + height) * Math.sin(sun) + t * towards) / (GROUND + at))));
    const light = sunlight(passed, at, sunThere);
    const [m, d, o] = [molecules(at), dust(at), ozone(at)];
    for (const k of [0, 1, 2] as const) {
      const scattered = MOLECULES[k] * m + DUST * d;
      const lost = MOLECULES[k] * m + DUST_LOSS * d + OZONE[k] * o;
      const passes = Math.exp(-lost * (b - a));
      const share = (scattered * (1 - passes)) / lost;
      once[k] += (left[k] * light[k] * share) / (4 * Math.PI);
      on[k] += left[k] * share;
      left[k] *= passes;
    }
  }
  const from = GROUND + height;
  if (sine < 0 && (from * sine) ** 2 - from ** 2 + GROUND ** 2 > 0) {
    const sineThere = ((GROUND + height) * Math.sin(sun) + distance * towards) / GROUND;
    const light = sunlight(passed, 0, Math.asin(Math.min(1, Math.max(-1, sineThere))));
    for (const k of [0, 1, 2] as const) once[k] += (left[k] * light[k] * Math.max(0, sineThere) * GROUND_SHINE) / Math.PI;
  }
  return [once, on];
}

/** How much molecules send in a direction this far from where the light was going, and the same for dust. */
const byMolecules = (cosine: number) => (3 / (16 * Math.PI)) * (1 + cosine ** 2);
const byDust = (cosine: number) =>
  ((3 / (8 * Math.PI)) * (1 - ONWARDS ** 2) * (1 + cosine ** 2)) / ((2 + ONWARDS ** 2) * (1 + ONWARDS ** 2 - 2 * ONWARDS * cosine) ** 1.5);

/**
 * How bright the sky is from a height in kilometres, with the Sun at an altitude, in a direction
 * that is at an altitude itself and this far round from the Sun, all in radians. The shader does the same.
 */
export function skyLight(height: number, sun: number, altitude: number, azimuth: number): Light {
  const { passed, spread } = tables();
  const above = Math.max(altitude, -dipAt(height) + 1e-4);
  const [sine, cosine] = [Math.sin(above), Math.cos(above)];
  const towards = sine * Math.sin(sun) + cosine * Math.cos(sun) * Math.cos(azimuth);
  const [toMolecules, toDust] = [byMolecules(towards), byDust(towards)];
  const distance = reach(height, sine);
  const left: Light = [1, 1, 1];
  const seen: Light = [0, 0, 0];
  for (let i = 0; i < STEPS; i++) {
    const [a, b] = [(i / STEPS) ** 2 * distance, ((i + 1) / STEPS) ** 2 * distance];
    const t = (a + b) / 2;
    const at = Math.max(0, heightAlong(height, sine, t));
    const sunThere = Math.asin(Math.min(1, Math.max(-1, ((GROUND + height) * Math.sin(sun) + t * towards) / (GROUND + at))));
    const light = sunlight(passed, at, sunThere);
    const around = sunThere < SPREAD_FROM ? [0, 0, 0] : spread.at(Math.sqrt((sunThere - SPREAD_FROM) / (Math.PI / 2 - SPREAD_FROM)), Math.sqrt(at / AIR_TOP)).map((value) => value ** 4);
    const [m, d, o] = [molecules(at), dust(at), ozone(at)];
    for (const k of [0, 1, 2] as const) {
      const lost = MOLECULES[k] * m + DUST_LOSS * d + OZONE[k] * o;
      const passes = Math.exp(-lost * (b - a));
      const share = (left[k] * (1 - passes)) / lost;
      seen[k] += share * (MOLECULES[k] * m * (light[k] * toMolecules + around[k]!) + DUST * d * (light[k] * toDust + around[k]!));
      left[k] *= passes;
    }
  }
  return seen;
}

const list = (values: readonly number[]) => `vec3(${values.map((value) => value.toExponential(6)).join(', ')})`;

/** How much dust sends in a direction, for the graphics card. */
export const DUST_SHADER = /* glsl */ `
  float byDust(float cosine) {
    return ${((3 / (8 * Math.PI)) * ((1 - ONWARDS ** 2) / (2 + ONWARDS ** 2))).toFixed(6)} * (1.0 + cosine * cosine) / pow(${(1 + ONWARDS ** 2).toFixed(4)} - ${(2 * ONWARDS).toFixed(4)} * cosine, 1.5);
  }`;

/** The same for the graphics card. `airAlong` gives the light from molecules and that scattered many times, and apart from it that from dust, which changes much around the Sun. */
export const AIR_SHADER = /* glsl */ `
  const float GROUND = ${GROUND.toFixed(1)};
  const float AIR_TOP = ${AIR_TOP.toFixed(1)};
  uniform sampler2D passed;
  uniform sampler2D spread;
  float dipAt(float height) {
    return atan(sqrt(max(0.0, height) * (2.0 * GROUND + max(0.0, height))), GROUND);
  }
  /** Tables hold values at their edges, rather than half a step from them. */
  vec3 lookUp(sampler2D table, vec2 at, vec2 size) {
    return textureLod(table, (clamp(at, 0.0, 1.0) * (size - 1.0) + 0.5) / size, 0.0).rgb;
  }
  vec3 sunlightAt(float height, float altitude) {
    float dip = dipAt(height);
    float above = altitude + dip;
    float risen = smoothstep(-${SUN_WIDTH.toFixed(6)}, ${SUN_WIDTH.toFixed(6)}, above);
    return risen * lookUp(passed, vec2(sqrt(clamp(above / (${(Math.PI / 2).toFixed(6)} + dip), 0.0, 1.0)), sqrt(clamp(height / AIR_TOP, 0.0, 1.0))), vec2(${PASSED_WIDE.toFixed(1)}, ${PASSED_HIGH.toFixed(1)}));
  }
  float byMolecules(float cosine) {
    return ${(3 / (16 * Math.PI)).toFixed(6)} * (1.0 + cosine * cosine);
  }
  ${DUST_SHADER}
  void airAlong(float height, float sun, float altitude, float azimuth, out vec3 seen, out vec3 dusty) {
    float sine = sin(altitude);
    float sunSine = sin(sun);
    float towards = sine * sunSine + cos(altitude) * cos(sun) * cos(azimuth);
    float from = GROUND + height;
    // These differ by little from one another, so they are not subtracted as squares.
    float along = from * sine;
    float up = (AIR_TOP - height) * (2.0 * GROUND + AIR_TOP + height);
    float distance_ = along > 0.0 ? up / (along + sqrt(along * along + up)) : -along + sqrt(along * along + max(0.0, up));
    vec3 left = vec3(1.0);
    float toMolecules = byMolecules(towards);
    seen = dusty = vec3(0.0);
    for (int i = 0; i < ${STEPS}; i++) {
      float a = float(i) / ${STEPS.toFixed(1)};
      float b = float(i + 1) / ${STEPS.toFixed(1)};
      float t = 0.5 * (a * a + b * b) * distance_;
      float far = t * t + 2.0 * t * along + height * (2.0 * GROUND + height);
      float at = max(0.0, far / (sqrt(GROUND * GROUND + far) + GROUND));
      float sunThere = asin(clamp((from * sunSine + t * towards) / (GROUND + at), -1.0, 1.0));
      vec3 light = sunlightAt(at, sunThere);
      vec3 around = sunThere < ${SPREAD_FROM.toFixed(6)} ? vec3(0.0) : lookUp(spread, vec2(sqrt((sunThere - (${SPREAD_FROM.toFixed(6)})) / ${(Math.PI / 2 - SPREAD_FROM).toFixed(6)}), sqrt(at / AIR_TOP)), vec2(${SPREAD_WIDE.toFixed(1)}, ${SPREAD_HIGH.toFixed(1)}));
      around *= around;
      around *= around;
      vec3 molecules = ${list(MOLECULES)} * exp(-at / ${MOLECULES_HIGH.toFixed(2)});
      float grains = exp(-at / ${DUST_HIGH.toFixed(2)});
      vec3 lost = molecules + ${DUST_LOSS.toExponential(6)} * grains + ${list(OZONE)} * max(0.0, 1.0 - abs(at - 25.0) / 15.0);
      vec3 passes = exp(-lost * (b * b - a * a) * distance_);
      vec3 share = left * (1.0 - passes) / lost;
      seen += share * (molecules * (light * toMolecules + around) + ${DUST.toExponential(6)} * grains * around);
      dusty += share * ${DUST.toExponential(6)} * grains * light;
      left *= passes;
    }
  }`;
