import type { BlockArrays } from './buildingShapes';
import { buffersOf, type HomesteadArrays } from './homestead/draw';
import type { ShadeMap } from './homestead/shade';
import { carryOut, type Result, type Task } from './shaper';

const scope = self as unknown as { onmessage: (event: MessageEvent<{ id: number; task: Task }>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void };

const isHomestead = (result: Result): result is HomesteadArrays => 'pattern' in result;
const isShade = (result: Result): result is ShadeMap => 'heights' in result;

scope.onmessage = ({ data: { id, task } }) => {
  const result = carryOut(task);
  // The buffers are handed over rather than copied.
  if (isHomestead(result)) return scope.postMessage({ id, result }, buffersOf(result));
  if (isShade(result)) return scope.postMessage({ id, result }, [result.heights.buffer as ArrayBuffer]);
  const { roofs, walls, solid } = result as BlockArrays;
  const all = [roofs.position, roofs.normal, roofs.place, roofs.colour, roofs.index, ...roofs.pieces, walls.position, walls.normal, walls.colour, walls.wall, walls.style, walls.index, solid.rise, solid.ranges, solid.tops];
  scope.postMessage({ id, result }, all.map((array) => array.buffer as ArrayBuffer));
};
