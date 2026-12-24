import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, type BufferGeometry, type Quaternion, type ShaderMaterial, Vector3 } from 'three';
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
  grain: (thing: Thing) => Omit<ConstructorParameters<typeof Grain>[0], 'crystal' | 'depth' | 'skin' | 'pictures' | 'beyondLight'>;
}

/** What it stands on: in metres, from the ground up. Materials with a skin of their own have to be told about the light. */
export interface StandModel {
  model: Group;
  skins?: ShaderMaterial[];
}

/** Lying within this many millimetres of the grain, others belong to its own frame. */
const CLOSE_GRAINS = 2.6;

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

/** Many small shapes: those further away in millimetres, and those close by in micrometres. */
export function grains(
  places: Vector3[],
  shape: BufferGeometry,
  vary: (random: () => number) => { size: Vector3; turn: Quaternion; lift: number },
  colors: number[],
  floor: number,
  seed: number,
): [InstancedMesh, InstancedMesh] {
  const random = seededRandom(seed);
  const all = places.map((place) => {
    const { size, turn, lift } = vary(random);
    const tint = new Color(colors[Math.floor(random() * colors.length)]!).multiplyScalar(1 + 0.2 * random());
    return { at: new Vector3(place.x, place.y, floor + place.z + lift * size.z), size, turn, tint, close: Math.hypot(place.x, place.y) < CLOSE_GRAINS };
  });
  const mesh = (close: boolean, scale: number) => {
    const own = all.filter((one) => one.close === close);
    const made = new InstancedMesh(shape, paint(0xffffff, { flatShading: true }), own.length);
    own.forEach(({ at, size, turn, tint }, i) => {
      made.setMatrixAt(i, new Matrix4().compose(at.clone().multiplyScalar(scale), turn, size.clone().multiplyScalar(scale)));
      made.setColorAt(i, tint);
    });
    made.frustumCulled = false;
    return made;
  };
  return [mesh(false, 1), mesh(true, 1000)];
}
