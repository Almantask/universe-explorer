import { Color, Group, InstancedMesh, Matrix4, Mesh, Points, SkinnedMesh, Texture, Vector3, type BufferGeometry, type DataTexture, type Material, type WebGLRenderer } from 'three';
import type { ViewState } from '@universe/engine';
import type { AirUniforms, Weather } from './air';
import { chance, mix, rough, smooth } from './chance';
import { Beast, beastShape, RESTING, type BeastLook, type Doing } from './creature';
import { Flyers } from './flyers';
import { scaleSheet } from './hide';
import { groundMesh, skyMesh, waterMesh, type Land } from './land';
import { leafSheet } from './leaves';
import { motes } from './motes';
import type { PastScene, PastSceneOptions } from './pastScene';
import { bough, clubmoss, cycad, cycadTrunk, deadFern, ferns, litter, monkeyPuzzle, planted, plantLooks, Shape, treeFern, trunk, tuft, type PlantLooks, type Standing } from './plants';
import { sculpted } from './sculpted';
import { light, Stage } from './stage';
import { woods, type Woods } from './woods';

/** How far north the middle of the river is. */
const river = (x: number) => 40 + 11 * Math.sin(x * 0.021 + 0.9) + 70 * Math.sin(x * 0.0023);
const WIDE = 15;
const offRiver = (x: number, y: number) => Math.abs(y - river(x)) / Math.hypot(1, (river(x + 1) - river(x - 1)) / 2);
/** Where the herd has walked, from 0 to 1. Hardly anything is left standing there. */
const trod = (x: number, y: number) => 1 - smooth(Math.abs(y + 1.5 * Math.sin(x * 0.05)) + 2.2 * (rough(x * 0.3, y * 0.3, 2) - 0.5), 2.6, 5.4);

const LAND: Land = {
  high(x, y) {
    const off = offRiver(x, y);
    const plain = 1.25 + 1.7 * (rough(x * 0.018, y * 0.018, 4) - 0.45) + 0.35 * (rough(x * 0.16, y * 0.16, 3) - 0.5) - 0.18 * trod(x, y);
    const bank = smooth(off, WIDE * 0.42, WIDE * 1.05 + 7 * rough(x * 0.05, y * 0.05, 2));
    const far = Math.hypot(x, y);
    const rise = smooth(far, 1500, 7000) * (90 + 1500 * rough(x * 0.00036 + 7, y * 0.00036, 6) ** 2.6) + smooth(far, 200, 1500) * 16 * rough(x * 0.004, y * 0.004, 3);
    return mix(-1.5, plain, bank) + rise * smooth(off, 60, 700);
  },
  green: (x, y) => smooth(rough(x * 0.055 + 31, y * 0.055, 3), 0.32, 0.55) * smooth(offRiver(x, y), WIDE * 0.8, WIDE * 1.35) * (1 - 0.92 * trod(x, y)),
};

/** The place that everything happens around. */
const MIDDLE = [3, -4] as const;
const DRY = new Color(1.25, 1.12, 0.7);
const YOUNG = new Color(0.86, 1.12, 0.72);
const DEEP = new Color(0.72, 0.82, 0.78);

const WEATHER: Weather = { sun: [-0.8, 0.12, 0.4], sunlight: light('#ffcb8e', 3.3), zenith: light('#5b8dd2', 0.66), horizon: light('#f0cfae', 0.9), below: light('#8a6a44', 0.3), haze: 0.00062, hazeHigh: 190, clouds: 0.52, exposure: 0.62 };

/** 150 million years ago: the largest animals that ever walked, on a river plain in what is now North America. */
export class Giants implements PastScene {
  readonly group: Group;
  readonly weather = WEATHER;
  private readonly gl: WebGLRenderer;
  private readonly stage: Stage;
  private readonly sky: Mesh;
  private readonly flyers: Flyers;
  private woods: Woods | null = null;
  private readonly herd: { beast: Beast; act: Act }[] = [];
  private readonly twig = new Group();
  /** Where the twig is while it grows on its tree. */
  private readonly onTree = new Matrix4();
  private looks: PlantLooks | null = null;

