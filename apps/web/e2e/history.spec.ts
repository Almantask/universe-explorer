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
  await rests(page);
  await settled(page);
  // What has loaded still has to appear.
  await page.waitForTimeout(1500);
}

const goTo = async (page: Page, age: number) => {
  await page.evaluate((seconds) => void (window.universe!.history.age = seconds), age);
  await arrive(page);
};
const state = (page: Page) =>
  page.evaluate(() => {
    const { history, navigator, web, galaxies } = window.universe!;
    const first = galaxies.group.children[0] as unknown as { material: { uniforms: Record<string, { value: number }> } } | undefined;
    return { open: history.open, shown: history.shown, share: history.share, age: history.age, way: history.direction, growing: history.growing, log: navigator.logDistance, drawn: web.drawnCount, failed: web.failed, lit: first?.material.uniforms.stars!.value };
  });
/** Waits until the view has come along to where the moment is seen from. */
const rests = (page: Page) => page.waitForFunction(() => window.universe!.director.rests);
/** Goes there at once. It takes a while with pictures drawn as slowly as they are here. */
const arrive = (page: Page) => page.evaluate(() => window.universe!.director.arrive());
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
  await expect.poll(async () => (await state(page)).share).toBeLessThan(before - 0.001);
  await page.getByRole('button', { name: 'Previous chapter' }).click();
  expect((await state(page)).way).toBe(0);

  // At the end it stands still, and all galaxies have lit up.
  await page.evaluate(() => {
    window.universe!.history.share = 0.9999;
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
  await arrive(page);
  await page.mouse.move(640, 200);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -500);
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
  await expect.poll(async () => (await state(page)).log, { timeout: 40_000 }).toBeGreaterThan(25);
  await arrived(page);
  await page.evaluate(() => window.universe!.history.run(0));
  await goTo(page, 6 * BILLION);
  // The label of our place says what will be there, so there is something to click today.
  const view = page.locator('#view');
  /** The middle of the view is above that of the screen, because the lower part is covered. */
  const middle = () => page.evaluate(() => ({ x: innerWidth / 2, y: innerHeight / 2 - window.universe!.renderer.lift }));
  await expect.poll(async () => (await middle()).y).toBeLessThan(260);
  await view.click({ position: await middle() });
  await page.waitForTimeout(500);
  await expect(page.locator('#card')).toBeHidden();
  await page.evaluate(() => void (window.universe!.history.share = 1));
  await arrive(page);
  await view.click({ position: await middle() });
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
  await goTo(page, 8.1 * BILLION);
  await expect.poll(() => names(page)).toEqual(expect.arrayContaining(['Sagittarius Dwarf', 'Where the Sun will be']));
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
  await expect.poll(() => names(page)).toEqual(expect.arrayContaining(['Sun', 'Earth', 'Mars']));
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
  await arrive(page);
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
  await expect(page.locator('#history-title')).toHaveText('The last ice age');
  await expect(page.locator('#history-age')).toHaveText('21,000 years ago');
  await page.waitForFunction(() => window.universe!.history.shown === 1);
  await page.locator('#copy-link').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('&ago=21000&history=earth#');
  expect(errors).toEqual([]);
});

/** Goes to a moment of the Earth's history, in years ago. */
const backTo = (page: Page, years: number) =>
  page.evaluate((seconds) => {
    const { history, director } = window.universe!;
    history.age = history.story.last - seconds;
    director.arrive();
  }, years * YEAR);

