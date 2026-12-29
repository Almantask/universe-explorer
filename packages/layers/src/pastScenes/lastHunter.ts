import { Color, Group, InstancedMesh, Mesh, Points, SkinnedMesh, Texture, Vector3, type BufferGeometry, type DataTexture, type Material, type WebGLRenderer } from 'three';
import type { ViewState } from '@universe/engine';
import type { Weather } from './air';
import { chance, mix, rough, smooth } from './chance';
import { fightAt, FIGHT_LASTS, FLYERS, flyerIs, HUNTER_GAIT, hunterIs, hunterSteps, preyIs, preySteps, PREY_GAIT } from './fight';
import { foothold, type Footstep, type Standpoint } from './gait';
import { scaleSheet } from './hide';
import { Horned, HORNED_FEET } from './horned';
import { Hunter, HUNTER_FEET } from './hunter';
import { Kicks, type Kick } from './kicks';
import { groundMesh, skyMesh, waterMesh, type Land } from './land';
import { leafSheet } from './leaves';
import { motes } from './motes';
import type { PastScene, PastSceneOptions } from './pastScene';
import { broadTree, cycad, cycadTrunk, deadFern, ferns, litter, magnolia, palmetto, planted, plantLooks, redwood, tuft, type Standing, type Tree } from './plants';
import { skinShape, type Foothold } from './rig';
import { sculpted } from './sculpted';
import { light, Stage } from './stage';
import { GLIDING, Winged } from './winged';
import { woods, type Woods } from './woods';

/** How far north the middle of the river is. */
const river = (x: number) => -27 + 4 * Math.sin(x * 0.028 + 0.4) + 60 * Math.sin(x * 0.0026) * smooth(Math.abs(x), 30, 200);
const WIDE = 12;
const offRiver = (x: number, y: number) => Math.abs(y - river(x)) / Math.hypot(1, (river(x + 1) - river(x - 1)) / 2);
/** From 0 to 1, how open the ground is where they fight. */
const open = (x: number, y: number) => {
  const far = Math.hypot((x + 1) / 1.35, y + 3) + 3.5 * (rough(x * 0.14 + 3, y * 0.14, 3) - 0.5);
  // The way that the hunter comes, and goes.
  const path = Math.abs(x - 6.5 - 0.27 * (y - 22)) + 1.2 * rough(x * 0.3, y * 0.3, 2);
  return Math.max(smooth(far, 21, 14.5), smooth(path, 3.4, 1.8) * smooth(y, 5, 12) * smooth(y, 44, 36));
};

const LAND: Land = {
  high(x, y) {
    const off = offRiver(x, y);
    const plain = 1.35 + 1.1 * (rough(x * 0.02 + 40, y * 0.02, 4) - 0.45) * (1 - 0.7 * open(x, y)) + 0.22 * (rough(x * 0.19, y * 0.19, 3) - 0.5);
    const bank = smooth(off, WIDE * 0.4, WIDE * 1.0 + 5 * rough(x * 0.06, y * 0.06, 2));
    const far = Math.hypot(x, y);
    const rise = smooth(far, 1800, 8000) * (60 + 1200 * rough(x * 0.0003 + 17, y * 0.0003, 6) ** 2.8) + smooth(far, 200, 1500) * 14 * rough(x * 0.004 + 9, y * 0.004, 3);
    return mix(-1.4, plain, bank) + rise * smooth(off, 60, 700);
  },
  green: (x, y) => smooth(rough(x * 0.06 + 11, y * 0.06, 3), 0.26, 0.5) * smooth(offRiver(x, y), WIDE * 0.85, WIDE * 1.4) * (1 - 0.55 * open(x, y)),
};
/** From 0 to 1, how much grows there. What stood where they fight is trodden down. */
const grows = (x: number, y: number) => LAND.green(x, y) * (1 - open(x, y)) ** 2;

