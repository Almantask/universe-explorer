import type { PackedBlock } from './buildings';
import type { BuildingLoader } from './buildingStore';
import { packTile } from './buildingTiles';
import type { Tile } from './mercator';
import { TileArchive, unzip } from './tileArchive';

type Packer = (bytes: ArrayBuffer, tile: Tile) => Promise<PackedBlock[]>;

/** Buildings for the whole world, from one very large file of map tiles. */
export function worldBuildings(address: () => Promise<string>): BuildingLoader {
  const archive = new TileArchive(address);
  let pack: Packer | null = null;
  return async (tile, signal) => {
    const bytes = await archive.tile(tile, signal);
    return bytes && (pack ??= createPacker())(bytes, tile);
  };
}

/** Unpacks tiles in the background: a dense city takes a tenth of a second. Without workers it still works, just less smoothly. */
function createPacker(): Packer {
  const direct: Packer = async (bytes, tile) => packTile(await unzip(bytes), tile);
  if (typeof Worker === 'undefined') return direct;

  const waiting = new Map<number, { done: (blocks: PackedBlock[]) => void; failed: (error: Error) => void }>();
  let worker: Worker | null = new Worker(new URL('./buildingTiles.worker.ts', import.meta.url), { type: 'module' });
  let last = 0;
  worker.onmessage = ({ data }: MessageEvent<{ id: number; blocks?: PackedBlock[]; error?: string }>) => {
    const job = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.blocks) job?.done(data.blocks);
    else job?.failed(new Error(data.error));
  };
  worker.onerror = (event) => {
    console.warn('Preparing buildings without a worker', event.message);
    worker?.terminate();
    worker = null;
    // Whoever asked tries again, and is then served directly.
    for (const { failed } of waiting.values()) failed(new Error('The worker stopped'));
    waiting.clear();
  };
  return (bytes, tile) => {
    if (!worker) return direct(bytes, tile);
    return new Promise((done, failed) => {
      waiting.set(++last, { done, failed });
      worker!.postMessage({ id: last, bytes, tile }, [bytes]);
    });
  };
}
