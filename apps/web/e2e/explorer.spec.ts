import { expect, test, type Page } from '@playwright/test';
import { SOURCES } from '../src/credits';
import { open, settled, TIME } from './helpers';

/** Where an object with a name on the screen is drawn. */
async function find(page: Page, name: string): Promise<{ x: number; y: number }> {
  // Names follow the view one frame later.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const box = (await page.locator('.label.object', { hasText: name }).boundingBox())!;
  return { x: box.x - 10, y: box.y + 30 };
}

const mode = (page: Page) => page.evaluate(() => window.universe!.navigator.mode);
const focus = (page: Page) => page.locator('#focus-name');
const card = (page: Page) => page.getByRole('complementary');

test('a click says what something is, how real it is and who measured it', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => window.universe!.navigator.jumpTo(12.6));
  const { x, y } = await find(page, 'Jupiter');
  await page.mouse.click(x, y);
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('Jupiter');
  await expect(card(page)).toContainText('Partly drawn in');
  await expect(card(page).getByRole('link', { name: 'Solar System Scope' })).toHaveAttribute('href', 'https://www.solarsystemscope.com/textures/');
  await expect(page.locator('.label.picked')).toBeVisible();
  // Only asking moves nothing.
  await expect(focus(page)).toHaveText('the Rembrandt House');

  await card(page).getByRole('button', { name: 'Go there' }).click();
  await expect(focus(page)).toHaveText('Jupiter');
  await expect(page.locator('#place')).toHaveText('Jupiter');
  await page.screenshot({ path: 'test-results/stations/card-jupiter.png' });

  // Escape closes the card first, and only then lets go of the planet.
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  expect(await mode(page)).toBe('orbit');
  await page.keyboard.press('Escape');
  await expect.poll(() => mode(page)).toBe('fly');

  // A drag is not a click, and neither is the first half of a double-click.
  await page.keyboard.press('KeyH');
  await page.evaluate(() => window.universe!.navigator.jumpTo(12.6));
  const from = await find(page, 'Jupiter');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y, { steps: 4 });
  await page.mouse.up();
  const now = await find(page, 'Jupiter');
  await page.mouse.dblclick(now.x, now.y);
  await expect(focus(page)).toHaveText('Jupiter');
  await page.waitForTimeout(400);
  await expect(card(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test('the keyboard can ask about the focus and read the answer', async ({ page }) => {
  const errors = await open(page, '#amsterdam');
  await page.evaluate(() => window.universe!.navigator.jumpTo(1.5));
  await settled(page);
  await page.keyboard.press('KeyI');
  const title = card(page).getByRole('heading', { level: 2 });
  await expect(title).toHaveText('The Rembrandt House');
  await expect(title).toBeFocused();
  for (const source of ['Overture Maps', 'Actueel_orthoHR aerial photos', 'Terrain Tiles']) await expect(card(page).getByRole('link', { name: source })).toBeVisible();
  await expect(card(page)).toContainText(/Height\d+(\.\d)? mRoof[a-z]/);
  await page.screenshot({ path: 'test-results/stations/card-house.png' });
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await expect(page.locator('#view')).toBeFocused();
  // The name in the panel does the same for a mouse.
  await focus(page).click();
  await expect(title).toHaveText('The Rembrandt House');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(card(page)).toBeHidden();
  expect(errors).toEqual([]);
});

/** The share of pixels that clearly differ between two pictures. */
const difference = (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(
    async (pictures) => {
      const [one, two] = await Promise.all(
        pictures.map(async (data) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
          context.drawImage(bitmap, 0, 0);
          return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
        }),
      );
      let changed = 0;
      for (let i = 0; i < one!.length; i += 4) if (Math.abs(one![i]! - two![i]!) + Math.abs(one![i + 1]! - two![i + 1]!) + Math.abs(one![i + 2]! - two![i + 2]!) > 90) changed++;
      return changed / (one!.length / 4);
    },
    [a.toString('base64'), b.toString('base64')],
  );

for (const [name, go] of Object.entries<(page: Page) => Promise<void>>({
  Saturn: async (page) => {
    await page.evaluate(() => {
      const { navigator, world } = window.universe!;
      navigator.focusOn(world.focusOnBody(world.bodies.find((body) => body.name === 'Saturn')!));
      navigator.jumpTo(8.7);
      navigator.turnBy(0.8, 0.4);
    });
    await expect(page.locator('#place')).toHaveText('Saturn');
  },
  'a walk past the Rembrandt House': async (page) => {
    await page.evaluate(() => window.universe!.navigator.jumpTo(1));
    await settled(page);
    await page.keyboard.down('KeyQ');
    await expect.poll(() => mode(page), { timeout: 25_000 }).toBe('walk');
    await page.keyboard.up('KeyQ');
    await page.keyboard.press('KeyN');
  },
})) {
  test(`a copied link reopens the same view: ${name}`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const errors = await open(page, '#amsterdam');
    await go(page);
    // Until the view has come to rest.
    await page.waitForTimeout(1500);
    await settled(page);
    await page.getByRole('button', { name: 'Copy link' }).click();
    await expect(page.locator('#message')).toHaveText('Link copied');
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toBe(page.url());
    expect(link).toContain('?time=2027-06-01T10:00:00.000Z#at=');
    const before = await page.locator('#view').screenshot();

    const other = await context.newPage();
    const otherErrors = await open(other, new URL(link).hash);
    await expect(focus(other)).toHaveText((await focus(page).textContent())!);
    await settled(other);
    await expect(other.locator('#message')).toHaveText('');
    expect(await mode(other)).toBe(await mode(page));
    await other.waitForTimeout(500);
    await settled(other);
    const after = await other.locator('#view').screenshot({ path: `test-results/stations/link-${name.split(' ').at(-1)!.toLowerCase()}.png` });
    // The labels and the panel are in the picture too, and say the same.
    expect(await difference(other, before, after)).toBeLessThan(0.01);
    expect([...errors, ...otherErrors]).toEqual([]);
  });
}

test('a link opened in the page flies there, and a bad one says what is wrong', async ({ page }) => {
  const errors = await open(page);
  const message = page.locator('#message');
  await page.goto(`/${TIME}#at=gaia:5853498713190525696&look=0.3,0.2,1.2e9`);
  await expect(focus(page)).toHaveText('Proxima Centauri');
  await expect(page.locator('#distance')).toHaveText('1.2 million km');
  await expect(message).toHaveText('');
  await page.goto(`/${TIME}#at=gaia:123456789012&look=0.3,0.2,1.2e9`);
  await expect(message).toHaveText('The star in this link is not among the ones here.');
  await page.goto(`/${TIME}#at=mars&look=nonsense`);
  await expect(message).toHaveText('This link is damaged, so its view cannot be shown.');
  await expect(focus(page)).toHaveText('Proxima Centauri');
  // The way back goes to the view before, as in any other page.
  await page.goto(`/${TIME}#at=mars&look=0.5,0.3,2e7`);
  await expect(focus(page)).toHaveText('Mars');
  expect(errors).toEqual([]);
});

test('the page credits what is in view, and lists all credits in a window', async ({ page }) => {
  const errors = await open(page, '#amsterdam');
  const credits = page.locator('#credits');
  await expect(credits).toContainText('DESI Collaboration');
  await expect(credits).not.toContainText('Beeldmateriaal');
  await expect(page.locator('#scale-text')).toHaveText('200 million light-years at the Rembrandt House');
  await page.evaluate(() => window.universe!.navigator.jumpTo(1.5));
  await settled(page);
  for (const credit of ['© Beeldmateriaal.nl', '© OpenStreetMap contributors, Microsoft, Google, Overture Maps', 'Terrain Tiles']) await expect(credits.getByRole('link', { name: credit, exact: true })).toBeVisible();
  await expect(credits).not.toContainText('DESI Collaboration');
  await expect(page.locator('#truth')).toHaveText('Partly drawn in');
  await expect(page.locator('#scale-text')).toHaveText('5 m at the Rembrandt House');
  // 31.6 m away, with a 60° view that is 720 pixels high.
  expect((await page.locator('#scale').boundingBox())!.width).toBeCloseTo((5 * 360) / Math.tan(Math.PI / 6) / 10 ** 1.5, 0);

  await page.getByRole('button', { name: 'All credits' }).click();
  const all = page.getByRole('dialog', { name: 'Credits and licences' });
  await expect(all.getByRole('listitem')).toHaveCount(Object.keys(SOURCES).length);
  await expect(all.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.screenshot({ path: 'test-results/stations/credits.png' });
  // Keys for the view do nothing behind the window.
  await page.keyboard.press('KeyW');
  await page.keyboard.press('Escape');
  await expect(all).toBeHidden();
  expect(await mode(page)).toBe('orbit');
  expect(errors).toEqual([]);
});

test('everything fits in a narrow window, and explains itself on request', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const errors = await open(page, '#amsterdam');
  await page.evaluate(() => window.universe!.navigator.jumpTo(1.5));
  await settled(page);
  const boxes = async (...names: string[]) => Promise.all(names.map(async (name) => ({ name, ...(await page.locator(name).boundingBox())! })));
  await expect(page.locator('#about')).toBeHidden();
  await page.getByRole('button', { name: 'Help' }).click();
  await expect(page.locator('#hint')).toContainText('scroll to zoom');
  const parts = await boxes('#top', '#about', '#tools', '#hint', '#readout');
  await page.screenshot({ path: 'test-results/stations/phone.png' });
  for (const { name, x, y, width, height } of parts) {
    expect(x, name).toBeGreaterThanOrEqual(0);
    expect(x + width, name).toBeLessThanOrEqual(375);
    expect(y + height, name).toBeLessThanOrEqual(812);
  }
  for (let i = 1; i < parts.length; i++) expect(parts[i]!.y, `${parts[i]!.name} below ${parts[i - 1]!.name}`).toBeGreaterThanOrEqual(parts[i - 1]!.y + parts[i - 1]!.height);
  await page.getByRole('button', { name: 'Help' }).click();
  await focus(page).click();
  const [about] = await boxes('#card');
  await page.screenshot({ path: 'test-results/stations/phone-card.png' });
  expect(about!.x).toBeGreaterThanOrEqual(0);
  expect(about!.x + about!.width).toBeLessThanOrEqual(375);
  // The middle stays free, for whatever it is about.
  expect(about!.y + about!.height).toBeLessThan(812 / 2);
  expect(errors).toEqual([]);
});

/** How many places on the screen are lit, and how many of a sample of them nobody can say anything about. */
async function silence(page: Page, name: string, go: () => void): Promise<{ lit: number; share: number }> {
  await page.evaluate(go);
  await page.waitForTimeout(900);
  await settled(page);
  const { lit, sample, silent } = await page.evaluate(() => {
    const { world, navigator, renderer, draw } = window.universe!;
    const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
    const { width, height } = renderer.view;
    const context = new OffscreenCanvas(width, height).getContext('2d')!;
    // The picture is only there to be read right after drawing it.
    draw(navigator.pose);
    context.drawImage(canvas, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);
    const lit: [number, number][] = [];
    for (let y = 5; y < height; y += 11) {
      for (let x = 5; x < width; x += 11) {
        const i = (y * width + x) * 4;
        if (data[i]! + data[i + 1]! + data[i + 2]! >= 150) lit.push([x, y]);
      }
    }
    // Each question takes a while where there are millions of dots, so spread some out over the screen.
    const step = Math.max(1, lit.length / 120);
    const sample = lit.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step));
    const silent = sample.filter(([x, y]) => !world.pick(navigator.pose, renderer.view, x, y) && !world.backdrop(navigator.pose, renderer.view, x, y));
    return { lit, sample, silent };
  });
  console.log(`${name}: ${silent.length} of ${sample.length} lit places say nothing ${silent.slice(0, 6).join(' ')}`);
  return { lit: lit.length, share: silent.length / sample.length };
}

