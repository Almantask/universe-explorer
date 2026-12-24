import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Path, Quaternion, Shape, ShapeGeometry, SphereGeometry, Vector3 } from 'three';
import { seededRandom } from '../clouds';
import { box, paint, place, type Build, type StandModel } from './helpers';

const LEAF = 0x5f8f3f;
const GRASS = 0x86ac58;
const PETAL = 0xa062b0;
const TWO_SIDED = { side: 2 } as const;
const UP = new Vector3(0, 0, 1);

/** Half of a maple leaf, from its stalk to its tip, in parts of its length. The other half is its mirror image. */
const MAPLE: [number, number][] = [[0.02, 0], [0.1, -0.05], [0.3, -0.08], [0.26, 0.05], [0.46, 0.12], [0.42, 0.2], [0.6, 0.42], [0.42, 0.42], [0.4, 0.5], [0.2, 0.44], [0.24, 0.68], [0.14, 0.7], [0, 1]];

/** Room for the opening in something flat, in millimetres. The grain covers it, and a little more. */
const HOLE = 2.4;
const holeAt = (x: number, y: number) => new Path().absarc(x, y, HOLE, 0, 2 * Math.PI, true);

function mapleLeaf(length: number, hole?: Path): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(0, 0);
  for (const [x, y] of MAPLE) shape.lineTo(x * length, y * length);
  for (const [x, y] of MAPLE.slice(0, -1).reverse()) shape.lineTo(-x * length, y * length);
  if (hole) shape.holes.push(hole);
  return new ShapeGeometry(shape, 32);
}