test('the Earth has one too, from molten rock to the land and sea of today', async ({ page }) => {
  const errors = await open(page, '&ago=300e6&history=earth');
  await arrived(page);
  await expect(page.locator('#history-title')).toHaveText('Pangaea');
  await expect(page.locator('#history-age')).toHaveText('300 million years ago');
  await expect(page.locator('#history-state')).toHaveText('a day had 22.7 hours');
  await expect(page.locator('#history-slider')).toHaveAttribute('aria-valuetext', '300 million years ago');
  await rests(page);
  expect(await names(page)).toEqual(expect.arrayContaining(['Africa', 'South America', 'India']));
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
  await backTo(page, 4.4976e9);
  await expect.poll(() => names(page)).toEqual(['Theia']);
  await backTo(page, 4.488e9);
  await expect(page.locator('#history-title')).toHaveText('The blow that made the Moon');
  await expect.poll(() => names(page)).toEqual(expect.not.arrayContaining(['Theia', 'Africa']));

  // At the end, Vilnius is where the page itself puts it.
  await page.evaluate(() => void (window.universe!.history.share = 1));
  await expect(page.locator('#history-age')).toHaveText('Today');
  await arrive(page);
  await rests(page);
  expect(await names(page)).toEqual(expect.arrayContaining(['Africa', 'Vilnius']));
  expect(errors).toEqual([]);
});

/** Goes to a moment of a step, from 0 to 1, and to where the view belongs then. */
const partOf = (page: Page, title: string) => (on: number) =>
  page.evaluate(async ([title, on]) => {
    const { history, director, navigator } = window.universe!;
    const { chapters, shareOf } = history.story;
    const step = chapters.findIndex((chapter) => chapter.title === title);
    const [from, until] = [shareOf(chapters[step]!.from), shareOf(chapters[step + 1]!.from)];
    history.share = from + (until - from) * on;
    director.arrive();
    const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    do await drawn();
    while (!director.rests || window.universe!.isBusy());
    await drawn();
    const { frame, position } = navigator.pose;
    return { frame: frame.id, high: position.z, away: 10 ** navigator.logDistance };
  }, [title, on] as const);

test('the view stays on a close-up while time runs and the land below drifts', async ({ page }) => {
  test.slow();
  const errors = await open(page, '&history=earth&ago=160e6');
  await arrived(page);
  for (const [title, on] of [['Giants', 0.15], ['The last great hunter', 0.33], ['Out of the water', 0.55], ['Under the dust', 0.3], ['The Himalayas rise', 0.3], ['People like us', 0.3]] as const) {
    expect((await partOf(page, title)(on)).frame).toBe('close-up');
    const off = await page.evaluate(async () => {
      const { history, navigator, tree } = window.universe!;
      history.run(1);
      const off: number[] = [];
      for (let i = 0; i < 4; i++) {
        await new Promise((done) => requestAnimationFrame(done));
        // What the view is about has to be straight ahead, wherever its ground has gone in the meantime.
        const { frame, position, orientation } = navigator.pose;
        const { anchor } = navigator.focus;
        const ahead = tree.transformPoint(anchor.frame, frame, anchor.position).sub(position).applyQuaternion(orientation.clone().conjugate());
        off.push(Math.hypot(ahead.x, ahead.y) / -ahead.z);
      }
      history.run(0);
      return off;
    });
    for (const share of off) expect(Math.abs(share)).toBeLessThan(0.001);
  }
  expect(errors).toEqual([]);
});

test('the view goes down through clouds to the giants, and up again', async ({ page }) => {
  // Without a graphics card, a picture down there takes a while.
  test.slow();
  const errors = await open(page, '&history=earth&ago=160e6');
  await arrived(page);
  const at = partOf(page, 'Giants');
  const herd = await at(0.1);
  expect(herd.frame).toBe('close-up');
  expect(herd.high).toBeGreaterThan(1.2);
  expect(herd.high).toBeLessThan(5);
  await expect(page.locator('#history-title')).toHaveText('Giants');
  await expect(page.locator('#truth')).toHaveText('Illustration');
  const seen = await picture(page);
  const { mean, spread } = await light(page, seen);
  expect(mean).toBeGreaterThan(40);
  expect(spread).toBeGreaterThan(25);
  // Names on the globe are not for down here.
  await expect(page.locator('#labels').getByText('North America', { exact: true })).toBeHidden();

  // High up beside a head, then in the clouds, and then above them.
  expect((await at(0.7)).high).toBeGreaterThan(9);
  const { away } = await at(-0.19);
  expect(away).toBeGreaterThan(4e3);
  expect(away).toBeLessThan(5e5);
  expect((await light(page, await picture(page))).spread).toBeLessThan(30);
  expect((await at(1.2)).frame).toBe('planet');

  // The same moment looks the same from the other side.
  await at(0.1);
  expect(Buffer.compare(await picture(page), seen)).toBe(0);
  await page.locator('#history-close').click();
  await page.waitForFunction(() => !window.universe!.history.open && window.universe!.history.shown === 0);
  expect(errors).toEqual([]);
});

