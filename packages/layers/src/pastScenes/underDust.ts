import { Color, Group, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, Points, SkinnedMesh, SpotLight, Texture, Vector3, type BufferGeometry, type DataTexture, type Material } from 'three';
import type { ViewState } from '@universe/engine';
import { inAir, UNEVEN, type AirUniforms, type Weather } from './air';
import { animalAt, ASHLAND, DAWN, dustAt, EMBER, gloomAt, growsAt, HORNED_AT, inBank, LANDS, LOG, PICKS, SEED, STUMP, treads } from './ashland';
import { bonesOf } from './body';
import { chance, mix, smooth } from './chance';
import { ASH, ashFall, burrow, charred, ENDLESS, fallen, roots, snag } from './cinders';
import { curl, dustGrains, seed as seedShape } from './dustGrains';
import { Fiddleheads } from './fiddlehead';
import { smoke } from './fire';
import type { Glow } from './glow';
import { groundMesh, skyMesh, type Land } from './land';
import { leafSheet } from './leaves';
import type { PastScene, PastSceneOptions } from './pastScene';
import { planted, type Standing } from './plants';
import { Rig, skinShape } from './rig';
import { sculpted } from './sculpted';
import { Survivor } from './small';
import { light, Stage } from './stage';
import { triceratops } from './triceratops';

const [ZENITH, HORIZON, BELOW] = [light('#6f6a6c', 0.075), light('#a08470', 0.17), light('#5a4c42', 0.05)];
const [CLEARER, GOLDEN] = [light('#93a9c4', 0.5), light('#f0cfa2', 0.62)];
const [FIRES, EMBERS, SUNRISE] = [new Color(1.5, 0.42, 0.09), new Color(1.6, 0.62, 0.2), new Color(1.35, 0.86, 0.56)];
const WEATHER: Weather = { sun: [0, 0, 1], sunlight: new Color(), zenith: new Color(), horizon: new Color(), below: new Color(), haze: 0.02, hazeHigh: 45, clouds: 0.62, exposure: 1.6, smoky: 1 };
/** Where the far fires are, seen from above, in degrees from north through east. */
const BURNS = 318;
const RAD = Math.PI / 180;
/** Metres from the middle below which only the dust can be seen. */
const DOWN = 0.02;

/** The ground, far lower where the bank with the burrow is put in its place. */
const GROUND: Land = { ...ASHLAND, high: (x, y) => mix(ASHLAND.high(x, y), -0.3, inBank(x, y, 0.07)) };

/** Months after the rock from space: a burnt forest under dust, what the dust is made of, somebody who got through, and the first fern. */
export class UnderDust implements PastScene {
  readonly group: Group;
  readonly weather = WEATHER;
  private readonly stage: Stage;
  private readonly sky: Mesh;
  private readonly glow: Glow = { glowAt: { value: new Vector3(...EMBER) }, glows: { value: 1 } };
  private readonly light = new SpotLight();
  private readonly dust: Group;
  private readonly forest = new Group();
  private readonly beyond = new Group();
  private readonly near = new Group();
  private fern: Fiddleheads | null = null;
  private animal: Survivor | null = null;
  private readonly flake: Mesh;
  private readonly seed: Mesh;

  static async make(options: PastSceneOptions): Promise<UnderDust> {
    const { sparing, rest } = options;
    const waiting = [sculpted({ beast: 'survivor', coarse: sparing ? 1.7 : 1.2 }), sculpted({ beast: 'triceratops', coarse: sparing ? 2.6 : 1.7 })];
    const sheet = leafSheet(sparing ? 512 : 1024, ['fern']);
    await rest();
    const scene = new UnderDust(options, sheet);
    await rest();
    await scene.addForest(sparing, rest);
    const [small, large] = await Promise.all(waiting);
    scene.addAnimals(small!.map(skinShape), large!.map(skinShape), sparing);
    return scene;
  }

