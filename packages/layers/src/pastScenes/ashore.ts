import { Color, Group, InstancedMesh, Mesh, Points, SkinnedMesh, Texture, Vector3, type BufferGeometry, type DataTexture, type Material, type WebGLRenderer } from 'three';
import type { ViewState } from '@universe/engine';
import type { Weather } from './air';
import { along, ASHORE, crawlAt, CRAWL_LASTS, crawlerOn, goneAt, inland, logAt, logThick, WADER_GAIT, waderIs, waderSteps } from './crawl';
import { chance, mix, rough, smooth } from './chance';
import { foothold } from './gait';
import { scaleSheet } from './hide';
import { Kicks, type Kick } from './kicks';
import { groundMesh, skyMesh } from './land';
import { leafSheet } from './leaves';
import { Millipede } from './millipede';
import { motes } from './motes';
import type { PastScene, PastSceneOptions } from './pastScene';
import { archaeopteris, clubmoss, driftwood, ferns, litter, planted, plantLooks, Shape, treeFern, trunk, tuft, type Standing, type Tree } from './plants';
import { skinShape, type Foothold } from './rig';
import { sculpted } from './sculpted';
import { mud, Shallows, trailSheet, type Touch, type Trail } from './shallows';
import { light, Stage } from './stage';
import { Wader, WADER_FEET } from './wader';
import { woods, type Woods } from './woods';

const WEATHER: Weather = { sun: [0.84, -0.46, 0.27], sunlight: light('#ffc68a', 3.5), zenith: light('#7391c6', 0.66), horizon: light('#f0cfa6', 0.92), below: light('#8a6c48', 0.4), haze: 0.0046, hazeHigh: 17, clouds: 0.5, exposure: 0.7 };
const PALE = new Color(1.15, 1.1, 0.72);
const DEEP = new Color(0.72, 0.86, 0.72);

/** When it has gone so far, as a share. */
function whenGone(s: number): number {
  let [low, high] = [0, 1];
  if (goneAt(1) < s) return 9;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (goneAt(middle) < s) low = middle;
    else high = middle;
  }
  return high;
}

/** What it leaves in the mud: where its belly slid, where its tail swept, and where its fins pressed. */
function trail(): Trail {
  const dents: Trail['dents'][number][] = [];
  for (let s = 9.6; s < 13.4; s += 0.035) {
    const { x, y, heading } = along(s);
    if (inland(x, y) < 0.02) continue;
    dents.push({ at: [x, y], turn: heading, long: 0.07, wide: 0.115 + 0.012 * Math.sin(9 * s), deep: 0.009, on: whenGone(s - 0.25) });
    const sweep = 0.055 * Math.sin(2 * Math.PI * (waderSteps.gone(whenGone(s + 0.9)) || 0) - 2.5);
    dents.push({ at: [x - sweep * Math.sin(heading), y + sweep * Math.cos(heading)], turn: heading + 0.3 * Math.cos(9 * s), long: 0.05, wide: 0.022, deep: 0.017, on: whenGone(s + 0.9) });
  }
  WADER_GAIT.feet.forEach((foot, i) => {
    const hind = i > 1;
    for (const { on, x, y } of waderSteps.landings(foot)) {
      if (inland(x, y) < 0.03 || on < 0.42) continue;
      const turn = along(goneAt(on)).heading + (i % 2 ? -1 : 1) * SPREAD;
      const ahead = hind ? 0.05 : 0.08;
      dents.push({ at: [x + ahead * Math.cos(turn), y + ahead * Math.sin(turn)], turn, long: hind ? 0.075 : 0.13, wide: hind ? 0.06 : 0.1, deep: hind ? 0.012 : 0.016, on, rays: true });
    }
  });
  return { from: [-3, -2.6], wide: 6, dents };
}