test('the view dives into the sea and follows a trilobite and the hunter that it hides from', async ({ page }) => {
  test.slow();
  const errors = await open(page, '&history=earth&ago=545e6');
  await arrived(page);
  const at = partOf(page, 'The sea fills with animals');
  // Beside something as long as a hand.
  const near = await at(0.5);
  expect(near.frame).toBe('close-up');
  expect(near.away).toBeLessThan(0.3);
  await expect(page.locator('#truth')).toHaveText('Illustration');
  const seen = await picture(page);
  expect((await light(page, seen)).spread).toBeGreaterThan(25);

  // Then the hunter, against blue water.
  expect((await at(0.8)).away).toBeLessThan(1);
  const { red, blue } = await page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    const canvas = new OffscreenCanvas(bitmap.width, 1);
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, -Math.round(0.12 * bitmap.height));
    const { data } = context.getImageData(0, 0, bitmap.width, 1);
    let [red, blue] = [0, 0];
    for (let i = 0; i < data.length; i += 4) [red, blue] = [red + data[i]!, blue + data[i + 2]!];
    return { red, blue };
  }, [...(await picture(page))]);
  expect(blue).toBeGreaterThan(2 * red);

  await at(0.5);
  expect(Buffer.compare(await picture(page), seen)).toBe(0);
  expect(errors).toEqual([]);
});

test('the view waits at the edge of the water for the first fish that comes out of it', async ({ page }) => {
  // It is made first, and without a graphics card, a picture takes a while.
  test.slow();
  const errors = await open(page, '&history=earth&ago=375e6');
  await arrived(page);
  const at = partOf(page, 'Out of the water');
  const lagoon = await at(0.05);
  expect(lagoon.frame).toBe('close-up');
  expect(lagoon.away).toBeGreaterThan(8);
  await expect(page.locator('#truth')).toHaveText('Illustration');
  // It gulps air, and one is just above the water beside it.
  const gulp = await at(0.42);
  expect(gulp.away).toBeLessThan(1.2);
  expect(gulp.high).toBeLessThan(1);
  const seen = await picture(page);
  const { mean, spread } = await light(page, seen);
  expect(mean).toBeGreaterThan(35);
  expect(spread).toBeGreaterThan(20);

  // The same moment looks the same from the other side.
  await at(0.76);
  await at(0.42);
  expect(Buffer.compare(await picture(page), seen)).toBe(0);
  expect(errors).toEqual([]);
});

test('the view goes down into the dust until its grains are as large as boulders, and up to the first fern', async ({ page }) => {
  // A forest, two animals and thousands of grains are made first, and without a graphics card, a picture takes a while.
  test.slow();
  const errors = await open(page, '&history=earth&ago=65.99e6');
  await arrived(page);
  const at = partOf(page, 'Under the dust');
  const forest = await at(0.05);
  expect(forest.frame).toBe('close-up');
  expect(forest.away).toBeGreaterThan(8);
  await expect(page.locator('#truth')).toHaveText('Illustration');
  // The animal at its burrow, from a hand's width away.
  expect((await at(0.3)).away).toBeLessThan(0.3);
  expect((await light(page, await picture(page))).spread).toBeGreaterThan(12);
  // A grain that is less than half a millimetre wide, from a millimetre away.
  expect((await at(0.63)).away).toBeLessThan(0.0015);
  const seen = await picture(page);
  const { mean, spread } = await light(page, seen);
  expect(mean).toBeGreaterThan(12);
  expect(spread).toBeGreaterThan(15);
  // In the end, light comes through again.
  await at(0.84);
  expect((await light(page, await picture(page))).mean).toBeGreaterThan(mean);

  // The same moment looks the same from the other side.
  await at(0.63);
  expect(Buffer.compare(await picture(page), seen)).toBe(0);
  expect(errors).toEqual([]);
});

