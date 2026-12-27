import { BufferAttribute, BufferGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, LatheGeometry, MathUtils, Matrix4, Mesh, PlaneGeometry, Quaternion, RingGeometry, Shape, ShapeGeometry, SphereGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { skinMaterial } from '@universe/layers';
import { SLANT } from '../../garden';
import { ON_COMPOST } from '../../things';
import { seededRandom } from '../clouds';
import { box, grains, many, paint, place, rod, TWO_SIDED, type Build, type StandModel } from './helpers';

const BLOOD = 0x5c0705;
const PINE = 0xa4804f;
const OAK = 0x9a7850;
const PAD = 0x2c5426;
const EARTH = 0x3a291c;
const CELL = 0x10203f;
const ZINC = 0x8d9499;
const SKY_UP = new Vector3(0, 0, 1);

/** Says where in its material each corner of a shape is: the pattern runs along the third number. */
function placed(shape: BufferGeometry, where: (at: Vector3) => Vector3): BufferGeometry {
  const at = shape.getAttribute('position');
  const places = new Float32Array(at.count * 3);
  const point = new Vector3();
  for (let i = 0; i < at.count; i++) where(point.fromBufferAttribute(at, i)).toArray(places, i * 3);
  shape.setAttribute('place', new BufferAttribute(places, 3));
  shape.deleteAttribute('uv');
  return shape.index ? shape.toNonIndexed() : shape;
}

/** A piece of timber cut along the trunk. `from` is where in the trunk its middle was, in metres. */
function timber(shape: BufferGeometry, along: 'x' | 'y' | 'z', from: Vector3, at: Vector3, turn = new Quaternion()): BufferGeometry {
  const where = { x: (p: Vector3) => new Vector3(p.y, p.z, p.x), y: (p: Vector3) => new Vector3(p.z, p.x, p.y), z: (p: Vector3) => p.clone() }[along];
  return placed(shape, (p) => where(p).add(from)).applyMatrix4(new Matrix4().compose(at, turn, new Vector3(1, 1, 1)));
}

/** Sawn wood with edges that are no longer sharp. */
const plank = (x: number, y: number, z: number, edge = 0.003) => new RoundedBoxGeometry(x, y, z, 2, edge);

/** Somewhere in another trunk, so that no two pieces are alike. */
const elsewhere = (random: () => number) => new Vector3((random() - 0.5) * 0.09, 0.02 + 0.06 * random(), 3 + 40 * random());

// --- A drop of blood on a plaster ---------------------------------------------

/** Half as long and as wide as the drop is, in millimetres, how high, and up to which share of the way out its top is level. */
const DROP = { long: 4.9, wide: 3.7, high: 1.9, level: 0.5 };
/** From the middle of the drop to either opening, in millimetres. The same is in things.ts. */
const APART = 1.9;

/** A plaster with a drop of blood on its pad. Two openings are in the drop, one for each kind of cell. */
export function blood(): Build {
  const object = new Group();
  const whole = new Group();
  whole.position.set(APART, 0, 0);
  const wet = skinMaterial('blood', BLOOD, { unit: 1e3 });
  const pad = skinMaterial('gauze', 0xe9e4d8, { unit: 1e3 });
  const strip = skinMaterial('fabric', 0xc79a72, { unit: 1e3, twoSided: true });
  const [rings, around] = [40, 72];
  const positions: number[] = [];
  const faces: number[] = [];
  for (let ring = 0; ring <= rings; ring++) {
    // Closer together where it gets steep.
    const out = 1 - (1 - ring / rings) ** 2;
    const down = Math.max(0, (out - DROP.level) / (1 - DROP.level));
    for (let i = 0; i < around; i++) {
      const turn = (i / around) * 2 * Math.PI;
      const uneven = 1 + 0.03 * Math.sin(3 * turn + 1) + 0.02 * Math.sin(5 * turn);
      positions.push(Math.cos(turn) * out * DROP.long * uneven, Math.sin(turn) * out * DROP.wide * uneven, DROP.high * (Math.sqrt(Math.max(0, 1 - down ** 2.4)) - 1));
      if (ring === 0) continue;
      const [a, b] = [(ring - 1) * around + i, (ring - 1) * around + ((i + 1) % around)];
      faces.push(a, a + around, b, b, a + around, b + around);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  whole.add(place(shape, wet));

  // It lies askew, and its ends no longer lie flat.
  const plaster = new Group();
  plaster.position.set(1.5, 0.8, -DROP.high);
  plaster.rotation.z = 0.32;
  const slab = (long: number, wide: number, high: number, round: number) => {
    const outline = new Shape();
    const [x, y] = [long / 2 - round, wide / 2 - round];
    outline.absarc(x, y, round, 0, Math.PI / 2, false).absarc(-x, y, round, Math.PI / 2, Math.PI, false).absarc(-x, -y, round, Math.PI, 1.5 * Math.PI, false).absarc(x, -y, round, 1.5 * Math.PI, 2 * Math.PI, false);
    return new ExtrudeGeometry(outline, { depth: high, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.25, bevelSegments: 3, curveSegments: 16 });
  };
  const cloth = place(slab(26, 15, 0.5, 1.6), pad, [0, 0, -0.75]);
  // The strip in slices, so that it can bend.
  const outline = (x: number) => (Math.abs(x) < 27 ? 9.5 : Math.sqrt(Math.max(0, 9.5 ** 2 - (Math.abs(x) - 26.5) ** 2)));
  const ribbon = new PlaneGeometry(72, 1, 144, 24);
  const at = ribbon.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    const lift = Math.max(0, Math.abs(x) - 17) ** 2 / (x > 0 ? 62 : 110);
    at.setXYZ(i, x, at.getY(i) * 2 * outline(x), -1.02 + lift);
  }
  ribbon.computeVertexNormals();
  plaster.add(cloth, place(ribbon, strip));
  whole.add(plaster);

  // The two slips of paper that covered its glue.
  const slip = (x: number, y: number, turn: number, bend: number) => {
    const paper = new PlaneGeometry(34, 21, 24, 1);
    const p = paper.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, bend * (p.getX(i) / 17) ** 2);
    paper.computeVertexNormals();
    const mesh = place(paper, paint(0xf3f1ea, TWO_SIDED), [x, y, -DROP.high - 1.0]);
    mesh.rotation.z = turn;
    return mesh;
  };
  whole.add(slip(-14, 31, 0.5, 5), slip(30, 27, -0.35, 3.5));
  object.add(whole);
  return { object, close: [], skins: [wet, pad, strip], grain: () => ({ color: BLOOD, outline: () => 500, sides: [] }) };
}

/** The other opening in the same drop. */
export function white(): Build {
  return { object: new Group(), close: [], grain: () => ({ color: BLOOD, outline: () => 500, sides: [] }) };
}

// --- A rain barrel --------------------------------------------------------------

/** Where the leaf with the drop floats, in metres. The same is in things.ts. */
const LEAF = new Vector3(0.05, -0.1, 0.915);
/** Of the drop on it, in millimetres. */
const BEAD = { round: 4.3, high: 2.2 };
const BARREL = { high: 0.94, end: 0.285, belly: 0.35, thick: 0.026, staves: 26 };
const barrelAt = (z: number) => BARREL.end + (BARREL.belly - BARREL.end) * (1 - ((z - BARREL.high / 2) / (BARREL.high / 2)) ** 2);

/** A drop from its side, from the middle outwards. */
const beadSide = (round: number, high: number) =>
  Array.from({ length: 33 }, (_, i) => {
    const out = 1 - (1 - i / 32) ** 2;
    return new Vector2(out * round, high * (Math.sqrt(Math.max(0, 1 - out ** 2.6)) - 1));
  });
const beadShape = (round: number, high: number, sides = 48) => new LatheGeometry(beadSide(round, high).reverse(), sides).rotateX(Math.PI / 2);

/** An old oak barrel, full of rain, with leaves that float on the water. */
export function tub(): StandModel {
  const model = new Group();
  const random = seededRandom(97);
  const oak = skinMaterial('wood', OAK, { placed: true });
  const zinc = skinMaterial('zinc', ZINC, { placed: true });
  const water = skinMaterial('water', 0x141d17);
  const green = skinMaterial('pad', PAD, { placed: true, twoSided: true });
  const staves: BufferGeometry[] = [];
  for (let n = 0; n < BARREL.staves; n++) {
    const from = elsewhere(random).setY(0.03);
    const [wide, steps] = [(2 * Math.PI) / BARREL.staves, 6];
    // From the ground up the outside, over the rim, and down the inside.
    const line: [number, number][] = [
      ...Array.from({ length: 19 }, (_, i): [number, number] => [barrelAt((i / 18) * BARREL.high), (i / 18) * BARREL.high]),
      [barrelAt(BARREL.high) - BARREL.thick, BARREL.high],
      [barrelAt(BARREL.high - 0.1) - BARREL.thick, BARREL.high - 0.1],
    ];
    line[18]![0] -= 0.002;
    line.splice(18, 0, [barrelAt(BARREL.high - 0.004), BARREL.high - 0.004]);
    const positions: number[] = [];
    const places: number[] = [];
    const point = (i: number, j: number) => {
      const turn = n * wide + (0.012 + 0.976 * (i / steps)) * wide;
      const [far, z] = line[j]!;
      // Rounded a little at the seams.
      const away = far - 0.0016 * Math.abs(2 * (i / steps) - 1) ** 6;
      return { at: [Math.cos(turn) * away, Math.sin(turn) * away, z], place: [from.x + (i / steps - 0.5) * wide * 0.33, from.y + away - 0.33, from.z + z] };
    };
    for (let j = 1; j < line.length; j++) {
      for (let i = 0; i < steps; i++) {
        const [a, b, c, d] = [point(i, j - 1), point(i + 1, j - 1), point(i + 1, j), point(i, j)];
        for (const { at, place: own } of [a, b, c, a, c, d]) {
          positions.push(...at);
          places.push(...own);
        }
      }
    }
    const stave = new BufferGeometry();
    stave.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    stave.setAttribute('place', new BufferAttribute(new Float32Array(places), 3));
    stave.computeVertexNormals();
    staves.push(stave);
  }
  // Behind the seams it is dark.
  const dark = new LatheGeometry(Array.from({ length: 19 }, (_, i) => new Vector2(barrelAt((i / 18) * 0.93) - 0.004, (i / 18) * 0.93)), 52).rotateX(Math.PI / 2);
  model.add(new Mesh(mergeGeometries(staves), oak), place(dark, paint(0x1c1510)));

  const hoops = [0.035, 0.165, 0.3, 0.64, 0.775, 0.905].map((z) => {
    const side = [-0.019, -0.0185, 0.0185, 0.019].map((up, i) => new Vector2(barrelAt(z + up) + (i % 3 === 0 ? 0 : 0.0022), z + up));
    const hoop = new LatheGeometry(side, 96).rotateX(Math.PI / 2);
    return placed(hoop, (p) => new Vector3(Math.atan2(p.y, p.x) * 0.33, p.z, 0));
  });
  model.add(new Mesh(mergeGeometries(hoops), zinc));
  // Where the ends of each hoop are held together.
  const rivets = [0.035, 0.165, 0.3, 0.64, 0.775, 0.905].flatMap((z, i) => [-0.02, 0.02].map((x) => {
    const turn = -1.2 + i * 0.5 + x / 0.33;
    const at = new Vector3(Math.cos(turn), Math.sin(turn), 0).multiplyScalar(barrelAt(z) + 0.002).setZ(z);
    return { at, turn: new Quaternion(), size: 1 };
  }));
  model.add(many(new SphereGeometry(0.005, 10, 6), [0x777d80], rivets, 101));

  model.add(place(new CircleGeometry(barrelAt(0.915) - BARREL.thick + 0.004, 72), water, [0, 0, LEAF.z - BEAD.high / 1000 - 0.0008]));
  // The one with the drop has its middle where its veins meet.
  const middle = new Vector3(LEAF.x - 0.009, LEAF.y + 0.026, LEAF.z - BEAD.high / 1000);
  const leaves = [
    { at: middle, size: 0.047, turn: 0 },
    { at: new Vector3(-0.12, 0.06, middle.z), size: 0.038, turn: 2.1 },
    { at: new Vector3(0.12, 0.13, middle.z - 0.0003), size: 0.042, turn: 4.4 },
    { at: new Vector3(-0.11, -0.13, middle.z - 0.0002), size: 0.03, turn: 3.2 },
  ].map(({ at, size, turn }) => {
    const shape = new Shape();
    const notch = 0.22;
    shape.moveTo(0, 0);
    for (let i = 0; i <= 60; i++) {
      const angle = Math.PI / 2 + notch + (i / 60) * (2 * Math.PI - 2 * notch);
      const far = size * (1 + 0.025 * Math.sin(5 * angle + size * 900) + 0.012 * Math.sin(11 * angle));
      shape.lineTo(Math.cos(angle) * far, Math.sin(angle) * far);
    }
    const leaf = new ShapeGeometry(shape, 24);
    // The skin counts from the opening, which is this far from the middle of the leaf.
    return placed(leaf, (p) => p.clone().add(new Vector3(-0.009, 0.026, 0))).applyMatrix4(new Matrix4().compose(at, new Quaternion().setFromAxisAngle(SKY_UP, turn), new Vector3(1, 1, 1)));
  });
  model.add(new Mesh(mergeGeometries(leaves), green));
  return { model, skins: [oak, zinc, water, green] };
}

/** A drop of rain on the leaf, and smaller ones around it. */
export function barrel(): Build {
  const object = new Group();
  const clear = skinMaterial('bead', PAD, { unit: 1e3 });
  object.add(place(beadShape(BEAD.round, BEAD.high), clear, [0, 0, -0.002]));
  for (const [x, y, round] of [[-13, 9, 2.6], [9.5, 11, 1.7], [-7, -8.5, 1.3], [-21, 24, 3.1], [14, 2, 0.9], [-3, 21, 1.1], [-25, 5, 1.5], [6.5, -6, 0.7], [10, 30, 2.2]] as const) {
    const drop = place(beadShape(BEAD.round, BEAD.high * (0.75 + 0.25 * (round / BEAD.round)), 28), clear);
    drop.scale.setScalar(round / BEAD.round);
    drop.position.set(x, y, -BEAD.high + BEAD.high * (0.75 + 0.25 * (round / BEAD.round)) * (round / BEAD.round));
    object.add(drop);
  }
  return { object, close: [], skins: [clear], grain: () => ({ color: PAD, within: 0x2f5866, outline: () => 850, sides: [] }) };
}

// --- A wooden fence -------------------------------------------------------------

/** The top of the post with the opening, in metres. The same is in things.ts. */
const POST = new Vector3(0.7, 0, 1.08);

/** Pickets on two rails, between two square posts. */
export function posts(): StandModel {
  const model = new Group();
  const random = seededRandom(103);
  const pine = skinMaterial('wood', PINE, { placed: true });
  const pieces: BufferGeometry[] = [];
  for (const x of [-POST.x, POST.x]) {
    const own = x > 0 ? new Vector3(0, 0, -(POST.z + 0.1) / 2) : elsewhere(random);
    pieces.push(timber(plank(0.09, 0.09, POST.z + 0.1, 0.004), 'z', own, new Vector3(x, 0, (POST.z - 0.1) / 2)));
  }
  for (const z of [0.3, 0.8]) pieces.push(timber(plank(2 * POST.x - 0.09, 0.04, 0.07), 'x', elsewhere(random), new Vector3(0, 0.012, z)));
  const nails: { at: Vector3; turn: Quaternion; size: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const [x, high, lean] = [-0.56 + i * 0.14, 0.93 + 0.012 * (random() - 0.5), 0.014 * (random() - 0.5)];
    const shape = new Shape([new Vector2(-0.045, 0), new Vector2(0.045, 0), new Vector2(0.045, high - 0.045), new Vector2(0, high), new Vector2(-0.045, high - 0.045)]);
    const board = new ExtrudeGeometry(shape, { depth: 0.015, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2 }).rotateX(Math.PI / 2);
    pieces.push(timber(board, 'z', elsewhere(random), new Vector3(x, -0.0095, 0.05), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), lean)));
    for (const z of [0.3, 0.8]) for (const [dx, dz] of [[-0.02, 0.014], [0.02, -0.014]] as const) nails.push({ at: new Vector3(x + dx, -0.0262, z + dz), turn: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2), size: 1 });
  }
  model.add(new Mesh(mergeGeometries(pieces), pine));
  model.add(many(new CylinderGeometry(0.0042, 0.0042, 0.002, 12).rotateX(Math.PI / 2), [0x6b6660, 0x7a5a42], nails, 107));
  return { model, skins: [pine] };
}

