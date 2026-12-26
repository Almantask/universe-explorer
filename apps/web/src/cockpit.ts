import {
  ACESFilmicToneMapping,
  BoxGeometry,
  BufferAttribute,
  CapsuleGeometry,
  Color,
  CustomBlending,
  CylinderGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  FramebufferTexture,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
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
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { HazardKind, Hit } from './hazards';
import { Obstacles, type Outside } from './obstacles';
import { FLATTENED, FRAME_ENDS, frameInset } from './radar';
import { Darkroom, WORN } from './surfaces';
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
/** How far the dashboard is turned away from whoever looks at it, in radians. */
const TILT = Math.acos(FLATTENED);
/** How far the stick may stand out above the dashboard. */
const ROOM = 70;
/** How deep the frame of the window is. */
const DEPTH = 40;
const STREAKS = 1700;
/** The light when nothing shines in, from the front left. */
const CABIN_LIGHT = new Vector3(-0.45, 0.75, -0.5).normalize();
const STARLIGHT = new Color('#ffe3c0');
const RUSHLIGHT = new Color('#8fc8ff');
const LAMP = new Color('#ffd7a0').multiplyScalar(1.2);
const ALARM = new Color('#ff3526').multiplyScalar(1.5);

const ALARMLIGHT = new Color('#ff2a18');
/** How many pixels of the page one piece of the worn pattern covers. */
const PATTERN = 230;

const metal = (color: string, roughness: number, metalness: number, bump: number) => new MeshStandardMaterial({ color, roughness, metalness, bumpScale: bump });
const glowing = (color: string, strength = 1) => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), toneMapped: false });

/** The inside of a spaceship, as large as the page and see-through where its window is. */
export class Cockpit {
  private readonly gl: WebGLRenderer;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly frame = new Scene();
  private readonly desk = new Scene();
  private readonly frameParts = new Group();
  private readonly deskParts = new Group();
  private readonly lights: DirectionalLight[];
  private readonly camera = new PerspectiveCamera();
  private readonly tunnel: { scene: Scene; camera: OrthographicCamera; backdrop: ShaderMaterial; streaks: ShaderMaterial };
  private readonly materials = {
    dark: metal('#2b3036', 0.92, 0.3, 0),
    plate: metal('#454c54', 0.8, 0.45, 0.12),
    pale: metal('#a9afb5', 0.5, 0.9, 0),
    rubber: metal('#121315', 1, 0, 0.5),
    orange: metal('#c9601f', 0.72, 0.1, 0.12),
    sill: metal('#4a4842', 1, 0.1, 0),
    lamp: glowing('#ffd7a0', 1.2),
    lit: glowing('#7fd4ff', 1.1),
    unlit: glowing('#3d7896'),
  };
  private readonly obstacles: Obstacles;
  private layout: CockpitLayout | null = null;
  private stick: Group | null = null;
  private lever: { group: Group; from: number; to: number; marks: Mesh[] } | null = null;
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
    const reflected = room.fromScene(new RoomEnvironment(), 0.03).texture;
    room.dispose();
    this.lights = [this.frame, this.desk].map((scene) => {
      scene.environment = reflected;
      scene.environmentIntensity = 0.42;
      const light = new DirectionalLight(STARLIGHT, 2.4);
      scene.add(light, light.target);
      return light;
    });
    this.frame.add(this.frameParts);
    this.desk.add(this.deskParts);
    this.deskParts.rotation.x = -TILT;
    // Everything has been in use for a long time: it is a little uneven, scratched and smudged.
    const worn = new Darkroom(gl).tile(WORN, 512);
    for (const material of Object.values(this.materials)) if (material instanceof MeshStandardMaterial) Object.assign(material, { map: worn, roughnessMap: worn, bumpMap: material.bumpScale > 0 ? worn : null });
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
    for (const group of [this.frameParts, this.deskParts]) {
      group.traverse((part) => {
        if (part instanceof Mesh) (part.geometry as BufferGeometry).dispose();
      });
      group.clear();
    }
    this.buildFrame(layout);
    this.buildDesk(layout);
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

