import { Bone, BufferAttribute, BufferGeometry, Group, Matrix4, Object3D, Quaternion, Skeleton, SkinnedMesh, Sphere, Vector3, type Material } from 'three';
import type { BoneAt, Limb, Sculpted } from './body';

export const [AHEAD, ACROSS, UPWARDS] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

export function skinShape({ places, normals, colours, faces, bones, weights, skin }: Sculpted): BufferGeometry {
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(places, 3));
  shape.setAttribute('normal', new BufferAttribute(normals, 3));
  shape.setAttribute('color', new BufferAttribute(colours, 3));
  shape.setAttribute('skinIndex', new BufferAttribute(bones, 4));
  shape.setAttribute('skinWeight', new BufferAttribute(weights, 4));
  shape.setAttribute('skin', new BufferAttribute(skin, 4));
  shape.setIndex(new BufferAttribute(faces, 1));
  return shape;
}

/** Where a foot is and how it stands, along the axes of the animal: the ball of the foot, how far its heel is lifted, how much its toes hang, and how it is turned. */
export interface Foothold {
  at: Vector3;
  heel: number;
  toes: number;
  turn: number;
}

/** The bones of an animal, with its skin on them. */
export class Rig {
  readonly group = new Group();
  readonly bones = new Map<string, Bone>();
  readonly rest = new Map<string, Vector3>();
  readonly skeleton: Skeleton;

  constructor(all: readonly BoneAt[]) {
    for (const { name, parent, at } of all) {
      const bone = new Bone();
      bone.name = name;
      this.rest.set(name, new Vector3(...at));
      bone.position.copy(this.rest.get(name)!);
      if (parent) bone.position.sub(this.rest.get(parent)!);
      this.bones.set(name, bone);
      (parent ? this.bones.get(parent)! : this.group).add(bone);
    }
    this.skeleton = new Skeleton([...this.bones.values()], all.map(({ at }) => new Matrix4().makeTranslation(-at[0], -at[1], -at[2])));
  }

  /** Puts skin on it, which reaches at most so far from its middle whatever it does. */
  wear(shape: BufferGeometry, look: Material, reach: number, depth?: Material): SkinnedMesh {
    const mesh = new SkinnedMesh(shape, look);
    mesh.bind(this.skeleton, new Matrix4());
    mesh.boundingSphere = new Sphere(new Vector3(0, 0, 0.3 * reach), reach);
    mesh.castShadow = mesh.receiveShadow = true;
    if (depth) mesh.customDepthMaterial = depth as never;
    this.group.add(mesh);
    return mesh;
  }

  /** Fixes something to a bone, at a place that is told as on the resting animal. */
  fix(bone: string, thing: Object3D, at: readonly [number, number, number] = [0, 0, 0]): void {
    thing.position.set(...at).sub(this.rest.get(bone)!);
    this.bones.get(bone)!.add(thing);
  }

  /** Up and down, to the left, and a tilt. */
  turn(name: string, down: number, left = 0, tilt = 0): void {
    this.bones.get(name)!.quaternion.setFromAxisAngle(UPWARDS, left).multiply(TURN.setFromAxisAngle(ACROSS, down)).multiply(TURN.setFromAxisAngle(AHEAD, tilt));
  }

  /** Moves a bone away from where it rests. */
  shift(name: string, x: number, y: number, z: number): void {
    const bone = this.bones.get(name)!;
    const { parent } = bone;
    bone.position.copy(this.rest.get(name)!).add(SHIFT.set(x, y, z));
    if (parent instanceof Bone) bone.position.sub(this.rest.get(parent.name)!);
  }

  /** Where a bone is and how it is turned, along the axes of the animal. */
  placeOf(name: string, out: Matrix4): Matrix4 {
    out.identity();
    for (let bone: Object3D | null = this.bones.get(name)!; bone instanceof Bone; bone = bone.parent) {
      bone.updateMatrix();
      out.premultiply(bone.matrix);
    }
    return out;
  }

