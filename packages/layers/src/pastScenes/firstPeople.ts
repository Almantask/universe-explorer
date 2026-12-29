import { BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, Points, Quaternion, SkinnedMesh, SphereGeometry, Texture, Vector3, type DataTexture, type Material, type WebGLRenderer } from 'three';
import type { ViewState } from '@universe/engine';
import { inAir, UNEVEN, type AirUniforms, type Weather } from './air';
import { chance, rough, smooth } from './chance';
import { Fire } from './fire';
import { besideOf, childAt, HEARTH_LASTS, hearthAt, HOME, LEDGE, lightAt, PLACES, POKES, riverAt, STRIKES, sunAt, WALL, WORK, type Somebody } from './hearth';
import { groundMesh, skyMesh, waterMesh } from './land';
import { leafSheet } from './leaves';
import type { PastScene, PastSceneOptions } from './pastScene';
import { Person, type Looks } from './people';
import type { Who } from './person';
import { acacia, planted, plantLooks, tuft, type Standing, type Tree } from './plants';
import { placeOf, poseOf } from './postures';
import { boulder, knapped, rockWall, stoneLook } from './rocks';
import { skinShape } from './rig';
import { antelope, hideOf, SAVANNA } from './savanna';
import { sculpted } from './sculpted';
import { Stage } from './stage';
import { Stars } from './stars';
import { woods, type Woods } from './woods';

const WEATHER: Weather = { sun: [-1, 0, 0.1], sunlight: new Color(), zenith: new Color(), horizon: new Color(), below: new Color(), haze: 0.00016, hazeHigh: 260, clouds: 0.4, exposure: 0.7 };

/** Who is who: their bodies, and how they look. Nobody knows their skin and hair. */
const EVERYBODY: Record<Somebody, Looks & { fine: number }> = {
  watcher: { who: 'man', skin: [0.088, 0.044, 0.025], hair: [0.013, 0.01, 0.009], hide: [0.2, 0.125, 0.07], size: PLACES.watcher.size, head: 1, fine: 1.5 },
  small: { who: 'child', skin: [0.115, 0.058, 0.032], hair: [0.014, 0.011, 0.009], hide: [0.27, 0.18, 0.1], size: PLACES.small.size, head: 1.28, fine: 1.9 },
  maker: { who: 'woman', skin: [0.125, 0.063, 0.034], hair: [0.014, 0.011, 0.009], hide: [0.3, 0.2, 0.115], size: PLACES.maker.size, head: 1, fine: 1 },
  teller: { who: 'old', skin: [0.085, 0.044, 0.026], hair: [0.34, 0.32, 0.3], hide: [0.17, 0.105, 0.06], size: PLACES.teller.size, head: 1, fine: 1.35 },
  child: { who: 'child', skin: [0.12, 0.06, 0.033], hair: [0.014, 0.011, 0.009], hide: [0.24, 0.15, 0.085], size: PLACES.child.size, head: 1.28, fine: 1 },
  tender: { who: 'man', skin: [0.11, 0.055, 0.03], hair: [0.014, 0.011, 0.009], hide: [0.25, 0.16, 0.09], size: PLACES.tender.size, head: 1, fine: 1.5 },
};

/** 300,000 years ago, in what is now Morocco: people like us, around a fire, while the Sun goes down. */
export class FirstPeople implements PastScene {
  readonly group: Group;
  readonly weather = WEATHER;
  private readonly gl: WebGLRenderer;
  private readonly stage: Stage;
  private readonly sky: Mesh;
  private readonly stars: Stars;
  private readonly fire: Fire;
  private readonly sparing: boolean;
  private flakes: InstancedMesh | null = null;
  private readonly people = new Map<Somebody, Person>();
  /** What only the Sun throws shadows of: it stands too far from the fire. */
  private readonly outside: Mesh[] = [];
  private far: Woods | null = null;
  private stick: Group | null = null;
  private branch: Group | null = null;

