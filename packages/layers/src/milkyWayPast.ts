import { BufferAttribute, BufferGeometry, Color, CustomBlending, Group, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial, Vector3 } from 'three';
import type { ViewState } from '@universe/engine';
import { TODAY, YEAR } from './cosmology';
import { angleOn, pathOf, PATH_STEP, PER_MYR, placeOn, ROUND, rosetteOf, turning, type Path } from './galaxyOrbits';

const MYR = 1e6 * YEAR;
const NOW = TODAY / MYR;
/** The arms go round as one, and so does the bar, but faster: Gerhard 2011 and Sanders et al. 2019, in kilometres a second for each 1000 parsecs. */
const ARMS_TURN = (28 * PER_MYR) / 1000;
const BAR_TURN = (41 * PER_MYR) / 1000;
/** When the bar began to form, and how long that took (Sanders et al. 2024). */
const BAR_FROM = 4900;
const BAR_TAKES = 1400;
/** When the disc went from thick and unruly to thin and calm (Xiang and Rix 2022). */
const CALM = [3300, 7600] as const;
/** When more stars formed than usual: with Gaia-Enceladus (Xiang and Rix 2022), and three times since (Ruiz-Lara et al. 2020). */
const BURSTS = [2800, NOW - 5700, NOW - 1900, NOW - 1000] as const;
/** When the Sun formed. */
const SUN_FROM = NOW - 4567.3;

/** What a dot of the picture of our galaxy belongs to. */
export const GALAXY_PARTS = { bar: 0, disc: 1, arm: 2 } as const;

/** The picture of our galaxy as it is today, in parsecs along its axes. */
export interface GalaxyPicture {
  positions: ArrayLike<number>;
  colors: ArrayLike<number>;
  parts: ArrayLike<number>;
}

/** A smaller galaxy that came to ours. */
interface Guest {
  /** None if nobody has named it. */
  name: string | null;
  path: Path;
  /** From when to when it is seen as a galaxy. */
  from: number;
  until: number;
  /** In parsecs. */
  size: number;
  stars: number;
  /** The share of its stars that it loses. */
  loses: number;
  color: Color;
}

/** Something to write a name next to. */
export interface PastPlace {
  name: string;
  position: Vector3;
}

export interface MilkyWayPastOptions {
  picture: GalaxyPicture;
  /** Where the Sun is, along the axes of the galaxy. */
  sun: Vector3;
  random: () => number;
  /** How large to draw dots, for the sharpness of the screen. */
  pointScale: number;
  /** Whether to do with less, as on a phone. */
  sparing: boolean;
}

/**
 * How our galaxy came to be. It is an illustration, but one that follows what is known: every dot goes round as
 * fast as measured, galaxies that joined did so when the ages of their stars say, and it all ends as the picture
 * of today. Each place follows from the moment alone, so time can be dragged either way.
 */
export class MilkyWayPast {
  /** Add it to the galaxy's frame. */
  readonly group = new Group();
  private readonly guests: Guest[];
  private readonly sun: Vector3;
  private readonly materials: ShaderMaterial[];
  private readonly disc: ShaderMaterial;
  private readonly strays: ShaderMaterial;
  private readonly gas: ShaderMaterial;
  private readonly star: ShaderMaterial;

  constructor({ picture, sun, random, pointScale, sparing }: MilkyWayPastOptions) {
    this.sun = sun;
    this.guests = guestsOf(random);
    this.disc = discMaterial(pointScale);
    this.strays = strayMaterial(pointScale, this.guests);
    this.gas = gasMaterial(pointScale);
    this.star = sunMaterial(pointScale);
    this.materials = [this.gas, this.disc, this.strays, this.star];
    const point = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
    // Gas comes in along a few streams, as it does in simulations of other galaxies.
    const streams = Array.from({ length: 5 }, () => direction(random));
    for (const [geometry, material] of [[gasOf(streams, random, sparing ? 9000 : 26_000), this.gas], [discOf(picture, streams, random), this.disc], [straysOf(this.guests, random, sparing ? 0.4 : 1), this.strays], [point, this.star]] as const) {
      const points = new Points(geometry, material);
      points.frustumCulled = false;
      this.group.add(points);
    }
    this.group.visible = false;
  }

