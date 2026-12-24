import type { Page } from '@playwright/test';

/** Not a real key. Nothing in these tests leaves the computer. */
export const KEY = 'made-up-key-for-tests';
/** The Dam in Amsterdam. */
export const TOWER = { latitude: 52.37307, longitude: 4.89258, height: 70 };
/** Metres from the ellipsoid up to sea level there. */
const SEA_LEVEL = 43.1;

const RADIANS = Math.PI / 180;

/** The matrix, column by column, that puts something with z up on the ellipsoid. */
function standingAt(latitude: number, longitude: number, height: number): number[] {
  const [a, flat] = [6378137, 1 / 298.257223563];
  const e2 = flat * (2 - flat);
  const [sinLat, cosLat, sinLon, cosLon] = [Math.sin(latitude * RADIANS), Math.cos(latitude * RADIANS), Math.sin(longitude * RADIANS), Math.cos(longitude * RADIANS)];
  const n = a / Math.sqrt(1 - e2 * sinLat * sinLat);
  return [
    ...[-sinLon, cosLon, 0, 0],
    ...[-sinLat * cosLon, -sinLat * sinLon, cosLat, 0],
    ...[cosLat * cosLon, cosLat * sinLon, sinLat, 0],
    ...[(n + height) * cosLat * cosLon, (n + height) * cosLat * sinLon, (n * (1 - e2) + height) * sinLat, 1],
  ];
}

/** A model of plain boxes, each with its middle and half its size in metres. In a model, y is up. */
function boxes(list: { middle: [number, number, number]; half: [number, number, number] }[], color: number[], copyright: string): Buffer {
  const corners: number[] = [];
  const faces: number[] = [];
  for (const { middle, half } of list) {
    const first = corners.length / 3;
    for (let i = 0; i < 8; i++) corners.push(middle[0] + (i & 1 ? 1 : -1) * half[0], middle[1] + (i & 2 ? 1 : -1) * half[1], middle[2] + (i & 4 ? 1 : -1) * half[2]);
    faces.push(...[0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5].map((corner) => corner + first));
  }
  const axis = (i: number) => corners.filter((_, at) => at % 3 === i);
  const places = Buffer.from(Float32Array.from(corners).buffer);
  const order = Buffer.from(Uint32Array.from(faces).buffer);
  const json = {
    asset: { version: '2.0', copyright },
    extensionsUsed: ['KHR_materials_unlit'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: color }, extensions: { KHR_materials_unlit: {} } }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: corners.length / 3, type: 'VEC3', min: [0, 1, 2].map((i) => Math.min(...axis(i))), max: [0, 1, 2].map((i) => Math.max(...axis(i))) },
      { bufferView: 1, componentType: 5125, count: faces.length, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: places.length },
      { buffer: 0, byteOffset: places.length, byteLength: order.length },
    ],
    buffers: [{ byteLength: places.length + order.length }],
  };
  return glb(json, Buffer.concat([places, order]));
}

export function glb(json: object, data: Buffer): Buffer {
  const pad = (bytes: Buffer, filler: string) => Buffer.concat([bytes, Buffer.from(filler.repeat((4 - (bytes.length % 4)) % 4))]);
  const parts = [[0x4e4f534a, pad(Buffer.from(JSON.stringify(json)), ' ')], [0x004e4942, pad(data, '\0')]] as const;
  const chunks = parts.flatMap(([type, body]) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(body.length, 0);
    head.writeUInt32LE(type, 4);
    return [head, body];
  });
  const head = Buffer.alloc(12);
  head.write('glTF', 'latin1');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + chunks.reduce((sum, { length }) => sum + length, 0), 8);
  return Buffer.concat([head, ...chunks]);
}

/** Stands in for Google's server: a square kilometre of ground with one tower on it. Refuses with `status` if that is given. */
export async function serveGoogle(page: Page, { status = 200, model }: { status?: number; model?: Buffer } = {}): Promise<{ requests: URL[] }> {
  const requests: URL[] = [];
  const { latitude, longitude, height } = TOWER;
  const box = [0, 0, 0, 700, 0, 0, 0, 700, 0, 0, 0, 100];
  const files = '/v1/3dtiles/datasets/TEST/files/';
  const answers: Record<string, () => object | Buffer> = {
    '/v1/3dtiles/root.json': () => ({
      asset: { version: '1.0' },
      geometricError: 1e4,
      root: {
        boundingVolume: { box },
        transform: standingAt(latitude, longitude, SEA_LEVEL),
        geometricError: 1e3,
        refine: 'REPLACE',
        children: [{ boundingVolume: { box }, geometricError: 100, content: { uri: `${files}inner.json?session=SESSION` } }],
      },
    }),
    [`${files}inner.json`]: () => ({ asset: { version: '1.0' }, geometricError: 100, root: { boundingVolume: { box }, geometricError: 0, refine: 'REPLACE', content: { uri: `${files}dam.glb` } } }),
    [`${files}dam.glb`]: () =>
      model ??
      boxes([{ middle: [0, -0.5, 0], half: [500, 0.5, 500] }, { middle: [0, height / 2, 0], half: [10, height / 2, 10] }], [0.8, 0.25, 0.2, 1], 'Google;Made-up Maps'),
  };
  await page.route('https://tile.googleapis.com/**', (route) => {
    const url = new URL(route.request().url());
    requests.push(url);
    const headers = { 'access-control-allow-origin': '*' };
    if (status !== 200) return route.fulfill({ status, headers, json: { error: { code: status } } });
    const answer = answers[url.pathname]?.();
    if (!answer) return route.fulfill({ status: 404, headers });
    return Buffer.isBuffer(answer) ? route.fulfill({ headers, contentType: 'model/gltf-binary', body: answer }) : route.fulfill({ headers, json: answer });
  });
  return { requests };
}
