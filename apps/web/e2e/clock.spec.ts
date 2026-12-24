import { expect, test, type Page } from '@playwright/test';
import { open, settled } from './helpers';

const now = (page: Page) => page.evaluate(() => window.universe!.clock.date.getTime());
/** Where the Moon is around the Earth, and how the Earth has turned. */
const sky = (page: Page) =>
  page.evaluate(() => {
    const { world, tree } = window.universe!;
    const at = (name: string) => {
      const { frame } = world.bodies.find((body) => body.name === name)!;
      return tree.transformPoint(frame, tree.get('system'), frame.originInParent.clone().set(0, 0, 0));
    };
    const [earth, moon, mars] = [at('Earth'), at('Moon'), at('Mars')];
    return { moon: moon.sub(earth).toArray(), mars: mars.toArray(), turn: tree.get('planet').orientationInParent.toArray() };
  });
const apart = (a: number[], b: number[]) => Math.hypot(...a.map((value, i) => value - b[i]!));

test('time stands still, runs at a chosen speed either way, and stops again', async ({ page }) => {
  const errors = await open(page);
  const start = await now(page);
  expect(new Date(start).toISOString()).toBe('2027-06-01T10:00:00.000Z');
  const speed = page.locator('#time-speed');
  await expect(speed).toHaveText('Paused');
  await page.getByRole('button', { name: 'Let time run' }).click();
  await expect(speed).not.toHaveText('Paused');
  const first = await speed.textContent();
  await expect.poll(() => now(page)).toBeGreaterThan(start);
  await page.getByRole('button', { name: 'Faster' }).click();
  await expect(speed).not.toHaveText(first!);
  for (let i = 0; i < 12 && !(await speed.textContent())!.includes('backwards'); i++) await page.getByRole('button', { name: 'Slower, then backwards' }).click();
  await expect(speed).toContainText('backwards');
  const turned = await now(page);
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Slower, then backwards' }).click();
  await expect.poll(() => now(page)).toBeLessThan(turned);
  await page.locator('#view').focus();
  await page.keyboard.press('KeyT');
  await expect(speed).toHaveText('Paused');
  const stopped = await now(page);
  await page.waitForTimeout(300);
  expect(await now(page)).toBe(stopped);
  expect(errors).toEqual([]);
});

test('another date moves the planets, and a link remembers it', async ({ page, context }) => {
  const errors = await open(page, '#at=mars&look=0.5,0.3,2e7');
  await settled(page);
  const before = await sky(page);
  await page.getByLabel('Moment shown').fill('2030-01-05T18:30');
  await page.getByLabel('Moment shown').press('Tab');
  // Two and a half years: Mars is elsewhere, and the view has gone with it.
  await expect.poll(async () => apart((await sky(page)).mars, before.mars)).toBeGreaterThan(0.5);
  const after = await sky(page);
  expect(apart(after.moon, before.moon)).toBeGreaterThan(1e-4);
  expect(apart(after.turn, before.turn)).toBeGreaterThan(0.01);
  await expect(page.locator('#distance')).toHaveText('20,000 km');
  await expect(page.locator('#focus-name')).toHaveText('Mars');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect.poll(() => page.url()).toContain('?time=2030-01-05T');

  const url = new URL(page.url());
  await page.goto(`/${url.search}${url.hash}`);
  await page.waitForFunction(() => window.universe);
  expect(apart((await sky(page)).mars, after.mars)).toBeLessThan(1e-6);
  await page.getByRole('button', { name: 'Now' }).click();
  expect(Math.abs((await now(page)) - Date.now())).toBeLessThan(5000);
  expect(errors).toEqual([]);
});