test('a link to the moment when the rock hits opens there, although the ground of today is in the way at first', async ({ page }) => {
  test.slow();
  const errors = await open(page, '&history=earth&ago=66.03e6');
  await arrived(page);
  await expect(page.locator('#history-title')).toHaveText('A rock from space');
  expect(await page.evaluate(() => window.universe!.navigator.logDistance)).toBeLessThan(6.6);
  expect(errors).toEqual([]);
});

test('the view goes to the first people, and stays until the stars are out', async ({ page }) => {
  // Six people are made first, and without a graphics card, a picture takes a while.
  test.slow();
  const errors = await open(page, '&history=earth&ago=0.4e6');
  await arrived(page);
  const at = partOf(page, 'People like us');
  const plain = await at(0.04);
  expect(plain.frame).toBe('close-up');
  expect(plain.away).toBeGreaterThan(40);
  await expect(page.locator('#truth')).toHaveText('Illustration');
  const sunset = (await light(page, await picture(page))).mean;
  // Hands that work on a stone.
  expect((await at(0.42)).away).toBeLessThan(1.2);
  const face = await at(0.75);
  expect(face.away).toBeLessThan(1.2);
  const seen = await picture(page);
  // It is dark by now, but for what the fire lights up.
  const { mean, spread } = await light(page, seen);
  expect(mean).toBeLessThan(sunset);
  expect(mean).toBeGreaterThan(12);
  expect(spread).toBeGreaterThan(15);

  // The same moment looks the same from the other side.
  await at(0.9);
  await at(0.75);
  expect(Buffer.compare(await picture(page), seen)).toBe(0);
  expect(errors).toEqual([]);
});

test('the view follows a flying reptile down to the river where Tyrannosaurus attacks', async ({ page }) => {
  // Three animals are made first, and without a graphics card, a picture takes a while.
  test.slow();
  const errors = await open(page, '&history=earth&ago=68e6');
  await arrived(page);
  const at = partOf(page, 'The last great hunter');
  const above = await at(0.05);
  expect(above.frame).toBe('close-up');
  expect(above.high).toBeGreaterThan(40);
  await expect(page.locator('#truth')).toHaveText('Illustration');
  const clash = await at(0.63);
  expect(clash.away).toBeLessThan(12);
  expect(clash.high).toBeLessThan(6);
  const seen = await picture(page);
  const { mean, spread } = await light(page, seen);
  expect(mean).toBeGreaterThan(35);
  expect(spread).toBeGreaterThan(25);

  // The same moment looks the same from the other side.
  await at(0.8);
  await at(0.63);
  expect(Buffer.compare(await picture(page), seen)).toBe(0);
  expect(errors).toEqual([]);
});

