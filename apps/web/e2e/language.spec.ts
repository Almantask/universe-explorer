import { expect, test } from '@playwright/test';
import { open, settled } from './helpers';

test('one button puts everything into Lithuanian and back, and the page remembers it', async ({ page }) => {
  const errors = await open(page, '#at=mars&look=0.5,0.3,2e7');
  await settled(page);
  const button = page.locator('#language');
  const card = page.locator('#card');
  await page.locator('#focus-name').click();
  await expect(card).toContainText('A planet, where it is at this moment');
  await expect(page.locator('#card-explanation')).toContainText('rust');
  const more = page.locator('#card-more a');
  await expect(more).toHaveAttribute('href', /^https:\/\/en\.wikipedia\.org\/wiki\//);

  await button.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'lt');
  await expect(button.locator('.chosen')).toHaveText('LT');
  await expect(page.locator('#card-title')).toHaveText('Marsas');
  await expect(card).toContainText('Planeta ten, kur yra šią akimirką');
  await expect(page.locator('#card-explanation')).toContainText('rūd');
  await expect(more).toHaveText('Daugiau Vikipedijoje');
  await expect(more).toHaveAttribute('href', /^https:\/\/lt\.wikipedia\.org\/wiki\//);
  await expect(page.locator('#focus-name')).toHaveText('Marsas');
  await expect(page.locator('#distance')).toHaveText('20 000 km');
  await expect(page.locator('#hint')).toContainText('Vilkite, kad suktumėte');
  await page.screenshot({ path: 'test-results/stations/mars-lt.png' });

  // Things are found by what they are called in either language, and lead to the same place.
  const box = page.getByRole('combobox', { name: 'Paieška' });
  await box.fill('saturn');
  await expect(page.getByRole('option').first()).toHaveText('Saturnas Planeta');
  await box.press('Enter');
  await expect(page.locator('#focus-name')).toHaveText('Saturnas');
  await expect(page.locator('#place')).toHaveText('Saturnas');

  // The next visit starts in the language that was chosen.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'lt');
  await expect(page.locator('#copy-link')).toHaveAccessibleName('Kopijuoti nuorodą');
  await expect(page.locator('#focus-name')).toHaveText('Marsas');
  await button.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#focus-name')).toHaveText('Mars');
  await expect(page.locator('#hint')).toContainText('Drag to turn');
  expect(errors).toEqual([]);
});

test.describe('for people whose browser asks for Lithuanian', () => {
  test.use({ locale: 'lt-LT' });

  test('it is there from the start, and links mean the same to everybody', async ({ page }) => {
    const errors = await open(page, '#vilnius');
    await expect(page.locator('html')).toHaveAttribute('lang', 'lt');
    await expect(page.locator('#focus-name')).toHaveText('Signatarų namai');
    await page.locator('#copy-link').click();
    await expect.poll(() => new URL(page.url()).hash).toContain('House%20of%20Signatories');
    expect(errors).toEqual([]);
  });
});
