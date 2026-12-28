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

/** What is on the screen besides the view, and whether all of it has room there. */
const layoutOf = (page: Page) =>
  page.evaluate(() => {
    const shown = [...document.querySelectorAll<HTMLElement>('#top, #about, #facts, #stick, #zoomers, #tools > p:first-child, #hint, #motion-bar, #motion-text, #readout, #actions, #helm, #radar, #throttle, #leap, #route, .ship .key')].filter((part) => part.checkVisibility());
    const boxes = shown.map((part) => ({ name: part.id || part.tagName, holds: part, box: part.getBoundingClientRect() }));
    const overlaps = boxes.flatMap(({ name, holds, box: a }, i) => boxes.slice(i + 1).flatMap(({ name: other, holds: inner, box: b }) => (!holds.contains(inner) && a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1 ? [`${name} and ${other}`] : [])));
    const outside = boxes.flatMap(({ name, box }) => (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight ? [name] : []));
    // Words in a sentence that can be tapped are allowed to be smaller.
    const small = [...document.querySelectorAll<HTMLElement>('button, input')]
      .filter((control) => control.checkVisibility() && !control.closest('footer, #readout'))
      .flatMap((control) => (control.getBoundingClientRect().height < 43.5 || control.getBoundingClientRect().width < 43.5 ? [control.id || control.textContent] : []));
    // How much of the view is left.
    const covered = boxes.reduce((sum, { box }) => sum + box.width * box.height, 0) / (innerWidth * innerHeight);
    return { fits: { overlaps, outside, small, scrolls: document.documentElement.scrollWidth > innerWidth }, names: boxes.map(({ name }) => name), covered };
  });
const fits = { overlaps: [], outside: [], small: [], scrolls: false };

