import { devices, expect, test, type Page } from '@playwright/test';
import { open, settled, TIME } from './helpers';

const YEAR = 31_557_600;
const BILLION = 1e9 * YEAR;

/** Opens the app at an age of the universe, in years, and waits until all of it is there. */
async function openAt(page: Page, years: number, rest = ''): Promise<string[]> {
  const errors = await open(page, `&age=${years}${rest}`);
  await arrived(page);
  return errors;
}

async function arrived(page: Page): Promise<void> {
  await page.waitForFunction(() => window.universe!.history.shown === 1 && !window.universe!.web.busy);
  await settled(page);
  // What has loaded still has to appear.
  await page.waitForTimeout(1500);
}

const goTo = (page: Page, age: number) => page.evaluate((seconds) => void (window.universe!.history.age = seconds), age);
const state = (page: Page) =>
  page.evaluate(() => {
    const { history, navigator, web, galaxies } = window.universe!;
    const first = galaxies.group.children[0] as unknown as { material: { uniforms: Record<string, { value: number }> } } | undefined;
    return { open: history.open, shown: history.shown, share: history.share, age: history.age, way: history.direction, growing: history.growing, log: navigator.logDistance, drawn: web.drawnCount, failed: web.failed, lit: first?.material.uniforms.stars!.value };
  });
/** Waits until the view has come along to where the moment is seen from. */
const rests = (page: Page) =>
  page.waitForFunction(() => {
    const { history, navigator } = window.universe!;
    return Math.abs(navigator.logDistance - history.view) < 1e-9;
  });
/** The picture itself, without anything on top. */
const picture = async (page: Page) => {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  return page.screenshot({ style: 'body > :not(#view), main > :not(#view), #labels, #panel { visibility: hidden !important }' });
};
/** How bright a picture is on average, and how much that differs from place to place. */
const light = (page: Page, png: Buffer) =>
  page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    canvas.drawImage(image, 0, 0);
    const { data: bytes } = canvas.getImageData(0, 0, image.width, image.height);
    const values = Array.from({ length: bytes.length / 4 }, (_, i) => (bytes[i * 4]! + bytes[i * 4 + 1]! + bytes[i * 4 + 2]!) / 3);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    return { mean, spread: Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length) };
  }, png.toString('base64'));

test('the history of the universe runs from the Big Bang, forwards and backwards', async ({ page }) => {
  const errors = await open(page);
  const history = page.locator('#history');
  await expect(history).toBeHidden();
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await expect(history).toBeVisible();
  await expect(page.locator('#history-title')).toHaveText('Too hot for anything');
  await arrived(page);
  // It has started by itself.
  await expect.poll(async () => (await state(page)).share).toBeGreaterThan(0.005);
  expect((await state(page)).way).toBe(1);

  await page.keyboard.press('t');
  const stopped = await state(page);
  expect(stopped.way).toBe(0);
  await page.waitForTimeout(300);
  expect((await state(page)).share).toBe(stopped.share);

  await goTo(page, 5 * BILLION);
  await expect(page.locator('#history-age')).toHaveText('5 billion years');
  await expect(page.locator('#history-title')).toHaveText('Clusters gather');
  await page.getByRole('button', { name: 'Backwards' }).last().click();
  const before = (await state(page)).share;
  await expect.poll(async () => (await state(page)).share).toBeLessThan(before - 0.003);
  await page.getByRole('button', { name: 'Previous chapter' }).click();
  expect((await state(page)).way).toBe(0);

  // At the end it stands still, and all galaxies have lit up.
  await page.evaluate(() => {
    window.universe!.history.share = 0.999;
    window.universe!.history.run(1);
  });
  await expect(page.locator('#history-after')).toHaveText('after the Big Bang: today');
  await expect.poll(async () => (await state(page)).lit).toBe(1);
  expect(await state(page)).toMatchObject({ share: 1, way: 0, failed: false });

  await page.keyboard.press('b');
  await expect(history).toBeHidden();
  await expect.poll(async () => (await state(page)).shown).toBe(0);
  expect(errors).toEqual([]);
});

test('a moment looks the same whichever way one gets there', async ({ page }) => {
  const errors = await openAt(page, 6e9);
  const first = await picture(page);
  await goTo(page, 1 * BILLION);
  const early = await picture(page);
  expect(early.equals(first)).toBe(false);
  await goTo(page, 6 * BILLION);
  expect((await picture(page)).equals(first)).toBe(true);
  await goTo(page, 13 * BILLION);
  await picture(page);
  await goTo(page, 6 * BILLION);
  expect((await picture(page)).equals(first)).toBe(true);
  expect(errors).toEqual([]);
});