  static async make(options: PastSceneOptions): Promise<FirstPeople> {
    const { sparing, rest } = options;
    // Each body is made once for all who share it.
    const all = Object.entries(EVERYBODY) as [Somebody, Looks & { fine: number }][];
    const bodies = new Map<string, ReturnType<typeof sculpted>>();
    const bodyOf = (who: Who, fine: number) => {
      const coarse = sparing ? 1.15 * fine + 0.85 : fine;
      const key = `${who} ${coarse}`;
      if (!bodies.has(key)) bodies.set(key, sculpted({ beast: who, coarse }));
      return bodies.get(key)!;
    };
    const waiting = all.map(([name, looks]) => [name, looks, bodyOf(looks.who, looks.fine)] as const);
    const sheet = leafSheet(sparing ? 1024 : 2048, ['acacia', 'dryGrass', 'grass', 'broadleaf']);
    await rest();
    const scene = new FirstPeople(options);
    await rest();
    await scene.addPlants(sheet, sparing, rest);
    const { air, group } = scene.stage;
    const shapes = new Map<unknown, BufferGeometry[]>();
    for (const [name, looks, body] of waiting) {
      const parts = await body;
      if (!shapes.has(parts)) shapes.set(parts, parts.map(skinShape));
      const person = new Person(shapes.get(parts)!, looks, air, { value: new Vector3(0, 0, LEDGE + 0.12) });
      scene.people.set(name, person);
      group.add(person.rig.group);
      await rest();
    }
    scene.handOut(air);
    return scene;
  }

  private constructor({ gl, grains, sparing }: PastSceneOptions) {
    this.gl = gl;
    this.sparing = sparing;
    this.stage = new Stage({ gl, grains, sparing, weather: WEATHER });
    const { air, group } = this.stage;
    this.group = group;
    this.sky = skyMesh(air);
    this.stars = new Stars(air, sparing ? 1800 : 4200);
    const ground = groundMesh(HOME, air, { rings: sparing ? 84 : 190, sectors: sparing ? 120 : 288, middle: [0, 0], far: 30_000, steep: 9.6, painted: SAVANNA });
    const river: [number, number][] = [];
    for (let y = -900; y <= 1200; y += 14) river.push([riverAt(y), y]);
    const water = waterMesh(air, HOME, river, 74);
    this.fire = new Fire(air, new Vector3(0, 0, LEDGE), POKES.map((on, i) => ({ when: on * HEARTH_LASTS, many: Math.round((sparing ? 24 : 60) * [0.7, 1, 0.8, 1][i]!) })), sparing);
    const wall = rockWall(air, sparing ? { along: 110, up: 48 } : { along: 260, up: 120 });
    group.add(this.sky, this.stars.group, ground, water, this.fire.group, wall);
    this.outside.push(wall);
    this.addStones(air, sparing);
  }

