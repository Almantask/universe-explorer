import { expect, test, type Page } from '@playwright/test';
import { open, settled } from './helpers';

const bar = (page: Page) => page.getByRole('region', { name: 'Motion' });
const elapsed = (page: Page) => page.evaluate(() => window.universe!.garden.flow.time);
const WATER = '#at=barrel&look=0.4,1.1,2.2e-9';

test('water moves, says how much slower than in truth, explains it, and can be stopped', async ({ page }) => {
  await open(page, WATER);
  await settled(page);
  await expect(bar(page)).toBeVisible();
  const pace = page.getByRole('button', { name: 'About a trillion times slower' });
  const text = page.locator('#motion-text');
  // The view comes first.
  await expect(text).toBeHidden();
  await expect(pace).toHaveAttribute('aria-expanded', 'false');
  await pace.click();
  await expect(pace).toHaveAttribute('aria-expanded', 'true');
  await expect(text).toHaveText(/Water molecules never rest/);
  await pace.click();
  await expect(text).toBeHidden();

  // The molecule in the middle stays there, and others go by.
  const clip = { x: 200, y: 150, width: 300, height: 300 };
  const before = await elapsed(page);
  await expect.poll(() => elapsed(page)).toBeGreaterThan(before + 2);
  const moving = await page.screenshot({ clip });
  await expect.poll(async () => (await page.screenshot({ clip })).equals(moving)).toBe(false);

  await page.getByRole('button', { name: 'Stop the motion' }).click();
  await page.waitForTimeout(500);
  const [stopped, still] = [await elapsed(page), await page.screenshot({ clip })];
  await page.waitForTimeout(1000);
  expect(await elapsed(page)).toBe(stopped);
  expect((await page.screenshot({ clip })).equals(still)).toBe(true);

  await page.keyboard.press('m');
  await expect(page.getByRole('button', { name: 'Stop the motion' })).toBeVisible();
  await expect.poll(() => elapsed(page)).toBeGreaterThan(stopped);
});

test('nothing moves by itself for whoever asked for less motion, until they start it', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await open(page, WATER);
  await settled(page);
  const start = page.getByRole('button', { name: 'Let it move' });
  await expect(start).toBeVisible();
  expect(await elapsed(page)).toBe(0);
  await start.click();
  await expect.poll(() => elapsed(page)).toBeGreaterThan(0.2);
  await context.close();
});

test('whatever moves is explained, and all else costs nothing', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 320, height: 240 });
  await open(page, '#at=salt&look=0.4,1.1,1e-3');
  await settled(page);
  await expect(bar(page)).toBeHidden();
  const seen = await page.evaluate(async () => {
    const { world, navigator, garden } = window.universe!;
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    const paces: Record<string, string[]> = {};
    const unexplained: string[] = [];
    for (const thing of world.garden!.things) {
      navigator.focusOn(world.focusOnPlace({ kind: 'thing', thing, atom: null }));
      const told = (paces[thing.name] = [] as string[]);
      // All things have the same kind of atoms inside.
      for (let log = -0.2; log > (thing.name === 'salt' ? -18.5 : -8.5); log -= 0.3) {
        navigator.jumpTo(log);
        await frame();
        await frame();
        const shown = !document.querySelector<HTMLElement>('#motion')!.hidden;
        if (garden.moves !== shown) unexplained.push(`${thing.name} at ${log.toFixed(1)}`);
        const pace = document.querySelector('#motion-pace')!.textContent!;
        if (shown && !told.includes(pace)) told.push(pace);
      }
    }
    return { paces, unexplained };
  });
  expect(seen.unexplained).toEqual([]);
  expect(seen.paces).toMatchObject({
    salt: ['Ten trillion times slower', '10¹⁶ times slower', '10²³ times slower', '10²⁴ times slower'],
    blood: ['Real speed', 'Ten million times slower', 'A few trillion times slower'],
    white: ['Real speed', 'Many thousands of times slower', 'A few trillion times slower'],
    heap: ['Seventeen thousand times faster', 'Real speed', 'A thousand times slower', 'A few trillion times slower'],
    heart: ['Real speed', 'Ten times slower', 'A few trillion times slower'],
    panel: ['Four trillion times slower', 'Ten billion times slower', 'Ten trillion times slower'],
    barrel: ['Real speed', 'A thousand times slower', 'About a trillion times slower'],
  });
  for (const [name, paces] of Object.entries(seen.paces)) expect(paces.length, name).toBeGreaterThan(0);
});

test('a scanned heart beats, says that the scan is a still picture, and holds still when it is stopped', async ({ page }) => {
  await open(page, '#at=heart&look=0.4,1.1,2e-4');
  await settled(page);
  await page.getByRole('button', { name: 'Real speed' }).click();
  await expect(page.locator('#motion-text')).toHaveText(/The scan is a still picture/);
  const clip = { x: 300, y: 250, width: 250, height: 200 };
  const moving = await page.screenshot({ clip });
  await expect.poll(async () => (await page.screenshot({ clip })).equals(moving)).toBe(false);
  await page.getByRole('button', { name: 'Stop the motion' }).click();
  await page.waitForTimeout(500);
  const still = await page.screenshot({ clip });
  await page.waitForTimeout(700);
  expect((await page.screenshot({ clip })).equals(still)).toBe(true);
});

test('waves of electrons stand out one after the other, each with a name, and quarks race around the one in the middle', async ({ page }) => {
  await open(page, '#at=iron&look=0.4,1.1,1e-3');
  await settled(page);
  const to = (metres: number) => page.evaluate((log) => window.universe!.navigator.jumpTo(log), Math.log10(metres));
  const named = (name: RegExp) => page.locator('.label.part:not([hidden])').filter({ hasText: name });
  await to(2e-10);
  await expect(named(/^Wave like a ball, [23]s$/)).toBeVisible({ timeout: 20_000 });
  await expect(named(/^Wave like a dumbbell, [23]p$/)).toBeVisible({ timeout: 20_000 });

  await to(2e-15);
  const quarks = named(/ quark$/);
  await expect(quarks.first()).toBeVisible();
  // Two may bump into each other's names for a moment.
  await expect.poll(() => quarks.count()).toBeGreaterThan(1);
  const places = () => quarks.evaluateAll((all) => all.map((one) => (one as HTMLElement).style.translate).join());
  const before = await places();
  await expect.poll(places).not.toBe(before);

  // From close by, the one in the middle stays there.
  await to(3e-16);
  const middle = await page.evaluate(() => [window.innerWidth / 2, window.innerHeight / 2]);
  const nearest = () => quarks.evaluateAll((all, [x, y]) => Math.min(...all.map((one) => {
    const [left, top] = (one as HTMLElement).style.translate.split(' ').map(parseFloat) as [number, number];
    return Math.hypot(left - x!, top - y!);
  })), middle);
  await expect.poll(nearest).toBeLessThan(4);
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(400);
    expect(await nearest()).toBeLessThan(4);
  }
});