for (const [name, viewport] of Object.entries(SIZES)) {
  test(`everything fits on a ${name} phone, large enough for a finger`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, DAM);
    await settled(page);
    await page.screenshot({ path: `test-results/stations/phone-${name}.png` });
    const layout = () => layoutOf(page);
    const help = page.locator('#help');
    const fly = page.locator('#fly');

    // Lithuanian words are longer.
    for (const [language, other] of [['en', 'lietuviškai'], ['lt', 'in English']] as const) {
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      // It starts with the view, and next to nothing on top of it.
      const start = await layout();
      expect(start.fits).toEqual(fits);
      expect(start.names).toEqual(['top', 'zoomers', 'readout', 'actions', 'facts']);
      expect(start.covered).toBeLessThan(name === 'small' ? 0.27 : 0.16);

      // Facts keep to the top, and are gone again with the same button.
      const facts = page.locator('#facts-switch');
      await facts.tap();
      await expect(facts).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#facts-text')).toHaveText(/\p{L}.{30}/u);
      await page.screenshot({ path: `test-results/stations/phone-${name}-${language}-facts.png` });
      const told = await layout();
      expect(told.fits).toEqual(fits);
      expect(told.names).toEqual(['top', 'zoomers', 'readout', 'actions', 'facts']);
      expect((await page.locator('#facts').boundingBox())!.height).toBeLessThan(viewport.height * (name === 'sideways' ? 0.45 : 0.28));

      await help.tap();
      await expect(help).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#hint')).toBeVisible();
      await expect(page.locator('#note')).toBeVisible();
      await expect(page.locator('#credits')).toBeVisible();
      await page.screenshot({ path: `test-results/stations/phone-${name}-${language}-help.png` });
      expect((await layout()).fits).toEqual(fits);
      await help.tap();
      await facts.tap();
      await expect(page.locator('#facts-text')).toBeHidden();
      await help.tap();

      await fly.tap();
      await expect(page.locator('#stick')).toBeVisible();
      await page.screenshot({ path: `test-results/stations/phone-${name}-${language}-fly.png` });
      expect((await layout()).fits).toEqual(fits);
      await help.tap();
      expect(await layout()).toMatchObject({ fits, names: ['top', 'stick', 'zoomers', 'readout', 'actions', 'facts'] });
      await fly.tap();
      await expect(page.locator('#stick')).toBeHidden();

      // A ship has its controls on the dashboard, and half of the screen or more for its window.
      const ship = page.locator('#ship');
      await ship.tap();
      await expect(page.locator('#helm')).toBeVisible();
      await expect(page.locator('body')).toHaveClass(/modelled/);
      expect(await layout()).toMatchObject({ fits, names: ['top', 'helm', 'radar', 'throttle', 'leap', 'readout', 'ship', 'help', 'facts'] });
      expect((await page.locator('#view').boundingBox())!.height / viewport.height).toBeGreaterThan(0.5);
      await help.tap();
      await expect(page.locator('#hint')).toBeVisible();
      await page.screenshot({ path: `test-results/stations/phone-${name}-${language}-ship.png` });
      expect((await layout()).fits).toEqual(fits);
      await help.tap();
      await page.locator('#leap').tap();
      await expect(page.locator('#route')).toBeVisible();
      expect(await layout()).toMatchObject({ fits, names: ['top', 'route', 'leap', 'facts'] });
      await page.locator('#leap').tap();
      await expect(page.locator('#route')).toBeHidden();
      await ship.tap();
      await expect(page.locator('#helm')).toBeHidden();
      await fly.tap();
      await page.getByRole('button', { name: other }).tap();
    }
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // The time of day opens over other things, and leaves some of the view that it changes.
    const time = page.getByRole('button', { name: 'Time, day and night' });
    for (const other of ['lietuviškai', 'in English']) {
      await time.or(page.getByRole('button', { name: 'Laikas, diena ir naktis' })).tap();
      await expect(page.locator('#time-panel')).toBeVisible();
      await page.screenshot({ path: `test-results/stations/phone-${name}-${other === 'lietuviškai' ? 'en' : 'lt'}-time.png` });
      expect((await layout()).fits).toMatchObject({ outside: [], small: [], scrolls: false });
      const panel = await page.locator('#top').evaluate((top) => ({ wide: top.scrollWidth <= top.clientWidth, high: top.scrollHeight <= top.clientHeight, share: top.clientHeight / innerHeight }));
      expect(panel).toMatchObject({ wide: true, high: true });
      if (name !== 'sideways') expect(panel.share).toBeLessThan(name === 'small' ? 0.8 : 0.55);
      await time.or(page.getByRole('button', { name: 'Laikas, diena ir naktis' })).tap();
      await expect(page.locator('#time-panel')).toBeHidden();
      await page.getByRole('button', { name: other }).tap();
    }

    // The menu may cover other things, but has to be reachable to its end.
    await expect(page.locator('#more')).toBeHidden();
    await page.getByRole('button', { name: 'Menu' }).tap();
    await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
    // All of it is in one row, and no word is cut off.
    const items = await page.locator('#more button').evaluateAll((all) => all.map((one) => ({ top: Math.round(one.getBoundingClientRect().top), fits: one.scrollWidth <= one.clientWidth })));
    expect(new Set(items.map(({ top }) => top)).size).toBe(1);
    expect(items.every(({ fits }) => fits)).toBe(true);
    await page.screenshot({ path: `test-results/stations/phone-${name}-menu.png` });
    expect((await layout()).fits.small).toEqual([]);
    // Beside the menu, or else below it.
    const menu = (await page.locator('#top').boundingBox())!;
    const [x, y] = [viewport.width * 0.6, viewport.height * 0.55];
    await page.touchscreen.tap(x, x < menu.x + menu.width ? Math.max(y, menu.y + menu.height + 10) : y);
    await expect(page.locator('#more')).toBeHidden();
  });
}

