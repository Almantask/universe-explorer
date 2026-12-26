import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CustomBlending,
  CylinderGeometry,
  DirectionalLight,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { placeOfVisit, type Hazard, type HazardKind, type Hit, type Visit } from './hazards';
import { seededRandom } from './placeholder/clouds';

/** What there is to draw outside, and how the window looks at it. */
export interface Outside {
  things: Hazard[];
  visit: Visit | null;
  /** Which way the light comes from along the camera's axes, if anything shines here. */
  sun: Vector3 | null;
  fovY: number;
  aspect: number;
  seconds: number;
  /** Whether to leave out what flies about after a hit, for people who asked for less motion. */
  calm: boolean;
}

/** Seconds that the glow after a hit, what flies about, and the cracks last. The glass mends itself from the third number on. */
const GLOW_SECONDS = 1.8;
const SPARK_SECONDS = 1.1;
const CRACK_SECONDS = 6.5;
const MENDS_FROM = 2.5;
const SPARKS = 54;
const PIECES = 9;
/** At most this many lights and tails at once. */
const GLOWS = 420;
const LIGHTS: Record<HazardKind, string> = { meteor: '#ff8a3c', asteroid: '#ffb070', ice: '#9fdcff', satellite: '#ffd27a', comet: '#a8e4ff', balloon: '#ffd9e4' };
const BALLOONS = ['#e8543f', '#f4c542', '#f3f1ea', '#3fa7a0', '#7a6be0'];

const matt = (color: string, roughness = 0.9, metalness = 0, more: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) => new MeshStandardMaterial({ color, roughness, metalness, ...more });

interface Piece {
  mesh: Mesh;
  velocity: Vector3;
  size: number;
}
interface Spark {
  position: Vector3;
  velocity: Vector3;
  width: number;
}
interface Strike {
  age: number;
  color: Color;
  /** Where it hit the window, from -1 to 1 both ways. */
  at: Vector2;
  cracks: Mesh | null;
  sparks: Spark[];
  pieces: Piece[];
}

/** Everything that comes past the window of a ship, and what a hit does to it. None of it is real. */
export class Obstacles {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(60, 1, 0.02, 200);
  private readonly light = new DirectionalLight('#fff1df', 3);
  private readonly shown = new Map<number, Object3D>();
  private readonly glows = new Glows(GLOWS);
  private readonly glass = new Scene();
  private readonly flat = new OrthographicCamera();
  private readonly glow = buildGlow();
  private readonly crackPaint = new MeshBasicMaterial({ color: '#e6f6ff', transparent: true, depthTest: false, depthWrite: false, side: 2, toneMapped: false });
  private readonly random = seededRandom(41);
  private readonly rocks: BufferGeometry[];
  private readonly blocks: BufferGeometry[];
  private readonly paints = {
    rock: matt('#9a8b7e', 0.96, 0, { vertexColors: true }),
    ice: matt('#d6efff', 0.22, 0, { flatShading: true, emissive: '#123247', emissiveIntensity: 0.8 }),
    ember: matt('#5a2a14', 0.9, 0, { emissive: '#ff6a1e', emissiveIntensity: 1.5 }),
    gold: matt('#d3a13e', 0.38, 0.75),
    panel: matt('#24468f', 0.3, 0.4, { emissive: '#0a1a44', emissiveIntensity: 0.6 }),
    pale: matt('#d9dde2', 0.5, 0.3, { side: 2 }),
    dark: matt('#30353c', 0.7, 0.4, { side: 2 }),
  };
  private readonly skins = BALLOONS.map((color) => matt(color, 0.32, 0, { side: 2 }));
  /** Built once. What flies by are copies, which share their shapes. */
  private readonly models = { balloons: this.skins.map((skin) => this.balloon(skin)), satellite: this.satellite(), stage: this.rocketStage() };
  private readonly shard = new BoxGeometry(1.4, 0.9, 0.12);
  private readonly scrap = new PlaneGeometry(1, 0.6);
  private strikes: Strike[] = [];
  private saucers: Saucer[] = [];
  private time = 0;

