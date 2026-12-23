import { expect, test, type Page } from '@playwright/test';
import { open, settled, TIME } from './helpers';

test('one drag of the slider goes from the universe to the house and back', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const watch = () => {
      const id = window.universe!.navigator.pose.frame.id;
      if (id !== seen.at(-1)) seen.push(id);
      requestAnimationFrame(watch);
    };
    watch();
  });
  const box = (await page.locator('#zoom').boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 8, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width, y, { steps: 60 });
  await page.waitForFunction(() => window.universe!.navigator.logDistance < 0.01);
  await page.mouse.move(box.x, y, { steps: 60 });
  await page.mouse.up();
  await page.waitForFunction(() => window.universe!.navigator.logDistance > 26.9);

  const inward = ['universe', 'galaxy', 'system', 'planet'];
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([
    ...inward,
    ...inward.slice(0, -1).reverse(),
  ]);
  expect(errors).toEqual([]);
});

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
  await expect(page.getByRole('button')).toHaveText(['Copy link', 'the Rembrandt House', 'All credits']);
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

  await page.getByRole('link', { name: 'Vilnius' }).click();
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