  /** Bends a leg of four bones so that its foot is where it should be. `bends` is 1 for knees and -1 for elbows. */
  stand({ parent, joints, parts }: Limb, { at, heel, toes, turn }: Foothold, bends: 1 | -1 | readonly [number, number, number]): void {
    const [hip, knee, ankle, ball] = joints.map((joint) => new Vector3(...joint)) as [Vector3, Vector3, Vector3, Vector3];
    this.placeOf(parent, HELD);
    const from = hip.clone().sub(this.rest.get(parent)!).applyMatrix4(HELD);
    const about = new Quaternion().setFromAxisAngle(UPWARDS, turn);
    const foot = about.clone().multiply(TURN.setFromAxisAngle(ACROSS, heel));
    const to = ankle.clone().sub(ball).applyQuaternion(foot).add(at);
    const [upper, lower] = [knee.distanceTo(hip), ankle.distanceTo(knee)];
    const way = to.clone().sub(from);
    const long = Math.min(0.9985 * (upper + lower), Math.max(1.02 * Math.abs(upper - lower), way.length()));
    way.normalize();
    const side = typeof bends === 'number' ? new Vector3(bends, 0, 0).applyQuaternion(about) : new Vector3(...bends);
    side.addScaledVector(way, -side.dot(way)).normalize();
    const along = (upper * upper - lower * lower + long * long) / (2 * long);
    const middle = from.clone().addScaledVector(way, along).addScaledVector(side, Math.sqrt(Math.max(0, upper * upper - along * along)));
    const end = from.clone().addScaledVector(way, long);
    const held = new Quaternion().setFromRotationMatrix(HELD).invert();
    const first = new Quaternion().setFromUnitVectors(knee.clone().sub(hip).normalize(), middle.clone().sub(from).normalize());
    const second = new Quaternion().setFromUnitVectors(ankle.clone().sub(knee).normalize(), end.sub(middle).normalize());
    this.bones.get(parts[0]!)!.quaternion.copy(held.multiply(first));
    this.bones.get(parts[1]!)!.quaternion.copy(first.invert().multiply(second));
    this.bones.get(parts[2]!)!.quaternion.copy(second.invert().multiply(foot));
    if (parts[3]) this.bones.get(parts[3])!.quaternion.copy(foot.invert().multiply(about).multiply(TURN.setFromAxisAngle(ACROSS, toes)));
  }

  /**
   * Bends an arm or a leg so that its wrist or ankle is at a place, with its elbow or knee to one side. `turned` is how the hand or
   * the foot is turned from how it rests. All of it is told along the axes of the animal.
   */
  bend({ parent, joints, parts }: Limb, to: Vector3, turned: Quaternion, side: Vector3): void {
    const [root, joint, end] = joints.map((at) => new Vector3(...at)) as [Vector3, Vector3, Vector3];
    this.placeOf(parent, HELD);
    const from = root.clone().sub(this.rest.get(parent)!).applyMatrix4(HELD);
    const [upper, lower] = [joint.distanceTo(root), end.distanceTo(joint)];
    const way = to.clone().sub(from);
    const long = Math.min(0.9985 * (upper + lower), Math.max(1.02 * Math.abs(upper - lower), way.length()));
    way.normalize();
    const out = side.clone().addScaledVector(way, -side.dot(way)).normalize();
    const along = (upper * upper - lower * lower + long * long) / (2 * long);
    const middle = from.clone().addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(0, upper * upper - along * along)));
    const last = from.clone().addScaledVector(way, long).sub(middle).normalize();
    const held = new Quaternion().setFromRotationMatrix(HELD).invert();
    // The elbow turns with the plane that the arm bends in, or its skin would be wrung.
    const first = framed(joint.clone().sub(root), bendOf(root, joint, end)).invert().premultiply(framed(middle.clone().sub(from), out));
    const axis = end.clone().sub(joint).normalize();
    const second = new Quaternion().setFromUnitVectors(axis.clone().applyQuaternion(first), last).multiply(first);
    // The forearm turns half as far as the hand.
    const twist = second.clone().invert().multiply(turned);
    const much = 2 * Math.atan2(twist.x * axis.x + twist.y * axis.y + twist.z * axis.z, twist.w);
    second.multiply(TURN.setFromAxisAngle(axis, 0.5 * Math.atan2(Math.sin(much), Math.cos(much))));
    this.bones.get(parts[0]!)!.quaternion.copy(held.multiply(first));
    this.bones.get(parts[1]!)!.quaternion.copy(first.clone().invert().multiply(second));
    this.bones.get(parts[2]!)!.quaternion.copy(second.invert().multiply(turned));
  }

  /** Lays a limb along points, one for each of its joints, that are told along the axes of the animal. */
  reach({ parent, joints, parts }: Limb, points: readonly Vector3[]): void {
    const held = new Quaternion().setFromRotationMatrix(this.placeOf(parent, HELD));
    const [was, now, whole] = [new Vector3(), new Vector3(), new Quaternion()];
    parts.forEach((part, i) => {
      was.set(...joints[i + 1]!).sub(SHIFT.set(...joints[i]!)).normalize();
      now.copy(points[i + 1]!).sub(points[i]!).normalize();
      whole.setFromUnitVectors(was, now);
      this.bones.get(part)!.quaternion.copy(held.invert()).multiply(whole);
      held.copy(whole);
    });
  }

  dispose(): void {
    this.skeleton.dispose();
  }
}

/** To which side a limb is bent where it rests. */
function bendOf(root: Vector3, joint: Vector3, end: Vector3): Vector3 {
  const way = end.clone().sub(root).normalize();
  const out = joint.clone().sub(root);
  return out.addScaledVector(way, -out.dot(way)).normalize();
}
/** Axes with x along a bone and y to the side that it is bent to. */
function framed(along: Vector3, side: Vector3): Quaternion {
  const x = along.clone().normalize();
  const y = side.clone().addScaledVector(x, -side.dot(x)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)));
}

const [TURN, SHIFT, HELD] = [new Quaternion(), new Vector3(), new Matrix4()];
