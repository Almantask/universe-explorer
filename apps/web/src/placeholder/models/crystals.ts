import { BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DataTexture, ExtrudeGeometry, Group, IcosahedronGeometry, LatheGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, Path, PlaneGeometry, Quaternion, RepeatWrapping, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3 } from 'three';
import { OPENING_SLOPE } from '@universe/layers';
import { seededRandom } from '../clouds';
import { box, grains, paint, place, TWO_SIDED, type Build, type StandModel } from './helpers';

const SAND = [0xd8bd8e, 0xc9a671, 0xe6d3ad, 0xb58d5a, 0xefe6d2, 0xa8885e];

/** A garden table. */
export function table(): StandModel {
  const model = new Group();
  const wood = [paint(0x9c7048), paint(0xa87a50), paint(0x936842)];
  for (let i = 0; i < 6; i++) model.add(box([1.2, 0.125, 0.03], [0, -0.33 + i * 0.132, 0.745], wood[i % 3]!));
  model.add(box([1.05, 0.03, 0.06], [0, -0.3, 0.7], wood[2]!), box([1.05, 0.03, 0.06], [0, 0.3, 0.7], wood[2]!));
  for (const x of [-0.52, 0.52]) for (const y of [-0.32, 0.32]) model.add(box([0.06, 0.06, 0.73], [x, y, 0.365], wood[2]!));
  model.add(...breakfast(0.76), ...firstAid(0.76));
  return { model };
}

const standing = (geometry: BufferGeometry) => geometry.rotateX(Math.PI / 2);
/** Something turned on a lathe: how wide it is at which height. */
const turned = (outline: [number, number][], color: number, [x, y, z]: [number, number, number]) =>
  place(standing(new LatheGeometry(outline.map(([wide, high]) => new Vector2(wide, high)), 40)), paint(color, TWO_SIDED), [x, y, z]);

/** What the salt is for: bread, an egg, tomatoes and a mug of tea. */
function breakfast(top: number): Mesh[] {
  const plate = (x: number, y: number, wide: number) => turned([[0, 0.004], [0.62 * wide, 0.004], [0.7 * wide, 0.008], [wide, 0.017], [wide, 0.02], [0.68 * wide, 0.011], [0, 0.008]], 0xe9e6dc, [x, y, top]);
  const crust = paint(0x5d3a22);
  const crumb = paint(0x8d6541);
  const slices = [0, 1].flatMap((i) => {
    const shape = new Shape().moveTo(-0.045, -0.035).lineTo(0.045, -0.035).lineTo(0.047, 0.015).absarc(0, 0.012, 0.047, 0.06, Math.PI - 0.06, false).lineTo(-0.045, -0.035);
    const slice = place(new ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false, curveSegments: 16 }), crust, [0.405 + 0.028 * i, 0.1 + 0.022 * i, top + 0.009 + 0.0125 * i]);
    const face = place(new ShapeGeometry(shape, 16).scale(0.93, 0.93, 1), crumb, [slice.position.x, slice.position.y, slice.position.z + 0.0125]);
    slice.rotation.z = face.rotation.z = 0.5 - 0.7 * i;
    return [slice, face];
  });
  const tomatoes = ([[0.5, 0.045, 0.021], [0.458, 0.022, 0.019]] as const).flatMap(([x, y, size]) => [
    place(new SphereGeometry(size, 24, 16).scale(1, 1, 0.88), paint(0xc8321f), [x, y, top + 0.009 + size * 0.88]),
    place(new CylinderGeometry(0.0012, 0.0016, 0.012, 6).rotateX(Math.PI / 2), paint(0x4c6b2c), [x, y, top + 0.012 + 2 * size * 0.88]),
  ]);
  const [mugX, mugY] = [0.43, -0.23];
  const mug = turned([[0, 0.002], [0.034, 0.002], [0.039, 0.012], [0.04, 0.092], [0.036, 0.092], [0.035, 0.074]], 0x2f5d7c, [mugX, mugY, top]);
  const tea = place(new CircleGeometry(0.0355, 32), paint(0x8a4214), [mugX, mugY, top + 0.076]);
  const handle = place(standing(new TorusGeometry(0.024, 0.0052, 10, 24, Math.PI)), paint(0x2f5d7c), [mugX, mugY, top + 0.047]);
  handle.rotation.set(0, Math.PI / 2, 0.4, 'ZYX');
  handle.position.x += 0.038 * Math.cos(0.4);
  handle.position.y += 0.038 * Math.sin(0.4);
  const egg = place(new SphereGeometry(1, 24, 18).scale(0.0215, 0.0215, 0.028), paint(0xd9a87c), [0.3, 0.22, top + 0.05]);
  const cup = turned([[0, 0.002], [0.024, 0.002], [0.012, 0.014], [0.011, 0.022], [0.021, 0.034], [0.0235, 0.046], [0.022, 0.046]], 0xe9e6dc, [0.3, 0.22, top]);
  const blade = box([0.011, 0.115, 0.0016], [0.575, 0.12, top + 0.004], paint(0xb9bfc4));
  const grip = box([0.014, 0.095, 0.009], [0.575, 0.015, top + 0.005], paint(0x3a2417));
  return [plate(0.44, 0.09, 0.115), ...slices, ...tomatoes, mug, tea, handle, egg, cup, blade, grip];
}

