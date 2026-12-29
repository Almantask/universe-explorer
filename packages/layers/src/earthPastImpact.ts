import { BufferAttribute, BufferGeometry, Color, DataArrayTexture, DoubleSide, Group, LinearFilter, Matrix3, Matrix4, Mesh, NearestFilter, Points, Quaternion, RepeatWrapping, RGBAIntegerFormat, RGFormat, RingGeometry, ShaderMaterial, ShortType, SphereGeometry, Vector3, Vector4, type Data3DTexture, type Texture } from 'three';
import { BLENDS, blankShapes, GLOW, LAVA, SHARED } from './earthPastGround';
import { GRAIN } from './grainTexture';

/** What pipeline/moon_impact.py makes of a simulation of the blow that made the Moon. Lengths are in radii of the Earth. */
export interface ImpactIndex {
  /** When each moment was, in hours after the two were 3.6 radii apart. */
  hours: number[];
  /** Of the maps that hold the shape of the Earth and of Theia. */
  columns: number;
  rows: number;
  /** How many particles there are that are thrown up at some time. */
  count: number;
  step: number;
  /** For how many moments Theia is one piece, and where its middle is at each of them. */
  whole: number;
  theia: [number, number, number][];
  /** From which moment on the largest lump of what goes round holds together, where it is, and how far it is spread. */
  formed: number;
  clump: [number, number, number][];
  spread: number[];
}

export interface Impact {
  index: ImpactIndex;
  /** For each moment, how far the ground is from the middle, and how hot it is. */
  earth: Uint8Array<ArrayBuffer>;
  theia: Uint8Array<ArrayBuffer>;
  /** The three particles next to each when it flew out. */
  beside: Uint16Array;
  /** For each moment and particle, its place in steps, and how hot it is, from 0 to 255. */
  paths: Int16Array<ArrayBuffer>;
}

/** So many particles in a row of a picture that holds their places. */
const ACROSS = 128;

/** Takes the file apart. */
export function readImpact(index: ImpactIndex, buffer: ArrayBuffer): Impact {
  const { hours, columns, rows, count, whole } = index;
  const moments = hours.length;
  const map = 2 * columns * rows;
  const each = moments * count;
  const length = map * (moments + whole) + 6 * count + 7 * each;
  if (buffer.byteLength !== length) throw new Error(`${buffer.byteLength} bytes instead of ${length}`);
  let at = 0;
  const take = (bytes: number) => new Uint8Array(buffer.slice(at, (at += bytes)));
  const earth = take(map * moments);
  const theia = take(map * whole);
  const beside = new Uint16Array(take(6 * count).buffer);
  const [low, high, warm] = [take(3 * each), take(3 * each), take(each)];
  const layer = 4 * ACROSS * Math.ceil(count / ACROSS);
  const paths = new Int16Array(layer * moments);
  for (let particle = 0; particle < count; particle++) {
    for (let axis = 0; axis < 3; axis++) {
      // Each step is what it was before, and what differs from that.
      let [place, move] = [0, 0];
      for (let moment = 0, from = (3 * particle + axis) * moments; moment < moments; moment++, from++) {
        const coded = low[from]! | (high[from]! << 8);
        move += coded & 1 ? -((coded + 1) >> 1) : coded >> 1;
        place += move;
        paths[moment * layer + 4 * particle + axis] = place;
      }
    }
    let heat = 0;
    for (let moment = 0; moment < moments; moment++) {
      heat = (heat + warm[particle * moments + moment]!) & 255;
      paths[moment * layer + 4 * particle + 3] = heat;
    }
  }
  return { index, earth, theia, beside, paths };
}

/** How much each of four moments counts at a time between the middle two, so that everything moves smoothly: Catmull and Rom, for moments that are not evenly spread. */
export function weightsAt(hours: readonly number[], now: number): { first: number; weights: [number, number, number, number]; frame: number } {
  const last = hours.length - 1;
  let k = 0;
  while (k < last - 1 && hours[k + 1]! <= now) k++;
  const share = Math.min(1, Math.max(0, (now - hours[k]!) / (hours[k + 1]! - hours[k]!)));
  const [h0, h1, h2, h3] = [hours[Math.max(0, k - 1)]!, hours[k]!, hours[k + 1]!, hours[Math.min(last, k + 2)]!];
  const [s2, s3] = [share * share, share ** 3];
  const [begins, leaves, ends, arrives] = [2 * s3 - 3 * s2 + 1, s3 - 2 * s2 + share, 3 * s2 - 2 * s3, s3 - s2];
  const [before, after] = [(leaves * (h2 - h1)) / (h2 - h0), (arrives * (h2 - h1)) / (h3 - h1)];
  return { first: k - 1, weights: [-before, begins - after, ends + before, after], frame: k + share };
}

