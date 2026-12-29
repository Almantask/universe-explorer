import { BufferAttribute, BufferGeometry, Color, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3, type IUniform } from 'three';
import { inAir, type AirUniforms } from './air';
import { bonesOf } from './body';
import { chance, mix, smooth } from './chance';
import { bareLook, furred, thinned } from './fur';
import { glowsAround, type Glow } from './glow';
import { ACROSS, AHEAD, Rig, UPWARDS } from './rig';
import { onSmallHead, survivor, SURVIVOR_ARMS, SURVIVOR_EYE, SURVIVOR_LEGS, SURVIVOR_SCALE } from './survivor';

export interface Sniffing {
  /** From 0 to 1, how far it sits up on its hind legs, with its paws at its mouth. */
  sits: number;
  /** How far it is stretched out ahead, and how low it keeps. */
  stretch: number;
  low: number;
  /** Its head: lowered, turned to its left, and tilted to its left. */
  nod: number;
  turn: number;
  tilt: number;
  /** From 0 to 1, how much it nibbles, how far its eyes are shut, and how far its ears lie back. */
  nibbles: number;
  blink: number;
  ears: number;
  /** Where its feet are in their stride, in turns, and how much it goes. */
  gone: number;
  going: number;
  tail: number;
}

/** Hairs that it feels its way with, in the measures of the animal: thin tubes that bend back and down. */
function whiskers(side: number): BufferGeometry {
  const random = chance(side > 0 ? 31 : 32);
  const [places, normals, faces]: [number[], number[], number[]] = [[], [], []];
  for (let i = 0; i < 17; i++) {
    const [row, column] = [i % 4, Math.floor(i / 4)];
    const at = new Vector3(...onSmallHead(0.655 - 0.042 * column + 0.006 * random(), side * (0.066 + 0.012 * column), -0.07 + 0.021 * (row - 1.5) + 0.004 * random()));
    const long = mix(0.42, 0.95, column / 4) * (0.8 + 0.35 * random());
    const way = new Vector3(0.42 - 0.3 * (column / 4) - 0.15 * random(), side, 0.3 * (row - 1.2) * 0.8 + 0.12 * random()).normalize();
    const bent = new Vector3(-0.55, 0, -0.35 + 0.12 * row).multiplyScalar(1 / long);
    const steps = 12;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const here = at.clone().addScaledVector(way, long * t).addScaledVector(bent, 0.35 * (long * t) ** 2);
      const thick = 0.0034 * (1 - t) ** 0.8 + 0.0006;
      for (let c = 0; c < 3; c++) {
        const turn = (6.283 * c) / 3;
        const [a, b] = [Math.cos(turn), Math.sin(turn)];
        places.push(here.x + thick * a, here.y, here.z + thick * b);
        normals.push(a, 0, b);
        if (k === steps) continue;
        const [p, q] = [places.length / 3 - 1, places.length / 3 - 1 - c + ((c + 1) % 3)];
        faces.push(p, q, p + 3, q, q + 3, p + 3);
      }
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  shape.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  shape.setIndex(faces);
  return shape;
}

/** A dark eye, wet enough to mirror what glows around it. */
const darkEye = (air: AirUniforms, glow: Glow): MeshStandardMaterial =>
  inAir(new MeshStandardMaterial({ color: new Color(0.012, 0.007, 0.005), roughness: 0.05 }), air, {
    uniforms: glow as unknown as Record<string, IUniform>,
    fragmentTop: glowsAround,
    normal: /* glsl */ `
      vec3 sight = normalize(vStage - eye);
      vec3 faces = mat3(toStage) * normal;
      vec3 back = reflect(sight, faces);
      float bounce = 0.03 + 0.97 * pow(1.0 - max(dot(-sight, faces), 0.0), 5.0);
      totalEmissiveRadiance += roundAbout(vStage, back) * bounce * 1.3;`,
  });

/** One of those that got through, with fur. */
export class Survivor {
  readonly rig = new Rig(bonesOf(survivor));
  private readonly lids: { lid: Mesh; side: number }[] = [];
  /** Draws less of its fur, for when it is further away. */
  readonly thin: (thin: boolean) => void;

  constructor(shapes: readonly BufferGeometry[], air: AirUniforms, glow: Glow, layers: number) {
    const { rig } = this;
    const bare = bareLook(air, 1.6);
    for (const shape of shapes) rig.wear(shape, bare, 3);
    // Its body, its head and its chin have fur.
    const fur = furred(rig, shapes.slice(0, 3), air, { long: 0.2, apart: 0.0085, layers, reach: 3, lies: [-1, 0, -0.22], flat: 0.85, ends: [1.5, 1.38, 1.2] });
    this.thin = (thin) => thinned(fur, { layers }, thin);
    const eye = darkEye(air, glow);
    const hair = inAir(new MeshStandardMaterial({ color: new Color(0.2, 0.16, 0.13), roughness: 0.4 }), air, { through: 0.9, tinge: [1.3, 1, 0.75] });
    const [f, s, u] = SURVIVOR_EYE.at;
    for (const side of [1, -1]) {
      const ball = new Mesh(new SphereGeometry(SURVIVOR_EYE.size, 40, 28), eye);
      ball.rotation.set(0, -0.15, side * 1.1, 'ZYX');
      ball.receiveShadow = true;
      rig.fix('head', ball, onSmallHead(f, side * s, u));
      const cover = new SphereGeometry(SURVIVOR_EYE.size * 1.13, 28, 12, 0, 2 * Math.PI, 0, 0.5 * Math.PI).rotateX(Math.PI / 2);
      const count = cover.getAttribute('position').count;
      cover.setAttribute('color', new BufferAttribute(new Float32Array(3 * count).fill(0.06), 3));
      cover.setAttribute('skin', new BufferAttribute(new Float32Array(4 * count).fill(1), 4));
      const lid = new Mesh(cover, bare);
      this.lids.push({ lid, side });
      ball.add(lid);
      const all = new Mesh(whiskers(side), hair);
      all.position.set(0, 0, 0).sub(rig.rest.get('head')!);
      rig.bones.get('head')!.add(all);
    }
  }

  /** `at` is the ground below its middle. */
  pose(at: Vector3, heading: number, { sits, stretch, low, nod, turn, tilt, nibbles, blink, ears, gone, going, tail }: Sniffing, breeze: number): void {
    const { rig } = this;
    rig.group.position.copy(at);
    rig.group.rotation.set(0, 0, heading);
    rig.group.scale.setScalar(SURVIVOR_SCALE);
    // It breathes three times a second.
    const breath = Math.sin(6.283 * 2.7 * breeze);
    const sniff = Math.sin(6.283 * 6.3 * breeze) * (0.35 + 0.65 * smooth(Math.sin(1.1 * breeze), -0.2, 0.5)) * (1 - nibbles);
    const round = 6.283 * gone;
    const up = 0.5 * sits;
    rig.shift('pelvis', -0.1 * sits + 0.1 * stretch, 0, -0.12 * low + 0.06 * sits + 0.02 * going * Math.cos(2 * round));
    rig.turn('pelvis', -up + 0.05 * low, 0.05 * going * Math.sin(round), 0);
    rig.turn('chest', -0.4 * sits - 0.06 * stretch + 0.012 * breath, 0.2 * turn - 0.05 * going * Math.sin(round), 0);
    rig.turn('neck', 0.5 * sits + 0.4 * nod - 0.1 * stretch, 0.35 * turn, 0.3 * tilt);
    rig.turn('head', 0.55 * sits + 0.6 * nod + 0.012 * sniff, 0.55 * turn, 0.7 * tilt);
    rig.bones.get('chest')!.scale.set(1, 1 + 0.018 * breath, 1 + 0.012 * breath);
    rig.turn('jaw', nibbles * (0.03 + 0.03 * Math.sin(6.283 * 5.1 * breeze)));
    for (const [name, side] of [['leftEar', 1], ['rightEar', -1]] as const) {
      const flicks = Math.exp(-((((0.31 * breeze + 0.23 * side) % 1) - 0.5) ** 2) / 0.0009);
      rig.turn(name, -0.9 * ears + 0.25 * flicks, side * (0.3 * ears - 0.35 * flicks), side * -0.35 * ears);
    }
    for (let i = 1; i <= 3; i++) rig.turn(`tail${i}`, 0.8 * up * (i === 1 ? 1 : 0) + 0.02 * Math.sin(2 * breeze + i), 0.25 * tail + 0.06 * Math.sin(1.7 * breeze - i));
    // Two feet across from each other go together.
    SURVIVOR_LEGS.forEach((leg, i) => {
      const { at: foot, lift } = pace(round + (i ? Math.PI : 0), going);
      const ball = leg.joints[3]!;
      rig.stand(leg, { at: FOOT.set(ball[0] + 0.3 * foot + 0.14 * sits, ball[1], ball[2] + 0.12 * lift), heel: 0.6 * lift, toes: 0.4 * lift, turn: (i ? -1 : 1) * 0.12 }, 1);
    });
    SURVIVOR_ARMS.forEach((arm, i) => {
      const side = i ? -1 : 1;
      const { at: foot, lift } = pace(round + (i ? 0 : Math.PI), going);
      const wrist = arm.joints[2]!;
      // On the ground, or at its mouth, wherever that is just then.
      HOLD.set(...onSmallHead(0.58, side * 0.115, -0.235 + 0.012 * nibbles * Math.sin(6.283 * 2.55 * breeze))).sub(rig.rest.get('head')!).applyMatrix4(rig.placeOf('head', MATRIX));
      FOOT.set(wrist[0] + 0.26 * foot + 0.14 * stretch, wrist[1], wrist[2] + 0.13 * lift).lerp(HOLD, smooth(sits, 0.35, 1));
      const flat = TURN.setFromAxisAngle(ACROSS, 0.7 * lift).clone();
      const held = new Quaternion().setFromRotationMatrix(MATRIX).multiply(new Quaternion().setFromAxisAngle(UPWARDS, -side * 0.75)).multiply(new Quaternion().setFromAxisAngle(AHEAD, side * 1.25)).multiply(new Quaternion().setFromAxisAngle(ACROSS, -0.35));
      rig.bend(arm, FOOT, flat.slerp(held, smooth(sits, 0.35, 1)), SIDE.set(-0.7, side * 0.55, -0.25));
    });
    const shut = Math.max(blink, smooth(1 - Math.abs(((breeze * 0.27) % 1) - 0.5) / 0.012, 0, 1));
    for (const { lid, side } of this.lids) lid.rotation.set(side * 0.1, mix(-2.3, -0.75, shut), 0);
  }

  /** Where the tip of its nose is, on the stage, after it has been posed. */
  nose(out: Vector3): Vector3 {
    const { rig } = this;
    rig.group.updateMatrixWorld(true);
    return out.set(...onSmallHead(0.64, 0, 0.0)).sub(rig.rest.get('head')!).applyMatrix4(rig.placeOf('head', MATRIX)).applyMatrix4(rig.group.matrix);
  }

  /** Where the paws hold something, on the stage, after it has been posed. */
  held(out: Vector3): Vector3 {
    const { rig } = this;
    rig.group.updateMatrixWorld(true);
    return out.set(...onSmallHead(0.72, 0, -0.17)).sub(rig.rest.get('head')!).applyMatrix4(rig.placeOf('head', MATRIX)).applyMatrix4(rig.group.matrix);
  }

  dispose(): void {
    this.rig.dispose();
  }
}

const [FOOT, SIDE, HOLD] = [new Vector3(), new Vector3(), new Vector3()];
const [TURN, MATRIX] = [new Quaternion(), new Matrix4()];
/** Where a foot is in its stride: how far ahead, from -0.5 to 0.5, and how high. */
function pace(round: number, going: number): { at: number; lift: number } {
  const t = (((round / 6.28318) % 1) + 1) % 1;
  return t < 0.45 ? { at: going * (smooth(t / 0.45, 0, 1) - 0.5), lift: going * Math.sin((Math.PI * t) / 0.45) } : { at: going * (0.5 - (t - 0.45) / 0.55), lift: 0 };
}