const WEATHER: Weather = { sun: [-0.78, -0.5, 0.4], sunlight: light('#ffd9a6', 3.3), zenith: light('#7a9ccf', 0.78), horizon: light('#e6d2b6', 0.9), below: light('#8f7650', 0.42), haze: 0.0011, hazeHigh: 160, clouds: 0.56, exposure: 0.66 };
const DRY = new Color(1.2, 1.05, 0.7);
const YOUNG = new Color(0.9, 1.12, 0.74);
const DEEP = new Color(0.72, 0.84, 0.8);

const FEET_UP = { ball: 0.13, lifts: 0.42, rolls: 1.05 };
const [HIND_UP, FRONT_UP] = [{ ball: 0.14, lifts: 0.22, rolls: 0.75 }, { ball: 0.13, lifts: 0.22, rolls: 0.6 }];

/** 67 million years ago, in what is now Montana: the last great hunter, prey that fights back, and flying reptiles as tall as giraffes. */
export class LastHunter implements PastScene {
  readonly group: Group;
  readonly weather = WEATHER;
  private readonly gl: WebGLRenderer;
  private readonly stage: Stage;
  private readonly sky: Mesh;
  private readonly dust: Kicks;
  private far: Woods | null = null;
  private hunter: Hunter | null = null;
  private prey: Horned | null = null;
  private readonly flyers: Winged[] = [];
  private readonly holds: { hunter: Foothold[]; prey: Foothold[] } = { hunter: HUNTER_GAIT.feet.map(emptyHold), prey: PREY_GAIT.feet.map(emptyHold) };

  /** Takes some seconds, but never long at once: `rest` lets the page draw in between. */
  static async make(options: PastSceneOptions): Promise<LastHunter> {
    const { sparing, rest } = options;
    const beasts = Promise.all([
      sculpted({ beast: 'trex', coarse: sparing ? 1.9 : 1 }),
      sculpted({ beast: 'triceratops', coarse: sparing ? 2.1 : 1.05 }),
      sculpted({ beast: 'pterosaur', coarse: sparing ? 1.9 : 1.1 }),
    ]);
    const sheet = leafSheet(sparing ? 1024 : 2048);
    await rest();
    const scene = new LastHunter(options);
    await rest();
    scene.addLand(sparing);
    await rest();
    await scene.addPlants(sheet, sparing, rest);
    const [trex, triceratops, pterosaur] = await beasts;
    const scales = scaleSheet(sparing ? 512 : 1024);
    await rest();
    const { air, group } = scene.stage;
    scene.hunter = new Hunter(trex.map(skinShape), scales, air);
    scene.prey = new Horned(triceratops.map(skinShape), scales, air);
    const shapes = pterosaur.map(skinShape);
    for (let i = 0; i < FLYERS; i++) scene.flyers.push(new Winged(shapes, scales, air));
    group.add(scene.hunter.rig.group, scene.prey.rig.group, ...scene.flyers.map(({ rig }) => rig.group));
    return scene;
  }

  private constructor({ gl, grains, sparing }: PastSceneOptions) {
    this.gl = gl;
    this.stage = new Stage({ gl, grains, sparing, weather: WEATHER });
    const { air, group } = this.stage;
    this.group = group;
    this.sky = skyMesh(air);
    this.stage.shade(new Vector3(-1, 1, 2), 30);
    this.dust = new Kicks(kicks(), FIGHT_LASTS, air, sparing ? { dust: 3, clods: 7 } : {});
    group.add(this.sky, this.dust.mesh, motes(air, sparing ? 250 : 700));
  }

  private addLand(sparing: boolean): void {
    const { air, group } = this.stage;
    const line = Array.from({ length: 240 }, (_, i) => (i - 120) * (5 + Math.abs(i - 120) * 0.12)).map((x) => [x, river(x)] as const);
    group.add(groundMesh(LAND, air, { rings: sparing ? 76 : 170, sectors: sparing ? 112 : 256, middle: [-1, -3], far: 16_000 }), waterMesh(air, LAND, line, 2.6 * WIDE));
  }