/** When the two touch, in hours of the recording. */
export const CONTACT = 0.56;
/** The hours that a share of the slider after the blow stands for. At first they go by slowly, because that is when most happens. */
export function hoursAt(since: number): number {
  if (since >= 0) return CONTACT + 0.75 * ((1 + since / 0.03) ** 2.2 - 1);
  return CONTACT + 55 * since - 900 * since * since;
}

/** How large the Moon is, for a radius of the Earth of 1. */
export const MOON_SIZE = 0.2727;
/** From when on dots that go round on their own take over from the recording, in hours, and how much of the slider after the blow they take to become the Moon. */
const DISC_FROM = [5.5, 10.5] as const;
const DISC_GONE = [0.075, 0.128] as const;
/** How often the Moon goes round over the whole slider. Really, it was tens of billions of times. */
export const MOON_TURNS = 26;
/** When the Moon leaves the way of the lump in the recording for its own, as a share of the slider after the blow. */
const OWN_WAY = [0.084, 0.16] as const;
/** The mass of both together, for how fast things go round them, in radii and hours. */
const PULL = 1.03 * 4.47 ** 2;

const smooth = (value: number, from: number, to: number) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

export interface ImpactMoment {
  /** The share of the slider since the blow, negative before it. */
  since: number;
  share: number;
  /** From 0 to 1. */
  shown: number;
  /** All of these in the axes of the globe and in its radii: the camera, where light comes from, and where the Moon is to be once it goes its own way. */
  eye: Vector3;
  light: Vector3;
  moon: Vector3;
  /** Turns the axes of the view that the story opens with into those of the globe. */
  back: Quaternion;
  /** From 0 to 1, how hot the Moon still is once it has formed. */
  moonHeat: number;
  dots: number;
  /** Rows of pixels of the view. */
  high: number;
}

/**
 * The blow that made the Moon, as a simulation worked it out. The Earth itself is drawn elsewhere, and only gets its
 * shape from here. Where everything is follows from the moment alone.
 */
export class MoonImpact {
  /** Add it to the globe, whose radius is 1. */
  readonly group = new Group();
  readonly theia: Mesh<SphereGeometry, ShaderMaterial>;
  readonly moon: Mesh<SphereGeometry, ShaderMaterial>;
  /** For the Earth: its shape and heat at each moment, which one it is, and how to turn a direction to look them up. */
  shapes: Texture = blankShapes();
  frame = 0;
  readonly plane = new Matrix3();
  /** Hours since the recording began, for the moment that is shown. */
  hours = -10;
  /** Where the two touch, in the axes of the globe. */
  readonly touch = new Vector3();
  private readonly pieces: Points<BufferGeometry, ShaderMaterial>;
  private readonly mist: Points<BufferGeometry, ShaderMaterial>;
  private readonly disc: Points<BufferGeometry, ShaderMaterial>;
  private readonly sheet: Mesh<RingGeometry, ShaderMaterial>;
  private readonly random: () => number;
  private readonly sparing: boolean;
  private impact: Impact | null = null;
  /** Where Theia came from: its place every so many hours before the recording begins. */
  private approach: Vector3[] = [];

  constructor({ random, sparing, pointScale, grains, sphere }: { random: () => number; sparing: boolean; pointScale: number; grains: Data3DTexture; sphere: SphereGeometry }) {
    this.random = random;
    this.sparing = sparing;
    this.theia = new Mesh(sphere, worldMaterial(grains));
    this.moon = new Mesh(sphere, worldMaterial(grains));
    this.pieces = new Points(new BufferGeometry(), piecesMaterial(grains, pointScale, false));
    this.mist = new Points(new BufferGeometry(), piecesMaterial(grains, pointScale, true));
    this.disc = new Points(discOf(random, sparing ? 10_000 : 44_000), discMaterial(grains, pointScale));
    this.sheet = new Mesh(new RingGeometry(1.0, SHEET, 160, 1), sheetMaterial(grains));
    for (const [i, part] of [this.theia, this.moon, this.sheet, this.disc, this.mist, this.pieces].entries()) {
      part.frustumCulled = false;
      part.renderOrder = 11 + i;
      part.visible = false;
      this.group.add(part);
    }
  }

  /** Whether the recording is there. Without it, Theia still comes and the Moon still forms, but nothing is thrown up. */
  get ready(): boolean {
    return this.impact !== null;
  }

