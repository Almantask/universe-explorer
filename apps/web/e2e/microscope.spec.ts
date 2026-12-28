import { expect, test, type Page } from '@playwright/test';
import { open, settled, THINGS } from './helpers';

const labels = (page: Page) => page.locator('.label.thing:visible');
const focusName = (page: Page) => page.locator('#focus-name');
const zoom = (page: Page, log: number) => page.evaluate((to) => window.universe!.navigator.jumpTo(to), log);

async function find(page: Page, text: string): Promise<void> {
  const box = page.getByRole('combobox', { name: 'Search' });
  await box.fill(text);
  await expect(page.getByRole('option').first()).toBeVisible();
  await box.press('Enter');
}

test('things to zoom into are only at the homestead, and Microscope under the search leads there', async ({ page }) => {
  const fetched: string[] = [];
  page.on('request', (request) => request.url().includes('/things/') && fetched.push(request.url()));
  const errors = await open(page);
  // Not at any of the cities.
  for (const [city, home] of [['amsterdam', 'the Rembrandt House'], ['vilnius', 'the House of Signatories'], ['birstonas', "St Anthony's Church"], ['plunge', 'the Oginski Palace']] as const) {
    await page.evaluate((name) => (location.hash = `#${name}`), city);
    await expect(focusName(page)).toHaveText(home);
    await zoom(page, 1.6);
    await settled(page);
    await page.waitForTimeout(300);
    await expect(labels(page), city).toHaveCount(0);
  }
  expect(fetched).toEqual([]);

  // One of the places in the menu.
  await expect(page.getByRole('navigation', { name: 'Places' }).getByRole('button')).toHaveText(['Universe', 'Earth', 'Molecules', 'History']);
  await page.getByRole('navigation', { name: 'Places' }).getByRole('button', { name: 'Molecules' }).click();
  await expect(focusName(page)).toHaveText('the homestead');
  await expect.poll(() => page.evaluate(() => window.universe!.navigator.logDistance), { timeout: 25_000 }).toBeLessThan(1.6);
  await settled(page);
  await expect(labels(page)).toHaveCount(THINGS.length);
  await expect(page.locator('#truth')).toHaveText('Illustration');
  expect(new URL(page.url()).hash).toBe('#microscope');
  await page.screenshot({ path: 'test-results/stations/homestead.png' });

  // Its card says that it is made up.
  await page.locator('#focus-name').click();
  await expect(page.locator('#card')).toContainText('made up');
  expect(errors).toEqual([]);
});

test('a search for a quark goes there from a city, and the card says how large one can be at most', async ({ page, context }) => {
  const errors = await open(page, '#vilnius');
  await find(page, 'quark');
  await expect(focusName(page)).toHaveText(/^(an up|a down) quark$/);
  await expect.poll(() => page.evaluate(() => window.universe!.navigator.logDistance), { timeout: 30_000 }).toBeLessThan(-16);
  await settled(page);
  await expect(page.locator('#distance')).toHaveText(/ am$/);
  await expect(page.locator('#truth')).toHaveText('Illustration');
  const name = (await focusName(page).textContent())!;
  await focusName(page).click();
  const card = page.locator('#card');
  await expect(page.locator('#card-title')).toHaveText(/^(Up|Down) quark$/);
  await expect(card).toContainText('0.86 am');
  await expect(card.getByRole('link').first()).toHaveAttribute('href', /^https:/);
  await page.screenshot({ path: 'test-results/stations/card-quark.png' });

  // A link leads back to the same one.
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect.poll(() => page.url()).toContain(',quark,');
  const { hash } = new URL(page.url());
  await page.goto('about:blank');
  expect(await open(page, hash)).toEqual([]);
  await expect(focusName(page)).toHaveText(name);
  await expect(page.locator('#distance')).toHaveText(/ am$/);
  expect(errors).toEqual([]);
});

test('protons, neutrons and electrons can be asked about and gone to', async ({ page }) => {
  const errors = await open(page, '#microscope');
  await find(page, 'nucleus of an atom');
  await expect(focusName(page)).toHaveText('the nucleus of a sodium atom');
  await expect.poll(() => page.evaluate(() => window.universe!.navigator.logDistance), { timeout: 30_000 }).toBeLessThan(-12.5);
  await settled(page);
  const seen = new Set<string>();
  const title = page.locator('#card-title');
  for (const [dx, dy] of [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40], [30, 30], [-30, -30]] as const) {
    await page.mouse.click(640 + dx, 360 + dy);
    await page.waitForTimeout(400);
    // There are gaps between them too.
    await expect(title).toHaveText(/^(Proton|Neutron|Nucleus of sodium)$/);
    seen.add((await title.textContent())!);
  }
  expect([...seen]).toEqual(expect.arrayContaining(['Neutron', 'Proton']));
  while (!/^(Proton|Neutron)$/.test((await title.textContent())!)) {
    await page.mouse.click(640, 360);
    await page.waitForTimeout(400);
  }
  await page.screenshot({ path: 'test-results/stations/card-nucleus.png' });
  await page.locator('#card').getByRole('button', { name: 'Go there' }).click();
  await expect(focusName(page)).toHaveText(/^a (proton|neutron)$/);

  await find(page, 'electron');
  await expect(focusName(page)).toHaveText('an electron');
  await expect.poll(() => page.evaluate(() => window.universe!.navigator.logDistance), { timeout: 30_000 }).toBeLessThan(-16);
  await expect(page.locator('#distance')).toHaveText(/ am$/);

  // And back to a city, where none of it is left.
  await page.evaluate(() => (location.hash = '#plunge'));
  await expect(focusName(page)).toHaveText('the Oginski Palace');
  await expect.poll(() => page.evaluate(() => Math.abs(window.universe!.navigator.logDistance - 1.8)), { timeout: 30_000 }).toBeLessThan(0.4);
  await settled(page);
  await expect(labels(page)).toHaveCount(0);
  expect(await page.evaluate(() => window.universe!.tree.all().map(({ id }) => id).filter((id) => ['atom', 'nucleus', 'smallest'].includes(id)))).toEqual([]);
  expect(errors).toEqual([]);
});
