import { BufferGeometry, Color, CustomBlending, DoubleSide, Float32BufferAttribute, FogExp2, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import { smoothstep, type ViewState } from '@universe/engine';
import { AIR_SHADER, airTextures, DUST_SHADER, skyLight, sunlightAt, type Light } from './atmosphere';
import { SUN_RADIUS } from './starLooks';

/** The air thins out by a factor of e over this height, in metres. */
const AIR_HEIGHT = 8500;
/** Below this many metres the daytime sky hides everything behind it. Above, it slowly clears. */
const OPAQUE_BELOW = 30_000;
/** From here to there, in metres, the drawn sky gives way to the view from space. */
const SPACE_FROM = 90_000;
const SPACE_AT = 150_000;
/** Haze close to the ground: half of what is 70 km away shows through. */
const HAZE = 1.2e-5;
const DEGREE = Math.PI / 180;
const MOON_RADIUS = 1.7374e6;
/** Light from all sides in space, where there is hardly any. */
const IN_SPACE = 0.35;
/** With the Sun this high, or higher, light has the colour that photos of the ground were taken in. */
const NOON = 60;
/** Eyes see dim light as bluish. */
const NIGHT: Light = [0.45, 0.85, 2.2];
/** Where the Sun stands when it is always day: east, north and up. Lower than at noon, so that walls and slopes stand out. */
const ALWAYS: readonly [number, number, number] = [0.45, -0.5, 0.75];

/** Whether the light near the ground is that of the moment shown, or always that of day or night. */
export type LightChoice = 'sun' | 'day' | 'night';

/** What light there is at a place near the ground. */
export interface Daylight {
  /** Where the Sun is in the sky, in Earth's own axes, and how high, in degrees. As it is drawn, so not the real Sun if it is always day. */
  sun: Vector3;
  altitude: number;
  /** How much of the Sun the Moon covers, from 0 to 1. */
  covered: number;
  /** How much the sky outshines the stars, from 0 to 1 for all of them. */
  veil: number;
  /** How bright level ground looks, from 0 to 1 for as in a photo. The eye gets used to the dark, so this falls much less than the light does. */
  brightness: number;
  /** How much of the lights people switch on in the evening are on, from 0 to 1, and how many are still up. */
  lamps: number;
  awake: number;
}

/** Light on things near the ground, as red, green and blue. */
export interface Lighting {
  towards: Vector3;
  direct: Color;
  around: Color;
  /** What white and level ground looks like in it. */
  onGround: Color;
}

/** What eyes that are used to the dark see, by how high the Sun is in degrees: how bright the ground looks, and the sky. */
const LOOKS: readonly [altitude: number, ground: number, sky: number][] = [
  [-18, 0.135, 0],
  [-15, 0.14, 0.022],
  [-12, 0.15, 0.075],
  [-9, 0.18, 0.16],
  [-6, 0.25, 0.3],
  [-3, 0.38, 0.48],
  [0, 0.56, 0.66],
  [5, 0.8, 0.84],
  [12, 0.94, 0.95],
  [25, 1, 1],
];
/** How many windows are still lit, by the hour of the Sun. */
const EVENING: readonly [hour: number, lit: number][] = [[0, 0.45], [2, 0.2], [4, 0.2], [6, 0.75], [7, 1], [21, 1], [22.5, 0.85], [24, 0.45]];

/** Reads a table that says what something is at some points, and is straight in between. */
function between<Row extends readonly number[]>(rows: readonly Row[], at: number, column: number): number {
  const after = rows.findIndex((row) => row[0]! >= at);
  if (after === 0) return rows[0]![column]!;
  if (after < 0) return rows.at(-1)![column]!;
  const [low, high] = [rows[after - 1]!, rows[after]!];
  return low[column]! + ((high[column]! - low[column]!) * (at - low[0]!)) / (high[0]! - low[0]!);
}

const luminance = ([red, green, blue]: Light) => 0.2126 * red + 0.7152 * green + 0.0722 * blue;
/** The colour of light without how bright it is, moved towards white by a share, as eyes do. */
function tint(light: Light, white: number, out: Color): Color {
  const whole = Math.max(1e-9, luminance(light));
  const [red, green, blue] = light.map((value) => white + ((1 - white) * value) / whole) as Light;
  return out.setRGB(red, green, blue);
}

/** How far the air bends the light of something low in the sky, in degrees, by where it would be without air. */
export const bentBy = (altitude: number): number => (altitude < -2 ? 0 : (1.02 / 60 / Math.tan((altitude + 10.3 / (altitude + 5.11)) * DEGREE)) * smoothstep((altitude + 2) / 1.2));

/** The share of one disc that another covers, from their radii and how far apart they are. */
export function coveredBy(radius: number, other: number, apart: number): number {
  if (apart >= radius + other) return 0;
  if (apart <= Math.abs(radius - other)) return Math.min(1, (other / radius) ** 2);
  const angle = (a: number, b: number) => Math.acos(Math.min(1, Math.max(-1, (apart ** 2 + a ** 2 - b ** 2) / (2 * apart * a))));
  const [first, second] = [angle(radius, other), angle(other, radius)];
  const lens = radius ** 2 * (first - Math.sin(2 * first) / 2) + other ** 2 * (second - Math.sin(2 * second) / 2);
  return lens / (Math.PI * radius ** 2);
}

/**
 * The sky and the light near the ground, for where the Sun and the Moon stand at the moment
 * shown: blue by day, red where the Sun sets, and dark with the stars out at night. The colours
 * come from how air scatters light. How bright it all looks follows the eye, which gets used
 * to the dark. It can also be made to always be day or night. From space, day and night are where they should be.
 */
export class Sky {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly fog = new FogExp2(0xffffff, 0);
  /** The light of the last view: where it comes from, in Earth's own axes, how much of it, and how much from all around. */
  readonly light: Lighting = { towards: new Vector3(0, 0, 1), direct: new Color(2, 2, 2), around: new Color(1.64, 1.64, 1.64), onGround: new Color(1, 1, 1) };
  choice: LightChoice = 'sun';
  /** Where the Sun and the Moon are, in Earth's own axes and metres. */
  readonly sun = new Vector3(1.496e11, 0, 0);
  readonly moon = new Vector3(-3.844e8, 0, 0);
  /** How much to amplify the light of the sky for the eye, by the altitude of what lights it. */
  private readonly amplified = new Map<number, { by: number; average: Light }>();

  constructor() {
    this.mesh = new Mesh(domeGeometry(), skyMaterial());
    this.mesh.frustumCulled = false;
    // Behind everything in its layer.
    this.mesh.renderOrder = -1;
  }

  /** Works out ahead what takes a moment. */
  prepare(): void {
    const { uniforms } = this.mesh.material;
    if (uniforms.passed!.value) return;
    const { passed, spread } = airTextures();
    uniforms.passed!.value = passed;
    uniforms.spread!.value = spread;
  }

  /** The light at a place in Earth's own frame, in metres. `up` points away from the ground there. */
  at(position: Vector3, up: Vector3): Daylight {
    if (this.choice === 'night') return { sun: up.clone().negate(), altitude: -90, covered: 0, veil: 0, brightness: LOOKS[0]![1], lamps: 1, awake: 1 };
    const sun = this.sun.clone().sub(position);
    const wide = Math.asin(SUN_RADIUS / sun.length());
    sun.normalize();
    if (this.choice === 'day') sun.copy(fixedSun(up));
    const altitude = Math.asin(Math.min(1, Math.max(-1, sun.dot(up)))) / DEGREE;
    if (this.choice === 'day') return { sun, altitude, covered: 0, veil: 1, brightness: 1, lamps: 0, awake: 1 };
    const moon = this.moon.clone().sub(position);
    const covered = altitude < -1 ? 0 : coveredBy(wide, Math.asin(MOON_RADIUS / moon.length()), moon.angleTo(sun));
    // Even a sliver of the Sun is far brighter than the sky at night, so it only gets dark in the last minute.
    const left = (1 - covered) ** 0.3;
    const hour = 12 + ((Math.atan2(position.y, position.x) - Math.atan2(sun.y, sun.x)) * 12) / Math.PI;
    return {
      sun,
      altitude,
      covered,
      veil: smoothstep((altitude + 14) / 12) * (0.75 + 0.25 * smoothstep((1 - covered) / 0.02)),
      brightness: Math.min(between(LOOKS, altitude, 1), 0.2 + 0.8 * left) + 0.05 * this.moonlight(moon, up, altitude),
      lamps: smoothstep((3 - altitude) / 9),
      awake: between(EVENING, (hour + 48) % 24, 1),
    };
  }

  /** How much light the Moon gives, from 0 to 1 for a full moon high up. There is none to see before it is dark. */
  private moonlight(moon: Vector3, up: Vector3, altitude: number): number {
    const lit = (1 - moon.angleTo(this.sun) / Math.PI) ** 2;
    const high = Math.asin(moon.dot(up) / moon.length());
    return high < 0 ? 0 : (1 - lit) ** 6 * luminance(sunlightAt(0, high)) * smoothstep((-4 - altitude) / 8);
  }

  /** Whether nothing beyond the air can be seen from this many metres up. */
  hidesStars({ veil }: Daylight, height: number): boolean {
    return veil > 0.98 && height < OPAQUE_BELOW;
  }

  update({ local, scene, sun, around }: ViewState, light: Daylight, up: Vector3, height: number): void {
    scene.fog = this.fog;
    const { uniforms } = this.mesh.material;
    const near = 1 - smoothstep((Math.log10(Math.max(1, height)) - 4.7) / 1.3);
    this.mesh.visible = height < SPACE_AT;
    this.fog.density = 0;
    around.color.setRGB(1, 1, 1);
    around.intensity = IN_SPACE;
    sun.color.setRGB(1, 1, 1);
    sun.intensity = 3;
    if (near === 0) return;
    this.prepare();

    const { covered, altitude } = light;
    const kilometres = Math.max(0, height) / 1000;
    const moon = this.moon.clone().sub(local.position);
    const moonlight = this.choice === 'sun' ? this.moonlight(moon, up, altitude) : 0;
    // At night the Moon lights the air in just the same way as the Sun by day, only much less.
    const byMoon = altitude < -16;
    const source = byMoon ? moon.clone().normalize() : light.sun.clone();
    let high = Math.asin(Math.min(1, Math.max(-1, source.dot(up))));
    const level = source.clone().addScaledVector(up, -source.dot(up));
    if (level.lengthSq() < 1e-12) level.set(-up.y, up.x, 1e-6);
    level.normalize();
    if (!byMoon && covered === 0) high += bentBy(altitude) * DEGREE;
    source.copy(level).multiplyScalar(Math.cos(high)).addScaledVector(up, Math.sin(high));

    const { by, average } = this.amplify(high);
    const shine = byMoon ? 0.09 * moonlight : between(LOOKS, altitude, 2) * (0.12 + 0.88 * (1 - covered) ** 0.3);
    const exposure = by * shine;
    const thin = 1 - smoothstep((height - SPACE_FROM) / (SPACE_AT - SPACE_FROM));
    this.mesh.position.copy(local.position);
    uniforms.up!.value.copy(up);
    uniforms.level!.value.copy(level);
    uniforms.source!.value.copy(source);
    uniforms.high!.value = high;
    uniforms.height!.value = kilometres;
    uniforms.exposure!.value = exposure * thin;
    uniforms.veil!.value = light.veil * (1 - smoothstep((height - OPAQUE_BELOW) / SPACE_FROM));
    uniforms.disc!.value.setRGB(...sunlightAt(kilometres, high)).multiplyScalar(byMoon ? 0 : thin);
    uniforms.sunRadius!.value = Math.asin(SUN_RADIUS / this.sun.length());
    uniforms.moon!.value.copy(moon).normalize();
    uniforms.moonRadius!.value = Math.asin(MOON_RADIUS / moon.length());

    // Haze has the colour of the sky at the horizon, straight ahead.
    const ahead = new Vector3(0, 0, -1).applyQuaternion(local.orientation);
    const round = new Vector3().crossVectors(up, level);
    const haze = skyLight(kilometres, high, 1.2 * DEGREE, Math.atan2(ahead.dot(round), ahead.dot(level)));
    this.fog.color.setRGB(...toned(haze.map((value) => value * exposure) as Light));
    this.fog.density = HAZE * Math.exp(-Math.max(0, height) / AIR_HEIGHT);

    // By day the light of the Sun and that of the sky together show level ground exactly as bright as it is in the photo.
    const passes = sunlightAt(kilometres, high);
    const share = byMoon ? 0 : (luminance(passes) / luminance(sunlightAt(0, NOON * DEGREE))) ** 0.35 * (1 - covered) ** 0.5;
    let direct = 2 * Math.min(1, share);
    // Above about 20 degrees the Sun is as white as in the photos.
    const colour = tint(passes, 0.25, new Color()).lerp(new Color(1, 1, 1), smoothstep((altitude - 4) / 20));
    if (byMoon) {
      direct = 0.3 * moonlight;
      colour.setRGB(0.82, 0.94, 1.25);
    }
    const whole = Math.PI * light.brightness;
    const fromSky = Math.max(0.2 * whole, whole - direct * Math.max(0, Math.sin(high)));
    const glow = tint(byMoon ? NIGHT : average, 0.45, new Color()).lerp(new Color(1, 1, 1), smoothstep((altitude - 2) / 14));
    this.light.around.copy(glow).multiplyScalar(fromSky);
    around.color.setRGB(1, 1, 1).lerp(glow, near);
    around.intensity = IN_SPACE + (fromSky - IN_SPACE) * near;
    sun.color.copy(colour).lerp(new Color(1, 1, 1), 1 - near);
    sun.intensity = 3 + (direct - 3) * near;
    this.light.towards.copy(source);
    this.light.direct.copy(colour).multiplyScalar(direct);
    this.light.onGround.copy(this.light.direct).multiplyScalar(Math.max(0, Math.sin(high))).add(this.light.around).multiplyScalar(1 / Math.PI);
    sun.position.lerp(source.clone().applyQuaternion(local.orientation.clone().conjugate()), near).normalize();
  }

  /** How much to amplify the sky so that it looks as bright as on a clear day at noon, and its colour as a whole. Remembered for each tenth of a degree. */
  private amplify(high: number): { by: number; average: Light } {
    const step = Math.round(high / DEGREE / 0.1);
    let known = this.amplified.get(step);
    if (!known) {
      const at = Math.max(-16.5, step * 0.1) * DEGREE;
      const average: Light = [0, 0, 0];
      for (const [altitude, azimuth, share] of [[90, 0, 0.3], [30, 90, 0.25], [4, 90, 0.2], [4, 180, 0.1], [6, 0, 0.15]] as const) {
        skyLight(0, at, altitude * DEGREE, azimuth * DEGREE).forEach((value, k) => (average[k]! += share * value));
      }
      // Late in the evening all that is left is a band along the horizon, which should not blind anybody.
      const brightest = Math.max(...[0.2, 1, 3].map((altitude) => luminance(skyLight(0, at, altitude * DEGREE, 0))));
      known = { by: 0.82 / Math.max(1e-12, luminance(average), 0.22 * brightest), average };
      this.amplified.set(step, known);
    }
    return known;
  }
}

/** Where the Sun stands if it is always day. */
function fixedSun(up: Vector3): Vector3 {
  const east = new Vector3(-up.y, up.x, 0).normalize();
  const north = new Vector3().crossVectors(up, east);
  const [x, y, z] = ALWAYS;
  return up.clone().multiplyScalar(z).addScaledVector(east, x).addScaledVector(north, y).normalize();
}

/** Fits light of any strength between 0 and 1, and keeps most of its colour. */
function toned(light: Light): Light {
  const most = Math.max(1e-9, ...light);
  const share = (1 - Math.exp(-most)) / most;
  return light.map((value) => 0.85 * value * share + 0.15 * (1 - Math.exp(-value))) as Light;
}
const TONE_SHADER = /* glsl */ `
  vec3 toned(vec3 light) {
    float most = max(1e-9, max(light.r, max(light.g, light.b)));
    return 0.85 * light * (1.0 - exp(-most)) / most + 0.15 * (1.0 - exp(-light));
  }`;

const COLUMNS = 56;
const ROWS = 40;

/** Around from the Sun, and up from the horizon: finer where the sky changes most. The last row hangs down below the horizon. */
function domeGeometry(): BufferGeometry {
  const places: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= ROWS + 1; j++) {
    for (let i = 0; i <= COLUMNS; i++) {
      const s = (2 * i) / COLUMNS - 1;
      places.push(Math.sign(s) * Math.abs(s) ** 1.6 * Math.PI, j === 0 ? -1 : ((j - 1) / ROWS) ** 2.4, 0);
      if (i === 0 || j === 0) continue;
      const at = j * (COLUMNS + 1) + i;
      index.push(at, at - 1, at - COLUMNS - 1, at - 1, at - COLUMNS - 2, at - COLUMNS - 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setIndex(index);
  return geometry;
}

function skyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      passed: { value: null },
      spread: { value: null },
      up: { value: new Vector3(0, 0, 1) },
      level: { value: new Vector3(1, 0, 0) },
      source: { value: new Vector3(1, 0, 0) },
      moon: { value: new Vector3(-1, 0, 0) },
      sunRadius: { value: 0 },
      moonRadius: { value: 0 },
      high: { value: 0 },
      height: { value: 0 },
      exposure: { value: 0 },
      veil: { value: 1 },
      disc: { value: new Color(0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      uniform vec3 up;
      uniform vec3 level;
      uniform float high;
      uniform float height;
      varying vec3 vSeen;
      varying vec3 vDusty;
      varying vec3 vDirection;
      ${AIR_SHADER}
      void main() {
        float dip = dipAt(height);
        // The sky ends a little above the horizon, so that no ray meets the ground. Below there is haze of the same colour.
        float altitude = -dip + max(position.y, 0.0005) * (1.5707963 + dip);
        airAlong(height, high, altitude, position.x, vSeen, vDusty);
        float drawn = position.y < 0.0 ? -1.5 : altitude;
        vDirection = cos(drawn) * (cos(position.x) * level + sin(position.x) * cross(up, level)) + sin(drawn) * up;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(1000.0 * vDirection, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 up;
      uniform vec3 source;
      uniform vec3 moon;
      uniform float sunRadius;
      uniform float moonRadius;
      uniform float exposure;
      uniform float veil;
      uniform vec3 disc;
      varying vec3 vSeen;
      varying vec3 vDusty;
      varying vec3 vDirection;
      ${DUST_SHADER}
      ${TONE_SHADER}
      void main() {
        vec3 way = normalize(vDirection);
        vec3 light = vSeen + vDusty * byDust(dot(way, source));
        // Asked from the chord, because the cosine of a small angle has too few digits.
        float away = length(way - source);
        float outside = length(way - moon);
        float soft = 0.75 * fwidth(outside) + 1e-6;
        float beside = smoothstep(moonRadius - soft, moonRadius + soft, outside);
        float edge = 0.75 * fwidth(away) + 1e-6;
        float inside = (1.0 - smoothstep(sunRadius - edge, sunRadius + edge, away)) * beside;
        // The Sun is darker towards its edge.
        float slant = sqrt(max(0.0, 1.0 - away * away / (sunRadius * sunRadius)));
        vec3 seen = toned(light * exposure);
        vec3 glare = disc * 0.35 * exp(-away / 0.012) + disc * 0.1 * exp(-away / 0.05);
        seen += (1.0 - seen) * (1.0 - exp(-glare * min(1.0, exposure / 20.0) * 1.6));
        seen = mix(seen, 1.0 - exp(-disc * (0.4 + 0.6 * slant) * 90.0), inside);
        // A little noise hides the steps between shades of dark blue.
        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
        seen += noise * 0.0085 * pow(max(seen, vec3(1e-5)), vec3(0.55));
        // The Moon shows by day too: it is as bright as the sky.
        gl_FragColor = vec4(max(seen, 0.0), veil * beside);
      }`,
    side: DoubleSide,
    depthTest: false,
    depthWrite: false,
    // Blended, yet drawn before the ground rather than after it.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
}