  private constructor({ gl, grains, sparing }: PastSceneOptions, sheet: DataTexture) {
    this.stage = new Stage({ gl, grains, sparing, weather: WEATHER, sunless: true });
    const { air, group } = this.stage;
    const { glow, forest, near } = this;
    this.group = group;
    this.sky = skyMesh(air);
    const ground = groundMesh(GROUND, air, { rings: sparing ? 150 : 300, sectors: sparing ? 110 : 230, middle: [0, 0], far: 4000, steep: 17.5, painted: ASH });
    this.dust = dustGrains(air, glow, sparing);
    const wood = charred(air, glow, '0.0', 2.6);
    // The log glows on the side that is out of the wind, and below.
    const glowing = charred(air, glow, `min(glows, 1.2) * smoothstep(0.03, -0.05, vStage.z - ${LOG.from[2].toFixed(3)} + 0.35 * (vStage.y - 0.86 + 0.157 * vStage.x) + 0.12 * blocks.x) * smoothstep(-0.34, -0.1, vStage.x) * smoothstep(1.5, 0.6, vStage.x)`, 2.4);
    const parts = [new Mesh(roots(sparing ? 8 : 14), wood), new Mesh(fallen(sparing ? 14 : 28), glowing)];
    for (const mesh of parts) mesh.castShadow = mesh.receiveShadow = true;
    // Its light is on the outside of it.
    parts[1]!.castShadow = false;
    near.add(...parts, burrow(air, sparing ? 0.0095 : 0.006));
    this.fern = new Fiddleheads(sheet, air);
    const { light } = this;
    light.castShadow = true;
    light.angle = 1.35;
    light.penumbra = 0.35;
    light.shadow.mapSize.setScalar(sparing ? 1024 : 2048);
    light.shadow.radius = 2.5;
    const flakes = curl(5, 14);
    const crumbs = inAir(new MeshStandardMaterial({ color: new Color(0.35, 0.33, 0.31), roughness: 1, side: 2 }), air, { through: 0.4, tinge: [1.2, 1, 0.8], colour: 'diffuseColor.rgb *= 1.0 + 0.6 * grainAt(vStage * 60.0).x;' });
    this.flake = new Mesh(flakes, crumbs);
    this.flake.scale.setScalar(0.0042);
    this.flake.castShadow = this.flake.receiveShadow = true;
    this.seed = new Mesh(seedShape(), inAir(new MeshStandardMaterial({ color: new Color(0.24, 0.135, 0.065), roughness: 0.5 }), air, {
      vertexTop: 'varying vec3 vRest;', bend: 'vRest = position;', fragmentTop: `varying vec3 vRest;${UNEVEN}`,
      colour: 'vec4 lines = grainAt(vRest * vec3(0.2, 1.1, 1.1)); diffuseColor.rgb *= 1.0 + 0.9 * lines.x;',
    }));
    this.seed.castShadow = this.seed.receiveShadow = true;
    const falling = [
      ashFall(air, glow, { count: sparing ? 900 : 2200, reach: 16, wide: 0.011, falls: 0.42, glints: 0.01 }, 5),
      ashFall(air, glow, { count: sparing ? 160 : 380, reach: 0.9, wide: 0.0032, falls: 0.16, glints: 0.03 }, 6),
      ashFall(air, glow, { count: sparing ? 90 : 220, reach: 0.02, wide: 0.000045, falls: 0.0016, glints: 0.09 }, 7),
    ];
    group.add(this.sky, ground, this.dust, forest, near, this.fern.group, light, light.target, this.flake, this.seed, ...falling);
  }