  /** Takes some seconds, but never long at once: `rest` lets the page draw in between. */
  static async make(options: PastSceneOptions): Promise<Giants> {
    const { sparing, rest } = options;
    const beasts = Promise.all([
      sculpted({ beast: 'sauropod', young: false, cell: sparing ? 0.14 : 0.06, fine: sparing ? 0.042 : 0.018 }),
      sculpted({ beast: 'sauropod', young: true, cell: sparing ? 0.19 : 0.075, fine: sparing ? 0.07 : 0.03 }),
      sculpted({ beast: 'sauropod', young: false, cell: sparing ? 0.3 : 0.18, fine: null }),
    ]);
    const sheet = leafSheet(sparing ? 1024 : 2048);
    await rest();
    const giants = new Giants(options);
    await rest();
    giants.addLand(sparing);
    await rest();
    giants.addPlants(sheet, sparing);
    const [near, small, far] = await beasts;
    const scales = scaleSheet(sparing ? 512 : 1024);
    await rest();
    giants.addHerd({ near: beastShape(near, false), small: beastShape(small, true), far: beastShape(far, false) }, scales);
    return giants;
  }

  private constructor({ gl, grains, sparing }: PastSceneOptions) {
    this.gl = gl;
    this.stage = new Stage({ gl, grains, sparing, weather: WEATHER });
    const { air, group } = this.stage;
    this.group = group;
    this.sky = skyMesh(air);
    this.flyers = new Flyers(FLIGHTS, air);
    this.stage.shade(new Vector3(0, 0, 2), 34);
    group.add(this.sky, this.flyers.group, motes(air, sparing ? 250 : 700));
  }

  private addLand(sparing: boolean): void {
    const { air, group } = this.stage;
    const line = Array.from({ length: 240 }, (_, i) => (i - 120) * (6 + Math.abs(i - 120) * 0.12)).map((x) => [x, river(x)] as const);
    group.add(groundMesh(LAND, air, { rings: sparing ? 76 : 170, sectors: sparing ? 112 : 256, middle: [0, -4], far: 16_000 }), waterMesh(air, LAND, line, 2.6 * WIDE));
  }

  private addPlants(sheet: DataTexture, sparing: boolean): void {
    const { air, group } = this.stage;
    const { meshes, far, looks } = plantsOf(this.gl, sheet, sparing, air);
    this.woods = far;
    this.looks = looks;
    group.add(...meshes, far.mesh);
    // What she strips from the tree.
    const [leaves, wood] = [new Shape(), new Shape()];
    trunk(wood, [{ at: [-0.42, 0, 0], thick: 0.022 }, { at: [0, 0, 0.02], thick: 0.018 }, { at: [0.45, 0, -0.04], thick: 0.008 }], 6);
    for (const [x, round, roll] of [[-0.05, 0.5, 0.3], [0.05, -0.6, -0.4], [0.2, 0.35, 0.8], [0.25, -0.4, 0.2], [0.4, 0.05, 0.4], [0.4, -0.1, -1.1]] as const) {
      bough(leaves, { from: new Vector3(x, 0, 0), round, steep: [0.15, 0.35], long: 0.55, wide: 0.2, parts: 2, leaf: 'monkeyPuzzle', roll, dark: [0.55, 1], soft: 0.3 });
    }
    this.addMeshes(this.twig, leaves, wood);
    this.twig.matrixAutoUpdate = false;
    group.add(this.twig);
  }

