import { BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Points, ShaderMaterial, Vector3, Vector4, type Data3DTexture } from 'three';
import { BLENDS, FRONT, FRONT_SLOWS, GLOW, SHARED, STORMS, STRIKES } from './earthPastGround';

/** How much of the slider goes by between two rocks that hit out of the same turn, and which part of that the fall takes. */
const EVERY = 0.03;
const FALLS = 0.22;
/** One more than the ground knows of: the rock that ended the time of the dinosaurs, which has a crater of its own there. */
const ALL = STRIKES + 1;
/** Glows: one for each rock, one for the blow that made the Moon, and one for the Earth while it is molten. */
const GLOWS = ALL + 2;

/** The same number between 0 and 1 for the same three. */
function luck(a: number, b: number, c: number): number {
  const wave = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43_758.5453;
  return wave - Math.floor(wave);
}

/** A direction that is as likely as any other. */
const anyWay = (a: number, b: number, out: Vector3): Vector3 => {
  const height = 2 * luck(a, b, 1) - 1;
  const turn = 2 * Math.PI * luck(a, b, 2);
  const wide = Math.sqrt(1 - height * height);
  return out.set(wide * Math.cos(turn), wide * Math.sin(turn), height);
};

/** What a rock from space is doing: from -1 to 0 it falls, and from 0 to 1 the ground shows where it hit. */
export interface Strike {
  /** Where it hits, and how wide a hole it makes, in radii. 0 for none. */
  at: Vector4;
  since: number;
  /** Where it comes from. */
  from: Vector3;
}

/**
 * The rocks that hit at a moment of the slider, from 0 to 1: more of them the higher `rain` is. Most hit `side`, so that
 * whoever looks from there sees them. They follow from the moment alone.
 */
export function strikesAt(share: number, rain: number, side: Vector3, out: Strike[]): Strike[] {
  for (let i = 0; i < STRIKES; i++) {
    const strike = (out[i] ??= { at: new Vector4(), since: -1, from: new Vector3() });
    const turn = share / EVERY + i / STRIKES + 0.31 * luck(i, 3, 5);
    const which = Math.floor(turn);
    const part = turn - which;
    strike.since = part < FALLS ? part / FALLS - 1 : (part - FALLS) / (1 - FALLS);
    const there = luck(which, i, 6) < rain;
    anyWay(which, i, AT).addScaledVector(side, 0.75).normalize();
    // Most are small.
    const wide = there ? 0.024 + 0.13 * luck(which, i, 7) ** 4 + 0.022 * luck(which, i, 8) : 0;
    strike.at.set(AT.x, AT.y, AT.z, wide);
    anyWay(which + 0.5, i, strike.from).multiplyScalar(0.85).add(AT).normalize();
  }
  return out;
}
const AT = new Vector3();

/** Where storms are at a moment of the slider, how wide, and how far they have wound up the air. They turn as they do on either half of the Earth. */
export function stormsAt(share: number, middles: Vector4[], spins: Float32Array): void {
  for (let i = 0; i < STORMS; i++) {
    const turn = share * 6 + i / STORMS;
    const which = Math.floor(turn);
    const part = turn - which;
    // Small ones near the equator, and large ones where warm and cold air meet.
    const warm = luck(which, i, 1) < 0.35;
    const north = luck(which, i, 2) < 0.5 ? -1 : 1;
    const latitude = (north * (warm ? 13 + 9 * luck(which, i, 3) : 40 + 20 * luck(which, i, 3)) * Math.PI) / 180;
    const longitude = 2 * Math.PI * luck(which, i, 4) + part * (warm ? -0.25 : 0.45);
    middles[i]!.set(Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude), warm ? 0.13 + 0.07 * luck(which, i, 5) : 0.20 + 0.14 * luck(which, i, 5));
    spins[i] = -north * (warm ? 3.2 : 1.8) * Math.sin(Math.PI * part) ** 0.8;
  }
}

