import { DataTexture, FloatType, RGBAFormat, Vector3, Vector4, type Texture } from 'three';

/** How the atoms of something tremble with its warmth. */
export interface Trembling {
  /** How far each kind of atom usually is from its place along each axis, in nanometres. This follows from how blurred X-rays see it. */
  sway: readonly number[];
  /** Something soft, such as a protein, mostly bends as a whole. In a hard crystal, each atom goes its own way. */
  soft: boolean;
}

/** Trembling is made up of so many waves, each of another length and in another direction. */
const WAVES = 12;
/** Nanometres. The shortest are twice as long as atoms are apart, because there is nothing in between that could move. */
const LENGTHS = { hard: [0.5, 5], soft: [1.1, 14] } as const;
/** How often the shortest waves go up and down in a second of the film. */
const PACE = { hard: 0.62, soft: 0.42 };
/** Pictures of a film that are shown in a second. */
const PICTURES = 6;
/** Steps in a film are whole numbers of this many nanometres. */
const FILM_UNIT = 0.002;
const FILM_WIDTH = 2048;
/** Seconds to go over from one atom to another. */
const CHANGE = 0.8;

interface Wave {
  /** Radians for each nanometre, in each direction. */
  along: Vector3;
  /** Which way atoms go, and how far, for a sway of 1. */
  way: Vector3;
  /** Radians in a second, and at the start. */
  pace: number;
  start: number;
}

/** Directions that are spread evenly over a ball. */
const direction = (i: number, count: number, turn: number) => {
  const z = 1 - (2 * i + 1) / count;
  const angle = i * 2.399963 + turn;
  return new Vector3(Math.cos(angle) * Math.sqrt(1 - z * z), Math.sin(angle) * Math.sqrt(1 - z * z), z);
};

function wavesOf(soft: boolean): Wave[] {
  const kind = soft ? 'soft' : 'hard';
  const [shortest, longest] = LENGTHS[kind];
  const waves = Array.from({ length: WAVES }, (_, i) => {
    // Neither the lengths nor the directions of what the atoms do go along with the directions of the waves.
    const length = shortest * (longest / shortest) ** (((i * 5) % WAVES) / (WAVES - 1));
    const size = Math.sqrt(length) ** (soft ? 1.2 : -1);
    return {
      along: direction(i, WAVES, 0.4).multiplyScalar((2 * Math.PI) / length),
      way: direction((i * 7 + 3) % WAVES, WAVES, 1.9).multiplyScalar(size),
      // As sound does: long waves are slow to go up and down.
      pace: 2 * Math.PI * PACE[kind] * Math.sin((Math.PI / 2) * (shortest / length)),
      start: i * 1.7,
    };
  });
  // Together they move an atom by 1 along each axis: the root of the mean square.
  const whole = Math.sqrt(waves.reduce((sum, { way }) => sum + way.lengthSq() / 2, 0) / 3);
  for (const { way } of waves) way.divideScalar(whole);
  return waves;
}

/**
 * What the atoms of something do: they tremble around their places, or in a liquid wander off from
 * them, as a computer worked it out. The same is worked out here and on the graphics card.
 */
export class Motion {
  /** From 0, where everything is in its place, to 1. */
  strength = 0;
  /** Seconds that the film has been running. */
  time = 0;
  /** How far each kind of atom usually is from its place along each axis, in nanometres. */
  readonly sway: readonly number[];
  private readonly waves: Wave[];
  /** For each picture and in it for each atom, how far it is from its place, and one number that stands for nothing. */
  private film: Float32Array | null = null;
  private pictures = 0;
  private count = 0;
  /** What the view turns around stays where it is, and all else moves around it. */
  private readonly ride = new Vector3();
  private readonly way = new Vector3();
  /** What the view turned around before, and how much of its way is still left to make up for. */
  private readonly rest = new Vector3();
  private held = -1;
  private settled = 1;
  readonly uniforms = {
    waves: { value: Array.from({ length: WAVES }, () => new Vector4()) },
    ways: { value: Array.from({ length: WAVES }, () => new Vector3()) },
    sway: { value: [] as number[] },
    ride: { value: this.ride },
    strength: { value: 0 },
    film: { value: null as Texture | null },
    /** The picture before now, the share of the way to the next, and how many atoms there are. */
    moment: { value: new Vector4() },
  };

  constructor({ sway, soft }: Trembling) {
    this.sway = sway;
    this.waves = wavesOf(soft);
    this.uniforms.sway.value = [...sway];
    this.waves.forEach(({ way }, i) => this.uniforms.ways.value[i]!.copy(way));
  }