const VIEWS: Record<string, Record<string, () => void>> = {
  far: {
    'the edge of the universe': () => window.universe!.navigator.jumpTo(26.5),
    'the cosmic web': () => window.universe!.navigator.jumpTo(24.5),
    'the Milky Way': () => {
      const { navigator, world } = window.universe!;
      navigator.travelTo(world.focusOnMilkyWay(), 21.2, world.aboveMilkyWay());
      navigator.jumpTo(21.2);
    },
    'the Milky Way from the side': () => window.universe!.navigator.turnBy(0, -2),
    'the stars around': () => window.universe!.navigator.jumpTo(18.5),
  },
  near: {
    Saturn: () => {
      const { navigator, world } = window.universe!;
      const saturn = world.bodies.find(({ name }) => name === 'Saturn')!;
      navigator.travelTo(world.focusOnBody(saturn), 8.8, world.litSide(saturn));
      navigator.jumpTo(8.8);
    },
    Earth: () => {
      const { navigator, world } = window.universe!;
      const earth = world.bodies.find(({ name }) => name === 'Earth')!;
      navigator.travelTo(world.focusOnBody(earth), 7.4, world.litSide(earth));
      navigator.jumpTo(7.4);
    },
    'the street': () => {
      window.universe!.navigator.goHome();
      window.universe!.navigator.jumpTo(1.6);
    },
  },
};
for (const [range, views] of Object.entries(VIEWS)) {
  test(`whatever is lit on the screen can say what it is (${range})`, async ({ page }) => {
    const errors = await open(page, '#amsterdam');
    for (const [name, go] of Object.entries(views)) {
      const { lit, share } = await silence(page, name, go);
      expect(lit, name).toBeGreaterThanOrEqual(10);
      expect(share, name).toBeLessThan(0.01);
    }
    expect(errors).toEqual([]);
  });
}
