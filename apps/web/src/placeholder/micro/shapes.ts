import { BufferAttribute, BufferGeometry, CylinderGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import BODIES from '../../bodies.json';

/** Large molecules in their measured shapes. */
export type Molecule = 'haemoglobin' | 'nucleosome' | 'ribosome' | 'photosystem';

/** How far each reaches from its middle, in nanometres. Its shape has a radius of 1. */
export const REACH: Record<Molecule, number> = { haemoglobin: BODIES.haemoglobin.far, nucleosome: BODIES.nucleosome.far, ribosome: BODIES.ribosome.far, photosystem: BODIES.photosystem.far };

const bytes = (text: string) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

/** A ball with a smooth skin of small triangles. Twenty times the square of `fine` and one more. */
export function ball(fine: number): BufferGeometry {
  const rough = new IcosahedronGeometry(1, fine);
  rough.deleteAttribute('normal');
  rough.deleteAttribute('uv');
  return mergeVertices(rough, 1e-4);
}

/** Moves each corner of a ball, and says what is there. Then works out which way its skin faces, and where it is hollow. */
export function shaped(geometry: BufferGeometry, change: (way: Vector3) => { far: number; mark?: number }): BufferGeometry {
  const at = geometry.getAttribute('position') as BufferAttribute;
  const way = new Vector3();
  const far: number[] = [];
  const marks: number[] = [];
  for (let i = 0; i < at.count; i++) {
    way.fromBufferAttribute(at, i).normalize();
    const found = change(way);
    far.push(found.far);
    marks.push(found.mark ?? 0);
    at.setXYZ(i, way.x * found.far, way.y * found.far, way.z * found.far);
  }
  // A corner that lies deeper than those around it gets less light.
  const around: Set<number>[] = Array.from({ length: at.count }, () => new Set());
  const index = geometry.index!;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const;
    for (const [one, other] of [[a, b], [b, c], [c, a]] as const) {
      around[one]!.add(other);
      around[other]!.add(one);
    }
  }
  const wide = (values: number[]) => values.map((own, i) => [...around[i]!].reduce((sum, other) => sum + values[other]!, own) / (around[i]!.size + 1));
  const smooth = wide(wide(wide(far)));
  geometry.setAttribute('hollow', new BufferAttribute(Float32Array.from(far, (own, i) => Math.min(1, Math.max(0, (6 * (smooth[i]! - own)) / smooth[i]!))), 1));
  geometry.setAttribute('mark', new BufferAttribute(Float32Array.from(marks), 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** A molecule as it was measured: how far its surface lies from its middle, all around. */
export function moleculeShape(name: Molecule, fine: number): BufferGeometry {
  const { rows, columns } = BODIES;
  const [surface, marked] = [bytes(BODIES[name].surface), bytes(BODIES[name].marked)];
  const read = (map: Uint8Array, way: Vector3) => {
    const row = Math.min(rows - 1.001, Math.max(0, (Math.acos(way.z) / Math.PI) * rows - 0.5));
    const column = ((Math.atan2(way.y, way.x) / (2 * Math.PI) + 1) % 1) * columns;
    const [up, left] = [Math.floor(row), Math.floor(column)];
    const [down, right] = [row - up, column - left];
    const at = (r: number, c: number) => map[r * columns + (c % columns)]!;
    return ((at(up, left) * (1 - right) + at(up, left + 1) * right) * (1 - down) + (at(up + 1, left) * (1 - right) + at(up + 1, left + 1) * right) * down) / 255;
  };
  return shaped(ball(fine), (way) => ({ far: read(surface, way), mark: read(marked, way) }));
}

/** Something uneven and round, of which no two sides are alike. */
export function lump(fine: number, uneven: number): BufferGeometry {
  return shaped(ball(fine), ({ x, y, z }) => ({ far: 0.86 + uneven * (0.5 * Math.sin(3.1 * x + 1) * Math.sin(2.7 * y) + 0.35 * Math.sin(5.3 * z + 2 * x) + 0.25 * Math.sin(7.7 * y - 3 * z + 0.6)) }));
}

/**
 * A red blood cell in its usual shape: a disc that is thinner in the middle. How thick it is where follows the average of real
 * human cells (Evans and Fung 1972): 7.82 micrometres wide, 2.6 thick near its edge, and 0.8 in its middle.
 */
export function redCell(around: number, rings: number): BufferGeometry {
  const thick = (r: number) => (0.5 * Math.sqrt(Math.max(0, 1 - r * r)) * (0.81 + 7.83 * r ** 2 - 4.39 * r ** 4)) / RED_CELL;
  const at: number[] = [];
  const faces: number[] = [];
  const line: [number, number][] = [];
  // From the middle of its top around the edge to the middle of its bottom.
  for (let i = 0; i <= 2 * rings; i++) {
    const r = Math.sin((i / (2 * rings)) * Math.PI);
    line.push([r, (i <= rings ? 1 : -1) * thick(r)]);
  }
  line.forEach(([r, z], ring) => {
    for (let i = 0; i < around; i++) {
      const turn = ((i + 0.5 * (ring % 2)) / around) * 2 * Math.PI;
      at.push(r * Math.cos(turn), r * Math.sin(turn), z);
      if (ring === 0) continue;
      const [a, b] = [(ring - 1) * around + i, (ring - 1) * around + ((i + 1) % around)];
      faces.push(a, a + around, b, b, a + around, b + around);
    }
  });
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  // All corners at a pole are one point.
  const normal = shape.getAttribute('normal');
  for (let i = 0; i < around; i++) {
    normal.setXYZ(i, 0, 0, 1);
    normal.setXYZ(normal.count - 1 - i, 0, 0, -1);
  }
  return shape;
}
/** A white blood cell: round, with folds and little fingers all over. */
export function whiteCell(fine: number): BufferGeometry {
  const fold = (x: number, y: number, z: number) => 1 - Math.abs(Math.sin(4.1 * x + 2.2 * Math.sin(3.3 * y + 1) + 1.1 * Math.sin(5.7 * z)) * 0.6 + Math.sin(4.7 * y + 2.0 * Math.sin(3.9 * z + 2) + Math.sin(6.1 * x)) * 0.4);
  return shaped(ball(fine), ({ x, y, z }) => {
    const [folds, small] = [fold(x, y, z) ** 3, fold(2.7 * y + 1, 2.9 * z, 2.6 * x) ** 4];
    return { far: 0.83 + 0.1 * folds + 0.07 * small, mark: Math.min(1, 0.7 * folds + 0.6 * small) };
  });
}

/** The radius of a red blood cell in micrometres. */
export const RED_CELL = 3.91;

/** A rod with round ends that lies along x: its radius is 1, and it is so many times as long as wide. */
export function rod(long: number, fine: number): BufferGeometry {
  return shapedRod(ball(fine), long);
}

function shapedRod(geometry: BufferGeometry, long: number): BufferGeometry {
  const at = geometry.getAttribute('position');
  geometry.computeVertexNormals();
  for (let i = 0; i < at.count; i++) at.setX(i, at.getX(i) + Math.sign(Math.round(at.getX(i) * 20)) * (long - 1));
  return geometry;
}

/** A tube along x from 0 to 1, with a radius of 1. Whoever draws it has to bend it. */
export function tube(around: number, steps: number): BufferGeometry {
  const shape = new CylinderGeometry(1, 1, 1, around, steps, true).rotateZ(-Math.PI / 2).translate(0.5, 0, 0);
  shape.deleteAttribute('uv');
  return shape;
}