  constructor(reflected: Texture) {
    const { scene } = this;
    scene.environment = reflected;
    scene.environmentIntensity = 0.32;
    scene.add(this.light, this.light.target, this.glows.mesh);
    this.glass.add(this.glow);
    this.rocks = [1, 2, 3, 4].map((seed) => rock(seed, 9, 0.42));
    this.blocks = [11, 12, 13, 14].map((seed) => rock(seed, 1, 0.42));
  }

  /** Whether something goes on by itself after a hit. */
  get lively(): boolean {
    return this.strikes.length > 0;
  }

  /** From 0 to 1, how much the lamps of the ship warn. */
  get alarm(): number {
    return Math.max(0, ...this.strikes.map(({ age, cracks }) => (cracks ? 1 - age / GLOW_SECONDS : 0)));
  }

  /** Shows a hit: something breaks on the window. */
  strike({ kind, from, force }: Hit, { fovY, aspect, calm }: Pick<Outside, 'fovY' | 'aspect' | 'calm'>): void {
    const { random } = this;
    const reach = Math.tan(fovY / 2) * Math.max(0.25, -from.z);
    const limited = (value: number) => Math.min(0.72, Math.max(-0.72, value));
    const at = new Vector2(limited(from.x / (reach * aspect)), limited(from.y / reach));
    const start = new Vector3(at.x * Math.tan(fovY / 2) * aspect, at.y * Math.tan(fovY / 2), -1).multiplyScalar(0.5);
    const flying = () => new Vector3(random() - 0.5, random() - 0.5, random() - 0.62).normalize().multiplyScalar(0.25 + 0.9 * random());
    const cracks = force > 0.7 ? new Mesh(crack(at, aspect, 0.55 + 0.35 * force, random), this.crackPaint.clone()) : null;
    if (cracks) this.glass.add(cracks);
    const pieces = Array.from({ length: calm ? 0 : PIECES }, () => {
      const mesh = this.piece(kind);
      this.scene.add(mesh);
      mesh.position.copy(start);
      return { mesh, velocity: flying(), size: 0.01 + 0.026 * random() };
    });
    const sparks = Array.from({ length: calm ? 0 : SPARKS }, () => ({ position: start.clone(), velocity: flying().multiplyScalar(1.5), width: 0.002 + 0.004 * random() }));
    this.strikes.push({ age: 0, color: new Color(LIGHTS[kind]), at, cracks, sparks, pieces });
  }

  /** Undoes every hit at once. */
  mend(): void {
    for (const { cracks, pieces } of this.strikes) {
      for (const { mesh } of pieces) this.scene.remove(mesh);
      if (cracks) this.dropCracks(cracks);
    }
    this.strikes = [];
  }

  /** Draws it all into the part of the page that `gl` is set to, on top of what is there. */
  draw(gl: WebGLRenderer, outside: Outside): void {
    const { things, visit, sun, fovY, aspect, seconds } = outside;
    const { scene, camera, light, glows, shown } = this;
    this.time += seconds;
    camera.fov = (fovY * 180) / Math.PI;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    if (sun) light.position.copy(sun);
    else light.position.set(-0.5, 0.7, 0.6);

    glows.begin();
    const there = new Set<number>();
    for (const thing of things) {
      there.add(thing.id);
      let model = shown.get(thing.id);
      if (!model) {
        model = this.model(thing);
        shown.set(thing.id, model);
        scene.add(model);
      }
      model.position.copy(thing.position);
      model.scale.setScalar(thing.radius * thing.shown);
      if (thing.kind === 'balloon') model.rotation.set(0.12 * Math.sin(thing.turned), thing.turned, 0.12 * Math.cos(thing.turned));
      else model.quaternion.setFromAxisAngle(axisOf(thing.look), thing.turned);
      this.shine(thing, sun);
    }
    for (const [id, model] of shown) {
      if (there.has(id)) continue;
      scene.remove(model);
      shown.delete(id);
    }
    this.showVisit(visit, fovY, aspect);
    this.showStrikes(seconds);
    glows.end();
    gl.render(scene, camera);

    if (this.strikes.length === 0) return;
    // Now the glass itself, a unit being half of its shorter side.
    const [right, up] = aspect > 1 ? [aspect, 1] : [1, 1 / aspect];
    Object.assign(this.flat, { left: -right, right, top: up, bottom: -up, near: -1, far: 1 });
    this.flat.updateProjectionMatrix();
    const latest = this.strikes[this.strikes.length - 1]!;
    const { uniforms } = this.glow.material as ShaderMaterial;
    uniforms.pulse!.value = latest.age < GLOW_SECONDS ? Math.min(1, latest.age / 0.08) * Math.exp(-2.6 * latest.age) : 0;
    uniforms.at!.value.copy(latest.at);
    uniforms.color!.value.copy(latest.color);
    uniforms.size!.value.set(right, up);
    gl.render(this.glass, this.flat);
  }

