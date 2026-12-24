import { shapeBlock } from './buildingShapes';
import { buffersOf, drawLandmark } from './landmarks/draw';
import type { Task } from './shaper';

const scope = self as unknown as { onmessage: (event: MessageEvent<{ id: number; task: Task }>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void };

scope.onmessage = ({ data: { id, task } }) => {
  // The buffers are handed over rather than copied.
  if ('landmark' in task) {
    const result = drawLandmark(task.landmark, task.detail);
    scope.postMessage({ id, result }, buffersOf(result));
    return;
  }
  const result = shapeBlock(task.block);
  const { roofs, walls } = result;
  const all = [roofs.position, roofs.normal, roofs.place, ...roofs.pieces, walls.position, walls.normal, walls.colour, walls.wall, walls.index];
  scope.postMessage({ id, result }, all.map((array) => array.buffer as ArrayBuffer));
};