  set recording(impact: Impact) {
    const { index, earth, theia, beside, paths } = impact;
    this.impact = impact;
    this.shapes = shapesOf(earth, index, index.hours.length);
    this.theia.material.uniforms.shapes!.value = shapesOf(theia, index, index.whole);
    const layers = new DataArrayTexture(paths, ACROSS, Math.ceil(index.count / ACROSS), index.hours.length);
    Object.assign(layers, { format: RGBAIntegerFormat, type: ShortType, internalFormat: 'RGBA16I', minFilter: NearestFilter, magFilter: NearestFilter, unpackAlignment: 1, needsUpdate: true });
    // As many dots, however fine the simulation is.
    const [each, clouds] = (this.sparing ? [14_000, 1200] : [60_000, 4000]).map((many) => many / index.count) as [number, number];
    this.pieces.geometry = piecesOf(this.random, index.count, beside, each);
    this.mist.geometry = piecesOf(this.random, index.count, beside, clouds);
    for (const { material } of [this.pieces, this.mist]) {
      material.uniforms.paths!.value = layers;
      material.uniforms.unit!.value = index.step;
    }
    this.approach = approachOf(index);
  }

  /** Where Theia is, in the axes of the recording. */
  private theiaAt(hours: number): Vector3 {
    const { impact, approach } = this;
    if (!impact) {
      // On a line that is about right.
      return new Vector3(3.6 - 4.4 * hours, 1.6 * hours, 0);
    }
    const { index } = impact;
    if (hours >= 0) return blend(index.theia, index.hours.slice(0, index.whole), hours);
    const at = Math.min(approach.length - 1.001, -hours / APPROACH_STEP);
    return approach[Math.floor(at)]!.clone().lerp(approach[Math.floor(at) + 1]!, at % 1);
  }

  update({ since, share, shown, eye, light, moon, back, moonHeat, dots, high }: ImpactMoment): void {
    const hours = (this.hours = hoursAt(since));
    const { impact, theia, plane } = this;
    // The plane in which it all goes round is tilted towards whoever looks from where the story opens.
    const { x, y, z, out } = planeOf(back);
    plane.set(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z);
    this.touch.copy(out(this.theiaAt(CONTACT))).normalize();
    const { weights, first, frame } = weightsAt(impact?.index.hours ?? [0, 1], hours);
    this.frame = hours < 0 ? 0 : frame;

    for (const part of [this.theia, this.moon, this.pieces, this.mist, this.disc, this.sheet]) {
      const { uniforms } = part.material;
      uniforms.eye!.value.copy(eye);
      uniforms.light!.value.copy(light);
      uniforms.shown!.value = shown;
      uniforms.share!.value = share;
      if (uniforms.dots) uniforms.dots.value = dots;
      if (uniforms.high) uniforms.high.value = high;
      if (uniforms.plane) uniforms.plane.value.copy(plane);
      if (uniforms.hours) uniforms.hours.value = hours;
    }

    const whole = impact ? impact.index.hours[impact.index.whole - 1]! : CONTACT;
    theia.visible = hours > -9 && hours < whole;
    if (theia.visible) {
      theia.position.copy(out(this.theiaAt(hours)));
      const { uniforms } = theia.material;
      uniforms.frame!.value = Math.min(Math.max(0, this.frame), (impact?.index.whole ?? 1) - 1.001);
      uniforms.shaped!.value = impact ? 1 : 0;
      uniforms.molten!.value = 0.30 + 0.5 * smooth(hours, CONTACT - 0.05, CONTACT + 0.3);
      theia.scale.setScalar(impact ? 1 : 0.53);
    }

    for (const part of [this.pieces, this.mist]) {
      const { uniforms } = part.material;
      const last = impact ? impact.index.hours.at(-1)! : 0;
      uniforms.there!.value = smooth(hours, CONTACT - 0.02, CONTACT + 0.12) * (1 - smooth(hours, last - 4, last));
      part.visible = impact !== null && uniforms.there!.value > 0;
      uniforms.first!.value = first;
      uniforms.weights!.value.set(...weights);
    }

    const gathers = smooth(since, ...DISC_GONE);
    for (const part of [this.disc, this.sheet]) {
      part.visible = hours > DISC_FROM[0] && gathers < 1;
      part.material.uniforms.there!.value = smooth(hours, ...DISC_FROM);
      part.material.uniforms.gathers!.value = gathers;
    }
    this.sheet.quaternion.setFromRotationMatrix(TURN.makeBasis(x, y, z));

    this.placeMoon(since, moon, back, moonHeat);
  }

  /** Where Theia, the Moon or the place where the two touched is, `since` the blow as a share of the slider. All of it is for a globe turned by `back`, and in its radii. */
  whereIs(name: 'Theia' | 'Moon' | 'touch', since: number, goal: Vector3, back: Quaternion): Vector3 | null {
    const { out } = planeOf(back);
    if (name === 'touch') return out(this.theiaAt(CONTACT)).normalize();
    if (name === 'Theia') return out(this.theiaAt(Math.min(CONTACT, hoursAt(since))));
    return this.moonWay(since, goal, back)?.at ?? null;
  }