  /** The tail and the shine of what burns. */
  private shine({ kind, position, drift, radius, shown, look }: Hazard, sun: Vector3 | null): void {
    const { glows } = this;
    if (kind === 'meteor') {
      const tail = drift.clone().normalize().multiplyScalar(-(1.3 + 1.4 * look) * shown).add(position);
      glows.trail(position, tail, radius * 1.25, look < 0.75 ? '#ff9a4a' : '#8fe0c8', 0.95 * shown);
      glows.trail(position, position.clone().lerp(tail, 0.4), radius * 0.7, '#fff0c8', shown);
      glows.round(position, radius * 2.6, '#ff8a3c', 0.55 * shown);
    } else if (kind === 'comet') {
      const away = sun ? sun.clone().negate() : drift.clone().normalize().negate();
      const dust = away.clone().addScaledVector(drift, -0.9).normalize();
      glows.trail(position, position.clone().addScaledVector(away, 2.2 * shown), radius * 1.5, '#7fc4ff', 0.6 * shown);
      glows.trail(position, position.clone().addScaledVector(dust, 1.5 * shown), radius * 2, '#f3e3c0', 0.4 * shown);
      glows.round(position, radius * 3.2, '#a8e4ff', 0.6 * shown);
    }
  }

  private model({ kind, look }: Hazard): Object3D {
    const { rocks, blocks, paints } = this;
    const one = Math.floor(look * 3.999);
    if (kind === 'asteroid') return new Mesh(rocks[one], paints.rock);
    if (kind === 'ice') return new Mesh(blocks[one], paints.ice);
    if (kind === 'comet') return new Mesh(rocks[one], paints.ice);
    if (kind === 'meteor') return new Mesh(rocks[one], paints.ember);
    const { balloons, satellite, stage } = this.models;
    if (kind === 'balloon') return balloons[Math.floor(look * 4.999)]!.clone();
    return (look < 0.6 ? satellite : stage).clone();
  }

  private balloon(skin: Material): Group {
    const group = new Group();
    const { pale, dark } = this.paints;
    put(group, new SphereGeometry(1, 28, 20), skin).scale.y = 1.16;
    put(group, new ConeGeometry(0.13, 0.2, 14), skin, [0, -1.22, 0]);
    put(group, new CylinderGeometry(0.012, 0.012, 1.4, 5), pale, [0, -2, 0]);
    put(group, new BoxGeometry(0.42, 0.3, 0.42), dark, [0, -2.8, 0]);
    put(group, new BoxGeometry(0.44, 0.07, 0.44), skin, [0, -2.8, 0]);
    return group;
  }

