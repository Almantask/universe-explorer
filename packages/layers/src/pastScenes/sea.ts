import { Color, Group, InstancedMesh, Matrix4, Mesh, Points, Quaternion, Texture, Vector3, type IUniform, type Material } from 'three';
import type { ViewState } from '@universe/engine';
import type { Weather } from './air';
import { Anomalocaris } from './anomalocaris';
import { chance, mix, smooth } from './chance';
import type { PastScene, PastSceneOptions } from './pastScene';
import { actAt, CATCHES, CRAWLS, crawlerAt, FLOOR, HUNTER, hunterAt, LANES, onTrail, SURFACE } from './seaActs';
import { seaFloor, type Garden } from './seaFloor';
import { grown, spongeLook, type Grown } from './seaGarden';
import { seaDome, seaSurface, shafts, snowfall, swell } from './seaWater';
import { light, Stage } from './stage';
import { burrower, combJellies, hallucigenia, PINK, Shoal, wiwaxia } from './swimmers';
import { Trilobites, trilobiteShape, type Crawling } from './trilobite';

/** The Sun stands high, and higher still for whoever is in the water, which bends its light down. */
const HIGH_SUN = new Vector3(0.42, 0.3, 0.86).normalize();
const SUN = [HIGH_SUN.x / 1.333, HIGH_SUN.y / 1.333, Math.sqrt(1 - (HIGH_SUN.x ** 2 + HIGH_SUN.y ** 2) / 1.777)] as const;

const WEATHER: Weather = {
  sun: SUN, sunlight: light('#fff0d2', 3.6), zenith: light('#48bfe0', 0.8), horizon: light('#0f7fb8', 0.66), below: light('#0a4470', 0.42),
  haze: 0.044, hazeHigh: 1e4, clouds: 0, exposure: 0.9, water: { top: SURFACE, loses: light('#ffffff', 1).setRGB(0.075, 0.024, 0.01) },
};

/** Trilobites farther away, that only crawl a little: where, facing where, and how long they are. */
const OTHERS = 22;
const SHOAL = 26;
/** Worms that sit in burrows, until the hunter comes. */
const WORMS = [[0.42, 0.62, 0.075], [-0.72, 0.28, 0.06], [-0.35, -0.95, 0.055], [1.2, -0.95, 0.07], [1.35, 0.9, 0.06], [-1.5, -0.4, 0.07]] as const;

/** Half a billion years ago: a sea that has filled with animals, some of which have begun to eat others. */
export class Sea implements PastScene {
  readonly group: Group;
  readonly weather = WEATHER;
  private readonly stage: Stage;
  private readonly dome: Mesh;
  private readonly surface: Mesh;
  private readonly under: IUniform<number> = { value: 1 };
  /** All that is below the surface. */
  private readonly deep = new Group();
  private garden: Garden | null = null;
  private hunter: Anomalocaris | null = null;
  private shoal: Shoal | null = null;
  /** The one that the view goes to, those around it, and the rest. */
  private hero: Trilobites | null = null;
  private near: Trilobites | null = null;
  private far: Trilobites | null = null;
  private readonly others: readonly { x: number; y: number; heading: number; size: number; pace: number }[];
  private readonly shoaling: readonly { off: Vector3; size: number; own: number }[];
  private worms: InstancedMesh | null = null;

  static async make(options: PastSceneOptions): Promise<Sea> {
    const sea = new Sea(options);
    await options.rest();
    sea.garden = await seaFloor(sea.stage.air, options.sparing, LANES, options.rest);
    sea.deep.add(...sea.garden.meshes);
    await options.rest();
    await sea.addAnimals(options);
    return sea;
  }