test('a glowing fog clears, it gets dark, and lights come up', async ({ page }) => {
  const errors = await openAt(page, 100);
  const at = async (years: number) => {
    await goTo(page, years * YEAR);
    return light(page, await picture(page));
  };
  const fog = await at(100_000);
  await expect(page.locator('#credits')).toHaveText('ESA/Planck');
  const dark = await at(50e6);
  const first = await at(400e6);
  const late = await at(6e9);
  expect(fog.mean).toBeGreaterThan(90);
  expect(dark.mean).toBeLessThan(fog.mean / 2);
  // Matter gathers, so it becomes ever more uneven.
  expect(first.spread).toBeGreaterThan(dark.spread);
  expect(late.spread).toBeGreaterThan(first.spread * 1.5);
  expect(errors).toEqual([]);
});

test('galaxies end up where they were measured', async ({ page }) => {
  const errors = await openAt(page, 13.787e9);
  const moves = await page.evaluate(() => {
    const { web } = window.universe!;
    return [1, 0.5].map((grown) => web.movesAt(grown)!.shares);
  });
  expect(moves[0]).toEqual([0, 0, 0, 0]);
  expect(Math.max(...moves[1]!)).toBeGreaterThan(0.3);
  expect(errors).toEqual([]);
});

test('a link leads back to the same moment', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await openAt(page, 3.5e9, '&space=growing');
  expect(await state(page)).toMatchObject({ open: true, growing: true, way: 0 });
  await expect(page.locator('#history-age')).toHaveText('3.5 billion years');
  await expect(page.locator('#history-grow')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#copy-link').click();
  await expect(page.locator('#message')).toHaveText('Link copied');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('&age=3500000000&space=growing#');
  await page.goto('about:blank');
  await page.goto(link);
  await page.waitForFunction(() => window.universe?.history.open);
  const again = await state(page);
  expect(again.age / BILLION).toBeCloseTo(3.5, 4);
  expect(again.growing).toBe(true);

  await page.getByRole('button', { name: 'Close' }).first().click();
  await page.locator('#copy-link').click();
  await expect(page.locator('#message')).toHaveText('Link copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain('age=');
  expect(errors).toEqual([]);
});

test('the slider works with keys, and nobody gets nearer than there is something to see', async ({ page }) => {
  const errors = await openAt(page, 5e9);
  const slider = page.getByRole('slider', { name: 'Time since the Big Bang' });
  await expect(slider).toHaveAttribute('aria-valuetext', '5 billion years after the Big Bang');
  await slider.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuetext', '4.74 billion years after the Big Bang');
  await page.keyboard.press('End');
  expect((await state(page)).share).toBe(1);
  await page.evaluate(() => window.universe!.navigator.zoomBy(-20));
  await expect.poll(async () => (await state(page)).log).toBeCloseTo(23.5, 2);

  // A search leaves the history, and goes there as always.
  await page.locator('#search-box').fill('Saturn');
  await page.keyboard.press('Enter');
  await expect(page.locator('#history')).toBeHidden();
  await expect.poll(async () => (await state(page)).log).toBeLessThan(13);
  expect(errors).toEqual([]);
});

test('it can be opened from a street, and nothing of today can be clicked in the past', async ({ page }) => {
  const errors = await open(page, '#vilnius');
  await page.keyboard.press('b');
  await expect.poll(async () => (await state(page)).log, { timeout: 40_000 }).toBeCloseTo(25.1, 2);
  await arrived(page);
  await goTo(page, 6 * BILLION);
  // The label of our place says what will be there, so there is something to click today.
  const view = page.locator('#view');
  const middle = { x: 640, y: 360 };
  await view.click({ position: middle });
  await page.waitForTimeout(500);
  await expect(page.locator('#card')).toBeHidden();
  await page.evaluate(() => void (window.universe!.history.share = 1));
  await view.click({ position: middle });
  await expect(page.locator('#card')).toBeVisible();
  expect(errors).toEqual([]);
});

const names = (page: Page) => page.locator('#labels > :visible').allTextContents();

test('our galaxy has a history of its own', async ({ page }) => {
  const errors = await openAt(page, 2.4e9);
  await page.locator('#history-galaxy').click();
  await expect(page.locator('#history-galaxy')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#history-universe')).toHaveAttribute('aria-pressed', 'false');
  // Space growing is not part of it.
  await expect(page.locator('#history-grow')).toBeHidden();
  await expect(page.locator('#history-title')).toHaveText('Gas gathers');
  await arrived(page);
  await page.evaluate(() => window.universe!.history.run(0));

  await goTo(page, 2.4 * BILLION);
  await expect(page.locator('#history-title')).toHaveText('The great merger');
  await expect(page.locator('#history-state')).toHaveText('11.4 billion years ago');
  await expect.poll(() => names(page)).toEqual(expect.arrayContaining(['Gaia-Enceladus', 'Where the Sun will be']));
  await rests(page);
  const first = await picture(page);
  await goTo(page, 10 * BILLION);
  await expect.poll(() => names(page)).toEqual(expect.arrayContaining(['Sagittarius Dwarf', 'Sun']));
  expect((await picture(page)).equals(first)).toBe(false);
  await goTo(page, 2.4 * BILLION);
  await rests(page);
  expect((await picture(page)).equals(first)).toBe(true);
  await expect(page.locator('#credits')).toContainText('Helmi et al. 2018');
  expect(errors).toEqual([]);
});

test('so do the Sun and its planets, which end up where they are today', async ({ page }) => {
  const errors = await openAt(page, 1e6, '&history=solar-system');
  await expect(page.locator('#history-title')).toHaveText('Dust becomes rock');
  await expect(page.locator('#history-after')).toHaveText('after the cloud began to fall together');
  await rests(page);
  const log = (await state(page)).log;

  await goTo(page, 1e8 * YEAR);
  await expect.poll(() => names(page)).toEqual(expect.arrayContaining(['Earth', 'Mars', 'Jupiter']));
  await rests(page);
  const first = await picture(page);
  // The view comes nearer for the small planets, and goes back again.
  expect((await state(page)).log).toBeLessThan(log - 0.5);
  await goTo(page, 1e6 * YEAR);
  await expect.poll(async () => (await state(page)).log).toBeCloseTo(log, 6);
  await goTo(page, 1e8 * YEAR);
  await rests(page);
  expect((await picture(page)).equals(first)).toBe(true);

  await page.evaluate(() => void (window.universe!.history.share = 1));
  await expect(page.locator('#history-after')).toHaveText('after the cloud began to fall together: today');
  const places = () =>
    page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>('#labels > *')].filter((label) => label.checkVisibility()).map((label) => [label.textContent, Math.round(label.getBoundingClientRect().left)])));
  await rests(page);
  await page.waitForTimeout(500);
  const then = await places();
  await page.keyboard.press('b');
  await expect.poll(async () => (await state(page)).shown).toBe(0);
  await page.waitForTimeout(500);
  const now = await places();
  for (const planet of ['Uranus', 'Neptune']) expect(Math.abs(now[planet]! - then[planet]!), planet).toBeLessThan(12);
  expect(errors).toEqual([]);
});

