import { expect, test, type Page } from '@playwright/test';
import { open, settled } from './helpers';

/** Counts the megabytes of star files the page fetches from now on. */
function watchStars(page: Page): () => number {
  let bytes = 0;
  page.on('requestfinished', async (request) => {
    if (/\/stars(-more)?\//.test(request.url())) bytes += (await request.sizes()).responseBodySize;
  });
  return () => bytes / 1e6;
}

test('the stars are out at night, and nothing is wasted on them by day', async ({ page }) => {
  const starMegabytes = watchStars(page);
  const errors = await open(page, '#52.36925,4.9009,30');
  await settled(page);
  // Only the lists of what there is.
  expect(starMegabytes()).toBeGreaterThan(0.01);
  expect(starMegabytes()).toBeLessThan(0.2);
  await expect(page.locator('#hint')).toContainText('N for night');
  await expect(page.locator('.label.star:visible')).toHaveCount(0);

  await page.locator('#view').focus();
  await page.keyboard.press('KeyN');
  await page.evaluate(() => {
    // Straight up, clear of the roofs.
    const { navigator } = window.universe!;
    Object.assign(navigator.movement, { up: 1 });
    navigator.update(0.05);
    navigator.movement.up = 0;
    navigator.turnBy(0, 2);
  });
  // Off the ground nothing loads until the view asks for it, so wait for that first.
  await expect.poll(starMegabytes).toBeGreaterThan(1);
  await settled(page);
  await expect(page.locator('#hint')).toContainText('N for the light as it is then');
  expect(await page.locator('.label.figure:visible').count()).toBeGreaterThan(3);
  expect(await page.evaluate(() => window.universe!.stars.drawnCount)).toBeGreaterThan(50_000);
  expect(starMegabytes()).toBeLessThan(15);
  await page.screenshot({ path: 'test-results/stations/night.png' });

  await page.keyboard.press('KeyC');
  await expect(page.locator('.label.figure:visible')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('double-clicking a star goes to it, and it has a name', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => window.universe!.navigator.jumpTo(13));
  await settled(page);
  const label = page.locator('.label.star:visible').first();
  const name = (await label.textContent())!;
  // The label starts at the star and is moved aside by its style.
  const [x, y] = await label.evaluate((element) => (element as HTMLElement).style.translate.split(' ').map(parseFloat));
  await page.mouse.dblclick(x!, y!);
  await expect(page.locator('#focus-name')).toHaveText(name);
  await page.evaluate(() => window.universe!.navigator.zoomTo(11));
  await expect(page.locator('#place')).toHaveText(name);
  await settled(page);
  await page.screenshot({ path: 'test-results/stations/star.png' });
  expect(errors).toEqual([]);
});

for (const [what, count] of [['planet', 7], ['moon', 15], ['dwarf planet', 2], ['asteroid', 2]] as const) {
  test(`every ${what} has its own picture`, async ({ page }) => {
    const errors = await open(page);
    const names = await page.evaluate((kind) => window.universe!.world.bodies.filter((body) => body.planet?.kind === kind).map((body) => body.name), what);
    expect(names).toHaveLength(count);
    for (const name of names) {
      await page.evaluate((wanted) => {
        const { navigator, world } = window.universe!;
        const body = world.bodies.find(({ name }) => name === wanted)!;
        navigator.focusOn(world.focusOnBody(body));
        navigator.jumpTo(Math.log10(body.radiusMetres * 4));
      }, name);
      await settled(page);
      // A grid of points over the middle of the disc: a picture has many colours, a plain ball a few.
      const colours = await page.evaluate(() => {
        const { renderer, navigator, draw } = window.universe!;
        draw(navigator.pose);
        const gl = renderer.gl.getContext();
        const size = 160;
        const pixels = new Uint8Array(size * size * 4);
        gl.readPixels((gl.drawingBufferWidth - size) / 2, (gl.drawingBufferHeight - size) / 2, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const seen = new Set<number>();
        for (let i = 0; i < pixels.length; i += 4) seen.add((pixels[i]! >> 2) * 65536 + (pixels[i + 1]! >> 2) * 256 + (pixels[i + 2]! >> 2));
        return seen.size;
      });
      expect(colours, name).toBeGreaterThan(8);
    }
    expect(errors).toEqual([]);
  });
}
