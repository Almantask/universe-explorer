import { expect, test, type Page } from '@playwright/test';
import { open, settled } from './helpers';

/** How many pixels around a place in the universe's frame are lit, and where it is on the screen. */
const lightAt = (page: Page, name: 'Milky Way' | 'other galaxy', reach = 30) =>
  page.evaluate(
    ([wanted, size]) => {
      const { renderer, navigator, world, tree, draw } = window.universe!;
      const frame = wanted === 'Milky Way' ? tree.get('galaxy') : world.otherGalaxy!.frame;
      const { pose } = navigator;
      const at = tree.transformPoint(frame, pose.frame, pose.position.clone().set(0, 0, 0)).sub(pose.position).applyQuaternion(pose.orientation.clone().conjugate());
      const { width, height, fovY } = renderer.view;
      const scale = height / 2 / Math.tan(fovY / 2);
      const [x, y] = [width / 2 - (at.x / at.z) * scale, height / 2 + (at.y / at.z) * scale];
      if (at.z >= 0) return { x: -1, y: -1, lit: 0 };
      draw(pose);
      const gl = renderer.gl.getContext();
      const pixels = new Uint8Array((2 * size) ** 2 * 4);
      gl.readPixels(Math.round(x - size), Math.round(height - y - size), 2 * size, 2 * size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let lit = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! + pixels[i + 1]! + pixels[i + 2]! > 200) lit++;
      return { x, y, lit };
    },
    [name, reach] as const,
  );

test('flies to Andromeda by name, and looks back at the Milky Way', async ({ page }) => {
  const errors = await open(page);
  const box = page.getByRole('combobox', { name: 'Search' });
  await box.fill('andromeda');
  await expect(page.getByRole('option').first()).toHaveText(/^Andromeda Galaxy Galaxy in Andromeda, 2\.44 million light-years away/);
  await page.keyboard.press('Enter');
  await expect(page.locator('#focus-name')).toHaveText('Andromeda Galaxy');
  await expect(page.locator('#place')).toHaveText('Andromeda Galaxy');
  await settled(page);
  await expect(page.locator('#note')).toHaveText('This galaxy is real, and so is its place. Its stars are an illustration.');
  expect((await lightAt(page, 'other galaxy')).lit).toBeGreaterThan(500);
  await page.screenshot({ path: 'test-results/stations/andromeda.png' });

  // From the far side, with our own galaxy behind it.
  await page.evaluate(() => {
    const { navigator, world } = window.universe!;
    const { galaxy } = world.otherGalaxy!;
    const side = world.sideFacingUs(galaxy.position).negate();
    navigator.travelTo(world.focusOnGalaxy(galaxy), 21.9, side.applyAxisAngle(side.clone().set(0, 0, 1), 0.15));
  });
  await page.waitForFunction(() => Math.abs(window.universe!.navigator.logDistance - 21.9) < 0.001);
  await settled(page);
  const home = await lightAt(page, 'Milky Way', 12);
  expect(home.lit).toBeGreaterThan(15);
  const label = page.locator('.label.object', { hasText: 'Milky Way' });
  await expect(label).toBeVisible();
  await page.screenshot({ path: 'test-results/stations/looking-back.png' });

  await page.mouse.dblclick(home.x, home.y);
  await expect(page.locator('#focus-name')).toHaveText('the Milky Way');
  expect(errors).toEqual([]);
});

test('finds clusters and small galaxies too, and names a galaxy that is clicked', async ({ page }) => {
  const errors = await open(page);
  const box = page.getByRole('combobox', { name: 'Search' });
  // From out here only the great clusters are named, not a handful of galaxies.
  await expect(page.locator('.label.cluster', { hasText: 'Coma Cluster' })).toBeVisible();
  await expect(page.locator('.label.cluster:visible', { hasText: "Seyfert's Sextet" })).toHaveCount(0);
  await box.fill("stephan's");
  await page.keyboard.press('Enter');
  await expect(page.locator('#focus-name')).toHaveText("Stephan's Quintet");
  await expect(page.locator('.label.cluster:visible', { hasText: "Stephan's Quintet" })).toHaveCount(1);
  await settled(page);
  await page.screenshot({ path: 'test-results/stations/quintet.png' });
  await box.fill('virgo cluster');
  await page.keyboard.press('Enter');
  await expect(page.locator('#focus-name')).toHaveText('the Virgo Cluster');
  await page.waitForFunction(() => Math.abs(window.universe!.navigator.logDistance - 23.39) < 0.01);
  await settled(page);
  expect(await page.locator('.label.galaxy:visible').count()).toBeGreaterThan(3);
  await page.screenshot({ path: 'test-results/stations/virgo.png' });

  // Any dot far from the others, which is most likely one without a name.
  const at = await page.evaluate(() => {
    const { navigator, world, renderer } = window.universe!;
    for (let x = 100; x < 1200; x += 7) {
      const focus = world.pick(navigator.pose, renderer.view, x, 250);
      if (focus?.name === 'a galaxy') return { x, y: 250 };
    }
    return null;
  });
  expect(at).not.toBeNull();
  await page.mouse.dblclick(at!.x, at!.y);
  await expect(page.locator('#focus-name')).toHaveText(/^(a (galaxy|quasar) at \d+\.\d{3}°, [+−]\d+\.\d{3}°|PGC \d+|(NGC|IC|UGC|ESO) .+)$/);

  await box.fill('ngc 262');
  await page.keyboard.press('Enter');
  await expect(page.locator('#place')).toHaveText('NGC 262');
  expect(errors).toEqual([]);
});

test('everything is real where it says so, from the edge of the universe inwards', async ({ page }) => {
  const errors = await open(page);
  const note = page.locator('#note');
  const notes: [number, RegExp][] = [
    [27, /oldest light there is, in false colours/],
    [25, /Every dot is a real galaxy.*speed of their galaxies blurs the distance/],
    [23.5, /^Every dot is a real galaxy\. Where it is empty, nobody has mapped them yet\.$/],
    [21, /Milky Way is an illustration, with its arms where they have been measured/],
    [13, /^Planets and stars are real\. Auroras/],
  ];
  for (const [log, text] of notes) {
    await page.evaluate((value) => window.universe!.navigator.jumpTo(value), log);
    await expect(note).toHaveText(text);
  }
  // Among the stars no galaxies are drawn, as they would pass for stars.
  expect(await page.evaluate(() => window.universe!.galaxies.group.visible)).toBe(false);
  expect(errors).toEqual([]);
});
