import { sculptBeast, type BeastTask } from './beasts';

// Works beside the page, so that nothing on it has to wait.
const scope = self as unknown as { onmessage: (event: MessageEvent<BeastTask>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void };
scope.onmessage = ({ data }) => {
  const parts = sculptBeast(data);
  scope.postMessage(parts, parts.flatMap((part) => Object.values(part).map((array: Float32Array<ArrayBuffer>) => array.buffer)));
};