  private async addPlants(sheet: DataTexture, sparing: boolean, rest: () => Promise<void>): Promise<void> {
    const { air, group } = this.stage;
    const { leaves, wood } = plantLooks(sheet, air);
    const random = chance(67);
    const add = (shape: BufferGeometry, all: readonly Standing[], look = leaves, shadows = true) => {
      if (all.length > 0) group.add(planted(shape, look, all, shadows));
    };
    const plain = (all: readonly Standing[]) => all.map((one) => ({ ...one, tint: new Color(1, 1, 1) }));
    const stand = (x: number, y: number, size: number, sink = 0): Standing => {
      const pale = random();
      const tint = new Color(1, 1, 1).lerp(pale < 0.25 ? DRY : pale < 0.62 ? YOUNG : DEEP, 0.75 * random()).multiplyScalar(0.78 + 0.4 * random());
      return { at: [x, y, LAND.high(x, y) - sink], size, round: 6.283 * random(), lean: 0.12 * (random() - 0.5), tint };
    };
    /** Places from near to far, thinner the farther, where `likely` says how likely something is to stand there. */
    const scatter = (count: number, from: number, to: number, likely: (x: number, y: number) => number, each: (x: number, y: number, away: number) => void) => {
      for (let i = 0; i < count; i++) {
        const away = from + (to - from) * random() ** 0.8;
        const turn = 6.283 * random();
        const [x, y] = [away * Math.cos(turn), away * Math.sin(turn)];
        if (likely(x, y) > random()) each(x, y, away);
      }
    };
    const much = sparing ? 0.3 : 1;

    // Below the trees: ferns, low palms, bushes in flower and cycads.
    const fernShapes = ferns();
    const fernsAt: Standing[][] = fernShapes.map(() => []);
    scatter(sparing ? 2600 : 6500, 12, sparing ? 48 : 62, (x, y) => 0.85 * grows(x, y), (x, y, away) => {
      const kind = sparing ? (away < 22 ? 3 : 4) : away < 23 ? Math.floor(random() * 3) : away < 36 ? 3 : 4;
      fernsAt[kind]!.push(stand(x, y, 0.45 + 0.7 * random() ** 2, 0.03));
    });
    scatter(sparing ? 1000 : 4200, 50, 220, (x, y) => 0.7 * LAND.green(x, y), (x, y) => fernsAt[4]!.push(stand(x, y, 0.8 + 0.8 * random())));
    // Small ones that come up again wherever it is open.
    scatter(3200 * much, 0, 30, (x, y) => 0.22 * smooth(offRiver(x, y), 13, 17), (x, y) => fernsAt[sparing ? 4 : 3]!.push(stand(x, y, 0.13 + 0.25 * random() ** 1.5, 0.01)));
    fernShapes.forEach((shape, i) => add(shape, fernsAt[i]!, leaves, i < (sparing ? 3 : 4)));
    const [palms, bushes, cycads, dead, flat, reeds] = [[], [], [], [], [], []] as Standing[][];
    scatter(700 * much, 17, 60, (x, y) => 0.5 * grows(x, y) * smooth(rough(x * 0.09, y * 0.09 + 5, 2), 0.45, 0.6), (x, y) => palms!.push(stand(x, y, 0.8 + 0.8 * random(), 0.05)));
    scatter(420 * much, 18, 70, (x, y) => 0.6 * grows(x, y) * smooth(rough(x * 0.07 + 9, y * 0.07, 2), 0.48, 0.62), (x, y) => bushes!.push(stand(x, y, 1.1 + 1.1 * random(), 0.05)));
    scatter(60, 20, 55, (x, y) => 0.4 * grows(x, y), (x, y) => cycads!.push(stand(x, y, 0.8 + 0.5 * random())));
    scatter(700 * much, 0, 42, (x, y) => 0.3 * smooth(offRiver(x, y), 13, 17), (x, y) => dead!.push(stand(x, y, 0.35 + 0.4 * random(), 0.04)));
    scatter(2600 * much, 0, 44, (x, y) => smooth(offRiver(x, y), 13, 18) * (0.32 + 0.6 * LAND.green(x, y)), (x, y) => flat!.push(stand(x, y, 0.5 + 0.8 * random())));
    scatter(8000 * much, 10, 120, (x, y) => (Math.abs(LAND.high(x, y) + 0.02) < 0.26 ? 0.9 * smooth(rough(x * 0.09 + 2, y * 0.09, 2), 0.46, 0.6) * smooth(Math.hypot(x + 4, y + 18), 8, 13) : 0), (x, y) => reeds!.push(stand(x, y, 0.7 + 0.7 * random())));
    add(palmetto(sparing ? 2 : 4), palms!);
    add(magnolia(sparing ? 34 : 90), bushes!);
    add(cycad(sparing ? 4 : 6), cycads!);
    add(cycadTrunk(), plain(cycads!), wood);
    add(deadFern(), dead!);
    add(litter(), flat!, leaves, false);
    add(tuft('grass', 0.95, 0.5, 3), reeds!);
    await rest();

    // Trees around the open ground, each with branches of its own.
    const broad = [21, 22, 23].map((seed) => broadTree(seed, 19, sparing ? 380 : 1350));
    const tall = [31, 32].map((seed) => redwood(seed, 34, sparing ? { whorls: 20, each: 5, parts: 1 } : { whorls: 30, each: 6, parts: 2 }));
    await rest();
    const kinds: Tree[] = [...broad, ...tall];
    const at: Standing[][] = kinds.map(() => []);
    for (const [kind, x, y, size] of NEAR_TREES) at[kind]!.push(stand(x, y, size, 0.15));
    kinds.forEach(({ leaves: crown, wood: trunk }, i) => {
      add(crown, at[i]!);
      add(trunk, plain(at[i]!), wood);
    });

    // And all those behind them, as pictures.
    const models = [...broad.map((tree) => ({ ...tree, high: 20, wide: 19 })), ...tall.map((tree) => ({ ...tree, high: 35, wide: 14 }))];
    const all: (Standing & { kind: number })[] = [];
    const wooded = (x: number, y: number) => {
      const beside = offRiver(x, y);
      if (beside < WIDE * 1.35 || open(x, y) > 0.05 || Math.hypot(x, y) < 36) return 0;
      if (Math.hypot(x, y) < 900 && clear(x, y)) return 0;
      return Math.max(0.3, smooth(rough(x * 0.006 + 3, y * 0.006 + 8, 4), 0.36, 0.5));
    };
    const grown = () => 0.5 + 0.75 * random() ** 1.3;
    const some = () => (random() < 0.72 ? Math.floor(3 * random()) : 3 + Math.floor(2 * random()));
    // Their pictures have no shadows of their own.
    const beyond = (x: number, y: number, size: number, sink: number) => {
      const one = stand(x, y, size, sink);
      one.tint!.multiplyScalar(0.66);
      return { ...one, kind: some() };
    };
    scatter(5200 * (sparing ? 0.45 : 1), 36, 460, (x, y) => 0.7 * wooded(x, y), (x, y) => all.push(beyond(x, y, grown(), 0.3)));
    scatter(26_000 * much, 300, 3200, wooded, (x, y) => all.push(beyond(x, y, 0.2 + grown(), 0.4)));
    this.far = woods(this.gl, models, sheet, all, air);
    group.add(this.far.mesh);
  }

