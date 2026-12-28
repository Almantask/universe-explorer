import { expect, test } from '@playwright/test';
import { open, settled } from './helpers';

test('search finds a planet, a star, a constellation and a town, and goes there', async ({ page }) => {
  const errors = await open(page);
  const box = page.getByRole('combobox', { name: 'Search' });
  const options = page.getByRole('option');
  const focus = page.locator('#focus-name');

  // From the keyboard alone. The keys that move the camera do nothing while typing.
  await page.keyboard.press('/');
  await expect(box).toBeFocused();
  await page.keyboard.type('saw');
  expect(await page.evaluate(() => window.universe!.navigator.mode)).toBe('orbit');
  await box.fill('satu');
  await expect(options.first()).toHaveText(/^Saturn/);
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(focus).toHaveText('Saturn');
  await expect(page.locator('#place')).toHaveText('Saturn');
  await expect(box).toHaveValue('');
  await expect(page.locator('#view')).toBeFocused();

  // A moon, and a crater on an asteroid, seen from near enough to fill the view.
  await box.fill('encel');
  await expect(options.first()).toHaveText('Enceladus Moon of Saturn');
  await page.keyboard.press('Enter');
  await expect(focus).toHaveText('Enceladus');
  await box.fill('bright spots of cer');
  await expect(options.first()).toHaveText('Occator Crater on Ceres, 92 km across', { timeout: 20_000 });
  await page.keyboard.press('Enter');
  await expect(focus).toHaveText('Occator');
  await expect(page.locator('#place')).toHaveText('Ceres');

  await box.fill('tau cet');
  await expect(options.first()).toHaveText('Tau Ceti Star in Cetus, with 3 known planets', { timeout: 20_000 });
  await options.first().click();
  await expect(focus).toHaveText('Tau Ceti');
  await expect(page.locator('#place')).toHaveText('Tau Ceti');

  await box.fill('orion');
  await page.keyboard.press('Enter');
  await expect(focus).toHaveText('Earth');
  await settled(page);
  await expect(page.locator('.label.figure', { hasText: /^Orion$/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/stations/search-orion.png' });

  // Escape closes the list, and the arrow keys open it and move through it.
  await box.fill('paris');
  await expect(options.nth(1)).toHaveText('Paris TX, United States');
  await page.keyboard.press('Escape');
  await expect(options).toHaveCount(0);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(box).toHaveAttribute('aria-activedescendant', 'search-result-1');

  await box.fill('kaunas');
  await expect(options).toHaveText(['Kaunas Lithuania']);
  await page.keyboard.press('Enter');
  await expect(focus).toHaveText('Kaunas');
  await expect(page).toHaveURL(/#54\.9\d*,23\.9\d*,\d+$/);
  expect(errors).toEqual([]);
});

test('search takes star numbers, and says when it finds nothing', async ({ page }) => {
  const errors = await open(page);
  const box = page.getByRole('combobox', { name: 'Search' });
  const note = page.locator('#search-note');
  await box.fill('Gaia DR4 5853498713190525696');
  await page.keyboard.press('Enter');
  await expect(page.locator('#focus-name')).toHaveText('Proxima Centauri');
  await box.fill('123456789012');
  await page.keyboard.press('Enter');
  await expect(note).toHaveText('Gaia DR4 123456789012 is not among the stars here.');
  await box.fill('qwxz');
  await expect(note).toContainText('Nothing found');
  await expect(box).toHaveAttribute('aria-expanded', 'false');
  expect(errors).toEqual([]);
});

test('Birštonas and Plungė can be reached by address and by name', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => (location.hash = '#birstonas'));
  await expect(page.locator('#focus-name')).toHaveText("St Anthony's Church");
  await page.getByRole('combobox', { name: 'Search' }).fill('plunge');
  await expect(page.getByRole('option')).toHaveText(['Plungė City']);
  await page.getByRole('option').click();
  await expect(page.locator('#focus-name')).toHaveText('the Oginski Palace');
  await expect(page).toHaveURL(/#plunge$/);
  await page.goBack();
  await expect(page.locator('#focus-name')).toHaveText("St Anthony's Church");
  expect(errors).toEqual([]);
});


test('the menu leads to the universe, the Earth, molecules and history', async ({ page }) => {
  const errors = await open(page);
  const menu = page.getByRole('navigation', { name: 'Places' });
  const focus = page.locator('#focus-name');
  const log = () => page.evaluate(() => window.universe!.navigator.logDistance);
  await menu.getByRole('button', { name: 'Earth' }).click();
  await expect(focus).toHaveText('Earth');
  await expect.poll(log).toBeLessThan(7.6);
  // Again and again, although the address stays the same.
  for (const _ of [1, 2]) {
    await menu.getByRole('button', { name: 'Molecules' }).click();
    await expect(focus).toHaveText('the homestead');
    await expect.poll(log).toBeLessThan(1.6);
    await menu.getByRole('button', { name: 'Universe' }).click();
    await expect(focus).toHaveText('the Milky Way');
    await expect.poll(log).toBeGreaterThan(25);
  }
  await menu.getByRole('button', { name: 'History' }).click();
  await expect(page.locator('#history')).toBeVisible();
  // A place leaves it again.
  await menu.getByRole('button', { name: 'Earth' }).click();
  await expect(page.locator('#history')).toBeHidden();
  expect(errors).toEqual([]);
});
