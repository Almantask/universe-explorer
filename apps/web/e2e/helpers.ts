import { expect, type Page } from '@playwright/test';
import { HOSTS, serveTiles } from './tiles';

/** A fixed moment, so that the sky is always the same: late morning in Amsterdam, with the Sun up in Vilnius too. */
export const TIME = '?time=2027-06-01T10:00Z';

/** Everything at the homestead that one can zoom into. */
export const THINGS = ['salt', 'sand', 'iron', 'rock', 'glass', 'concrete', 'leaf', 'grass', 'petal', 'hair', 'blood', 'white', 'barrel', 'fence', 'heap', 'panel', 'brain', 'heart', 'lung', 'kidney', 'apple'];

/** Opens the app and fails the test on any page or shader error. Returns the list to check at the end. */
export async function open(page: Page, place = '', { built = false } = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
    // It can stop the drawing, and then the test fails on something else first.
    console.log(`page error: ${error.stack}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error' || message.text().includes('THREE.')) errors.push(message.text());
  });
  // Anything not answered here or by the app itself would be an outside request the test does not know about.
  page.on('request', (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== 'localhost' && !KNOWN.has(hostname)) errors.push(`unexpected request to ${hostname}`);
  });
  await serveTiles(page, { built });
  await page.goto(`/${TIME}${place}`);
  await page.waitForFunction(() => window.universe && window.universe.renderer.layers.length > 0);
  expect(errors).toEqual([]);
  return errors;
}

const KNOWN = new Set([...HOSTS, 'tile.googleapis.com']);

/** Wait until everything this view needs has loaded. */
export async function settled(page: Page): Promise<void> {
  // Not waitForFunction: it takes the promise of an async check as a yes.
  const loading = await page.evaluate(async () => {
    const { isBusy, earth, stars, galaxies, world } = window.universe!;
    const end = performance.now() + 30_000;
    for (let quiet = 0; quiet < 10; quiet = isBusy() ? 0 : quiet + 1) {
      if (performance.now() > end) {
        const files = Object.entries({ earth, stars, galaxies }).flatMap(([name, layer]) => {
          const { waiting, running } = (layer as unknown as { queue: { waiting: Map<string, unknown>; running: Set<string> } }).queue;
          return running.size + waiting.size ? [`${name}: ${[...running].slice(0, 3).join(', ')} and ${waiting.size} waiting`] : [];
        });
        const parts = Object.entries({ earth, buildings: earth.buildings, stars, galaxies, things: world.garden! }).filter(([, { busy }]) => busy).map(([name]) => name);
        return `${parts.join(', ') || 'the planets'} (${files.join('; ') || 'no files'})`;
      }
      await new Promise(requestAnimationFrame);
    }
    return '';
  });
  expect(loading, 'still loading after 30 seconds').toBe('');
}

/** Where all links on the card lead to. */
export const linksOf = (page: Page) => page.locator('#card').getByRole('link').evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href));
