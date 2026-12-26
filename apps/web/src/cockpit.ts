import {
  ACESFilmicToneMapping,
  BackSide,
  BoxGeometry,
  Color,
  CustomBlending,
  DirectionalLight,
  ExtrudeGeometry,
  FramebufferTexture,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PCFShadowMap,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { HazardKind, Hit } from './hazards';
import { Obstacles, type Outside } from './obstacles';
import { FRAME_ENDS, frameInset } from './radar';
import { add, buildDashboard, join, makeMaterials, ROOM, TILT, type Dashboard, type Materials } from './dashboard';
import { Panelling } from './panelling';
import { LIGHT_ON_TOP } from './glows';

/** Part of the page, in pixels from its top left. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where the page has its controls. The ship is built around them. */
export interface CockpitLayout {
  width: number;
  height: number;
  /** Heights of what is above the window, and of the dashboard below it. */
  canopy: number;
  dash: number;
  /** Null while there is nothing to steer. */
  helm: Box | null;
  speed: Box | null;
  radar: Box | null;
  /** Raised parts that hold some of the controls together. */
  plates: Box[];
  /** Glass with numbers behind it. */
  screens: Box[];
  keys: { box: Box; main: boolean }[];
}

export interface CockpitState {
  /** The stick, from -1 to 1 both ways, and the lever, from 0 to 1. */
  right: number;
  up: number;
  speed: number;
  /** From 0 to 1, how much the stars streak past, and how far along the leap is. */
  rush: number;
  share: number;
  /** Which way the Sun, or whatever else shines here, is along the camera's axes. */
  sun: Vector3 | null;
  /** What comes past the window, whether any of that has moved, and what has just hit the ship. */
  outside: Pick<Outside, 'things' | 'visit' | 'sun' | 'planet' | 'air' | 'fovY'>;
  passing: boolean;
  hit: Hit | null;
  /** Since the last picture. */
  seconds: number;
}

/** Everything is measured in pixels of the page, seen from at least this many away, and from further on a wide page, so that its ends do not look slanted. */
const NEAREST = 1000;
const FAR_FOR_WIDTH = 1.9;
/** How deep the frame of the window is. */
const DEPTH = 40;
const STREAKS = 1700;
/** One for flying and one for leaping, so that going from one to the other does not take any building. */
const KEPT = 2;
/** The light when nothing shines in, from the front left. */
const CABIN_LIGHT = new Vector3(-0.45, 0.75, -0.5).normalize();
const STARLIGHT = new Color('#ffe3c0');
const RUSHLIGHT = new Color('#8fc8ff');
const LAMP = new Color('#ffd7a0').multiplyScalar(1.2);
const ALARM = new Color('#ff3526').multiplyScalar(1.5);
const ALARMLIGHT = new Color('#ff2a18');

/** All of the ship that is built to fit around the controls. */
interface Fitting {
  frame: Group;
  desk: Group;
  dashboard: Dashboard;
}

/** The inside of a spaceship, as large as the page and see-through where its window is. */
export class Cockpit {
  private readonly gl: WebGLRenderer;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly frame = new Scene();
  private readonly desk = new Scene();
  private readonly lights: DirectionalLight[];
  private readonly camera = new PerspectiveCamera();
  private readonly tunnel: { scene: Scene; camera: OrthographicCamera; backdrop: ShaderMaterial; streaks: ShaderMaterial };
  private readonly panelling: Panelling;
  private readonly materials: Materials;
  private readonly obstacles: Obstacles;
  private layout: CockpitLayout | null = null;
  /** What has been built around the controls lately, the newest at the end. */
  private readonly fittings = new Map<string, Fitting>();
  private fitting: Fitting | null = null;
  private readonly light = CABIN_LIGHT.clone();
  private time = 0;
  private far = NEAREST;
  /** What was drawn last, to leave it alone while nothing changes. */
  private drawn = '';
  /** How the ship stood when its shadows were drawn. */
  private posed = '';
  /** A picture of the ship as it stands, which is all that has to be drawn of it while only things outside move. */
  private readonly photo = new Photo();

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    const { gl } = this;
    gl.setClearColor(0x000000, 0);
    gl.autoClear = false;
    gl.toneMapping = ACESFilmicToneMapping;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    // Only drawn again when something about the ship has moved.
    gl.shadowMap.autoUpdate = false;
    // Something to reflect, or metal would look black.
    const room = new PMREMGenerator(gl);
    const reflected = room.fromScene(buildCabin(), 0.02).texture;
    room.dispose();
    this.lights = [this.frame, this.desk].map((scene) => {
      scene.environment = reflected;
      scene.environmentIntensity = 0.8;
      const light = new DirectionalLight(STARLIGHT, 2.4);
      scene.add(light, light.target);
      return light;
    });
    this.panelling = new Panelling(gl);
    this.materials = makeMaterials(this.panelling);
    this.tunnel = buildTunnel();
    this.obstacles = new Obstacles(gl);
  }

  /** Builds the ship around the controls on the page. */
  build(layout: CockpitLayout): void {
    this.layout = layout;
    this.drawn = this.posed = '';
    this.photo.taken = false;
    const { width, height } = layout;
    this.far = Math.max(NEAREST, FAR_FOR_WIDTH * width);
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.gl.setSize(width, height, false);
    this.fit(layout);
    const shadow = this.lights[1]!.shadow;
    this.lights[1]!.castShadow = true;
    shadow.mapSize.set(1024, 1024);
    shadow.radius = 4;
    shadow.normalBias = 1;
    const reach = Math.max(width, 2 * layout.dash) / 2 + 40;
    Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 4 * reach });
    shadow.camera.updateProjectionMatrix();
    for (const light of this.lights) light.userData.reach = 2 * reach;
  }

  /** Puts the ship for this layout in place of the last one. */
  private fit(layout: CockpitLayout): void {
    const { fittings } = this;
    const sharpness = this.gl.getPixelRatio();
    const key = JSON.stringify([layout, sharpness]);
    let fitting = fittings.get(key);
    if (!fitting) {
      const [frame, desk] = [new Group(), new Group()];
      this.buildFrame(frame, layout);
      desk.rotation.x = -TILT;
      fitting = { frame, desk, dashboard: buildDashboard(desk, layout, this.far, this.materials, this.panelling, sharpness) };
    }
    if (this.fitting) {
      this.frame.remove(this.fitting.frame);
      this.desk.remove(this.fitting.desk);
    }
    this.fitting = fitting;
    this.frame.add(fitting.frame);
    this.desk.add(fitting.desk);
    this.panelling.show(fitting.dashboard.surface);
    fittings.delete(key);
    fittings.set(key, fitting);
    for (const [old, { frame, desk, dashboard }] of fittings) {
      if (fittings.size <= KEPT) break;
      fittings.delete(old);
      for (const group of [frame, desk]) {
        group.traverse((part) => {
          if (part instanceof Mesh) (part.geometry as BufferGeometry).dispose();
        });
      }
      dashboard.surface.relief.dispose();
      dashboard.surface.print.dispose();
    }
  }

  /** Prepares a little more of what comes past the window. Returns whether `kind` can be shown yet. */
  prepare(kind: HazardKind | null): boolean {
    return this.obstacles.prepare(kind);
  }

  /** Whether aliens can be shown yet. */
  get expecting(): boolean {
    return this.obstacles.expecting;
  }

  /** Undoes what hits have done to the ship. */
  mend(): void {
    this.obstacles.mend();
    this.drawn = '';
  }

  /** Draws the ship, and what is outside, if anything about them has changed. */
  update(state: CockpitState): void {
    const { layout, gl, tunnel, obstacles } = this;
    if (!layout) return;
    const { rush, share, sun, seconds, outside, passing, hit } = state;
    // What shines from behind or below does not get in.
    const aim = sun && sun.z < 0.25 && sun.y > -0.6 ? sun : CABIN_LIGHT;
    if (this.light.angleTo(aim) > 0.01) this.light.lerp(aim, 1 - Math.exp(-5 * seconds)).normalize();
    const key = [state.right, state.up, state.speed, this.light.x, this.light.y, this.light.z].map((value) => value.toFixed(2)).join();
    const { width, height, dash, canopy } = layout;
    const glass = height - dash - canopy;
    const view = { ...outside, aspect: width / glass, height: glass, seconds, calm: this.calm.matches };
    if (hit) obstacles.strike(hit, view);
    const lively = passing || obstacles.lively;
    if (rush === 0 && !lively && key === this.drawn) return;
    const { alarm } = obstacles;
    // Worth a picture once it has stood still for two of them.
    const still = lively && rush === 0 && alarm === 0 && key === this.posed;
    gl.shadowMap.needsUpdate = key !== this.posed;
    this.posed = key;
    // Drawn once more when all has gone quiet, without what was there.
    this.drawn = rush === 0 && !lively ? key : '';
    this.materials.lamp.color.copy(LAMP).lerp(ALARM, alarm);
    this.panelling.lampLight.value.copy(this.materials.lamp.color).multiplyScalar(0.8);

    const { stick, lever } = this.fitting!.dashboard;
    stick?.rotation.set(-0.42 * state.up, 0.42 * state.right, 0);
    if (lever) {
      const { group, from, to, marks } = lever;
      group.position.y = from + (to - from) * state.speed;
      marks.forEach((mark, i) => (mark.material = state.speed * marks.length > i + 0.01 ? this.materials.lit : this.materials.unlit));
    }
    for (const light of this.lights) {
      light.position.copy(this.light).lerp(new Vector3(0, 0.55, -0.83), rush).normalize().multiplyScalar(light.userData.reach as number);
      light.color.copy(STARLIGHT).lerp(RUSHLIGHT, rush).lerp(ALARMLIGHT, 0.6 * alarm);
      light.intensity = 2.4 + 0.8 * rush;
    }

    if (!still) this.photo.taken = false;
    else if (!this.photo.taken) {
      gl.clear();
      this.drawShip(layout);
      this.photo.take(gl);
    }
    gl.clear();
    if (outside.things.length > 0 || outside.visit || obstacles.lively) {
      gl.setViewport(0, dash, width, height - dash - canopy);
      obstacles.draw(view);
      gl.clearDepth();
    }
    gl.setViewport(0, dash, width, height - dash);
    if (rush > 0) {
      if (!this.calm.matches) this.time += seconds;
      // Wide windows need more of them at the sides, and fewer above and below.
      const unit = Math.sqrt(width * (height - dash)) / 2;
      for (const { uniforms } of [tunnel.backdrop, tunnel.streaks]) {
        uniforms.time!.value = this.time;
        uniforms.rush!.value = rush;
        uniforms.share!.value = share;
        uniforms.size!.value.set(width / 2 / unit, (height - dash) / 2 / unit);
        // Straight ahead is in the middle of what shows between the canopy and the dashboard.
        uniforms.middle!.value.set(0, -layout.canopy / (height - dash));
      }
      tunnel.streaks.visible = !this.calm.matches;
      gl.render(tunnel.scene, tunnel.camera);
      gl.clearDepth();
    }
    if (still) {
      gl.setViewport(0, 0, width, height);
      this.photo.show(gl);
    } else this.drawShip(layout);
  }

  private drawShip({ width, height, dash }: CockpitLayout): void {
    const { gl } = this;
    gl.setViewport(0, dash, width, height - dash);
    this.look(width, height - dash);
    gl.render(this.frame, this.camera);
    gl.clearDepth();
    gl.setViewport(0, 0, width, dash + ROOM);
    this.look(width, dash + ROOM);
    gl.render(this.desk, this.camera);
  }

  private look(width: number, height: number): void {
    const { camera, far } = this;
    camera.fov = (2 * Math.atan(height / 2 / far) * 180) / Math.PI;
    camera.aspect = width / height;
    camera.near = far / 3;
    camera.far = 3 * far;
    camera.position.set(0, 0, far);
    camera.updateProjectionMatrix();
  }

  /** What goes round the window. It leans outwards at the bottom, so that it hides little. */
  private buildFrame(parts: Group, { width, height, canopy, dash }: CockpitLayout): void {
    const { wall: sheet, rubber, steel, lamp } = this.materials;
    const [halfWidth, half] = [width / 2, (height - dash) / 2];
    const top = half - canopy;
    const corner = frameInset(width, 0);
    const lower = half - FRAME_ENDS * (height - dash);
    const round = Math.min(30, corner * 0.6);
    const outside = halfWidth + 8;
    const [inner, slope] = [halfWidth - corner, corner + 8];
    const step = round / Math.hypot(slope, top - lower);
    const outline = (path: Path) => {
      path.moveTo(-outside, -half - 200);
      path.lineTo(outside, -half - 200);
      path.lineTo(outside, lower);
      path.lineTo(inner + slope * step, top - (top - lower) * step);
      path.quadraticCurveTo(inner, top, inner - round, top);
      path.lineTo(-inner + round, top);
      path.quadraticCurveTo(-inner, top, -inner - slope * step, top - (top - lower) * step);
      path.lineTo(-outside, lower);
      path.closePath();
      return path;
    };
    const far = [2 * width, 2 * height] as const;
    const wall = new Shape([new Vector2(-far[0], -far[1]), new Vector2(far[0], -far[1]), new Vector2(far[0], far[1]), new Vector2(-far[0], far[1])]);
    wall.holes.push(outline(new Path()));
    add(parts, new ExtrudeGeometry(wall, { depth: DEPTH, bevelSize: 4, bevelThickness: 5, bevelSegments: 4, curveSegments: 18 }), sheet, [0, 0, -DEPTH - 5]);
    // A seal along the edge: the same outline again, a little larger, with itself cut out.
    const seal = new Shape(outline(new Path()).getPoints(18).map(({ x, y }) => new Vector2(x * (1 + 9 / halfWidth), y + (y > lower ? 7 : 0))));
    seal.holes.push(outline(new Path()));
    add(parts, new ExtrudeGeometry(seal, { depth: 3, bevelSize: 1.5, bevelThickness: 2, bevelSegments: 3, curveSegments: 18 }), rubber, [0, 0, 1]);
    add(parts, new RoundedBoxGeometry(Math.min(260, inner * 1.1), 3, 4, 2, 1.4), lamp, [0, top + 5, 6]);
    for (const side of [-1, 1]) {
      for (let i = 1; i < 5; i++) {
        const [x, y] = [inner + slope * (i / 5) + 17, top - (top - lower) * (i / 5)];
        add(parts, new SphereGeometry(2.8, 14, 6, 0, 2 * Math.PI, 0, 1.2), steel, [side * x, y, -1], [Math.PI / 2, 0, 0]);
      }
    }
    join(parts, []);
  }
}

