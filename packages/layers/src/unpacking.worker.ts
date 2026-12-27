import { unpack, type Packed } from './unpacking';

const scope = self as unknown as { onmessage: (event: MessageEvent<Packed & { id: number }>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void };

scope.onmessage = ({ data: { id, ...packed } }) => {
  try {
    const words = unpack(packed);
    scope.postMessage({ id, words }, [words]);
  } catch (error) {
    scope.postMessage({ id, error: String(error) }, []);
  }
};