  /** The Moon is a lump in the recording at first, and then finds its own way. Null before it is there. */
  private moonWay(since: number, goal: Vector3, back: Quaternion): { at: Vector3; there: Vector3; formed: number; spread: number } | null {
    const { impact } = this;
    const hours = hoursAt(since);
    const index = impact?.index;
    const formed = index ? index.hours[index.formed]! : 2;
    if (!(since > 0 && hours > formed)) return null;
    const { z: normal, out } = planeOf(back);
    const own = smooth(since, ...OWN_WAY);
    const [there, spread] = index ? [blend(index.clump, index.hours, hours), along1(index.spread, index.hours, hours)] : [new Vector3(-3, 2, 0), 0];
    // From when the recording ends on, it goes on round as its height has it.
    const last = index?.hours.at(-1) ?? 0;
    let speed = 0;
    if (index && hours > last) {
      const [now, before] = [new Vector3(...index.clump.at(-1)!), new Vector3(...index.clump.at(-2)!)];
      speed = Math.atan2(before.x * now.y - before.y * now.x, before.x * now.x + before.y * now.y) / (last - index.hours.at(-2)!);
      there.copy(now).applyAxisAngle(NORTH, speed * (hours - last));
    }
    const from = out(there);
    // It is turned about the axis of its way, which leans over from that of the blow to that of today.
    const [a, b] = [from.clone().normalize(), goal.clone().normalize()];
    const axis = normal.clone().lerp(NORTH, own).normalize();
    const flat = (v: Vector3, axis: Vector3) => v.clone().addScaledVector(axis, -v.dot(axis)).normalize();
    const angle = (from: Vector3, to: Vector3, axis: Vector3) => Math.atan2(new Vector3().crossVectors(from, to).dot(axis), from.dot(to));
    const fa = flat(a, axis);
    let apart = angle(fa, flat(b, axis), axis);
    if (own > 0 && own < 1) {
      // Both go round, so they pass each other. The way between them is counted on from the middle of this time, or the Moon would jump to the other side.
      const middle = (OWN_WAY[0] + OWN_WAY[1]) / 2;
      const gone = speed * (hoursAt(since) - hoursAt(middle));
      const half = normal.clone().lerp(NORTH, 0.5).normalize();
      const lump = flat(a.clone().applyAxisAngle(normal, -gone), half);
      const goes = MOON_TURNS * 2 * Math.PI * (since - middle);
      const about = angle(lump, flat(b.clone().applyAxisAngle(NORTH, -goes), half), half) + goes - gone;
      apart += Math.round((about - apart) / (2 * Math.PI)) * 2 * Math.PI;
    }
    const high = a.dot(axis) * (1 - own) + b.dot(axis) * own;
    const at = fa.clone().applyAxisAngle(axis, apart * own).multiplyScalar(Math.sqrt(Math.max(0, 1 - high * high))).addScaledVector(axis, high);
    return { at: at.multiplyScalar(from.length() * (1 - own) + goal.length() * own), there, formed, spread };
  }

  private placeMoon(since: number, goal: Vector3, back: Quaternion, heat: number): void {
    const { moon, hours } = this;
    const way = this.moonWay(since, goal, back);
    moon.visible = way !== null;
    if (!way) return;
    const { at, there, formed, spread } = way;
    for (const { material } of [this.pieces, this.mist]) material.uniforms.lump!.value.set(there.x, there.y, there.z, smooth(hours, formed, formed + 1.5));
    moon.position.copy(at);
    // It sweeps up the disc.
    const grown = 0.13 + 0.87 * smooth(since, 0.03, DISC_GONE[1]);
    moon.scale.setScalar(MOON_SIZE * Math.cbrt(grown) * smooth(hours, formed, formed + 1.5) * (1 - 0.5 * smooth(spread, 0.2, 0.6)));
    moon.material.uniforms.molten!.value = heat * (1 - 0.62 * smooth(since, 0.04, 0.12));
    moon.material.uniforms.shaped!.value = 0;
  }

