import { carve, type CarveTask } from './carve';
import { packed, type PackedGround } from './ground';

// Works beside the page, so that nothing on it has to wait.
const scope = self as unknown as { onmessage: (event: MessageEvent<CarveTask>) => void; postMessage: (message: PackedGround, transfer: Transferable[]) => void };
scope.onmessage = ({ data }) =>
  carve(data, (ground) => {
    const all = packed(ground);
    scope.postMessage(all, [all.highs.buffer, all.looks.buffer]);
  });
