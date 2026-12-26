import { BoxGeometry, BufferGeometry, CircleGeometry, Group, IcosahedronGeometry, Mesh, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { skinMaterial } from '@universe/layers';
import { seededRandom } from '../clouds';
import { box, paint, place, type Build, type StandModel } from './helpers';

const ROCK = 0xa08d80;
const CONCRETE = 0xa9a69d;
/** Where on the path the boulder and the slab with the opening are, in metres. The same places are in things.ts. */
const BOULDER = new Vector3(0.68, 0.05, 0);
const SLABS = [-0.72, -0.11];

/** Two slabs of concrete, and a boulder of granite beside them. */
export function path(): StandModel {
  const model = new Group();
  const concrete = skinMaterial('concrete', CONCRETE);
  for (const x of SLABS) {
    const slab = place(new BoxGeometry(0.59, 0.59, 0.09), concrete, [x, 0, 0.005]);
    model.add(slab);
  }
  // The pattern of the slab starts at the opening, like that of the material around it.
  const granite = skinMaterial('granite', ROCK);
  model.add(place(boulder(), granite, [BOULDER.x, BOULDER.y, 0]));
  return { model, skins: [concrete, granite] };
}

/** Half a metre high, and flat on top, where the opening is. */
function boulder(): BufferGeometry {
  const shape = mergeVertices(new IcosahedronGeometry(1, 24).deleteAttribute('uv').deleteAttribute('normal'));
  const at = shape.getAttribute('position');
  const point = new Vector3();
  for (let i = 0; i < at.count; i++) {
    point.fromBufferAttribute(at, i);
    const { x, y, z } = point;
    const bumps = 1 + 0.05 * Math.sin(5 * x + 1) * Math.sin(4 * y + 2) + 0.04 * Math.sin(7 * y + 3 * z) + 0.02 * Math.sin(13 * x + 9 * z);
    point.multiplyScalar(bumps).multiply(new Vector3(0.42, 0.36, 0.56));
    // Worn flat where the top would have been.
    const top = 0.5;
    if (point.z > top - 0.12) point.z = top - 0.12 * Math.max(0, (top + 0.12 - point.z) / 0.24) ** 2;
    if (Math.hypot(point.x, point.y) < 0.05 && point.z > 0) point.z = top;
    at.setXYZ(i, point.x, point.y, Math.max(point.z, -0.1));
  }
  shape.computeVertexNormals();
  return shape;
}

export function rock(): Build {
  return { object: new Group(), close: [], grain: () => ({ color: ROCK, within: 0xc9a294, outline: () => 2900, sides: [] }) };
}

export function concrete(): Build {
  return { object: new Group(), close: [], grain: () => ({ color: CONCRETE, outline: () => 2900, sides: [] }) };
}

/** A cold frame: a low box with a lid of glass, to grow seedlings in. */
export function frame(): StandModel {
  const model = new Group();
  const [wood, dark] = [paint(0x9a7a55), paint(0x7f6343)];
  for (const side of [-1, 1]) model.add(box([1.2, 0.03, 0.34], [0, side * 0.385, 0.17], wood), box([0.03, 0.74, 0.34], [side * 0.585, 0, 0.17], dark));
  model.add(box([1.14, 0.74, 0.1], [0, 0, 0.07], paint(0x4a3626)));
  // Seedlings in rows.
  const random = seededRandom(31);
  const leaf = new CircleGeometry(0.022, 7).scale(1, 0.55, 1).translate(0.02, 0, 0);
  const greens = [paint(0x5f9a3c, { side: 2 }), paint(0x79b04a, { side: 2 }), paint(0x4d8436, { side: 2 })];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 9; i++) {
      const plant = new Group();
      plant.position.set(-0.48 + i * 0.12 + 0.02 * random(), -0.27 + row * 0.18 + 0.02 * random(), 0.12);
      for (let n = 0; n < 5; n++) {
        const blade = new Mesh(leaf, greens[(row + n) % 3]!);
        blade.position.z = 0.02 + 0.012 * n;
        blade.rotation.set(0, -0.35, 0);
        const turn = new Group().add(blade);
        turn.rotation.z = n * 2.4 + 6 * random();
        plant.add(turn);
      }
      model.add(plant);
    }
  }
  const pane = box([1.2, 0.8, 0.004], [0, 0, 0.348], paint(0xd5ebe4, { transparent: true, opacity: 0.24, depthWrite: false }));
  pane.renderOrder = 1;
  model.add(pane);
  return { model };
}

/** A small chip in the glass. */
export function glass(): Build {
  const object = new Group();
  const white = paint(0xd9e6e2, { transparent: true, opacity: 0.35, depthWrite: false });
  object.add(place(new CircleGeometry(4.2, 40), white, [0, 0, 0.012]), place(new CircleGeometry(2.6, 40), white, [0, 0, 0.018]));
  const wave = (angle: number) => 1350 * (1 + 0.1 * Math.sin(3 * angle + 1) + 0.05 * Math.sin(7 * angle));
  return { object, close: [], grain: () => ({ color: 0xc3d6d1, outline: wave, sides: [] }) };
}
