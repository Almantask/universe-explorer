import { unpack, type Packed } from './unpacking';

const waiting = new Map<number, { done: (words: ArrayBuffer) => void; failed: (error: Error) => void }>();
/** Started with the first tile. Null if there can be none. */
let worker: Worker | null | undefined;
let last = 0;

function start(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  const started = new Worker(new URL('./unpacking.worker.ts', import.meta.url), { type: 'module' });
  started.onmessage = ({ data }: MessageEvent<{ id: number; words?: ArrayBuffer; error?: string }>) => {
    const job = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.words) job?.done(data.words);
    else job?.failed(new Error(data.error));
  };
  started.onerror = (event) => {
    console.warn('Unpacking tiles without a worker', event.message);
    started.terminate();
    worker = null;
    // Whoever asked tries again, and is then served directly.
    for (const { failed } of waiting.values()) failed(new Error('The worker stopped'));
    waiting.clear();
  };
  return started;
}

/** Unpacks a tile in the background: a full one takes a few milliseconds, and a dozen may arrive at once. Without workers it still works, just less smoothly. */
export async function unpackAside(packed: Packed): Promise<ArrayBuffer> {
  if (worker === undefined) worker = start();
  const aside = worker;
  if (!aside) return unpack(packed);
  return new Promise((done, failed) => {
    waiting.set(++last, { done, failed });
    aside.postMessage({ ...packed, id: last }, [packed.tile]);
  });
}