/** The rocks themselves, what they throw up, and all that glows beyond the edge of something. Add its group to the globe, whose radius is 1. */
export class Strikes {
  readonly group = new Group();
  private readonly trails: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly splinters: Points<BufferGeometry, ShaderMaterial>;
  private readonly glows: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor({ random, sparing, pointScale, grains }: { random: () => number; sparing: boolean; pointScale: number; grains: Data3DTexture }) {
    const uniforms = () => ({ ...SHARED(grains), strikes: { value: Array.from({ length: ALL }, () => new Vector4(0, 0, 1, 0)) }, since: { value: new Float32Array(ALL).fill(-1) }, from: { value: Array.from({ length: ALL }, () => new Vector3(0, 0, 1)) }, dots: { value: 1 } });
    this.trails = new Mesh(quads(ALL), trailMaterial(uniforms()));
    this.splinters = new Points(splintersOf(random, sparing ? 70 : 260), splinterMaterial(uniforms(), pointScale));
    this.glows = new Mesh(quads(GLOWS), glowMaterial({ ...SHARED(grains), spots: { value: Array.from({ length: GLOWS }, () => new Vector4()) }, colors: { value: Array.from({ length: GLOWS }, () => new Vector3()) } }));
    for (const [i, part] of [this.glows, this.trails, this.splinters].entries()) {
      part.frustumCulled = false;
      part.renderOrder = 20 + i;
      this.group.add(part);
    }
  }

  /**
   * `last` is the rock that ended the time of the dinosaurs, or null. `blow` is where the world that made the Moon hits,
   * with how bright that is, and `molten` is how much the Earth itself glows.
   */
  update({ strikes, last, blow, molten, eye, light, shown, dots }: { strikes: readonly Strike[]; last: Strike | null; blow: Vector4; molten: number; eye: Vector3; light: Vector3; shown: number; dots: number }): void {
    const all = [...strikes, last ?? NONE];
    const some = all.some(({ at, since }) => at.w > 0 && since > -1 && since < 1);
    for (const part of [this.trails, this.splinters]) {
      const { uniforms } = part.material;
      part.visible = some;
      uniforms.dots!.value = dots;
      all.forEach(({ at, since, from }, i) => {
        uniforms.strikes!.value[i]!.copy(at);
        uniforms.since!.value[i] = since;
        uniforms.from!.value[i]!.copy(from);
      });
    }
    const { spots, colors } = this.glows.material.uniforms;
    let bright = false;
    all.forEach(({ at, since }, i) => {
      // A flash that swells and is gone.
      const flash = at.w > 0 && since >= 0 ? Math.exp(-since * 22) : 0;
      spots!.value[i]!.set(at.x, at.y, at.z, at.w * (2.2 + 9 * Math.sqrt(Math.max(0, since))) * Math.min(1, flash * 50));
      colors!.value[i]!.set(1.0, 0.58, 0.26).multiplyScalar(0.95 * flash);
      bright ||= flash > 0.02;
    });
    spots!.value[ALL]!.set(blow.x, blow.y, blow.z, blow.w > 0 ? 0.8 + 1.9 * (1 - blow.w) : 0);
    colors!.value[ALL]!.set(1.0, 0.50, 0.20).multiplyScalar(1.6 * blow.w);
    spots!.value[ALL + 1]!.set(0, 0, 0, molten > 0.02 ? 2.1 : 0);
    colors!.value[ALL + 1]!.set(1.0, 0.30, 0.07).multiplyScalar(0.95 * molten);
    this.glows.visible = bright || blow.w > 0 || molten > 0.02;
    for (const { material } of [this.trails, this.splinters, this.glows]) {
      material.uniforms.eye!.value.copy(eye);
      material.uniforms.light!.value.copy(light);
      material.uniforms.shown!.value = shown;
    }
  }

  dispose(): void {
    for (const part of [this.trails, this.splinters, this.glows]) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}

const NONE: Strike = { at: new Vector4(), since: -1, from: new Vector3(0, 0, 1) };

function quads(count: number): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setAttribute('which', new InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i), 1));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = count;
  return geometry;
}