/** What touches the water, and throws up drops. */
function touches(): { rings: Touch[]; drops: Kick[] } {
  const rings: Touch[] = [];
  const drops: Kick[] = [];
  // Its nose and its tail while it swims.
  for (let on = 0; on < 0.43; on += 0.0085) {
    const { x, y, heading } = waderIs(on);
    rings.push({ at: [x + 1.05 * Math.cos(heading), y + 1.05 * Math.sin(heading)], when: on * CRAWL_LASTS, much: 0.15 });
    if (Math.round(on / 0.0085) % 3 === 0) rings.push({ at: [x - 1.1 * Math.cos(heading), y - 1.1 * Math.sin(heading)], when: on * CRAWL_LASTS + 0.1, much: 0.13 });
  }
  // Water runs off its chin once its head comes up.
  for (let on = 0.41; on < 0.62; on += 0.0045) {
    const is = waderIs(on);
    const [ahead, left] = [0.8 + 0.3 * ((on * 733) % 1), 0.16 * (((on * 977) % 1) - 0.5)];
    const [x, y] = [is.x + ahead * Math.cos(is.heading) - left * Math.sin(is.heading), is.y + ahead * Math.sin(is.heading) + left * Math.cos(is.heading)];
    const high = is.z + 0.08 + 0.5 * is.tip;
    const falls = Math.sqrt(Math.max(0, high) / 4.9);
    drops.push({ on, at: [x, y, high], much: 0.05, way: 0 });
    if (inland(x, y) < 0) rings.push({ at: [x, y], when: on * CRAWL_LASTS + falls + 0.12, much: 0.05 });
  }
  for (const foot of WADER_GAIT.feet) {
    for (const { on, x, y } of waderSteps.landings(foot)) {
      if (on < 0.41 || inland(x, y) > 0.05) continue;
      rings.push({ at: [x, y], when: on * CRAWL_LASTS, much: 0.13 });
      drops.push(...[0, 1, 2].map((k) => ({ on: on + 0.0006 * k, at: [x, y, 0.01] as const, much: 0.34, way: 2.1 * k })));
    }
  }
  // Now and then an insect or a small fish, somewhere else.
  const random = chance(91);
  for (let i = 0; i < 26; i++) {
    const at = [-9 + 17 * random(), -1 - 9 * random()] as const;
    if (inland(...at) < -0.3) rings.push({ at, when: random() * CRAWL_LASTS, much: 0.05 });
  }
  return { rings, drops };
}

/** How far its hands are turned outwards, in radians. */
const SPREAD = 0.95;

/** 375 million years ago, in what is now the north of Canada: a fish with wrists pushes itself out of the water. */
export class Ashore implements PastScene {
  readonly group: Group;
  readonly weather = WEATHER;
  private readonly gl: WebGLRenderer;
  private readonly stage: Stage;
  private readonly sky: Mesh;
  private readonly water: Shallows;
  private readonly drops: Kicks;
  private readonly on = { value: 0 };
  private readonly millipede: Millipede;
  private wader: Wader | null = null;
  private far: Woods | null = null;
  private readonly feet: Foothold[] = WADER_GAIT.feet.map(() => ({ at: new Vector3(), heel: 0, toes: 0, turn: 0 }));

  static async make(options: PastSceneOptions): Promise<Ashore> {
    const { sparing, rest } = options;
    const body = sculpted({ beast: 'tiktaalik', coarse: sparing ? 1.9 : 1 });
    const sheet = leafSheet(sparing ? 1024 : 2048, ['fan', 'stems', 'fern', 'horsetail', 'clubmoss', 'litter', 'deadFern']);
    await rest();
    const scene = new Ashore(options);
    await rest();
    await scene.addPlants(sheet, sparing, rest);
    const scales = scaleSheet(sparing ? 512 : 1024);
    await rest();
    const { air, group } = scene.stage;
    scene.wader = new Wader((await body).map(skinShape), scales, air);
    group.add(scene.wader.rig.group);
    return scene;
  }

  private constructor({ gl, grains, sparing }: PastSceneOptions) {
    this.gl = gl;
    this.stage = new Stage({ gl, grains, sparing, weather: WEATHER });
    const { air, group } = this.stage;
    this.group = group;
    this.sky = skyMesh(air);
    const pressed = trail();
    const { rings, drops } = touches();
    const fine = sparing ? { rings: 78, sectors: 112 } : { rings: 180, sectors: 256 };
    const ground = groundMesh(ASHORE, air, { ...fine, middle: [0, 0.4], far: 9000, steep: 9.6, painted: mud(trailSheet(pressed, sparing ? 512 : 1024), pressed, this.on) });
    this.water = new Shallows(air, ASHORE, rings, { ...fine, rings: Math.round(fine.rings * 0.8), middle: [-1, -2.5], far: 9000 });
    this.drops = new Kicks(drops, CRAWL_LASTS, air, { dust: 0, clods: sparing ? 5 : 11, size: 0.2, spread: 0.07, drops: true });
    this.millipede = new Millipede(air);
    group.add(this.sky, ground, this.water.mesh, this.drops.mesh, this.millipede.group, motes(air, sparing ? 250 : 700, 6));
  }