test('the view stays with mountains as they rise, from the floor of a sea to the top', async ({ page }) => {
  // All of it is made first, and without a graphics card, a picture takes a while.
  test.slow();
  const errors = await open(page, '&history=earth&ago=60e6');
  await arrived(page);
  const [meets, rise] = [partOf(page, 'India meets Asia'), partOf(page, 'The Himalayas rise')];
  const sea = await meets(0.1);
  expect(sea.frame).toBe('close-up');
  expect(sea.away).toBeGreaterThan(1e4);
  await expect(page.locator('#truth')).toHaveText('Illustration');
  const seen = await picture(page);
  expect((await light(page, seen)).spread).toBeGreaterThan(25);

  // Right in front of a shell in the rock, and in the end far above there, in front of others.
  const shell = await meets(0.66);
  expect(shell.away).toBeLessThan(8);
  expect(shell.high).toBeGreaterThan(0);
  expect(shell.high).toBeLessThan(1500);
  const top = await rise(0.72);
  await expect(page.locator('#history-title')).toHaveText('The Himalayas rise');
  expect(top.away).toBeLessThan(1.5);
  expect(top.high).toBeGreaterThan(7500);
  expect(top.high).toBeLessThan(8850);
  expect((await light(page, await picture(page))).spread).toBeGreaterThan(15);

  // The same moment looks the same from the other side.
  await meets(0.1);
  expect(Buffer.compare(await picture(page), seen)).toBe(0);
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
  // Many pictures, each of which takes a while without a graphics card.
  test.slow();
  const errors = await openAt(page, 3.5e9);
  const controls = () => page.locator('button:visible, input:visible, select:visible, a:visible').evaluateAll((all) => all.map(({ id }) => id));
  const before = await controls();
  await page.locator('#history-fold').click();
  expect(await controls()).toEqual(['history-toggle', 'history-small-pace', 'history-unfold']);
  await expect(page.locator('#history-small-age')).toHaveText('3.5 billion years');
  await expect(page.locator('#history-small-pace')).toHaveText('Read');
  // Whoever uses the keyboard goes on from the button that brings everything back.
  await expect(page.locator('#history-unfold')).toBeFocused();

  // Speed can be changed right from the small bar, or with < and >.
  await page.locator('#history-small-pace').click();
  await expect(page.locator('#history-small-paces')).toBeVisible();
  // First Escape closes the speed menu rather than unfolding everything.
  await page.keyboard.press('Escape');
  await expect(page.locator('#history-small-paces')).toBeHidden();
  await expect(page.locator('#history-small')).toBeVisible();
  await page.locator('#history-small-pace').click();
  await page.getByRole('menuitemradio', { name: 'In 30 seconds' }).click();
  await expect(page.locator('#history-small-paces')).toBeHidden();
  await expect(page.locator('#history-small-pace')).toHaveText('30 s');
  expect(await page.evaluate(() => window.universe!.history.length)).toBe(30);
  await page.keyboard.press('<');
  await expect(page.locator('#history-small-pace')).toHaveText('90 s');
  await page.keyboard.press('>');
  await expect(page.locator('#history-small-pace')).toHaveText('30 s');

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
  await expect(page.locator('#history-pace')).toHaveValue('30');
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

test('holding either edge of the view speeds up a history, and dragging still turns it', async ({ page }) => {
  test.slow();
  const errors = await open(page, '&ago=280e6&history=earth');
  await arrived(page);
  await page.locator('#history-fold').click();
  const boost = () => page.evaluate(() => ({ boost: window.universe!.history.boost, way: window.universe!.history.direction, share: window.universe!.history.share, taken: window.universe!.director.isTaken }));

  // While running forwards, holding the right edge doubles the speed without taking the view away.
  await page.evaluate(() => {
    window.universe!.history.length = 90;
    window.universe!.history.run(1);
  });
  await page.mouse.move(1220, 360);
  await page.mouse.down();
  await expect(page.locator('#history-boost')).toBeVisible();
  await expect(page.locator('#history-boost-text')).toHaveText('2×');
  await expect(page.locator('#history-edge')).toHaveAttribute('data-side', 'right');
  // Slight movement while holding keeps the view with the story instead of turning it.
  await page.mouse.move(1235, 375, { steps: 2 });
  expect(await boost()).toMatchObject({ boost: 2, way: 1, taken: false });
  const beforeHold = (await boost()).share;
  await expect.poll(async () => (await boost()).share).toBeGreaterThan(beforeHold + 0.004);
  await page.mouse.up();
  await expect(page.locator('#history-boost')).toBeHidden();
  await expect(page.locator('#history-edge')).toBeHidden();
  expect(await boost()).toMatchObject({ boost: 1, way: 1, taken: false });

  // Holding the left edge speeds up too, including backwards.
  await page.evaluate(() => window.universe!.history.run(-1));
  await page.mouse.move(60, 360);
  await page.mouse.down();
  await expect(page.locator('#history-boost')).toBeVisible();
  await expect(page.locator('#history-boost')).toHaveAttribute('data-way', 'back');
  await expect(page.locator('#history-edge')).toHaveAttribute('data-side', 'left');
  expect(await boost()).toMatchObject({ boost: 2, way: -1 });
  await page.mouse.up();
  await expect(page.locator('#history-boost')).toBeHidden();
  expect(await boost()).toMatchObject({ boost: 1, way: -1 });

  // While stopped, holding an edge runs forwards at 2x until released.
  await page.evaluate(() => window.universe!.history.run(0));
  const pausedAt = (await boost()).share;
  await page.mouse.move(1220, 360);
  await page.mouse.down();
  await expect(page.locator('#history-boost')).toBeVisible();
  await expect.poll(async () => (await boost()).share).toBeGreaterThan(pausedAt + 0.004);
  await page.mouse.up();
  await expect(page.locator('#history-boost')).toBeHidden();
  expect(await boost()).toMatchObject({ boost: 1, way: 0 });

  // Holding the middle does not speed up, and dragging from an edge immediately still turns the view.
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.waitForTimeout(350);
  await expect(page.locator('#history-boost')).toBeHidden();
  await page.mouse.up();

  const turn = () => page.evaluate(() => window.universe!.navigator.pose.orientation.toArray().join());
  const facing = await turn();
  await page.mouse.move(1220, 360);
  await page.mouse.down();
  await page.mouse.move(1100, 360, { steps: 4 });
  await page.waitForTimeout(300);
  await expect(page.locator('#history-boost')).toBeHidden();
  await page.mouse.up();
  await expect.poll(turn).not.toBe(facing);
  expect(errors).toEqual([]);
});

/** What the camera does over a whole history, as fast as it can be worked out, without waiting for pictures. */
const ride = (page: Page) =>
  page.evaluate(() => {
    const { history, director, navigator, tree } = window.universe!;
    history.length = 0;
    history.share = 0;
    director.arrive();
    history.run(1);
    const facing = () => tree.rotation(navigator.pose.frame, tree.get('universe')).multiply(navigator.pose.orientation);
    const seconds = 0.05;
    let [turn, zoom, all] = [0, 0, 0];
    let [before, log] = [facing(), navigator.logDistance];
    const logs = [log];
    while (history.direction !== 0 && all < 1500) {
      history.advance(seconds, true);
      director.update(seconds);
      navigator.update(seconds);
      const [now, near] = [facing(), navigator.logDistance];
      if (all > 0) {
        turn = Math.max(turn, (before.angleTo(now) * 180) / Math.PI / seconds);
        zoom = Math.max(zoom, Math.abs(near - log) / seconds);
      }
      [before, log, all] = [now, near, all + seconds];
      logs.push(near);
    }
    return { turn, zoom, minutes: all / 60, from: Math.min(...logs), to: Math.max(...logs) };
  });

for (const [name, link, decades] of [['universe', '&age=1e9', 1], ['Milky Way', '&age=1e9&history=milky-way', 1.2], ['Solar System', '&age=1e5&history=solar-system', 3.5], ['Earth', '&ago=4.5e9&history=earth', 0.9]] as const) {
  test(`the view follows the history of the ${name} by itself, and never jumps`, async ({ page }) => {
    const errors = await open(page, link);
    await arrived(page);
    const { turn, zoom, minutes, from, to } = await ride(page);
    // It may turn by 40 degrees and go in or out by two and a half powers of ten in a second, and a little more while what it goes to moves by itself.
    expect(turn).toBeLessThan(60);
    expect(zoom).toBeLessThan(3.5);
    expect(to - from).toBeGreaterThan(decades);
    expect(minutes).toBeGreaterThan(3.5);
    expect(minutes).toBeLessThan(17);
    expect(errors).toEqual([]);
  });
}

test('whoever turns the view has it until the next step, or for good', async ({ page }) => {
  const errors = await open(page, '&ago=280e6&history=earth');
  await arrived(page);
  const follow = page.locator('#history-follow');
  const taken = () => page.evaluate(() => window.universe!.director.isTaken);
  await expect(follow).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(640, 200);
  await page.mouse.wheel(0, 300);
  await expect(follow).toHaveAttribute('aria-pressed', 'false');
  expect(await taken()).toBe(true);
  // The same step goes on, and then the next one begins.
  await page.evaluate(() => void (window.universe!.history.share += 0.002));
  await page.waitForTimeout(300);
  expect(await taken()).toBe(true);
  await page.getByRole('button', { name: 'Next chapter' }).click();
  await expect.poll(taken).toBe(false);
  await expect(follow).toHaveAttribute('aria-pressed', 'true');

  await follow.click();
  await expect(follow).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Next chapter' }).click();
  await page.waitForTimeout(500);
  expect(await taken()).toBe(true);
  await follow.click();
  await expect.poll(taken).toBe(false);
  expect(errors).toEqual([]);
});

test('while it runs and nobody moves, only the view and the words are left', async ({ page }) => {
  const errors = await open(page, '&ago=280e6&history=earth');
  await arrived(page);
  await expect(page.locator('#history-title')).toHaveText('Pangaea');
  await expect(page.locator('#history-why-text')).toContainText('swallowed one by one');
  const shows = (id: string) => page.locator(id).evaluate((part) => Number(getComputedStyle(part).opacity));
  await page.keyboard.press('t');
  await expect.poll(() => shows('#history-controls'), { timeout: 15_000 }).toBe(0);
  expect(await shows('#top')).toBe(0);
  expect(await shows('#history-told')).toBe(1);
  // The words are lower than the middle of the view, which has gone down again.
  expect(await page.evaluate(() => innerHeight / 2 - window.universe!.renderer.lift)).toBeGreaterThan(200);
  await page.mouse.move(600, 210);
  await expect.poll(() => shows('#history-controls')).toBe(1);
  await page.keyboard.press('t');
  await page.waitForTimeout(4500);
  // Nothing goes away while time stands still.
  expect(await shows('#history-controls')).toBe(1);
  expect(errors).toEqual([]);
});

test('with less motion, the view changes at once and nothing starts by itself', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '&ago=280e6&history=earth');
  await arrived(page);
  expect((await state(page)).way).toBe(0);
  const log = await page.evaluate(() => {
    const { history, director, navigator } = window.universe!;
    history.share = 0;
    director.update(0.016);
    return { rests: director.rests, log: navigator.logDistance };
  });
  expect(log.rests).toBe(true);
  expect(log.log).toBeCloseTo(6.75, 1);
});