    this.stick?.rotation.set(-0.42 * state.up, 0.42 * state.right, 0);
    if (this.lever) {
      const { group, from, to, marks } = this.lever;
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
  private buildFrame({ width, height, canopy, dash }: CockpitLayout): void {
    const { dark, rubber, lamp } = this.materials;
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
    add(this.frameParts, new ExtrudeGeometry(wall, { depth: DEPTH, bevelSize: 4, bevelThickness: 5, bevelSegments: 4, curveSegments: 18 }), dark, [0, 0, -DEPTH - 5]);
    // A seal along the edge: the same outline again, a little larger, with itself cut out.
    const seal = new Shape(outline(new Path()).getPoints(18).map(({ x, y }) => new Vector2(x * (1 + 9 / halfWidth), y + (y > lower ? 7 : 0))));
    seal.holes.push(outline(new Path()));
    add(this.frameParts, new ExtrudeGeometry(seal, { depth: 3, bevelSize: 1.5, bevelThickness: 2, bevelSegments: 3, curveSegments: 18 }), rubber, [0, 0, 1]);
    add(this.frameParts, new RoundedBoxGeometry(Math.min(260, inner * 1.1), 3, 4, 2, 1.4), lamp, [0, top + 5, 6]);
    for (const side of [-1, 1]) {
      for (let i = 1; i < 5; i++) {
        const [x, y] = [inner + slope * (i / 5) + 17, top - (top - lower) * (i / 5)];
        bolt(this.frameParts, 2.6, [side * x, y, 1], this.materials);
      }
    }
    join(this.frameParts, []);
  }

  /** The dashboard. On it, x goes right, y away from whoever sits there, and z up. */
  private buildDesk(layout: CockpitLayout): void {
    const { dark, plate, pale, rubber, orange, sill, lamp, unlit } = this.materials;
    const { width, height, dash } = layout;
    const parts = this.deskParts;
    const middle = height - (dash + ROOM) / 2;
    /** Where on the dashboard a place on the page is, and how much larger things have to be there. */
    const on = (x: number, y: number) => {
      const [right, up] = [x - width / 2, middle - y];
      const scale = 1 / (1 - (Math.tan(TILT) * up) / this.far);
      return { x: right * scale, y: up * scale * Math.cos(TILT) - (1 - scale) * this.far * Math.sin(TILT), scale };
    };
    const under = ({ x, y, width: across, height: down }: Box) => {
      const [far, near] = [on(x + across / 2, y), on(x + across / 2, y + down)];
      return { x: (far.x + near.x) / 2, y: (far.y + near.y) / 2, width: (across * (far.scale + near.scale)) / 2, depth: far.y - near.y };
    };
    const raised = (box: Box, thick: number, material: Material, round: number) => {
      const { x, y, width: across, depth } = under(box);
      return add(parts, new RoundedBoxGeometry(across, depth, thick, 4, Math.min(round, thick / 2.01)), material, [x, y, thick / 2 - 2]);
    };

    const edge = on(width / 2, height - dash).y;
    const profile = new Shape([[-900, 0], [edge - 6, 0], [edge - 3, 11], [edge + 2, 14], [edge + 10, 14], [edge + 14, 0], [edge + 14, -300], [-900, -300]].map(([y, z]) => new Vector2(y, z)));
    const hull = new ExtrudeGeometry(profile, { depth: 3 * width, bevelEnabled: false });
    // The profile was drawn from the side.
    hull.rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(-1.5 * width, 0, 0);
    add(parts, hull, dark);
    add(parts, new BoxGeometry(3 * width, 9, 1), sill, [0, edge + 6, 14.2]);
    add(parts, new BoxGeometry(3 * width, 2, 1.6), lamp, [0, edge - 5.5, 7], [0.4, 0, 0]);

    for (const box of layout.plates) {
      raised(box, 7, plate, 6);
      const { x, y, width: across, depth } = under(box);
      for (const [right, up] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        bolt(parts, 2.3, [x + right * (across / 2 - 8), y + up * (depth / 2 - 9), 4.6], this.materials);
      }
    }
    for (const { box, main } of layout.keys) {
      raised({ x: box.x - 3, y: box.y - 2, width: box.width + 6, height: box.height + 5 }, 9, rubber, 6);
      raised(box, 17, main ? orange : plate, 7);
    }

    if (layout.radar) {
      const { x, y, width: across } = layout.radar;
      const at = on(x + across / 2, y + layout.radar.height / 2);
      const radius = (across / 2) * at.scale;
      add(parts, new CylinderGeometry(radius + 2, radius + 5, 7, 72), rubber, [at.x, at.y, 6], [Math.PI / 2, 0, 0]);
      add(parts, new TorusGeometry(radius + 1.5, 3, 12, 90), pale, [at.x, at.y, 9]);
    }

    this.stick = null;
    if (layout.helm) {
      const { x, y, width: across, height: down } = layout.helm;
      const at = on(x + across / 2, y + down * 0.6);
      const size = Math.min(across / 118, down / 116);
      const base = new Group();
      base.position.set(at.x, at.y, 5);
      base.scale.setScalar(size);
      parts.add(base);
      add(base, new TorusGeometry(42, 3.4, 12, 70), pale);
      for (let i = 0; i < 5; i++) add(base, new TorusGeometry(35 - 5.8 * i, 5, 12, 56), rubber, [0, 0, 1 + 5 * i]);
      const stick = (this.stick = new Group());
      stick.position.z = 14;
      base.add(stick);
      const upright = [Math.PI / 2, 0, 0] as const;
      add(stick, new CylinderGeometry(5.4, 6, 40, 20), pale, [0, 0, 18], upright);
      add(stick, new CapsuleGeometry(14, 38, 10, 28), rubber, [0, 0, 58], upright);
      add(stick, new CylinderGeometry(14.8, 14.8, 4, 28), orange, [0, 0, 40], upright);
      add(stick, new SphereGeometry(6.6, 20, 14), orange, [0, 2, 89]);
    }

    this.lever = null;
    if (layout.speed) {
      const slot = under(layout.speed);
      const size = Math.min(1, slot.width / 92);
      const length = slot.depth - 34;
      const [from, to] = [slot.y - length / 2 + 26, slot.y + length / 2 - 2];
      const x = slot.x - 9 * size;
      add(parts, new RoundedBoxGeometry(20 * size, to - from + 26, 6, 3, 2.9), rubber, [x, (from + to) / 2, 4]);
      const marks = Array.from({ length: 9 }, (_, i) => add(parts, new BoxGeometry(14 * size, 3.4, 2), unlit, [x + 27 * size, from + ((to - from) * i) / 8, 6]));
      const group = new Group();
      group.position.set(x, from, 5);
      parts.add(group);
      add(group, new RoundedBoxGeometry(8 * size, 9 * size, 40, 3, 2.5), pale, [0, 0, 18]);
      add(group, new CapsuleGeometry(9 * size, 27 * size, 8, 24), orange, [0, 0, 40], [0, 0, Math.PI / 2]);
      this.lever = { group, from, to, marks };
    }
    join(parts, this.lever?.marks ?? []);
  }
}

/** A bolt with a hole for a six-sided key. */
function bolt(parent: Object3D, radius: number, [x, y, z]: readonly [number, number, number], { pale, rubber }: Record<'pale' | 'rubber', Material>): void {
  const upright = [Math.PI / 2, 0, 0] as const;
  add(parent, new CylinderGeometry(0.88 * radius, radius, 1.6, 18), pale, [x, y, z + 0.8], upright);
  add(parent, new CylinderGeometry(0.5 * radius, 0.5 * radius, 0.3, 6), rubber, [x, y, z + 1.6], upright);
}

/** Joins everything that never moves by itself into one mesh for each material, which is much less to draw. */
function join(parent: Object3D, apart: readonly Object3D[]): void {
  const all = new Map<Material, BufferGeometry[]>();
  for (const part of [...parent.children]) {
    if (!(part instanceof Mesh) || apart.includes(part)) continue;
    part.updateMatrix();
    const from = part.geometry as BufferGeometry;
    const geometry = from.index ? from.toNonIndexed() : from.clone();
    from.dispose();
    all.set(part.material as Material, [...(all.get(part.material as Material) ?? []), geometry.applyMatrix4(part.matrix)]);
    parent.remove(part);
  }
  for (const [material, parts] of all) add(parent, mergeGeometries(parts), material, undefined, undefined, false);
}

/** Lays the pattern on every side of a part, without stretching it. */
function lay(geometry: BufferGeometry): void {
  const [places, facings] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
  const uv = new Float32Array(2 * places.count);
  for (let i = 0; i < places.count; i++) {
    const [x, y, z] = [places.getX(i), places.getY(i), places.getZ(i)];
    const [a, b, c] = [Math.abs(facings.getX(i)), Math.abs(facings.getY(i)), Math.abs(facings.getZ(i))];
    uv.set(c >= a && c >= b ? [x / PATTERN, y / PATTERN] : a >= b ? [y / PATTERN, z / PATTERN] : [x / PATTERN, z / PATTERN], 2 * i);
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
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

function add(parent: Object3D, geometry: BufferGeometry, material: Material, [x, y, z]: readonly [number, number, number] = [0, 0, 0], [a, b, c]: readonly [number, number, number] = [0, 0, 0], fresh = true): Mesh {
  if (fresh) lay(geometry);
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(a, b, c);
  mesh.castShadow = mesh.receiveShadow = !(material instanceof MeshBasicMaterial);
  parent.add(mesh);
  return mesh;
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