  private async addPlants(sheet: DataTexture, sparing: boolean, rest: () => Promise<void>): Promise<void> {
    const { air, group } = this.stage;
    const { leaves, wood } = plantLooks(sheet, air);
    const random = chance(375);
    const add = (shape: BufferGeometry, all: readonly Standing[], look = leaves, shadows = true) => {
      if (all.length > 0) group.add(planted(shape, look, all, shadows));
    };
    const plain = (all: readonly Standing[]) => all.map((one) => ({ ...one, tint: new Color(1, 1, 1) }));
    const stand = (x: number, y: number, size: number, sink = 0): Standing => {
      const tint = new Color(1, 1, 1).lerp(random() < 0.4 ? PALE : DEEP, 0.8 * random()).multiplyScalar(0.78 + 0.4 * random());
      return { at: [x, y, ASHORE.high(x, y) - sink], size, round: 6.283 * random(), lean: 0.14 * (random() - 0.5), tint };
    };
    const scatter = (count: number, from: number, to: number, likely: (x: number, y: number) => number, each: (x: number, y: number, away: number) => void) => {
      for (let i = 0; i < count; i++) {
        const away = from + (to - from) * random() ** 0.8;
        const turn = 6.283 * random();
        const [x, y] = [away * Math.cos(turn), away * Math.sin(turn)];
        if (likely(x, y) > random()) each(x, y, away);
      }
    };
    const much = sparing ? 0.6 : 1.6;
    /** Its own way, and where the view comes along, stays free. */
    const free = (x: number, y: number) => smooth(Math.hypot((x - 0.4) / 1.7, y - 1.6), 2.0, 3.2);

    // Along the edge of the water: stems without leaves, horsetails, and creeping plants. Then ferns.
    const [stems, reeds, low, flat] = [[], [], [], []] as Standing[][];
    scatter(1500 * much, 1.6, 22, (x, y) => 0.8 * free(x, y) * smooth(inland(x, y), 0.5, 1.6) * smooth(inland(x, y), 9, 4) * smooth(rough(x * 0.35 + 2, y * 0.35, 2), 0.46, 0.6), (x, y) => stems!.push(stand(x, y, 0.22 + 0.24 * random(), 0.01)));
    scatter(2600 * much, 3, 60, (x, y) => free(x, y) * smooth(Math.abs(inland(x, y) - 0.1), 1.3, 0.3) * smooth(rough(x * 0.12 + 20, y * 0.12, 2), 0.47, 0.6), (x, y) => reeds!.push(stand(x, y, 0.55 + 0.6 * random(), 0.05)));
    scatter(2600 * much, 2, 26, (x, y) => 0.75 * free(x, y) * smooth(inland(x, y), 1.4, 4), (x, y) => low!.push(stand(x, y, 0.35 + 0.5 * random(), 0.01)));
    scatter(1100 * much, 1, 30, (x, y) => 0.6 * smooth(inland(x, y), 1.2, 4) * smooth(Math.hypot(x, y - 1.6), 1.6, 3), (x, y) => flat!.push(stand(x, y, 0.3 + 0.5 * random())));
    add(tuft('stems', 1.0, 0.75, sparing ? 2 : 4), stems!);
    add(tuft('horsetail', 1.35, 0.45, 3), reeds!);
    add(clubmoss(sparing ? 1 : 2), low!, leaves, false);
    add(litter(), flat!, leaves, false);
    const shapes = ferns();
    const at: Standing[][] = shapes.map(() => []);
    scatter(4600 * much, 5, 60, (x, y) => 0.9 * free(x, y) * smooth(inland(x, y), 3.4, 7) * smooth(rough(x * 0.16, y * 0.16 + 8, 2), 0.36, 0.56), (x, y, away) => at[sparing ? (away < 14 ? 3 : 4) : away < 15 ? Math.floor(random() * 3) : away < 30 ? 3 : 4]!.push(stand(x, y, 0.4 + 0.75 * random() ** 1.6, 0.03)));
    shapes.forEach((shape, i) => add(shape, at[i]!, leaves, i < 4));
    await rest();

    // Dead wood that has washed up. A millipede walks over the first.
    const dead = new Shape();
    trunk(dead, Array.from({ length: 13 }, (_, i) => ({ at: logAt(-0.5 + 4.9 * (i / 12)), thick: logThick(-0.5 + 4.9 * (i / 12)) })), 18, { dark: 0.72 });
    trunk(dead, [[-7.2, 0.6, 0.32], [-5.7, -1.0, 0.13], [-4.7, -2.2, -0.05], [-3.9, -3.2, -0.3]].map(([x, y, z], i) => ({ at: [x!, y!, z!] as const, thick: 0.17 - 0.03 * i })), 14, { dark: 0.6 });
    trunk(dead, [[-5.7, -1.0, 0.16], [-5.2, -0.7, 0.5], [-5.0, -0.75, 0.95]].map(([x, y, z], i) => ({ at: [x!, y!, z!] as const, thick: 0.055 - 0.022 * i })), 7, { dark: 0.6 });
    trunk(dead, [[3.1, -0.7, 0.1], [4.4, -1.7, 0.18], [6.6, -3.0, 0.1], [8.4, -4.0, -0.35]].map(([x, y, z], i) => ({ at: [x!, y!, z!] as const, thick: 0.23 - 0.03 * i })), 16, { dark: 0.62 });
    for (const [x, y, z, tx, ty, tz] of [[4.6, -1.8, 0.25, 4.2, -2.4, 1.05], [5.6, -2.4, 0.22, 6.2, -1.9, 0.95], [6.3, -2.8, 0.2, 6.0, -3.5, 0.7]] as const) trunk(dead, [{ at: [x, y, z], thick: 0.06 }, { at: [mix(x, tx, 0.55), mix(y, ty, 0.45), mix(z, tz, 0.6)], thick: 0.04 }, { at: [tx, ty, tz], thick: 0.012 }], 7, { dark: 0.62 });
    group.add(driftwood(dead, air));

    // The first forests: Archaeopteris, and taller ones without real leaves between them.
    const trees: Tree[] = [71, 72, 73].map((seed) => archaeopteris(seed, 13, sparing ? { whorls: 9, each: 3, sprays: 4 } : { whorls: 19, each: 5, sprays: 8 }));
    await rest();
    const crowned = treeFern(6.5, sparing ? 3 : 6, 'horsetail');
    const kinds: Tree[] = [...trees, crowned];
    const places: Standing[][] = kinds.map(() => []);
    for (const [kind, x, y, size] of NEAR_TREES) places[kind]!.push(stand(x, y, size, 0.12));
    kinds.forEach(({ leaves: crown, wood: stem }, i) => {
      add(crown, places[i]!);
      add(stem, plain(places[i]!), wood);
    });
    const models = [...trees.map((tree) => ({ ...tree, high: 14, wide: 8.5 })), { ...crowned, high: 8.2, wide: 5.6 }];
    const all: (Standing & { kind: number })[] = [];
    const beyond = (x: number, y: number, size: number) => {
      const one = stand(x, y, size, 0.2);
      one.tint!.multiplyScalar(0.72);
      return { ...one, kind: random() < 0.72 ? Math.floor(3 * random()) : 3 };
    };
    const wooded = (x: number, y: number) => (ASHORE.high(x, y) > 0.35 ? 1 : 0);
    scatter(2600 * (sparing ? 0.5 : 1), 27, 260, (x, y) => 0.75 * wooded(x, y) * smooth(Math.abs(inland(x, y)), 5, 13), (x, y) => all.push(beyond(x, y, 0.5 + 0.75 * random())));
    scatter(15_000 * much, 170, 2600, wooded, (x, y) => all.push(beyond(x, y, 0.6 + 0.8 * random())));
    this.far = woods(this.gl, models, sheet, all, air);
    group.add(this.far.mesh);
  }

