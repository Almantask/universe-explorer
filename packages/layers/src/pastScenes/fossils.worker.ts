import { crag, slab, type CragTask, type SlabTask } from './fossils';

self.onmessage = ({ data }: MessageEvent<SlabTask | CragTask>) => {
  const close = data.kind === 'slab' ? slab(data) : crag(data);
  self.postMessage(close, { transfer: [close.places.buffer, close.normals.buffer, close.bits.buffer, close.snow.buffer] });
};