export function fence(): Build {
  return { object: new Group(), close: [], grain: () => ({ color: PINE, outline: () => 2900, sides: [] }) };
}

// --- A compost heap ---------------------------------------------------------------

/** The top of the crumb with the opening, in metres. The same is in things.ts. */
const CRUMB = new Vector3(0.06, -0.16, 0.706);
/** Of that crumb, in millimetres. */
const CRUMB_HIGH = 2.6;

/** So far around the crumb the compost belongs to it, in metres. Nothing of what lies in the bin may reach in there. */
const OWN_GROUND = 0.12;

/** How high the compost lies in its bin. Level around the crumb. */
const heapAt = (x: number, y: number) => {
  const away = Math.min(1, Math.max(0, Math.hypot(x - CRUMB.x, y - CRUMB.y) - 0.05) / 0.2) ** 2;
  const bumps = 0.05 * Math.sin(7 * x + 1) * Math.sin(6 * y + 2) + 0.028 * Math.sin(17 * x + 3 * y) + 0.02 * Math.sin(13 * y - 9 * x + 1) + 0.008 * Math.sin(41 * x + 2) * Math.sin(37 * y);
  const high = CRUMB.z - CRUMB_HIGH / 1000 + away * bumps - 0.1 * away * (x * x + y * y);
  // The apple has sunk in a little.
  const dent = MathUtils.smoothstep(Math.hypot(x - ON_COMPOST.x, y - ON_COMPOST.y), 0.045, 0.14);
  return high * dent + (ON_COMPOST.floor + 0.008) * (1 - dent);
};

