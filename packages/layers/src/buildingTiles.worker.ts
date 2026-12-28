import { packTile } from './buildingTiles';
import type { Tile } from './mercator';
import { unzip } from './tileArchive';

const scope = self as unknown as { onmessage: (event: MessageEvent<{ id: number; bytes: ArrayBuffer; tile: Tile }>) => void; postMessage: (message: unknown) => void };

scope.onmessage = async ({ data: { id, bytes, tile } }) => {
  try {
    scope.postMessage({ id, blocks: packTile(await unzip(bytes), tile) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