  dispose(): void {
    this.shapes.dispose();
    this.theia.material.uniforms.shapes!.value.dispose();
    this.pieces.material.uniforms.paths!.value?.dispose();
    for (const part of [this.theia, this.moon, this.pieces, this.mist, this.disc, this.sheet]) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}

const NORTH = new Vector3(0, 0, 1);
const TURN = new Matrix4();
/** How far the disc reaches. */
const SHEET = 5.6;
/** The axes of the recording, for the view that the story opens with: that from 14 degrees north and 12 east, with its upright leaning as that of the Solar System does. */
const [ACROSS_VIEW, DEEP_VIEW, OVER_VIEW] = (() => {
  const [latitude, longitude] = [(14 * Math.PI) / 180, (12 * Math.PI) / 180];
  const nearer = new Vector3(Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude));
  const up = NORTH.clone().applyAxisAngle(nearer, -0.38).addScaledVector(nearer, -Math.sin(latitude)).normalize();
  const over = nearer.clone().multiplyScalar(0.60).addScaledVector(up, 0.80).normalize();
  // It comes from the right.
  const right = new Vector3().crossVectors(up, nearer).normalize();
  const x = right.applyAxisAngle(over, (-84 * Math.PI) / 180);
  return [x, new Vector3().crossVectors(over, x), over];
})();

/** The plane of the recording for a globe turned by `back`: its axes, and what takes a place in it out to that globe. */
function planeOf(back: Quaternion): { x: Vector3; y: Vector3; z: Vector3; out: (at: Vector3) => Vector3 } {
  const [x, y, z] = [ACROSS_VIEW, DEEP_VIEW, OVER_VIEW].map((axis) => axis.clone().applyQuaternion(back)) as [Vector3, Vector3, Vector3];
  return { x, y, z, out: (at) => new Vector3().addScaledVector(x, at.x).addScaledVector(y, at.y).addScaledVector(z, at.z) };
}

/** The place between recorded ones. */
function blend(places: readonly (readonly [number, number, number])[], hours: readonly number[], now: number): Vector3 {
  const { first, weights } = weightsAt(hours, now);
  const at = new Vector3();
  weights.forEach((weight, i) => at.addScaledVector(HERE.set(...places[Math.min(places.length - 1, Math.max(0, first + i))]!), weight));
  return at;
}
const HERE = new Vector3();
function along1(values: readonly number[], hours: readonly number[], now: number): number {
  const { frame } = weightsAt(hours, now);
  const low = Math.min(values.length - 2, Math.floor(frame));
  return values[low]! + (values[low + 1]! - values[low]!) * (frame - low);
}

const APPROACH_STEP = 0.05;
/** Lets Theia fall backwards from where the recording begins. */
function approachOf({ theia, hours }: ImpactIndex): Vector3[] {
  const at = new Vector3(...theia[0]!);
  const speed = new Vector3(...theia[1]!).sub(at).divideScalar(hours[1]! - hours[0]!);
  const places = [at.clone()];
  const fine = 20;
  for (let i = 1; i <= 10 / APPROACH_STEP; i++) {
    for (let k = 0; k < fine; k++) {
      speed.addScaledVector(at, (PULL * APPROACH_STEP) / fine / at.length() ** 3);
      at.addScaledVector(speed, -APPROACH_STEP / fine);
    }
    places.push(at.clone());
  }
  return places;
}

function shapesOf(data: Uint8Array<ArrayBuffer>, { columns, rows }: ImpactIndex, moments: number): DataArrayTexture {
  const texture = new DataArrayTexture(data, columns, rows, moments);
  Object.assign(texture, { format: RGFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return texture;
}

/** For each dot: which particle it belongs to, towards which one beside that it lies and how far, and some chance. */
function piecesOf(random: () => number, count: number, beside: Uint16Array, each: number): BufferGeometry {
  const dots = Math.round(count * each);
  const [of, seed] = [new Float32Array(dots * 4), new Float32Array(dots * 4)];
  for (let i = 0; i < dots; i++) {
    const particle = i % count;
    const turn = Math.floor(i / count);
    of.set([particle, beside[3 * particle + (turn % 3)]!, turn === 0 ? 0 : random(), random()], i * 4);
    seed.set([random(), random(), random(), random()], i * 4);
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(dots * 3), 3))
    .setAttribute('of', new BufferAttribute(of, 4))
    .setAttribute('seed', new BufferAttribute(seed, 4));
}

function discOf(random: () => number, count: number): BufferGeometry {
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = random();
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3)).setAttribute('seed', new BufferAttribute(seed, 4));
}

// --- Shaders ------------------------------------------------------------------------

/** From 0 to 1, how much of the Sun reaches a place that the Earth may stand in front of. */
const SHADE = /* glsl */ `
  float sunAt(vec3 at, vec3 light) {
    float along = dot(at, light);
    return along > 0.0 ? 1.0 : smoothstep(0.93, 1.05, length(at - light * along));
  }
`;
/** Colours are mixed as the screen has them, so that many dots on top of each other keep theirs rather than add up to white. */
const DOT_FRAGMENT = /* glsl */ `
  varying vec4 color;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    vec2 at = gl_PointCoord * 2.0 - 1.0;
    float r = dot(at, at);
    if (r > 1.0) discard;
    gl_FragColor = vec4(color.rgb, 1.0);
    #include <colorspace_fragment>
    gl_FragColor *= color.a * EDGE;
  }
`;

