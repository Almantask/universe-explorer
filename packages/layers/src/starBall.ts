import { AdditiveBlending, Color, Group, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Vector2, Vector3, Vector4 } from 'three';
import type { ViewState } from '@universe/engine';
import { StarDisc } from './starDisc';
import { starColor } from './starLooks';
import { between, DAY, faceOf, LARGER_LASTS, type StarFace, type StarNature } from './starNature';

/**
 * A square metre of a star twice as hot as the Sun shines ten times as bright. So the light of hot stars is
 * made to be a bit too much for the screen: it turns white where it is brightest. From and up to these temperatures.
 */
const BLINDING = 1.3;
const BLINDS = [6000, 9000] as const;
/** The dark lanes between the huge cells of giants would make them look dull. */
const GIANTS_BRIGHTER = 7;

/** From this temperature on, stars have no streamers and arches, because their gas hardly boils. */
const HOT = 7300;
/** How much of a change of its light eyes get used to, from 0 to 1. */
const USED_TO = 0.85;

/** Seconds that a pattern of a size stays on a star. */
export const lastsFor = ({ cell, lasts }: StarFace, size: number): number => lasts * (size / cell) ** (size > cell ? LARGER_LASTS : 1);

/** Patterns on a star are drawn in sizes that differ three times: how many of the cells each one is wide, and how much it shows. */
const PATTERNS: readonly [cells: number, strength: number][] = [
  [1 / 9, 0.14],
  [1 / 3, 0.26],
  [1, 0.6],
  [3, 0.3],
  [9, 0.24],
  [27, 0.2],
  [81, 0.3],
  [243, 0.25],
];
/** Larger ones than this many cells are only seen as brighter and darker regions, without edges. */
const EDGES_TO = 5;
/** At most so many of them at once, and each only from so many pixels across. */
const SHOWN = 5;
const PIXELS = 1.2;
const CLEAR_PIXELS = 4;
/** Pairs of spots, how long they last in days, and the radius of the largest for that of the Sun. */
const PAIRS = 6;
const SPOTS = 2 * PAIRS + 1;
const SPOT_DAYS = 45;
const SPOT_SIZE = 0.03;
/** How much slower the Sun turns towards its poles, in degrees a day: for the square of the sine of the latitude, and for the fourth power. */
const SLOWER = [2.39, 1.78] as const;
/** Seconds that arches of gas over the edge stay. */
const ARCHES_LAST = 4 * DAY;
/** Stars with so many times as many spots as the Sun flare up, about every so many seconds, for so many. */
const FLARES_FROM = 12;
const FLARES_EVERY = 5 * 3600;
const FLARES_LAST = 1500;
/** How far the light around the star is drawn, in its radii. */
const GLOW_REACH = 4;

export interface StarBallOptions {
  radiusMetres: number;
  metresPerUnit: number;
  kelvin: number;
  /** What sets it apart from others. Its axis is in the frame of the star. */
  nature: StarNature;
}

/** How much light of another star falls on this one, compared with its own, and which way that is. */
export interface Shine {
  towards: Vector3;
  strength: number;
}

/** The Sun or another star from nearby: a face that boils and turns, with spots, and the light around it. */
export class StarBall {
  readonly group = new Group();
  readonly face: StarFace;
  private readonly options: StarBallOptions;
  private readonly ball: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly glow: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly disc: StarDisc | null;
  private readonly dimmed: number;
  private readonly tilt: Quaternion;
  /** What another star does to it. */
  shine: Shine | null = null;