  private async addForest(sparing: boolean, rest: () => Promise<void>): Promise<void> {
    const { stage: { air }, forest, glow } = this;
    const random = chance(660);
    const close = Array.from({ length: 4 }, (_, i) => snag(20 + i, 11 + 3 * i, { sides: sparing ? 8 : 12, branches: sparing ? 7 : 13 }));
    await rest();
    const far = Array.from({ length: 4 }, (_, i) => snag(40 + i, 10 + 3 * i, { sides: 5, branches: 5 }));
    const [here, away] = [close.map(() => [] as Standing[]), far.map(() => [] as Standing[])];
    const free = (x: number, y: number) => {
      // The view comes in from the south-east, and later looks for the first light in the south-west.
      const along = 0.64 * x - 0.77 * y;
      const aside = 0.77 * x + 0.64 * y;
      const light = Math.abs(Math.atan2(x - 0.06, y - 0.07) / RAD + 360 - DAWN);
      return !(along > -2 && along < 45 && Math.abs(aside) < 3.4 + 0.16 * Math.max(0, along)) && Math.hypot(x, y) > 3.6 && Math.hypot(x - HORNED_AT[0], (y - HORNED_AT[1]) * 1.4) > 5 && Math.hypot(x - STUMP[0], y - STUMP[1]) > 2.5 && light > 3 + 60 / Math.max(4, Math.hypot(x, y));
    };
    for (let i = 0; i < (sparing ? 1000 : 2200); i++) {
      const [turn, off] = [6.283 * random(), 4 + 170 * random() ** 0.72];
      const [x, y] = [off * Math.cos(turn), off * Math.sin(turn)];
      const thick = random();
      if (!free(x, y) || thick > 0.62) continue;
      const one: Standing = { at: [x, y, ASHLAND.high(x, y)], size: 0.55 + 0.6 * random(), round: 6.283 * random(), lean: 0.12 * (random() - 0.5) + (random() < 0.05 ? 0.5 : 0), tint: new Color(1, 1, 1).multiplyScalar(0.8 + 0.5 * random()) };
      const lies = random() < 0.13 && !(0.64 * x - 0.77 * y > -8 && Math.abs(0.77 * x + 0.64 * y) < 9);
      if (lies) one.lean = 1.5 + 0.06 * random();
      if (off < 34) here[i % 4]!.push(one);
      else away[i % 4]!.push(one);
    }
    // Near the foot of some of them, it still glows.
    const [wood, coal] = [charred(air, glow, 'step(0.7, vOwn) * smoothstep(0.02, 0.4, grainAt(vStage * 0.23 + vOwn).x + 0.35 - 0.3 * vStage.z) * smoothstep(1.7, 0.1, vStage.z) * 0.55'), charred(air, glow)];
    here.forEach((all, i) => forest.add(planted(close[i]!, wood, all, false)));
    away.forEach((all, i) => this.beyond.add(planted(far[i]!, coal, all, false)));
    for (const [x, y, big] of [[-7, 9, 0.55], [4, 17, 0.7], [-19, -2, 0.8], [-15, 21, 1]] as const) forest.add(smoke(air, new Vector3(x, y, ASHLAND.high(x, y) - 0.3), true, big));
    forest.add(this.beyond);
    await rest();
  }

  private addAnimals(small: BufferGeometry[], large: BufferGeometry[], sparing: boolean): void {
    const { stage: { air }, glow, near, forest } = this;
    this.animal = new Survivor(small, air, glow, sparing ? 9 : 19);
    near.add(this.animal.rig.group);
    // One of the giants. It lies on its side, and ash has covered it.
    const rig = new Rig(bonesOf(triceratops));
    const look = ashen(air);
    for (const shape of large) rig.wear(shape, look, 8).castShadow = false;
    rig.group.position.set(HORNED_AT[0], HORNED_AT[1], ASHLAND.high(HORNED_AT[0], HORNED_AT[1]) + 0.42);
    rig.group.rotation.set(1.34, 0.03, -0.62, 'ZYX');
    rig.turn('neck0', 0.12, -0.1);
    rig.turn('neck1', 0.16, -0.12, 0.1);
    rig.turn('head', 0.2, -0.1, 0.12);
    for (const [part, turn] of [['leftFrontUpper', 0.5], ['leftHindUpper', -0.35], ['rightFrontUpper', -0.2], ['rightHindUpper', 0.25]] as const) if (rig.bones.has(part)) rig.turn(part, turn);
    forest.add(rig.group);
  }

