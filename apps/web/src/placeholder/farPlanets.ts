import { BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineLoop, Quaternion, Vector3 } from 'three';
import { AU, pixelsFromLine, PointField, rebase, smoothstep, type CameraPose, type Frame, type FrameTree, type LayeredRenderer } from '@universe/engine';
import { Globe, imaginedMap, PlanetOrbit, planetTint, starColor, type Exoplanet, type PlanetSystem, type RequestQueue, type StarRef } from '@universe/layers';
import type { Place } from '../subjects';
import { LINE_PIXELS, type Body } from './world';

/** A planet of the star being approached. */
export interface FarPlanet extends Body {
  exoplanet: Exoplanet;
  place: Place & { kind: 'exoplanet' };
  orbit: PlanetOrbit;
}

const ORBIT_POINTS = 1024;
/** A planet gets a frame of its own within this many of its radii, or this share of the way to its neighbours. */
const ENTER_RADII = 40;
const ENTER_SHARE = 0.3;
/** Planets that go round in fewer days than this always show their star the same side, as far as anybody knows. */
export const LOCKED_DAYS = 30;
/** Lines are straight segments, so they are hidden from nearer than this share of the size of an orbit, before the corners show. */
const LINES_FROM = 0.01;
/** They are gone this many times as far away as the whole system is wide. */
const LINES_TO = 300;
/** How much of the colour of its star falls on a planet. Eyes would get used to the rest. */
const TINTED = 0.5;

/** Gives every planet of a star that has just been approached its own frame. `towardsUs` points to the Sun. */
export function addFarPlanets(tree: FrameTree, star: Body, ref: StarRef, system: PlanetSystem, towardsUs: Vector3, date: Date): FarPlanet[] {
  const starRadius = star.radiusMetres / AU;
  return system.planets.map((planet, i) => {
    const orbit = new PlanetOrbit(system, planet, towardsUs);
    const at = orbit.at(date);
    const enter = Math.max(4 * planet.radiusMetres, Math.min(ENTER_RADII * planet.radiusMetres, ENTER_SHARE * AU * roomAround(system, planet, starRadius)));
    const frame = tree.add({
      id: `${star.frame.id}-planet-${i}`,
      name: planet.title,
      parent: star.frame.id,
      metresPerUnit: 1,
      originInParent: at,
      orientationInParent: turned(planet, orbit, at),
      contentRadiusMetres: planet.radiusMetres,
      enterMetres: enter,
      exitMetres: 1.8 * enter,
      nearMetres: 100,
      farMetres: 1e11,
    });
    const place = { kind: 'exoplanet' as const, star: ref, system, planet };
    return { name: planet.title, title: planet.title, frame, radiusMetres: planet.radiusMetres, color: planetTint(planet), eyeHeight: null, around: star.frame, exoplanet: planet, place, orbit };
  });
}

/** Puts them where they are at another moment. */
export function moveFarPlanets(planets: FarPlanet[], date: Date): void {
  for (const { frame, orbit, exoplanet } of planets) {
    const at = orbit.at(date);
    frame.place(at, turned(exoplanet, orbit, at));
  }
}

/** The nearest that anything else in the system comes to the orbit of a planet, in AU. */
function roomAround({ planets }: PlanetSystem, planet: Exoplanet, starRadius: number): number {
  const [near, far] = reach(planet);
  const gaps = planets.filter((other) => other !== planet).map((other) => Math.max(reach(other)[0] - far, near - reach(other)[1], 0));
  return Math.min(near - starRadius, ...gaps);
}

const reach = ({ axis, eccentricity }: Exoplanet): [number, number] => [axis * (1 - eccentricity), axis * (1 + eccentricity)];

/** Upright on its orbit. How long its day is, nobody knows, unless its star keeps hold of one side. */
function turned({ periodDays }: Exoplanet, { pole }: PlanetOrbit, at: Vector3): Quaternion {
  const upright = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), pole);
  if (periodDays > LOCKED_DAYS) return upright;
  const towardsStar = at.clone().negate().applyQuaternion(upright.clone().conjugate());
  return upright.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.atan2(towardsStar.y, towardsStar.x)));
}

