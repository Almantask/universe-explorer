import { Bone, BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, Quaternion, Skeleton, SkinnedMesh, Sphere, SphereGeometry, Vector3, type DataTexture, type MeshStandardMaterial } from 'three';
import type { AirUniforms } from './air';
import type { BeastTask } from './beast.worker';
import { smooth } from './chance';
import { eyeLook, hide } from './hide';
import { bonesOf, buildOf, EYE, headPlace, LEGS, NOD, sculptSauropod, type Sculpted } from './sauropod';

/** Sculpts a beast beside the page, or on it where there are no workers. */
export function sculpted(task: BeastTask): Promise<Sculpted[]> {
  if (typeof Worker === 'undefined') return Promise.resolve(sculptSauropod(task.young, task.cell, task.fine));
  return new Promise((done) => {
    const worker = new Worker(new URL('./beast.worker.ts', import.meta.url), { type: 'module' });
    const finish = (parts: Sculpted[]) => {
      worker.terminate();
      done(parts);
    };
    worker.onmessage = ({ data }: MessageEvent<Sculpted[]>) => finish(data);
    worker.onerror = ({ message }) => {
      console.warn('Sculpting without a worker', message);
      finish(sculptSauropod(task.young, task.cell, task.fine));
    };
    worker.postMessage(task);
  });
}

/** What a beast does at a moment. Angles are in radians. */
export interface Doing {
  /** Metres it has walked, and from 0 to 1 how much it is walking now rather than standing. */
  walked: number;
  going: number;
  /** How far it holds its neck up, turns it to its left, and bends it into an S, from rest. */
  lift: number;
  turn: number;
  curl: number;
  /** How far the head looks up, turns to its left and tilts, and how wide the mouth is open, from 0 to 1. */
  nod: number;
  look: number;
  tilt: number;
  bite: number;
  /** From 0 to 1, how far its eyes are closed. */
  blink: number;
}
export const RESTING: Doing = { walked: 0, going: 0, lift: 0, turn: 0, curl: 0, nod: 0, look: 0, tilt: 0, bite: 0, blink: 0 };

