import { BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, type BufferGeometry, type Material, type Quaternion, type ShaderMaterial, type Texture, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Grain } from '@universe/layers';
import type { Thing } from '../../garden';
import { seededRandom } from '../clouds';

/** What something looks like around its opening. */
export interface Build {
  /** In millimetres, around the grain. */
  object: Group;
  /** What lies right beside the grain, in micrometres. */
  close: Mesh[];
  /** Materials with a skin of their own have to be told about the light. */
  skins?: ShaderMaterial[];
  /** Gets the widest picture too, if it shows that around the opening, or nothing when it is taken away. */
  arrived?: (picture: Texture | null) => void;
  grain: (thing: Thing) => Omit<ConstructorParameters<typeof Grain>[0], 'crystal' | 'depth' | 'skin' | 'pictures' | 'stirs' | 'laid' | 'wet' | 'filling' | 'cut' | 'ripples' | 'beyondLight'>;
}

/** What it stands on: in metres, from the ground up. */
export interface StandModel {
  model: Group;
  skins?: ShaderMaterial[];
}

/** Lying within this many millimetres of the grain, others belong to its own frame. */
const CLOSE_GRAINS = 2.6;
export const TWO_SIDED = { side: 2 } as const;
const UP = new Vector3(0, 0, 1);

export const paint = (color: number, more: ConstructorParameters<typeof MeshLambertMaterial>[0] = {}) => new MeshLambertMaterial({ color, ...more });

export function box(size: [number, number, number], at: [number, number, number], material: MeshLambertMaterial | ShaderMaterial): Mesh {
  const mesh = new Mesh(new BoxGeometry(...size), material);
  mesh.position.set(...at);
  return mesh;
}

export function place(geometry: BufferGeometry, material: MeshLambertMaterial | ShaderMaterial, [x, y, z]: [number, number, number] = [0, 0, 0]): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** The same model in as few pieces as possible: plain parts of one colour become one, because every piece takes time to draw. */
export function joined(model: Group): Group {
  model.updateMatrixWorld(true);
  const whole = new Group();
  const alike = new Map<string, { material: MeshLambertMaterial; parts: BufferGeometry[] }>();
  const others: Mesh[] = [];
  model.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    const { material } = part;
    if (part instanceof InstancedMesh || !(material instanceof MeshLambertMaterial) || material.transparent) return void others.push(part);
    const key = `${material.color.getHex()} ${material.map?.uuid} ${material.side} ${material.flatShading} ${Object.keys(part.geometry.attributes).sort()} ${part.geometry.index !== null}`;
    if (!alike.has(key)) alike.set(key, { material, parts: [] });
    alike.get(key)!.parts.push(part.geometry.clone().applyMatrix4(part.matrixWorld));
  });
  for (const { material, parts } of alike.values()) whole.add(new Mesh(mergeGeometries(parts), material));
  for (const part of others) {
    part.matrixWorld.decompose(part.position, part.quaternion, part.scale);
    whole.add(part);
  }
  return whole;
}

/** What lies around the middle is made in pieces, so that those behind the camera do not have to be drawn: so many rings, each half as wide as the next, and so many parts of each. */
const [RINGS, PARTS] = [3, 8];

/** Many small shapes: those further away in millimetres, and those close by in micrometres. */
export function grains(
  places: Vector3[],
  shape: BufferGeometry,
  vary: (random: () => number) => { size: Vector3; turn: Quaternion; lift: number },
  colors: number[],
  floor: number,
  seed: number,
  /** Its own surface, for those further away in millimetres and for those close by in micrometres. The latter can have a finer shape. */
  own?: { far: Material; close: Material; fine: BufferGeometry },
): [InstancedMesh[], InstancedMesh[]] {
  const random = seededRandom(seed);
  const all = places.map((place) => {
    const { size, turn, lift } = vary(random);
    const tint = new Color(colors[Math.floor(random() * colors.length)]!).multiplyScalar(1 + 0.2 * random());
    return { at: new Vector3(place.x, place.y, floor + place.z + lift * size.z), size, turn, tint, close: Math.hypot(place.x, place.y) < CLOSE_GRAINS };
  });
  const farthest = Math.max(...all.map(({ at }) => Math.hypot(at.x, at.y)));
  const pieceOf = ({ x, y }: Vector3, most: number) => {
    const ring = Math.max(0, RINGS - 1 - Math.floor(Math.log2(most / Math.hypot(x, y))));
    return ring * PARTS + Math.min(PARTS - 1, Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 0.5) * PARTS));
  };
  const meshes = (close: boolean, scale: number) => {
    const material = own ? (close ? own.close : own.far) : paint(0xffffff, { flatShading: true });
    const most = close ? CLOSE_GRAINS : farthest;
    const pieces = Array.from({ length: RINGS * PARTS }, (_, piece) => all.filter(({ close: near, at }) => near === close && pieceOf(at, most) === piece));
    return pieces.filter((some) => some.length > 0).map((some) => mesh(some, own && close ? own.fine : shape, material, scale));
  };
  const mesh = (some: typeof all, geometry: BufferGeometry, material: Material, scale: number) => {
    const made = new InstancedMesh(geometry, material, some.length);
    some.forEach(({ at, size, turn, tint }, i) => {
      made.setMatrixAt(i, new Matrix4().compose(at.clone().multiplyScalar(scale), turn, size.clone().multiplyScalar(scale)));
      made.setColorAt(i, tint);
    });
    return made;
  };
  return [meshes(false, 1), meshes(true, 1000)];
}

/** The same shape in many places. */
export function many(shape: BufferGeometry, colors: number[], places: { at: Vector3; turn: Quaternion; size: number }[], seed: number): InstancedMesh {
  const random = seededRandom(seed);
  const made = new InstancedMesh(shape, paint(0xffffff, TWO_SIDED), places.length);
  places.forEach(({ at, turn, size }, i) => {
    made.setMatrixAt(i, new Matrix4().compose(at, turn, new Vector3().setScalar(size)));
    made.setColorAt(i, new Color(colors[Math.floor(random() * colors.length)]!).multiplyScalar(0.85 + 0.3 * random()));
  });
  return made;
}

/** A round stick from one place to another. */
export const rod = (from: Vector3, to: Vector3, thick: number, color: number, thin = thick) => {
  const along = to.clone().sub(from);
  const mesh = place(new CylinderGeometry(thin, thick, along.length(), 8).rotateX(Math.PI / 2), paint(color));
  mesh.quaternion.setFromUnitVectors(UP, along.normalize());
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  return mesh;
};