/** A box of slats with compost in it. */
export function bin(): StandModel {
  const model = new Group();
  const random = seededRandom(109);
  const wood = skinMaterial('wood', 0x8d6c45, { placed: true });
  const earth = skinMaterial('soil', EARTH);
  const pieces: BufferGeometry[] = [];
  const [half, high] = [0.5, 0.84];
  for (const x of [-1, 1]) for (const y of [-1, 1]) pieces.push(timber(plank(0.045, 0.045, high + 0.03), 'z', elsewhere(random), new Vector3(x * (half - 0.045), y * (half - 0.045), (high + 0.03) / 2)));
  for (let row = 0; row < 7; row++) {
    const z = 0.06 + row * 0.115;
    // The front is lower, to get at what is inside.
    for (const y of row < 6 ? [-1, 1] : [1]) pieces.push(timber(plank(2 * half, 0.02, 0.096), 'x', elsewhere(random), new Vector3(0.006 * (random() - 0.5), y * (half - 0.012), z + 0.004 * (random() - 0.5))));
    for (const x of [-1, 1]) pieces.push(timber(plank(0.02, 2 * half - 0.045, 0.096), 'y', elsewhere(random), new Vector3(x * (half - 0.012), 0, z + 0.004 * (random() - 0.5))));
  }
  model.add(new Mesh(mergeGeometries(pieces), wood));

  const top = new PlaneGeometry(0.95, 0.95, 110, 110);
  const at = top.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setZ(i, heapAt(at.getX(i), at.getY(i)));
  top.computeVertexNormals();
  // What shows between the slats.
  const inside = place(plank(0.945, 0.945, 0.6), earth, [0, 0, 0.32]);
  model.add(place(top, earth), inside);

  const spots = (count: number, clear: number) =>
    Array.from({ length: count }, () => [(random() - 0.5) * 0.92, (random() - 0.5) * 0.92] as const).filter(([x, y]) => Math.hypot(x - CRUMB.x, y - CRUMB.y) > clear && Math.hypot(x - ON_COMPOST.x, y - ON_COMPOST.y) > clear - 0.09).map(([x, y]) => new Vector3(x, y, heapAt(x, y)));
  const any = () => new Quaternion(random() - 0.5, random() - 0.5, random() - 0.5, random() - 0.5).normalize();
  const flat = (most: number) => new Quaternion().setFromAxisAngle(SKY_UP, random() * 6.3).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (random() - 0.5) * most));
  model.add(many(clod(1), [0x2e2016, 0x3a291c, 0x493423, 0x251a12], spots(1500, OWN_GROUND + 0.02).map((spot) => ({ at: spot, turn: any(), size: 0.004 + 0.016 * random() ** 3 })), 113));
  model.add(many(deadLeaf(), [0x6d4a28, 0x85602f, 0x553a22, 0x9a7a3c, 0x6f7a35], spots(150, OWN_GROUND + 0.05).map((spot) => ({ at: spot.add(new Vector3(0, 0, 0.006 + 0.008 * random())), turn: flat(0.9), size: 0.035 + 0.04 * random() })), 127));
  for (const spot of spots(46, OWN_GROUND + 0.07)) {
    const way = new Vector3(random() - 0.5, random() - 0.5, 0.16 * (random() - 0.4)).normalize().multiplyScalar(0.03 + 0.07 * random());
    model.add(rod(spot.clone().sub(way).add(new Vector3(0, 0, 0.006)), spot.clone().add(way).add(new Vector3(0, 0, 0.006)), 0.0012 + 0.0022 * random(), [0x5a4430, 0x6f573b, 0x463424][Math.floor(3 * random())]!, 0.001));
  }
  // Peel and eggshell, which take longest.
  const shell = new SphereGeometry(1, 14, 8, 0, 2.6, 0.4, 1.1);
  model.add(many(shell, [0xe9dcc6, 0xd9b48e], spots(16, OWN_GROUND + 0.02).map((spot) => ({ at: spot, turn: any(), size: 0.015 + 0.006 * random() })), 131));
  const peel = new CylinderGeometry(0.014, 0.018, 0.05, 14, 6, true, 0, 1.5);
  model.add(many(peel, [0xc9722c, 0xb9a03d, 0x8a3f22], spots(18, OWN_GROUND + 0.03).map((spot) => ({ at: spot.add(new Vector3(0, 0, 0.002)), turn: flat(3), size: 0.8 + 0.7 * random() })), 137));
  return { model, skins: [wood, earth] };
}