  private constructor({ gl, grains, sparing }: PastSceneOptions) {
    this.stage = new Stage({ gl, grains, sparing, weather: WEATHER });
    const { air, group } = this.stage;
    this.group = group;
    const uniforms = { ...air, under: this.under, highSun: { value: HIGH_SUN } };
    const random = chance(77);
    this.others = Array.from({ length: OTHERS }, () => {
      const [away, round] = [1.8 + 5.5 * random() ** 0.8, 6.283 * random()];
      return { x: away * Math.cos(round), y: away * Math.sin(round), heading: 6.283 * random(), size: 0.05 + 0.06 * random(), pace: 0.3 + 0.8 * random() };
    });
    this.shoaling = Array.from({ length: SHOAL }, () => ({ off: new Vector3(random() - 0.5, random() - 0.5, 0.6 * (random() - 0.5)).multiplyScalar(1.5), size: 0.045 + 0.022 * random(), own: random() }));
    this.dome = seaDome(uniforms);
    this.surface = seaSurface(uniforms, sparing);
    this.stage.shade(new Vector3(0, 0, 4), 5);
    this.deep.add(shafts(uniforms, sparing ? 70 : 170), snowfall(uniforms, sparing ? 500 : 1800));
    group.add(this.dome, this.surface, this.deep);
  }

  private async addAnimals({ sparing, rest }: PastSceneOptions): Promise<void> {
    const { air } = this.stage;
    const tints = [new Color(1, 1, 1), new Color(0.75, 1.05, 0.8), new Color(1.25, 0.9, 0.8), new Color(0.9, 0.85, 1.15), new Color(1.3, 1.2, 0.9)];
    this.hero = new Trilobites(trilobiteShape(sparing ? 0.45 : 0.9), [new Color(0.8, 0.62, 0.7)], air);
    this.near = new Trilobites(trilobiteShape(sparing ? 0.24 : 0.4), CRAWLS.slice(1).map((_, i) => tints[(i + 1) % tints.length]!), air);
    this.far = new Trilobites(trilobiteShape(sparing ? 0.1 : 0.16), this.others.map((_, i) => tints[(i * 2) % tints.length]!), air);
    this.far.mesh.castShadow = false;
    this.deep.add(this.hero.group, this.near.group, this.far.group);
    await rest();
    this.hunter = new Anomalocaris(air, HUNTER, sparing ? 0.4 : 0.8);
    this.shoal = new Shoal(SHOAL, sparing ? 0.4 : 0.7, air);
    this.deep.add(this.hunter.group, this.shoal.mesh);
    await rest();
    const look = spongeLook(air);
    const fine = sparing ? 0.4 : 0.75;
    this.worms = grown(burrower(fine), look, WORMS.map(([x, y, size]): Grown => ({ at: [x, y, FLOOR.high(x, y)], up: [0, 0, 1], size, round: 5 * x, tint: PINK })), true);
    const on = (x: number, y: number, lift: number): Grown['at'] => [x, y, FLOOR.high(x, y) + lift];
    const slugs = [[0.12, 0.42, 0.055, 2.2], [-1.05, -0.95, 0.06, 0.6], [0.82, -0.45, 0.045, 4], [-0.45, 0.78, 0.05, 5.4], [1.6, 0.35, 0.05, 1]] as const;
    const thorns = [[0.28, 0.5, 0.034, 1.2], [-0.62, -0.72, 0.03, 3.4], [-0.95, 0.12, 0.032, 0.2], [0.55, -0.62, 0.03, 2.6]] as const;
    const tint = new Color(1, 1, 1);
    this.deep.add(
      this.worms,
      grown(wiwaxia(fine), look, slugs.map(([x, y, size, round]) => ({ at: on(x, y, 0), up: [0, 0, 1], size, round, tint })), true),
      grown(hallucigenia(fine), look, thorns.map(([x, y, size, round]) => ({ at: on(x, y, 0.001), up: [0, 0, 1], size, round, tint })), true),
      combJellies({ ...air }, [[-1.7, 1.2, 5.3, 0.09], [1.9, 1.0, 5.6, 0.075], [0.2, 2.6, 6.1, 0.1], [-2.8, -1.6, 6.3, 0.11], [2.6, -3.2, 7.4, 0.12], [-0.8, -2.6, 7.2, 0.08], [-4.6, 0.6, 7.7, 0.14], [4.2, 0.4, 6.9, 0.12], [1.0, 4.4, 7.6, 0.13]].map(([x, y, z, size]) => ({ at: [x!, y!, z!] as const, size: size! })), fine),
    );
  }

