import {
  AddEquation,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  ByteType,
  Color,
  CustomBlending,
  Data3DTexture,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { aimCamera, type ViewState } from '@universe/engine';
import { curveAt, readMoves, Recording, type WebIndex, type WebSource } from './cosmicWebFiles';
import type { GalaxyMoves } from './galaxies';

/** Megaparsecs from which matter fades into an even haze, and at which it is gone. */
const HAZE_FROM = 480;
const HAZE_TO = 1100;
/** All particles are drawn up to between these distances, and one in eight up to between the others. Beyond, one in 64 stands for all. */
const ALL_WITHIN = [250, 420] as const;
const FEW_WITHIN = [650, 1000] as const;
/** While the universe is small, one can see further in it, but never by more than this. */
const FURTHEST = 1.25;
/** Nothing is drawn nearer than this, which would only be a blur. */
const NEAREST = [5, 16] as const;
/** With space as small as this, all of it is too far away to be seen as anything but haze. */
const LOST = [0.18, 0.33] as const;
/** Particles move less than this many megaparsecs from their block. */
const STRAY = 45;
/** From how near to the Sun the finer recording shows, in megaparsecs: not at all, and in full. It is fetched a little earlier. */
const FINER_FROM = [300, 190] as const;
const FINER_FETCH = 330;
/** With those as well, the others are only all drawn up to these distances, or there would be too many. They make room between these distances from the Sun. */
const ALL_WITHIN_THEN = [130, 230] as const;
const MAKES_ROOM = [300, 380] as const;
/** How much smaller its particles are, and how near they are drawn. */
const FINER_GRAIN = 0.34;
const FINER_NEAREST = [0.8, 4] as const;
/** While the universe grows by this share of its size, the gas in a place clears. */
const CLEARS_IN = 0.004;
/** With the universe larger than this, all of it had cleared. */
const CLEAR_BY = 0.2;
/** Until it has, one sees about so many megaparsecs far. That goes away between these sizes of the universe. */
const HIDES_AFTER = 190;
const HIDES = [0.135, 0.19] as const;
/** How bright matter is on average. */
const LIGHT = 0.5;
/** How it is turned into colours: more makes all of it brighter, and what is bright whiter. */
const EXPOSURE = 0.8;
/** The colour of matter that is as dense as on average. */
const USUAL = 'vec3(0.20, 0.28, 0.82)';
/** Seconds for it to appear once it has loaded. */
const APPEAR_SECONDS = 1.2;

/** What there is to see at a moment. */
export interface WebMoment {
  /** How far lumps have grown: 0 at first, and 1 today. */
  grown: number;
  /** How large to draw the universe: 1 if its growth is taken out. */
  size: number;
  /** How large the universe was, whether or not its growth is shown: 1 today. */
  scale: number;
  /** From 0 to 1, how much of matter to show. */
  matter: number;
  /** The colour of the glowing fog, and from 0 to 1 how much of the view it covers. */
  glow: Color;
  fog: number;
  /** How far the ripples in it have swung, in turns. */
  swing: number;
}

/** Particles, as they were recorded and as they are drawn. */
class Swarm {
  readonly geometry = new BufferGeometry();
  readonly material = particleMaterial();
  readonly slots: { attribute: BufferAttribute; moment: number }[] = [];
  recording: Recording | null = null;
  /** When they could first be drawn, and when all of them. */
  readonly since: { few: number | null; all: number | null } = { few: null, all: null };
}

/** Draws where matter is at any moment of the history of the universe. It fills the view, wherever one looks. */
export class CosmicWeb {
  /** Add it to the universe's frame, behind the galaxies. */
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  /** Something has arrived, so the view needs drawing again. */
  onChange: () => void = () => {};
  /** Whether the files did not load. */
  failed = false;
  private readonly source: WebSource;
  private readonly sun: Vector3;
  /** Only one particle in eight. */
  private readonly sparing: boolean;
  private readonly sum = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera();
  private readonly whole = new Swarm();
  /** What is near us, more finely. */
  private readonly near = new Swarm();
  private readonly nearPoints = new Points(this.near.geometry, this.near.material);
  private readonly pool: Points<BufferGeometry, ShaderMaterial>[] = [];
  /** How far matter had moved at each moment. */
  private moved: Data3DTexture[] = [];
  private index: WebIndex | null = null;
  private loading: Promise<void> | null = null;
  private loadingNear: Promise<void> | null = null;

  /** `sun` is the Sun's place in the universe's frame. */
  constructor(source: WebSource, sun: Vector3, sparing = false) {
    this.source = source;
    this.sun = sun;
    this.sparing = sparing;
    this.mesh = new Mesh(new PlaneGeometry(2, 2), viewMaterial(this.sum));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -0.5;
    this.mesh.visible = false;
    this.nearPoints.frustumCulled = false;
    this.nearPoints.visible = false;
    this.scene.add(this.nearPoints);
  }

  /** Whether files are on their way. */
  get busy(): boolean {
    return this.loading !== null || (this.loadingNear !== null && !this.nearDone);
  }

  /** Fetch what has not arrived yet. It may be called again after it has failed. */
  load(): Promise<void> {
    this.loading ??= this.fetch()
      .then(() => void (this.failed = false))
      .catch((error: unknown) => {
        console.warn('The history of the universe did not load', error);
        this.failed = true;
      })
      .finally(() => {
        this.loading = null;
        this.onChange();
      });
    return this.loading;
  }

  private async fetch(): Promise<void> {
    const { source, whole } = this;
    const index = (this.index ??= await source.index());
    whole.recording ??= new Recording(index, this.sparing ? index.few : index.all);
    const { places } = index;
    if (this.moved.length === 0) {
      const [moves, cleared] = await Promise.all([source.file('moves.bin'), source.file('cleared.bin')]);
      if (cleared.byteLength !== places ** 3) throw new Error(`${cleared.byteLength} bytes instead of ${places ** 3}`);
      const when = new Data3DTexture(new Uint8Array(cleared), places, places, places);
      Object.assign(when, { format: RedFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
      for (const { material } of [whole, this.near]) {
        material.uniforms.cleared!.value = when;
        material.uniforms.clearedIn!.value.set(index.cleared[0], index.cleared[1] - index.cleared[0]);
      }
      this.moved = readMoves(index, moves).map((moves) => {
        const texture = new Data3DTexture(moves, places, places, places);
        Object.assign(texture, { format: RGBAFormat, type: ByteType, internalFormat: 'RGBA8_SNORM', minFilter: LinearFilter, magFilter: LinearFilter, needsUpdate: true });
        return texture;
      });
    }
    await this.fill(whole, '');
  }

  /** Fetches all moments of a recording, from files whose names begin like this. */
  private async fill({ recording, slots }: Swarm, before: string): Promise<void> {
    if (!recording) return;
    for (const part of this.sparing ? (['few'] as const) : (['few', 'all'] as const)) {
      // Several at once, but put together one after the other.
      const files = Array.from({ length: this.index!.moments - recording[part] }, (_, i) => this.source.file(`${before}${part === 'few' ? 'few' : 'rest'}-${recording[part] + i}.bin`));
      for (const file of files) file.catch(() => {});
      for (const file of files) {
        recording.add(part, await file);
        for (const slot of slots) if (slot.moment === recording[part] - 1) slot.moment = -1;
        this.onChange();
      }
    }
  }

  private nearDone = false;
  /** Fetches the finer recording, once. Without it, the other one goes on to show. */
  private loadNear(): void {
    const { index, near } = this;
    if (!index || this.loading || this.loadingNear) return;
    near.recording ??= new Recording({ ...index.near, blocks: 1 }, this.sparing ? index.near.few : index.near.all);
    this.loadingNear = this.fill(near, 'near-')
      .catch((error: unknown) => console.warn('What is near us did not load as finely as it could', error))
      .finally(() => {
        this.nearDone = true;
        this.onChange();
      });
  }

  /** Draws a moment for the view, or nothing. Call it before drawing the universe's frame. */
  update({ local, viewport, pixelsPerRadian }: ViewState, gl: WebGLRenderer, moment: WebMoment | null, shown: number): void {
    this.mesh.visible = moment !== null && shown > 0;
    if (!moment || shown === 0) return;
    const { uniforms } = this.mesh.material;
    const eye = local.position.clone().sub(this.sun).divideScalar(moment.size);
    const half = Math.tan(viewport.fovY / 2);
    uniforms.slope!.value.set((half * viewport.width) / viewport.height, half, (2 * (viewport.lift ?? 0)) / viewport.height);
    uniforms.turn!.value.copy(local.orientation);
    uniforms.glow!.value.copy(moment.glow);
    uniforms.fog!.value = moment.fog;
    uniforms.swing!.value = moment.swing;
    uniforms.shown!.value = shown;
    const ready = this.ready(this.whole, 'few', moment.grown);
    const visible = moment.fog < 1 && moment.matter > 0;
    const seen = visible ? ready * smooth(moment.size, LOST) : 0;
    uniforms.matter!.value = moment.matter;
    uniforms.even!.value = LIGHT * (1 - seen);
    if (seen === 0) return this.clear(gl);
    const far = eye.length();
    if (far < FINER_FETCH) this.loadNear();
    this.draw(gl, eye, local.orientation, moment, seen, (1 - smooth(far, [FINER_FROM[1], FINER_FROM[0]])) * this.ready(this.near, 'few', moment.grown), pixelsPerRadian, viewport);
  }

  /** How to take galaxies along with the matter around them, once that is known. */
  movesAt(grown: number): GalaxyMoves | null {
    const { moved, index } = this;
    if (moved.length === 0) return null;
    const { side, moments, move } = index!;
    const { first, shares } = curveAt(grown, moments);
    // Today, nothing has moved.
    const known = shares.map((share, i) => (moved[first + i] ? share : 0)) as [number, number, number, number];
    return { from: shares.map((_, i) => moved[first + i] ?? moved[0]!), shares: known, side, longest: 127 * move };
  }

  /** From 0 to 1, how far the particles for a moment have appeared. */
  private ready({ recording, since }: Swarm, part: 'few' | 'all', grown: number): number {
    if (!recording) return 0;
    const { first, shares } = curveAt(grown, this.index!.moments);
    if (recording[part] <= first + shares.findLastIndex((share) => share !== 0)) {
      since[part] = null;
      return 0;
    }
    const now = performance.now();
    since[part] ??= now;
    const share = Math.min(1, (now - since[part]) / 1000 / APPEAR_SECONDS);
    if (share < 1) this.onChange();
    return share;
  }

  private clear(gl: WebGLRenderer): void {
    this.into(gl, () => {});
  }

  private into(gl: WebGLRenderer, draw: () => void): void {
    const before = gl.getRenderTarget();
    const colour = gl.getClearColor(new Color());
    const alpha = gl.getClearAlpha();
    gl.setRenderTarget(this.sum);
    gl.setClearColor(0x000000, 0);
    gl.clear(true, false, false);
    draw();
    gl.setRenderTarget(before);
    gl.setClearColor(colour, alpha);
  }

  private draw(gl: WebGLRenderer, eye: Vector3, turn: Quaternion, moment: WebMoment, seen: number, finer: number, scale: number, viewport: ViewState['viewport']): void {
    const { camera, whole } = this;
    const recording = whole.recording;
    const { side, step, doubling, blocks, few, moments, near: close } = this.index!;
    const { sample, room } = recording!;
    const { width, height } = viewport;
    // Matter is soft, so it needs no more pixels than the page has.
    if (this.sum.width !== width || this.sum.height !== height) this.sum.setSize(width, height);
    camera.fov = (viewport.fovY * 180) / Math.PI;
    camera.aspect = width / height;
    camera.near = 1;
    camera.far = 1e5;
    camera.quaternion.copy(turn);
    aimCamera(camera, viewport);

    const { first, shares } = curveAt(moment.grown, moments);
    // Everything looks smaller while the universe is, so it can be seen further.
    const reach = Math.min(FURTHEST, 1 / moment.size);
    // Each particle stands for so many cubic megaparsecs. The light of an even spread adds up to LIGHT along each line of sight.
    const bright = (seen * LIGHT) / (((HAZE_FROM + HAZE_TO) / 2) * reach);
    const sun = eye.clone().negate();
    const thinner = 1 - smooth(eye.length(), MAKES_ROOM);
    const allWithin = ALL_WITHIN.map((far, i) => far + (ALL_WITHIN_THEN[i]! - far) * thinner) as [number, number];
    const set = (swarm: Swarm, stepSize: number, each: number) => {
      const { uniforms } = swarm.material;
      const { sample, room, blocks, index } = swarm.recording!;
      const all = this.sparing ? 0 : this.ready(swarm, 'all', moment.grown);
      uniforms.parts!.value.set(...this.arrange(swarm, first, shares));
      uniforms.stepSize!.value = stepSize;
      uniforms.doubling!.value = doubling;
      uniforms.pixels!.value = scale;
      uniforms.every!.value = all;
      uniforms.reach!.value = reach;
      uniforms.firsts!.value = sample * blocks;
      uniforms.room!.value = room;
      uniforms.few!.value = index.few - sample;
      uniforms.light!.value = bright * each;
      uniforms.scale!.value = moment.scale;
      uniforms.side!.value = side;
      uniforms.sunAt!.value.copy(sun);
      uniforms.takesOver!.value.set(close.from, close.to);
      uniforms.allWithin!.value.set(...allWithin);
      return all;
    };
    const all = set(whole, step, side ** 3 / (recording!.index.all * blocks ** 3));
    whole.material.uniforms.within!.value = -finer;
    this.nearPoints.visible = finer > 0;
    if (finer > 0) {
      const { near, nearPoints } = this;
      const every = set(near, close.step, close.each) > 0;
      const { sample, room, index } = near.recording!;
      Object.assign(near.material.uniforms.within!, { value: finer });
      near.material.uniforms.grain!.value = FINER_GRAIN;
      near.material.uniforms.nearest!.value.set(...FINER_NEAREST);
      near.material.uniforms.corner!.value.set(1, 1, 1).multiplyScalar(-side / 2).sub(eye).divideScalar(close.step);
      near.geometry.setDrawRange(0, every ? sample + room : index.few);
      nearPoints.renderOrder = 1;
    }

    const planes = sidesOf(turn, viewport);
    let used = 0;
    /** Goes through all copies of a box that repeats, as far as they are in view and near enough. */
    const visit = (wide: number, to: number, found: (at: [number, number, number], near: number) => void) => {
      const [low, high] = [-1, 1].map((way) => eye.toArray().map((at) => Math.floor((at + way * (to + STRAY) + side / 2) / wide))) as [number[], number[]];
      const middle = new Vector3();
      const half = wide / 2 + STRAY;
      for (let x = low[0]!; x <= high[0]!; x++) {
        for (let y = low[1]!; y <= high[1]!; y++) {
          for (let z = low[2]!; z <= high[2]!; z++) {
            middle.set(x + 0.5, y + 0.5, z + 0.5).multiplyScalar(wide).subScalar(side / 2).sub(eye);
            const near = Math.hypot(...middle.toArray().map((at) => Math.max(0, Math.abs(at) - half)));
            if (near < to && planes.every((plane) => middle.dot(plane) + half * (Math.abs(plane.x) + Math.abs(plane.y) + Math.abs(plane.z)) > 0)) found([x, y, z], near);
          }
        }
      }
    };
    /** From the eye to the corner of a copy of the cube, in steps. */
    const cornerOf = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(side).subScalar(side / 2).sub(eye).divideScalar(step);
    visit(side, HAZE_TO * reach, (at) => this.show(used++, 0, sample * blocks ** 3, cornerOf(...at)));
    visit(side / blocks, Math.min(FEW_WITHIN[1], HAZE_TO * reach), (at, near) => {
      const copy = at.map((place) => Math.floor(place / blocks)) as [number, number, number];
      const [x, y, z] = at.map((place, axis) => place - copy[axis]! * blocks) as [number, number, number];
      this.show(used++, recording!.start((x * blocks + y) * blocks + z), all > 0 && near < allWithin[1] ? room : few - sample, cornerOf(...copy));
    });
    for (let i = used; i < this.pool.length; i++) this.pool[i]!.visible = false;
    this.into(gl, () => gl.render(this.scene, camera));
  }

  /** Has the moments that are needed on the graphics card, and returns the share of each place there. */
  private arrange({ recording, geometry, slots }: Swarm, first: number, shares: readonly number[]): [number, number, number, number] {
    const parts: [number, number, number, number] = [0, 0, 0, 0];
    shares.forEach((share, i) => {
      const moment = first + i;
      if (share === 0) return;
      const place = moment % 4;
      const { [moment]: places } = recording!.moments;
      let slot = slots[place];
      if (!slot) {
        slot = slots[place] = { attribute: new BufferAttribute(places!, 4), moment };
        geometry.setAttribute(`at${place}`, slot.attribute);
      } else if (slot.moment !== moment) {
        slot.attribute.array = places!;
        slot.attribute.needsUpdate = true;
        slot.moment = moment;
      }
      parts[place] = share;
    });
    // The shader wants all four, even if some have no share.
    for (let place = 0; place < 4; place++) {
      if (slots[place]) continue;
      slots[place] = { attribute: new BufferAttribute(new Int16Array(recording!.moments[0]!.length), 4), moment: -1 };
      geometry.setAttribute(`at${place}`, slots[place]!.attribute);
    }
    return parts;
  }

  private show(number: number, start: number, count: number, corner: Vector3): void {
    const { pool, scene } = this;
    const { geometry, material } = this.whole;
    let points = pool[number];
    if (!points) {
      points = pool[number] = new Points(geometry, material);
      points.frustumCulled = false;
      scene.add(points);
    }
    points.visible = true;
    points.onBeforeRender = () => {
      geometry.setDrawRange(start, count);
      material.uniforms.corner!.value.copy(corner);
      material.uniformsNeedUpdate = true;
    };
  }

  /** How many copies of the cube, or of blocks of it, were drawn last time. */
  get drawnCount(): number {
    return this.mesh.visible ? this.pool.filter(({ visible }) => visible).length : 0;
  }
}

const smooth = (value: number, [from, to]: readonly [number, number]) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

/** The four sides of what is in view, as directions that point into it. */
function sidesOf(turn: Quaternion, { width, height, fovY, lift = 0 }: ViewState['viewport']): Vector3[] {
  const up = Math.tan(fovY / 2);
  const right = (up * width) / height;
  const more = (2 * lift * up) / height;
  return [new Vector3(1, 0, -right), new Vector3(-1, 0, -right), new Vector3(0, 1, -up - more), new Vector3(0, -1, -up + more)].map((side) => side.normalize().applyQuaternion(turn));
}

const range = ([from, to]: readonly [number, number]) => `${from.toFixed(3)}, ${to.toFixed(3)}`;

/**
 * Adds up matter along each line of sight. Every particle is a soft ball, smaller where
 * it is crowded, and has a made-up colour that tells how crowded it is.
 */
function particleMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      parts: { value: new Vector4() },
      corner: { value: new Vector3() },
      firsts: { value: 0 },
      room: { value: 1 },
      few: { value: 0 },
      stepSize: { value: 1 },
      doubling: { value: 1 },
      pixels: { value: 1 },
      every: { value: 0 },
      reach: { value: 1 },
      light: { value: 1 },
      grain: { value: 1 },
      nearest: { value: new Vector2(...NEAREST) },
      sunAt: { value: new Vector3() },
      takesOver: { value: new Vector2(60, 74) },
      allWithin: { value: new Vector2(...ALL_WITHIN) },
      within: { value: 0 },
      cleared: { value: null },
      clearedIn: { value: new Vector2(0, 1) },
      scale: { value: 1 },
      side: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 at0;
      attribute vec4 at1;
      attribute vec4 at2;
      attribute vec4 at3;
      uniform vec4 parts;
      uniform vec3 corner;
      uniform int firsts;
      uniform int room;
      uniform int few;
      uniform float stepSize;
      uniform float doubling;
      uniform float pixels;
      uniform float every;
      uniform float reach;
      uniform float light;
      uniform float grain;
      uniform vec2 nearest;
      uniform vec3 sunAt;
      uniform vec2 takesOver;
      uniform vec2 allWithin;
      uniform float within;
      uniform highp sampler3D cleared;
      uniform vec2 clearedIn;
      uniform float scale;
      uniform float side;
      varying vec3 vLight;

      void main() {
        vec4 here = at0 * parts.x + at1 * parts.y + at2 * parts.z + at3 * parts.w;
        vec3 away = (here.xyz + corner) * stepSize;
        float far = max(length(away), 0.001);
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * away, 1.0);

        // How dense it is there: 0 for the average, and one more for each doubling.
        float dense = here.w / doubling;
        float across = grain * clamp(5.0 * exp2(-dense / 3.0), 1.5, 9.0);
        float width = clamp(across / far * pixels, 2.4, 90.0);
        gl_PointSize = width;

        // Where the others are not drawn, the first of 64 particles stands for all of them, or each of the first eight does.
        float allHere = every * (1.0 - smoothstep(allWithin.x, allWithin.y, far));
        float fewHere = 1.0 - smoothstep(${range(FEW_WITHIN)}, far);
        bool first = gl_VertexID < firsts;
        float share = !first && (gl_VertexID - firsts) % room >= few ? allHere : (8.0 - 7.0 * allHere) * (first ? 8.0 - 7.0 * fewHere : fewHere);

        float haze = 1.0 - smoothstep(${range([HAZE_FROM, HAZE_TO])}, far / reach);
        float near = smoothstep(nearest.x, nearest.y, far);
        // Along a line of sight, matter adds up to the same whether it is near or far.
        float strength = light * share * haze * near * pixels * pixels / (far * far * width * width * 0.1745);
        // Near us, the finer particles take the place of the others.
        float inside = 1.0 - smoothstep(takesOver.x, takesOver.y, length(away - sunAt));
        strength *= within < 0.0 ? 1.0 + within * inside : within > 0.0 ? within * inside : 1.0;
        // What is crowded shines more than its share.
        strength *= exp2(clamp(0.42 * dense, -2.0, 2.6));

        vec3 thin = vec3(0.07, 0.13, 0.46);
        vec3 usual = ${USUAL};
        vec3 thick = vec3(0.72, 0.32, 0.74);
        vec3 crowded = vec3(1.00, 0.62, 0.30);
        vec3 tint = dense < 0.0 ? mix(usual, thin, min(1.0, -dense / 2.5)) : dense < 3.5 ? mix(usual, thick, dense / 3.5) : mix(thick, crowded, min(1.0, (dense - 3.5) / 3.5));
        // At first, gas is murky. The light of the first galaxies clears it, bubble by bubble, and glows at their edges.
        if (scale < ${CLEAR_BY.toFixed(2)}) {
          float past = scale - clearedIn.x - clearedIn.y * texture(cleared, here.zyx * stepSize / side).r;
          float murky = 1.0 - smoothstep(-${CLEARS_IN}, ${CLEARS_IN}, past);
          float edge = exp(-past * past / ${(2 * (0.8 * CLEARS_IN) ** 2).toExponential(3)});
          tint = mix(tint * 0.9 + vec3(0.03, 0.12, 0.18), vec3(0.50, 0.33, 0.62), murky) + vec3(0.05, 0.75, 0.70) * edge;
          // Murky gas hides what is behind it, so one cannot see as far as later on.
          float hides = 1.0 - smoothstep(${range(HIDES)}, scale);
          strength *= mix(1.0, 5.0 * smoothstep(20.0, 110.0, far) * exp(-far / reach / ${HIDES_AFTER.toFixed(1)}), hides);
        }
        vLight = tint * strength;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vLight;
      void main() {
        vec2 place = gl_PointCoord * 2.0 - 1.0;
        gl_FragColor = vec4(vLight * max(0.0, exp(-4.5 * dot(place, place)) - 0.011), 1.0);
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthTest: false,
    depthWrite: false,
  });
}

/** How many waves of sound make up the ripples in the fog. */
const WAVES = 48;
/** How often the longest and the shortest of them fit in a view of one radian. */
const WAVE_NUMBERS = [1.2, 5.5] as const;

/** Waves that go in all directions, the same each time: which way and how short, and where they start. */
function soundWaves(): Vector4[] {
  return Array.from({ length: WAVES }, (_, i) => {
    const up = 1 - (2 * i + 1) / WAVES;
    const round = i * Math.PI * (3 - Math.sqrt(5));
    const across = Math.sqrt(1 - up * up);
    const mixed = (i * 0.6180339887) % 1;
    const k = 2 * Math.PI * WAVE_NUMBERS[0] * (WAVE_NUMBERS[1] / WAVE_NUMBERS[0]) ** mixed;
    return new Vector4(across * Math.cos(round) * k, across * Math.sin(round) * k, up * k, (i * 2.399963) % (2 * Math.PI));
  });
}

/** Shows what has been added up, behind the fog that there was at first. */
function viewMaterial(sum: WebGLRenderTarget): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      sum: { value: sum.texture },
      slope: { value: new Vector3() },
      turn: { value: new Quaternion() },
      glow: { value: new Color() },
      fog: { value: 0 },
      waves: { value: soundWaves() },
      swing: { value: 0 },
      matter: { value: 0 },
      even: { value: 0 },
      shown: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform vec3 slope;
      uniform vec4 turn;
      varying vec2 vUv;
      varying vec3 vWay;
      void main() {
        vUv = uv;
        vec3 way = vec3(position.x * slope.x, (position.y - slope.z) * slope.y, -1.0);
        vWay = way + 2.0 * cross(turn.xyz, cross(turn.xyz, way) + turn.w * way);
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D sum;
      uniform vec3 glow;
      uniform float fog;
      uniform vec4 waves[${WAVES}];
      uniform float swing;
      uniform float matter;
      uniform float even;
      uniform float shown;
      varying vec2 vUv;
      varying vec3 vWay;

      void main() {
        vec3 light = texture2D(sum, vUv).rgb + ${USUAL} * even;
        vec3 web = 1.0 - exp(-light * ${EXPOSURE.toFixed(2)});
        vec3 fogged = glow;
        if (fog > 0.0) {
          // Sound that stands still: each wave swings between its two ends.
          vec3 way = normalize(vWay);
          float push = 0.0;
          for (int i = 0; i < ${WAVES}; i++) push += cos(dot(waves[i].xyz, way) + waves[i].w) * cos(6.2832 * swing * (0.6 + 0.8 * fract(waves[i].w * 7.3)) + waves[i].w * 5.0);
          push *= ${(Math.sqrt(4 / 48)).toFixed(4)};
          // Where it is thicker, it is hotter, so brighter and whiter.
          fogged = glow * max(1.0 + push * vec3(0.14, 0.2, 0.26), 0.0);
        }
        gl_FragColor = vec4((web * web * matter * (1.0 - fog) + fogged * fog) * shown, fog * shown);
      }`,
    transparent: true,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthTest: false,
    depthWrite: false,
  });
}