  update(view: ViewState, breeze: number, share: number): void {
    const on = crawlAt(share);
    this.on.value = on;
    const { local } = view;
    // Fine shadows when one is near.
    MIDDLE.lerpVectors(IN_WATER, ON_LAND, smooth(on, 0.62, 0.84));
    const least = Math.min(26, Math.max(3.2, 1.15 * local.position.distanceTo(MIDDLE)));
    this.stage.shade(MIDDLE, least, 2.2);
    this.stage.update(view, breeze);
    this.sky.position.copy(local.position);
    this.water.update(on * CRAWL_LASTS);
    this.drops.update(on * CRAWL_LASTS);
    this.millipede.pose(crawlerOn(on), (s, out) => {
      out.place.set(...logAt(s));
      out.up.set(0, 0.12, 1).normalize();
      out.place.addScaledVector(out.up, logThick(s) * 0.985);
    });
    this.poseWader(on, breeze);
  }

  private poseWader(on: number, breeze: number): void {
    const { x, y, z, heading, slope, ...does } = waderIs(on);
    const body = { x, y, z, heading };
    WADER_GAIT.feet.forEach((foot, i) => {
      const side = i % 2 ? -1 : 1;
      const hold = this.feet[i]!;
      const step = waderSteps.foot(foot, on);
      foothold(step, body, ASHORE.high(step.x, step.y), { ball: 0.02, lifts: 0.09, rolls: 0.8 }, HOLD);
      // While it swims, its fins lie against its body and steer.
      const [rx, ry, rz] = WADER_FEET[i]!;
      const steer = 0.5 * Math.sin(2 * Math.PI * BEATS * goneAt(on) + 1.4 * i);
      const s = does.swims;
      hold.at.set(mix(HOLD.x, rx - 0.12, s), mix(HOLD.y, ry - 0.03 * side, s), mix(HOLD.z, rz + 0.03 + 0.03 * steer, s));
      hold.heel = mix(HOLD.heel, 0.35 + 0.25 * steer, s);
      hold.toes = mix(HOLD.toes, 0.25, s);
      hold.turn = HOLD.turn * (1 - s) + side * mix(SPREAD, 2.2, s);
    });
    this.wader!.pose(AT.set(x, y, z), heading, slope, { ...does, feet: this.feet, beat: BEATS * goneAt(on), gone: waderSteps.gone(on), going: waderSteps.going(on) }, breeze);
  }