/** Where the plaster came from, and a mirror that belongs to the hairbrush. */
function firstAid(top: number): Mesh[] {
  const white = paint(0xe8e9e6);
  const green = paint(0x1d7f4f);
  const [x, y, high] = [-0.19, 0.27, 0.062];
  const tin = [box([0.19, 0.125, high], [x, y, top + high / 2], white), box([0.194, 0.129, 0.004], [x, y, top + 0.72 * high], paint(0xb4b8b6))];
  const cross = [box([0.062, 0.02, 0.0015], [x, y, top + high + 0.0006], green), box([0.02, 0.062, 0.0015], [x, y, top + high + 0.0006], green)];
  const roll = turned([[0.006, 0], [0.019, 0], [0.019, 0.045], [0.006, 0.045]], 0xe6e2d6, [-0.055, 0.31, top]);
  const [mx, my] = [-0.46, 0.1];
  const mirror = place(standing(new CylinderGeometry(0.062, 0.062, 0.012, 40)), paint(0x9b5f3c), [mx, my, top + 0.006]);
  const glass = place(new CircleGeometry(0.054, 40), paint(0xa9c3d2), [mx, my, top + 0.0124]);
  const grip = place(new CylinderGeometry(0.0075, 0.0095, 0.105, 16), paint(0x9b5f3c), [mx, my - 0.108, top + 0.009]);
  return [...tin, ...cross, roll, mirror, glass, grip];
}