  update(view: ViewState, breeze: number, share: number): void {
    const { stage, dust, forest, near, glow, light } = this;
    const on = dustAt(share);
    const { fires, embers, grey, sun, high } = gloomAt(on);
    const { local } = view;
    const away = local.position.length();
    const down = smooth(Math.log10(away), -0.5, -1.4);
    // The sky: dark, with the glow of far fires in it. Down in the dust it is the log that glows through it, and at last the Sun.
    const [w, z, h, b] = [WEATHER, WEATHER.zenith, WEATHER.horizon, WEATHER.below];
    z.copy(ZENITH).multiplyScalar(grey).lerp(CLEARER, 0.8 * sun);
    h.copy(HORIZON).multiplyScalar(grey).lerp(GOLDEN, 0.7 * sun);
    b.copy(BELOW).multiplyScalar(grey);
    w.smoky = mix(1, 0.6, sun);
    const way = sun > 0 ? [DAWN, high] : fires > 0 ? [BURNS, -2.5] : null;
    WAY.set(...EMBER).normalize();
    if (way) WAY.set(Math.sin(way[0]! * RAD) * Math.cos(way[1]! * RAD), Math.cos(way[0]! * RAD) * Math.cos(way[1]! * RAD), Math.sin(way[1]! * RAD));
    if (sun > 0) w.sunlight.copy(SUNRISE).multiplyScalar(1.15 * sun);
    else if (fires > 0) w.sunlight.copy(FIRES).multiplyScalar(fires);
    else w.sunlight.copy(EMBERS).multiplyScalar(1.15 * down * embers);
    stage.lit({ ...w, sun: [WAY.x, WAY.y, WAY.z], haze: 0.017 + mix(0.04, 0.011, smooth(sun, 0.1, 1)) / Math.max(0.0008, away) * smooth(away, 4, 0.8), exposure: mix(1.9, 1.5, smooth(Math.log10(away), 0.4, -0.4)) * mix(1, 0.72, sun) });
    stage.update(view, breeze);
    this.sky.position.copy(local.position);

    const flickers = 1 + 0.06 * Math.sin(2.1 * breeze + Math.sin(1.3 * breeze)) + 0.05 * Math.sin(5.3 * breeze + 1.7 * Math.sin(0.9 * breeze));
    glow.glows.value = embers * flickers;
    // Shadows are drawn as finely as they are looked at. That goes in steps, or their edges would crawl.
    const reach = STEP ** Math.ceil(Math.log(Math.min(1, Math.max(0.003, 4.5 * away))) / Math.log(STEP) - 1e-9);
    const { target, shadow } = light;
    target.position.set(-0.36 * smooth(reach, 0.1, 1), 0.0, 0.05 * smooth(reach, 0.1, 1));
    if (sun > 0) {
      light.position.copy(target.position).addScaledVector(WAY, 40);
      light.color.setRGB(1, 0.66, 0.43);
      light.intensity = 40 * 40 * 1.7 * sun;
    } else {
      light.position.set(...EMBER);
      light.color.setRGB(1, 0.4, 0.12);
      light.intensity = 1.7 * glow.glows.value;
    }
    const far = light.position.distanceTo(target.position);
    const { camera } = shadow;
    shadow.focus = Math.atan(reach / far) / light.angle;
    camera.near = Math.max(0.05 * far, far - 4 * reach);
    camera.far = far + 4 * reach;
    shadow.normalBias = 0.0035 * reach;
    shadow.bias = -0.0006;
    camera.fov = 2 * light.angle * shadow.focus / RAD;
    camera.updateProjectionMatrix();

    dust.visible = away < 3;
    for (const grains of dust.children) grains.visible = away < grains.userData.until;
    forest.visible = away > DOWN;
    near.visible = away > DOWN;
    // The air is thick enough by then to hide them.
    this.beyond.visible = away > 0.9;
    this.fern!.grow(growsAt(on));
    this.lead(on, breeze, away, local.position);
  }

