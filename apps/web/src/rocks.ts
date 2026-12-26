import { Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform, type Quaternion, type Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { LUMP_GLSL, type Lump } from './surfaces';

/** What shines on things outside, along the camera's axes. All shaders share these. */
export type Daylight = Record<'sun' | 'sunColour' | 'planet' | 'planetColour' | 'sky' | 'beam', IUniform>;

export interface Boulder {
  position: Vector3;
  radius: number;
  turn: Quaternion;
  /** From 0 to 1, what makes it look different from others. */
  look: number;
  /** How bright it is, where 1 is as prepared. */
  tone?: number;
  /** From 0 to 1, how much it glows on the side towards which it flies. */
  heat?: number;
  flight?: Vector3;
}

/** At most so many of each lump at once. */
const MOST = 96;
/** Those that look larger than this, as a share of their distance, get a finer shape and shadows in their craters. */
const CLOSE = 0.045;

/** Rocks or blocks of ice, drawn all at once from a few lumps, each squashed and turned its own way. */
export class Boulders {
  readonly group = new Group();
  private readonly crowds: { near: Crowd; far: Crowd }[];

  constructor(lumps: Lump[], light: Daylight, ice: boolean) {
    this.crowds = lumps.map((lump) => {
      const material = boulderMaterial(lump, light, ice);
      const crowd = (detail: number, most: number) => new Crowd(detail, most, material);
      const pair = { near: crowd(20, 24), far: crowd(6, MOST) };
      this.group.add(pair.near.mesh, pair.far.mesh);
      return pair;
    });
  }

  begin(): void {
    for (const { near, far } of this.crowds) near.count = far.count = 0;
  }

  add(boulder: Boulder): void {
    const { position, radius, look } = boulder;
    // What is behind the ship cannot be seen.
    if (radius <= 0 || position.z > 2 * radius) return;
    const { near, far } = this.crowds[Math.floor(look * 7919) % this.crowds.length]!;
    const close = radius > CLOSE * position.length();
    if (!close || !near.add(boulder, 1)) far.add(boulder, close ? 1 : 0);
  }

  end(): void {
    for (const { near, far } of this.crowds) [near, far].forEach((crowd) => crowd.end());
  }
}

class Crowd {
  readonly mesh: Mesh;
  count = 0;
  private readonly geometry = new InstancedBufferGeometry();
  private readonly parts: InstancedBufferAttribute[];
  private readonly most: number;

  constructor(detail: number, most: number, material: ShaderMaterial) {
    this.most = most;
    const ball = new IcosahedronGeometry(1, detail);
    ball.deleteAttribute('uv').deleteAttribute('normal');
    // Turned a little, so that no corner is exactly where two sides of a cube meet, which not every chip looks up well.
    ball.rotateX(0.37).rotateY(0.61);
    const shared = mergeVertices(ball, 1e-5);
    this.geometry.index = shared.index;
    this.geometry.setAttribute('position', shared.getAttribute('position'));
    this.parts = ['place', 'turn', 'form', 'glow'].map((name) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(4 * most), 4);
      this.geometry.setAttribute(name, attribute);
      return attribute;
    });
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
  }

  add({ position: p, radius, turn: q, look, tone = 1, heat = 0, flight }: Boulder, detail: number): boolean {
    if (this.count === this.most) return false;
    const [places, turns, forms, glows] = this.parts as [InstancedBufferAttribute, InstancedBufferAttribute, InstancedBufferAttribute, InstancedBufferAttribute];
    const i = this.count++;
    places.setXYZW(i, p.x, p.y, p.z, radius);
    turns.setXYZW(i, q.x, q.y, q.z, q.w);
    // Two shares of its length, how bright it is, and whether it is worth the finer shadows.
    forms.setXYZW(i, 0.62 + 0.36 * ((look * 131) % 1), 0.7 + 0.3 * ((look * 557) % 1), tone * (0.75 + 0.5 * ((look * 947) % 1)), detail);
    glows.setXYZW(i, flight?.x ?? 0, flight?.y ?? 0, flight?.z ?? 0, heat);
    return true;
  }

  end(): void {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) for (const part of this.parts) part.needsUpdate = true;
  }
}

