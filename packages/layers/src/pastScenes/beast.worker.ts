import { sculptSauropod, type Sculpted } from './sauropod';

export interface BeastTask {
  young: boolean;
  cell: number;
  fine: number | null;
}

// Works beside the page, so that nothing on it has to wait.
const scope = self as unknown as { onmessage: (event: MessageEvent<BeastTask>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void };
scope.onmessage = ({ data: { young, cell, fine } }) => {
  const parts: Sculpted[] = sculptSauropod(young, cell, fine);
  scope.postMessage(parts, parts.flatMap((part) => Object.values(part).map((array: Float32Array<ArrayBuffer>) => array.buffer)));
};