/** What is thrown up: small glowing pieces, or as `soft`, the vapour that wraps them. */
function piecesMaterial(grains: Data3DTexture, pointScale: number, soft: boolean): ShaderMaterial {
  return new ShaderMaterial({
    ...BLENDS,
    depthWrite: false,
    uniforms: { ...SHARED(grains), paths: { value: null }, unit: { value: 1 }, first: { value: 0 }, weights: { value: new Vector4() }, there: { value: 0 }, hours: { value: 0 }, dots: { value: 1 }, high: { value: 800 }, plane: { value: new Matrix3() }, lump: { value: new Vector4() } },
    vertexShader: /* glsl */ `
      attribute vec4 of;
      attribute vec4 seed;
      uniform highp isampler2DArray paths;
      uniform mat3 plane;
      uniform vec3 light;
      uniform vec4 weights, lump;
      uniform float unit, there, hours, dots, high, shown;
      uniform int first;
      varying vec4 color;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ${GLOW}
      ${SHADE}
      vec4 placeOf(float which) {
        ivec3 size = textureSize(paths, 0);
        int one = int(which + 0.5);
        ivec2 at = ivec2(one % size.x, one / size.x);
        vec4 sum = vec4(0.0);
        for (int i = 0; i < 4; i++) sum += weights[i] * vec4(texelFetch(paths, ivec3(at, clamp(first + i, 0, size.z - 1)), 0));
        return vec4(sum.xyz * unit, sum.w / 255.0);
      }
      void main() {
        vec4 one = placeOf(of.x), other = placeOf(of.y);
        // Those that flew out side by side are strung out between each other, as long as they are not far apart.
        float apart = length(one.xyz - other.xyz);
        float share = of.z * smoothstep(1.8, 0.35, apart);
        vec4 both = mix(one, other, share);
        float loose = ${soft ? '0.10' : '0.030'} + 0.05 * min(1.0, apart) + 0.012 * max(0.0, hours - 0.6);
        vec3 flat_ = both.xyz + (seed.xyz - 0.5) * loose;
        vec3 at = flat_ * plane;
        float far = length(at);
        vec4 seen = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * seen;
        #include <logdepthbuf_vertex>
        // White-hot at first. Small pieces cool soon, and what is near the Earth is kept hot by it.
        float since = max(0.0, hours - 0.6);
        float heat = 0.40 + 0.44 * both.w - 0.030 * since * (0.6 + 0.8 * seed.w) + 0.14 * exp(-since * 1.1) + 0.06 * smoothstep(2.2, 1.0, far) + 0.22 * (seed.x - 0.5);
        float alone = smoothstep(0.02, 0.10, apart + 0.02 * since);
        // What has not left the ground yet belongs to it.
        float up = there * shown * smoothstep(0.86, 1.0, far);
        // What the young Moon is made of is drawn as the Moon.
        up *= 1.0 - lump.w * smoothstep(0.42, 0.20, distance(flat_, lump.xyz));
        float wide = projectionMatrix[1][1] / -seen.z * length(modelViewMatrix[0].xyz) * high;
        ${
          soft
            ? /* glsl */ `
        // Rock that has turned into vapour. It spreads, and is gone within a few hours.
        float vapour = exp(-since * 0.42) * smoothstep(0.45, 0.95, heat);
        gl_PointSize = clamp((0.16 + 0.26 * seed.w) * (1.0 + 0.30 * since) * wide, 1.0, 220.0);
        color = vec4(softly(glowOf(0.36 + 0.34 * heat)), 0.16 * vapour * up);
        `
            : /* glsl */ `
        float bright = 0.35 + 1.3 * seed.w * seed.w;
        vec3 rock = vec3(0.24, 0.19, 0.16) * (0.7 + 0.6 * seed.y) * sunAt(at, light);
        // Those that fly past the camera stay small.
        gl_PointSize = clamp((0.011 + 0.024 * seed.w * seed.w * seed.w) * mix(1.6, 0.85, alone) * wide, ${pointScale.toFixed(2)} * dots * 1.15, ${pointScale.toFixed(2)} * dots * 5.5);
        color = vec4(softly(rock * 0.6 + glowOf(heat) * bright), 0.8 * up);
        `
        }
        if (up <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; }
      }
    `,
    fragmentShader: DOT_FRAGMENT.replace('EDGE', soft ? '(1.0 - r) * (1.0 - r)' : '(1.0 - smoothstep(0.45, 1.0, r))'),
  });
}