/** The last rock is far larger than the others, and has far more. */
const LAST_HAS = 9;
function splintersOf(random: () => number, each: number): BufferGeometry {
  const count = each * (ALL + LAST_HAS);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = random();
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3))
    .setAttribute('which', new BufferAttribute(Float32Array.from({ length: count }, (_, i) => (i < each * ALL ? i % ALL : ALL - 1)), 1))
    .setAttribute('seed', new BufferAttribute(seed, 4));
}

type Uniforms = ShaderMaterial['uniforms'];

/** A rock with a tail of what it loses. */
const trailMaterial = (uniforms: Uniforms) =>
  new ShaderMaterial({
    ...BLENDS,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float which;
      uniform vec4 strikes[${ALL}];
      uniform float since[${ALL}];
      uniform vec3 from[${ALL}];
      uniform vec3 eye;
      varying vec3 on;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        int i = int(which + 0.5);
        vec4 strike = strikes[i];
        float falling = -since[i];
        float size = 0.010 + 0.30 * strike.w;
        // It is faster than anything, and its tail follows it down.
        vec3 head = strike.xyz + from[i] * (1.9 * max(0.0, falling) - 0.02);
        float length_ = 0.16 + 5.0 * size;
        vec3 side = normalize(cross(from[i], eye - head));
        vec3 at = head + from[i] * ((position.y * 0.5 + 0.5) * (length_ + size) - size) + side * position.x * size;
        on = vec3(position.x, ((position.y * 0.5 + 0.5) * (length_ + size) - size) / size, length_ / size);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        #include <logdepthbuf_vertex>
        if (strike.w <= 0.0 || falling <= 0.0 || falling >= 1.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float shown;
      varying vec3 on;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${GLOW}
      void main() {
        #include <logdepthbuf_fragment>
        float along = max(0.0, on.y) / on.z;
        float across = abs(on.x) / mix(0.55, 0.12, along);
        float tail = exp(-across * across * 3.0) * pow(max(0.0, 1.0 - along), 2.2) * step(0.0, on.y);
        float body = smoothstep(0.62, 0.34, length(on.xy));
        float halo = exp(-dot(on.xy, on.xy) * 5.0) * smoothstep(1.0, 0.55, length(on.xy));
        vec3 light = glowOf(0.62) * tail * 0.75 + glowOf(0.78) * halo * 0.5 + glowOf(0.95) * body;
        gl_FragColor = vec4(softly(light), body) * shown;
        #include <colorspace_fragment>
      }
    `,
  });

/** Glowing pieces that fly up and come down again far away. The last rock throws up dust as well, and its pieces come down all over the Earth. */
const splinterMaterial = (uniforms: Uniforms, pointScale: number) =>
  new ShaderMaterial({
    ...BLENDS,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float which;
      attribute vec4 seed;
      uniform vec4 strikes[${ALL}];
      uniform float since[${ALL}];
      uniform vec3 from[${ALL}];
      uniform vec3 light;
      uniform float dots, shown;
      varying vec4 color;
      varying float soft;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ${GLOW}
      void main() {
        int i = int(which + 0.5);
        bool last = i == ${ALL - 1};
        vec4 strike = strikes[i];
        float now = since[i];
        vec3 up = strike.xyz;
        vec3 side = normalize(cross(up, vec3(0.31, 0.52, 0.79)));
        vec3 other = cross(up, side);
        float turn = 6.2831853 * seed.x;
        // Most of it goes on the way the rock went.
        vec3 out_ = normalize(side * cos(turn) + other * sin(turn) - 0.45 * (from[i] - up * dot(from[i], up)));
        soft = last && seed.w < 0.34 ? 1.0 : 0.0;
        // How far around the Earth it flies, for how long, and how high. A few fly far, and most stay near.
        float reach = last ? mix(3.1, 0.75, soft) : min(1.5, 0.12 + 7.0 * strike.w);
        float far = reach * (0.10 + 0.90 * pow(seed.y, last ? 1.5 : 2.6)) * (0.9 + 0.2 * seed.w);
        float lasts = last ? pow(far / 3.3, ${(1 / FRONT_SLOWS).toFixed(3)}) * ${FRONT.toFixed(2)} : 0.22 + 0.62 * sqrt(far / reach);
        if (soft > 0.5) lasts = 0.16 + 0.30 * seed.y;
        float part = now / lasts;
        float high = far * (0.16 + 0.34 * seed.z) * mix(1.0, 0.7, soft);
        float angle = strike.w * (0.4 + 0.5 * seed.w) + far * part;
        vec3 at = (up * cos(angle) + out_ * sin(angle)) * (1.004 + 4.0 * high * part * (1.0 - part));
        vec4 seen = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * seen;
        #include <logdepthbuf_vertex>
        bool flies = strike.w > 0.0 && part >= 0.0 && part < 1.0;
        // It cools, and glows again when it falls back into the air.
        float heat = 0.98 - (last ? 0.62 : 0.80) * part * (0.6 + 0.8 * seed.w) - 0.12 * seed.z + 0.30 * smoothstep(0.80, 1.0, part);
        color = vec4(softly(glowOf(heat) * (0.5 + seed.w)), shown * smoothstep(1.0, 0.94, part) * smoothstep(0.24, 0.50, heat));
        gl_PointSize = ${pointScale.toFixed(2)} * dots * (1.0 + 2.2 * seed.w * seed.w * seed.w) * (0.8 + 4.0 * strike.w);
        if (soft > 0.5) {
          float sun = smoothstep(-0.2, 0.7, dot(normalize(at), light));
          vec3 dust = vec3(0.185, 0.130, 0.092) * (0.05 + 0.95 * sun) * (0.6 + 0.8 * seed.z);
          color = vec4(softly(dust + glowOf(0.80 - 1.7 * part) * 0.7), 0.42 * shown * smoothstep(1.0, 0.40, part) * smoothstep(0.0, 0.06, part));
          gl_PointSize = ${pointScale.toFixed(2)} * dots * (7.0 + 34.0 * part) * (0.6 + 0.8 * seed.x);
        }
        if (!flies) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; }
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 color;
      varying float soft;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 at = gl_PointCoord * 2.0 - 1.0;
        float far = dot(at, at);
        // Mixed as the screen has them, or many on top of each other would add up to white.
        gl_FragColor = vec4(color.rgb, 1.0);
        #include <colorspace_fragment>
        gl_FragColor *= color.a * (soft > 0.5 ? max(0.0, 1.0 - far) * max(0.0, 1.0 - far) : 1.0 - smoothstep(0.35, 1.0, far));
      }
    `,
  });

/** Light that is spread around something bright, as eyes and cameras do. */
const glowMaterial = (uniforms: Uniforms) =>
  new ShaderMaterial({
    ...BLENDS,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float which;
      uniform vec4 spots[${GLOWS}];
      uniform vec3 colors[${GLOWS}];
      uniform vec3 eye;
      varying vec3 color;
      varying vec2 on;
      varying float whole;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        int i = int(which + 0.5);
        vec4 spot = spots[i];
        vec3 towards = normalize(eye - spot.xyz);
        vec3 side = normalize(cross(vec3(0.0, 0.0, 1.0), towards));
        // It hangs in front of the ground, which would cut it in two otherwise.
        vec3 at = spot.xyz * 1.01 + (i < ${ALL} ? towards * spot.w * 0.7 : vec3(0.0)) + (side * position.x + cross(towards, side) * position.y) * spot.w;
        on = position.xy;
        color = colors[i];
        whole = i == ${ALL + 1} ? 1.0 : 0.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        #include <logdepthbuf_vertex>
        if (spot.w <= 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float shown;
      varying vec3 color;
      varying vec2 on;
      varying float whole;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float far = length(on);
        if (far > 1.0) discard;
        float glow = pow(1.0 - far, 3.0) + 0.6 * exp(-far * far * 30.0);
        // That of the whole Earth begins at its edge.
        if (whole > 0.5) glow = 0.55 * exp(-max(0.0, far * 2.1 - 1.0) * 5.5) * (1.0 - far);
        gl_FragColor = vec4(color * glow * glow, 0.0) * shown;
        #include <colorspace_fragment>
      }
    `,
  });
