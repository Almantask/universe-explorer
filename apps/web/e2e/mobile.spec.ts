import { devices, expect, test, type CDPSession, type Page } from '@playwright/test';
import { open, settled } from './helpers';

const { defaultBrowserType: _, ...phone } = devices['Pixel 7'];
test.use(phone);

const SIZES = { small: { width: 320, height: 568 }, tall: { width: 412, height: 839 }, sideways: { width: 863, height: 360 } };
const DAM = '#at=earth:52.37307,4.89258,1.5,,The%20Dam&look=0.6,0.45,400';

/** Puts fingers on the screen, one path for each, and moves them there in a few steps. */
async function touch(page: Page, paths: { from: [number, number]; to: [number, number] }[], hold = 0): Promise<void> {
  const session: CDPSession = await page.context().newCDPSession(page);
  const points = (share: number) => paths.map(({ from, to }, id) => ({ id, x: from[0] + (to[0] - from[0]) * share, y: from[1] + (to[1] - from[1]) * share }));
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) });
  for (let i = 1; i <= 8; i++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(i / 8) });
  await page.waitForTimeout(hold);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const middle = async (page: Page, id: string): Promise<[number, number]> => {
  const { x, y, width, height } = (await page.locator(id).boundingBox())!;
  return [x + width / 2, y + height / 2];
};
const pose = (page: Page) =>
  page.evaluate(() => {
    const { navigator, tree } = window.universe!;
    const at = tree.transformPoint(navigator.pose.frame, tree.get('planet'), navigator.pose.position);
    return { at: at.toArray() as [number, number, number], log: navigator.logDistance, mode: navigator.mode, turn: navigator.pose.orientation.toArray(), focus: navigator.focus.name };
  });
const apart = (a: number[], b: number[]) => Math.hypot(...a.map((value, i) => value - b[i]!));

for (const [name, viewport] of Object.entries(SIZES)) {
  test(`everything fits on a ${name} phone, large enough for a finger`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, DAM);
    await settled(page);
    await page.screenshot({ path: `test-results/stations/phone-${name}.png` });
    const layout = () =>
      page.evaluate(() => {
        const shown = [...document.querySelectorAll<HTMLElement>('#top, footer, #stick, #lift, #copy-link, #tools > p:first-child, #bar')].filter((part) => part.checkVisibility());
        const boxes = shown.map((part) => ({ name: part.id || part.tagName, box: part.getBoundingClientRect() }));
        const overlaps = boxes.flatMap(({ name, box: a }, i) => boxes.slice(i + 1).flatMap(({ name: other, box: b }) => (a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1 ? [`${name} and ${other}`] : [])));
        const outside = boxes.flatMap(({ name, box }) => (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight ? [name] : []));
        // Words in a sentence that can be tapped are allowed to be smaller.
        const small = [...document.querySelectorAll<HTMLElement>('button, input, nav a')]
          .filter((control) => control.checkVisibility() && !control.closest('footer, #readout'))
          .flatMap((control) => (control.getBoundingClientRect().height < 43.5 || control.getBoundingClientRect().width < 43.5 ? [control.id || control.textContent] : []));
        return { overlaps, outside, small, scrolls: document.documentElement.scrollWidth > innerWidth };
      });
    const fits = { overlaps: [], outside: [], small: [], scrolls: false };
    expect(await layout()).toEqual(fits);

    // Lithuanian words are longer.
    await page.getByRole('button', { name: 'lietuviškai' }).tap();
    await expect(page.locator('#copy-link')).toHaveText('Kopijuoti nuorodą');
    await page.screenshot({ path: `test-results/stations/phone-${name}-lt.png` });
    expect(await layout()).toEqual(fits);
    await page.getByRole('button', { name: 'in English' }).tap();
    await expect(page.locator('#copy-link')).toHaveText('Copy link');

    // The menu may cover other things, but has to be reachable to its end.
    await expect(page.getByRole('button', { name: 'Constellations' })).toBeHidden();
    await page.getByRole('button', { name: 'Places, time and switches' }).tap();
    await page.getByRole('button', { name: 'Constellations' }).tap();
    await page.screenshot({ path: `test-results/stations/phone-${name}-menu.png` });
    expect((await layout()).small).toEqual([]);
    expect(await page.evaluate(() => window.universe!.stars.showFigures)).toBe(false);
    // Beside the menu, or else below it.
    const menu = (await page.locator('#top').boundingBox())!;
    const [x, y] = [viewport.width * 0.6, viewport.height * 0.55];
    await page.touchscreen.tap(x, x < menu.x + menu.width ? Math.max(y, menu.y + menu.height + 10) : y);
    await expect(page.getByRole('button', { name: 'Constellations' })).toBeHidden();
  });
}

