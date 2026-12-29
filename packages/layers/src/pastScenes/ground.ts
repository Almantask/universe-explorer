import { ClampToEdgeWrapping, DataTexture, HalfFloatType, LinearFilter, RepeatWrapping, RGBAFormat, RGFormat, UnsignedByteType, Vector2, Vector3, type Texture } from 'three';
import { carve, WINDOW, type CarveTask, type Ground } from './carve';
import { smooth } from './chance';
import { ACROSS, FAULTS, FIXED, motionAt, NORTH, SOUTH, type Motion } from './rock';
import { ROCK } from './rockShader';

/** The ground at a moment as a graphics card wants it. */
export interface PackedGround {
  fine: boolean;
  i: number;
  /** Half floats: how high it is, in steps of 32 metres and the rest, how far it is above the edge of shadows, and how thick the ice is. */
  highs: Uint16Array<ArrayBuffer>;
  /** How much of the sky it sees, and how much water comes by. */
  looks: Uint8Array<ArrayBuffer>;
}

const [ONE, BITS] = (() => {
  const one = new Float32Array(1);
  return [one, new Uint32Array(one.buffer)] as const;
})();
/** A number as a half float. It has to be smaller than 65,504, and what is very near to 0 becomes 0. */
function half(value: number): number {
  ONE[0] = value;
  const bits = BITS[0]!;
  const power = ((bits >> 23) & 255) - 112;
  return power <= 0 ? 0 : ((bits >> 16) & 0x8000) | (power << 10) | ((bits >> 13) & 0x3ff);
}
const whole = (bits: number): number => {
  const power = (bits >> 10) & 31;
  return power === 0 ? 0 : (bits & 0x8000 ? -1 : 1) * 2 ** (power - 15) * (1 + (bits & 0x3ff) / 1024);
};

export function packed({ fine, i: moment, high, shade, open, flow, ice }: Ground): PackedGround {
  const [highs, looks] = [new Uint16Array(4 * high.length), new Uint8Array(2 * high.length)];
  for (let i = 0; i < high.length; i++) {
    const steps = 32 * Math.round(high[i]! / 32);
    highs[4 * i] = half(steps);
    highs[4 * i + 1] = half(high[i]! - steps);
    highs[4 * i + 2] = half(shade[i]!);
    highs[4 * i + 3] = half(ice[i]!);
    looks[2 * i] = open[i]!;
    looks[2 * i + 1] = flow[i]!;
  }
  return { fine, i: moment, highs, looks };
}