function boulderMaterial({ surface, colour }: Lump, light: Daylight, ice: boolean): ShaderMaterial {
  return new ShaderMaterial({
    defines: ice ? { ICE: '' } : {},
    uniforms: { ...light, surface: { value: surface }, colour: { value: colour } },
    vertexShader: /* glsl */ `
      attribute vec4 place, turn, form, glow;
      uniform samplerCube surface;
      varying vec3 way, seen;
      flat varying vec4 spin, shape, hot;
      ${LUMP_GLSL}
      vec3 turned(vec3 v, vec4 q) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void main() {
        way = position;
        spin = turn;
        shape = form;
        hot = glow;
        vec3 at = position * heightOf(textureLod(surface, position, form.w > 0.5 ? 1.5 : 3.0).a) * vec3(1.0, form.xy);
        // The camera is at the origin, so the view and the world are the same.
        seen = place.xyz + place.w * turned(at, turn);
        gl_Position = projectionMatrix * vec4(seen, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform samplerCube surface, colour;
      uniform vec3 sun, sunColour, planet, planetColour, sky, beam;
      varying vec3 way, seen;
      flat varying vec4 spin, shape, hot;
      ${LUMP_GLSL}
      vec3 turned(vec3 v, vec4 q) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void main() {
        vec3 squash = vec3(1.0, shape.xy);
        vec3 out_ = normalize(way);
        vec4 at = textureCube(surface, out_);
        vec4 paint = textureCube(colour, out_);
        vec3 facing = normalize(turned(normalize((at.xyz * 2.0 - 1.0) / squash), spin));
        // Without its small bumps, so that they do not catch any light behind the horizon.
        vec3 smooth_ = normalize(turned(normalize(out_ / squash), spin));
        vec3 eye = normalize(-seen);

        float lit = max(0.0, dot(facing, sun));
        float seenFrom = max(0.0, dot(facing, eye));
        lit *= smoothstep(-0.16, 0.12, dot(smooth_, sun));
        if (shape.w > 0.5 && lit > 0.0) {
          // Whether something on the way to the Sun is higher: that gives craters and stones their shadows.
          vec3 toSun = normalize(turned(sun, vec4(-spin.xyz, spin.w)) / squash);
          vec3 from = out_ * heightOf(at.a);
          float free = 1.0;
          float far = 0.022;
          for (int i = 0; i < 5; i++) {
            vec3 there = from + toSun * far;
            float above = length(there) - heightOf(textureLod(surface, there, 0.5 * float(i)).a);
            free = min(free, 1.0 + above / (0.22 * far + 0.004));
            far *= 1.9;
          }
          lit *= clamp(free, 0.0, 1.0);
        }
        vec3 tint = paint.rgb * shape.z;
        float open = paint.a;
      #ifdef ICE
        // Light gets into ice and comes out again nearby, bluer than it was.
        float through = 0.5 + 0.5 * dot(smooth_, sun);
        vec3 light = sunColour * (0.3 * lit + vec3(0.016, 0.042, 0.062) * through * through * open);
        vec3 halfway = normalize(sun + eye);
        float shine = pow(max(0.0, dot(facing, halfway)), 90.0) * lit;
        vec3 result = tint * light + sunColour * shine * 0.35 * paint.r;
      #else
        // Dust throws light back to where it came from, which makes the edges of a lit side as bright as its middle.
        float dusty = lit / max(0.18, lit + seenFrom);
        vec3 light = sunColour * mix(lit, dusty * 1.15, 0.55);
        vec3 result = tint * light;
      #endif
        float below = 0.5 + 0.5 * dot(facing, planet);
        result += tint * open * (planetColour * below * below + sky);
        // The headlights of the ship, which only reach what is near.
        result += tint * beam * seenFrom / (0.05 + dot(seen, seen));
        // Glowing hot where it meets the air.
        float front = smoothstep(-0.5, 0.9, dot(facing, hot.xyz));
        float heat = hot.w * front * (0.55 + 0.9 * (1.0 - open) + 0.5 * at.a);
        result += vec3(5.5, 1.7, 0.42) * heat * heat;
        gl_FragColor = vec4(result, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