  constructor(options: StarBallOptions) {
    const { radiusMetres, metresPerUnit, kelvin, nature } = options;
    const { axis, speed, seed, haze, disc, activity } = nature;
    this.options = options;
    this.face = faceOf(kelvin, radiusMetres, speed);
    this.tilt = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), axis);
    const color = { value: starColor(kelvin) };
    const { flat, equator, contrast, spotsCooler } = this.face;
    // How hot the poles and the equator are, compared with the whole star.
    const [poles, belt] = [1, equator].map((heat) => (3 * heat) / (2 * equator + 1)) as [number, number];
    // So that the poles of a star that turns fast are not too bright for the screen.
    const bright = this.face.kind === 'giant' && this.face.wide < 1 ? 0.93 + GIANTS_BRIGHTER * (contrast - 0.1) : 0.93;
    const dimmed = bright / Math.max(1, ...glowAt(kelvin, poles).toArray());
    this.dimmed = dimmed;
    const blinding = BLINDING * between(kelvin, ...BLINDS);
    const edge = color.value.clone().multiply(glowAt(kelvin, EDGE_HEAT * belt)).multiplyScalar(dimmed);
    const shown = (light: number) => (blinding ? Math.expm1(-blinding * light) / Math.expm1(-blinding) : light);
    edge.setRGB(shown(edge.r), shown(edge.g), shown(edge.b));
    this.ball = new Mesh(
      new SphereGeometry(1, 128, 96),
      new ShaderMaterial({
        uniforms: {
          color,
          camera: { value: new Vector3() },
          kelvin: { value: kelvin },
          flatness: { value: flat },
          equator: { value: equator },
          contrast: { value: contrast },
          dimmed: { value: dimmed },
          blinding: { value: blinding },
          spotsCooler: { value: spotsCooler },
          patterns: { value: Array.from({ length: SHOWN }, () => new Vector4()) },
          changes: { value: Array.from({ length: SHOWN }, () => new Vector4()) },
          spots: { value: Array.from({ length: SPOTS }, () => new Vector4(0, 0, 1, 0)) },
          metals: { value: new Vector4(...nature.magnetic.toArray(), nature.patches) },
          waves: { value: new Vector4() },
          swinging: { value: new Vector2() },
          shine: { value: new Vector4() },
          flare: { value: new Vector4() },
          warmer: { value: 1 },
          seed: { value: seed % 97 },
        },
        defines: { SHOWN, SPOTS },
        vertexShader: BALL_VERTEX,
        fragmentShader: BALL_FRAGMENT,
      }),
    );
    this.glow = new Mesh(
      new PlaneGeometry(2 * GLOW_REACH, 2 * GLOW_REACH),
      new ShaderMaterial({
        uniforms: {
          color,
          edge: { value: edge },
          axis: { value: new Vector3(0, 1, 0) },
          stretch: { value: 1 / flat - 1 },
          away: { value: 10 },
          change: { value: new Vector4() },
          arches: { value: 0 },
          turned: { value: 0 },
          seed: { value: seed % 97 },
          // Only stars that boil have streamers. The magnetic field that holds them comes from that.
          streamers: { value: activity > 0 && kelvin < HOT ? Math.min(1.5, 0.75 + 0.25 * Math.sqrt(activity)) : { sunlike: 0.5, giant: 0.3, dwarf: 0.5, hot: 0.08, remnant: 0.08 }[this.face.kind] },
          thins: { value: Math.max(4, 16 / (1 + 6 * haze)) },
          changed: { value: new Color(1, 1, 1) },
        },
        defines: { REACH: GLOW_REACH.toFixed(1) },
        vertexShader: GLOW_VERTEX,
        fragmentShader: GLOW_FRAGMENT,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.group.add(this.ball, this.glow);
    this.disc = disc ? new StarDisc(axis, color.value, disc, flat, seed) : null;
    if (this.disc) this.group.add(this.disc.mesh);
    this.group.scale.setScalar(radiusMetres / metresPerUnit);
  }

  /**
   * Call before drawing. `age` is how many seconds have gone by on the star, `days` how many by the calendar, which can run
   * much faster, and `pixels` how many real pixels there are in each of the view's.
   */
  update({ local, pixelsPerRadian }: ViewState, age: number, days: number, pixels: number): void {
    const { nature, metresPerUnit } = this.options;
    const { seed, axis, activity } = nature;
    const { face, ball, glow } = this;
    const { warmer, share } = this.swing(days);
    // It never gets wider than it is said to be, because the camera may be right above that.
    const radiusMetres = this.options.radiusMetres * share;
    this.group.scale.setScalar(radiusMetres / metresPerUnit);
    const camera = local.position.clone().multiplyScalar(metresPerUnit / radiusMetres);
    const towards = camera.clone().normalize();
    const away = camera.length();
    const turned = ((age / DAY / face.turn) % 1) * 2 * Math.PI;
    ball.quaternion.copy(this.tilt).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), turned));
    const { uniforms } = ball.material;
    const toOwn = ball.quaternion.clone().conjugate();
    uniforms.camera!.value.copy(camera).applyQuaternion(toOwn);
    uniforms.warmer!.value = warmer;
    // Eyes get used to most of how much darker it gets.
    const dimmer = glowAt(this.options.kelvin, warmer);
    const usedTo = (0.3 * dimmer.r + 0.6 * dimmer.g + 0.1 * dimmer.b) ** -USED_TO;
    uniforms.dimmed!.value = this.dimmed * usedTo;
    glow.material.uniforms.changed!.value.copy(dimmer).multiplyScalar(usedTo);
    if (this.shine) uniforms.shine!.value.set(...this.shine.towards.clone().applyQuaternion(toOwn).toArray(), this.shine.strength);
    if (nature.waves) {
      const { around, days: lasts, strength } = nature.waves;
      const swung = (age / DAY / lasts) % 100;
      uniforms.waves!.value.set(...around, strength, 0);
      // The second set is a little slower, so that the two never look the same together twice.
      uniforms.swinging!.value.set(2 * Math.PI * swung, 2 * Math.PI * 0.93 * swung);
    }

    const metresPerPixel = (Math.max(away - 1, 0.01) * radiusMetres) / (pixelsPerRadian * pixels);
    const visible = PATTERNS.map(([cells, strength]) => {
      const size = cells * face.cell;
      return { size, soft: cells > EDGES_TO ? 1 : 0, strength: size < 0.9 * radiusMetres && face.contrast ? strength * (cells > 3 ? face.wide * nature.broad : 1 / Math.max(1, face.wide) ** 1.6) * between(size / metresPerPixel, PIXELS, CLEAR_PIXELS) : 0 };
    }).filter(({ strength }) => strength > 0);
    for (let i = 0; i < SHOWN; i++) {
      const { size, strength, soft } = visible[i] ?? { size: 1, strength: 0, soft: 0 };
      uniforms.patterns!.value[i].set(radiusMetres / size, strength, soft, 0);
      if (strength) turnOver(age / lastsFor(face, size) + i * 0.37, seed + i, uniforms.changes!.value[i]);
    }
    this.placeSpots(age / DAY);
    this.flareUp(age);
    this.disc?.update(camera);

    // Facing the camera itself, so that the edge of the star is a circle in it.
    glow.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), towards);
    const light = glow.material.uniforms;
    light.away!.value = away;
    light.axis!.value.copy(axis).applyQuaternion(glow.quaternion.clone().conjugate());
    light.turned!.value = turned;
    light.arches!.value = (this.options.kelvin < HOT ? Math.min(2.4, Math.sqrt(activity)) : 0) * between(radiusMetres / metresPerPixel, 60, 160);
    turnOver((age / ARCHES_LAST) % 1e4, seed, light.change!.value);
  }

  /** How warm and how large it is just now, compared with its usual self and with how large it gets. It is hottest while it swells, and swells faster than it shrinks. */
  private swing(days: number): { warmer: number; share: number } {
    const { swells } = this.options.nature;
    if (!swells) return { warmer: 1, share: 1 };
    const phase = 2 * Math.PI * ((days / swells.days + swells.from) % 1);
    const uneven = phase + 0.5 * Math.sin(phase);
    return { warmer: 1 + swells.hot * Math.cos(uneven), share: 1 - swells.wide * (1 - Math.sin(uneven)) };
  }

  /** Small stars that turn fast have outbursts, which are as hot as the hottest stars for some minutes. */
  private flareUp(age: number): void {
    const { nature, kelvin } = this.options;
    if (nature.activity < FLARES_FROM || kelvin > 5400 || this.face.kind === 'giant') return;
    const lives = age / FLARES_EVERY + noise(nature.seed);
    const life = Math.floor(lives);
    const at = ((lives - life) * FLARES_EVERY) / FLARES_LAST;
    const spot = (this.ball.material.uniforms.spots!.value as Vector4[])[Math.floor(2 * nature.pairs * noise(nature.seed + 3 * life))]!;
    const strength = (0.4 + 0.6 * noise(nature.seed + 5 * life)) * Math.min(1, 8 * at) * Math.exp(-2.5 * at);
    this.ball.material.uniforms.flare!.value.set(spot.x, spot.y, spot.z, strength > 0.01 ? (9000 / kelvin - 1) * strength : 0);
  }

  /** Spots come up in pairs, on both sides of the equator but never at the poles, grow, and fade away. Nearer to the poles they fall behind. */
  private placeSpots(days: number): void {
    const { seed, pairs, belt, cap, activity } = this.options.nature;
    const spots = this.ball.material.uniforms.spots!.value as Vector4[];
    // Only stars that turn fast have one over a pole, not quite in the middle of it.
    spots[2 * PAIRS]!.set(0.12 * noise(seed), 0.12 * noise(seed + 1), noise(seed + 2) > 0.5 ? 1 : -1, cap);
    for (let i = 0; i < pairs; i++) {
      const lives = days / SPOT_DAYS + i / PAIRS + noise(seed + 7 * i);
      const life = Math.floor(lives);
      const grown = Math.min(1, 5 * (lives - life)) * Math.min(1, 1.4 * (1 - (lives - life)));
      const chance = (n: number) => noise(seed + 131 * i + 17 * life + n);
      const latitude = ((i % 2 ? -1 : 1) * (belt[0] + (belt[1] - belt[0]) * chance(1)) * Math.PI) / 180;
      const sin = Math.sin(latitude) ** 2;
      const behind = (-(SLOWER[0] * sin + SLOWER[1] * sin * sin) * (lives - life) * SPOT_DAYS * Math.PI) / 180;
      const longitude = 2 * Math.PI * chance(2) + behind;
      const size = SPOT_SIZE * Math.sqrt(activity) * (0.35 + 0.65 * chance(3) ** 2) * Math.sqrt(grown);
      // The one that goes in front is the larger one, and nearer to the equator.
      for (const [n, aside, share] of [[0, 2.2, 1], [1, -2.2, 0.7]] as const) {
        const [lat, lon] = [latitude * (n ? 1.12 : 1), longitude + (aside * size) / Math.cos(latitude)];
        spots[2 * i + n]!.set(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat), size * share);
      }
    }
  }

  dispose(): void {
    this.disc?.dispose();
    for (const mesh of [this.ball, this.glow]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

/** Wavelengths that stand for red, green and blue, in metres, and what makes a hot body glow there. */
const WAVELENGTHS = [610e-9, 550e-9, 465e-9] as const;
const PLANCK = 0.01438777;
/**
 * Towards the edge one sees less deep into a star, to where it is cooler: from 1.057 times its
 * temperature in the middle of its face to 0.841 times at the edge, if it is as grey as Eddington's.
 */
const MIDDLE_HEAT = (0.75 * (1 + 2 / 3)) ** 0.25;
const EDGE_HEAT = 0.5 ** 0.25 / MIDDLE_HEAT;

/** How bright red, green and blue are where it is so many times as hot as in the middle of the star's face. */
export function glowAt(kelvin: number, heat: number): Color {
  const shares = WAVELENGTHS.map((metres) => {
    const x = PLANCK / metres / (kelvin * MIDDLE_HEAT);
    return Math.expm1(x) / Math.expm1(x / heat);
  });
  return new Color(...(shares as [number, number, number]));
}

/** Always the same number from 0 to 1 for the same one. */
function noise(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Two patterns that take turns: while one is at its strongest, the other is replaced. `lives` says how many have been
 * there so far. Gives where to look each of them up, and how strong each one is.
 */
export function turnOver(lives: number, seed: number, out: Vector4): void {
  const [first, second] = [lives, lives + 0.5].map(Math.floor) as [number, number];
  const strong = 1 - Math.abs(2 * (lives - first) - 1);
  // Two halves of different patterns are fainter than one, which would make everything beat.
  const whole = Math.hypot(strong, 1 - strong);
  out.set(40 * noise(seed + 2 * first), 40 * noise(seed + 2 * second + 1.5), strong / whole, (1 - strong) / whole);
}

export const NOISE = /* glsl */ `
  vec3 corner(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return -1.0 + 2.0 * fract((p.xxy + p.yxx) * p.zyx);
  }
  /** Smooth, from about -0.7 to 0.7, and different everywhere. */
  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = p - i;
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 e = vec2(0.0, 1.0);
    return mix(
      mix(mix(dot(corner(i + e.xxx), f - e.xxx), dot(corner(i + e.yxx), f - e.yxx), u.x),
          mix(dot(corner(i + e.xyx), f - e.xyx), dot(corner(i + e.yyx), f - e.yyx), u.x), u.y),
      mix(mix(dot(corner(i + e.xxy), f - e.xxy), dot(corner(i + e.yxy), f - e.yxy), u.x),
          mix(dot(corner(i + e.xyy), f - e.xyy), dot(corner(i + e.yyy), f - e.yyy), u.x), u.y), u.z);
  }`;

const BALL_VERTEX = /* glsl */ `
  uniform float flatness;
  varying vec3 vAt;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vAt = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, position.z * flatness, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const BALL_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform vec3 camera;
  uniform float kelvin;
  uniform float flatness;
  uniform float equator;
  uniform float contrast;
  uniform float dimmed;
  uniform float blinding;
  uniform float spotsCooler;
  uniform vec4 patterns[SHOWN];
  uniform vec4 changes[SHOWN];
  uniform vec4 spots[SPOTS];
  uniform vec4 metals;
  uniform vec4 waves;
  uniform vec2 swinging;
  uniform vec4 shine;
  uniform vec4 flare;
  uniform float warmer;
  uniform float seed;
  varying vec3 vAt;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${NOISE}
  /** Bright cells, each a little different, with dark and narrow lanes in between, around zero. */
  float cells(vec3 p, vec3 bend) {
    p += bend;
    vec3 i = floor(p - 0.5);
    float near = 9.0;
    float next = 9.0;
    float tone = 0.0;
    // The nearest middle of a cell is nearly always in one of the eight cubes around.
    for (int n = 0; n < 8; n++) {
      vec3 cube = i + vec3(n & 1, (n >> 1) & 1, n >> 2);
      vec3 chance = corner(cube);
      vec3 off = cube + 0.5 + 0.42 * chance - p;
      float away = dot(off, off);
      if (away < near) { next = near; near = away; tone = chance.x; }
      else if (away < next) next = away;
    }
    float lane = sqrt(next) - sqrt(near);
    return smoothstep(0.0, 0.42, lane) * (0.92 + 0.2 * tone - 0.45 * near) - 0.55;
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec3 at = normalize(vAt);
    float facing = clamp(dot(normalize(vec3(at.xy, at.z / flatness)), normalize(camera - vec3(at.xy, at.z * flatness))), 0.0, 1.0);
    float boil = 0.0;
    float rough = 0.0;
    for (int i = 0; i < SHOWN; i++) {
      vec4 pattern = patterns[i];
      if (pattern.y <= 0.0) continue;
      vec4 change = changes[i];
      vec3 p = at * pattern.x;
      float one;
      if (pattern.z > 0.5) one = noise(p + change.x) * change.z + noise(p.yzx + change.y) * change.w;
      else {
        // Bent, because gas has no straight edges.
        vec3 bend = 0.55 * vec3(noise(p * 1.9), noise(p.yzx * 1.9 + 5.0), noise(p.zxy * 1.9 + 9.0));
        one = cells(p + change.x, bend) * change.z + cells(p.yzx + change.y, bend) * change.w;
      }
      // Towards the edge cells are seen from the side, too narrow for the screen.
      boil += one * pattern.y * smoothstep(0.02, 0.45, facing);
      if (pattern.z < 0.5) rough = one;
    }
    // How hot it is here, compared with the middle of the face. Everything else follows from that.
    float heat = sqrt(sqrt(0.75 * (facing + 0.66667))) / ${MIDDLE_HEAT.toFixed(5)};
    heat *= 3.0 * mix(equator, 1.0, at.z * at.z) / (2.0 * equator + 1.0);
    heat *= 1.0 + contrast * boil;
    if (metals.w > 0.0) {
      // Metals gather in rings and patches around the two ends of its magnetic field.
      float end = dot(at, metals.xyz);
      vec3 p = at * 1.6 + seed;
      float rich = 0.8 * noise(p) + 0.3 * noise(p * 2.6 + 11.0) + 0.17 * cos(6.0 * end);
      float other = 0.8 * noise(p * 1.3 + 31.0) + 0.3 * noise(p * 3.1 + 47.0) - 0.14 * cos(5.0 * end);
      heat *= 1.0 + metals.w * (0.07 * smoothstep(0.0, 0.4, other) - 0.15 * smoothstep(-0.02, 0.38, rich));
    }
    if (waves.z > 0.0) {
      float turn = atan(at.y, at.x);
      float aside = max(length(at.xy), 1e-4);
      heat *= 1.0 + waves.z * (cos(waves.x * turn + swinging.x) * pow(aside, waves.x) + 1.6 * at.z * cos(waves.y * turn + swinging.y) * pow(aside, waves.y));
    }
    for (int i = 0; i < SPOTS; i++) {
      vec4 spot = spots[i];
      if (spot.w <= 0.0) continue;
      float away = distance(at, spot.xyz) / spot.w;
      if (away > 5.0) continue;
      // Ragged, with smaller ones that have come off.
      away *= 1.0 + 0.9 * noise(at * 1.3 / spot.w + 7.0) + 0.5 * noise(at * 3.7 / spot.w) + 0.3 * noise(at * 11.0 / spot.w);
      // The rim of a spot is only a fifth as much cooler as its middle.
      if (spotsCooler < 0.0) { heat *= 1.0 - spotsCooler * (1.0 - smoothstep(0.0, 1.1, away)); continue; }
      heat *= 1.0 - spotsCooler * (0.8 * (1.0 - smoothstep(0.38, 0.5, away)) + 0.2 * (1.0 - smoothstep(0.85, 1.05, away)));
      // Around spots the gas is a little hotter, which shows best near the edge.
      heat *= 1.0 + 0.05 * (1.0 - facing) * (1.0 - smoothstep(1.2, 5.0, away)) * smoothstep(0.9, 1.3, away) * (0.6 + rough);
    }
    // The light of another star close by heats the side that faces it.
    if (shine.w > 0.0) heat = sqrt(sqrt(heat * heat * heat * heat + shine.w * max(0.0, dot(at, shine.xyz))));
    if (flare.w > 0.0) {
      float away = distance(at, flare.xyz) * 16.0;
      heat += flare.w * smoothstep(1.3, 0.4, away * (1.0 + 0.9 * noise(at * 21.0 + seed)));
    }
    heat *= warmer;
    // How much red, green and blue something this hot gives off: Planck's law.
    vec3 x = vec3(${WAVELENGTHS.map((metres) => (PLANCK / metres / MIDDLE_HEAT).toFixed(1)).join(', ')}) / kelvin;
    vec3 light = (exp(x) - 1.0) / (exp(x / max(heat, 0.2)) - 1.0);
    light *= color * dimmed;
    if (blinding > 0.0) light = (1.0 - exp(-blinding * light)) / (1.0 - exp(-blinding));
    gl_FragColor = vec4(light, 1.0);
  }`;

const GLOW_VERTEX = /* glsl */ `
  varying vec2 vAt;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vAt = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const GLOW_FRAGMENT = /* glsl */ `
  uniform vec3 color;
  uniform vec3 edge;
  uniform vec3 axis;
  uniform float stretch;
  uniform float away;
  uniform vec4 change;
  uniform float arches;
  uniform float turned;
  uniform float seed;
  uniform float streamers;
  uniform float thins;
  uniform vec3 changed;
  varying vec2 vAt;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${NOISE}
  void main() {
    #include <logdepthbuf_fragment>
    // Everything is stretched along the axis until the star is round. Straight lines stay straight.
    vec3 at = vec3(vAt, 0.0) + axis * dot(vAt, axis.xy) * stretch;
    vec3 eye = vec3(0.0, 0.0, away) + axis * away * axis.z * stretch;
    vec3 sight = at - eye;
    // How near the line of sight comes to the middle of the star, in its radii.
    float height = length(cross(at, eye)) / length(sight) - 1.0;
    if (height < -0.02) discard;
    height = max(height, 0.0);
    vec2 side = normalize((at - sight * dot(at, sight) / dot(sight, sight)).xy);
    float fading = 1.0 - smoothstep(0.5 * REACH, REACH, length(vAt));
    float rays = 0.8 + streamers * (0.7 * noise(vec3(side * 2.3, turned + seed)) + 0.35 * noise(vec3(side * 7.0, 4.0 + turned + seed)));
    // Close to the star the glow has the colour of its edge, and farther out it is pale.
    vec3 light = changed * fading * (0.8 * edge * exp(-thins * height) + 0.07 * color * rays / pow(1.0 + 1.9 * height, 4.0));
    if (arches > 0.0 && height < 0.25) {
      float busy = smoothstep(0.12, 0.4, noise(vec3(side * 3.1, change.x)) * change.z + noise(vec3(side * 3.1, change.y)) * change.w);
      vec3 p = vec3(side * 17.0, height * 34.0);
      float strands = pow(1.0 - min(1.0, 2.6 * abs(noise(p + change.x) * change.z + noise(p.yxz + change.y) * change.w)), 4.0);
      light += arches * busy * strands * exp(-height / 0.04) * vec3(1.0, 0.24, 0.1);
    }
    gl_FragColor = vec4(light, 1.0);
  }`;