  update(view: ViewState, breeze: number, share: number): void {
    const on = fightAt(share);
    this.stage.update(view, breeze);
    this.sky.position.copy(view.local.position);
    this.dust.update(on * FIGHT_LASTS);
    this.poseHunter(on, breeze);
    this.posePrey(on, breeze);
    this.flyers.forEach((flyer, i) => {
      const { x, y, z, heading, folded, strong, climb, bank, turn, nod, walks, steps } = flyerIs(i, on);
      AT.set(x, y, mix(z, LAND.high(x, y), smooth(folded, 0.5, 1)));
      flyer.pose(AT, heading, { ...GLIDING, folded, strong, climb, bank, turn, nod, walks, steps, beat: on * FIGHT_LASTS * 1.05 + 0.31 * i, raised: 0.14 + 0.03 * Math.sin(0.8 * breeze + 2 * i), bite: 0.05 * smooth(nod, 0.6, 0.9) }, breeze + 5.1 * i);
    });
  }

  private poseHunter(on: number, breeze: number): void {
    const { x, y, heading, does } = hunterIs(on);
    // Its body goes over the ground more evenly than its feet.
    const body = { x, y, z: levelAt(x, y), heading };
    const feet = this.holds.hunter;
    HUNTER_GAIT.feet.forEach((foot, i) => put(hunterSteps.foot(foot, on), body, FEET_UP, feet[i]!, HUNTER_FEET[i]![2]));
    this.hunter!.pose(AT.set(x, y, body.z), heading, { ...does, feet: feet as [Foothold, Foothold], gone: hunterSteps.gone(on), going: hunterSteps.going(on), blink: 0 } as Parameters<Hunter['pose']>[2], breeze);
  }

