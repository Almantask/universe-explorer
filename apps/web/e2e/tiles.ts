import { deflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';

/** Ground height everywhere outside the files that come with the app, in metres. */
const GROUND = 1.5;
const OUTSIDE = /^https:\/\/(service\.pdok\.nl|www\.geoportal\.lt|tiles\.maps\.eox\.at|s3\.amazonaws\.com|trek\.nasa\.gov)\//;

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
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

const heights = png(() => {
  const value = GROUND + 32768;
  return [value >> 8, value & 255, (value % 1) * 256];
});
/** A few different chequered pictures, so neighbouring tiles can be told apart. */
const photos = [0, 1, 2, 3].map((i) => png((x, y) => (((x >> 4) ^ (y >> 4)) & 1 ? [90 + i * 20, 130, 90] : [140, 130 + i * 15, 110])));

/** Answer every request for outside map data locally, so tests need no network and always see the same thing. */
export async function serveTiles(page: Page): Promise<{ requests: string[] }> {
  const requests: string[] = [];
  await page.route(OUTSIDE, (route) => {
    const url = route.request().url();
    requests.push(url);
    const sum = [...url].reduce((total, letter) => total + letter.charCodeAt(0), 0);
    return route.fulfill({
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
      body: url.includes('terrarium') ? heights : photos[sum % photos.length]!,
    });
  });
  return { requests };
}