  private addHerd(shapes: Record<Size, BeastLook>, scales: DataTexture): void {
    for (const [shape, size, act] of HERD) {
      const beast = new Beast(shapes[shape], scales, this.stage.air, { size, own: 0.37 * this.herd.length, eyes: shape !== 'far' });
      this.herd.push({ beast, act });
      this.group.add(beast.group);
    }
    // The branch that it grows on reaches from the tree to where her mouth will be.
    const { beast } = this.herd[0]!;
    this.put(beast, mother, BITES, 0);
    this.onTree.copy(beast.mouth(HOLDS, 1)).multiply(STILL.makeRotationZ(ASIDE).setPosition(0.06, 0, 0));
    const foot = new Vector3(-0.42, 0, 0).applyMatrix4(this.onTree);
    const [leaves, wood] = [new Shape(), new Shape()];
    const root = new Vector3(TREE[0], TREE[1], foot.z + 0.5);
    const line = Array.from({ length: 7 }, (_, i) => {
      const at = root.clone().lerp(foot, i / 6);
      at.z -= 0.35 * Math.sin((Math.PI * i) / 6);
      return at;
    });
    trunk(wood, line.map((at, i) => ({ at: at.toArray(), thick: 0.075 - 0.009 * i })), 8, { dark: 0.8 });
    const round = Math.atan2(foot.y - root.y, foot.x - root.x);
    const random = chance(12);
    line.slice(1, -1).forEach((from, i) => {
      for (const side of [-1, 1]) for (const roll of [0.25, -1]) bough(leaves, { from, round: round + side * (0.8 + 0.3 * random()), steep: [-0.1, 0.3 + 0.3 * random()], long: (1.15 - 0.09 * i) * (0.8 + 0.4 * random()), wide: 0.36, parts: 3, leaf: 'monkeyPuzzle', roll: roll + 0.4 * random(), dark: [0.5, 0.95], soft: 0.3 });
    });
    this.addMeshes(this.group, leaves, wood);
  }

  /** Something that grows, from its leaves and its wood. */
  private addMeshes(to: Group, leaves: Shape, wood: Shape): void {
    for (const [shape, look] of [[leaves, this.looks!.leaves], [wood, this.looks!.wood]] as const) {
      const mesh = new Mesh(shape.geometry(), look);
      mesh.castShadow = mesh.receiveShadow = true;
      to.add(mesh);
    }
  }

  update(view: ViewState, breeze: number, on: number): void {
    this.stage.update(view, breeze);
    this.sky.position.copy(view.local.position);
    this.flyers.update(on, breeze);
    for (const { beast, act } of this.herd) this.put(beast, act, on, breeze);
    this.holdTwig(on);
  }

  private put(beast: Beast, act: Act, on: number, breeze: number): void {
    const { x, y, heading, doing } = act(on);
    beast.pose(AT.set(x, y, LAND.high(x, y)), heading, { ...RESTING, ...doing }, breeze);
  }

  /** The twig is on its tree until she has it in her mouth, and goes wherever that goes from then on. */
  private holdTwig(on: number): void {
    const { beast } = this.herd[0]!;
    const { twig } = this;
    const gone = smooth(on, 0.71, 0.795);
    const inMouth = beast.mouth(HOLDS, 1).multiply(STILL.makeRotationZ(ASIDE - 0.5 * gone).setPosition(0.06 - 0.26 * gone, 0, 0));
    const has = smooth(on, BITES, BITES + 0.03);
    if (has < 1) {
      const { elements } = this.onTree;
      for (let i = 0; i < 16; i++) inMouth.elements[i] = elements[i]! + (inMouth.elements[i]! - elements[i]!) * has;
    }
    twig.matrix.copy(inMouth);
    twig.matrixWorldNeedsUpdate = true;
  }

  dispose(): void {
    const { stage, woods, group } = this;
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
    woods?.dispose();
    stage.dispose();
  }
}
const AT = new Vector3();
const [HOLDS, STILL] = [new Matrix4(), new Matrix4()];
/** How the twig lies in her mouth: across it, with its foot to her left, where the tree is. */
const ASIDE = Math.PI + 1.1;

/** Where one of them is, and what it does, at a moment of the step. */
type Act = (on: number) => { x: number; y: number; heading: number; doing: Partial<Doing> };
type Size = 'near' | 'small' | 'far';

/** Walks straight on, and has gone `far` metres by the end. */
const walks = (x: number, y: number, heading: number, far: number, doing: Partial<Doing> = {}): Act => (on) => {
  const gone = far * (on - 0.5);
  return { x: x + gone * Math.cos(heading), y: y + gone * Math.sin(heading), heading, doing: { walked: gone, going: 1, ...doing } };
};

