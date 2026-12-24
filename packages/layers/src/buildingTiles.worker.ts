import { packTile } from './buildingTiles';
import type { Tile } from './mercator';
import { unzip } from './tileArchive';

const scope = self as unknown as { onmessage: (event: MessageEvent<{ id: number; bytes: ArrayBuffer; tile: Tile }>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void };

scope.onmessage = async ({ data: { id, bytes, tile } }) => {
  try {
    const file = packTile(await unzip(bytes), tile);
    scope.postMessage({ id, file }, [file]);
  } catch (error) {
    scope.postMessage({ id, error: String(error) }, []);
  }
};