  private satellite(): Group {
    const group = new Group();
    const { gold, panel, pale, dark } = this.paints;
    put(group, new BoxGeometry(0.36, 0.5, 0.36), gold);
    put(group, new CylinderGeometry(0.02, 0.02, 2, 8), pale, [0, 0, 0], [0, 0, Math.PI / 2]);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        put(group, new BoxGeometry(0.23, 0.42, 0.015), panel, [side * (0.36 + 0.25 * i), 0, 0]);
        put(group, new BoxGeometry(0.23, 0.012, 0.022), pale, [side * (0.36 + 0.25 * i), 0, 0]);
      }
    }
    put(group, new SphereGeometry(0.2, 20, 8, 0, 2 * Math.PI, 0, 1.1), pale, [0, 0.42, 0.05], [Math.PI + 0.5, 0, 0]);
    put(group, new CylinderGeometry(0.012, 0.012, 0.5, 6), dark, [0.12, -0.45, 0.1]);
    return group;
  }

  private rocketStage(): Group {
    const group = new Group();
    const { pale, dark, gold } = this.paints;
    put(group, new CylinderGeometry(0.3, 0.3, 1.3, 26), pale);
    put(group, new CylinderGeometry(0.306, 0.306, 0.16, 26), dark, [0, 0.35, 0]);
    put(group, new CylinderGeometry(0.306, 0.306, 0.05, 26), gold, [0, -0.3, 0]);
    put(group, new CylinderGeometry(0.1, 0.24, 0.34, 22, 1, true), dark, [0, -0.8, 0]);
    put(group, new SphereGeometry(0.3, 24, 8, 0, 2 * Math.PI, 0, Math.PI / 2), pale, [0, 0.65, 0]).scale.y = 0.4;
    return group;
  }

  private piece(kind: HazardKind): Mesh {
    const { random, paints } = this;
    const one = Math.floor(random() * 4);
    if (kind === 'balloon') return new Mesh(this.scrap, this.skins[Math.floor(random() * 5)]);
    if (kind === 'satellite') return new Mesh(this.shard, [paints.panel, paints.gold, paints.pale, paints.dark][one]);
    if (kind === 'ice' || kind === 'comet') return new Mesh(this.blocks[one], paints.ice);
    return new Mesh(this.rocks[one], kind === 'meteor' ? paints.ember : paints.rock);
  }

  private showStrikes(seconds: number): void {
    this.strikes = this.strikes.filter((strike) => {
      const { color, sparks, pieces, cracks } = strike;
      const before = strike.age;
      strike.age += seconds;
      const left = 1 - strike.age / SPARK_SECONDS;
      for (const { position, velocity, width } of left > 0 ? sparks : []) {
        position.addScaledVector(velocity, seconds);
        velocity.multiplyScalar(Math.exp(-1.6 * seconds));
        this.glows.trail(position, position.clone().addScaledVector(velocity, -0.09), width, color, 1.2 * left);
      }
      for (const { mesh, velocity, size } of pieces) {
        mesh.visible = left > 0;
        mesh.position.addScaledVector(velocity, seconds);
        mesh.rotation.x += 7 * seconds * velocity.x + 3 * seconds;
        mesh.rotation.y += 5 * seconds;
        mesh.scale.setScalar(size * Math.min(1, Math.max(0, 3 * left)));
        if (left <= 0 && before <= SPARK_SECONDS) this.scene.remove(mesh);
      }
      if (cracks) (cracks.material as MeshBasicMaterial).opacity = 0.8 * Math.min(1, Math.max(0, (CRACK_SECONDS - strike.age) / (CRACK_SECONDS - MENDS_FROM)));
      if (strike.age < (cracks ? CRACK_SECONDS : GLOW_SECONDS)) return true;
      if (cracks) this.dropCracks(cracks);
      return false;
    });
  }

  private dropCracks(cracks: Mesh): void {
    this.glass.remove(cracks);
    cracks.geometry.dispose();
    (cracks.material as Material).dispose();
  }

  private showVisit(visit: Visit | null, fovY: number, aspect: number): void {
    if (!visit) {
      for (const { group } of this.saucers) {
        this.scene.remove(group);
        group.traverse((part) => {
          if (!(part instanceof Mesh)) return;
          (part.geometry as BufferGeometry).dispose();
          (part.material as Material).dispose();
        });
      }
      this.saucers = [];
      return;
    }
    if (this.saucers.length === 0) {
      this.saucers = Array.from({ length: visit.crew }, (_, i) => buildSaucer((visit.look + i / 3) % 1));
      for (const { group } of this.saucers) this.scene.add(group);
    }
    const half = Math.tan(fovY / 2);
    this.saucers.forEach(({ group, arm, lamps }, i) => {
      // Those that come along stay a little behind, on both sides.
      const { x, y, far, lean } = placeOfVisit(visit, 0.35 * i);
      const [aside, above, size] = i === 0 ? [0, 0, 1] : [i === 1 ? -0.42 : 0.42, 0.3 - 0.12 * i, 0.5];
      const away = HOVER * far;
      group.position.set((x + aside) * half * aspect * away, (y + above) * half * away, -away);
      group.scale.setScalar(0.44 * size * HOVER * half * Math.min(1, aspect));
      group.rotation.set(0.3 + 0.05 * Math.sin(1.7 * this.time + i), 0.25 * Math.sin(0.8 * this.time + 2 * i), -lean);
      arm.rotation.z = -0.5 + 0.55 * Math.sin(6 * this.time + i);
      lamps.forEach((lamp, at) => (lamp.material as MeshBasicMaterial).color.setHSL((visit.look + 0.1 * i + 0.35) % 1, 0.9, 0.5 + 0.22 * Math.sin(3 * this.time - at)));
      const under = group.position.clone().addScaledVector(new Vector3(0, -1, 0).applyQuaternion(group.quaternion), 0.2 * group.scale.x);
      this.glows.round(under, 1.1 * group.scale.x, '#6dffb0', 0.32);
    });
  }
}
/** How far away aliens stop to look, where a second at full speed is 1. */
const HOVER = 2.2;

