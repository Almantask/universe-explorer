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
  await page.getByRole('button', { name: 'Time, day and night' }).click();
  await page.getByLabel('How fast').selectOption('1 day a second');
  await expect(speed).not.toHaveText(first!);
  await page.getByRole('button', { name: 'Backwards' }).click();
  await expect(speed).toHaveText('1 day a second, backwards');
  await expect(page.getByRole('button', { name: 'Backwards' })).toHaveAttribute('aria-pressed', 'true');
  const turned = await now(page);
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
  await page.getByRole('button', { name: 'Time, day and night' }).click();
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
  // From elsewhere, so that the page starts anew.
  await page.goto('about:blank');
  await page.goto(`/${url.search}${url.hash}`);
  await page.waitForFunction(() => window.universe);
  expect(apart((await sky(page)).mars, after.mars)).toBeLessThan(1e-6);
  await page.getByRole('button', { name: 'Time, day and night' }).click();
  await page.getByRole('button', { name: 'Now' }).click();
  expect(Math.abs((await now(page)) - Date.now())).toBeLessThan(5000);
  expect(errors).toEqual([]);
});

test('the hour can be dragged from day into night, by the clocks of the place', async ({ page }) => {
  const errors = await open(page, '#at=earth:54.6826,25.2875,110,,Vilnius&look=0.75,0.07,420');
  await settled(page);
  const light = () => page.evaluate(() => window.universe!.world.lightAt(window.universe!.navigator.pose).veil);
  // It is noon in Greenwich, less two hours, so one o'clock in Lithuania in summer.
  const chip = page.getByRole('button', { name: 'Time, day and night' });
  await expect(chip).toContainText('13:00');
  await expect(chip).toHaveAttribute('data-sky', 'day');
  await expect.poll(light).toBeGreaterThan(0.9);
  await chip.click();
  await expect(page.locator('#time-where')).toContainText('Eastern European Summer Time');
  await expect(page.locator('#time-sun')).toHaveText(/^Day · the Sun is \d\d° above the horizon$/);

  // The hour of the day, with the arrow keys too.
  const hour = page.getByRole('slider', { name: 'Time of day' });
  await hour.fill('30');
  await expect(chip).toContainText('00:30');
  await expect(chip).toHaveAttribute('data-sky', 'dusk');
  await expect(hour).toHaveAttribute('aria-valuetext', '00:30, Twilight, almost dark');
  await expect.poll(light).toBeLessThan(0.1);
  await hour.focus();
  await page.keyboard.press('ArrowRight');
  await expect(chip).toContainText('00:31');

  // Straight to sunset, and to the next day at the same time.
  await page.getByRole('button', { name: /^Sunset 21:4\d$/ }).click();
  await expect(chip).toContainText('21:4');
  await expect(page.locator('#time-sun')).toContainText('Golden light');
  await page.getByRole('button', { name: 'A day later' }).click();
  await expect(chip).toContainText('2 June 2027');
  await page.screenshot({ path: 'test-results/stations/sunset.png' });

  // It can stay day all the time.
  await page.getByRole('button', { name: 'Always night' }).click();
  await expect.poll(light).toBeLessThan(0.1);
  await page.getByRole('button', { name: 'Always day' }).click();
  await expect.poll(light).toBeGreaterThan(0.9);
  await expect(page.locator('#note')).toContainText('always day');
  await page.keyboard.press('Escape');
  await expect(page.locator('#time-panel')).toBeHidden();
  await expect(chip).toBeFocused();
  expect(errors).toEqual([]);
});