for (const [name, viewport] of Object.entries(SIZES)) {
  // These two have the longest explanations.
  for (const [what, place] of [['small things', 'leaf&look=0.4,1.1,6e-9'], ['the Sun', 'sun&look=0.4,0.3,4e9']] as const) test(`what says how fast ${what} move${what === 'the Sun' ? 's' : ''} fits on a ${name} phone`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, `#at=${place}`);
    await settled(page);
    for (const [language, other] of [['en', 'lietuviškai'], ['lt', 'in English']] as const) {
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page.locator('#motion-bar')).toBeVisible();
      expect(await layoutOf(page)).toMatchObject({ fits, names: ['top', 'zoomers', 'motion-bar', 'readout', 'actions', 'facts'] });

      await page.locator('#motion-more').tap();
      await expect(page.locator('#motion-text')).toHaveText(/\p{L}.{80}/u);
      await page.screenshot({ path: `test-results/stations/phone-${name}-${language}-${what === 'the Sun' ? 'sun' : 'motion'}.png` });
      expect(await layoutOf(page)).toMatchObject({ fits, names: ['top', 'zoomers', 'motion-bar', 'motion-text', 'readout', 'actions', 'facts'] });
      // Together with everything else that explains, as far as there is room.
      await page.locator('#facts-switch').tap();
      expect((await layoutOf(page)).fits).toEqual(fits);
      await page.locator('#help').tap();
      expect((await layoutOf(page)).fits).toEqual(fits);
      await page.locator('#help').tap();
      await page.locator('#motion-more').tap();
      await expect(page.locator('#motion-text')).toBeHidden();
      // The first fact is the same explanation.
      await expect(page.locator('#facts-text')).toHaveText(/\p{L}.{80}/u);
      expect((await layoutOf(page)).fits).toEqual(fits);
      await page.locator('#help').tap();
      expect((await layoutOf(page)).fits).toEqual(fits);
      await page.locator('#help').tap();
      await page.locator('#facts-switch').tap();
      await expect(page.locator('#facts-text')).toBeHidden();
      await page.getByRole('button', { name: other }).tap();
    }
  });
}

test('facts come back where nothing moves, and in the ship, though the explanation of motion was left open', async ({ page }) => {
  await page.setViewportSize(SIZES.tall);
  await open(page, '#at=leaf&look=0.4,1.1,6e-9');
  await settled(page);
  await page.locator('#facts-switch').tap();
  await page.locator('#motion-more').tap();
  const text = page.locator('#facts-text');
  await expect(page.locator('#motion-text')).toBeVisible();
  await expect(text).toBeHidden();
  await page.evaluate(() => window.universe!.navigator.jumpTo(-3.8));
  await expect(page.locator('#motion')).toBeHidden();
  await expect(text).toBeVisible();
  expect((await layoutOf(page)).fits).toEqual(fits);
  await page.evaluate(() => window.universe!.navigator.jumpTo(-8.2));
  await expect(text).toBeHidden();
  await page.getByRole('button', { name: 'Ship' }).tap();
  await expect(page.locator('body')).toHaveClass(/ship/);
  await expect(text).toBeVisible();
  expect((await layoutOf(page)).fits).toEqual(fits);
});

test('a tablet has room for the explanations, and flies with the same buttons', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await open(page, '#at=mars&look=0.5,0.3,2e7');
  await expect(page.locator('#help')).toBeHidden();
  for (const id of ['#hint', '#note', '#credits', '#zoom', '#zoomers', '#copy-link']) await expect(page.locator(id)).toBeVisible();
  await page.getByRole('button', { name: 'Fly' }).tap();
  await expect(page.locator('#stick')).toBeVisible();
  await expect(page.locator('#zoomers')).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).tap();
  await expect(page.locator('#stick')).toBeHidden();
  expect((await pose(page)).focus).toBe('Mars');
});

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

test('in the ship only the stick turns the view, not a finger on the glass', async ({ page }) => {
  await open(page, '#at=saturn&look=0.5,0.3,6e8');
  await settled(page);
  await page.getByRole('button', { name: 'Ship' }).tap();
  await expect(page.locator('body')).toHaveClass(/modelled/);
  await page.waitForTimeout(800);
  const before = await pose(page);
  await touch(page, [{ from: [120, 300], to: [300, 380] }]);
  await page.waitForTimeout(400);
  expect((await pose(page)).turn).toEqual(before.turn);
  await expect(page.locator('#card')).toBeHidden();

  const [x, y] = await middle(page, '#helm');
  await touch(page, [{ from: [x, y], to: [x + 34, y] }], 500);
  expect(apart((await pose(page)).turn, before.turn)).toBeGreaterThan(0.1);

  // Outside of it, a finger turns the view again.
  await page.getByRole('button', { name: '1st person' }).tap();
  await page.waitForTimeout(400);
  const out = await pose(page);
  await touch(page, [{ from: [120, 300], to: [300, 300] }]);
  await page.waitForTimeout(400);
  expect(apart((await pose(page)).turn, out.turn)).toBeGreaterThan(0.1);
});

