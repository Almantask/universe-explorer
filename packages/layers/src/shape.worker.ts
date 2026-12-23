import type { Block } from './buildings';
import { shapeBlock } from './buildingShapes';

const scope = self as unknown as { onmessage: (event: MessageEvent<{ id: number; block: Block }>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void };

scope.onmessage = ({ data: { id, block } }) => {
  const arrays = shapeBlock(block);
  const { roofs, walls } = arrays;
  const all = [roofs.position, roofs.normal, roofs.place, ...roofs.pieces, walls.position, walls.normal, walls.colour, walls.wall, walls.index];
  // Handed over rather than copied.
  scope.postMessage({ id, arrays }, all.map((array) => array.buffer as ArrayBuffer));
};