  dispose(): void {
    const { stage, far, group } = this;
    group.traverse((one) => {
      if (!(one instanceof Mesh || one instanceof Points)) return;
      one.geometry.dispose();
      for (const look of [one.material].flat() as Material[]) {
        for (const value of Object.values(look)) if (value instanceof Texture) value.dispose();
        look.dispose();
      }
      if (one instanceof InstancedMesh) one.dispose();
      if (one instanceof SkinnedMesh) one.skeleton.dispose();
    });
    far?.dispose();
    stage.dispose();
  }
}

/** Beats of its tail for each metre that it swims. */
const BEATS = 0.95;
const AT = new Vector3();
const [IN_WATER, ON_LAND, MIDDLE] = [new Vector3(-0.2, 0.1, 0.1), new Vector3(-0.3, 2.5, 0.2), new Vector3()];
const HOLD = { x: 0, y: 0, z: 0, heel: 0, toes: 0, turn: 0 };
/** Which tree, where, and how large. */
const NEAR_TREES: readonly (readonly [kind: number, x: number, y: number, size: number])[] = [
  [0, -6.5, 11.5, 1], [1, 4.5, 14, 1.05], [2, 10.5, 9.5, 0.95], [3, -1.5, 13, 1], [0, 15, 15, 1.1], [1, -13, 9, 1.05], [2, -11, 16.5, 1], [3, 7.5, 18, 1.15], [0, 1, 20, 1.1], [1, -19, 13, 1], [2, 20, 8.5, 1], [3, -16, 5.5, 0.9],
  [0, -24, 7, 1.05], [1, 24, 16, 1.1], [2, -5, 24, 1.05], [3, 13, 23, 1.2],
];
