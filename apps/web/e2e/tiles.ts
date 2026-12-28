import { readdirSync, readFileSync } from 'node:fs';
import { deflateSync, gzipSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { tileId } from '../../../packages/layers/src/tileArchive';
import { tileWith } from '../../../packages/layers/test/buildingTile';

/** Ground height everywhere, in metres. */
const GROUND = 1.5;
/** Everybody who sends photos and heights. */
const MAPS = [
  'service.pdok.nl',
  'www.geoportal.lt',
  'basemap.nationalmap.gov',
  'data.geopf.fr',
  'wmts.geo.admin.ch',
  'mapsneu.wien.gv.at',
  'www.ign.es',
  'ags.cuzk.gov.cz',
  'wmtsod1.bayernwolke.de',
  'cyberjapandata.gsi.go.jp',
  'tiles.maps.eox.at',
  's3.amazonaws.com',
  'trek.nasa.gov',
];
const RELEASES = 'stac.overturemaps.org';
const BUILDINGS = 'overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com';
export const HOSTS: readonly string[] = [...MAPS, RELEASES, BUILDINGS];

function crc(bytes: Buffer): number {
  let value = ~0;
  for (const byte of bytes) {
    value ^= byte;
    for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return ~value >>> 0;
}

/** A 256-pixel PNG. */
function png(colour: (x: number, y: number) => readonly [number, number, number]): Buffer {
  const rows = Buffer.alloc(256 * (1 + 256 * 3));
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) rows.set(colour(x, y), y * 769 + 1 + x * 3);
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const [length, check] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    check.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(256, 0);
  header.writeUInt32BE(256, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  // As large as a real photo, because the app takes a very small file for a blank one.
  const filler = Buffer.concat([Buffer.from('Comment\0', 'latin1'), Buffer.alloc(2500, 'x')]);
  return Buffer.concat([signature, chunk('IHDR', header), chunk('tEXt', filler), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

const heights = png(() => {
  const value = GROUND + 32768;
  return [value >> 8, value & 255, (value % 1) * 256];
});
/** A few different chequered pictures, so neighbouring tiles can be told apart. */
const photos = [0, 1, 2, 3].map((i) => png((x, y) => (((x >> 4) ^ (y >> 4)) & 1 ? [90 + i * 20, 130, 90] : [140, 130 + i * 15, 110])));

const number = (value: number): number[] => (value < 128 ? [value] : [(value % 128) + 128, ...number(Math.floor(value / 128))]);

/** Real buildings around the places where the tests stop in Amsterdam, Vilnius, Birštonas and Plungė. */
const REAL = readdirSync(new URL('../../../packages/layers/test/tiles/', import.meta.url)).map((name) => {
  const [x, y] = name.match(/\d+/g)!.map(Number) as [number, number];
  return { id: tileId({ z: 14, x, y }), bytes: readFileSync(new URL(`../../../packages/layers/test/tiles/${name}`, import.meta.url)) };
});

/** One file with buildings for the whole world: the real ones above, and the same few in every other map tile, or none at all. */
function archive(built: boolean): Buffer {
  const box = (x: number, y: number, size: number): [number, number][] => [[x, y], [x + size, y], [x + size, y + size], [x, y + size]];
  // A tile of level 14 is 4096 wide, and in Paris 1.6 km.
  const plain = gzipSync(Buffer.from(tileWith([400, 1200, 2000, 2800, 3600].flatMap((x) => [500, 1500, 2500, 3500].map((y) => ({ properties: { id: `${x}-${y}`, height: 30 }, ring: box(x, y, 90) }))))));
  const entries: { id: number; run: number; at: number; length: number }[] = [];
  let [next, at] = [(4 ** 14 - 1) / 3, plain.length];
  const end = next + 4 ** 14;
  const fill = (to: number) => built && to > next && entries.push({ id: next, run: to - next, at: 0, length: plain.length });
  for (const { id, bytes } of REAL.sort((a, b) => a.id - b.id)) {
    fill(id);
    entries.push({ id, run: 1, at, length: bytes.length });
    [next, at] = [id + 1, at + bytes.length];
  }
  fill(end);
  const directory = gzipSync(
    Buffer.from([entries.length, ...entries.map(({ id }, i) => id - (entries[i - 1]?.id ?? 0)), ...entries.map(({ run }) => run), ...entries.map(({ length }) => length), ...entries.map(({ at }) => at + 1)].flatMap(number)),
  );
  const header = Buffer.alloc(127);
  header.write('PMTiles', 'latin1');
  header[7] = 3;
  const tilesAt = header.length + directory.length;
  [header.length, directory.length, 0, 0, 0, 0, tilesAt, at].forEach((value, i) => header.writeBigUInt64LE(BigInt(value), 8 + i * 8));
  header.set([2, 2], 97);
  return Buffer.concat([header, directory, plain, ...REAL.map(({ bytes }) => bytes)]);
}

/** Answer every request for outside map data locally, so tests need no network and always see the same thing. */
export async function serveTiles(page: Page, { built = false } = {}): Promise<{ requests: string[] }> {
  const requests: string[] = [];
  const headers = { 'access-control-allow-origin': '*' };
  await page.route(({ hostname }) => hostname === RELEASES, (route) => route.fulfill({ json: { latest: '2027-05-19.0' }, headers }));
  const buildings = archive(built);
  await page.route(({ hostname }) => hostname === BUILDINGS, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...headers, 'access-control-allow-headers': 'range' } });
    const [from, to] = route.request().headers().range!.match(/\d+/g)!.map(Number) as [number, number];
    return route.fulfill({ status: 206, headers, body: buildings.subarray(from, to + 1) });
  });
  await page.route(({ hostname }) => MAPS.includes(hostname), (route) => {
    const url = route.request().url();
    requests.push(url);
    const sum = [...url].reduce((total, letter) => total + letter.charCodeAt(0), 0);
    return route.fulfill({
      contentType: 'image/png',
      headers,
      body: url.includes('terrarium') ? heights : photos[sum % photos.length]!,
    });
  });
  return { requests };
}
