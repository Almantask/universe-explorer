import { expect, test, type Page } from '@playwright/test';
import { open, settled, TIME } from './helpers';

const INWARD = ['universe', 'galaxy', 'system', 'planet'];
for (const { what, near, end, frames } of [
  // A house ends a metre from its door, as nobody has measured what it is made of.
  { what: 'the house', near: null, end: 0, frames: INWARD },
  { what: 'one quark', near: 'salt', end: -17.7, frames: [...INWARD, 'garden', 'salt', 'salt-grain', 'salt-atoms', 'atom', 'nucleus', 'smallest'] },
]) {
  test(`one drag of the slider goes from the universe to ${what} and back`, async ({ page }) => {
    const errors = await open(page);
    await page.evaluate((name) => {
      const { navigator, world } = window.universe!;
      if (name) navigator.focusOn(world.focusOnThing(world.garden!.things.find((thing) => thing.name === name)!));
      navigator.jumpTo(26);
      const seen: string[] = [];
      Object.assign(window, { seen });
      const watch = () => {
        const { id } = navigator.pose.frame;
        if (id !== seen.at(-1)) seen.push(id);
        requestAnimationFrame(watch);
      };
      watch();
    }, near);
    const box = (await page.locator('#zoom').boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 8, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width, y, { steps: 60 });
    await page.waitForFunction((log) => window.universe!.navigator.logDistance < log + 0.01, end);
    await page.mouse.move(box.x, y, { steps: 60 });
    await page.mouse.up();
    await page.waitForFunction(() => window.universe!.navigator.logDistance > 26.9);

    expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([...frames, ...frames.slice(0, -1).reverse()]);
    expect(errors).toEqual([]);
  });
}

const state = (page: Page) =>
  page.evaluate(() => {
    const { navigator, world } = window.universe!;
    const { pose, mode, focus, logDistance } = navigator;
    const forward = pose.orientation.toArray();
    return { mode, log: logDistance, focus: focus.name, forward, clearance: world.clearance(pose), frame: pose.frame.id };
  });

test('wheel, keys and drag all move the view', async ({ page }) => {
  await open(page);
  const start = await state(page);
  await page.mouse.move(640, 200);
  await page.mouse.wheel(0, -500);
  await expect.poll(async () => (await state(page)).log).toBeLessThan(start.log - 1);

  const beforeKey = await state(page);
  await page.locator('#view').focus();
  await page.keyboard.press('+');
  await expect.poll(async () => (await state(page)).log).toBeLessThan(beforeKey.log);

  const beforeDrag = await state(page);
  await page.mouse.down();
  await page.mouse.move(500, 260, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).forward).not.toEqual(beforeDrag.forward);
  expect((await state(page)).mode).toBe('orbit');
});

test('fly off, land, walk, pick a new focus and go home', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => window.universe!.navigator.jumpTo(2));
  await settled(page);

  await page.keyboard.down('KeyE');
  await expect.poll(async () => (await state(page)).clearance).toBeGreaterThan(150);
  await page.keyboard.up('KeyE');
  expect((await state(page)).mode).toBe('fly');
  await expect(page.locator('#hint')).toContainText('W A S D to move');

  await page.keyboard.down('KeyQ');
  await expect.poll(async () => (await state(page)).mode, { timeout: 25_000 }).toBe('walk');
  await page.keyboard.up('KeyQ');
  await expect(page.locator('#hint')).toContainText('Walking');
  await page.screenshot({ path: 'test-results/stations/walking.png' });

  // Click the planet marker itself, wherever it is on screen.
  await page.evaluate(() => window.universe!.navigator.jumpTo(12.6));
  const box = (await page.locator('.label.object', { hasText: 'Jupiter' }).boundingBox())!;
  await page.mouse.dblclick(box.x - 10, box.y + 30);
  await expect(page.locator('#focus-name')).toHaveText('Jupiter');
  await page.evaluate(() => window.universe!.navigator.zoomTo(8.6));
  await expect.poll(async () => (await state(page)).frame).toBe('jupiter');
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'test-results/stations/jupiter.png' });

  await page.keyboard.press('KeyH');
  await expect.poll(async () => (await state(page)).log).toBeCloseTo(25.1, 2);
  await expect(page.locator('#focus-name')).toHaveText('the Rembrandt House');
  expect(errors).toEqual([]);
});

test('the removed controls are gone and the slider announces a readable distance', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('button')).toHaveText(['EN LT', 'Universe', 'Earth', 'Molecules', 'History', '', '', /^\s*\d\d:\d\d .* 2027\s*$/, 'the Rembrandt House', 'Ship 1st person', 'All credits', 'Google 3D', 'Facts']);
  await expect(page.locator('details')).toHaveCount(0);
  await expect(page.getByRole('slider', { name: 'Zoom' })).toHaveAttribute('aria-valuetext', /light-years from the Rembrandt House/);
});

test('an address opens any place, and changing it moves there', async ({ page }) => {
  const errors = await open(page, '#52.36925,4.9009,50');
  await settled(page);
  const there = await page.evaluate(() => {
    const { navigator, world } = window.universe!;
    return { log: navigator.logDistance, height: world.heightOverEarth(navigator.pose), clear: world.clearance(navigator.pose) };
  });
  expect(10 ** there.log).toBeCloseTo(50, 1);
  expect(there.height).toBeGreaterThan(1);
  expect(there.height).toBeLessThan(50);
  expect(there.clear).toBeGreaterThan(0.3);

  await page.evaluate(() => (location.hash = '#vilnius'));
  await expect(page.locator('#focus-name')).toHaveText('the House of Signatories');
  await expect.poll(async () => 10 ** (await state(page)).log).toBeCloseTo(120, 0);
  await settled(page);
  await page.goto(`/${TIME}#amsterdam`);
  await expect(page.locator('#focus-name')).toHaveText('the Rembrandt House');
  expect(errors).toEqual([]);
});

test('double-clicking a building in the street focuses on it', async ({ page }) => {
  const errors = await open(page, '#amsterdam');
  await page.evaluate(() => window.universe!.navigator.jumpTo(1.2));
  await settled(page);
  await page.mouse.dblclick(640, 300);
  await expect(page.locator('#focus-name')).toHaveText('a building');
  expect(errors).toEqual([]);
});
