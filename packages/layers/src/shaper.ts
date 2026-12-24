import type { Block } from './buildings';
import { shapeBlock, type BlockArrays } from './buildingShapes';
import { drawLandmark, type LandmarkArrays } from './landmarks/draw';

export type Task = { block: Block } | { landmark: string; detail: 'far' | 'near' };

/** Works out shapes in the background, so drawing stays smooth. Without workers it still works, just less smoothly. */
export interface Shaper {
  block: (block: Block) => Promise<BlockArrays>;
  landmark: (id: string, detail: 'far' | 'near') => Promise<LandmarkArrays>;
}

const carryOut = (task: Task): BlockArrays | LandmarkArrays => ('landmark' in task ? drawLandmark(task.landmark, task.detail) : shapeBlock(task.block));

/** Something that carries out tasks one after another. */
function createHand(): (task: Task) => Promise<BlockArrays | LandmarkArrays> {
  if (typeof Worker === 'undefined') return async (task) => carryOut(task);

  const waiting = new Map<number, { task: Task; done: (result: BlockArrays | LandmarkArrays) => void }>();
  let worker: Worker | null = null;
  let broken = false;
  let last = 0;
  const start = () => {
    const made = new Worker(new URL('./shape.worker.ts', import.meta.url), { type: 'module' });
    made.onmessage = ({ data }: MessageEvent<{ id: number; result: BlockArrays | LandmarkArrays }>) => {
      waiting.get(data.id)?.done(data.result);
      waiting.delete(data.id);
    };
    made.onerror = (event) => {
      console.warn('Preparing buildings without a worker', event.message);
      made.terminate();
      broken = true;
      for (const { task, done } of waiting.values()) done(carryOut(task));
      waiting.clear();
    };
    return made;
  };
  return (task) =>
    new Promise((done) => {
      if (broken) return done(carryOut(task));
      worker ??= start();
      waiting.set(++last, { task, done });
      worker.postMessage({ id: last, task });
    });
}

export function createShaper(): Shaper {
  // A palace takes much longer than a street, so landmarks have a worker of their own.
  const [blocks, landmarks] = [createHand(), createHand()];
  return {
    block: (block) => blocks({ block }) as Promise<BlockArrays>,
    landmark: (landmark, detail) => landmarks({ landmark, detail }) as Promise<LandmarkArrays>,
  };
}