export interface FarPlanetOptions {
  tree: FrameTree;
  renderer: LayeredRenderer;
  queue: RequestQueue;
  star: Body & { kelvin: number };
  planets: FarPlanet[];
  pointScale: number;
}

/** Draws the planets of one star: their paths, dots to find them by, and up close their made-up faces. */
export class FarPlanetScene {
  readonly star: Frame;
  private readonly options: FarPlanetOptions;
  private readonly globes: Globe[];
  private readonly lines = new LineBasicMaterial({ color: 0x8a7bd1, transparent: true, depthWrite: false });
  private readonly paths: LineLoop<BufferGeometry>[];
  private readonly dots: PointField;

  constructor(options: FarPlanetOptions) {
    const { renderer, queue, star, planets, pointScale } = options;
    this.options = options;
    this.star = star.frame;
    const light = new Color(1, 1, 1).lerp(starColor(star.kelvin), TINTED);
    this.globes = planets.map(({ frame, exoplanet, color }) => {
      const globe = new Globe({ name: exoplanet.name, radius: exoplanet.radiusMetres, flattening: 0, color, map: imaginedMap(exoplanet), queue });
      renderer.rootOf(frame).add(globe.group);
      renderer.onBeforeRender(frame, (view) => {
        view.sun.color.copy(light);
        globe.update(view);
      });
      return globe;
    });
    this.paths = planets.map(({ orbit }) => {
      const positions = new Float32Array(orbit.path(ORBIT_POINTS).flatMap((point) => point.toArray()));
      return new LineLoop(new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3)), this.lines);
    });
    const colors = planets.flatMap(({ color }) => new Color(color).offsetHSL(0, 0, 0.15).toArray());
    this.dots = new PointField(planets.flatMap(({ frame }) => frame.originInParent.toArray()), colors, { size: 3 * pointScale, opacity: 1 });
    renderer.rootOf(star.frame).add(...this.paths, this.dots.points);
  }

  setTime(): void {
    this.options.planets.forEach(({ frame }, i) => this.dots.move(i, frame.originInParent));
  }

  update(pose: CameraPose): void {
    const { tree, planets } = this.options;
    let nearest = Infinity;
    let widest = 0;
    for (const { frame, exoplanet } of planets) {
      const [, far] = reach(exoplanet);
      nearest = Math.min(nearest, tree.transformPoint(pose.frame, frame, pose.position).length() / (far * AU));
      widest = Math.max(widest, far);
    }
    const away = tree.transformPoint(pose.frame, this.star, pose.position).length() / widest;
    this.lines.opacity = 0.7 * smoothstep(Math.log10(nearest / LINES_FROM) / 0.7) * smoothstep(Math.log10(LINES_TO / away));
    this.lines.visible = this.lines.opacity > 0.01;
  }

  /** The planet whose path runs through a place on the screen, and how many pixels from it. */
  pathAt(pose: CameraPose, x: number, y: number): { planet: FarPlanet; pixels: number } | null {
    if (!this.lines.visible) return null;
    const { tree, renderer, planets } = this.options;
    const index = nearestLine(rebase(tree, pose, this.star), renderer, this.paths, x, y);
    return index && { planet: planets[index.line]!, pixels: index.pixels };
  }

  dispose(): void {
    for (const globe of this.globes) globe.dispose();
    for (const { geometry } of this.paths) geometry.dispose();
    this.lines.dispose();
    this.dots.dispose();
  }
}

/** Which of some closed lines runs nearest to a place on the screen, if one is near enough to click. */
export function nearestLine(camera: CameraPose, { view }: LayeredRenderer, lines: LineLoop<BufferGeometry>[], x: number, y: number): { line: number; pixels: number } | null {
  const [from, to] = [new Vector3(), new Vector3()];
  let best = LINE_PIXELS;
  let found = -1;
  lines.forEach(({ geometry }, line) => {
    const points = geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      from.fromBufferAttribute(points, i);
      to.fromBufferAttribute(points, (i + 1) % points.count);
      const gap = pixelsFromLine(camera, view, from, to, x, y);
      if (gap < best) [best, found] = [gap, line];
    }
  });
  return found < 0 ? null : { line: found, pixels: best };
}