  update(view: ViewState, breeze: number, on: number): void {
    const eye = view.local.position;
    // Shadows are drawn the finer the closer one looks.
    const reach = Math.min(6, Math.max(2.2, 1.4 * eye.distanceTo(MIDDLE)));
    AT.copy(eye).lerp(MIDDLE, Math.min(1, Math.max(0, (eye.distanceTo(MIDDLE) - 1.2) / 3))).setZ(FLOOR.high(AT.x, AT.y) + 0.2);
    this.stage.shade(AT, reach);
    this.stage.update(view, breeze);
    this.dome.position.copy(eye);
    // The mesh of the surface comes along: its shader adds where the eye is.
    this.deep.visible = eye.z < SURFACE + swell(eye.x, eye.y, breeze);
    this.under.value = this.deep.visible ? 1 : 0;
    if (this.deep.visible) this.act(actAt(on), breeze);
  }

  private act(on: number, breeze: number): void {
    const { hero, near, far, hunter, shoal, garden, worms, others, shoaling } = this;
    if (!hero || !near || !far || !hunter || !shoal || !garden || !worms) return;
    const [first, ...rest] = CRAWLS.map((crawl, i): Crawling => {
      const { x, y, heading } = crawlerAt(crawl, on);
      const gone = crawl.gone(on);
      const roll = crawl.roll(on);
      const { trail, size } = crawl;
      const { from: [fromX, fromY], heading: faces, bends, wide } = trail;
      garden.trails.value[2 * i]!.set(fromX, fromY, faces, bends);
      garden.trails.value[2 * i + 1]!.set(wide * 1.35, 0, 0, 0);
      garden.lengths.value[i] = gone + 0.28 * size;
      const walks = (1 - roll) * Math.min(1, Math.abs(crawl.gone(on + 0.004) - crawl.gone(on - 0.004)) / 0.004);
      return crawling(x, y, heading, size, { roll, steps: gone / (0.55 * size), walks, dug: crawl.dug(on), wobble: walks * 0.05 * Math.sin((12 * gone) / size) });
    });
    hero.pose([first!]);
    near.pose(rest);
    far.pose(others.map(({ x, y, heading, size, pace }, i) => {
      const gone = pace * (on - 0.5);
      const placed = onTrail({ from: [x, y], heading, bends: 0.5 * Math.sin(i), wide: 0 }, gone);
      return crawling(placed.x, placed.y, placed.heading, size, { steps: gone / (0.55 * size), walks: 1 });
    }));

    const hunt = hunterAt(on);
    const grabs = smooth(on, CATCHES - 0.022, CATCHES + 0.004);
    // It opens its arms on its way to the shoal, and snaps them shut.
    const opens = smooth(on, 0.86, 0.905);
    HUNTS.set(...hunt.at);
    HUNTS.z += 0.012 * Math.sin(breeze * 1.3);
    hunter.pose({ at: HUNTS, heading: hunt.heading + 0.02 * Math.sin(breeze * 0.7), climbs: hunt.climbs * 0.8, leans: hunt.leans, beats: 34 * on + 0.45 * breeze, strong: 0.85 + 0.35 * smooth(on, 0.84, 0.9), curl: mix(1.5, 0.35, opens) + 2.9 * grabs + 0.09 * Math.sin(breeze * 1.7), bend: -0.55 * hunt.leans });

    // The shoal hangs in the water, and scatters from whatever comes too close.
    const mouth = MOUTH.set(0.5, 0, -0.085).multiplyScalar(HUNTER).applyQuaternion(hunter.group.quaternion).add(HUNTS);
    shoaling.forEach(({ off, size, own }, i) => {
      const time = 0.35 * breeze + 40 * own;
      const place = SWIMS.set(2.45 + 0.35 * Math.sin(5 * on), -3.4 - 0.5 * on, 6.3).add(off);
      place.x += 0.12 * Math.sin(time * 0.7) + 0.5 * (0.5 - on);
      place.y += 0.1 * Math.cos(time * 0.6);
      place.z += 0.07 * Math.sin(time * 0.9);
      WAY.set(Math.cos(3.6 + 0.4 * Math.sin(time * 0.5)), Math.sin(3.6 + 0.4 * Math.sin(time * 0.5)), 0.2 * Math.sin(time * 0.8));
      let strong = 0.45;
      if (i === 0) {
        // This one is a little too late.
        place.set(2.5, -3.35, 6.14);
        place.lerp(mouth, smooth(on, CATCHES - 0.014, CATCHES));
        strong = 0.9 * (1 - smooth(on, CATCHES + 0.03, CATCHES + 0.05));
      } else {
        const gap = GAP.copy(place).sub(mouth);
        const close = gap.length();
        const flees = 0.75 * Math.exp(-((close / 0.8) ** 2)) * smooth(on, 0.86, 0.9);
        // Once it has fled it stays away.
        const fled = 0.55 * smooth(on, CATCHES - 0.03 + 0.03 * own, CATCHES + 0.03);
        const out = GAP.multiplyScalar(1 / Math.max(close, 0.05)).setZ(GAP.z + 0.3 * (own - 0.4));
        place.addScaledVector(out, flees + fled * (0.4 + own));
        WAY.lerp(out, Math.min(1, 2 * flees + 1.4 * fled * (1 - smooth(on, CATCHES + 0.04, CATCHES + 0.06))));
        strong += 0.6 * Math.min(1, flees + fled);
      }
      shoal.pose(i, { at: place, way: WAY, size: size * (i === 0 ? 1.5 : 1), beats: (0.6 + 0.5 * own) * breeze + 60 * on * strong + 7 * own, strong });
    });

    // The worms are gone in no time, and look out again much later.
    WORMS.forEach(([x, y, size], i) => {
      const hides = smooth(on, 0.685 + 0.006 * i, 0.697 + 0.006 * i) * (1 - smooth(on, 0.92 + 0.01 * i, 0.99));
      const up = size * (1 + 0.12 * Math.sin(breeze * 0.9 + 3 * i)) * (1 - 1.3 * hides) - 0.25 * size;
      worms.setMatrixAt(i, PLACE.compose(AT.set(x, y, FLOOR.high(x, y) + up - 0.2 * size), TURN.setFromAxisAngle(UP, 5 * x + 0.4 * Math.sin(breeze * 0.5 + i)), SIZE.setScalar(1.35 * size)));
    });
    worms.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.group.traverse((one) => {
      if (!(one instanceof Mesh || one instanceof Points)) return;
      one.geometry.dispose();
      for (const look of [one.material].flat() as Material[]) {
        for (const value of Object.values(look)) if (value instanceof Texture) value.dispose();
        look.dispose();
      }
      if (one instanceof InstancedMesh) one.dispose();
    });
    for (const one of [this.hero, this.near, this.far, this.hunter, this.shoal]) one?.dispose();
    this.stage.dispose();
  }
}

/** A trilobite where the mud has it lie. */
function crawling(x: number, y: number, heading: number, size: number, { roll = 0, steps = 0, walks = 0, dug = 0, wobble = 0 }): Crawling {
  const half = 0.4 * size;
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  const [ahead, behind, left, right] = [FLOOR.high(x + half * c, y + half * s), FLOOR.high(x - half * c, y - half * s), FLOOR.high(x - half * s, y + half * c), FLOOR.high(x + half * s, y - half * c)];
  const [along, across] = [(ahead - behind) / (2 * half), (left - right) / (2 * half)];
  return { at: [x, y, Math.max(FLOOR.high(x, y), (ahead + behind) / 2)], heading: heading + wobble, up: [-(along * c - across * s), -(along * s + across * c), 1], size, roll, steps, walks, dug };
}

/** What all the light and the shadows are drawn around. */
const MIDDLE = new Vector3(0, 0, FLOOR.high(0, 0) + 0.2);
const UP = new Vector3(0, 0, 1);
const [AT, HUNTS, MOUTH, SWIMS, WAY, GAP, SIZE] = Array.from({ length: 7 }, () => new Vector3()) as [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
const [PLACE, TURN] = [new Matrix4(), new Quaternion()];