/** Tails and round lights that always face the camera, in one go. */
class Glows {
  readonly mesh: Mesh;
  private readonly geometry = new InstancedBufferGeometry();
  private readonly parts: InstancedBufferAttribute[];
  private readonly most: number;
  private count = 0;
  private readonly paint = new Color();

  constructor(most: number) {
    this.most = most;
    const quad = new PlaneGeometry(1, 1);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.getAttribute('position'));
    this.parts = ['head', 'tail', 'tint'].map((name) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(4 * most), 4);
      this.geometry.setAttribute(name, attribute);
      return attribute;
    });
    const material = new ShaderMaterial({
      ...LIGHT_ON_TOP,
      vertexShader: /* glsl */ `
        attribute vec4 head, tail, tint;
        varying vec2 at;
        varying vec3 light;
        varying float ball;
        void main() {
          // The camera is at the origin, so the view and the world are the same.
          ball = tail.w;
          light = tint.rgb * tint.a;
          float along = position.x + 0.5;
          vec3 side = normalize(cross(tail.xyz - head.xyz, head.xyz) + vec3(1e-7, 0.0, 0.0));
          vec3 there = ball > 0.5
            ? head.xyz + vec3(position.xy * 2.0 * head.w, 0.0)
            : mix(head.xyz, tail.xyz, along) + side * position.y * 2.0 * head.w * (1.0 - 0.75 * along);
          at = ball > 0.5 ? position.xy * 2.0 : vec2(along, position.y * 2.0);
          gl_Position = projectionMatrix * vec4(there, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 at;
        varying vec3 light;
        varying float ball;
        void main() {
          float away = length(at);
          float across = 1.0 - at.y * at.y;
          float strength = ball > 0.5 ? exp(-4.5 * away * away) * smoothstep(1.0, 0.7, away) : pow(1.0 - at.x, 1.7) * across * across;
          vec3 color = light * strength;
          gl_FragColor = vec4(color, 0.6 * max(color.r, max(color.g, color.b)));
        }`,
    });
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  begin(): void {
    this.count = 0;
  }

  trail(head: Vector3, tail: Vector3, width: number, color: string | Color, strength: number): void {
    this.add(head, tail, width, color, strength, 0);
  }

  round(at: Vector3, radius: number, color: string | Color, strength: number): void {
    this.add(at, at, radius, color, strength, 1);
  }

  end(): void {
    this.geometry.instanceCount = this.count;
    for (const part of this.parts) part.needsUpdate = true;
  }

  private add(head: Vector3, tail: Vector3, width: number, color: string | Color, strength: number, ball: number): void {
    if (this.count === this.most) return;
    const [heads, tails, tints] = this.parts as [InstancedBufferAttribute, InstancedBufferAttribute, InstancedBufferAttribute];
    const { r, g, b } = this.paint.set(color);
    heads.setXYZW(this.count, head.x, head.y, head.z, width);
    tails.setXYZW(this.count, tail.x, tail.y, tail.z, ball);
    tints.setXYZW(this.count, r, g, b, strength);
    this.count++;
  }
}

/** Colours come multiplied by how much they hide, which lets light be added on top of the page. */
const LIGHT_ON_TOP = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

