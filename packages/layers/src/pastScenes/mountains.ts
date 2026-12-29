import { BufferAttribute, BufferGeometry, DoubleSide, Euler, Group, Matrix3, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector2, Vector3, Vector4, type IUniform } from 'three';
import type { ViewState } from '@universe/engine';
import type { Weather } from './air';
import type { CarveTask } from './carve';
import { mix, smooth } from './chance';
import { carved, MovingGround } from './ground';
import { skyMesh } from './land';
import { closeUp, type Close } from './fossils';
import { CLOSE_FRAGMENT, CLOSE_VERTEX, CUT_FRAGMENT, CUT_VERTEX, LAND_FRAGMENT, LAND_VERTEX, SEA_FRAGMENT, SEA_VERTEX } from './mountainLooks';
import { MountainAir } from './mountainAir';
import type { PastScene, PastSceneOptions } from './pastScene';
import { motionAt, PEAK, shellAt, TOP_SLAB, topAt, WALL_OUT } from './rock';
import { layerSheet } from './rockShader';
import { light, Stage } from './stage';

/** Where the Sun is at a moment: towards the west, the south and up. In the end it sets. */
export const sunAt = (moment: number): readonly [west: number, south: number, up: number] => {
  const late = smooth(moment, 1.15, 2);
  const [west, south, up] = [mix(0.62, 0.72, late), mix(0.42, 0.6, late), mix(0.68, 0.27, late)];
  const long = Math.hypot(west, south, up);
  return [west / long, south / long, up / long];
};

const DAY = { sunlight: light('#fff0d6', 3.5), zenith: light('#3f79c9', 0.72), horizon: light('#bcd3e6', 0.95), below: light('#7d6c55', 0.32) };
const EVENING = { sunlight: light('#ffc394', 2.9), zenith: light('#3f6fbb', 0.7), horizon: light('#e3bfa9', 0.8), below: light('#686068', 0.3) };

/** Lines with even gaps between two places, and ever wider ones outside of them. */
function lines(from: number, to: number, gap: number, start: number, end: number, grows: number): number[] {
  const all = Array.from({ length: Math.round((to - from) / gap) + 1 }, (_, i) => from + ((to - from) * i) / Math.round((to - from) / gap));
  for (let step = gap * grows; all.at(-1)! < end; step *= grows) all.push(Math.min(end, all.at(-1)! + step));
  for (let step = gap * grows; all[0]! > start; step *= grows) all.unshift(Math.max(start, all[0]! - step));
  return all;
}

/** Corners at all crossings of some lines, with two numbers and how far apart they are. */
function net(across: readonly number[], up: readonly number[], gapOf: (i: number, j: number) => number): BufferGeometry {
  const places = new Float32Array(3 * across.length * up.length);
  const faces = new Uint32Array(6 * (across.length - 1) * (up.length - 1));
  for (let j = 0, at = 0, face = 0; j < up.length; j++) {
    for (let i = 0; i < across.length; i++, at++) {
      places.set([across[i]!, up[j]!, gapOf(i, j)], 3 * at);
      if (i === 0 || j === 0) continue;
      const [a, b, c, d] = [at - across.length - 1, at - across.length, at - 1, at];
      // The diagonal alternates, or slopes would look combed.
      faces.set((i + j) % 2 ? [a, b, d, a, d, c] : [a, b, c, b, d, c], face);
      face += 6;
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('place', new BufferAttribute(places, 3));
  shape.setIndex(new BufferAttribute(faces, 1));
  return shape;
}

/** A piece of rock that is ready to be drawn. */
function meshOf({ across, up, places, normals, bits, snow }: Close, material: ShaderMaterial): Mesh<BufferGeometry, ShaderMaterial> {
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(places, 3));
  shape.setAttribute('normal', new BufferAttribute(normals, 3));
  shape.setAttribute('bits', new BufferAttribute(bits, 4));
  shape.setAttribute('snow', new BufferAttribute(snow, 1));
  const faces = new Uint32Array(6 * (across - 1) * (up - 1));
  for (let j = 1, face = 0; j < up; j++) {
    for (let i = 1; i < across; i++, face += 6) {
      const d = j * across + i;
      const [a, b, c] = [d - across - 1, d - across, d - 1];
      faces.set((i + j) % 2 ? [a, b, d, a, d, c] : [a, b, c, b, d, c], face);
    }
  }
  shape.setIndex(new BufferAttribute(faces, 1));
  return new Mesh(shape, material);
}

/** How the slab at the top is turned: it faces towards -x, and z is up on it. */
const TOP_TURN = (() => {
  const back = new Vector3(...TOP_SLAB.faces).normalize().negate();
  const side = new Vector3(0, 0, 1).cross(back).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(back, side, new Vector3().crossVectors(back, side)));
})();

/** How large the shells there are. Those in the wall are 1. */
const SMALL = 0.16;