  /** Where the Sun was at an age of the universe in seconds, or where the cloud was from which it formed. */
  sunAt(age: number, out = new Vector3()): Vector3 {
    const back = (NOW - age / MYR) * turning(Math.hypot(this.sun.x, this.sun.y));
    return out.copy(this.sun).applyAxisAngle(UP, back);
  }

  /** Where the Sun or one of the galaxies that came by is at an age, or null if it is not there. */
  whereIs(name: string, age: number): Vector3 | null {
    const guest = this.guests.find((guest) => guest.name === name);
    return name === 'Sun' ? this.sunAt(age) : guest ? placeOn(guest.path, age / MYR) : null;
  }

  /** What has a name at an age, besides the Sun. */
  places(age: number): PastPlace[] {
    const time = age / MYR;
    return this.guests.flatMap(({ name, path, from, until }) => (name && time > from && time < until ? [{ name, position: placeOn(path, time) }] : []));
  }

  /** Draws it at an age. `solid` is how much a dot of today's picture covers. */
  update({ viewport }: ViewState, age: number, shown: number, solid: number): void {
    this.group.visible = shown > 0;
    if (!this.group.visible) return;
    const time = Math.min(NOW, age / MYR);
    for (const { uniforms } of this.materials) {
      uniforms.time!.value = time;
      uniforms.shown!.value = shown;
      // Small screens have room for fewer dots.
      uniforms.dots!.value = Math.min(1.3, Math.max(0.75, viewport.height / 800));
    }
    // From far away, dots are dimmer, because there are more of them in the same place.
    for (const { uniforms } of [this.disc, this.strays]) uniforms.solid!.value = Math.max(solid, 0.02);
    this.disc.uniforms.busy!.value = busyAt(time);
    this.guests.forEach(({ path }, i) => placeOn(path, time, this.strays.uniforms.guests!.value[i]));
    this.sunAt(age, this.star.uniforms.at!.value);
  }