  private addStones(air: AirUniforms, sparing: boolean): void {
    const look = stoneLook(air);
    const random = chance(41);
    const [fine, plain] = (sparing ? [0.11, 0.2] : [0.055, 0.12]).map((cell) => [boulder(1, 0.62, cell), boulder(2, 0.8, cell), boulder(3, 0.5, cell)]) as [BufferGeometry[], BufferGeometry[]];
    const [near, around, far] = [[[], [], []], [[], [], []], [[], [], []]] as [Standing[][], Standing[][], Standing[][]];
    // A ring around the fire.
    for (let i = 0; i < 13; i++) {
      const turn = (6.283 * (i + 0.3 * random())) / 13;
      const off = 0.6 + 0.05 * random();
      near[i % 3]!.push({ at: [off * Math.cos(turn), off * Math.sin(turn), LEDGE + 0.045], size: 0.2 + 0.08 * random(), round: 6.283 * random(), tint: new Color(0.3, 0.27, 0.25) });
    }
    // What the grown-ups sit on.
    const seat = (who: Somebody, high: number, size: number, kind: number) => {
      const { at, heading } = PLACES[who];
      near[kind]!.push({ at: [at[0] - 0.1 * Math.cos(heading), at[1] - 0.1 * Math.sin(heading), LEDGE + high], size, round: heading + 0.6 });
    };
    seat('maker', 0.17, 0.62, 0);
    seat('teller', 0.13, 0.6, 1);
    // Others lie about on the ledge, at the foot of the wall, and down the slope. None of them hangs over an edge.
    const lies = (x: number, y: number, size: number, sunk: number) => Math.min(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => HOME.high(x + 0.42 * size * i!, y + 0.42 * size * j!))) + sunk * size;
    for (const [x, y, size, kind] of STONES) around[kind]!.push({ at: [x, y, lies(x, y, size, 0.16)], size, round: 6.283 * random() });
    for (let i = 0; i < (sparing ? 70 : 200); i++) {
      const [turn, off] = [6.283 * random(), 5.2 + 26 * random() ** 1.7];
      const [x, y] = [off * Math.cos(turn), off * Math.sin(turn)];
      const size = 0.3 + 1.9 * random() ** 3;
      far[i % 3]!.push({ at: [x, y, lies(x, y, size, 0.12)], size, round: 6.283 * random(), lean: 0.3 * (random() - 0.5) });
    }
    fine.forEach((shape, i) => {
      this.group.add(planted(plain[i]!, look, near[i]!));
      this.outside.push(planted(shape, look, around[i]!), planted(plain[i]!, look, far[i]!));
    });
    this.group.add(...this.outside.slice(1));
  }

  private async addPlants(sheet: DataTexture, sparing: boolean, rest: () => Promise<void>): Promise<void> {
    const { air, group } = this.stage;
    const { leaves, wood } = plantLooks(sheet, air);
    const random = chance(300);
    const straw = new Color(1.2, 1.28, 1.4);
    const golden = (one: Standing): Standing => ({ ...one, tint: one.tint!.multiply(straw) });
    const add = (shape: BufferGeometry, all: readonly Standing[], look = leaves, shadows = true) => {
      if (all.length === 0) return;
      const mesh = planted(shape, look, all, shadows);
      if (shadows) this.outside.push(mesh);
      group.add(mesh);
    };
    const plain = (all: readonly Standing[]) => all.map((one) => ({ ...one, tint: new Color(1, 1, 1) }));
    const stand = (x: number, y: number, size: number, sink = 0): Standing => ({ at: [x, y, HOME.high(x, y) - sink], size, round: 6.283 * random(), lean: 0.12 * (random() - 0.5), tint: new Color(1, 1, 1).multiplyScalar(0.85 + 0.45 * random()) });
    const scatter = (count: number, from: number, to: number, even: number, likely: (x: number, y: number) => number, each: (x: number, y: number, away: number) => void) => {
      for (let i = 0; i < count; i++) {
        const away = from + (to - from) * random() ** even;
        const turn = 6.283 * random();
        const [x, y] = [away * Math.cos(turn), away * Math.sin(turn)];
        if (likely(x, y) > random()) each(x, y, away);
      }
    };
    const much = sparing ? 0.45 : 1;
    // Grass between the rocks, then everywhere.
    const [near, away] = [[], []] as Standing[][];
    scatter(5200 * much, 4.3, 30, 0.75, (x, y) => smooth(rough(x * 0.35 + 5, y * 0.35, 3), 0.44, 0.6) * (Math.atan2(y, x) > WALL.from && Math.atan2(y, x) < WALL.to && Math.hypot(x, y) < 5.6 ? 0 : 1), (x, y) => near!.push(golden(stand(x, y, 0.55 + 0.6 * random(), 0.03))));
    scatter(20_000 * much, 24, 210, 0.72, (x, y) => HOME.green(x, y) * (HOME.high(x, y) > 0.4 ? 1 : 0), (x, y) => away!.push(golden(stand(x, y, 0.5 + 0.65 * random() ** 1.5, 0.04))));
    add(tuft('dryGrass', 0.8, 0.6, 3), near!);
    add(tuft('dryGrass', 0.85, 1.1, sparing ? 1 : 2), away!, leaves, false);
    await rest();

    const trees: Tree[] = [];
    for (const seed of [5, 6, 7]) {
      trees.push(acacia(seed, 7, sparing ? 130 : 460));
      await rest();
    }
    const places: Standing[][] = trees.map(() => []);
    for (const [kind, x, y, size] of ACACIAS) places[kind]!.push(stand(x, y, size, 0.1));
    trees.forEach(({ leaves: crown, wood: stem }, i) => {
      add(crown, places[i]!);
      add(stem, plain(places[i]!), wood);
    });
    const models = trees.map((tree) => ({ ...tree, high: 7.4, wide: 14 }));
    const all: (Standing & { kind: number })[] = [];
    const dry = (x: number, y: number) => (HOME.high(x, y) > 0.8 ? 1 : 0);
    scatter(900 * (sparing ? 0.6 : 1), 95, 700, 0.8, (x, y) => dry(x, y) * smooth(rough(x * 0.008 + 1, y * 0.008, 2), 0.3, 0.62), (x, y) => all.push({ ...stand(x, y, 0.55 + 0.7 * random(), 0.1), kind: Math.floor(3 * random()) }));
    scatter(9000 * much, 600, 7000, 0.8, (x, y) => dry(x, y) * (0.15 + 0.85 * smooth(rough(x * 0.0022 + 1, y * 0.0022, 2), 0.42, 0.62)), (x, y) => all.push({ ...stand(x, y, 0.6 + 0.8 * random(), 0.1), kind: Math.floor(3 * random()) }));
    this.far = woods(this.gl, models, sheet, all, air);
    group.add(this.far.mesh);
    await rest();

    // Herds that graze on the way to the river.
    const herds: Standing[][] = [[], []];
    for (const [hx, hy, wide, count] of [[-47, -13, 15, 20], [-74, 20, 20, 26], [-120, -46, 30, 30], [-165, 60, 40, 30]] as const) {
      const way = 6.283 * random();
      for (let i = 0; i < count; i++) {
        const [x, y] = [hx + wide * (random() + random() - 1), hy + wide * (random() + random() - 1)];
        herds[random() < 0.62 ? 0 : 1]!.push({ ...stand(x, y, 0.85 + 0.3 * random()), round: way + 2.4 * (random() - 0.5), lean: 0 });
      }
    }
    herds.forEach((all, i) => add(antelope(i === 0), sparing ? all.filter((_, k) => k % 2 === 0) : all, hideOf(air), !sparing));
  }

  /** The spear, the hammer and the stone that it works on, a stick, and a branch. */
  private handOut(air: AirUniforms): void {
    const wood = inAir(new MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.75 }), air, {
      vertexTop: 'varying vec3 vRest;',
      bend: 'vRest = position;',
      fragmentTop: `varying vec3 vRest;${UNEVEN}`,
      colour: 'vec4 fibres = grainAt(vRest * vec3(9.0, 9.0, 0.7)); diffuseColor.rgb *= 1.0 + 0.9 * fibres.x;',
      normal: 'normal = uneven(normal, fibres.yzw * vec3(0.02, 0.02, 0.004));',
    });
    const flint = inAir(new MeshStandardMaterial({ color: new Color(0.115, 0.078, 0.052), roughness: 0.42 }), air, {
      vertexTop: 'varying vec3 vRest;',
      bend: 'vRest = position;',
      fragmentTop: 'varying vec3 vRest;',
      colour: 'diffuseColor.rgb *= clamp(1.0 + 0.9 * grainAt(vRest * 2.6).x + 0.35 * grainAt(vRest * 11.0).x, 0.3, 2.0);',
    });
    const pebble = inAir(new MeshStandardMaterial({ color: new Color(0.13, 0.105, 0.09), roughness: 0.85 }), air, {
      vertexTop: 'varying vec3 vRest;',
      bend: 'vRest = position;',
      fragmentTop: `varying vec3 vRest;${UNEVEN}`,
      colour: 'vec4 pits = grainAt(vRest * 14.0); diffuseColor.rgb *= 1.0 + 0.3 * pits.x + 0.4 * grainAt(vRest * 2.0).x;',
      normal: 'normal = uneven(normal, pits.yzw * 0.02);',
    });
    const cast = <M extends Mesh>(mesh: M): M => Object.assign(mesh, { castShadow: true, receiveShadow: true });
    const pole = (long: number, thick: number, end: number, bent: number) => {
      const shape = new CylinderGeometry(end, thick, long, 10, 24).rotateX(Math.PI / 2);
      const at = shape.getAttribute('position');
      for (let i = 0; i < at.count; i++) at.setXYZ(i, at.getX(i) + bent * Math.sin(3 * at.getZ(i) + 1), at.getY(i) + bent * Math.cos(4 * at.getZ(i)), at.getZ(i));
      shape.computeVertexNormals();
      return cast(new Mesh(shape, wood));
    };
    // The spear stands on the ground: its hand is 1.12 metres up.
    const spear = new Group();
    const shaft = pole(1.95, 0.0145, 0.0115, 0.006);
    shaft.position.z = 1.95 / 2 - 1.16;
    const point = cast(new Mesh(knapped(5, [0.062, 0.025, 0.0085], this.sparing ? 0.0035 : 0.002, true), flint));
    point.position.z = 1.95 - 1.16 + 0.03;
    const sinew = cast(new Mesh(new CylinderGeometry(0.0145, 0.0155, 0.06, 12, 6).rotateX(Math.PI / 2), pebble));
    sinew.position.z = 1.95 - 1.16 - 0.03;
    spear.add(shaft, point, sinew);
    this.people.get('watcher')!.hold(-1, spear, [0.075, 0, 0.03]);

    const hammer = cast(new Mesh(new SphereGeometry(0.036, 24, 16).scale(1.25, 0.9, 0.95), pebble));
    this.people.get('maker')!.hold(-1, hammer, [0.082, 0.012, 0.036]);
    const core = cast(new Mesh(knapped(11, [0.05, 0.041, 0.021], this.sparing ? 0.0032 : 0.0018), flint));
    this.people.get('maker')!.hold(1, core, [0.086, 0.01, 0.035]);

    const stick = pole(1.5, 0.0085, 0.011, 0.01);
    const long = new Group();
    stick.position.z = 0.56;
    long.add(stick);
    this.people.get('child')!.hold(-1, long, [0.072, 0, 0.028]);
    this.stick = long;
    // Flakes of all sizes that fly off with each blow.
    this.flakes = new InstancedMesh(knapped(23, [0.013, 0.0075, 0.0021], 0.0024), flint, FLAKES.length);
    this.flakes.frustumCulled = false;
    this.flakes.castShadow = this.flakes.receiveShadow = true;
    this.group.add(this.flakes);

    const branch = new Group();
    const thick = pole(0.62, 0.017, 0.012, 0.014);
    thick.position.z = 0.2;
    branch.add(thick);
    this.people.get('tender')!.hold(-1, branch, [0.074, 0, 0.03]);
    this.branch = branch;
  }

  update(view: ViewState, breeze: number, share: number): void {
    const { stage, fire, outside, stars } = this;
    const on = hearthAt(share);
    const now = lightAt(on);
    WEATHER.sunlight.setRGB(...now.sunlight);
    WEATHER.zenith.setRGB(...now.zenith);
    WEATHER.horizon.setRGB(...now.horizon);
    WEATHER.below.setRGB(...now.below);
    stage.lit({ ...WEATHER, sun: sunAt(now), clouds: now.clouds, exposure: now.exposure });
    const { local } = view;
    MIDDLE.set(-0.4, 0, LEDGE + 0.6);
    const least = Math.min(210, Math.max(5.5, 1.05 * local.position.distanceTo(MIDDLE)));
    stage.shade(MIDDLE, least, 1.6);
    stage.update(view, breeze);
    this.sky.position.copy(local.position);
    stars.group.position.copy(local.position);
    stars.much = now.stars;
    // First the Sun throws the shadows, of everything, and once it is down the fire, only of what is near it.
    const night = now.high < -0.75;
    for (const mesh of outside) mesh.castShadow = !night;
    fire.update(now.fire, on * HEARTH_LASTS, breeze);
    const { shadow } = fire.light;
    shadow.autoUpdate = false;
    shadow.intensity = smooth(-now.high, 0.75, 2.6);
    shadow.needsUpdate = night;
    let own = 0;
    for (const [name, person] of this.people) person.pose(placeOf(name, LEDGE + 0.005, AT), PLACES[name].heading, poseOf(name, on, breeze), breeze, own++);
    // The child pokes about in the embers. The branch goes in from the side.
    const pokes = childAt(on)[5]!;
    const stirs = Math.max(...POKES.map((when) => Math.exp(-(((on - when) / 0.005) ** 2))));
    AT.set(-0.05 + 0.1 * stirs, 0.62 - 0.42 * pokes - 0.1 * stirs, LEDGE + 0.3 - 0.17 * pokes - 0.05 * stirs);
    this.people.get('child')!.aim(this.stick!, AT);
    this.throwFlakes(on * HEARTH_LASTS);
    this.people.get('tender')!.aim(this.branch!, AT.set(0.05, -0.02, LEDGE + 0.2));
  }

  private throwFlakes(now: number): void {
    const flakes = this.flakes!;
    FLAKES.forEach(({ when, from, goes, lasts, size, spin, axis, round }, i) => {
      const t = Math.min(lasts, now - when);
      ONE.position.set(from[0] + goes[0] * t, from[1] + goes[1] * t, from[2] + goes[2] * t - 4.9 * t * t);
      ONE.quaternion.setFromAxisAngle(axis, round + spin * t);
      // It comes to lie flat.
      LIES.setFromAxisAngle(EAST, Math.PI / 2).premultiply(TURN.setFromAxisAngle(UP, round));
      ONE.quaternion.slerp(LIES, smooth(t, lasts - 0.06, lasts));
      ONE.scale.setScalar(t < 0 ? 0 : size);
      ONE.updateMatrix();
      flakes.setMatrixAt(i, ONE.matrix);
    });
    flakes.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    const { stage, far, group, people } = this;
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
    for (const person of people.values()) person.dispose();
    this.fire.light.dispose();
    far?.dispose();
    stage.dispose();
  }
}

