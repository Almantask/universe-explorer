import { expect, test, type Page } from '@playwright/test';
import { linksOf, open, settled } from './helpers';

const label = (page: Page, name: string) => page.locator('.label.thing', { hasText: name });
const distance = (page: Page) => page.locator('#distance');

async function goTo(page: Page, name: string, log: number): Promise<void> {
  await page.evaluate(
    ([wanted, value]) => {
      const { navigator, world } = window.universe!;
      navigator.focusOn(world.focusOnThing(world.garden!.things.find((thing) => thing.name === wanted)!));
      navigator.jumpTo(value);
    },
    [name, log] as const,
  );
  await settled(page);
}

test('names show what opens up at the homestead, and a double-click and the zoom lead inside', async ({ page }) => {
  const errors = await open(page, '#microscope');
  await settled(page);
  for (const name of ['Salt', 'Sand', 'Iron', 'Rock', 'Glass', 'Concrete', 'Leaf', 'Grass', 'Flower petal', 'Hair', 'Red blood cell', 'White blood cell', 'Rain barrel', 'Wood', 'Compost', 'Solar panel']) await expect(label(page, name)).toBeVisible();
  await page.screenshot({ path: 'test-results/stations/garden.png' });

  // Double-click the table below its name.
  await goTo(page, 'salt', 0.8);
  await page.evaluate(() => window.universe!.navigator.goHome(1.5));
  await expect.poll(() => page.evaluate(() => window.universe!.navigator.logDistance)).toBeCloseTo(1.5, 1);
  await settled(page);
  // The names stand still first.
  await page.waitForTimeout(500);
  const name = (await label(page, 'Salt').boundingBox())!;
  const at = await page.evaluate((box) => {
    const { navigator, world, renderer } = window.universe!;
    for (let y = box.y + 30; y < box.y + 150; y += 6) {
      for (let x = box.x - 20; x < box.x + box.width + 20; x += 6) {
        const focus = world.pick(navigator.pose, renderer.view, x, y);
        const place = focus && world.placeOf(focus);
        if (place?.kind === 'thing' && place.thing.name === 'salt') return { x: x + 1, y: y + 1 };
      }
    }
    return null;
  }, name);
  expect(at).not.toBeNull();
  await page.mouse.dblclick(at!.x, at!.y);
  await expect(page.locator('#focus-name')).toHaveText('a grain of salt');

  await page.locator('#view').focus();
  await page.evaluate(() => window.universe!.navigator.zoomTo(-9));
  await expect(page.locator('#place')).toHaveText('Inside the salt');
  await expect(page.locator('#truth')).toHaveText('Stand-in');
  expect(errors).toEqual([]);
});

for (const [name, title, called] of [
  ['blood', 'the red cells in the drop of blood', 'Red blood cell'],
  ['white', 'the white cell in the drop of blood', null],
  ['barrel', 'the drop of rain on the leaf', 'Rain barrel'],
  ['fence', 'the wood of the fence', 'Wood'],
  ['heap', 'the crumb of soil in the compost', 'Compost'],
  ['panel', 'the solar panel', 'Solar panel'],
] as const) {
  test(`a double-click opens ${title}`, async ({ page }) => {
    const errors = await open(page, '#microscope');
    let near = { x: 480, y: 200, width: 320, height: 300 };
    if (called) {
      // The plaster is small, and the salt is in front of it. So that one is looked for from beside the table.
      if (name === 'blood') await goTo(page, 'salt', 0.3);
      else await page.evaluate(() => window.universe!.navigator.jumpTo(1.5));
      await settled(page);
      // The names stand still first.
      await page.waitForTimeout(500);
      const box = (await label(page, called).boundingBox())!;
      near = { x: box.x - 30, y: box.y + box.height, width: box.width + 60, height: 120 };
    } else {
      // From further away the drop is a single thing.
      await goTo(page, 'blood', -1.9);
    }
    const at = await page.evaluate(([wanted, box]) => {
      const { navigator, world, renderer } = window.universe!;
      for (let y = box.y; y < box.y + box.height; y += 6) {
        for (let x = box.x; x < box.x + box.width; x += 6) {
          if (document.elementFromPoint(x, y)?.id !== 'view') continue;
          const focus = world.pick(navigator.pose, renderer.view, x, y);
          const place = focus && world.placeOf(focus);
          if (place?.kind === 'thing' && place.thing.name === wanted) return { x: x + 1, y: y + 1 };
        }
      }
      return null;
    }, [name, near] as const);
    expect(at, `${name} can be pointed at`).not.toBeNull();
    await page.mouse.dblclick(at!.x, at!.y);
    await expect(page.locator('#focus-name')).toHaveText(title);
    expect(errors).toEqual([]);
  });
}

