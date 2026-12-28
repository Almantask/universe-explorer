import { shapeBlock, type BlockArrays, type BlockTask } from './buildingShapes';
import { drawHomestead, type HomesteadArrays } from './homestead/draw';
import { pixelsOf, readRoofs, type Snapshot } from './roofPhotos';

/** Shapes a block after a look at the photos of its roofs, or draws the homestead. */
export type Task = { block: Omit<BlockTask, 'readings'>; photos: Snapshot[] } | { homestead: 'far' | 'near' };

/** Works out shapes in the background, so drawing stays smooth. Without workers it still works, just less smoothly. */
export interface Shaper {
  block: (block: Omit<BlockTask, 'readings'>, photos: Snapshot[]) => Promise<BlockArrays>;
  homestead: (detail: 'far' | 'near') => Promise<HomesteadArrays>;
}

export const carryOut = (task: Task): BlockArrays | HomesteadArrays => {
  if ('homestead' in task) return drawHomestead(task.homestead);
  return shapeBlock({ ...task.block, readings: readRoofs(task.block, pixelsOf(task.photos)) });
};

/** Something that carries out tasks one after another. */
function createHand(): (task: Task) => Promise<BlockArrays | HomesteadArrays> {
  if (typeof Worker === 'undefined') return async (task) => carryOut(task);

  const waiting = new Map<number, { again: () => Task; done: (result: BlockArrays | HomesteadArrays) => void }>();
  let worker: Worker | null = null;
  let broken = false;
  let last = 0;
  const start = () => {
    const made = new Worker(new URL('./shape.worker.ts', import.meta.url), { type: 'module' });
    made.onmessage = ({ data }: MessageEvent<{ id: number; result: BlockArrays | HomesteadArrays }>) => {
      waiting.get(data.id)?.done(data.result);
      waiting.delete(data.id);
    };
    made.onerror = (event) => {
      console.warn('Preparing buildings without a worker', event.message);
      made.terminate();
      broken = true;
      for (const { again, done } of waiting.values()) done(carryOut(again()));
      waiting.clear();
    };
    return made;
  };
  return (task) =>
    new Promise((done) => {
      if (broken) return done(carryOut(task));
      worker ??= start();
      // The photos are handed over, so without the worker there are none.
      const [photos, again] = 'homestead' in task ? [[], () => task] : [task.photos.map(({ bitmap }) => bitmap), () => ({ ...task, photos: [] })];
      waiting.set(++last, { again, done });
      worker.postMessage({ id: last, task }, photos);
    });
}

export function createShaper(): Shaper {
  // The homestead takes much longer than a street, so it has a worker of its own.
  const [blocks, homestead] = [createHand(), createHand()];
  return {
    block: (block, photos) => blocks({ block, photos }) as Promise<BlockArrays>,
    homestead: (detail) => homestead({ homestead: detail }) as Promise<HomesteadArrays>,
  };
}