/** An uneven lump of earth. With more detail, smaller lumps stick to it. */
function clod(size: number, detail = 2): BufferGeometry {
  const shape = mergeVertices(new IcosahedronGeometry(size, detail).deleteAttribute('uv').deleteAttribute('normal'));
  const at = shape.getAttribute('position');
  const point = new Vector3();
  const lumps = (x: number, y: number, z: number) => Math.abs(Math.sin(x + 1.7 * Math.sin(y * 0.8)) * Math.sin(y + 1.3 * Math.sin(z * 0.9)) * Math.sin(z + 1.5 * Math.sin(x * 0.7)));
  for (let i = 0; i < at.count; i++) {
    const { x, y, z } = point.fromBufferAttribute(at, i);
    let far = 1 + 0.16 * Math.sin(4 * x + 1) * Math.sin(5 * y + 2) + 0.12 * Math.sin(7 * z + 3 * x);
    if (detail > 2) far += 0.13 * lumps(9 * x, 9 * y, 9 * z) + 0.06 * lumps(21 * x + 1, 21 * y, 21 * z) - 0.07;
    point.multiplyScalar(far);
    at.setXYZ(i, point.x, point.y * 0.85, point.z * 0.75);
  }
  shape.computeVertexNormals();
  return shape;
}

/** A dry leaf, curled. Its stalk is at the origin. */
function deadLeaf(): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.42, 0.18, 0.4, 0.7, 0, 1);
  shape.bezierCurveTo(-0.4, 0.7, -0.42, 0.18, 0, 0);
  const geometry = new PlaneGeometry(1, 1, 8, 10);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const along = at.getY(i) + 0.5;
    const half = 0.36 * Math.sin(Math.PI * along) ** 0.75;
    const x = at.getX(i) * 2 * half;
    at.setXYZ(i, x, along - 0.5, 0.9 * x * x + 0.1 * Math.sin(along * 5) + 0.03 * Math.sin(x * 22 + along * 9));
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Crumbs of compost side by side, and bits of plants among them. */
export function heap(): Build {
  const object = new Group();
  const random = seededRandom(139);
  const places: Vector3[] = [];
  const edge = 85;
  /** On the ground, in millimetres above the foot of the crumb. */
  const on = (x: number, y: number) => new Vector3(x, y, (heapAt(CRUMB.x + x / 1000, CRUMB.y + y / 1000) - CRUMB.z) * 1000 + CRUMB_HIGH);
  for (let i = 0; i < 9000 && places.length < 3400; i++) {
    const [turn, away] = [random() * 2 * Math.PI, 1.7 + edge * random() ** 1.15];
    places.push(on(Math.cos(turn) * away, Math.sin(turn) * away));
  }
  const crumb = (own: () => number) => {
    const size = 0.35 + 1.5 * own() ** 2.6;
    return { size: new Vector3(size, size * (0.7 + 0.4 * own()), size * (0.6 + 0.3 * own())), turn: new Quaternion(own() - 0.5, own() - 0.5, own() - 0.5, own() - 0.5).normalize(), lift: 0.35 };
  };
  const skins = [skinMaterial('soil', 0xffffff, { unit: 1e3 }), skinMaterial('soil', 0xffffff, { unit: 1 })] as const;
  const [far, close] = grains(places, clod(1), crumb, [0x2e2016, 0x3b2a1d, 0x4a3524, 0x241912, 0x553f2a], -CRUMB_HIGH, 149, { far: skins[0], close: skins[1], fine: clod(1, 14) });
  const spread = (count: number, from: number, to = edge) =>
    Array.from({ length: count }, () => { const [turn, away] = [random() * 6.3, from + (to - from) * random()]; return on(Math.cos(turn) * away, Math.sin(turn) * away).sub(new Vector3(0, 0, CRUMB_HIGH)); });
  for (const spot of spread(80, 5)) {
    const way = new Vector3(random() - 0.5, random() - 0.5, 0.2 * (random() - 0.3)).normalize().multiplyScalar(2 + 7 * random());
    const middle = spot.add(new Vector3(0, 0, 0.9 + 0.8 * random()));
    if (middle.clone().setZ(0).length() > way.length() + 3) object.add(rod(middle.clone().sub(way), middle.clone().add(way), 0.12 + 0.35 * random(), [0x8a6b45, 0x5d452d, 0xa58a58][Math.floor(3 * random())]!, 0.12));
  }
  const pieces = spread(60, 14).map((at) => ({ at: at.add(new Vector3(0, 0, 1.4)), turn: new Quaternion().setFromAxisAngle(SKY_UP, random() * 6.3).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), random() - 0.5)), size: 6 + 11 * random() }));
  object.add(...far, many(deadLeaf(), [0x6d4a28, 0x85602f, 0x553a22, 0x47341f], pieces, 151));
  // Its own piece of the ground: from in here nothing of the bin can hide what is buried. The pattern goes on in the bin.
  const own = new RingGeometry(0, OWN_GROUND * 1000, 72, 36);
  const at = own.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y] = [at.getX(i), at.getY(i)];
    at.setZ(i, on(x, y).z - CRUMB_HIGH + 0.5 - 0.8 * Math.max(0, Math.hypot(x, y) / 1000 / OWN_GROUND - 0.9) * 10);
  }
  own.computeVertexNormals();
  const ground = skinMaterial('soil', EARTH, { unit: 1e3, placed: true });
  object.add(new Mesh(placed(own, (p) => p.clone().addScaledVector(CRUMB, 1000)), ground));
  const lumps = spread(70, 45, 110).map((spot) => ({ at: spot, turn: new Quaternion(random() - 0.5, random() - 0.5, random() - 0.5, random() - 0.5).normalize(), size: 4 + 10 * random() ** 3 }));
  const leaves = spread(9, 72, 112).map((spot) => ({ at: spot.add(new Vector3(0, 0, 6 + 6 * random())), turn: new Quaternion().setFromAxisAngle(SKY_UP, random() * 6.3).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.7 * (random() - 0.5))), size: 32 + 26 * random() }));
  object.add(many(clod(1), [0x2e2016, 0x3a291c, 0x493423, 0x251a12], lumps, 157), many(deadLeaf(), [0x6d4a28, 0x85602f, 0x553a22, 0x9a7a3c, 0x6f7a35], leaves, 163));
  const wave = (angle: number) => 960 * (1 + 0.1 * Math.sin(2 * angle + 1) + 0.07 * Math.sin(3 * angle + 4) + 0.04 * Math.sin(7 * angle));
  return {
    object,
    close,
    skins: [...skins, ground],
    grain: ({ depth }) => ({ color: EARTH, outline: wave, sides: [{ scale: 1.13, z: depth - 130 }, { scale: 1.33, z: depth - 620 }, { scale: 1.36, z: depth - 1300 }, { scale: 1.1, z: depth - 2200 }] }),
  };
}