/**
 * How the Himalayas rose: a warm sea between India and Asia closes, its floor crumples and breaks, and sheets of rock
 * pile up while rivers and ice carve them. The ground is cut open towards the west, so that one sees both. `on` goes
 * from 0 to 1 in the first of its two steps, and on to 2 in the second.
 */
export class Mountains implements PastScene {
  readonly group: Group;
  readonly weather: Weather;
  readonly ground: MovingGround;
  private readonly stage: Stage;
  private readonly sky: Mesh;
  private readonly sea: Mesh[];
  private readonly uniforms: Record<string, IUniform>;
  private readonly drifts: MountainAir;
  /** The shells in the wall, and the very top with those in it. */
  private readonly shells: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly top: Group;

  static async make(options: PastSceneOptions): Promise<Mountains> {
    const { sparing, rest } = options;
    const task: CarveTask = { ...(sparing ? { wide: 192, deep: 268, fine: 200, steps: 5 } : { wide: 288, deep: 400, fine: 384, steps: 6 }), moments: 25, sun: Array.from({ length: 25 }, (_, i) => sunAt(i / 12)) };
    const count = sparing ? 0.62 : 1;
    const rows = (many: number) => Math.round(many * count);
    // The slabs keep the shadows of one moment.
    const { turn } = shellAt(0.66);
    const early = new Vector3(...turned(sunAt(0.66))).applyEuler(new Euler(-turn, 0, 0));
    const late = new Vector3(...turned(sunAt(1.95)));
    const [all, wall] = await Promise.all([carved(task), closeUp({ kind: 'slab', shells: 'sea', scale: 1, wide: 32, high: 19, across: rows(390), up: rows(250), sun: [-early.x, early.y, early.z] })]);
    const ground = new MovingGround(all, task);
    const [reach, steps] = [150, 61];
    const highest = 1000 * topAt(2);
    const around = Float32Array.from({ length: steps * steps }, (_, at) => ground.highAt(PEAK[0] + (reach * ((2 * (at % steps)) / (steps - 1) - 1)) / 1000, PEAK[1] + (reach * ((2 * Math.floor(at / steps)) / (steps - 1) - 1)) / 1000, 2) - highest);
    const crag = await closeUp({ kind: 'crag', reach, across: rows(330), ground: around, steps, sun: [late.x, late.y, late.z], slab: [TOP_SLAB.at[0], TOP_SLAB.at[1], 1.6] });
    const there = late.clone().applyQuaternion(TOP_TURN.clone().invert());
    const slab = await closeUp({ kind: 'slab', shells: 'summit', scale: SMALL, wide: 6, high: 3.8, across: rows(330), up: rows(220), sun: [-there.x, there.y, there.z] });
    await rest();
    return new Mountains(options, ground, { wall, slab, crag });
  }

  private constructor({ gl, grains, sparing }: PastSceneOptions, ground: MovingGround, { wall, slab, crag }: Record<'wall' | 'slab' | 'crag', Close>) {
    this.weather = { sun: turned(sunAt(0)), sunlight: DAY.sunlight.clone(), zenith: DAY.zenith.clone(), horizon: DAY.horizon.clone(), below: DAY.below.clone(), haze: 0.000016, hazeHigh: 2300, clouds: 0.42, exposure: 0.62 };
    this.stage = new Stage({ gl, grains, sparing, weather: this.weather });
    this.ground = ground;
    const { air, group } = this.stage;
    this.group = group;
    this.uniforms = {
      ...air,
      ...this.ground.uniforms,
      layers: { value: layerSheet() },
      squeezed: { value: new Vector4() },
      slid: { value: new Vector4() },
      moment: { value: 0 },
      held: { value: new Vector4(0, 0, WALL_OUT, sparing ? 430 : 210) },
      tilted: { value: new Vector2() },
      capped: { value: 0 },
      /** Up to where woods, grass and no snow are, in metres. */
      lines: { value: new Vector4() },
    };
    this.sky = skyMesh(air);

    const gap = sparing ? 0.12 : 0.05;
    const grows = sparing ? 1.07 : 1.035;
    const easts = lines(0, 11, gap, 0, 120, grows);
    const norths = lines(-9, 9, gap, -90, 90, grows);
    const gaps = (all: readonly number[]) => all.map((at, i) => Math.max(at - (all[i - 1] ?? -Infinity) || 0, (all[i + 1] ?? at) - at, i === 0 ? all[1]! - at : 0)).map((gap, i) => (i === 0 ? all[1]! - all[0]! : gap));
    const [eastGaps, northGaps] = [gaps(easts), gaps(norths)];
    const look = (vertexShader: string, fragmentShader: string, more: Partial<ShaderMaterial> = {}, uniforms = {}) => Object.assign(new ShaderMaterial({ uniforms: { ...this.uniforms, ...uniforms }, vertexShader, fragmentShader }), { side: DoubleSide }, more);
    const land = new Mesh(net(easts, norths, (i, j) => Math.max(eastGaps[i]!, northGaps[j]!)), look(LAND_VERTEX, LAND_FRAGMENT));
    const downs = Array.from({ length: sparing ? 40 : 110 }, (_, i, { length } = { length: sparing ? 40 : 110 }) => (i / (length - 1)) ** 1.15);
    const cut = new Mesh(net(norths, downs, (i) => Math.max(eastGaps[0]!, northGaps[i]!)), look(CUT_VERTEX, CUT_FRAGMENT));
    const clear = { transparent: true, depthWrite: false };
    const sea = new Mesh(net(lines(0, 11, 0.5, 0, 120, 1.12), lines(-15, 20, 0.5, -90, 90, 1.12), () => 0), look(SEA_VERTEX, SEA_FRAGMENT, clear, { cut: { value: 0 } }));
    const edge = new Mesh(net(norths, [0, 0.25, 0.5, 0.75, 1], () => 0), look(SEA_VERTEX, SEA_FRAGMENT, clear, { cut: { value: 1 } }));
    sea.renderOrder = 1;
    edge.renderOrder = 2;
    this.sea = [sea, edge];
    for (const mesh of [land, cut, ...this.sea]) mesh.frustumCulled = false;
    this.drifts = new MountainAir(this.ground, air, this.ground.uniforms, sparing);
    const near = (size: number, weathered: number) => look(CLOSE_VERTEX, CLOSE_FRAGMENT, {}, { size: { value: size }, weathered: { value: weathered }, there: { value: 1 }, turns: { value: new Matrix3() } });
    this.shells = meshOf(wall, near(1, 0));
    const [stone, tip] = [meshOf(slab, near(SMALL, 0.5)), meshOf(crag, near(0.7, 1))];
    stone.position.set(...TOP_SLAB.at);
    stone.quaternion.copy(TOP_TURN);
    stone.material.uniforms.turns!.value.setFromMatrix4(MATRIX.makeRotationFromQuaternion(TOP_TURN));
    this.top = new Group().add(stone, tip);
    group.add(this.sky, land, cut, ...this.sea, this.shells, this.top, ...this.drifts.meshes);
  }