const { defaultBrowserType: _, ...phone } = devices['Pixel 7'];
test.describe('on a phone', () => {
  test.use(phone);
  for (const [name, viewport] of Object.entries({ small: { width: 320, height: 568 }, tall: { width: 412, height: 839 }, sideways: { width: 863, height: 360 } })) {
    for (const story of ['universe', 'galaxy', 'system', 'earth'] as const) {
      test(`the history of the ${story} fits on a ${name} one`, async ({ page }) => {
        await page.setViewportSize(viewport);
        const errors = await openAt(page, 3.5e9);
        const drawn = (await state(page)).drawn;
        expect(drawn).toBeGreaterThan(0);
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
        expect(errors).toEqual([]);
      });
    }

    test(`what happens, why, and nothing but the view fit on a ${name} one`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const errors = await openAt(page, 3.5e9);
      await page.evaluate(() => window.universe!.history.run(0));
      // There is only room for what happens or for why. It goes over by itself, or by a tap.
      if (name !== 'sideways') {
        const why = page.locator('#history-why');
        await page.evaluate(() => void (window.universe!.history.share = 0.4));
        const first = await why.isVisible();
        await page.locator('#history-other').tap();
        await expect(why).toBeVisible({ visible: !first });
        await expect(page.locator('#history-what')).toBeVisible({ visible: first });
      }
      // With everything folded away, what is left fits too, including the speed menu.
      await page.locator('#history-fold').tap();
      const bar = (await page.locator('#history-small').boundingBox())!;
      expect(bar.x).toBeGreaterThan(0);
      expect(bar.x + bar.width).toBeLessThan(viewport.width);
      expect(bar.y + bar.height).toBeLessThan(viewport.height);
      expect(bar.height).toBeLessThan(60);
      await page.locator('#history-small-pace').tap();
      const menu = (await page.locator('#history-small-paces').boundingBox())!;
      expect(menu.x).toBeGreaterThan(0);
      expect(menu.y).toBeGreaterThan(0);
      expect(menu.x + menu.width).toBeLessThan(viewport.width);
      await page.getByRole('menuitemradio', { name: 'In 90 seconds' }).tap();
      await expect(page.locator('#history-small-pace')).toHaveText('90 s');
      await page.locator('#history-unfold').tap();
      await expect(page.locator('#history-slider')).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
});

for (const [name, viewport] of Object.entries({ small: { width: 320, height: 568 }, tall: { width: 412, height: 839 }, sideways: { width: 863, height: 360 } })) {
  test(`on a ${name} phone, what zooms and helps is at the top right while a history runs, and works at the first tap`, async ({ browser }) => {
    const context = await browser.newContext({ ...phone, viewport });
    const page = await context.newPage();
    const errors = await open(page, '&ago=280e6&history=earth');
    await arrived(page);
    await page.getByRole('button', { name: 'lietuviškai' }).tap();
    const boxes = () => page.evaluate(() => ['top', 'help', 'zoom-in', 'zoom-out'].map((id) => document.getElementById(id)!.getBoundingClientRect().toJSON() as DOMRect));
    await expect(page.locator('#zoom-in')).toContainText('Pritraukti');
    await expect(page.locator('#help')).toContainText('Pagalba');
    const awake = await boxes();
    await page.evaluate(() => window.universe!.history.run(1));
    await page.locator('#history-title').tap();
    await expect(page.locator('body')).toHaveClass(/quiet/, { timeout: 15_000 });
    const [top, help, closer, away] = (await boxes()) as [DOMRect, DOMRect, DOMRect, DOMRect];
    expect([top, help, closer, away]).toEqual(awake);
    expect(help.right).toBeLessThan(closer.left);
    expect(closer.right).toBeLessThan(away.left);
    expect(viewport.width - away.right).toBeLessThan(20);
    expect(away.bottom).toBeLessThan(125);
    expect(top.bottom <= help.top || top.right <= help.left).toBe(true);
    await page.screenshot({ path: `test-results/stations/history-quiet-${viewport.width}.png` });
    await page.locator('#help').tap();
    await expect(page.locator('body')).toHaveClass(/help/);
    await page.screenshot({ path: `test-results/stations/history-help-${viewport.width}.png` });
    const about = (await page.locator('#about').boundingBox())!;
    expect(about.y).toBeGreaterThanOrEqual(away.bottom);
    const hint = (await page.locator('#hint').boundingBox())!;
    expect(hint.y >= about.y + about.height || hint.x + hint.width <= about.x).toBe(true);
    await page.locator('#help').tap();
    await expect(page.locator('#about')).toBeHidden();
    expect(errors).toEqual([]);
    await context.close();
  });
}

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
