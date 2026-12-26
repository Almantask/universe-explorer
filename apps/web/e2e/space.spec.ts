import { expect, test, type Page } from '@playwright/test';
import { open, settled } from './helpers';

const bar = (page: Page) => page.getByRole('region', { name: 'Motion' });
const moment = (page: Page) => page.evaluate(() => window.universe!.clock.date.getTime());
const HOUR = 3_600_000;

test('the planets stand still at a moment that somebody chose, and run from there once started', async ({ page }) => {
  await open(page, '#at=jupiter&look=0.4,0.3,5e8');
  await settled(page);
  const chosen = await moment(page);
  expect(new Date(chosen).toISOString()).toBe('2027-06-01T10:00:00.000Z');
  const start = page.getByRole('button', { name: 'Let it move' });
  await expect(start).toBeVisible();
  const clip = { x: 300, y: 150, width: 400, height: 350 };
  const still = await page.screenshot({ clip });
  await page.waitForTimeout(1000);
  expect(await moment(page)).toBe(chosen);
  expect((await page.screenshot({ clip })).equals(still)).toBe(true);

  await start.click();
  await expect.poll(() => moment(page)).toBeGreaterThan(chosen + HOUR / 2);
  expect((await page.screenshot({ clip })).equals(still)).toBe(false);
  await page.getByRole('button', { name: '15 minutes a second' }).click();
  await expect(page.locator('#motion-text')).toHaveText(/^Jupiter turns faster than any other planet/);

  // The date at the top goes along, and choosing one ends it.
  await page.keyboard.press('m');
  await expect(start).toBeVisible();
  await page.waitForTimeout(400);
  const stopped = await moment(page);
  await page.waitForTimeout(700);
  expect(await moment(page)).toBe(stopped);
});

test('without a chosen moment everything moves by itself, and near the ground it is now again', async ({ page }) => {
  // What opens without any date shows the present.
  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  await open(page, '#at=earth:54.68,25.28,0,,Vilnius&look=0.4,0.8,4e7');
  await page.evaluate(() => {
    const { clock } = window.universe!;
    clock.date = new Date('2027-06-01T10:00Z');
    clock.chosen = false;
  });
  await settled(page);
  const before = Date.UTC(2027, 5, 1, 10);
  await expect(page.getByRole('button', { name: 'Stop the motion' })).toBeVisible();
  await expect.poll(() => moment(page), { timeout: 20_000 }).toBeGreaterThan(before + 2 * HOUR);

  // A mouse button that is held stops it all.
  await page.mouse.move(640, 300);
  await page.mouse.down();
  await page.waitForTimeout(600);
  const held = await moment(page);
  await page.waitForTimeout(700);
  expect(await moment(page)).toBe(held);
  await page.mouse.up();
  await expect.poll(() => moment(page)).toBeGreaterThan(held);

  await page.evaluate(() => window.universe!.navigator.zoomTo(5));
  await expect.poll(() => moment(page)).toBe(before);
  await expect(bar(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test('whoever asked for less motion starts it themselves', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await open(page, '#at=sun&look=0.4,0.3,4e9');
  await settled(page);
  await page.evaluate(() => (window.universe!.clock.chosen = false));
  const start = page.getByRole('button', { name: 'Let it move' });
  await expect(start).toBeVisible();
  const clip = { x: 400, y: 200, width: 300, height: 300 };
  const still = await page.screenshot({ clip });
  await page.waitForTimeout(800);
  expect((await page.screenshot({ clip })).equals(still)).toBe(true);
  await start.click();
  await expect.poll(async () => (await page.screenshot({ clip })).equals(still)).toBe(false);
  // The Sun boils without the date going on.
  expect(new Date(await moment(page)).toISOString()).toBe('2027-06-01T10:00:00.000Z');
  await context.close();
});

test('everything in space that moves is explained in both languages', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 360 });
  await open(page, '#at=sun&look=0.4,0.3,4e9');
  await settled(page);
  const places: [string, string][] = [
    ['sun&look=0.4,0.3,4e9', 'The Sun boils'],
    ['saturn&look=0.4,0.3,6e8', 'Saturn turns'],
    ['earth&look=0.4,0.3,1.2e9', 'The Moon goes round'],
    ['earth&look=0.4,0.9,9e11', 'All planets go round'],
    ['milkyway&look=0.4,0.9,1.5e21', 'The Milky Way turns'],
  ];
  for (const [place, text] of places) {
    await page.evaluate((hash) => (location.hash = hash), `at=${place}`);
    await expect(page.locator('#motion-text'), place).toHaveText(new RegExp(`^${text}`), { timeout: 15_000 });
    await expect(bar(page)).toBeVisible();
  }
  const english = await page.locator('#motion-text').textContent();
  await page.getByRole('button', { name: 'lietuviškai' }).click();
  await expect(page.locator('#motion-text')).toHaveText(/^Paukščių Takas sukasi/);
  expect(await page.locator('#motion-text').textContent()).not.toBe(english);
});