/** A ribbon along a line, as wide as `wide` says for each point of it. It lies flat, or as steep as the line does. */
function ribbon(line: Vector3[], wide: (part: number) => number): BufferGeometry {
  const positions: number[] = [];
  const faces: number[] = [];
  line.forEach((point, i) => {
    const along = (line[i + 1] ?? point).clone().sub(line[i - 1] ?? point);
    const side = new Vector3(-along.y, along.x, 0);
    if (side.lengthSq() === 0) side.set(0, 1, 0);
    side.setLength(wide(i / (line.length - 1)) / 2);
    positions.push(point.x + side.x, point.y + side.y, point.z, point.x - side.x, point.y - side.y, point.z);
    if (i > 0) faces.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** The same shape in many places. */
function many(shape: BufferGeometry, colors: number[], places: { at: Vector3; turn: Quaternion; size: number }[], seed: number): InstancedMesh {
  const random = seededRandom(seed);
  const made = new InstancedMesh(shape, paint(0xffffff, TWO_SIDED), places.length);
  places.forEach(({ at, turn, size }, i) => {
    made.setMatrixAt(i, new Matrix4().compose(at, turn, new Vector3().setScalar(size)));
    made.setColorAt(i, new Color(colors[Math.floor(random() * colors.length)]!).multiplyScalar(0.85 + 0.3 * random()));
  });
  return made;
}

const rod = (from: Vector3, to: Vector3, thick: number, color: number, thin = thick) => {
  const along = to.clone().sub(from);
  const mesh = place(new CylinderGeometry(thin, thick, along.length(), 8).rotateX(Math.PI / 2), paint(color));
  mesh.quaternion.setFromUnitVectors(UP, along.normalize());
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  return mesh;
};

/** A young maple, with one leaf held out low enough to look at. */
export function tree(): StandModel {
  const model = new Group();
  const bark = 0x6d5a48;
  const random = seededRandom(41);
  model.add(rod(new Vector3(0, 0.35, -0.05), new Vector3(0.02, 0.36, 2.3), 0.035, bark, 0.012));
  const tips: Vector3[] = [];
  for (let i = 0; i < 14; i++) {
    const turn = i * 2.4;
    const from = new Vector3(0.01, 0.355, 1.15 + i * 0.085);
    const out = 0.62 - 0.028 * i;
    const to = from.clone().add(new Vector3(Math.cos(turn) * out, Math.sin(turn) * out, 0.24));
    model.add(rod(from, to, 0.009, bark, 0.003));
    for (let n = 0; n < 5; n++) tips.push(from.clone().lerp(to, 0.35 + 0.16 * n));
  }
  const leaves = tips.flatMap((tip) =>
    Array.from({ length: 5 }, () => ({
      at: tip.clone().add(new Vector3(random() - 0.5, random() - 0.5, random() - 0.6).multiplyScalar(0.2)),
      turn: new Quaternion().setFromAxisAngle(UP, random() * 6.3).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.7 * random() - 0.1)),
      size: 0.075 + 0.04 * random(),
    })),
  );
  model.add(many(mapleLeaf(1), [0x5f8f3f, 0x6b9c46, 0x507d36, 0x7ba650], leaves, 43));
  // The twig that holds the leaf in front.
  model.add(rod(new Vector3(0.01, 0.355, 0.95), new Vector3(0, 0.085, 1.0498), 0.007, bark, 0.0022));
  return { model };
}

/** The leaf in front, seen from above. Its stalk points at the tree. */
export function leaf(): Build {
  const object = new Group();
  const length = 95;
  // The opening is beside the middle vein, between two of the smaller ones.
  const from = new Vector3(-9, 52, 0);
  const green = paint(LEAF, TWO_SIDED);
  const pale = paint(0x9dba6c, TWO_SIDED);
  const top = 0.044;
  const blade = place(mapleLeaf(length, holeAt(from.x, from.y)).rotateZ(Math.PI), green, [from.x, from.y, top]);
  object.add(blade);
  const vein = (x: number, y: number, toX: number, toY: number, wide: number) => {
    const line = [new Vector3(x, y, 0), new Vector3((x + toX) / 2, (y + toY) / 2, 0), new Vector3(toX, toY, 0)];
    object.add(place(ribbon(line, (part) => wide * (1 - 0.75 * part)), pale, [from.x, from.y, top + 0.01]));
  };
  vein(0, 0, 0, -length * 0.97, 1.4);
  for (const side of [-1, 1]) {
    vein(0, 0, side * length * 0.57, -length * 0.4, 1.1);
    vein(0, 0, side * length * 0.28, length * 0.06, 0.8);
    for (const [at, out, on] of [[0.24, 0.15, 0.13], [0.42, 0.15, 0.13], [0.56, 0.18, 0.11], [0.76, 0.05, 0.08]] as const) vein(0, -length * at, side * length * out, -length * (at + on), 0.55);
    vein(side * length * 0.25, -length * 0.175, side * length * 0.42, -length * 0.17, 0.5);
  }
  const stalk = place(new CylinderGeometry(0.7, 0.9, 34, 10), paint(0x9a5a44), [from.x, from.y + 17, top - 0.6]);
  object.add(stalk);
  return { object, close: [], grain: () => ({ color: LEAF, outline: () => 2900, sides: [] }) };
}

/** Where in the bed the blade of grass and the flower with the openings are, in metres. The same places are in things.ts. */
const BLADE = new Vector3(-0.32, -0.12, 0.2);
const FLOWER = new Vector3(0.3, -0.08, 0.3);

/** A bed with tall grass on the left, and flowers on the right. */
export function bed(): StandModel {
  const model = new Group();
  const wood = paint(0x7d6a52);
  for (const side of [-1, 1]) model.add(box([1.3, 0.04, 0.16], [0, side * 0.38, 0.03], wood), box([0.04, 0.72, 0.16], [side * 0.63, 0, 0.03], wood));
  model.add(box([1.22, 0.72, 0.12], [0, 0, 0.02], paint(0x4b3828)));
  const random = seededRandom(53);
  const blade = ribbon(
    Array.from({ length: 9 }, (_, i) => new Vector3(0.42 * (i / 8) ** 2, 0, Math.sin((i / 8) * 1.75))),
    (part) => 0.022 * Math.min(1, 3.2 * (1 - part) + 0.04),
  );
  const spots = (count: number, x: number, wide: number, clear: Vector3, room: number) =>
    Array.from({ length: count }, () => new Vector3(x + (random() - 0.5) * wide, (random() - 0.5) * 0.62, 0.07)).filter((at) => Math.hypot(at.x - clear.x, at.y - clear.y) > room);
  const tuft = spots(420, -0.31, 0.56, BLADE, 0.075).map((at) => ({
    at,
    turn: new Quaternion().setFromAxisAngle(UP, random() * 6.3),
    // Shorter around the blade to look at, so that they are not in its way.
    size: (0.1 + 0.2 * random()) * Math.min(1, 0.35 + 2.4 * Math.hypot(at.x - BLADE.x, at.y - BLADE.y)),
  }));
  model.add(many(blade, [0x86ac58, 0x779f4b, 0x94b765, 0x6a9142], tuft, 59));
  // The stem that carries the blade with the opening.
  model.add(rod(new Vector3(BLADE.x - 0.075, BLADE.y, 0.06), new Vector3(BLADE.x - 0.07, BLADE.y, BLADE.z - 0.013), 0.0016, 0x779f4b));

  const flowers = spots(34, 0.31, 0.54, FLOWER, 0.07).map((at) => ({ at, high: (0.13 + 0.13 * random()) * Math.min(1, 0.5 + 1.6 * Math.hypot(at.x - FLOWER.x, at.y - FLOWER.y)), lean: (random() - 0.5) * 0.05 }));
  const heads = flowers.map(({ at, high, lean }) => ({ at: at.clone().add(new Vector3(lean, 0, high)), turn: new Quaternion().setFromAxisAngle(new Vector3(random() - 0.5, random() - 0.5, 0).normalize(), 0.35 * random()), size: 0.8 + 0.35 * random() }));
  for (const [i, { at }] of flowers.entries()) model.add(rod(at, heads[i]!.at, 0.0016, 0x6f9650));
  const petals = heads.flatMap(({ at, turn, size }) => Array.from({ length: 5 }, (_, n) => ({ at, size, turn: turn.clone().multiply(new Quaternion().setFromAxisAngle(UP, (n / 5) * 2 * Math.PI)) })));
  model.add(many(onePetal(0.022, 0.0025), [0xa062b0, 0xad72bc, 0x9455a5], petals, 61));
  model.add(many(new IcosahedronGeometry(0.0032, 1), [0xf0e2a0, 0xe8d487], heads.map((head) => ({ ...head, at: head.at.clone().add(new Vector3(0, 0, 0.002)) })), 67));
  const herb = spots(130, 0.31, 0.56, FLOWER, 0.05).map((at) => ({ at: at.clone().setZ(0.085 + 0.05 * random()), turn: new Quaternion().setFromAxisAngle(UP, random() * 6.3).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.5 * random())), size: 1.2 + random() }));
  model.add(many(onePetal(0.022, 0), [0x5f8c45, 0x6f9c50], herb, 71));
  model.add(rod(new Vector3(FLOWER.x, FLOWER.y + 0.012, 0.06), new Vector3(FLOWER.x, FLOWER.y + 0.0125, FLOWER.z - 0.001), 0.0014, 0x6f9650));
  return { model };
}