/** What a hit makes glow: the edges of the window, and the place itself. It swells and fades once, and never flickers. */
function buildGlow(): Mesh {
  const material = new ShaderMaterial({
    ...LIGHT_ON_TOP,
    depthTest: false,
    uniforms: { pulse: { value: 0 }, at: { value: new Vector2() }, color: { value: new Color() }, size: { value: new Vector2(1, 1) } },
    vertexShader: /* glsl */ `
      varying vec2 place;
      void main() {
        place = position.xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float pulse;
      uniform vec2 at, size;
      uniform vec3 color;
      varying vec2 place;
      void main() {
        float edge = smoothstep(0.5, 1.45, length(place));
        float away = length((place - at) * size);
        float near = exp(-away * away / 0.09) * pulse;
        vec3 light = mix(color, vec3(1.0, 0.24, 0.12), 0.6) * edge * 0.62 * pulse + color * near * 0.85;
        gl_FragColor = vec4(light, min(1.0, 0.4 * edge * pulse + 0.55 * near));
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  return mesh;
}

/** Cracks in the glass around a place: jagged rays, joined here and there. */
function crack(at: Vector2, aspect: number, reach: number, random: () => number): BufferGeometry {
  const corners: number[] = [];
  const line = (from: Vector2, to: Vector2, start: number, end: number) => {
    const aside = new Vector2(from.y - to.y, to.x - from.x).normalize();
    const [a, b] = [from.clone().addScaledVector(aside, start), from.clone().addScaledVector(aside, -start)];
    const [c, d] = [to.clone().addScaledVector(aside, end), to.clone().addScaledVector(aside, -end)];
    for (const { x, y } of [a, b, c, c, b, d]) corners.push(x, y, 0);
  };
  const middle = aspect > 1 ? new Vector2(at.x * aspect, at.y) : new Vector2(at.x, at.y / aspect);
  const [rays, steps] = [12, 6];
  const paths = Array.from({ length: rays }, (_, i) => {
    let angle = ((i + 0.6 * random()) / rays) * 2 * Math.PI;
    const length = reach * (0.35 + 0.65 * random());
    let place = middle.clone();
    return [place, ...Array.from({ length: steps }, (_, step) => {
      angle += 0.5 * (random() - 0.5);
      place = place.clone().add(new Vector2(Math.cos(angle), Math.sin(angle)).multiplyScalar((length * (step + 1.5)) / 25));
      return place;
    })];
  });
  paths.forEach((path, i) => {
    for (let step = 0; step < steps; step++) line(path[step]!, path[step + 1]!, 0.0055 * (1 - step / steps) + 0.0008, 0.0055 * (1 - (step + 1) / steps) + 0.0004);
    const next = paths[(i + 1) % rays]!;
    for (const step of [1, 2, 3, 4]) if (random() < 0.62 - 0.08 * step) line(path[step]!, next[step]!, 0.002, 0.0012);
  });
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
}

/** A lump, darker in its hollows. `detail` makes it smoother, and `rough` more uneven. */
function rock(seed: number, detail: number, rough: number): BufferGeometry {
  const random = seededRandom(seed);
  const ways = Array.from({ length: 9 }, () => ({ way: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), phase: 6 * random(), fine: 1.5 + 4.5 * random() }));
  // Finer bumps, each half as high as they are wide.
  for (let i = 0; i < 14; i++) ways.push({ way: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), phase: 6 * random(), fine: 6 + 13 * random() });
  const craters = Array.from({ length: 11 }, () => ({ way: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), size: 0.14 + 0.36 * random() ** 1.6 }));
  const lump = new IcosahedronGeometry(1, detail);
  lump.deleteAttribute('uv');
  lump.deleteAttribute('normal');
  const geometry = mergeVertices(lump, 1e-4);
  const places = geometry.getAttribute('position');
  const shades = new Float32Array(3 * places.count);
  const stretch = new Vector3(1, 0.68 + 0.25 * random(), 0.78 + 0.2 * random());
  const place = new Vector3();
  for (let i = 0; i < places.count; i++) {
    place.fromBufferAttribute(places, i).normalize();
    let height = 0;
    for (const { way, phase, fine } of ways) height += Math.sin(fine * place.dot(way) + phase) / fine;
    height = 1 + rough * 0.42 * height;
    let shade = 0.82 + 0.16 * Math.sin(7 * height);
    for (const { way, size } of craters) {
      const near = place.angleTo(way) / size;
      if (near < 1.25) height += near < 1 ? -0.8 * size * (1 - near * near) * rough : 0.2 * size * rough * (1 - (near - 1) / 0.25);
      if (near < 1) shade *= 0.6 + 0.4 * near;
    }
    place.multiply(stretch).multiplyScalar(height);
    places.setXYZ(i, place.x, place.y, place.z);
    shades.set([shade, shade * 0.97, shade * 0.93], 3 * i);
  }
  geometry.setAttribute('color', new BufferAttribute(shades, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const axisOf = (look: number): Vector3 => new Vector3(Math.sin(40 * look), Math.cos(23 * look), Math.sin(61 * look + 1)).normalize();

function put<T extends Material>(parent: Object3D, geometry: BufferGeometry, material: T, [x, y, z]: readonly [number, number, number] = [0, 0, 0], [a, b, c]: readonly [number, number, number] = [0, 0, 0]): Mesh<BufferGeometry, T> {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(a, b, c);
  parent.add(mesh);
  return mesh;
}

interface Saucer {
  group: Group;
  arm: Group;
  lamps: Mesh[];
}

/** A flying saucer, 1 from its middle to its rim, with somebody in it who waves. */
function buildSaucer(look: number): Saucer {
  const group = new Group();
  const tone = (hue: number, saturation: number, light: number) => `#${new Color().setHSL(hue % 1, saturation, light).getHexString()}`;
  const hull = matt(tone(look, 0.28, 0.6), 0.26, 0.75);
  const belly = matt(tone(look, 0.35, 0.34), 0.4, 0.7);
  const skin = matt(tone(0.27 + 0.12 * look, 0.62, 0.52), 0.5, 0, { emissive: '#1c4a22', emissiveIntensity: 0.9 });
  const eyes = matt('#07090c', 0.08);
  const outline = [[0, 0.2], [0.44, 0.19], [0.6, 0.13], [0.86, 0.05], [1, 0]].map(([x, y]) => new Vector2(x, y));
  put(group, new LatheGeometry(outline.reverse(), 56), hull);
  put(group, new LatheGeometry([[0, -0.24], [0.34, -0.22], [0.42, -0.15], [0.8, -0.07], [1, 0]].map(([x, y]) => new Vector2(x, y)), 56), belly);
  put(group, new TorusGeometry(0.45, 0.028, 10, 56), belly, [0, 0.19, 0], [Math.PI / 2, 0, 0]);
  const lamps = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * 2 * Math.PI;
    return put(group, new SphereGeometry(0.042, 12, 8), new MeshBasicMaterial({ toneMapped: false }), [0.8 * Math.cos(angle), 0.075, 0.8 * Math.sin(angle)]);
  });

  const alien = new Group();
  alien.position.y = 0.2;
  group.add(alien);
  put(alien, new CapsuleGeometry(0.075, 0.1, 6, 16), skin, [0, 0.06, 0]);
  const head = put(alien, new SphereGeometry(0.15, 26, 20), skin, [0, 0.25, 0]);
  head.scale.set(1.05, 1, 0.92);
  for (const side of [-1, 1]) {
    const eye = put(alien, new SphereGeometry(0.052, 18, 12), eyes, [side * 0.062, 0.26, 0.112], [0, side * 0.35, side * -0.45]);
    eye.scale.set(0.8, 1.25, 0.5);
    put(alien, new CylinderGeometry(0.007, 0.007, 0.1, 6), skin, [side * 0.05, 0.41, 0], [0, 0, side * -0.35]);
    put(alien, new SphereGeometry(0.02, 10, 8), skin, [side * 0.068, 0.462, 0]);
  }
  put(alien, new TorusGeometry(0.036, 0.007, 6, 16, Math.PI), eyes, [0, 0.185, 0.128], [0.25, 0, Math.PI]);
  const arm = new Group();
  arm.position.set(0.07, 0.1, 0.05);
  alien.add(arm);
  put(arm, new CapsuleGeometry(0.02, 0.15, 4, 10), skin, [0.06, 0.09, 0], [0, 0, -0.55]);
  put(arm, new SphereGeometry(0.036, 12, 8), skin, [0.12, 0.18, 0]);

  const dome = matt('#c9fff0', 0.05, 0, { transparent: true, opacity: 0.2, depthWrite: false });
  put(group, new SphereGeometry(0.43, 36, 18, 0, 2 * Math.PI, 0, Math.PI / 2), dome, [0, 0.19, 0]).scale.y = 1.2;
  return { group, arm, lamps };
}