  dispose(): void {
    for (const child of this.group.children) (child as Points).geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}

const UP = new Vector3(0, 0, 1);
/** Like a bell, with most values within 1 of 0. */
const bell = (random: () => number) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const direction = (random: () => number) => new Vector3(bell(random), bell(random), bell(random)).normalize();

/** How much brighter new stars were than usual. Today it is 1. */
const busyAt = (time: number) => 1 + BURSTS.reduce((sum, when) => sum + 0.8 * Math.exp(-(((time - when) / 170) ** 2)), 0);

// --- The disc ------------------------------------------------------------------

/** When the stars that a dot stands for formed: in the middle first, and farther out later. */
function bornAt(part: number, r: number, random: () => number): number {
  const early = part === GALAXY_PARTS.bar ? 2.6 : 2.1 - 1.4 * Math.min(1, r / 14_000);
  if (random() < 0.24) return Math.min(NOW - 60, BURSTS[Math.floor(random() ** 1.5 * BURSTS.length)]! + 130 * bell(random));
  return 500 + (NOW - 700) * random() ** early;
}

function discOf({ positions, colors, parts }: GalaxyPicture, streams: readonly Vector3[], random: () => number): BufferGeometry {
  const count = parts.length;
  const [born, far, more] = [new Float32Array(count * 2), new Float32Array(count * 3), new Float32Array(count * 2)];
  for (let i = 0; i < count; i++) {
    const [x, y] = [positions[i * 3]!, positions[i * 3 + 1]!];
    const when = bornAt(parts[i]!, Math.hypot(x, y), random);
    born.set([when, 700 + 1100 * random()], i * 2);
    far.set(comingFrom(streams, random).toArray(), i * 3);
    more.set([parts[i]!, random()], i * 2);
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(Float32Array.from(positions), 3))
    .setAttribute('color', new BufferAttribute(Float32Array.from(colors), 3))
    .setAttribute('born', new BufferAttribute(born, 2))
    .setAttribute('far', new BufferAttribute(far, 3))
    .setAttribute('more', new BufferAttribute(more, 2));
}

/** Where some gas starts to fall: in one of the streams, or from anywhere. */
function comingFrom(streams: readonly Vector3[], random: () => number): Vector3 {
  const from = streams[Math.floor(random() * streams.length)]!.clone().multiplyScalar(50_000 + 190_000 * random() ** 0.8);
  return from.addScaledVector(direction(random), from.length() * (random() < 0.65 ? 0.28 : 0.9) * Math.sqrt(random()));
}

/** Gas on its way in. Once some of it has arrived, more takes its place, but ever less of it. */
function gasOf(streams: readonly Vector3[], random: () => number, count: number): BufferGeometry {
  const [far, more] = [new Float32Array(count * 3), new Float32Array(count * 4)];
  for (let i = 0; i < count; i++) {
    far.set(comingFrom(streams, random).toArray(), i * 3);
    more.set([random(), 1500 + 2200 * random(), 2500 + 11_000 * random(), 2 * Math.PI * random()], i * 4);
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(far, 3)).setAttribute('more', new BufferAttribute(more, 4));
}

/** A dot hides as much of what is behind it as it says: all of it for stars of today, and nothing for gas. */
const BLEND = { transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
const ROUND_DOT = /* glsl */ `
  varying vec4 vColor;
  void main() {
    vec2 at = gl_PointCoord * 2.0 - 1.0;
    float inside = 1.0 - smoothstep(0.55, 1.0, dot(at, at));
    gl_FragColor = vColor * inside;
  }`;
const SHARED = () => ({ time: { value: NOW }, shown: { value: 0 }, dots: { value: 1 } });
const GONE = 'gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec4(0.0); return;';

function discMaterial(pointScale: number): ShaderMaterial {
  return new ShaderMaterial({
    ...BLEND,
    uniforms: { ...SHARED(), solid: { value: 0.5 }, busy: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute vec2 born;
      attribute vec3 far;
      attribute vec2 more;
      uniform float time;
      uniform float shown;
      uniform float dots;
      uniform float solid;
      uniform float busy;
      varying vec4 vColor;

      vec2 turned(vec2 at, float angle) {
        float s = sin(angle), c = cos(angle);
        return vec2(c * at.x - s * at.y, s * at.x + c * at.y);
      }

      void main() {
        float ago = ${NOW.toFixed(3)} - time;
        float r = length(position.xy);
        float calm = smoothstep(${CALM[0].toFixed(1)}, ${CALM[1].toFixed(1)}, time);
        vec3 at = position;
        bool arm = more.x > 1.5;
        if (more.x < 0.5) {
          // The bar turns as one. Before there was one, the stars of it were spread out evenly.
          const vec2 along = vec2(-0.8660254, 0.5);
          float formed = smoothstep(${BAR_FROM.toFixed(1)}, ${(BAR_FROM + BAR_TAKES).toFixed(1)}, time);
          vec2 inBar = vec2(at.x * along.x + at.y * along.y, at.y * along.x - at.x * along.y);
          inBar *= vec2(mix(0.42, 1.0, formed), mix(1.45, 1.0, formed));
          at.xy = turned(vec2(inBar.x * along.x - inBar.y * along.y, inBar.x * along.y + inBar.y * along.x), ago * ${BAR_TURN.toFixed(7)});
        } else if (arm) {
          // So do the arms. They wind up and open again.
          float sway = 0.55 * sin(ago / 640.0) * log(max(r, 800.0) / 8178.0) + (1.0 - calm) * (more.y - 0.5) * 5.0;
          at.xy = turned(at.xy, ago * ${ARMS_TURN.toFixed(7)} + sway);
        } else {
          at.xy = turned(at.xy, ago * ${ROUND.toFixed(3)} / length(vec2(r, 900.0)));
        }
        // It was smaller and thicker.
        at *= vec3(vec2(mix(0.4, 1.0, smoothstep(600.0, 9000.0, time))), 1.0 + 3.2 * (1.0 - calm));

        vec4 light;
        float size = 1.5;
        if (arm) {
          // Here it is always new stars that shine, wherever the arm is just then.
          float there = smoothstep(0.0, 0.12, smoothstep(700.0, 2600.0, time) - more.y);
          if (there == 0.0) { ${GONE} }
          light = vec4(color * mix(1.0, busy, 0.6), 1.0) * solid * there;
        } else {
          float age = time - born.x;
          float falling = clamp(1.0 + age / born.y, 0.0, 1.0);
          if (falling == 0.0) { ${GONE} }
          // Gas falls ever faster, and is carried along round the middle as it does.
          at = mix(far * (0.75 + 0.25 * falling), at, 1.0 - pow(1.0 - falling, 0.62));
          if (age < 0.0) {
            light = vec4(vec3(0.16, 0.24, 0.62) * 0.35 * smoothstep(0.0, 0.25, falling) * (0.35 + 0.65 * falling), 0.0);
            size = 1.3;
          } else {
            // New stars are blue and bright. The bright ones do not last.
            float fresh = exp(-age / 260.0) * step(age, ago + 2000.0) * smoothstep(0.0, 400.0, ago);
            light = vec4(mix(color, vec3(0.62, 0.76, 1.0), min(1.0, 1.3 * fresh)) * (1.0 + 0.8 * fresh), 1.0 - 0.6 * fresh) * solid * (1.0 + 1.5 * fresh);
            size += 0.9 * fresh;
          }
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        gl_PointSize = size * dots * ${pointScale.toFixed(2)};
        vColor = light * shown;
      }`,
    fragmentShader: ROUND_DOT,
  });
}

function gasMaterial(pointScale: number): ShaderMaterial {
  return new ShaderMaterial({
    ...BLEND,
    uniforms: SHARED(),
    vertexShader: /* glsl */ `
      attribute vec4 more;
      uniform float time;
      uniform float shown;
      uniform float dots;
      varying vec4 vColor;
      void main() {
        float falling = fract(more.x + time / more.y);
        // Most of it came early on.
        float plenty = 0.12 + 0.88 * exp(-max(0.0, time - 2500.0) / 2600.0);
        float there = smoothstep(0.0, 0.18, falling) * (1.0 - smoothstep(0.93, 1.0, falling)) * smoothstep(0.0, 0.3, plenty - more.x * 0.8) * shown;
        if (there <= 0.0) { ${GONE} }
        // It swings round more and more as it gets nearer, and ends up in the disc.
        float left = pow(1.0 - falling, 0.62);
        float r = mix(more.z * mix(0.4, 1.0, smoothstep(600.0, 9000.0, time)), length(position), left);
        float swing = 1.7 * (1.0 - left) * (1.0 - left) + 0.25 * sin(length(position) / 30000.0);
        vec3 way = normalize(mix(vec3(cos(more.w), sin(more.w), 0.0), normalize(position), smoothstep(0.0, 0.35, left)));
        way.z *= mix(0.15, 1.0, left);
        float s = sin(-swing), c = cos(swing);
        vec3 at = r * normalize(vec3(c * way.x - s * way.y, s * way.x + c * way.y, way.z));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        gl_PointSize = mix(3.0, 6.0, left) * dots * ${pointScale.toFixed(2)};
        vColor = vec4(mix(vec3(0.30, 0.36, 0.95), vec3(0.42, 0.24, 0.85), left) * 0.16 * there, 0.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vColor;
      void main() {
        vec2 at = gl_PointCoord * 2.0 - 1.0;
        gl_FragColor = vColor * max(0.0, exp(-3.5 * dot(at, at)) - 0.03);
      }`,
  });
}

function sunMaterial(pointScale: number): ShaderMaterial {
  return new ShaderMaterial({
    ...BLEND,
    uniforms: { ...SHARED(), at: { value: new Vector3() } },
    vertexShader: /* glsl */ `
      uniform float time;
      uniform float shown;
      uniform vec3 at;
      varying vec4 vColor;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        gl_PointSize = ${(6 * pointScale).toFixed(2)};
        vColor = vec4(1.0, 0.93, 0.72, 1.0) * shown * smoothstep(${(SUN_FROM - 60).toFixed(1)}, ${SUN_FROM.toFixed(1)}, time);
      }`,
    fragmentShader: ROUND_DOT,
  });
}

// --- Those that joined ----------------------------------------------------------

/** Kiloparsecs and kilometres a second into parsecs and millions of years. */
const kpc = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(1000);
const kms = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(PER_MYR);

function guestsOf(random: () => number): Guest[] {
  const guests: Guest[] = [
    // Where these are today, and which way they go: Vasiliev, Belokurov and Erkal 2021. Back from there, our galaxy's pull says where they were.
    { name: 'Sagittarius Dwarf', path: pathOf(kpc(17.9, 2.6, -6.6), kms(239.5, -29.6, 213.5), NOW, 5600, 620), from: 7000, until: NOW + 1, size: 1500, stars: 7000, loses: 0.7, color: new Color(1, 0.72, 0.45) },
    { name: 'Large Magellanic Cloud', path: pathOf(kpc(-0.6, -41.3, -27.1), kms(-63.9, -213.8, 206.6), NOW, 9000, 0), from: 11_900, until: NOW + 1, size: 2600, stars: 5000, loses: 0, color: new Color(0.6, 0.78, 1) },
    // How much our galaxy slows down the first of them is chosen so that it dives through the disc when more stars than usual formed there: 5.7 billion years ago.
    // It came in steeply and against the turning of the disc, but from where is made up.
    { name: 'Gaia-Enceladus', path: pathOf(kpc(101, -78, 56), kms(-70, 38, -34), 900, 5000, 900), from: 1000, until: 2900, size: 2700, stars: 11_000, loses: 1, color: new Color(1, 0.6, 0.72) },
  ];
  // Of the many small ones before that, only that there were some is known.
  for (let i = 0; i < 9; i++) {
    const way = direction(random);
    const speed = direction(random).cross(way).normalize().multiplyScalar(14 + 22 * random()).addScaledVector(way, -25 - 25 * random());
    const start = 200 + 90 * i;
    guests.push({ name: null, path: pathOf(way.multiplyScalar(24_000 + 26_000 * random()), speed, start, start + 3200, 4200), from: start, until: start + 1500 + 500 * random(), size: 700 + 700 * random(), stars: 900 + Math.floor(1300 * random()), loses: 1, color: new Color().setHSL(0.6 + 0.12 * random(), 0.75, 0.78) });
  }
  return guests;
}

/** Stars of galaxies that came to ours. Each stays with its own until it is torn off, and then goes its own way. */
function straysOf(guests: readonly Guest[], random: () => number, share: number): BufferGeometry {
  const count = guests.reduce((sum, { stars }) => sum + Math.floor(stars * share), 0);
  const names = ['first', 'second', 'path', 'more'] as const;
  const data = Object.fromEntries(names.map((name) => [name, new Float32Array(count * 4)])) as Record<(typeof names)[number], Float32Array>;
  let i = 0;
  const [at, next, first, second, spin] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  guests.forEach((guest, number) => {
    const torn = whenTorn(guest);
    for (let star = Math.floor(guest.stars * share); star > 0; star--, i++) {
      // Within its own galaxy: most of them near the middle.
      const inside = direction(random).multiplyScalar(guest.size * Math.min(3, 0.75 / Math.sqrt((0.02 + 0.98 * random()) ** (-2 / 3) - 0.99)));
      const leaves = random() < guest.loses ? torn(random()) : Infinity;
      data.more.set([number, inside.x, inside.y, inside.z], i * 4);
      data.first[i * 4 + 3] = leaves === Infinity ? 1e9 : leaves;
      if (leaves === Infinity) continue;
      placeOn(guest.path, leaves, at);
      placeOn(guest.path, leaves + PATH_STEP, next);
      const speed = next.sub(at).divideScalar(PATH_STEP);
      const strewn = Math.max(18, 0.2 * speed.length());
      speed.add(first.set(bell(random), bell(random), bell(random)).multiplyScalar(strewn));
      at.add(inside);
      const r = Math.max(200, at.length());
      first.copy(at).divideScalar(at.length());
      const outwards = speed.dot(first);
      spin.crossVectors(first, speed).normalize();
      second.crossVectors(spin, first);
      const path = rosetteOf(r, outwards, speed.dot(second));
      data.first.set(first.toArray(), i * 4);
      data.second.set([...second.toArray(), angleOn(path.stretch, path.start)], i * 4);
      data.path.set([path.middle, path.stretch, path.rate, path.start], i * 4);
      // How far round it goes for each time out and in. Only positive numbers are left for the galaxy it is from.
      data.more[i * 4] = number + 0.4 * path.round;
    }
  });
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  for (const name of names) geometry.setAttribute(name, new BufferAttribute(data[name], 4));
  return geometry;
}

/** For numbers from 0 to 1, when a galaxy loses its stars: mostly while it is near the middle, and all of them by the end. */
function whenTorn({ path, from, until }: Guest): (share: number) => number {
  const at = new Vector3();
  const end = Math.min(until, NOW - 40);
  const sums = [0];
  for (let time = from; time < end; time += PATH_STEP) {
    const r = placeOn(path, time, at).length();
    sums.push(sums.at(-1)! + (r < 60_000 ? (20_000 / Math.max(r, 3000)) ** 2 : 0));
  }
  const total = sums.at(-1)! || 1;
  return (share) => from + PATH_STEP * Math.max(0, sums.findIndex((sum) => sum >= share * total));
}

function strayMaterial(pointScale: number, guests: readonly Guest[]): ShaderMaterial {
  const count = guests.length;
  return new ShaderMaterial({
    ...BLEND,
    uniforms: {
      ...SHARED(),
      solid: { value: 0.5 },
      guests: { value: guests.map(() => new Vector3()) },
      tints: { value: guests.map(({ color }) => new Vector3(color.r, color.g, color.b)) },
      begins: { value: guests.map(({ from }) => from) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 first;
      attribute vec4 second;
      attribute vec4 path;
      attribute vec4 more;
      uniform float time;
      uniform float shown;
      uniform float dots;
      uniform float solid;
      uniform vec3 guests[${count}];
      uniform vec3 tints[${count}];
      uniform float begins[${count}];
      varying vec4 vColor;

      float angleOn(float e, float through) {
        float beta = e / (1.0 + sqrt(1.0 - e * e));
        return through + 2.0 * atan(beta * sin(through), 1.0 - beta * cos(through));
      }

      void main() {
        int guest = int(more.x);
        float since = time - first.w;
        float there = smoothstep(0.0, 350.0, time - begins[guest]);
        if (there == 0.0) { ${GONE} }
        vec3 at;
        float faint = 1.0;
        if (since < 0.0) {
          // They swarm round the middle of their own galaxy.
          float angle = time * 0.03 * 1500.0 / max(400.0, length(more.yzw));
          float s = sin(angle), c = cos(angle);
          at = guests[guest] + vec3(c * more.y - s * more.z, s * more.y + c * more.z, more.w);
        } else {
          float through = path.w + path.z * since;
          float angle = (angleOn(path.y, through) - second.w) * fract(more.x) / 0.4;
          at = path.x * (1.0 - path.y * cos(through)) * (cos(angle) * first.xyz + sin(angle) * second.xyz);
          faint = mix(0.8, 0.3, smoothstep(0.0, 1800.0, since));
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        gl_PointSize = 1.5 * dots * ${pointScale.toFixed(2)};
        vColor = vec4(tints[guest], 0.5) * min(0.8, solid * (since < 0.0 ? 7.0 : 8.0)) * faint * there * shown;
      }`,
    fragmentShader: ROUND_DOT,
  });
}
