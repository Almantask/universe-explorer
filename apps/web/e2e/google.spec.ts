import { expect, test, type Page } from '@playwright/test';
import { KEY, serveGoogle, TOWER } from './googleTiles';
import { open, settled } from './helpers';

const HERE = `#at=earth:${TOWER.latitude},${TOWER.longitude},1.5,,The%20Dam&look=0.6,0.45,400`;

async function enterKey(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Google 3D' }).click();
  await page.getByLabel('Your key').fill(KEY);
  await page.getByRole('button', { name: 'Use it' }).click();
}

const replaced = (page: Page) => page.evaluate(() => window.universe!.earth.replaced);

test('nothing is asked of Google until somebody enters a key', async ({ page }) => {
  const { requests } = await serveGoogle(page);
  await open(page, HERE);
  await settled(page);
  // The Earth is in view, so this is where they would be wanted.
  expect(await page.evaluate(() => window.universe!.earth.terrain.visible)).toBe(true);
  expect(requests).toEqual([]);
  expect(await replaced(page)).toBe(false);
});

test('with a key, the tiles of Google take the place of our ground, at the right height and with credit', async ({ page }) => {
  const { requests } = await serveGoogle(page);
  const errors = await open(page, HERE);
  await enterKey(page);
  await expect(page.locator('#google-status')).toHaveText(/^On\./);
  await page.keyboard.press('Escape');
  await expect.poll(() => replaced(page)).toBe(true);
  await settled(page);

  // One visit is one root request. Everything after it carries the session.
  expect(requests.filter(({ pathname }) => pathname.endsWith('root.json'))).toHaveLength(1);
  expect(requests.map(({ searchParams }) => searchParams.get('key'))).toEqual(requests.map(() => KEY));
  expect(requests.slice(1).map(({ searchParams }) => searchParams.get('session'))).toEqual(requests.slice(1).map(() => 'SESSION'));

  await expect(page.locator('#credits')).toContainText('Google Maps (Map data: Google; Made-up Maps)');
  await expect(page.locator('#credits')).not.toContainText('Beeldmateriaal');
  await expect(page.locator('#note')).toContainText('Photos by Google');
  // The foot of the tower stands at sea level in our frame too, though Google counts from 43 m lower.
  const foot = await page.evaluate(({ latitude, longitude }) => {
    const { earth, navigator, tree } = window.universe!;
    const group = earth.standIn!.group;
    const planet = tree.get('planet');
    const box = { low: Infinity, high: -Infinity };
    const up = earth.below(tree.transformPoint(navigator.pose.frame, planet, navigator.pose.position)).up;
    const sea = earth.spotFrom({ latitude, longitude, height: 0, facing: null }).position;
    group.traverse((object) => {
      const { geometry } = object as unknown as { geometry?: { attributes: { position: { count: number } } } };
      if (!geometry) return;
      for (let i = 0; i < geometry.attributes.position.count; i++) {
        const point = sea.clone().fromBufferAttribute(geometry.attributes.position as never, i);
        // Into the axes of the group, then to where the group stands on the planet.
        point.applyMatrix4(object.matrixWorld).applyMatrix4(group.matrixWorld.clone().invert()).add(group.position);
        const height = point.sub(sea).dot(up);
        box.low = Math.min(box.low, height);
        box.high = Math.max(box.high, height);
      }
    });
    return box;
  }, TOWER);
  expect(foot.low).toBeCloseTo(-1, 0);
  expect(foot.high).toBeGreaterThan(TOWER.height - 0.5);
  expect(foot.high).toBeLessThan(TOWER.height + 0.5);
  await page.screenshot({ path: 'test-results/stations/google.png' });
  // Its name has to stay beside its pictures, also where the other explanations wait to be asked for.
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator('#credits')).toBeVisible();
  await expect(page.locator('#note')).toBeHidden();
  await page.setViewportSize({ width, height });

  // The key never gets into a link, and is remembered for the next visit until it is forgotten.
  await page.keyboard.press('l');
  expect(page.url()).not.toContain(KEY);
  await page.getByRole('button', { name: 'Google 3D' }).click();
  await page.getByRole('button', { name: 'Forget it' }).click();
  await expect.poll(() => replaced(page)).toBe(false);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(KEY);
  expect(errors.filter((text) => !text.includes('tile.googleapis.com'))).toEqual([]);
});

test('if Google refuses, the page says why and shows our own ground', async ({ page }) => {
  await serveGoogle(page, { status: 403 });
  await open(page, HERE);
  await enterKey(page);
  await expect(page.locator('#google-status')).toContainText('European Economic Area');
  await expect(page.locator('#google-status')).toContainText('Our own ground and buildings are shown instead.');
  await page.keyboard.press('Escape');
  await settled(page);
  expect(await replaced(page)).toBe(false);
  await expect(page.locator('#credits')).toContainText('Beeldmateriaal');
});