/** What somebody has been playing with: a bucket and a spade, sand cakes and a ball. */
function toys(top: number): Mesh[] {
  const red = 0xc9372c;
  const [bx, by] = [0.47, 0.4];
  const bucket = turned([[0, 0.004], [0.062, 0.004], [0.085, 0.15], [0.09, 0.152], [0.09, 0.158], [0.082, 0.158], [0.06, 0.012], [0, 0.012]], red, [bx, by, top - 0.008]);
  const filling = place(new CircleGeometry(0.076, 32), paint(0xb99a68), [bx, by, top + 0.105]);
  const loop = place(standing(new TorusGeometry(0.086, 0.0028, 8, 32, Math.PI)), paint(0xe9e6dc), [bx, by, top + 0.146]);
  loop.rotation.set(-0.95, 0, 0.5, 'ZYX');
  const cakes = ([[0.12, 0.5, 1], [-0.09, 0.56, 1], [-0.3, 0.52, 0.94]] as const).map(([x, y, size]) => turned([[0.086 * size, -0.01], [0.079 * size, 0.03], [0.063 * size, 0.128 * size], [0.057 * size, 0.133 * size], [0, 0.135 * size]], 0xbb9d6d, [x, y, top]));
  const stick = place(new CylinderGeometry(0.0085, 0.0085, 0.25, 12), paint(0x2f6fb0), [-0.55, 0.12, top + 0.04]);
  stick.rotation.set(0.16, 0, 0.5);
  const scoop = place(new SphereGeometry(1, 20, 10, 0, 2 * Math.PI, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(0.05, 0.075, 0.018), paint(0x2f6fb0, TWO_SIDED), [-0.645, 0.29, top + 0.012]);
  scoop.rotation.z = 0.5;
  const ball = place(new SphereGeometry(0.095, 40, 28), paint(0xe2b52c), [-0.52, -0.5, top + 0.088]);
  const stripe = place(new CylinderGeometry(0.0957, 0.0957, 0.034, 48, 1, true), paint(0x2f6fb0, TWO_SIDED), [-0.52, -0.5, top + 0.088]);
  stripe.rotation.set(0.9, 0.3, 0.2);
  return [bucket, filling, loop, ...cakes, stick, scoop, ball, stripe];
}

/** A salt shaker, with some salt spilled beside it. */
export function salt(): Build {
  const object = new Group();
  const shaker = new Group();
  // The table top is a quarter of a millimetre below the middle of the grain's opening.
  shaker.position.set(-52, 30, -0.25);
  const upright = (geometry: BufferGeometry) => geometry.rotateX(Math.PI / 2);
  const part = (geometry: BufferGeometry, material: MeshLambertMaterial, z: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.z = z;
    return mesh;
  };
  const steel = paint(0xb9bfc4);
  const dark = paint(0x2a2d30);
  const holes = Array.from({ length: 7 }, (_, i) => {
    const turn = (i / 6) * 2 * Math.PI;
    const hole = new Mesh(new CircleGeometry(0.9, 12), dark);
    hole.position.set(i < 6 ? Math.cos(turn) * 6 : 0, i < 6 ? Math.sin(turn) * 6 : 0, i < 6 ? 78.05 : 79.4);
    return hole;
  });
  const glass = part(upright(new CylinderGeometry(21, 23, 62, 40)), paint(0xdfeef2, { transparent: true, opacity: 0.28, depthWrite: false }), 31);
  glass.renderOrder = 1;
  shaker.add(
    part(upright(new CylinderGeometry(20.2, 21.6, 40, 40)), paint(0xf4f4f0), 21),
    glass,
    part(upright(new CylinderGeometry(20.5, 21.5, 12, 40)), steel, 67),
    part(upright(new SphereGeometry(20.5, 40, 12, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 0.32, 1)), steel, 73),
    ...holes,
  );
  // Mostly near the shaker, and thinning out.
  const random = seededRandom(11);
  const places = Array.from({ length: 420 }, () => {
    const [turn, away] = [random() * 2 * Math.PI, 14 * Math.sqrt(-Math.log(1 - 0.98 * random()))];
    return new Vector3(Math.cos(turn) * away, Math.sin(turn) * away, 0);
  }).filter((place, i, all) => place.length() > 0.75 && all.slice(0, i).every((other) => other.distanceTo(place) > 0.55));
  const cube = (random: () => number) => {
    const size = 0.24 + 0.2 * random();
    return { size: new Vector3(size, size * (0.85 + 0.3 * random()), size * (0.8 + 0.2 * random())), turn: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), random() * Math.PI), lift: 0.5 };
  };
  const [far, close] = grains(places, new BoxGeometry(1, 1, 1), cube, [0xf6f7f4, 0xffffff, 0xeceff0], -0.25, 12);
  object.add(shaker, far);
  return {
    object,
    close: [close],
    grain: ({ depth }) => ({
      color: 0xf6f7f4,
      outline: (angle) => 150 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))),
      sides: [{ scale: 1, z: depth - 300 }],
    }),
  };
}

/** A wooden frame filled with sand. */
export function sandpit(): StandModel {
  const model = new Group();
  const wood = paint(0x8a6a48);
  for (const side of [-1, 1]) model.add(box([1.7, 0.05, 0.34], [0, side * 0.825, 0.05], wood), box([0.05, 1.7, 0.34], [side * 0.825, 0, 0.05], wood));
  const sand = new Mesh(new PlaneGeometry(1.6, 1.6), paint(0xffffff, { map: sandPicture() }));
  sand.position.z = 0.16;
  model.add(sand, ...toys(0.16));
  return { model };
}

