import { BufferAttribute, BufferGeometry, CylinderGeometry, Group, Path, Quaternion, Shape, ShapeGeometry, SphereGeometry, Vector2, Vector3, type Texture } from 'three';
import { seededRandom } from '../clouds';
import type { Thing } from '../../garden';
import { box, many, paint, place, rod, TWO_SIDED, type Build } from './helpers';

/** What the scan shows at its edge, in the colours that were added to it. */
const SKIN = 0xc78f97;
/** How thick the slice is, and the glass below it, in millimetres. */
const SLICE = 0.02;
const GLASS = 1;
/** Around the opening the slice is part of the grain, up to so many micrometres. */
const EDGE = 40;

/** A hairbrush, seen from the opening, in millimetres. */
function brush(floor: number): Group {
  const model = new Group();
  const wood = paint(0x9b5f3c);
  const head = place(new SphereGeometry(1, 40, 20), wood, [14, 0, floor + 9]);
  head.scale.set(56, 32, 9);
  const cushion = place(new SphereGeometry(1, 40, 20), paint(0x4d3b46), [14, 0, floor + 13]);
  cushion.scale.set(49, 26, 8);
  model.add(head, cushion, place(new CylinderGeometry(6.5, 9, 105, 20).rotateZ(Math.PI / 2), wood, [-88, 0, floor + 8]));
  const bristles: { at: Vector3; turn: Quaternion; size: number }[] = [];
  for (let x = -5; x <= 5; x++) {
    for (let y = -3; y <= 3; y++) {
      const at = new Vector3(14 + x * 8.4 + (y % 2) * 4.2, y * 7, floor + 26);
      if (((at.x - 14) / 47) ** 2 + (at.y / 24) ** 2 < 1) bristles.push({ at, turn: new Quaternion(), size: 1 });
    }
  }
  model.add(many(new CylinderGeometry(0.45, 0.6, 15, 8).rotateX(Math.PI / 2), [0xd9c7a2], bristles, 73));
  model.add(many(new SphereGeometry(0.95, 10, 8), [0xe6d6b4], bristles.map((one) => ({ ...one, at: one.at.clone().setZ(floor + 33.6) })), 79));
  const random = seededRandom(83);
  for (let n = 0; n < 9; n++) {
    const [y, bend, lift] = [(random() - 0.5) * 40, (random() - 0.5) * 30, 27 + 5 * random()];
    const points = Array.from({ length: 13 }, (_, i) => new Vector3(-42 + i * 9.4, y + bend * Math.sin((i / 12) * 3 + n), floor + lift + 2.5 * Math.sin(i * 0.9 + n)));
    for (let i = 1; i < points.length; i++) model.add(rod(points[i - 1]!, points[i]!, 0.04, 0x7a5238));
  }
  return model;
}

/** The middle of a picture, that fades out towards its edge as it does in an opening. In millimetres, for one so many micrometres wide. */
function faded(width: number): BufferGeometry {
  const around = 14;
  const [at, uv, color, faces]: number[][] = [[0, 0, 0], [0.5, 0.5], [1, 1, 1, 1], []];
  [0.38, 0.49].forEach((far, ring) => {
    for (let i = 0; i < around; i++) {
      const [x, y] = [Math.cos((i / around) * 2 * Math.PI) * far, Math.sin((i / around) * 2 * Math.PI) * far];
      at!.push((x * width) / 1000, (y * width) / 1000, 0);
      // The first row of a picture is at the top.
      uv!.push(0.5 + x, 0.5 - y);
      color!.push(1, 1, 1, 1 - ring);
      const [here, next] = [1 + i, 1 + ((i + 1) % around)];
      if (ring === 0) faces!.push(0, here, next);
      else faces!.push(here, here + around, next + around, here, next + around, next);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at!), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv!), 2));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(color!), 4));
  geometry.setIndex(faces!);
  geometry.computeVertexNormals();
  return geometry;
}

/** A slice of skin on a slide of glass, with the roots of hairs in it, cut across. One of them was scanned, and the others are copies of it. */
export function hair({ pictures }: Thing): Build {
  const object = new Group();
  // The way in ends halfway down the slice.
  const top = 0.01;
  const floor = top - SLICE - GLASS;
  const glass = box([76, 26, GLASS], [-14, 0, floor + GLASS / 2], paint(0xc9dcdc, { transparent: true, opacity: 0.5 }));
  object.add(glass, box([19, 26.02, GLASS + 0.02], [-42.6, 0, floor + GLASS / 2], paint(0xe9ebea)));
  // Somebody has written on the label.
  for (const [y, long] of [[5, 11], [1.5, 13], [-2, 8]] as const) object.add(box([long, 0.5, 0.02], [-49 + long / 2, y, floor + GLASS + 0.02], paint(0x3b4a63)));
  const back = brush(floor);
  back.position.y = 72;
  object.add(back);

  const edge = (turn: number) => 1 + 0.07 * Math.sin(3 * turn + 1) + 0.05 * Math.sin(5 * turn + 2) + 0.02 * Math.sin(11 * turn);
  const [wide, high] = [5.2, 3.6];
  const shape = new Shape(Array.from({ length: 90 }, (_, i) => (i / 90) * 2 * Math.PI).map((turn) => new Vector2(Math.cos(turn) * wide * edge(turn), Math.sin(turn) * high * edge(turn))));
  shape.holes.push(new Path().absarc(0, 0, (EDGE - 0.5) / 1000, 0, 2 * Math.PI, true));
  object.add(place(new ShapeGeometry(shape, 48), paint(SKIN, TWO_SIDED), [0, 0, top]));

  // They stand in rows, as in the skin of a mouse.
  const random = seededRandom(97);
  const apart = 0.12;
  const roots: { at: Vector3; turn: Quaternion; size: number }[] = [];
  for (let row = -36; row <= 36; row++) {
    for (let column = -48; column <= 48; column++) {
      if (row === 0 && column === 0) continue;
      const at = new Vector3((column + (row % 2) / 2 + 0.36 * (random() - 0.5)) * apart, (row * 0.87 + 0.32 * (random() - 0.5)) * apart, top + 1e-4);
      const turn = Math.atan2(at.y / high, at.x / wide);
      if (Math.hypot(at.x, at.y) > 0.085 && Math.hypot(at.x / wide, at.y / high) < 0.98 * edge(turn)) roots.push({ at, turn: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), random() * 2 * Math.PI), size: 0.8 + 0.4 * random() });
    }
  }
  const copies = many(faded(pictures[0]!.width), [0xffffff], roots, 101);
  const look = paint(0xffffff, { vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  copies.material = look;
  copies.visible = false;
  object.add(copies);
  const arrived = (picture: Texture | null) => {
    look.map = picture;
    look.needsUpdate = true;
    copies.visible = picture !== null;
  };
  return { object, close: [], arrived, grain: () => ({ color: SKIN, outline: () => EDGE, sides: [] }) };
}