/** One petal, that points towards y and starts a little away from the middle. */
function onePetal(length: number, from: number, hole?: Path): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(0, from);
  shape.bezierCurveTo(length * 0.42, from + length * 0.25, length * 0.5, from + length * 0.95, 0, from + length);
  shape.bezierCurveTo(-length * 0.5, from + length * 0.95, -length * 0.42, from + length * 0.25, 0, from);
  if (hole) shape.holes.push(hole);
  return new ShapeGeometry(shape, hole ? 32 : 16);
}

/** A blade of grass that bends over, so that its middle is level. */
export function grass(): Build {
  const object = new Group();
  const [half, top] = [2.6, 0.039];
  // The opening is in a piece of its own, half as long and as wide as this. The rest of the blade goes around it.
  const [long, wide] = [2.3, 1.65];
  const green = paint(GRASS, TWO_SIDED);
  const pale = paint(0xb4c987, TWO_SIDED);
  const bent = (x: number) => new Vector3(x, 0, top - Math.max(0, Math.abs(x) - 3.5) ** 2 / (x < 0 ? 360 : 210));
  const towards = (end: number) => Array.from({ length: 22 }, (_, i) => bent(Math.sign(end) * long + (end - Math.sign(end) * long) * (i / 21)));
  object.add(place(ribbon(towards(-72), () => 2 * half), green), place(ribbon(towards(88), (part) => 2 * half * Math.min(1, 1.6 * (1 - part) + 0.02)), green));
  for (const side of [-1, 1]) {
    object.add(place(ribbon([bent(-long), bent(long)], () => half - wide), green, [0, (side * (half + wide)) / 2, 0]));
    object.add(place(ribbon([...towards(-72).reverse(), ...towards(60)], () => 0.35), pale, [0, side * 1.9, 0.012]));
  }
  return { object, close: [], grain: () => ({ color: GRASS, outline: (angle) => Math.min((1000 * long) / Math.max(1e-6, Math.abs(Math.cos(angle))), (1000 * wide) / Math.max(1e-6, Math.abs(Math.sin(angle)))) * 1.004, sides: [] }) };
}