/** The flakes: when each flies off, from where, how fast, how large it is, and how it tumbles. They come down after a moment, and stay where they fall. */
const FLAKES = (() => {
  const random = chance(77);
  const from = besideOf('maker', [WORK[0] + 0.03, WORK[1], WORK[2] + 0.01]);
  const ground = (x: number, y: number) => HOME.high(x, y) + 0.004;
  return STRIKES.flatMap((on) =>
    Array.from({ length: 6 }, (_, k) => {
      const turn = PLACES.maker.heading + 2.4 * (random() - 0.5);
      const [out, up] = [0.45 + 1.5 * random(), 0.3 + 1.3 * random()];
      const goes = [out * Math.cos(turn), out * Math.sin(turn), up] as const;
      // When it has come down: twice, as the ground is not quite level.
      let lasts = 0.6;
      for (let i = 0; i < 2; i++) lasts = (up + Math.sqrt(up * up + 2 * 9.8 * (from[2] - ground(from[0] + goes[0] * lasts, from[1] + goes[1] * lasts)))) / 9.8;
      return { when: on * HEARTH_LASTS, from, goes, lasts, size: k === 0 ? 1.1 + 0.5 * random() : 0.25 + 0.5 * random(), spin: 9 + 16 * random(), axis: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), round: 6.283 * random() };
    }),
  );
})();