/** The tree that she eats from. */
const TREE = [12.1, 2.2] as const;
/** When she has the twig between her teeth. */
const BITES = 0.645;
/** The mother comes to a tree, stops, reaches up into it, strips a twig and swallows it. */
const mother: Act = (on) => {
  // As fast as the others at first, and then ever slower.
  const pace = 16;
  const stops = 0.5;
  const left = on < stops - 0.2 ? pace * (stops - 0.1 - on) : (pace * Math.max(0, stops - on) ** 2) / 0.4;
  const reaches = smooth(on, 0.43, 0.62);
  const pulls = smooth(on, BITES, BITES + 0.045) * (1 - smooth(on, BITES + 0.055, BITES + 0.12));
  const lifts = smooth(on, BITES + 0.045, 0.8);
  return {
    x: -left, y: 0, heading: 0,
    doing: {
      walked: -left, going: smooth(left, 0, 1.6),
      lift: -0.42 * (1 - reaches) - 0.1 * reaches + 0.1 * lifts - 0.09 * pulls,
      curl: 0.35 * (1 - reaches) + 0.2 * lifts,
      turn: 0.16 * reaches - 0.2 * lifts,
      look: 0.12 * reaches - 0.12 * lifts,
      nod: 0.1 * Math.sin(3.1 * on) * (1 - reaches) + 0.04 * reaches + 0.14 * lifts - 0.12 * pulls,
      tilt: 0.1 * pulls,
      bite: 0.62 * smooth(on, 0.56, 0.62) * (1 - smooth(on, 0.625, BITES)) + 0.16 * smooth(on, 0.72, 0.735) * (1 - smooth(on, 0.755, 0.775)),
      blink: smooth(on, 0.655, 0.665) * (1 - smooth(on, 0.675, 0.685)),
    },
  };
};

const HERD: readonly [shape: Size, size: number, act: Act][] = [
  ['near', 1, mother],
  // Her young, and those of others.
  ['small', 0.3, walks(3.1, -3.0, 0.05, 9, { look: 0.35, lift: 0.12 })],
  ['small', 0.26, walks(-1.9, 2.8, -0.04, 7.5, { lift: 0.2 })],
  ['far', 1.04, walks(-26, 13, -0.12, 15)],
  ['far', 0.95, walks(-44, 4, 0, 15, { lift: -0.5 })],
  ['far', 0.9, walks(38, 62, 2.7, 11, { lift: -0.9 })],
  ['far', 1.06, walks(-60, 75, 0.35, 13)],
];

type Line = readonly (readonly [x: number, y: number])[];
/** Where the view passes low above the ground, on its way from one shot to the next. No fern is to brush it. */
const PASSES: Line = [[17.8, -42.8], [7.9, -23.4], [5.6, -22.3], [4.8, -19.8], [3.1, -12.9], [2.3, -8.3], [2.7, -7.4], [3.3, -8], [7.8, -11.2]];
/** Where it comes down, and where it goes up again. No tree is to stand there. */
const [COMES, GOES]: [Line, Line] = [[[7.9, -23.4], [17.8, -42.8], [39, -83], [108, -209], [369, -653]], [[11, -3], [26, -24], [46.6, -51.3], [101, -121], [256, -308]]];
/** How far a place is from a line. */
const off = (line: Line, x: number, y: number): number =>
  Math.min(...line.slice(1).map(([bx, by], i) => {
    const [ax, ay] = line[i]!;
    const [dx, dy] = [bx - ax, by - ay];
    const share = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - share * dx, y - ay - share * dy);
  }));

const FLIGHTS = [
  { count: 5, spread: 1.6, from: 0.02, to: 0.75, way: [[-60, 30, 17], [-20, 16, 13], [6, 9, 12], [28, -6, 14], [70, -30, 20]] },
  { count: 3, spread: 1.1, from: 0.5, to: 1.02, way: [[34, 22, 9], [18, 8, 12], [9.5, 3.5, 13.4], [-2, 6, 14.5], [-30, 26, 19]] },
] as const;

