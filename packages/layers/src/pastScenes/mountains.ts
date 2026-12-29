import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial, Vector4, type IUniform } from 'three';
import type { ViewState } from '@universe/engine';
import type { Weather } from './air';
import type { CarveTask } from './carve';
import { mix, smooth } from './chance';
import { carved, MovingGround, type PackedGround } from './ground';
import { skyMesh } from './land';
import { CUT_FRAGMENT, CUT_VERTEX, LAND_FRAGMENT, LAND_VERTEX, SEA_FRAGMENT, SEA_VERTEX } from './mountainLooks';
import { MountainAir } from './mountainAir';
import type { PastScene, PastSceneOptions } from './pastScene';
import { motionAt } from './rock';
import { layerSheet } from './rockShader';
import { light, Stage } from './stage';

/** Where the Sun is at a moment: towards the west, the south and up. In the end it sets. */
export const sunAt = (moment: number): readonly [west: number, south: number, up: number] => {
  const late = smooth(moment, 1.15, 2);
  const [west, south, up] = [mix(0.62, 0.86, late), mix(0.42, 0.3, late), mix(0.68, 0.27, late)];
  const long = Math.hypot(west, south, up);
  return [west / long, south / long, up / long];
};

const DAY = { sunlight: light('#fff0d6', 3.5), zenith: light('#3f79c9', 0.72), horizon: light('#bcd3e6', 0.95), below: light('#7d6c55', 0.32) };
const EVENING = { sunlight: light('#ffb887', 2.7), zenith: light('#3a68b4', 0.66), horizon: light('#e9b896', 0.82), below: light('#6a6068', 0.3) };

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

  static async make(options: PastSceneOptions): Promise<Mountains> {
    const { sparing, rest } = options;
    const task: CarveTask = { ...(sparing ? { wide: 192, deep: 268, fine: 200, steps: 5 } : { wide: 288, deep: 400, fine: 384, steps: 6 }), moments: 25, sun: Array.from({ length: 25 }, (_, i) => sunAt(i / 12)) };
    const all = await carved(task);
    await rest();
    return new Mountains(options, all, task);
  }

  private constructor({ gl, grains, sparing }: PastSceneOptions, all: PackedGround[], task: CarveTask) {
    this.weather = { sun: turned(sunAt(0)), sunlight: DAY.sunlight.clone(), zenith: DAY.zenith.clone(), horizon: DAY.horizon.clone(), below: DAY.below.clone(), haze: 0.000016, hazeHigh: 2300, clouds: 0.42, exposure: 0.62 };
    this.stage = new Stage({ gl, grains, sparing, weather: this.weather });
    this.ground = new MovingGround(all, task);
    const { air, group } = this.stage;
    this.group = group;
    this.uniforms = {
      ...air,
      ...this.ground.uniforms,
      layers: { value: layerSheet() },
      squeezed: { value: new Vector4() },
      slid: { value: new Vector4() },
      moment: { value: 0 },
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
    group.add(this.sky, land, cut, ...this.sea, ...this.drifts.meshes);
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