  update(view: ViewState, breeze: number, on: number): void {
    const { stage, sky, ground, uniforms, sea, weather } = this;
    const moment = Math.min(2, Math.max(0, on));
    const late = smooth(moment, 1.25, 1.95);
    for (const name of ['sunlight', 'zenith', 'horizon', 'below'] as const) weather[name].lerpColors(DAY[name], EVENING[name], late);
    weather.sun = turned(sunAt(moment));
    stage.air.sunWay.value.set(...weather.sun);
    stage.update(view, breeze);
    sky.position.copy(view.local.position);
    ground.show(moment);
    const { short, folds, lean, slid, risen } = motionAt(moment);
    uniforms.squeezed!.value.set(short, folds[0], folds[1], lean);
    uniforms.slid!.value.set(...slid, risen);
    uniforms.moment!.value = moment;
    // It gets colder in the end.
    uniforms.lines!.value.set(mix(3900, 3300, late), mix(5200, 4500, late), mix(6400, 4900, smooth(moment, 1, 1.95)), 0);
    const { x, y, z } = view.local.position;
    const shell = shellAt(moment);
    const there = 1 - smooth(Math.hypot(x + WALL_OUT, y - 1000 * shell.y, z - 1000 * shell.z), 26, 75);
    this.shells.visible = moment < 1 && there > 0;
    this.shells.material.uniforms.there!.value = there;
    this.shells.position.set(-WALL_OUT - 0.75, 1000 * shell.y, 1000 * shell.z);
    this.shells.rotation.set(shell.turn, 0, 0);
    this.shells.material.uniforms.turns!.value.setFromMatrix4(MATRIX.makeRotationX(shell.turn));
    uniforms.tilted!.value.set(Math.cos(shell.turn), Math.sin(shell.turn));
    uniforms.held!.value.set(1000 * shell.y, 1000 * shell.z, WALL_OUT, uniforms.held!.value.w);
    this.top.position.set(1000 * PEAK[0], 1000 * PEAK[1], 1000 * topAt(moment));
    this.top.visible = moment > 1.6 && this.top.position.distanceTo(view.local.position) < 9000;
    uniforms.capped!.value = this.top.visible ? 1 : 0;
    for (const mesh of sea) mesh.visible = moment < 0.95;
    weather.clouds = mix(0.42, 0.24, late);
    this.drifts.update(moment, breeze, view.local.position);
  }

  dispose(): void {
    const { group, ground, stage, uniforms } = this;
    group.traverse((one) => {
      if (!(one instanceof Mesh)) return;
      one.geometry.dispose();
      (one.material as ShaderMaterial).dispose();
    });
    this.drifts.dispose();
    uniforms.layers!.value.dispose();
    ground.dispose();
    stage.dispose();
  }
}

/** From towards the west and south to the axes of a stage. */
const turned = ([west, south, up]: readonly [number, number, number]): [number, number, number] => [-west, -south, up];
const MATRIX = new Matrix4();