/** Has mountains rise and wear down beside the page, or on it where there are no workers. */
export function carved(task: CarveTask): Promise<PackedGround[]> {
  const all: PackedGround[] = [];
  const here = () => {
    all.length = 0;
    carve(task, (ground) => void all.push(packed(ground)));
    return all;
  };
  if (typeof Worker === 'undefined') return Promise.resolve(here());
  return new Promise((done) => {
    const worker = new Worker(new URL('./carve.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<PackedGround>) => {
      all.push(data);
      if (data.i < task.moments - 1 || !data.fine) return;
      worker.terminate();
      done(all);
    };
    worker.onerror = ({ message }) => {
      console.warn('Mountains without a worker', message);
      worker.terminate();
      done(here());
    };
    worker.postMessage(task);
  });
}

const LOOK = { minFilter: LinearFilter, magFilter: LinearFilter, wrapT: ClampToEdgeWrapping, generateMipmaps: false, unpackAlignment: 1, needsUpdate: true };

/** Pictures of the ground, of which only those before and after a moment are on the graphics card. */
class Pictures {
  readonly all: PackedGround[];
  readonly wide: number;
  readonly deep: number;
  /** Which moment the first of them is of. */
  readonly first: number;
  /** Even ones go to the first, and odd ones to the second. */
  private readonly kept: { i: number; highs: DataTexture; looks: DataTexture }[];
  /** Whether the east meets the west. */
  private readonly round: boolean;

  constructor(all: PackedGround[], wide: number, deep: number, round: boolean) {
    this.round = round;
    const look = { ...LOOK, wrapS: round ? RepeatWrapping : ClampToEdgeWrapping };
    this.all = all;
    this.wide = wide;
    this.deep = deep;
    this.first = all[0]!.i;
    this.kept = [0, 1].map((i) => ({
      i,
      highs: Object.assign(new DataTexture(all[i]!.highs, wide, deep, RGBAFormat, HalfFloatType), look),
      looks: Object.assign(new DataTexture(all[i]!.looks, wide, deep, RGFormat, UnsignedByteType), look),
    }));
  }

  /** Those of a moment and of the next. */
  pair(before: number): readonly [{ highs: DataTexture; looks: DataTexture }, { highs: DataTexture; looks: DataTexture }] {
    const from = Math.max(0, before - this.first);
    for (const i of [from, from + 1]) {
      const slot = this.kept[i % 2]!;
      if (slot.i === i) continue;
      slot.i = i;
      slot.highs.image.data = this.all[i]!.highs;
      slot.looks.image.data = this.all[i]!.looks;
      slot.highs.needsUpdate = slot.looks.needsUpdate = true;
    }
    return [this.kept[from % 2]!, this.kept[(from + 1) % 2]!];
  }

  /** How high the ground is in one of them, at a share of its width and depth. */
  highAt(moment: number, u: number, v: number): number {
    const { wide, deep, round } = this;
    const [x, y] = [u * wide - 0.5, Math.min(deep - 1.001, Math.max(0, v * deep - 0.5))];
    const [p, q] = [Math.floor(x), Math.floor(y)];
    const { highs } = this.all[moment - this.first]!;
    const one = (a: number, b: number) => {
      const k = 4 * (Math.min(deep - 1, b) * wide + (round ? (a + wide) % wide : Math.min(wide - 1, Math.max(0, a))));
      return whole(highs[k]!) + whole(highs[k + 1]!);
    };
    const [s, t] = [x - p, y - q];
    return (one(p, q) * (1 - s) + one(p + 1, q) * s) * (1 - t) + (one(p, q + 1) * (1 - s) + one(p + 1, q + 1) * s) * t;
  }

  dispose(): void {
    for (const { highs, looks } of this.kept) {
      highs.dispose();
      looks.dispose();
    }
  }
}

/** How much of the finer picture counts at a place in it, from 0 to 1 on each side. It fades towards its edges, but not towards the cut. */
const FADES = 0.08;
const inWindow = (u: number, v: number) => (u < 0 || u > 1 || v < 0 || v > 1 ? 0 : smooth(1 - u, 0, FADES) * smooth(v, 0, FADES) * smooth(1 - v, 0, FADES));

/** Ground that changes with the moment. */
export class MovingGround {
  readonly uniforms = {
    highs0: { value: null as Texture | null },
    highs1: { value: null as Texture | null },
    looks0: { value: null as Texture | null },
    looks1: { value: null as Texture | null },
    fineHighs0: { value: null as Texture | null },
    fineHighs1: { value: null as Texture | null },
    fineLooks0: { value: null as Texture | null },
    fineLooks1: { value: null as Texture | null },
    /** How much the finer picture counts. */
    finer: { value: 0 },
    /** How far it is from one to the other, from 0 to 1. */
    part: { value: 0 },
    /** How much wider things were before, and are after, and how far the ground south of the faults still had to go, and has gone. */
    wider: { value: new Vector2(1, 1) },
    slides0: { value: new Vector3() },
    slides1: { value: new Vector3() },
  };
  private readonly whole: Pictures;
  private readonly fine: Pictures;

  constructor(all: PackedGround[], { wide, deep, fine }: Pick<CarveTask, 'wide' | 'deep' | 'fine'>) {
    this.whole = new Pictures(all.filter(({ fine }) => !fine), wide, deep, true);
    this.fine = new Pictures(all.filter(({ fine }) => fine), fine, fine, false);
  }

  /** Which moment comes before, how far it is on to the next, and how much the finer picture counts. */
  private at(moment: number): { before: number; part: number; finer: number } {
    const last = this.whole.all.length - 1;
    const at = Math.min(last, Math.max(0, (moment / 2) * last));
    const before = Math.min(last - 1, Math.floor(at));
    return { before, part: at - before, finer: smooth(at, this.fine.first, this.fine.first + 2) };
  }

  /** `moment` goes from 0 to 2. */
  show(moment: number): void {
    const { uniforms } = this;
    const { before, part, finer } = this.at(moment);
    const [[a, b], [c, d]] = [this.whole.pair(before), this.fine.pair(before)];
    uniforms.highs0.value = a.highs;
    uniforms.highs1.value = b.highs;
    uniforms.looks0.value = a.looks;
    uniforms.looks1.value = b.looks;
    uniforms.fineHighs0.value = c.highs;
    uniforms.fineHighs1.value = d.highs;
    uniforms.fineLooks0.value = c.looks;
    uniforms.fineLooks1.value = d.looks;
    uniforms.part.value = part;
    uniforms.finer.value = finer;
    const [was, is, will] = [this.motionOf(before), motionAt(moment), this.motionOf(before + 1)];
    uniforms.wider.value.set(was.short / is.short, will.short / is.short);
    uniforms.slides0.value.set(...(is.slid.map((far, i) => far - was.slid[i]!) as [number, number, number]));
    uniforms.slides1.value.set(...(is.slid.map((far, i) => far - will.slid[i]!) as [number, number, number]));
  }

  /** How high the ground is at a place, in metres, without its finest detail. Places are in kilometres. */
  highAt(x: number, y: number, moment: number): number {
    const { before, part, finer } = this.at(moment);
    const is = motionAt(moment);
    const [u, v] = [(x - WINDOW.east) / WINDOW.long, (y - WINDOW.north) / WINDOW.long];
    const much = finer * inWindow(u, v);
    const look = (i: number) => {
      const then = this.motionOf(i);
      let from = FIXED + ((y - FIXED) * then.short) / is.short;
      FAULTS.forEach((fault, k) => {
        if (y < fault.at) from -= is.slid[k]! - then.slid[k]!;
      });
      const all = this.whole.highAt(i, x / ACROSS, (from - SOUTH) / (NORTH - SOUTH));
      return much === 0 ? all : all + (this.fine.highAt(i, u, v) - all) * much;
    };
    return look(before) + (look(before + 1) - look(before)) * part;
  }

  private motionOf(i: number): Motion {
    return motionAt((2 * i) / (this.whole.all.length - 1));
  }

  dispose(): void {
    this.whole.dispose();
    this.fine.dispose();
  }
}

const n = (value: number) => (Number.isInteger(value) ? value.toFixed(1) : String(value));
/** For a shader that has the uniforms of the ground, those of the rock, and `grainAt`. Places are in kilometres, and heights in metres. */
export const GROUND = /* glsl */ `
  uniform highp sampler2D highs0, highs1;
  uniform sampler2D looks0, looks1;
  uniform highp sampler2D fineHighs0, fineHighs1;
  uniform sampler2D fineLooks0, fineLooks1;
  uniform float part, finer;
  uniform vec2 wider;
  uniform vec3 slides0, slides1;
  ${ROCK}
  vec2 placeOf(vec2 km, float bend, float wider, vec3 slides) {
    float y = ${n(FIXED)} + (km.y - ${n(FIXED)}) * wider - dot(slides, step(vec3(km.y), FAULTS + bend));
    // Beyond the edges, the plains go on, back and forth.
    y = y > ${n(NORTH)} ? ${n(NORTH - 5)} + abs(mod(y - ${n(NORTH)}, 10.0) - 5.0) : y < ${n(SOUTH)} ? ${n(SOUTH + 3)} - abs(mod(${n(SOUTH)} - y, 6.0) - 3.0) : y;
    return vec2(km.x / ${n(ACROSS)}, (y - ${n(SOUTH)}) / ${n(NORTH - SOUTH)});
  }
  vec3 windowOf(vec2 km) {
    vec2 at = (km - vec2(${n(WINDOW.east)}, ${n(WINDOW.north)})) / ${n(WINDOW.long)};
    vec2 left = 1.0 - at;
    return vec3(at, finer * step(-1e-4, at.x) * smoothstep(0.0, ${n(FADES)}, left.x) * smoothstep(0.0, ${n(FADES)}, at.y) * smoothstep(0.0, ${n(FADES)}, left.y));
  }
  /** How high the ground is, how far above the edge of shadows, and how thick the ice is. */
  vec3 groundAt(vec2 km, float bend) {
    vec4 before = textureLod(highs0, placeOf(km, bend, wider.x, slides0), 0.0);
    vec4 after = textureLod(highs1, placeOf(km, bend, wider.y, slides1), 0.0);
    vec4 found = mix(before, after, part);
    vec3 window = windowOf(km);
    if (window.z > 0.0) {
      vec4 fine = mix(textureLod(fineHighs0, window.xy, 0.0), textureLod(fineHighs1, window.xy, 0.0), part);
      found = mix(vec4(found.x + found.y, 0.0, found.zw), vec4(fine.x + fine.y, 0.0, fine.zw), window.z);
    }
    return vec3(found.x + found.y, found.zw);
  }
  /** How much of the sky it sees, and how much water comes by. */
  vec2 looksAt(vec2 km, float bend) {
    vec2 found = mix(textureLod(looks0, placeOf(km, bend, wider.x, slides0), 0.0).xy, textureLod(looks1, placeOf(km, bend, wider.y, slides1), 0.0).xy, part);
    vec3 window = windowOf(km);
    return window.z > 0.0 ? mix(found, mix(textureLod(fineLooks0, window.xy, 0.0).xy, textureLod(fineLooks1, window.xy, 0.0).xy, part), window.z) : found;
  }
  /** Which way the ground slopes: metres up for each metre east and north. */
  vec2 slopeAt(vec2 km, float bend, float wide) {
    // The finer picture shows smaller slopes.
    wide *= 1.0 - 0.62 * windowOf(km).z;
    vec2 e = vec2(wide, 0.0);
    return vec2(groundAt(km + e.xy, bend).x - groundAt(km - e.xy, bend).x, groundAt(km + e.yx, bend).x - groundAt(km - e.yx, bend).x) / (2000.0 * wide);
  }
  /** Ridges and gullies too small for the maps: how high they are, and how they slope to the east and north. \`near\` leaves out what is too fine to be seen from there. */
  vec3 gullies(vec2 metres, float steep, float near) {
    vec3 sum = vec3(0.0);
    float strong = smoothstep(0.12, 0.85, steep);
    vec3 sizes = vec3(0.00021, 0.00063, 0.0019);
    vec3 highs = vec3(95.0, 42.0, 15.0) * vec3(1.0, smoothstep(26000.0, 13000.0, near), smoothstep(9000.0, 4500.0, near));
    for (int i = 0; i < 3; i++) {
      if (highs[i] <= 0.0) continue;
      vec4 g = grainAt(vec3(metres * sizes[i], 0.137 + 0.31 * float(i)));
      float side = g.x < 0.0 ? -1.0 : 1.0;
      sum += highs[i] * vec3(0.3 - abs(g.x), -side * g.yz * sizes[i]);
    }
    return sum * (0.12 + 0.88 * strong);
  }
`;