const [AT, MIDDLE, EAST, UP] = [new Vector3(), new Vector3(), new Vector3(1, 0, 0), new Vector3(0, 0, 1)];
const [ONE, LIES, TURN] = [new Object3D(), new Quaternion(), new Quaternion()];
/** Where stones lie, how large they are, and of which kind. */
const STONES: readonly (readonly [x: number, y: number, size: number, kind: number])[] = [
  [2.35, 0.95, 0.75, 1], [-1.95, 2.15, 0.9, 0], [-0.9, 2.6, 0.5, 2], [2.65, -1.75, 0.8, 0], [-2.35, -2.35, 0.7, 1], [1.9, -3.5, 0.9, 2], [-4.5, 0.95, 1.1, 0], [-4.35, 1.7, 0.7, 1], [-3.35, 2.35, 1.5, 0], [-3.9, 1.75, 1.05, 2], [-2.75, 2.95, 1.2, 1], [3.35, 1.35, 1.3, 2], [3.75, 0.5, 1.0, 0],
];
/** Which tree, where, and how large. */
const ACACIAS: readonly (readonly [kind: number, x: number, y: number, size: number])[] = [
  [0, -17, 9, 0.95], [1, -34, -16, 1.15], [2, -52, 24, 1.2], [0, -11, -22, 0.9], [2, 14, -16, 0.85], [1, -70, -40, 1.25], [0, -78, 6, 1.1], [1, -41, 58, 1.2], [2, 30, -34, 1.1], [0, 22, 38, 1], [1, 46, 6, 1.2], [2, -24, -56, 1.1],
  [0, -104, 62, 1.25], [1, -118, -18, 1.15], [2, -96, -86, 1.2], [0, 4, -62, 1.05], [1, 62, -56, 1.2], [2, -6, 74, 1.1],
];