/** A flower with five petals. The opening is in the one in front. */
export function petal(): Build {
  const object = new Group();
  const top = 0.0037;
  // The middle of the flower, from the opening.
  const middle = new Vector3(0, 12.5, 0);
  const violet = paint(PETAL, TWO_SIDED);
  for (let n = 0; n < 5; n++) {
    const one = place(onePetal(22, 2.5, n === 0 ? holeAt(0, middle.y) : undefined), violet, [middle.x, middle.y, top - (n === 0 ? 0 : 0.03 * n)]);
    one.rotation.z = Math.PI + (n / 5) * 2 * Math.PI;
    object.add(one);
  }
  object.add(place(new SphereGeometry(2.9, 20, 12), paint(0xf0e2a0), [middle.x, middle.y, 0.4]));
  for (let n = 0; n < 5; n++) {
    const turn = (n / 5) * 2 * Math.PI + 0.6;
    const thread = rod(new Vector3(middle.x, middle.y, 1), new Vector3(middle.x + Math.cos(turn) * 3.4, middle.y + Math.sin(turn) * 3.4, 7), 0.16, 0xe9d9ef);
    const tip = place(new SphereGeometry(0.62, 10, 8), paint(0x6f78b8), [middle.x + Math.cos(turn) * 3.4, middle.y + Math.sin(turn) * 3.4, 7.2]);
    object.add(thread, tip);
  }
  return { object, close: [], grain: () => ({ color: PETAL, outline: () => 2900, sides: [] }) };
}

/** A hairbrush on the table, with a hair in it that stands up. Its cut end is where the opening is. */
export function hair(): Build {
  const object = new Group();
  // The table is this many millimetres below the end of the hair.
  const floor = -46;
  const wood = paint(0x9b5f3c);
  const head = place(new SphereGeometry(1, 40, 20), wood, [14, 10, floor + 9]);
  head.scale.set(56, 32, 9);
  const handle = place(new CylinderGeometry(6.5, 9, 105, 20).rotateZ(Math.PI / 2), wood, [-88, 10, floor + 8]);
  const cushion = place(new SphereGeometry(1, 40, 20), paint(0x4d3b46), [14, 10, floor + 13]);
  cushion.scale.set(49, 26, 8);
  object.add(head, handle, cushion);
  const bristles: { at: Vector3; turn: Quaternion; size: number }[] = [];
  for (let x = -5; x <= 5; x++) {
    for (let y = -3; y <= 3; y++) {
      const at = new Vector3(14 + x * 8.4 + (y % 2) * 4.2, 10 + y * 7, floor + 26);
      if (((at.x - 14) / 47) ** 2 + ((at.y - 10) / 24) ** 2 < 1) bristles.push({ at, turn: new Quaternion(), size: 1 });
    }
  }
  object.add(many(new CylinderGeometry(0.45, 0.6, 15, 8).rotateX(Math.PI / 2), [0xd9c7a2], bristles, 73));
  object.add(many(new SphereGeometry(0.95, 10, 8), [0xe6d6b4], bristles.map((one) => ({ ...one, at: one.at.clone().setZ(floor + 33.6) })), 79));
  const brown = 0x7a5238;
  // From the brush up to where the hair belongs to its own frame.
  object.add(rod(new Vector3(0, 0, floor + 16), new Vector3(0, 0, -2.4), 0.035, brown));
  // Others that lie across the bristles.
  const random = seededRandom(83);
  for (let n = 0; n < 9; n++) {
    const [y, bend, lift] = [10 + (random() - 0.5) * 40, (random() - 0.5) * 30, 27 + 5 * random()];
    const points = Array.from({ length: 13 }, (_, i) => new Vector3(-42 + i * 9.4, y + bend * Math.sin((i / 12) * 3 + n), floor + lift + 2.5 * Math.sin(i * 0.9 + n)));
    for (let i = 1; i < points.length; i++) object.add(rod(points[i - 1]!, points[i]!, 0.04, brown));
  }
  return { object, close: [], grain: ({ depth }) => ({ color: brown, outline: () => 35, sides: [{ scale: 1, z: depth - 2500 }] }) };
}