/** Metres from where a foot lands to where it lands next, and for which part of that it stands. */
export const STRIDE = 2.7;
const STANDS = 0.78;
const [ACROSS, UPWARDS] = [new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const AHEAD = new Vector3(1, 0, 0);

export interface BeastLook {
  parts: BufferGeometry[];
  young: boolean;
}

export function beastShape(parts: Sculpted[], young: boolean): BeastLook {
  return {
    young,
    parts: parts.map(({ places, normals, colours, faces, bones, weights, skin }) => {
      const shape = new BufferGeometry();
      shape.setAttribute('position', new BufferAttribute(places, 3));
      shape.setAttribute('normal', new BufferAttribute(normals, 3));
      shape.setAttribute('color', new BufferAttribute(colours, 3));
      shape.setAttribute('skinIndex', new BufferAttribute(bones, 4));
      shape.setAttribute('skinWeight', new BufferAttribute(weights, 4));
      shape.setAttribute('skin', new BufferAttribute(skin, 4));
      shape.setIndex(new BufferAttribute(faces, 1));
      return shape;
    }),
  };
}

/** A long-necked dinosaur that walks, breathes, looks around and eats. */
export class Beast {
  readonly group = new Group();
  private readonly bones = new Map<string, Bone>();
  private readonly rest = new Map<string, Vector3>();
  private readonly breath = { value: 0 };
  private readonly lids: { lid: Mesh; side: number }[] = [];
  /** Between its teeth, from the joint of its head. */
  private readonly lips: Vector3;
  /** So that not all of them do the same at once. */
  private readonly own: number;

  constructor({ parts, young }: BeastLook, sheet: DataTexture, air: AirUniforms, { size = 1, own = 0, eyes = true } = {}) {
    this.own = own;
    this.group.scale.setScalar(size);
    const build = buildOf(young);
    const all = bonesOf(build);
    for (const { name, parent, at } of all) {
      const bone = new Bone();
      bone.name = name;
      this.rest.set(name, new Vector3(...at));
      bone.position.copy(this.rest.get(name)!);
      if (parent) bone.position.sub(this.rest.get(parent)!);
      this.bones.set(name, bone);
      (parent ? this.bones.get(parent)! : this.group).add(bone);
    }
    this.lips = new Vector3(...headPlace(build.knots, build.head, 0.62, 0, -0.2)).sub(this.rest.get('head')!);
    this.group.updateMatrixWorld(true);
    const toRest = all.map(({ at }) => new Matrix4().makeTranslation(-at[0], -at[1], -at[2]));
    const skeleton = new Skeleton([...this.bones.values()], toRest);
    const look = hide(sheet, air, { breath: this.breath });
    for (const part of parts) {
      const mesh = new SkinnedMesh(part, look);
      mesh.bind(skeleton, new Matrix4());
      // Wide enough for whatever it does.
      mesh.boundingSphere = new Sphere(new Vector3(0, 0, 6), 14);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    if (eyes) this.addEyes(build, look, air);
  }

  private addEyes({ knots, head }: ReturnType<typeof buildOf>, look: MeshStandardMaterial, air: AirUniforms): void {
    const wet = eyeLook(air);
    const ball = new SphereGeometry(EYE.size * head, 32, 20);
    for (const side of [1, -1]) {
      const eye = new Mesh(ball, wet);
      const [x, y, z] = headPlace(knots, head, EYE.at[0], side * EYE.at[1], EYE.at[2]);
      eye.position.set(x, y, z).sub(this.rest.get('head')!);
      // They look to the side, a little ahead and down.
      eye.rotation.set(0, 0.12, side * 1.2, 'ZYX');
      eye.receiveShadow = true;
      this.bones.get('head')!.add(eye);
      const cover = new SphereGeometry(EYE.size * head * 1.13, 32, 12, 0, 2 * Math.PI, 0, 0.62 * Math.PI * 0.8).rotateX(Math.PI / 2);
      dressLid(cover);
      const lid = new Mesh(cover, look);
      this.lids.push({ lid, side });
      eye.add(lid);
    }
  }

  /** Puts it where it is, facing `heading` from the east, and has it do something. */
  pose(at: Vector3, heading: number, { walked, going, lift, turn, curl, nod, look, tilt, bite, blink }: Doing, breeze: number): void {
    const { group, own } = this;
    const time = breeze + 7.3 * own;
    group.position.copy(at);
    group.quaternion.setFromAxisAngle(UPWARDS, heading);
    const step = walked / STRIDE + own;
    const round = 2 * Math.PI * step;

    this.breath.value = 0.05 * Math.sin(time * 1.15);
    const pelvis = this.bones.get('pelvis')!;
    pelvis.position.copy(this.rest.get('pelvis')!);
    pelvis.position.z += going * (0.05 * Math.cos(2 * round) - 0.07) + 0.008 * Math.sin(time * 1.15);
    pelvis.position.y += going * 0.07 * Math.sin(round);
    pelvis.quaternion.setFromAxisAngle(AHEAD, -going * 0.025 * Math.sin(round)).multiply(QUARTER.setFromAxisAngle(UPWARDS, going * 0.03 * Math.cos(round)));
    this.turnBone('chest', 0.006 * Math.sin(time * 1.15 + 0.6) + going * 0.012 * Math.cos(2 * round + 0.8), -going * 0.045 * Math.cos(round), going * 0.03 * Math.sin(round));
    pelvis.updateMatrix();
    const chest = this.bones.get('chest')!;
    chest.updateMatrix();
    HELD.pelvis.copy(pelvis.matrix);
    HELD.chest.multiplyMatrices(pelvis.matrix, chest.matrix);

    // The neck follows the steps a little later the farther out, and is never quite still.
    for (let i = 0; i < 7; i++) {
      const share = 0.6 + 0.8 * (1 - Math.abs(i - 2.5) / 4.5);
      const bent = (i < 3 ? -1 : 1) * curl * 0.16;
      const nods = going * 0.014 * Math.cos(2 * round - 0.5 - 0.35 * i) + 0.006 * Math.sin(0.7 * time - 0.4 * i);
      const sways = going * 0.018 * Math.sin(round - 0.4 - 0.3 * i) + 0.009 * Math.sin(0.43 * time + 1.1 - 0.45 * i);
      this.turnBone(`neck${i}`, (-lift * share) / 7 + bent + nods, (turn * share) / 7 + sways, 0.25 * sways);
    }
    this.turnBone('head', -nod + 0.02 * Math.sin(0.9 * time), look + 0.03 * Math.sin(0.31 * time), tilt);
    this.turnBone('jaw', 0.42 * bite, 0, 0);
    for (let i = 1; i <= 5; i++) {
      const later = 0.55 * i;
      this.turnBone(`tail${i}`, 0.01 * i * Math.sin(0.6 * time - later) - going * 0.012 * Math.cos(2 * round - later), going * 0.06 * Math.sin(round - later) + 0.028 * i * Math.sin(0.37 * time - later), 0);
    }
    for (const leg of LEGS) this.step(leg, step + leg.when, going);

    const flutter = Math.min(1, Math.max(blink, 1 - Math.abs((time * 0.21) % 1 - 0.5) / 0.022));
    for (const { lid, side } of this.lids) lid.rotation.set(0, 0.42 * Math.PI * smooth(flutter, 0, 1) - 0.16 * Math.PI, side * 0.12);
  }

  /** Where its mouth is, for something that it holds, along the axes of the head and in metres. */
  mouth(out: Matrix4, size: number): Matrix4 {
    const head = this.bones.get('head')!;
    head.updateWorldMatrix(true, false);
    out.copy(head.matrixWorld);
    // Without all that the scene is in.
    if (this.group.parent) out.premultiply(INTO.copy(this.group.parent.matrixWorld).invert());
    return out.multiply(PLACE.makeRotationY(-NOD).setPosition(this.lips)).scale(LEFTWARDS.setScalar(size));
  }

  /** Up and down, to the left, and a tilt. */
  private turnBone(name: string, down: number, left: number, tilt: number): void {
    this.bones.get(name)!.quaternion.setFromAxisAngle(UPWARDS, left).multiply(QUARTER.setFromAxisAngle(ACROSS, down)).multiply(QUARTER.setFromAxisAngle(AHEAD, tilt));
  }

  /** Puts a foot where the walk has it, and bends the leg to reach it. */
  private step({ name, joints, thick }: (typeof LEGS)[number], phase: number, going: number): void {
    const through = phase - Math.floor(phase);
    const half = (STRIDE * STANDS) / 2;
    let [ahead, up, heel] = [0, 0, 0];
    if (through < STANDS) {
      const stood = through / STANDS;
      ahead = half * (1 - 2 * stood);
      heel = 0.42 * smooth(stood, 0.74, 1);
    } else {
      const flown = (through - STANDS) / (1 - STANDS);
      ahead = -half * Math.cos(Math.PI * flown);
      up = 0.34 * Math.sin(Math.PI * flown) ** 1.3;
      heel = 0.42 * (1 - smooth(flown, 0.1, 0.85)) - 0.12 * Math.sin(Math.PI * smooth(flown, 0.6, 1));
    }
    // Whoever stands has its feet nearly below itself.
    ahead *= 0.35 + 0.65 * going;
    heel *= 0.3 + 0.7 * going;

    const chest = name.endsWith('Front');
    const parent = chest ? HELD.chest : HELD.pelvis;
    const [hip, knee, ankle, sole] = joints.map((joint) => new Vector3(...joint)) as [Vector3, Vector3, Vector3, Vector3];
    const from = hip.clone().sub(this.rest.get(chest ? 'chest' : 'pelvis')!).applyMatrix4(parent);
    // It rolls over its toes.
    const toe = new Vector3(sole.x + 0.9 * thick[3], sole.y, 0);
    const foot = new Quaternion().setFromAxisAngle(ACROSS, heel);
    const to = ankle.clone().sub(toe).applyQuaternion(foot).add(toe);
    to.x += ahead;
    to.z += up;
    const [upper, lower] = [knee.distanceTo(hip), ankle.distanceTo(knee)];
    const way = to.clone().sub(from);
    const long = Math.min(way.length(), 0.9995 * (upper + lower));
    way.normalize();
    // Knees bend ahead, elbows back.
    const bends = new Vector3(chest ? -1 : 1, 0, 0);
    bends.addScaledVector(way, -bends.dot(way)).normalize();
    const along = (upper * upper - lower * lower + long * long) / (2 * long);
    const off = Math.sqrt(Math.max(0, upper * upper - along * along));
    const middle = from.clone().addScaledVector(way, along).addScaledVector(bends, off);
    const end = from.clone().addScaledVector(way, long);

    const held = new Quaternion().setFromRotationMatrix(parent).invert();
    const first = new Quaternion().setFromUnitVectors(knee.clone().sub(hip).normalize(), middle.clone().sub(from).normalize());
    const second = new Quaternion().setFromUnitVectors(ankle.clone().sub(knee).normalize(), end.sub(middle).normalize());
    this.bones.get(`${name}Upper`)!.quaternion.copy(held.multiply(first));
    this.bones.get(`${name}Lower`)!.quaternion.copy(first.invert().multiply(second));
    this.bones.get(`${name}Foot`)!.quaternion.copy(second.invert().multiply(foot));
  }
}

const QUARTER = new Quaternion();
const [INTO, PLACE, LEFTWARDS] = [new Matrix4(), new Matrix4(), new Vector3()];
const HELD = { pelvis: new Matrix4(), chest: new Matrix4() };

/** A lid has the skin of the rest, but no bones. */
function dressLid(shape: BufferGeometry): void {
  const count = shape.getAttribute('position').count;
  const [colours, skin, bones, weights] = [new Float32Array(3 * count), new Float32Array(4 * count), new Uint8Array(4 * count), new Float32Array(4 * count)];
  for (let i = 0; i < count; i++) {
    colours.set([0.1, 0.075, 0.055], 3 * i);
    skin.set([18, 0.4, 0, 1], 4 * i);
    weights[4 * i] = 1;
  }
  shape.setAttribute('color', new BufferAttribute(colours, 3));
  shape.setAttribute('skin', new BufferAttribute(skin, 4));
  shape.setAttribute('skinIndex', new BufferAttribute(bones, 4));
  shape.setAttribute('skinWeight', new BufferAttribute(weights, 4));
}
