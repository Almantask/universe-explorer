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
      for (let log = -2.5; log > (thing.name === 'salt' ? -18.5 : -8.5); log -= 0.3) {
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
    salt: ['Ten trillion times slower', 'Chances, not paths', '10²³ times slower', '10²⁴ times slower'],
    blood: ['Real speed', 'Ten million times slower', 'A few trillion times slower'],
    white: ['Real speed', 'Many thousands of times slower', 'A few trillion times slower'],
    heap: ['Real speed', 'A thousand times slower', 'A few trillion times slower'],
    barrel: ['Real speed', 'A thousand times slower', 'About a trillion times slower'],
  });
  for (const [name, paces] of Object.entries(seen.paces)) expect(paces.length, name).toBeGreaterThan(0);
});