test('from between the atoms one can come back out and walk to the next thing', async ({ page }) => {
  const errors = await open(page, '#microscope');
  await goTo(page, 'salt', -9);
  await page.locator('#view').focus();
  // Holding a key backs out and then walks off.
  await page.keyboard.down('KeyS');
  await expect.poll(() => page.evaluate(() => window.universe!.navigator.mode), { timeout: 15_000 }).not.toBe('orbit');
  await page.keyboard.up('KeyS');
  await page.keyboard.down('KeyQ');
  await expect.poll(() => page.evaluate(() => window.universe!.navigator.mode), { timeout: 15_000 }).toBe('walk');
  await page.keyboard.up('KeyQ');
  // Turn to the sandpit and go there on foot, with a step aside when something is in the way.
  const turn = () => page.evaluate(() => {
    const { navigator, world, tree } = window.universe!;
    const garden = world.garden!;
    const sand = garden.things.find(({ name }) => name === 'sand')!;
    const gap = () => garden.locate(navigator.pose).setZ(0).distanceTo(sand.at.clone().setZ(0));
    Object.assign(window, { gap });
    const heading = () => {
      const ahead = navigator.pose.position.clone().set(0, 0, -1).applyQuaternion(navigator.pose.orientation).applyQuaternion(tree.rotation(navigator.pose.frame, garden.frame));
      const to = sand.at.clone().sub(garden.locate(navigator.pose));
      return Math.atan2(ahead.x * to.y - ahead.y * to.x, ahead.x * to.x + ahead.y * to.y);
    };
    for (let i = 0; i < 400 && Math.abs(heading()) > 0.01; i++) {
      navigator.turnBy(Math.sign(heading()) * Math.min(0.05, Math.abs(heading())), 0);
      navigator.update(0);
    }
  });
  await turn();
  const gap = () => page.evaluate(() => (window as unknown as { gap: () => number }).gap());
  const before = await gap();
  expect(before).toBeGreaterThan(3);
  await page.keyboard.down('KeyW');
  let [last, left] = [before, before];
  for (let i = 0; i < 40 && left > 1.5; i++) {
    await page.waitForTimeout(250);
    [last, left] = [left, await gap()];
    if (left > last - 0.3) {
      await page.keyboard.down('KeyD');
      await page.waitForTimeout(500);
      await page.keyboard.up('KeyD');
    }
    await turn();
  }
  await page.keyboard.up('KeyW');
  expect(left).toBeLessThan(1.5);
  expect(await page.evaluate(() => window.universe!.navigator.mode)).toBe('walk');
  await page.screenshot({ path: 'test-results/stations/sandpit-on-foot.png' });
  expect(errors).toEqual([]);
});

test('the readout switches to every smaller unit, from millimetres to attometres', async ({ page }) => {
  const errors = await open(page, '#microscope');
  for (const [log, text, bar] of [[0.5, /^3\.\d+ m$/, / m?m at/], [-2, /^10 mm$/, / mm at/], [-5, /^10 µm$/, / µm at/], [-8.3, /^5(\.\d+)? nm$/, / nm at/], [-10, /^0\.1 nm$/, / pm at a sodium atom$/], [-12.5, /^0\.32 pm$|^316 fm$/, / fm at the nucleus of a sodium atom$/], [-14.6, /^2\.5\d? fm$/, / (fm|am) at a (proton|neutron)$/], [-17.7, /^2 am$/, / am at (an up|a down) quark$/]] as const) {
    await goTo(page, 'salt', log);
    await expect(distance(page)).toHaveText(text);
    await expect(page.locator('#scale-text')).toHaveText(bar);
  }
  expect(errors).toEqual([]);
});

test('an atom says what it is and who measured its place, and a link leads back to it', async ({ page, context }) => {
  const errors = await open(page, '#microscope');
  await goTo(page, 'salt', -8.6);
  const seen = new Set<string>();
  const title = page.locator('#card-title');
  for (let x = 500; x <= 780 && seen.size < 2; x += 35) {
    await page.mouse.click(x, 360);
    // The answer waits a moment, in case it is a double-click.
    await page.waitForTimeout(400);
    await expect(title).toHaveText(/^(Sodium|Chlorine) atom$/);
    const name = (await title.textContent())!;
    seen.add(name);
    const card = page.locator('#card');
    await expect(card).toContainText(name.startsWith('Sodium') ? 'sodium (Na)' : 'chlorine (Cl)');
    await expect(card).toContainText('0.282 nm apart');
    await expect.poll(() => linksOf(page)).toContainEqual(expect.stringMatching(/crystallography\.net/));
  }
  expect([...seen].sort()).toEqual(['Chlorine atom', 'Sodium atom']);
  await page.screenshot({ path: 'test-results/stations/card-atom.png' });

  await page.locator('#card').getByRole('button', { name: 'Go there' }).click();
  await expect(page.locator('#focus-name')).toHaveText(/^a (sodium|chlorine) atom$/);
  await page.waitForTimeout(1500);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect.poll(() => page.url()).toContain('#at=salt:');
  const [name, hash] = [(await page.locator('#focus-name').textContent())!, new URL(page.url()).hash];
  await page.goto('about:blank');
  expect(await open(page, hash)).toEqual([]);
  await expect(page.locator('#focus-name')).toHaveText(name);
  await expect(page.locator('#place')).toHaveText('Inside the salt');
  expect(errors).toEqual([]);
});