/** What goes round afterwards. The nearer to the Earth, the faster, so it is drawn out into rings. */
function discMaterial(grains: Data3DTexture, pointScale: number): ShaderMaterial {
  return new ShaderMaterial({
    ...BLENDS,
    depthWrite: false,
    uniforms: { ...SHARED(grains), there: { value: 0 }, gathers: { value: 0 }, hours: { value: 0 }, dots: { value: 1 }, plane: { value: new Matrix3() } },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform mat3 plane;
      uniform vec3 light;
      uniform float there, gathers, hours, dots, shown;
      varying vec4 color;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ${GRAIN}
      ${GLOW}
      ${SHADE}
      void main() {
        float size = 1.12 + 4.2 * pow(seed.x, 1.9);
        float speed = ${Math.sqrt(PULL).toFixed(3)} * pow(size, -1.5);
        float turn = 6.2831853 * seed.y + speed * hours;
        // Lumps are pulled out into streaks, because their near side goes faster.
        float lumps = grainAt(vec3(cos(turn - speed * hours + 9.0 * size), sin(turn - speed * hours + 9.0 * size), size * 2.2) * 0.45).x;
        float thick = 0.10 * mix(1.0, 0.35, smoothstep(6.0, 22.0, hours));
        size += 0.10 * lumps + 0.12 * (1.0 - there) * sin(2.0 * turn);
        vec3 at = vec3(cos(turn) * size, sin(turn) * size, (seed.z + seed.w - 1.0) * thick * size) * plane;
        vec4 seen = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * seen;
        #include <logdepthbuf_vertex>
        // It falls back, or becomes a part of the Moon: what is farthest out first.
        float left = 1.0 - smoothstep(0.0, 0.25, gathers * 1.25 - 0.8 * seed.w - 0.2 * smoothstep(4.0, 1.2, size));
        float much = there * left * (0.35 + 0.9 * smoothstep(-0.35, 0.45, lumps)) * shown;
        float heat = 0.74 - 0.075 * size - 0.011 * max(0.0, hours - 8.0) + 0.16 * lumps + 0.12 * (seed.z - 0.5);
        vec3 rock = vec3(0.30, 0.235, 0.19) * (0.6 + 0.8 * seed.z) * sunAt(at, light);
        color = vec4(softly(rock * 0.75 + glowOf(heat)), min(1.0, 0.8 * much));
        gl_PointSize = ${pointScale.toFixed(2)} * dots * (1.1 + 1.6 * seed.w * seed.w * seed.w);
        if (much <= 0.002) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; }
      }
    `,
    fragmentShader: DOT_FRAGMENT.replace('EDGE', '(1.0 - smoothstep(0.35, 1.0, r))'),
  });
}

/** The finest of what goes round, which looks like one glowing sheet. */
function sheetMaterial(grains: Data3DTexture): ShaderMaterial {
  return new ShaderMaterial({
    ...BLENDS,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { ...SHARED(grains), there: { value: 0 }, gathers: { value: 0 }, hours: { value: 0 }, plane: { value: new Matrix3() } },
    vertexShader: /* glsl */ `
      varying vec2 on;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        on = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 on;
      uniform mat3 plane;
      uniform vec3 light;
      uniform float there, gathers, hours, shown;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${GRAIN}
      ${GLOW}
      ${SHADE}
      void main() {
        #include <logdepthbuf_fragment>
        float size = length(on);
        // What was one lump is wound up into ever longer streaks, because it goes round faster nearer to the Earth.
        float turn = atan(on.y, on.x) - ${Math.sqrt(PULL).toFixed(3)} * pow(size, -1.5) * hours;
        vec2 round_ = vec2(cos(turn), sin(turn));
        float wide = grainAt(vec3(round_ * 0.17, size * 0.16)).x;
        float fine = grainAt(vec3(round_ * 0.42 + 0.3, size * 0.75)).x;
        float rings = grainAt(vec3(0.2, 0.4, size * 1.9)).x + 0.5 * grainAt(vec3(0.7, 0.1, size * 6.1)).x;
        float dense = smoothstep(${SHEET.toFixed(1)}, 2.2, size) * smoothstep(0.98, 1.25, size);
        dense *= clamp(0.55 + 1.0 * wide + 0.65 * fine + 0.35 * rings, 0.0, 1.0);
        // It thins from the outside in, as the Moon sweeps it up and the rest falls down.
        dense *= smoothstep(1.0, 0.55, gathers + 0.35 * smoothstep(1.5, 5.0, size) - 0.2 * wide);
        vec3 at = vec3(on, 0.0) * plane;
        float heat = 0.64 - 0.080 * size - 0.010 * max(0.0, hours - 8.0) + 0.13 * wide + 0.09 * fine;
        vec3 color = vec3(0.26, 0.20, 0.16) * sunAt(at, light) * (0.7 + 0.5 * fine) + glowOf(heat);
        gl_FragColor = vec4(softly(color), 1.0);
        #include <colorspace_fragment>
        gl_FragColor *= clamp(0.80 * dense, 0.0, 1.0) * there * shown;
      }
    `,
  });
}

/** Another world: the one that hits the Earth, or the Moon. */
function worldMaterial(grains: Data3DTexture): ShaderMaterial {
  return new ShaderMaterial({
    ...BLENDS,
    uniforms: { ...SHARED(grains), molten: { value: 0 }, shapes: { value: blankShapes() }, frame: { value: 0 }, shaped: { value: 0 }, plane: { value: new Matrix3() }, tint: { value: new Color(1, 1, 1) } },
    vertexShader: /* glsl */ `
      varying vec3 place;
      varying vec3 lies;
      varying float hot;
      uniform highp sampler2DArray shapes;
      uniform mat3 plane;
      uniform float shaped, frame;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        place = position;
        hot = 0.0;
        float far = 1.0;
        if (shaped > 0.0) {
          vec3 side = plane * position;
          vec2 on = vec2(atan(side.y, side.x) / 6.2831853 + 0.5, acos(clamp(side.z, -1.0, 1.0)) / 3.14159265);
          vec2 found = mix(texture(shapes, vec3(on, floor(frame))).rg, texture(shapes, vec3(on, floor(frame) + 1.0)).rg, fract(frame));
          far = 1.5 * found.r;
          hot = found.g;
        }
        lies = position * far;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(lies, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 place;
      varying vec3 lies;
      varying float hot;
      uniform vec3 eye, light;
      uniform float shown, share, molten;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${GRAIN}
      ${GLOW}
      ${LAVA}
      /** Bowls of all sizes: how they slope at a place, and how bright the ground is there. */
      vec4 bowls(vec3 at, float many) {
        vec3 cell = floor(at * many);
        vec4 sum = vec4(0.0);
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
          vec3 one = cell + vec3(x, y, z);
          vec3 luck = fract(sin(vec3(dot(one, vec3(127.1, 311.7, 74.7)), dot(one, vec3(269.5, 183.3, 246.1)), dot(one, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
          vec3 off = at * many - one - 0.2 - 0.6 * luck;
          float wide = 0.16 + 0.42 * luck.x * luck.x * luck.y;
          float away = length(off) / wide;
          if (away > 1.7) continue;
          // Down towards the middle, up to a rim, and gently down outside.
          float steep = away < 1.0 ? 1.4 * away * away : -1.5 * exp(-(away - 1.0) * 4.5);
          sum += vec4(normalize(off + 1e-5) * steep, 0.10 * smoothstep(1.7, 0.9, away) * step(0.7, luck.z));
        }
        return sum;
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 at = normalize(place);
        vec4 broad = grainAt(at * 0.55 + 0.35);
        vec4 near = grainAt(at * 3.1 + 0.2);
        vec4 fine = grainAt(at * 13.0 + 0.7);
        float cold = 1.0 - smoothstep(0.05, 0.35, max(molten, hot));
        // Dark plains of old lava, and brighter highlands with more bowls in them.
        float plains = smoothstep(-0.02, 0.16, broad.x + 0.25 * near.x);
        vec4 holes = bowls(at, 5.0) + 0.7 * bowls(at + 3.7, 11.0) * (1.0 - 0.6 * plains) + 0.45 * bowls(at + 9.1, 25.0) * (1.0 - 0.7 * plains);
        vec3 rock = mix(vec3(0.27, 0.262, 0.25), vec3(0.092, 0.092, 0.098), plains) * (0.92 + 0.20 * near.x + 0.18 * fine.x + holes.w);
        rock = mix(vec3(0.060, 0.045, 0.040) * (1.0 + 0.6 * fine.x), rock, cold);
        vec3 slope = 0.0045 * near.yzw + 0.0022 * fine.yzw + 0.55 * holes.xyz * mix(0.35, 1.0, cold);
        vec3 upright = normalize(at - slope + at * dot(at, slope));
        float sun = max(0.0, dot(upright, light)) * smoothstep(-0.05, 0.12, dot(at, light));
        vec3 seen = rock * (0.012 + 1.75 * sun);
        float melt = max(molten, hot);
        float heat = lavaAt(at * 0.8 + 0.4, melt, share * 60.0) + hot * hot * (0.27 + 0.2 * near.x);
        seen += glowOf(heat) * smoothstep(0.02, 0.14, melt);
        gl_FragColor = vec4(softly(seen), 1.0) * shown;
        #include <colorspace_fragment>
      }
    `,
  });
}