test('a link leads back to a moment of any of them', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await openAt(page, 5e9, '&history=milky-way');
  await expect(page.locator('#history-title')).toHaveText('A bar in the middle');
  await page.locator('#history-system').click();
  await arrived(page);
  await page.evaluate(() => window.universe!.history.run(0));
  await goTo(page, 3e7 * YEAR);
  await page.locator('#copy-link').click();
  await expect(page.locator('#message')).toHaveText('Link copied');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('&age=30000000&history=solar-system#');
  await page.goto('about:blank');
  await page.goto(link);
  await expect(page.locator('#history-title')).toHaveText('Worlds collide');
  await expect(page.locator('#history-system')).toHaveAttribute('aria-pressed', 'true');

  // That of the Earth is told by how long ago it was.
  await page.goto('about:blank');
  await page.goto(`/${TIME}&ago=21000&history=earth`);
  await expect(page.locator('#history-title')).toHaveText('Ice ages');
  await expect(page.locator('#history-age')).toHaveText('21,000 years ago');
  await page.waitForFunction(() => window.universe!.history.shown === 1);
  await page.locator('#copy-link').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('&ago=21000&history=earth#');
  expect(errors).toEqual([]);
});

/** Goes to a moment of the Earth's history, in years ago. */
const backTo = (page: Page, years: number) =>
  page.evaluate((seconds) => {
    const { history } = window.universe!;
    history.age = history.story.last - seconds;
  }, years * YEAR);