  /** Puts in a film of a liquid: for each picture how far each atom has gone since the one before. */
  fill(file: ArrayBuffer, count: number): void {
    const steps = new Int8Array(file);
    const pictures = steps.length / (3 * count);
    if (!Number.isInteger(pictures) || pictures < 4) throw new Error('Not a film of these atoms');
    const film = new Float32Array(FILM_WIDTH * Math.ceil((pictures * count) / FILM_WIDTH) * 4);
    for (let n = 0; n < pictures * count; n++) {
      for (let axis = 0; axis < 3; axis++) film[n * 4 + axis] = (n < count ? 0 : film[(n - count) * 4 + axis]!) + steps[n * 3 + axis]! * FILM_UNIT;
    }
    [this.film, this.pictures, this.count] = [film, pictures, count];
    const texture = new DataTexture(film, FILM_WIDTH, film.length / 4 / FILM_WIDTH, RGBAFormat, FloatType);
    texture.needsUpdate = true;
    this.uniforms.film.value = texture;
  }

  /** Where in the film it is: there and back again, because the laws of nature are the same both ways. It slows down for the turn. */
  private get moment(): number {
    const last = this.pictures - 1;
    const turn = (Math.PI * PICTURES * this.time) / last - Math.PI / 2;
    const bend = 0.985;
    return last * (0.5 + 0.5 * (Math.asin(bend * Math.sin(turn)) / Math.asin(bend)));
  }

  /** How far an atom is from its place, in nanometres, without the ride. */
  private wayOf(index: number, kind: number, at: Vector3, out: Vector3): Vector3 {
    out.set(0, 0, 0);
    const { film, count } = this;
    if (film) {
      const before = Math.min(this.pictures - 2, Math.floor(this.moment));
      const share = this.moment - before;
      const of = (picture: number, axis: number) => film[(Math.min(this.pictures - 1, Math.max(0, picture)) * count + index) * 4 + axis]!;
      const axis = (n: number) => between(of(before - 1, n), of(before, n), of(before + 1, n), of(before + 2, n), share);
      return out.set(axis(0), axis(1), axis(2)).multiplyScalar(this.strength);
    }
    for (const { along, way, pace, start } of this.waves) out.addScaledVector(way, Math.cos(along.dot(at) - pace * this.time + start));
    return out.multiplyScalar(this.sway[kind]! * this.strength);
  }

  /** Moves the place of an atom to where it is now. */
  shift(index: number, kind: number, at: Vector3): void {
    this.wayOf(index, kind, at, this.way);
    at.add(this.way).sub(this.ride);
  }

  /** Lets the view go along with an atom. If that is another one than before, it takes a moment to get there. */
  follow(index: number, kind: number, at: Vector3, seconds: number): void {
    this.wayOf(index, kind, at, this.way);
    // The same one in another block goes another way as well.
    const key = index + at.x * 1e3 + at.y * 1e6;
    if (key !== this.held) {
      this.rest.subVectors(this.ride, this.way);
      this.settled = this.held < 0 ? 1 : 0;
      this.held = key;
    }
    this.settled = Math.min(1, this.settled + seconds / CHANGE);
    const left = 1 - this.settled ** 2 * (3 - 2 * this.settled);
    this.ride.copy(this.way).addScaledVector(this.rest, left);
  }

  /** Gets ready to draw atoms around a place, in nanometres. */
  prepare(centre: Vector3): void {
    const { waves, strength, moment } = this.uniforms;
    // Worked out here, because the graphics card is not exact enough for places far from the middle.
    this.waves.forEach(({ along, pace, start }, i) => waves.value[i]!.set(along.x, along.y, along.z, (along.dot(centre) - pace * this.time + start) % (2 * Math.PI)));
    strength.value = this.strength;
    if (!this.film) return;
    const before = Math.min(this.pictures - 2, Math.floor(this.moment));
    moment.value.set(before, this.moment - before, this.count, this.pictures);
  }
}

/** A smooth way through four places, from the second to the third. */
const between = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** For a vertex shader: how far an atom is from its place now, given its number, its kind and where it is from `centre`. */
export const motionCode = /* glsl */ `
  uniform vec4 waves[${WAVES}];
  uniform vec3 ways[${WAVES}];
  uniform float sway[KINDS];
  uniform vec3 ride;
  uniform float strength;
  uniform highp sampler2D film;
  uniform vec4 moment;
  vec3 filmed(int picture, int index) {
    int n = clamp(picture, 0, int(moment.w) - 1) * int(moment.z) + index;
    return texelFetch(film, ivec2(n % ${FILM_WIDTH}, n / ${FILM_WIDTH}), 0).xyz;
  }
  vec3 wayOf(int index, int kind, vec3 at) {
    vec3 way = vec3(0.0);
    if (strength <= 0.0) return way;
    if (moment.w > 0.0) {
      int before = int(moment.x);
      float t = moment.y;
      vec3 a = filmed(before - 1, index), b = filmed(before, index), c = filmed(before + 1, index), d = filmed(before + 2, index);
      way = b + 0.5 * t * (c - a + t * (2.0 * a - 5.0 * b + 4.0 * c - d + t * (3.0 * (b - c) + d - a)));
    } else {
      for (int i = 0; i < ${WAVES}; i++) way += ways[i] * cos(dot(waves[i].xyz, at) + waves[i].w);
      way *= sway[kind];
    }
    return way * strength - ride;
  }`;
