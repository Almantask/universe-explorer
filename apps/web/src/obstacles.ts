import {
  Color,
  DirectionalLight,
  Euler,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PointLight,
  Quaternion,
  Scene,
  Vector2,
  Vector3,
  type CanvasTexture,
  type Object3D,
  type PlaneGeometry,
  type ShaderMaterial,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { sculptedAlien, type AlienParts } from './alien';
import { buildCraft, buildSaucer, buildSaucerParts, buildSurroundings, shineOnBalloons, type Craft, type Saucer, type SaucerParts } from './craft';
import { buildCrack, drawCrack } from './glass';
import { GLOW, Glows, Sparks, SPARK_SECONDS } from './glows';
import { placeOfVisit, type Hazard, type HazardKind, type Hit, type Visit } from './hazards';
import { seededRandom } from './placeholder/clouds';
import { Boulders, type Daylight } from './rocks';
import { Darkroom } from './surfaces';

/** The world around the ship, as far as it lights what is near. */
export interface Outside {
  things: Hazard[];
  visit: Visit | null;
  /** Which way the light comes from along the camera's axes, if anything shines here. */
  sun: Vector3 | null;
  /** The planet or moon that looks largest: which way it is, its radius as a share of how far it is, and its colour. */
  planet: { way: Vector3; size: number; colour: number } | null;
  /** Whether this is in the air, where the sky shines as well. */
  air: boolean;
  fovY: number;
  aspect: number;
  /** How many pixels high the window is. */
  height: number;
  seconds: number;
  /** Whether to leave out what flies about after a hit, for people who asked for less motion. */
  calm: boolean;
}

/** Seconds that the warning lamps and the cracks last. The glass mends itself from the third number on. */
const ALARM_SECONDS = 1.8;
const CRACK_SECONDS = 7;
const MENDS_FROM = 3;
const PIECES = 26;
const PUFFS = 9;
const GLOWS = 260;
const SUNLIGHT = new Color(4.2, 4.05, 3.85);
const DARK_SKY = new Color(0.011, 0.012, 0.015);
const DAY_SKY = new Color(0.42, 0.62, 0.95);
/** Splinters and dust of each kind. */
const SPLINTERS: Record<HazardKind, readonly [sparks: string, dust: string]> = {
  meteor: ['#ffd2a0', '#6d5a4c'],
  asteroid: ['#ffd9ae', '#8b7d70'],
  ice: ['#e9f4ff', '#c3d6e2'],
  satellite: ['#fff0c8', '#77757a'],
  comet: ['#e4f1ff', '#a9bcc6'],
  balloon: ['#ffffff', '#d9d5cb'],
};
/** What burning air looks like depends on what the meteor is made of. */
const FIRES = ['#7fe8c0', '#ffd89a', '#9fc4ff', '#a8f0a0'];
/** How far away aliens stop to look, where a second at full speed is 1. */
const HOVER = 2.2;

interface Piece {
  position: Vector3;
  velocity: Vector3;
  axis: Vector3;
  spin: number;
  size: number;
  look: number;
  /** What it is, unless it is a splinter of rock or ice. */
  mesh: Mesh | null;
}

interface Strike {
  age: number;
  kind: HazardKind;
  at: Vector3;
  crack: Mesh<PlaneGeometry, ShaderMaterial> | null;
  pieces: Piece[];
  puffs: { way: Vector3; size: number; look: number }[];
}

/** Everything that comes past the window of a ship, and what a hit does to it. None of it is real, but it is lit by what is. */
export class Obstacles {
  private readonly gl: WebGLRenderer;
  private readonly room: Darkroom;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(60, 1, 0.02, 200);
  private readonly sunlight = new DirectionalLight('#fff4e6', 4);
  private readonly shine = new DirectionalLight('#ffffff', 0);
  private readonly beam = new PointLight('#f4f7ff', 0.25);
  private readonly lamps = { lamps: { value: new Vector3(0, -0.6, 0.8) }, lampColour: { value: new Color(1.15, 1.5, 1.6) } };
  private readonly light = {
    sun: { value: new Vector3() },
    sunColour: { value: new Color() },
    planet: { value: new Vector3(0, -1, 0) },
    planetColour: { value: new Color() },
    sky: { value: new Color() },
    beam: { value: new Color(0.16, 0.165, 0.17) },
  } satisfies Daylight;
  private readonly shown = new Map<number, Object3D>();
  private readonly glows = new Glows(GLOWS);
  private readonly glass = new Scene();
  private readonly flat = new OrthographicCamera();
  private readonly random = seededRandom(41);
  private readonly sparks = new Sparks(this.glows.pixel, this.random);
  private readonly surroundings: Partial<Record<'space' | 'air', Texture>> = {};
  private rocks: Boulders | null = null;
  private ice: Boulders | null = null;
  private craft: Craft | null = null;
  private crack: CanvasTexture | null = null;
  private saucerParts: SaucerParts | null = null;
  private working: { on: Generator<void, void>; what: string } | null = null;
  private strikes: Strike[] = [];
  private saucers: Saucer[] = [];
  private time = 0;

  constructor(gl: WebGLRenderer) {
    this.gl = gl;
    this.room = new Darkroom(gl);
    const { scene } = this;
    scene.add(this.sunlight, this.sunlight.target, this.shine, this.shine.target, this.beam, this.glows.mesh, this.sparks.mesh);
    shineOnBalloons(this.light);
  }

  /** Whether something goes on by itself after a hit. */
  get lively(): boolean {
    return this.strikes.length > 0;
  }

  /** From 0 to 1, how much the lamps of the ship warn. */
  get alarm(): number {
    return Math.max(0, ...this.strikes.map(({ age, crack }) => (crack ? 1 - age / ALARM_SECONDS : 0)));
  }

  /** Whether aliens can be shown yet. */
  get expecting(): boolean {
    return this.saucerParts !== null;
  }

  /**
   * Prepares a little more of what this place needs, and then of what every place does. Call it for each picture.
   * Returns whether `kind` can be shown.
   */
  prepare(kind: HazardKind | null): boolean {
    const needs = kind === null ? null : kind === 'ice' ? 'ice' : kind === 'satellite' || kind === 'balloon' ? 'craft' : 'rocks';
    const ready = needs !== null && this[needs] !== null && this.crack !== null;
    if (!this.working) {
      const next = needs && !this[needs] ? needs : needs && !this.crack ? 'crack' : ready && !this.saucerParts ? 'aliens' : null;
      if (next) this.working = { what: next, on: this.make(next) };
    }
    if (this.working?.on.next().done) this.working = null;
    return ready;
  }

  private *make(what: 'rocks' | 'ice' | 'craft' | 'crack' | 'aliens'): Generator<void, void> {
    const { room, gl, light } = this;
    if (what === 'crack') {
      const crack = drawCrack(seededRandom(9));
      yield;
      gl.initTexture(crack);
      this.crack = crack;
    } else if (what === 'craft') {
      const craft = yield* buildCraft(room);
      for (const part of Object.values(craft) as Object3D[]) yield* this.compiled(part);
      this.craft = craft;
    } else if (what === 'aliens') {
      let shapes: AlienParts | null | undefined;
      sculptedAlien().then((made) => (shapes = made), (error: unknown) => {
        console.warn(error);
        shapes = null;
      });
      while (shapes === undefined) yield;
      // Without them it is a lonely flight, and nothing else is missing.
      while (shapes === null) yield;
      const parts = yield* buildSaucerParts(room, shapes, light, this.lamps);
      yield* this.compiled(buildSaucer(parts).group);
      this.saucerParts = parts;
    } else {
      const lumps = [];
      for (const seed of what === 'ice' ? [11, 12, 13] : [1, 2, 3]) lumps.push(yield* room.lump(what === 'ice' ? 'ice' : 'rock', seed));
      const boulders = new Boulders(lumps, light, what === 'ice');
      yield* this.compiled(boulders.group);
      this.scene.add(boulders.group);
      this[what] = boulders;
    }
  }

  /** Has the graphics chip get ready to draw something, beside everything else, so that its first picture does not stutter. */
  private *compiled(part: Object3D): Generator<void, void> {
    let done = false;
    // Not every browser can do that beside everything else.
    if (this.gl.extensions.has('KHR_parallel_shader_compile')) void this.gl.compileAsync(part, this.camera, this.scene).then(() => (done = true));
    else {
      this.gl.compile(part, this.camera, this.scene);
      done = true;
    }
    while (!done) yield;
  }

  /** Shows a hit: something breaks on the window. */
  strike({ kind, from, force }: Hit, { fovY, aspect, calm }: Pick<Outside, 'fovY' | 'aspect' | 'calm'>): void {
    const { random, craft } = this;
    const half = Math.tan(fovY / 2);
    const reach = half * Math.max(0.25, -from.z);
    const limited = (value: number) => Math.min(0.72, Math.max(-0.72, value));
    const [x, y] = [limited(from.x / (reach * aspect)), limited(from.y / reach)];
    const at = new Vector3(x * half * aspect, y * half, -1).multiplyScalar(0.5);
    let crack: Strike['crack'] = null;
    if (force > 0.7 && this.crack) {
      const place = aspect > 1 ? new Vector2(x * aspect, y) : new Vector2(x, y / aspect);
      crack = buildCrack(this.crack, place, 0.75 + 0.5 * force * random(), 2 * Math.PI * random());
      this.glass.add(crack);
    }
    const way = () => new Vector3(random() - 0.5, random() - 0.5, -0.6 * random()).normalize();
    const torn = kind === 'satellite' ? craft?.scrap : kind === 'balloon' ? craft?.latex : null;
    const pieces = Array.from({ length: calm ? 0 : torn ? 11 : PIECES }, (): Piece => {
      const mesh = torn ? torn.clone() : null;
      if (mesh) this.scene.add(mesh);
      // Many small ones and a few large ones.
      return { position: at.clone(), velocity: way().multiplyScalar(0.12 + 0.75 * random() ** 1.5), axis: way(), spin: 2 + 9 * random(), size: 0.004 + 0.027 * random() ** 3.2, look: random(), mesh };
    });
    const puffs = Array.from({ length: calm ? 0 : PUFFS }, () => ({ way: way().multiplyScalar(0.1 + 0.3 * random()), size: 0.03 + 0.05 * random(), look: random() }));
    if (!calm && kind !== 'balloon') this.sparks.strike(at, from.clone().normalize().multiplyScalar(-0.12), new Color(SPLINTERS[kind][0]), random());
    this.strikes.push({ age: 0, kind, at, crack, pieces, puffs });
  }

  /** Undoes every hit at once. */
  mend(): void {
    for (const strike of this.strikes) this.clean(strike);
    this.strikes = [];
    this.sparks.stop();
  }

  /** Draws it all into the part of the page that `gl` is set to, on top of what is there. */
  draw(outside: Outside): void {
    const { things, visit, fovY, aspect, height, seconds } = outside;
    const { gl, scene, camera, glows, shown, rocks, ice } = this;
    this.time += seconds;
    camera.fov = (fovY * 180) / Math.PI;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    glows.pixel.value = (2 * Math.tan(fovY / 2)) / (height * gl.getPixelRatio());
    this.lightUp(outside);

    glows.begin(seconds);
    rocks?.begin();
    ice?.begin();
    const there = new Set<number>();
    for (const thing of things) {
      const made = this.place(thing);
      if (!made) continue;
      there.add(thing.id);
      made.position.copy(thing.position);
      made.scale.setScalar(thing.radius * thing.shown);
      if (thing.kind === 'balloon') made.rotation.set(0.1 * Math.sin(thing.turned), thing.turned, 0.1 * Math.cos(thing.turned));
      else made.quaternion.copy(turnOf(thing));
    }
    for (const [id, model] of shown) {
      if (there.has(id)) continue;
      scene.remove(model);
      shown.delete(id);
    }
    this.showVisit(visit, fovY, aspect);
    this.showStrikes(seconds);
    glows.end();
    rocks?.end();
    ice?.end();
    gl.render(scene, camera);

    if (!this.strikes.some(({ crack }) => crack)) return;
    // Now the glass itself, a unit being half of its shorter side.
    const [right, up] = aspect > 1 ? [aspect, 1] : [1, 1 / aspect];
    Object.assign(this.flat, { left: -right, right, top: up, bottom: -up, near: -1, far: 1 });
    this.flat.updateProjectionMatrix();
    gl.render(this.glass, this.flat);
  }

  /** Lights everything the way it is out there: by the Sun unless a planet is in front of it, by that planet, and by the sky. */
  private lightUp({ sun, planet, air }: Outside): void {
    const { light, sunlight, shine, scene, surroundings } = this;
    if (sun) light.sun.value.copy(sun);
    else light.sun.value.set(-0.5, 0.7, 0.45).normalize();
    let free = sun ? 1 : 0.55;
    let glow = 0;
    if (planet) {
      const { way, size, colour } = planet;
      light.planet.value.copy(way);
      const towards = light.sun.value.dot(way);
      const edge = Math.sqrt(Math.max(0, 1 - size * size));
      free *= size > 0.02 ? 1 - smooth((towards - edge) / 0.04 + 0.5) : 1;
      // How much of its lit side one sees, and how much of the sky it fills.
      glow = (0.5 - 0.5 * towards) * Math.min(1, size * size * 1.4);
      light.planetColour.value.set(colour).multiply(SUNLIGHT).multiplyScalar(0.55 * glow);
      shine.position.copy(way);
      shine.color.set(colour);
    } else {
      light.planetColour.value.set(0, 0, 0);
    }
    light.sunColour.value.copy(SUNLIGHT).multiplyScalar(free * (air ? 0.8 : 1));
    sunlight.position.copy(light.sun.value);
    sunlight.intensity = 4.2 * free;
    shine.intensity = 2.2 * glow;
    // It is only day where the Sun is above the horizon.
    const day = air && planet ? smooth((0.12 - light.sun.value.dot(planet.way)) / 0.3) : 0;
    light.sky.value.copy(DARK_SKY).lerp(DAY_SKY, day);
    const around = day > 0.05 ? 'air' : 'space';
    scene.environment = surroundings[around] ??= buildSurroundings(this.gl, around === 'air');
    scene.environmentIntensity = around === 'air' ? day : 0.45 + 1.1 * glow;
    if (planet) scene.environmentRotation.copy(new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(DOWN, planet.way)));
  }

  /** Draws what is drawn all at once, or returns the model to put in its place. */
  private place({ id, kind, position, drift, radius, shown, look, turned, ...rest }: Hazard): Object3D | null {
    const { glows, rocks, ice, craft } = this;
    const turn = turnOf({ id, kind, position, drift, radius, shown, look, turned, ...rest });
    const size = radius * shown;
    if (kind === 'asteroid') rocks?.add({ position, radius: size, turn, look });
    else if (kind === 'ice') ice?.add({ position, radius: size, turn, look });
    else if (kind === 'meteor') {
      const way = drift.clone().normalize();
      rocks?.add({ position, radius: 0.36 * size, turn, look, heat: 1, flight: way });
      const behind = position.clone().addScaledVector(way, -(1.3 + 1.6 * look) * shown);
      glows.trail(GLOW.burning, position.clone().addScaledVector(way, 0.3 * size), behind, [0.42 * size, 0.6 * size], FIRES[Math.floor(look * 3.999)]!, shown, look);
      glows.round(GLOW.ball, position, 3.4 * size, '#ffca96', shown, look);
    } else if (kind === 'comet') {
      // Its gas is blown straight away from the Sun, and its dust falls behind.
      const away = this.light.sun.value.clone().negate();
      const dust = away.clone().addScaledVector(drift, -0.55).normalize();
      rocks?.add({ position, radius: 0.4 * size, turn, look, tone: 0.8 });
      glows.trail(GLOW.dustTail, position, position.clone().addScaledVector(dust, 1.5 * shown), [1.3 * size, 8 * size], '#f3e4cb', 0.95 * shown, look, 8 * size);
      glows.trail(GLOW.gasTail, position, position.clone().addScaledVector(away, 2.2 * shown), [0.9 * size, 3.4 * size], '#9cc6f2', 0.8 * shown, look);
      glows.round(GLOW.coma, position, 7 * size, '#d3ebe4', 2.1 * shown, look);
    } else if (craft) {
      let model = this.shown.get(id);
      if (!model) {
        model = (kind === 'balloon' ? craft.balloon : look < 0.6 ? craft.satellite : craft.stage).clone();
        this.shown.set(id, model);
        this.scene.add(model);
      }
      return model;
    }
    return null;
  }

  private showStrikes(seconds: number): void {
    const { glows } = this;
    this.sparks.update(seconds);
    this.strikes = this.strikes.filter((strike) => {
      const { kind, at, crack, pieces, puffs } = strike;
      strike.age += seconds;
      const { age } = strike;
      const left = Math.max(0, 1 - age / SPARK_SECONDS);
      // One short flash where it hits, small enough not to blind anybody.
      if (kind !== 'balloon' && age < 0.4) glows.round(GLOW.ball, at, 0.16, SPLINTERS[kind][0], 1.6 * Math.exp(-13 * age), 0.5);
      if (left > 0) {
        for (const { way, size, look } of puffs) {
          const far = 1 - Math.exp(-2.4 * age);
          glows.round(GLOW.dust, at.clone().addScaledVector(way, 0.8 * far), size * (0.5 + 3 * far), SPLINTERS[kind][1], 0.42 * left ** 1.6, look, 6 * look + 0.3 * age);
        }
        for (const piece of pieces) {
          const { position, velocity, axis, spin, size, look, mesh } = piece;
          position.addScaledVector(velocity, seconds);
          const turn = new Quaternion().setFromAxisAngle(axis, spin * age + 6 * look);
          const radius = size * Math.min(1, 4 * left);
          if (mesh) {
            mesh.position.copy(position);
            mesh.quaternion.copy(turn);
            mesh.scale.setScalar(1.3 * radius);
          } else (kind === 'ice' ? this.ice : this.rocks)?.add({ position, radius, turn, look, tone: kind === 'comet' ? 0.6 : 1, heat: kind === 'meteor' ? 0.7 * left : 0, flight: velocity });
        }
      } else for (const { mesh } of pieces) mesh?.removeFromParent();
      if (crack) crack.material.uniforms.left!.value = Math.min(1, (CRACK_SECONDS - age) / (CRACK_SECONDS - MENDS_FROM));
      if (age < (crack ? CRACK_SECONDS : SPARK_SECONDS)) return true;
      this.clean(strike);
      return false;
    });
  }

  private clean({ crack, pieces }: Strike): void {
    for (const { mesh } of pieces) mesh?.removeFromParent();
    if (!crack) return;
    this.glass.remove(crack);
    crack.geometry.dispose();
    crack.material.dispose();
  }

  private showVisit(visit: Visit | null, fovY: number, aspect: number): void {
    const { lamps, saucerParts, time, glows } = this;
    if (!visit || !saucerParts) {
      for (const { group } of this.saucers) this.scene.remove(group);
      this.saucers = [];
      return;
    }
    if (this.saucers.length === 0) {
      this.saucers = Array.from({ length: visit.crew }, () => buildSaucer(saucerParts));
      for (const { group } of this.saucers) this.scene.add(group);
    }
    const half = Math.tan(fovY / 2);
    this.saucers.forEach(({ group, alien, drive }, i) => {
      // Those that come along stay a little behind, on both sides.
      const { x, y, far, lean } = placeOfVisit(visit, 0.35 * i);
      const [aside, above, size] = i === 0 ? [0, 0, 1] : [i === 1 ? -0.5 : 0.46, 0.4 - 0.1 * i, 0.38];
      const away = HOVER * far;
      group.position.set((x + aside) * half * aspect * away, (y + above) * half * away, -away);
      group.scale.setScalar(size * HOVER * half * Math.min(0.5, 0.68 * aspect));
      group.rotation.set(0.2 + 0.03 * Math.sin(0.9 * time + i), 0.1 * Math.sin(0.5 * time + 2 * i), -lean);

      // It looks at the ship, tilts its head, raises a hand slowly, and blinks.
      const now = visit.elapsed - 0.35 * i;
      const raise = smooth((now - 2.6) / 1.1) * (1 - smooth((now - 7.6) / 0.9));
      const shut = Math.max(...[1.9, 4.6, 5.05, 7.2].map((at) => Math.max(0, 1 - Math.abs(now - at) / 0.11)));
      alien.pose(-1.3 * x + 0.12 * Math.sin(0.7 * now + i), 0.3 + 0.2 * Math.sin(0.45 * now), raise, raise * Math.sin(2.6 * now), shut);
      const strength = 0.75 + 0.1 * Math.sin(1.3 * time + i) + 2.5 * smooth((now - 8.4) / 0.8);
      drive(strength);
      const down = new Vector3(0, -1, 0).applyQuaternion(group.quaternion);
      glows.round(GLOW.ball, group.position.clone().addScaledVector(down, 0.17 * group.scale.x), 1.25 * group.scale.x, '#a9d8f2', 0.3 * strength, 0.2);
      if (i === 0) lamps.lamps.value.set(0.18, -0.5, 0.85).normalize().applyQuaternion(group.quaternion);
    });
  }
}

const DOWN = new Vector3(0, -1, 0);
const smooth = (value: number): number => {
  const share = Math.min(1, Math.max(0, value));
  return share * share * (3 - 2 * share);
};
const turnOf = ({ look, turned }: Hazard): Quaternion => new Quaternion().setFromAxisAngle(new Vector3(Math.sin(40 * look), Math.cos(23 * look), Math.sin(61 * look + 1)).normalize(), turned + 6 * look);
