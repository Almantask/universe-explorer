import { CylinderGeometry, ExtrudeGeometry, Group, Path, Shape } from 'three';
import { TAKES_OVER } from '@universe/layers';
import { TRAYS } from '../../things';
import { box, paint, place, type Build, type StandModel } from './helpers';

/** Everything on the bench is drawn in, except for the organs themselves. */
export function bench(): StandModel {
  const model = new Group();
  const wood = [paint(0xa98a63), paint(0xb09069), paint(0xa0825c)];
  const dark = paint(0x8a6e4c);
  const [long, top] = [2.5, 0.8];
  for (let i = 0; i < 5; i++) model.add(box([long, 0.134, 0.034], [0, -0.28 + i * 0.14, top - 0.017], wood[i % 3]!));
  for (const x of [-1.02, 1.02]) {
    model.add(box([0.07, 0.6, 0.07], [x, 0, top - 0.07], dark), box([0.07, 0.62, 0.06], [x, 0, 0.03], dark));
    for (const y of [-0.22, 0.22]) model.add(box([0.07, 0.07, top - 0.1], [x, y, (top - 0.1) / 2 + 0.02], dark));
  }
  model.add(box([1.98, 0.05, 0.1], [0, 0, 0.3], dark));
  const enamel = paint(0xe8e8e2);
  const blue = paint(0x2c4a78);
  const cloth = paint(0xcfd8da);
  for (const { x, y } of TRAYS) model.add(...tray(enamel, blue, cloth).map((part) => (part.position.add({ x, y, z: top }), part)));
  // For whoever wants a closer look the old way.
  const [handle, ring] = [paint(0x33261d), paint(0x9a9a94)];
  const rim = place(new CylinderGeometry(0.034, 0.034, 0.006, 40, 1, true).rotateX(Math.PI / 2), ring, [0.03, -0.27, top + 0.006]);
  const grip = place(new CylinderGeometry(0.006, 0.0075, 0.09, 14), handle, [0.03, -0.349, top + 0.008]);
  ring.side = 2;
  model.add(rim, grip);
  return { model };
}

/** A dish of enamelled steel with a blue rim, and a damp cloth in it. */
function tray(enamel: ReturnType<typeof paint>, blue: ReturnType<typeof paint>, cloth: ReturnType<typeof paint>) {
  const outline = <T extends Path>(shape: T, x: number, y: number, round: number): T => {
    shape.absarc(x - round, y - round, round, 0, Math.PI / 2, false).absarc(-x + round, y - round, round, Math.PI / 2, Math.PI, false);
    shape.absarc(-x + round, -y + round, round, Math.PI, 1.5 * Math.PI, false).absarc(x - round, -y + round, round, 1.5 * Math.PI, 2 * Math.PI, false);
    return shape;
  };
  const slab = (x: number, y: number, round: number, high: number, inner?: number) => {
    const shape = outline(new Shape(), x, y, round);
    if (inner) shape.holes.push(outline(new Path(), x - inner, y - inner, round - inner * 0.8));
    return new ExtrudeGeometry(shape, { depth: high, bevelEnabled: false, curveSegments: 10 });
  };
  return [
    place(slab(0.15, 0.155, 0.03, 0.004), enamel),
    place(slab(0.15, 0.155, 0.03, 0.036, 0.004), enamel),
    place(slab(0.158, 0.163, 0.036, 0.005, 0.013), blue, [0, 0, 0.034]),
    place(slab(0.128, 0.133, 0.02, 0.0025), cloth, [0, 0, 0.004]),
  ];
}

/** An organ comes from its scan, all of it. The grain only has to know where to take over. */
export const organ = (color: number) => (): Build => ({
  object: new Group(),
  close: [],
  grain: ({ depth, pictures }) => ({ color, outline: () => 1.002 * TAKES_OVER * pictures[0]!.width, sides: [{ scale: 1, z: 0.6 * depth }] }),
});
