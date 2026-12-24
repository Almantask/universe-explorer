import { BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DataTexture, Group, IcosahedronGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, Path, PlaneGeometry, Quaternion, RepeatWrapping, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, Vector3 } from 'three';
import { OPENING_SLOPE } from '@universe/layers';
import { seededRandom } from '../clouds';
import { box, grains, paint, type Build, type StandModel } from './helpers';

const SAND = [0xd8bd8e, 0xc9a671, 0xe6d3ad, 0xb58d5a, 0xefe6d2, 0xa8885e];

/** A garden table. */
export function table(): StandModel {
  const model = new Group();
  const wood = [paint(0x9c7048), paint(0xa87a50), paint(0x936842)];
  for (let i = 0; i < 6; i++) model.add(box([1.2, 0.125, 0.03], [0, -0.33 + i * 0.132, 0.745], wood[i % 3]!));
  model.add(box([1.05, 0.03, 0.06], [0, -0.3, 0.7], wood[2]!), box([1.05, 0.03, 0.06], [0, 0.3, 0.7], wood[2]!));
  for (const x of [-0.52, 0.52]) for (const y of [-0.32, 0.32]) model.add(box([0.06, 0.06, 0.73], [x, y, 0.365], wood[2]!));
  return { model };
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
  model.add(sand);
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