/** What the metal of the ship reflects: a dark cabin with a few long lamps, and a cool light from the window. */
function buildCabin(): Scene {
  const cabin = new Scene();
  const place = (size: readonly [number, number, number], at: readonly [number, number, number], color: string, strength: number) => {
    const part = new Mesh(new BoxGeometry(...size), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), side: BackSide }));
    part.position.set(...at);
    cabin.add(part);
  };
  place([20, 14, 20], [0, 0, 0], '#7d8894', 0.62);
  // Seen from inside the room, these are only faces that shine.
  for (const [size, at, color, strength] of [
    [[9, 0.2, 0.8], [0, 6, -3], '#fff0dd', 20],
    [[9, 0.2, 0.6], [0, 6, 6], '#ffe9cf', 12],
    [[13, 4.6, 0.2], [0, 2.6, -9.6], '#a9c6e8', 3],
    [[0.2, 0.7, 11], [-9.4, 2.4, 0], '#ffd9b0', 9],
    [[0.2, 0.7, 11], [9.4, 2.4, 0], '#bfe2ff', 7],
    [[20, 0.2, 20], [0, -6.8, 0], '#2c3138', 0.7],
  ] as const) place(size, at, color, strength);
  return cabin;
}

/** What has been drawn on the page, kept to be shown again as it is. */
class Photo {
  taken = false;
  private texture: FramebufferTexture | null = null;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly material = new ShaderMaterial({
    ...LIGHT_ON_TOP,
    depthTest: false,
    uniforms: { photo: { value: null } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D photo; varying vec2 at; void main() { gl_FragColor = texture2D(photo, at); }',
  });

  constructor() {
    const sheet = new Mesh(new PlaneGeometry(2, 2), this.material);
    sheet.frustumCulled = false;
    this.scene.add(sheet);
  }

  take(gl: WebGLRenderer): void {
    const { x: width, y: height } = gl.getDrawingBufferSize(new Vector2());
    const image = this.texture?.image as { width: number; height: number } | undefined;
    if (image?.width !== width || image.height !== height) {
      this.texture?.dispose();
      this.texture = new FramebufferTexture(width, height);
      this.material.uniforms.photo!.value = this.texture;
    }
    gl.copyFramebufferToTexture(this.texture!);
    this.taken = true;
  }

  show(gl: WebGLRenderer): void {
    gl.render(this.scene, this.camera);
  }
}

/** Stars that streak past on all sides, with a hole in the middle through which one sees where the ship is going. */
function buildTunnel(): { scene: Scene; camera: OrthographicCamera; backdrop: ShaderMaterial; streaks: ShaderMaterial } {
  const uniforms = () => ({ time: { value: 0 }, rush: { value: 0 }, share: { value: 0 }, size: { value: new Vector2(1, 1) }, middle: { value: new Vector2() } });
  // Colours come multiplied by how much they hide, which lets light be added on top of the page.
  const blending = { transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;
  const backdrop = new ShaderMaterial({
    ...blending,
    uniforms: uniforms(),
    vertexShader: /* glsl */ `
      uniform vec2 size, middle;
      varying vec2 at;
      void main() {
        at = (position.xy - middle) * size;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float rush, share;
      varying vec2 at;
      void main() {
        float away = length(at);
        float hole = 0.14 + 0.7 * share * share * share;
        float dark = rush * 0.96 * smoothstep(hole, hole + 0.3, away);
        // It glows around where the ship is going, but not in front of it once that is more than a dot.
        float clear = mix(1.0, smoothstep(0.5 * hole, 1.3 * hole, away), smoothstep(0.45, 0.8, share));
        float halo = rush * clear * exp(-away * away / 0.1);
        float haze = rush * clear * exp(-away * away / 0.7);
        gl_FragColor = vec4(vec3(0.3, 0.56, 1.0) * halo + vec3(0.05, 0.13, 0.36) * haze + vec3(0.004, 0.008, 0.02) * dark, max(dark, 0.35 * halo));
      }`,
  });
  const streaks = new ShaderMaterial({
    ...blending,
    uniforms: uniforms(),
    vertexShader: /* glsl */ `
      attribute vec4 star;
      uniform float time, rush;
      uniform vec2 size, middle;
      varying vec3 tint;
      varying vec2 along;
      const float FAR = 14.0;
      void main() {
        // Each comes towards us along a line of its own, over and over.
        float near = FAR * (1.0 - fract(star.z + time * 0.42));
        float far = near + 0.4 + 5.0 * rush;
        vec2 way = vec2(cos(star.x), sin(star.x));
        float depth = max(0.35, mix(far, near, position.x));
        vec2 at = way * star.y / depth + vec2(-way.y, way.x) * position.y * (0.006 + 0.008 * star.w) * min(2.4, 1.4 / depth + 0.35);
        along = vec2(position.x, position.y * 2.0);
        tint = star.w < 0.7 ? mix(vec3(0.6, 0.74, 1.0), vec3(1.0), star.w / 0.7) : star.w < 0.88 ? vec3(0.76, 0.72, 1.0) : vec3(1.0, 0.86, 0.76);
        // They come out of the distance, rather than popping up.
        tint *= smoothstep(FAR, FAR * 0.72, near) * smoothstep(0.1, 0.34, length(at)) * rush;
        gl_Position = vec4(at / size + middle, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 tint;
      varying vec2 along;
      void main() {
        vec3 light = tint * smoothstep(0.0, 0.7, along.x) * (1.0 - smoothstep(0.93, 1.0, along.x)) * (1.0 - along.y * along.y);
        gl_FragColor = vec4(light, max(light.r, max(light.g, light.b)));
      }`,
  });
  const quads = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(1, 1).translate(0.5, 0, 0);
  quads.index = quad.index;
  quads.setAttribute('position', quad.getAttribute('position'));
  const random = Array.from({ length: STREAKS }, () => [2 * Math.PI * Math.random(), 0.35 + 2.6 * Math.random() ** 0.8, Math.random(), Math.random()]);
  quads.setAttribute('star', new InstancedBufferAttribute(new Float32Array(random.flat()), 4));
  quads.instanceCount = STREAKS;
  const scene = new Scene();
  for (const [geometry, material] of [[new PlaneGeometry(2, 2), backdrop], [quads, streaks]] as const) {
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  return { scene, camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1), backdrop, streaks };
}