  private posePrey(on: number, breeze: number): void {
    const { x, y, heading, does } = preyIs(on);
    const body = { x, y, z: levelAt(x, y), heading };
    const feet = this.holds.prey;
    PREY_GAIT.feet.forEach((foot, i) => put(preySteps.foot(foot, on), body, i % 2 ? FRONT_UP : HIND_UP, feet[i]!, HORNED_FEET[i]![2]));
    this.prey!.pose(AT.set(x, y, body.z), heading, { ...does, feet, gone: preySteps.gone(on), going: preySteps.going(on), blink: 0 } as Parameters<Horned['pose']>[2], breeze);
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
const AT = new Vector3();
const HOLD = { x: 0, y: 0, z: 0, heel: 0, toes: 0, turn: 0 };
const emptyHold = (): Foothold => ({ at: new Vector3(), heel: 0, toes: 0, turn: 0 });

/** How high the ground is around a place. */
const levelAt = (x: number, y: number) => (LAND.high(x + 1.2, y) + LAND.high(x - 1.2, y) + LAND.high(x, y + 1.2) + LAND.high(x, y - 1.2)) / 4;

function put(step: Footstep, body: Standpoint, how: typeof FEET_UP, out: Foothold, ball: number): void {
  foothold(step, body, LAND.high(step.x, step.y), { ...how, ball }, HOLD);
  out.at.set(HOLD.x, HOLD.y, HOLD.z);
  Object.assign(out, { heel: HOLD.heel, toes: HOLD.toes, turn: HOLD.turn });
}

/** What their feet throw up, the more the faster they are. */
function kicks(): Kick[] {
  const all: Kick[] = [];
  for (const [steps, gait, heavy] of [[hunterSteps, HUNTER_GAIT, 0.24], [preySteps, PREY_GAIT, 0.3]] as const) {
    for (const foot of gait.feet) {
      for (const { on, x, y, speed } of steps.landings(foot)) {
        const much = heavy * speed;
        if (much > 0.12) all.push({ on, at: [x, y, LAND.high(x, y)], much, way: Math.atan2(y - steps.foot(foot, on - 0.004).y, x - steps.foot(foot, on - 0.004).x) + Math.PI });
      }
    }
  }
  return all;
}

/** Which tree, where, and how large. */
const NEAR_TREES: readonly (readonly [kind: number, x: number, y: number, size: number])[] = [
  [0, 1.5, 27, 1], [1, 17.5, 25, 1.05], [3, 14.5, 33, 1], [2, -9, 25.5, 0.95], [4, -15, 31, 0.95], [0, -21, 20, 1.1], [1, -29, 13, 1], [3, -33, 22, 1.05], [2, 27, 19, 1.1], [4, 24, 30, 0.9], [0, 34, 9, 1], [1, 5, 37, 1.1],
  [2, 19, 42, 1], [3, -3, 41, 1.1], [0, -22, 33, 1], [1, 36, 27, 1.05], [2, -38, 4, 0.95], [0, 41, -3, 0.9], [4, -27, 42, 1], [2, 30, 41, 1.05], [1, -14, 44, 1], [3, 44, 18, 1.1], [2, -43, 17, 1.1], [0, 11, 50, 1],
];
/** Where the view comes down and goes up again. No tree is to stand there. */
const clear = (x: number, y: number): boolean => x > -44 && x < 34 && y > -66 && y < -20;
