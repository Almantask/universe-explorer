import { sculptAlien } from './anatomy';

// Works beside the page, so that nothing on it has to wait.
const shapes = sculptAlien();
const parts = Object.values(shapes).flatMap(({ places, normals, colours, faces }) => [places.buffer, normals.buffer, colours.buffer, faces.buffer]);
(postMessage as (message: unknown, transfer: Transferable[]) => void)(shapes, parts);