test('+ and − zoom, a little with a tap and further for as long as they are held', async ({ page }) => {
  await open(page, '#at=mars&look=0.5,0.3,8e6');
  await settled(page);
  const before = await pose(page);
  await page.getByRole('button', { name: 'Zoom out' }).tap();
  await page.waitForTimeout(800);
  const tapped = await pose(page);
  expect(tapped.log).toBeGreaterThan(before.log + 0.15);
  expect(tapped.log).toBeLessThan(before.log + 1);
  const [x, y] = await middle(page, '#zoom-out');
  await touch(page, [{ from: [x, y], to: [x, y] }], 1500);
  await page.waitForTimeout(800);
  const held = await pose(page);
  expect(held.log).toBeGreaterThan(tapped.log + 1.5);
  // It stops when let go.
  await page.waitForTimeout(400);
  expect((await pose(page)).log).toBeCloseTo(held.log, 2);
  await touch(page, [{ from: await middle(page, '#zoom-in'), to: await middle(page, '#zoom-in') }], 800);
  await expect.poll(async () => (await pose(page)).log).toBeLessThan(held.log - 0.8);
  expect((await pose(page)).focus).toBe('Mars');
});

test('Fly also leads out of an atom, and the menu copies a link', async ({ page }) => {
  await open(page, '#microscope');
  await page.evaluate(() => {
    const { navigator, world } = window.universe!;
    navigator.focusOn(world.focusOnThing(world.garden!.things[0]!));
    navigator.jumpTo(-9);
  });
  await page.getByRole('button', { name: 'Fly' }).tap();
  await expect(page.locator('#stick')).toBeVisible();
  expect((await pose(page)).mode).not.toBe('orbit');

  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'Copy link' }).tap();
  await expect(page.locator('#more')).toBeHidden();
  await expect(page.locator('#message')).toHaveText(/^(Link copied|The browser did not allow copying)/);
  await expect(page.locator('#message')).toBeInViewport({ ratio: 1 });
  expect(page.url()).toContain('#at=');
});

test('Fly brings a stick, buttons get closer and away, Stop turns around what is ahead, and the menu leads back', async ({ page }) => {
  await open(page, DAM);
  await settled(page);
  await expect(page.locator('#hint')).toBeHidden();
  await expect(page.locator('#stick')).toBeHidden();
  await page.getByRole('button', { name: 'Help' }).tap();
  await expect(page.locator('#hint')).toContainText('to zoom');
  await page.getByRole('button', { name: 'Fly' }).tap();
  for (const id of ['#stick', '#zoomers']) await expect(page.locator(id)).toBeVisible();
  const before = await pose(page);
  const [x, y] = await middle(page, '#stick');
  await touch(page, [{ from: [x, y], to: [x, y - 60] }], 900);
  const flown = await pose(page);
  expect(flown.mode).not.toBe('orbit');
  expect(apart(flown.at, before.at)).toBeGreaterThan(20);
  await expect(page.locator('#hint')).toContainText('Push the stick');
  // It stops when let go, after a short glide.
  await page.waitForTimeout(1200);
  const [still, later] = [await pose(page), (await page.waitForTimeout(300), await pose(page))];
  expect(apart(still.at, later.at)).toBeLessThan(0.5);

  const hold = async (name: string) => {
    const at = await middle(page, name);
    await touch(page, [{ from: at, to: at }], 700);
    await page.waitForTimeout(300);
    return pose(page);
  };
  await expect(page.getByRole('button', { name: 'Zoom in' })).toBeVisible();
  const away = await hold('#zoom-out');
  expect(away.mode).toBe('fly');
  expect(Math.hypot(...away.at)).toBeGreaterThan(Math.hypot(...later.at) + 5);
  const nearer = await hold('#zoom-in');
  expect(apart(nearer.at, away.at)).toBeGreaterThan(5);
  const higher = await hold('#zoom-out');

  await page.getByRole('button', { name: 'Stop' }).tap();
  await expect(page.locator('#stick')).toBeHidden();
  await expect(page.locator('#zoomers')).toBeVisible();
  await page.waitForTimeout(1200);
  const landed = await pose(page);
  expect(landed.mode).toBe('orbit');
  // The view hardly moves, because it goes on around what was in the middle anyway.
  expect(apart(landed.turn, higher.turn)).toBeLessThan(0.15);
  expect(apart(landed.at, higher.at)).toBeLessThan(5);

  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'Universe' }).tap();
  await expect(page.locator('#more')).toBeHidden();
  await expect.poll(async () => (await pose(page)).focus).not.toBe(landed.focus);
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