export function sand(): Build {
  // Grains lie side by side around the one in the middle, and thin out into the plain surface.
  const random = seededRandom(23);
  const places: Vector3[] = [];
  const [step, edge] = [0.43, 26];
  for (let x = -edge; x <= edge; x += step) {
    for (let y = -edge; y <= edge; y += step) {
      const place = new Vector3(x + (random() - 0.5) * step, y + (random() - 0.5) * step, (random() - 0.5) * 0.16);
      const away = Math.hypot(place.x, place.y);
      if (away > 0.62 && away < edge && random() > Math.max(0, (away - 14) / (edge - 14)) ** 1.5) places.push(place);
    }
  }
  const pebble = (random: () => number) => {
    const size = 0.26 + 0.12 * random();
    return {
      size: new Vector3(size, size * (0.75 + 0.4 * random()), size * (0.7 + 0.3 * random())),
      turn: new Quaternion(random() - 0.5, random() - 0.5, random() - 0.5, random() - 0.5).normalize(),
      lift: 0,
    };
  };
  const [far, close] = grains(places, new IcosahedronGeometry(1, 0), pebble, SAND, -0.24, 29);
  const object = new Group();
  object.add(far);
  // Uneven, like a real one, but always the same.
  const wave = (angle: number) => 290 * (1 + 0.09 * Math.sin(2 * angle + 1) + 0.06 * Math.sin(3 * angle + 4) + 0.03 * Math.sin(7 * angle));
  return {
    object,
    close: [close],
    grain: ({ depth }) => ({
      color: 0xdcc296,
      outline: (angle) => Math.max(1.12 * (depth / OPENING_SLOPE), 0.75 * wave(angle)),
      sides: [{ scale: 1.22, z: depth - 45 }, { scale: 1.36, z: depth - 160 }, { scale: 1.2, z: depth - 320 }, { scale: 0.7, z: depth - 430 }],
    }),
  };
}

/** An iron gate. */
export function gate(): StandModel {
  const model = new Group();
  const black = paint(0x23282d);
  for (const x of [-0.65, 0.65]) model.add(box([0.06, 0.06, 1.75], [x, 0, 0.875], black));
  for (const z of [0.18, 1.08, 1.6]) model.add(box([1.24, 0.04, 0.05], [0, 0, z], black));
  for (let i = 0; i < 9; i++) {
    const bar = new Mesh(new CylinderGeometry(0.008, 0.008, 1.55, 12).rotateX(Math.PI / 2), black);
    bar.position.set(-0.52 + i * 0.13, 0, 0.9);
    const tip = new Mesh(new CylinderGeometry(0, 0.014, 0.06, 12).rotateX(Math.PI / 2), black);
    tip.position.set(bar.position.x, 0, 1.7);
    model.add(bar, tip);
  }
  return { model };
}

/** A scratch in its paint. */
export function iron(): Build {
  // Bare metal, from the paint down to the opening.
  const object = new Group();
  const scratch = new Shape().absellipse(0, 0, 10, 6, 0, 2 * Math.PI, false, 0);
  // Without this hole, it would lie over the opening like a lid.
  scratch.holes.push(new Path().absarc(0, 0, 2.4, 0, 2 * Math.PI, true));
  const bare = new Mesh(new ShapeGeometry(scratch, 48), paint(0xaab0b5));
  bare.position.z = 0.011;
  object.add(bare);
  return {
    object,
    close: [],
    grain: () => ({ color: 0xaab0b5, outline: () => 2900, sides: [] }),
  };
}

/** Sand from too far away to see the grains. */
function sandPicture(): DataTexture {
  const size = 128;
  const random = seededRandom(5);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const color = new Color(SAND[Math.floor(random() * SAND.length)]!).convertLinearToSRGB();
    const bright = 0.86 + 0.2 * random();
    data.set([color.r * bright * 255, color.g * bright * 255, color.b * bright * 255, 255], i * 4);
  }
  const texture = new DataTexture(data, size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.setScalar(1600 / 0.45 / size);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
