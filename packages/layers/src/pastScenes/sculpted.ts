import type { Sculpted } from './body';
import { sculptBeast, type BeastTask } from './beasts';

/** Sculpts a beast beside the page, or on it where there are no workers. */
export function sculpted(task: BeastTask): Promise<Sculpted[]> {
  if (typeof Worker === 'undefined') return Promise.resolve(sculptBeast(task));
  return new Promise((done) => {
    const worker = new Worker(new URL('./beast.worker.ts', import.meta.url), { type: 'module' });
    const finish = (parts: Sculpted[]) => {
      worker.terminate();
      done(parts);
    };
    worker.onmessage = ({ data }: MessageEvent<Sculpted[]>) => finish(data);
    worker.onerror = ({ message }) => {
      console.warn('Sculpting without a worker', message);
      finish(sculptBeast(task));
    };
    worker.postMessage(task);
  });
}