  /** The animal, the flake that comes down on its nose, and the seed that it finds. */
  private lead(on: number, breeze: number, away: number, eye: Vector3): void {
    const { flake, seed } = this;
    const animal = this.animal!;
    const now = animalAt(on);
    const seen = away > DOWN && away < 9 && now.x > -0.94;
    animal.rig.group.visible = flake.visible = seed.visible = seen;
    if (!seen) return;
    const [z, ahead] = [now.x, now.x + 0.05].map((x) => treads(x, now.y)) as [number, number];
    AT.set(now.x, now.y, z);
    animal.thin(AT.distanceTo(eye) > 0.4);
    const steps = 14 * (now.x + 1);
    const going = smooth(Math.abs(animalAt(on + 0.002).x - animalAt(on - 0.002).x), 0.0006, 0.008);
    animal.pose(AT, 0, { ...now, nod: now.nod + 0.5 * -Math.atan2(ahead - z, 0.05), blink: smooth(Math.abs(on - LANDS - 0.006), 0.012, 0.004), gone: steps, going: going * (1 - now.sits), tail: 0.4 * Math.sin(0.7 * breeze) }, breeze);
    // It falls the last hand's width, stays there for a moment, and is shaken off.
    const falls = (LANDS - on) / 0.045;
    animal.nose(AT);
    const [down, off] = [Math.max(0, falls), Math.max(0, (on - LANDS - 0.004) * 52)];
    flake.visible = falls < 1 && off < 1.2;
    const rocks = down * (1 - down) * 4;
    flake.position.set(AT.x - 0.004 + 0.02 * Math.sin(7 * down) * down + 0.1 * off, AT.y + 0.016 * Math.sin(9 * down + 1) * down + 0.05 * off, AT.z + 0.0016 + 0.14 * down + 0.12 * off - 0.45 * off * off);
    flake.rotation.set(0.7 * rocks * Math.sin(9 * down) + 9 * off, 0.6 * rocks * Math.cos(8 * down), 2 * down + 5 * off);
    if (off > 0) flake.position.z = Math.max(flake.position.z, ASHLAND.high(flake.position.x, flake.position.y) + 0.001);
    // Picked up, turned over, and eaten bit by bit.
    const held = smooth(on, PICKS, PICKS + 0.012);
    animal.held(AT);
    seed.position.set(...SEED).setZ(ASHLAND.high(SEED[0], SEED[1]) + 0.002).lerp(AT, held);
    seed.scale.setScalar(0.0052 * mix(1, 0.42, smooth(on, PICKS + 0.03, 0.62)));
    seed.quaternion.setFromAxisAngle(TILT, 0.3 + 1.2 * held + 0.25 * Math.sin(3.1 * breeze) * held);
    seed.visible = on < 0.6;
  }

  dispose(): void {
    const { stage, group, animal, light } = this;
    group.traverse((one: Object3D) => {
      if (!(one instanceof Mesh || one instanceof Points)) return;
      one.geometry.dispose();
      for (const look of [one.material].flat() as Material[]) {
        for (const value of Object.values(look)) if (value instanceof Texture) value.dispose();
        look.dispose();
      }
      if (one instanceof InstancedMesh) one.dispose();
      if (one instanceof SkinnedMesh) one.skeleton.dispose();
    });
    animal?.dispose();
    light.dispose();
    stage.dispose();
  }
}
const STEP = 1.35;
const [WAY, AT] = [new Vector3(), new Vector3()];
const TILT = new Vector3(0.3, 0.8, 0.52).normalize();

/** The skin of something large that has lain in the ash for weeks. */
const ashen = (air: AirUniforms): MeshStandardMaterial =>
  inAir(new MeshStandardMaterial({ roughness: 1 }), air, {
    fragmentTop: `${UNEVEN}${ENDLESS}`,
    colour: /* glsl */ `
      float away = max(length(vStage - eye), 1e-4);
      vec4 broad = grainAt(vStage * 0.3);
      vec4 fine = endless(vStage, 0.006 * away);
      vec3 faces = mat3(toStage) * normalize(vNormal);
      float ashen = smoothstep(-0.1, 0.7, faces.z + 0.35 * fine.x + 0.5 * broad.x);
      diffuseColor.rgb = mix(vec3(0.07, 0.06, 0.052), vec3(0.42, 0.4, 0.375), ashen) * (1.0 + 0.4 * fine.x);`,
    normal: 'normal = uneven(normal, fine.yzw * 0.02 + broad.yzw * 0.02);',
  });
