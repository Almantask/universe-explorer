import { expect, test, type Page } from '@playwright/test';
import { open, settled } from './helpers';

const credits = (page: Page) => page.locator('#credits');

test('a city without files of its own has national photos and real buildings', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).hostname));
  const errors = await open(page, '#48.8606,2.3376,500', { built: true });
  await settled(page);
  expect(asked).toContain('data.geopf.fr');
  await expect(credits(page)).toContainText('IGN');
  await expect(credits(page)).toContainText('Overture');
  await expect(page.locator('#note')).toContainText('many buildings have a guessed height');
  await page.screenshot({ path: 'test-results/stations/paris.png' });
  // The stand-in has 20 blocks in every map tile, each 30 m high. Look for one on the screen.
  const found = await page.evaluate(() => {
    const { navigator, world, renderer } = window.universe!;
    for (let y = 150; y < 550; y += 8) {
      for (let x = 200; x < 1080; x += 8) {
        const focus = world.pick(navigator.pose, renderer.view, x, y);
        if (focus?.name === 'a building') return { x, y };
      }
    }
    return null;
  });
  expect(found).not.toBeNull();
  await page.mouse.click(found!.x, found!.y);
  await expect(page.locator('#card')).toContainText(/Height(29|30|31)(\.\d)? m/);
  await expect(page.locator('#card')).toContainText('Overture Maps');
  expect(errors).toEqual([]);
});

test('a town by the sea has sharp photos on both sides, even if their server has a bad moment', async ({ page }) => {
  const errors = await open(page);
  let works = false;
  let refused = 0;
  // These win over the answers all tests get.
  await page.route('**/www.geoportal.lt/**', (route) => {
    if (works) return route.fallback();
    refused++;
    return route.fulfill({ status: 520, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.evaluate(() => (location.hash = '#55.918,21.058,900'));
  await expect.poll(() => page.evaluate(() => window.universe!.navigator.pose && window.universe!.earth.terrain.visible)).toBe(true);
  await settled(page);
  // West of the centre, by the beach, and east of it.
  const photos = () => page.evaluate(() => [21.049, 21.058, 21.066].map((longitude) => window.universe!.earth.terrain.pictureAt({ latitude: 55.918, longitude })));
  expect(refused).toBeGreaterThan(0);
  expect(await photos()).toEqual(['eox', 'eox', 'eox']);
  works = true;
  // Nobody moves, and yet they arrive.
  await expect.poll(photos, { timeout: 40_000 }).toEqual(['geoportal', 'geoportal', 'geoportal']);
  await settled(page);
  await expect(credits(page)).toContainText('geoportal.lt');
  await page.screenshot({ path: 'test-results/stations/palanga.png' });
  expect(errors.filter((error) => !error.includes('520'))).toEqual([]);
});

test('the planets of another star go round it', async ({ page }) => {
  const errors = await open(page);
  const box = page.getByRole('combobox', { name: 'Search' });
  await box.fill('trappist-1 e');
  await expect(page.getByRole('option').first()).toHaveText(/^TRAPPIST-1 e/, { timeout: 20_000 });
  await page.keyboard.press('Enter');
  await expect(page.locator('#focus-name')).toHaveText('TRAPPIST-1 e');
  await settled(page);
  await page.locator('#focus-name').click();
  await expect(page.locator('#card-title')).toHaveText('TRAPPIST-1 e');
  await expect(page.locator('#card').getByRole('link', { name: 'NASA Exoplanet Archive' })).toBeVisible();
  await page.screenshot({ path: 'test-results/stations/trappist.png' });
  expect(errors).toEqual([]);
});

for (const { name, at, from, to, between = 5000, away } of [
  // Heights from the maps of the ground themselves, in metres.
  { name: 'Mars', at: 'mars', from: -9000, to: 22_000, away: 8e6 },
  { name: 'the Moon', at: 'moon', from: -10_000, to: 11_000, away: 8e6 },
  { name: 'Mercury', at: 'mercury', from: -5400, to: 4500, away: 6e6 },
  { name: 'Venus', at: 'venus', from: -3700, to: 10_800, away: 1.5e7 },
  { name: 'Phobos', at: 'phobos', from: -2920, to: 2940, between: 3000, away: 3e4 },
  { name: 'Ceres', at: 'ceres', from: -28_000, to: 17_100, away: 1.2e6 },
  { name: 'Vesta', at: 'vesta', from: -50_800, to: 30_300, away: 7e5 },
  { name: 'Pluto', at: 'pluto', from: -4100, to: 6300, between: 3000, away: 3e6 },
  { name: 'Charon', at: 'charon', from: -14_100, to: 6900, away: 1.5e6 },
  { name: 'Bennu', at: 'bennu', from: -31, to: 46, between: 40, away: 800 },
]) {
  test(`${name} has ground with measured heights`, async ({ page }) => {
    const errors = await open(page, `#at=${at}&look=0.5,0.3,${away}`);
    await settled(page);
    const { heights, lit } = await page.evaluate((id) => {
      const { world, navigator, renderer, draw } = window.universe!;
      const body = world.bodies.find(({ frame }) => frame.id === id)!;
      const found: number[] = [];
      for (let i = 0; i < 400; i++) {
        const z = 1 - (2 * i + 1) / 400;
        const turn = i * 2.4;
        const out = body.frame.originInParent.clone().set(Math.cos(turn) * Math.sqrt(1 - z * z), Math.sin(turn) * Math.sqrt(1 - z * z), z);
        found.push(body.relief!.at(out));
      }
      draw(navigator.pose);
      const gl = renderer.gl.getContext();
      const pixel = new Uint8Array(4 * 100 * 100);
      gl.readPixels(gl.drawingBufferWidth / 2 - 50, gl.drawingBufferHeight / 2 - 50, 100, 100, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return { heights: found, lit: pixel.filter((value, n) => n % 4 === 0 && value > 20).length };
    }, at);
    expect(Math.min(...heights)).toBeGreaterThan(from);
    expect(Math.max(...heights)).toBeLessThan(to);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(between);
    expect(lit).toBeGreaterThan(5000);
    await page.screenshot({ path: `test-results/stations/relief-${at}.png` });
    expect(errors).toEqual([]);
  });
}