test('one finger turns the view and two zoom it', async ({ page }) => {
  await open(page, DAM);
  await settled(page);
  const before = await pose(page);
  await touch(page, [{ from: [200, 400], to: [300, 400] }]);
  await page.waitForTimeout(400);
  const turned = await pose(page);
  expect(apart(turned.turn, before.turn)).toBeGreaterThan(0.1);
  expect(turned.log).toBeCloseTo(before.log, 2);
  await touch(page, [{ from: [190, 400], to: [90, 400] }, { from: [220, 400], to: [320, 400] }]);
  await expect.poll(async () => (await pose(page)).log).toBeLessThan(before.log - 0.5);
  expect((await pose(page)).mode).toBe('orbit');
  // Neither was a tap.
  await expect(page.locator('#card')).toBeHidden();
});

test('the stick flies, the arrows rise and sink, and the menu leads back', async ({ page }) => {
  await open(page, DAM);
  await settled(page);
  await expect(page.locator('#hint')).toContainText('pinch to zoom');
  const before = await pose(page);
  const [x, y] = await middle(page, '#stick');
  await touch(page, [{ from: [x, y], to: [x, y - 60] }], 900);
  const flown = await pose(page);
  expect(flown.mode).not.toBe('orbit');
  expect(apart(flown.at, before.at)).toBeGreaterThan(20);
  await expect(page.locator('#hint')).toContainText('use the stick');
  // It stops when let go, after a short glide.
  await page.waitForTimeout(1200);
  const [still, later] = [await pose(page), (await page.waitForTimeout(300), await pose(page))];
  expect(apart(still.at, later.at)).toBeLessThan(0.5);

  const [upX, upY] = await middle(page, '#go-up');
  await touch(page, [{ from: [upX, upY], to: [upX, upY] }], 700);
  await page.waitForTimeout(1000);
  const higher = await pose(page);
  expect(Math.hypot(...higher.at)).toBeGreaterThan(Math.hypot(...later.at) + 5);

  await page.getByRole('button', { name: 'Places, time and switches' }).tap();
  await page.getByRole('button', { name: 'Back to the start' }).tap();
  await expect.poll(async () => (await pose(page)).mode).toBe('orbit');
});

test('a tap tells what something is, and a double-tap goes round it', async ({ page }) => {
  // Near enough for its surface to be something to go to.
  await open(page, '#at=mars&look=0.5,0.3,8e6');
  await settled(page);
  const { width, height } = page.viewportSize()!;
  await page.touchscreen.tap(width / 2, height / 2);
  await expect(page.locator('#card')).toBeVisible();
  await expect(page.locator('#card-title')).toContainText('Mars');
  await page.getByRole('button', { name: 'Close' }).first().tap();
  await expect(page.locator('#card')).toBeHidden();
  expect((await pose(page)).focus).toBe('Mars');
  await page.touchscreen.tap(width / 2 + 40, height / 2 + 30);
  await page.touchscreen.tap(width / 2 + 42, height / 2 + 31);
  await expect.poll(async () => (await pose(page)).focus).not.toBe('Mars');
  // It was one double-tap, not two taps.
  await page.waitForTimeout(500);
  await expect(page.locator('#card')).toBeHidden();
});