test('the Earth has one too, from molten rock to the land and sea of today', async ({ page }) => {
  const errors = await open(page, '&ago=300e6&history=earth');
  await arrived(page);
  await expect(page.locator('#history-title')).toHaveText('Pangaea');
  await expect(page.locator('#history-age')).toHaveText('300 million years ago');
  await expect(page.locator('#history-state')).toHaveText('a day had 22.7 hours');
  await expect(page.locator('#history-slider')).toHaveAttribute('aria-valuetext', '300 million years ago');
  await rests(page);
  expect(await names(page)).toEqual(expect.arrayContaining(['Africa', 'South America', 'North America', 'Vilnius']));
  const pangaea = await picture(page);

  // Other times look different, and this one looks the same from both sides.
  await backTo(page, 690e6);
  await expect(page.locator('#history-title')).toHaveText('Snowball Earth');
  await rests(page);
  const snowball = await light(page, await picture(page));
  expect(snowball.mean).toBeGreaterThan((await light(page, pangaea)).mean * 1.3);
  await backTo(page, 300e6);
  await rests(page);
  expect((await picture(page)).equals(pangaea)).toBe(true);
  await backTo(page, 20e6);
  await rests(page);
  expect((await picture(page)).equals(pangaea)).toBe(false);
  await backTo(page, 300e6);
  await rests(page);
  expect((await picture(page)).equals(pangaea)).toBe(true);

  // Before there was land, no place has a name. The world that hits the Earth has one, and so has the Moon after that.
  await backTo(page, 4.4979e9);
  await expect.poll(() => names(page)).toEqual(['Theia']);
  await backTo(page, 4.488e9);
  await expect(page.locator('#history-title')).toHaveText('The blow that made the Moon');
  await expect.poll(() => names(page)).toEqual(expect.not.arrayContaining(['Theia', 'Africa']));

  // At the end, Vilnius is where the page itself puts it.
  await page.evaluate(() => void (window.universe!.history.share = 1));
  await expect(page.locator('#history-age')).toHaveText('Today');
  await rests(page);
  expect(await names(page)).toEqual(expect.arrayContaining(['Africa', 'Vilnius']));
  expect(errors).toEqual([]);
});

