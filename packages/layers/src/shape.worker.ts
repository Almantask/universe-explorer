import type { BlockArrays } from './buildingShapes';
import { buffersOf, type HomesteadArrays } from './homestead/draw';
import { carryOut, type Task } from './shaper';

const scope = self as unknown as { onmessage: (event: MessageEvent<{ id: number; task: Task }>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void };

const isHomestead = (result: BlockArrays | HomesteadArrays): result is HomesteadArrays => 'pattern' in result;

scope.onmessage = ({ data: { id, task } }) => {
  const result = carryOut(task);
  // The buffers are handed over rather than copied.
  if (isHomestead(result)) return scope.postMessage({ id, result }, buffersOf(result));
  const { roofs, walls, solid } = result;
  const all = [roofs.position, roofs.normal, roofs.place, roofs.colour, roofs.index, ...roofs.pieces, walls.position, walls.normal, walls.colour, walls.wall, walls.style, walls.index, solid.rise, solid.ranges, solid.tops];
  scope.postMessage({ id, result }, all.map((array) => array.buffer as ArrayBuffer));
};
