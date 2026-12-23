import type { Block } from './buildings';
import { shapeBlock, type BlockArrays } from './buildingShapes';

export type Shaper = (block: Block) => Promise<BlockArrays>;

/** Works out shapes in the background, so drawing stays smooth. Without workers it still works, just less smoothly. */
export function createShaper(): Shaper {
  if (typeof Worker === 'undefined') return async (block) => shapeBlock(block);

  const waiting = new Map<number, { block: Block; done: (arrays: BlockArrays) => void }>();
  let worker: Worker | null = new Worker(new URL('./shape.worker.ts', import.meta.url), { type: 'module' });
  let last = 0;
  worker.onmessage = ({ data }: MessageEvent<{ id: number; arrays: BlockArrays }>) => {
    waiting.get(data.id)?.done(data.arrays);
    waiting.delete(data.id);
  };
  worker.onerror = (event) => {
    console.warn('Preparing buildings without a worker', event.message);
    worker?.terminate();
    worker = null;
    for (const { block, done } of waiting.values()) done(shapeBlock(block));
    waiting.clear();
  };
  return (block) =>
    new Promise((done) => {
      if (!worker) return done(shapeBlock(block));
      waiting.set(++last, { block, done });
      worker.postMessage({ id: last, block });
    });
}