test('says so when the maps of the ancient Earth do not load, and tries again', async ({ page }) => {
  await page.route(/\/earth-past\//, (route) => route.abort());
  await page.goto(`/${TIME}&ago=1e8&history=earth`);
  await expect(page.locator('#history-trouble')).toHaveText(/could not be loaded/);
  await page.unroute(/\/earth-past\//);
  await page.locator('#history-close').click();
  await page.keyboard.press('b');
  await expect(page.locator('#history-trouble')).toBeHidden();
  await arrived(page);
  await expect(page.locator('#history-trouble')).toBeHidden();
});

test('says so when the recording does not load, and tries again', async ({ page }) => {
  await page.route(/\/history\//, (route) => route.abort());
  await page.goto(`/${TIME}&age=6e9`);
  await expect(page.locator('#history-trouble')).toHaveText(/could not be loaded/);
  await page.unroute(/\/history\//);
  await page.getByRole('button', { name: 'Close' }).first().click();
  await page.keyboard.press('b');
  await expect(page.locator('#history-trouble')).toBeHidden();
  await arrived(page);
  expect((await state(page)).failed).toBe(false);
});

test('everything can be folded away to see only the view, and comes back', async ({ page }) => {
  const errors = await openAt(page, 3.5e9);
  const controls = () => page.locator('button:visible, input:visible, select:visible, a:visible').evaluateAll((all) => all.map(({ id }) => id));
  const before = await controls();
  await page.locator('#history-fold').click();
  expect(await controls()).toEqual(['history-toggle', 'history-unfold']);
  await expect(page.locator('#history-small-age')).toHaveText('3.5 billion years');
  // Whoever uses the keyboard goes on from the button that brings everything back.
  await expect(page.locator('#history-unfold')).toBeFocused();

  // Time can still run, and the view can be turned.
  const share = () => page.evaluate(() => window.universe!.history.share);
  const from = await share();
  await page.getByRole('button', { name: 'Let time run' }).click();
  await expect.poll(share).toBeGreaterThan(from);
  await page.getByRole('button', { name: 'Stop time' }).click();
  const still = await share();
  await page.waitForTimeout(300);
  expect(await share()).toBe(still);
  const turn = () => page.evaluate(() => window.universe!.navigator.pose.orientation.toArray().join());
  const facing = await turn();
  await page.mouse.move(640, 300);
  await page.mouse.down();
  await page.mouse.move(760, 330, { steps: 4 });
  await page.mouse.up();
  await expect.poll(turn).not.toBe(facing);

  await page.locator('#history-unfold').click();
  expect(await controls()).toEqual(before);
  await expect(page.locator('#history-fold')).toBeFocused();
  // The same with keys. Escape brings it back as well.
  await page.keyboard.press('u');
  await expect(page.locator('#top')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#top')).toBeVisible();
  // Leaving the history leaves nothing folded away, and there is nothing to fold outside of it.
  await page.keyboard.press('u');
  await page.keyboard.press('b');
  await expect(page.locator('#top')).toBeVisible();
  await expect(page.locator('#hint')).toBeVisible();
  await page.keyboard.press('u');
  await expect(page.locator('#top')).toBeVisible();
  expect(errors).toEqual([]);
});

const { defaultBrowserType: _, ...phone } = devices['Pixel 7'];
test.describe('on a phone', () => {
  test.use(phone);
  for (const [name, viewport] of Object.entries({ small: { width: 320, height: 568 }, tall: { width: 412, height: 839 }, sideways: { width: 863, height: 360 } })) {
    test(`it fits on a ${name} one`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const errors = await openAt(page, 3.5e9);
      const drawn = (await state(page)).drawn;
      expect(drawn).toBeGreaterThan(0);
      for (const story of ['universe', 'galaxy', 'system', 'earth'] as const) {
        await page.locator(`#history-${story}`).tap();
        await page.evaluate(() => window.universe!.history.run(0));
        for (const other of ['lietuviškai', 'in English']) {
          // The longest texts, and those of the first moments, which have the longest ages.
          for (const share of story === 'universe' ? [0, 0.02, 0.13, 0.2, 0.3, 0.6, 0.76, 1] : [0, 0.1, 0.18, 0.3, 0.45, 0.58, 0.7, 0.8, 1]) {
            await page.evaluate((at) => void (window.universe!.history.share = at), share);
            const problems = await page.evaluate(() => {
              const shown = [...document.querySelectorAll<HTMLElement>('#top, #history, #zoomers, #actions')].filter((part) => part.checkVisibility());
              const boxes = shown.map((part) => ({ name: part.id, box: part.getBoundingClientRect() }));
              const overlaps = boxes.flatMap(({ name, box: a }, i) => boxes.slice(i + 1).flatMap(({ name: other, box: b }) => (a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1 ? [`${name} and ${other}`] : [])));
              const outside = boxes.flatMap(({ name, box }) => (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight ? [name] : []));
              const small = [...document.querySelectorAll<HTMLElement>('#history :is(button, input, select)')].filter((part) => part.checkVisibility() && (part.getBoundingClientRect().height < 43.5 || part.getBoundingClientRect().width < 43.5)).map(({ id }) => id);
              return [...overlaps, ...outside, ...small];
            });
            expect(problems, `${story} at ${share}, before ${other}`).toEqual([]);
          }
          await page.getByRole('button', { name: other }).tap();
        }
      }
      // With everything folded away, what is left fits too.
      await page.locator('#history-fold').tap();
      const bar = (await page.locator('#history-small').boundingBox())!;
      expect(bar.x).toBeGreaterThan(0);
      expect(bar.x + bar.width).toBeLessThan(viewport.width);
      expect(bar.y + bar.height).toBeLessThan(viewport.height);
      expect(bar.height).toBeLessThan(60);
      await page.locator('#history-unfold').tap();
      await expect(page.locator('#history-slider')).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
});

test('facts make way for a history, also when they are switched on or it is folded away', async ({ page }) => {
  await open(page);
  const facts = page.locator('#facts');
  for (const on of [false, true]) {
    if (on) await page.locator('#facts-switch').click();
    await expect(facts).toBeVisible();
    await page.keyboard.press('b');
    await expect(page.locator('#history')).toBeVisible();
    await expect(facts).toBeHidden();
    await page.keyboard.press('u');
    await expect(page.locator('#history-small')).toBeVisible();
    await expect(facts).toBeHidden();
    await page.keyboard.press('b');
    await expect(facts).toBeVisible();
  }
});