// --- A solar panel ------------------------------------------------------------------

/** The opening, in metres. The same is in things.ts. */
const CELL_AT = new Vector3(0.083, 0, 0.81);
/** The glass around it, in metres along the panel: from left to right, and from its lower edge to its upper one. */
const GLASS = { left: -0.641, right: 0.475, low: -0.796, high: 0.902 };

/** A panel for a roof, on a stand of its own. */
export function rack(): StandModel {
  const model = new Group();
  const cells = skinMaterial('cells', CELL);
  const metal = skinMaterial('aluminium', 0xa9adb0);
  const zinc = skinMaterial('zinc', ZINC);
  const panel = new Group();
  panel.position.copy(CELL_AT);
  panel.rotation.x = SLANT;
  const [wide, long] = [GLASS.right - GLASS.left, GLASS.high - GLASS.low];
  const [x, y] = [(GLASS.right + GLASS.left) / 2, (GLASS.high + GLASS.low) / 2];
  panel.add(place(new PlaneGeometry(wide, long).translate(x, y, 0), cells));
  panel.add(place(new PlaneGeometry(wide, long).rotateY(Math.PI), paint(0xd9dbdb), [x, y, -0.006]));
  const [lip, deep] = [0.011, 0.03];
  for (const side of [-1, 1]) {
    panel.add(place(plank(long + 2 * lip, lip * 2, deep, 0.0012), metal, [x + side * (wide / 2), y, 0.0016 - deep / 2]).rotateZ(Math.PI / 2));
    panel.add(place(plank(wide, lip * 2, deep, 0.0012), metal, [x, y + side * (long / 2), 0.0016 - deep / 2]));
  }
  panel.add(box([0.11, 0.07, 0.02], [x, GLASS.high - 0.12, -0.017], paint(0x17181a)));
  // Two rails under it, held up by legs.
  for (const side of [-0.42, 0.42]) panel.add(place(plank(0.035, long * 0.94, 0.035, 0.002), zinc, [x + side, y, -0.047]));
  model.add(panel);
  const under = (along: number) => CELL_AT.clone().add(new Vector3(0, along * Math.cos(SLANT) + 0.05 * Math.sin(SLANT), along * Math.sin(SLANT) - 0.06));
  for (const side of [-0.42, 0.42]) {
    for (const along of [GLASS.low + 0.12, GLASS.high - 0.2]) {
      const top = under(along);
      model.add(place(plank(0.035, 0.035, top.z + 0.05, 0.002), zinc, [CELL_AT.x + x + side, top.y, (top.z - 0.05) / 2]));
      model.add(place(plank(0.3, 0.2, 0.07, 0.006), paint(0x9c9a92), [CELL_AT.x + x + side, top.y, 0.025]));
    }
    const [front, back] = [under(GLASS.low + 0.12), under(GLASS.high - 0.2)];
    model.add(rod(new Vector3(CELL_AT.x + x + side, front.y, 0.12), new Vector3(CELL_AT.x + x + side, back.y, back.z - 0.12), 0.011, 0x868c90));
  }
  model.add(rod(new Vector3(CELL_AT.x + x - 0.42, under(GLASS.high - 0.2).y, 0.2), new Vector3(CELL_AT.x + x + 0.42, under(GLASS.high - 0.2).y, 0.85), 0.009, 0x868c90));
  // The cable that leads the current away.
  const cable = Array.from({ length: 15 }, (_, i) => under(GLASS.high - 0.12).add(new Vector3(x + 0.05 + 0.3 * (i / 14), 0.02 + 0.03 * Math.sin(i), -0.95 * (i / 14) ** 0.8)));
  for (let i = 1; i < cable.length; i++) model.add(rod(cable[i - 1]!, cable[i]!, 0.0032, 0x141414));
  return { model, skins: [cells, metal, zinc] };
}

export function panel(): Build {
  return { object: new Group(), close: [], grain: () => ({ color: CELL, within: 0x686c74, outline: () => 2900, sides: [] }) };
}
