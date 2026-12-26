import { devices, expect, test, type Page } from '@playwright/test';
import { open } from './helpers';

const { defaultBrowserType: _, ...phone } = devices['Pixel 7'];

const toggle = (page: Page) => page.getByRole('button', { name: 'Facts' });
const title = (page: Page) => page.locator('#facts-place');
const text = (page: Page) => page.locator('#facts-text');
/** Lets the panel live through so many seconds at once, without drawing them. */
const wait = (page: Page, seconds: number) =>
  page.evaluate((seconds) => {
    const { facts, navigator } = window.universe!;
    for (let i = 0; i < seconds * 20; i++) facts.update(0.05, navigator.pose);
  }, seconds);
/** Goes somewhere at once, from so many metres away. */
const go = (page: Page, search: { body?: string; thing?: string; landmark?: [number, number, string] }, metres: number) =>
  page.evaluate(
    ({ search, metres }) => {
      const { world, navigator, earth } = window.universe!;
      const thing = world.garden!.get(search.thing ?? '');
      const [latitude = 0, longitude = 0, name] = search.landmark ?? [];
      navigator.focusOn(
        thing ? world.focusOnPlace({ kind: 'thing', thing, atom: null }) : name ? world.focusOn(earth.spotAt({ latitude, longitude }), name) : world.focusOnBody(world.bodies.find((body) => body.name === search.body)!),
      );
      navigator.jumpTo(Math.log10(metres));
    },
    { search, metres },
  );

test('facts are off at first, and then tell about wherever one is', async ({ page }) => {
  await open(page, '#at=mars&look=0.5,0.2,1e7');
  await expect(text(page)).toBeHidden();
  await toggle(page).click();
  await expect(title(page)).toHaveText('Mars');
  await expect(text(page)).toHaveText(/\w.{20}/);

  // One after the other by itself, and none of them twice.
  await page.mouse.move(400, 400);
  const told: string[] = [];
  for (let i = 0; i < 12; i++) {
    told.push((await text(page).textContent())!);
    await wait(page, 17);
  }
  expect(new Set(told).size).toBe(12);
  expect(told.join(' ')).toMatch(/Mars/);

  // Or as soon as somebody wants the next. Only that one is read out.
  await expect(text(page)).toHaveAttribute('aria-live', 'off');
  const before = await text(page).textContent();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(text(page)).not.toHaveText(before!);
  await expect(text(page)).toHaveAttribute('aria-live', 'polite');
  // It stays for as long as the mouse is on it.
  const read = await text(page).textContent();
  await wait(page, 30);
  await expect(text(page)).toHaveText(read!);
  await page.mouse.move(400, 400);

  for (const [search, metres, name, about] of [
    [{ body: 'Saturn' }, 4e8, 'Saturn', /Saturn|ring/i],
    [{ landmark: [54.68581, 25.28769, 'Vilnius Cathedral'] }, 120, 'Vilnius Cathedral', /cathedral|king|temple|treasure/i],
    [{ thing: 'salt' }, 0.5, 'A grain of salt', /salt|homestead/i],
    [{ thing: 'salt' }, 2e-9, 'A grain of salt', /atom|sodium|chlorine|salt/i],
    [{ thing: 'blood' }, 2e-5, 'Inside a red blood cell', /cell|blood/i],
  ] as const) {
    await go(page, search as Parameters<typeof go>[1], metres);
    await wait(page, 2);
    await expect(title(page)).toHaveText(name);
    await expect(text(page)).toHaveText(about);
  }

  // The same fact in the other language.
  await page.getByRole('button', { name: 'lietuviškai' }).click();
  await expect(title(page)).toHaveText('Raudonosios kraujo ląstelės viduje');
  await expect(text(page)).toHaveText(/[ąčęėįšųūž]/);
  await page.getByRole('button', { name: 'in English' }).click();
  await expect(title(page)).toHaveText('Inside a red blood cell');

  // A key does the same as the button.
  await page.locator('#view').focus();
  await page.keyboard.press('f');
  await expect(text(page)).toBeHidden();
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false');
});

test.describe('on a phone', () => {
  test.use(phone);

  test('facts go along in the ship, and make room for a card', async ({ page }) => {
    await open(page, '#at=mars&look=0.5,0.2,1e7');
    await toggle(page).tap();
    await expect(title(page)).toHaveText('Mars');
    await page.getByRole('button', { name: 'Next' }).tap();

    await page.locator('#focus-name').tap();
    await expect(page.locator('#card-title')).toHaveText('Mars');
    await expect(page.locator('#facts')).toBeHidden();
    await page.locator('#card-close').tap();
    await expect(text(page)).toBeVisible();

    await page.locator('#ship').tap();
    await expect(page.locator('#helm')).toBeVisible();
    await expect(text(page)).toBeVisible();
    await expect(title(page)).toHaveText('Mars');
  });
});