function plantsOf(gl: WebGLRenderer, sheet: DataTexture, sparing: boolean, air: AirUniforms): { meshes: InstancedMesh[]; far: Woods; looks: PlantLooks } {
  const random = chance(150);
  const looks = plantLooks(sheet, air);
  const { leaves, wood } = looks;
  const meshes: InstancedMesh[] = [];
  const add = (shape: BufferGeometry, all: Standing[], look = leaves, shadows = true) => {
    if (all.length > 0) meshes.push(planted(shape, look, all, shadows));
  };
  const stand = (x: number, y: number, size: number, sink = 0): Standing => {
    const pale = random();
    const tint = new Color(1, 1, 1).lerp(pale < 0.3 ? DRY : pale < 0.65 ? YOUNG : DEEP, 0.75 * random()).multiplyScalar(0.8 + 0.4 * random());
    return { at: [x, y, LAND.high(x, y) - sink], size, round: 6.283 * random(), lean: 0.12 * (random() - 0.5), tint };
  };
  /** Places from near to far, thinner the farther, where `grows` says how likely something is to stand there. */
  const scatter = (count: number, from: number, to: number, grows: (x: number, y: number) => number, each: (x: number, y: number, away: number) => void) => {
    for (let i = 0; i < count; i++) {
      const away = from + (to - from) * random() ** 0.8;
      const turn = 6.283 * random();
      const [x, y] = [MIDDLE[0] + away * Math.cos(turn), MIDDLE[1] + away * Math.sin(turn)];
      if (grows(x, y) > random()) each(x, y, away);
    }
  };
  const much = sparing ? 0.3 : 1;

  const fernShapes = ferns();
  const fernsAt: Standing[][] = fernShapes.map(() => []);
  scatter(sparing ? 2700 : 5200, 3, sparing ? 44 : 58, (x, y) => (off(PASSES, x, y) < 1.5 ? 0 : LAND.green(x, y)), (x, y, away) => {
    const kind = sparing ? (away < 12 ? 3 : 4) : away < 17 ? Math.floor(random() * 3) : away < 29 ? 3 : 4;
    fernsAt[kind]!.push(stand(x, y, 0.55 + 0.75 * random() ** 2, 0.03));
  });
  scatter(sparing ? 1200 : 6000, 45, 230, (x, y) => 0.75 * LAND.green(x, y), (x, y) => fernsAt[4]!.push(stand(x, y, 0.8 + 0.9 * random())));

  // What is trodden down, and what lies about.
  const [dead, flat, low] = [[] as Standing[], [] as Standing[], [] as Standing[]];
  scatter(520 * much, 0, 40, (x, y) => 0.25 + 0.5 * trod(x, y) * smooth(offRiver(x, y), 14, 20), (x, y) => dead.push(stand(x, y, 0.5 + 0.5 * random(), 0.04)));
  scatter(1500 * much, 0, 42, (x, y) => smooth(offRiver(x, y), 15, 22) * (0.35 + 0.5 * LAND.green(x, y)), (x, y) => flat.push(stand(x, y, 0.6 + 0.9 * random())));
  scatter(8000 * much, 0, 46, (x, y) => smooth(offRiver(x, y), 13, 18) * (0.16 + 0.84 * smooth(LAND.green(x, y), 0.02, 0.4)), (x, y, away) => {
    // Clubmoss, and ferns that have only just come up.
    if (random() < 0.6) low.push(stand(x, y, 0.5 + 0.9 * random() ** 1.5));
    else fernsAt[away < 20 ? 3 : 4]!.push(stand(x, y, 0.16 + 0.3 * random() ** 1.5, 0.01));
  });
  fernShapes.forEach((shape, i) => add(shape, fernsAt[i]!, leaves, i < (sparing ? 3 : 4)));
  add(deadFern(), dead);
  add(litter(), flat, leaves, false);
  add(clubmoss(sparing ? 1 : 2), low, leaves, false);

  // Horsetails stand with their feet in the water.
  const reeds: Standing[] = [];
  scatter(9000 * much, 20, 120, (x, y) => (Math.abs(LAND.high(x, y) + 0.05) < 0.28 ? smooth(rough(x * 0.09, y * 0.09, 2), 0.42, 0.6) : 0), (x, y) => reeds.push(stand(x, y, 0.8 + 0.8 * random())));
  add(tuft('horsetail', 1.35, 0.34, 3), reeds);

  const [palms, trunksOf] = [[] as Standing[], [] as Standing[]];
  for (const [x, y, size] of [[-8.5, -9.5, 1.1], [-10.8, -7.6, 0.8], [15.5, -7.5, 1.25], [18, -3, 0.9], [-14, 9, 1.2], [8.5, 13, 1.3], [24, 12, 1.1], [-25, -12, 1.2], [29, -10, 1], [-6, 17, 0.9]] as const) palms.push(stand(x, y, size));
  trunksOf.push(...palms.map((one) => ({ ...one, tint: new Color(1, 1, 1) })));
  add(cycad(sparing ? 4 : 6), palms);
  add(cycadTrunk(), trunksOf, wood);

  const tree = treeFern(3.6, sparing ? 5 : 8);
  const treeFernsAt = ([[-17, 3, 1.05], [-19.5, 6, 0.8], [21, 5.5, 1.15], [24, 2.6, 0.85], [-30, 13, 1.1], [13, 19, 1.0], [38, 14, 1.2], [-13, 20, 0.9], [33, -4, 1]] as const).map(([x, y, size]) => stand(x, y, size, 0.05));
  add(tree.leaves, treeFernsAt);
  add(tree.wood, treeFernsAt.map((one) => ({ ...one, tint: new Color(1, 1, 1) })), wood);

  // Tall trees: some close by, and more on the other side of the river.
  const tall = [0, 1].map((i) => monkeyPuzzle(5 + i, 23, sparing ? { whorls: 7, each: 5, parts: 1 } : { whorls: 11, each: 6, parts: 2 }));
  const at: Standing[][] = [[], []];
  for (const [i, x, y, size] of [[0, TREE[0], TREE[1], 0.86], [1, -23, 15, 1], [0, 30, 20, 1.08], [1, 22, 26, 0.9], [0, -40, 8, 1.1], [1, 44, 4, 1], [0, -31, 22, 0.8], [1, 9, 25, 0.75]] as const) at[i]!.push(stand(x, y, size, 0.1));
  tall.forEach((tree, i) => {
    add(tree.leaves, at[i]!);
    add(tree.wood, at[i]!.map((one) => ({ ...one, tint: new Color(1, 1, 1) })), wood);
  });

  // Woods along the river and in the distance.
  const models = [...tall.map((tree) => ({ ...tree, high: 24, wide: 12 })), { ...monkeyPuzzle(9, 23, { whorls: 8, each: 5, parts: 1 }), high: 24, wide: 12 }, { ...tree, high: 5, wide: 5 }];
  const all: (Standing & { kind: number })[] = [];
  const wooded = (x: number, y: number) => {
    const [beside, away] = [offRiver(x, y), Math.hypot(x, y)];
    if (beside < WIDE * 1.15 || (away < 700 && Math.min(off(COMES, x, y), off(GOES, x, y)) < 6 + 0.03 * away)) return 0;
    const along = 0.55 * smooth(beside, 60, 22) * smooth(rough(x * 0.02 + 5, y * 0.02, 2), 0.35, 0.6);
    const clumps = smooth(rough(x * 0.0045 + 3, y * 0.0045 + 8, 4), 0.43, 0.56);
    return smooth(away, 55, 110) * Math.max(0.14, along, clumps);
  };
  // A few old giants, many of middling size, and young ones and tree ferns below them.
  const grown = () => 0.42 + 0.95 * random() ** 1.6;
  scatter(9000 * much, 55, 700, (x, y) => 0.5 * wooded(x, y), (x, y) => all.push({ ...stand(x, y, grown(), 0.2), kind: Math.floor(3 * random()) }));
  scatter(9000 * much, 50, 620, (x, y) => Math.max(off(COMES, x, y) < 6 || off(GOES, x, y) < 6 ? 0 : 0.3 * smooth(LAND.green(x, y), 0.1, 0.5), 0.8 * wooded(x, y)), (x, y) => all.push({ ...stand(x, y, 0.4 + 0.7 * random(), 0.1), kind: 3 }));
  scatter(20_000 * much, 500, 3400, wooded, (x, y) => all.push({ ...stand(x, y, 0.15 + grown(), 0.3), kind: Math.floor(3 * random()) }));
  return { meshes, far: woods(gl, models, sheet, all, air), looks };
}
