import { devices, expect, test, type Page } from '@playwright/test';
import { open } from './helpers';

const { defaultBrowserType: _, ...phone } = devices['Pixel 7'];
const SATURN = '#at=saturn&look=0.5,0.3,6e8';

/** Where the ship is, along the axes of the Solar System in metres, and what it is up to. */
const look = (page: Page) =>
  page.evaluate(() => {
    const { navigator, tree } = window.universe!;
    const { frame, position, orientation } = navigator.pose;
    const system = tree.get('system');
    return {
      at: tree.transformPoint(frame, system, position).multiplyScalar(system.metresPerUnit).toArray() as [number, number, number],
      turn: orientation.toArray(),
      mode: navigator.mode,
      aboard: navigator.piloting,
      leaping: navigator.leapNow !== null,
      log: navigator.logDistance,
      focus: navigator.focus.name,
    };
  });
const apart = (a: number[], b: number[]) => Math.hypot(...a.map((value, i) => value - b[i]!));
const drag = async (page: Page, id: string, right: number, down: number, hold = 0) => {
  const { x, y, width, height } = (await page.locator(id).boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + right, y + height / 2 + down, { steps: 4 });
  await page.waitForTimeout(hold);
  await page.mouse.up();
};
const board = async (page: Page) => {
  await page.getByRole('button', { name: 'Ship' }).click();
  await expect(page.locator('body')).toHaveClass(/modelled/);
};
/** Turns the ship aside, so that it flies past a planet. Close to the ground of one there is nothing in the way. */
const turnAside = (page: Page) => page.evaluate(() => window.universe!.navigator.turnBy(Math.PI / 2, 0));

test('one button gets into a ship and out again, without moving', async ({ page }) => {
  const errors = await open(page, SATURN);
  const before = await look(page);
  await expect(page.locator('#helm')).toBeHidden();
  await board(page);
  const inside = await look(page);
  expect(inside).toMatchObject({ aboard: true, mode: 'fly', focus: 'Saturn' });
  expect(apart(inside.at, before.at)).toBeLessThan(1000);
  await expect(page.locator('#zoom')).toBeHidden();
  await expect(page.locator('#radar')).toBeVisible();
  await page.screenshot({ path: 'test-results/stations/ship.png' });

  await page.getByRole('button', { name: '1st person' }).click();
  await expect(page.locator('#helm')).toBeHidden();
  await expect(page.locator('#cockpit')).toBeHidden();
  const outside = await look(page);
  expect(outside).toMatchObject({ aboard: false, mode: 'fly' });
  expect(apart(outside.at, before.at)).toBeLessThan(1000);
  // The same with a key.
  await page.keyboard.press('v');
  await expect(page.locator('#helm')).toBeVisible();
  await page.keyboard.press('h');
  await expect(page.locator('#helm')).toBeHidden();
  await expect.poll(async () => (await look(page)).mode).toBe('orbit');
  expect(errors).toEqual([]);
});

test('a search sets the course, and the radar and a mark show where that is', async ({ page }) => {
  const errors = await open(page, SATURN);
  await board(page);
  const before = await look(page);
  // Saturn is right in front, and too large to need a mark.
  await expect(page.locator('#waypoint')).toBeHidden();
  const box = page.getByRole('combobox', { name: 'Search' });
  await expect(box).toHaveAttribute('placeholder', 'Where to?');
  await box.fill('jupiter');
  await box.press('Enter');
  await expect(page.locator('#focus-name')).toHaveText('Jupiter');
  await expect(page.locator('#course')).toHaveText('Course: Jupiter');
  // The box goes on saying where to, and typing in it replaces that.
  await expect(box).toHaveValue('Jupiter');
  await box.click();
  await page.keyboard.type('mars');
  await expect(box).toHaveValue('mars');
  await box.press('Enter');
  await expect(page.locator('#course')).toHaveText('Course: Mars');
  await expect(box).toHaveValue('Mars');
  // Also what is not itself the end of the course.
  await box.fill('orion');
  await page.getByRole('option', { name: /^Orion Constellation/ }).click();
  await expect(page.locator('#course')).toHaveText('Course: Earth');
  await expect(box).toHaveValue('Orion');
  await box.fill('jupiter');
  await box.press('Enter');
  await expect(box).toHaveValue('Jupiter');
  // It is out of view, so the mark is an arrow at the edge.
  await expect(page.locator('#waypoint')).toBeVisible();
  await expect(page.locator('#waypoint')).toHaveClass(/aside/);
  await page.waitForTimeout(500);
  const after = await look(page);
  expect(after).toMatchObject({ aboard: true, mode: 'fly' });
  expect(apart(after.at, before.at)).toBeLessThan(1000);

  // The card about something in the window does the same.
  await page.locator('#focus-name').click();
  await page.getByRole('button', { name: 'Set course' }).click();
  await expect(page.locator('#card')).toBeHidden();
  expect((await look(page)).focus).toBe('Jupiter');

  // So does the menu at the top, under the name that the place has in the language of the page.
  await page.locator('#language').click();
  await page.getByRole('button', { name: 'Molekulės' }).click();
  await expect(page.locator('#course')).toHaveText('Kursas: sodyba');
  await expect(page.locator('#search-box')).toHaveValue('sodyba');
  expect(await look(page)).toMatchObject({ aboard: true, focus: 'the homestead' });
  // Outside there is no course to show.
  await page.keyboard.press('v');
  await expect(page.locator('#search-box')).toHaveValue('');
  expect(errors).toEqual([]);
});

test('Lightspeed goes all the way there, and can be stopped on the way', async ({ page }) => {
  const errors = await open(page, SATURN);
  await board(page);
  await page.evaluate(() => {
    const { navigator, world } = window.universe!;
    navigator.travelTo(world.focusOnBody(world.bodies.find(({ name }) => name === 'Jupiter')!), 8.7);
  });
  const start = await look(page);
  await page.getByRole('button', { name: 'Lightspeed' }).click();
  await expect(page.locator('#route')).toBeVisible();
  await expect(page.locator('#route-to')).toHaveText('To Jupiter');
  await expect(page.locator('#route-from')).toHaveText('Saturn');
  await expect(page.locator('#route-left')).toHaveText(/^\d s left$/);
  await expect(page.locator('#route-pace')).toHaveText(/\/s$/);
  await expect(page.locator('#helm')).toBeHidden();
  await page.waitForFunction(() => (window.universe!.navigator.leapNow?.share ?? 0) > 0.1);
  await page.getByRole('button', { name: 'Stop here' }).click();
  await expect(page.locator('#helm')).toBeVisible();
  const stopped = await look(page);
  expect(stopped).toMatchObject({ aboard: true, leaping: false, mode: 'fly', focus: 'Jupiter' });
  expect(stopped.log).toBeLessThan(start.log - 0.05);
  expect(stopped.log).toBeGreaterThan(8.8);

  await page.keyboard.press('j');
  await expect(page.locator('#route')).toBeVisible();
  await expect(page.locator('#route')).toBeHidden({ timeout: 20_000 });
  const there = await look(page);
  expect(there).toMatchObject({ aboard: true, mode: 'fly', focus: 'Jupiter' });
  expect(there.log).toBeCloseTo(8.7, 1);
  // It is straight ahead.
  await expect(page.locator('#waypoint')).not.toHaveClass(/aside/);
  await page.screenshot({ path: 'test-results/stations/ship-arrived.png' });
  expect(errors).toEqual([]);
});

test('the stick turns the ship, and the lever keeps it going until it is pulled back', async ({ page }) => {
  await open(page, SATURN);
  await board(page);
  const before = await look(page);
  // Nothing happens to the ship from dragging over its glass.
  await page.mouse.move(640, 200);
  await page.mouse.down();
  await page.mouse.move(840, 280, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  expect((await look(page)).turn).toEqual(before.turn);
  await drag(page, '#helm', 40, 0, 500);
  const turned = await look(page);
  expect(apart(turned.turn, before.turn)).toBeGreaterThan(0.1);
  expect(apart(turned.at, before.at)).toBeLessThan(1000);

  await drag(page, '#throttle', 0, -40);
  expect(await page.locator('#speed').evaluate((lever: HTMLInputElement) => lever.valueAsNumber)).toBeGreaterThan(0.5);
  await expect.poll(async () => apart((await look(page)).at, turned.at)).toBeGreaterThan(1e7);
  await expect(page.locator('#pace-now')).toHaveText(/^[\d.,]+ (km|million km|AU|ly)\/s$/);
  await page.locator('#speed').focus();
  await page.keyboard.press('Home');
  await page.waitForTimeout(1500);
  const still = await look(page);
  await expect(page.locator('#pace-now')).toHaveText('0 m/s');
  await page.waitForTimeout(300);
  expect(apart((await look(page)).at, still.at)).toBeLessThan(1e5);
});

test('it also flies over a city, from the smallest phone', async ({ browser }) => {
  const context = await browser.newContext({ ...phone, viewport: { width: 320, height: 568 } });
  const page = await context.newPage();
  const errors = await open(page, '#at=earth:52.37307,4.89258,1.5,,The%20Dam&look=0.6,0.45,400');
  await page.getByRole('button', { name: 'Ship' }).tap();
  await expect(page.locator('body')).toHaveClass(/modelled/);
  await page.locator('#speed').evaluate((lever: HTMLInputElement) => {
    lever.valueAsNumber = 1;
    lever.dispatchEvent(new Event('input'));
  });
  // Down to the ground, where it hovers instead of starting to walk.
  await page.waitForTimeout(4000);
  expect(await look(page)).toMatchObject({ aboard: true, mode: 'fly' });
  await page.screenshot({ path: 'test-results/stations/ship-city.png' });
  expect(errors).toEqual([]);
  await context.close();
});

/** Fills the surroundings of the ship as if it had flown on for a while, and sends one thing straight at it. */
const aim = (page: Page) =>
  page.evaluate(() => {
    const { navigator, ship } = window.universe!;
    ship.hazards.clear();
    ship.hazards.send('ice', navigator.pace, true, 0.25);
  });
const jolted = (page: Page) => page.waitForFunction(() => document.body.style.getPropertyValue('--jolt-right') !== '', null, { polling: 20 });

test('hitting something shakes the ship until it comes to rest, and a parked ship is left alone', async ({ page }) => {
  const errors = await open(page, SATURN);
  await board(page);
  await turnAside(page);
  const lever = (to: number) =>
    page.locator('#speed').evaluate((lever: HTMLInputElement, to) => {
      lever.valueAsNumber = to;
      lever.dispatchEvent(new Event('input'));
    }, to);
  const panel = page.locator('#panel');
  const still = await panel.boundingBox();
  await lever(0.4);
  await page.waitForTimeout(500);
  await Promise.all([jolted(page), aim(page)]);
  await page.screenshot({ path: 'test-results/stations/ship-hit.png' });
  await expect(page.locator('#course')).toHaveText('A block of ice hit the ship.');
  await lever(0);
  await expect.poll(() => page.evaluate(() => document.body.style.getPropertyValue('--jolt-right'))).toBe('');
  expect(await panel.boundingBox()).toEqual(still);

  // Standing still, what is on its way stops, and nothing happens for as long as one likes.
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const { ship, navigator } = window.universe!;
    ship.hazards.send('ice', navigator.pose.position.clone().set(0, 0, -1), true, 0.25);
  });
  await page.waitForTimeout(4000);
  expect(await page.evaluate(() => document.body.style.getPropertyValue('--jolt-right'))).toBe('');

  // A leap leaves it all behind.
  await page.getByRole('button', { name: 'Lightspeed' }).click();
  await page.waitForFunction(() => (window.universe!.navigator.leapNow?.rush ?? 0) > 0.95 && window.universe!.ship.hazards.things.length === 0);
  expect(errors).toEqual([]);
});

test('nothing is made up in 1st person, not even right after a hit', async ({ page }) => {
  await open(page, SATURN);
  const invented = () =>
    page.evaluate(() => {
      const { ship, navigator } = window.universe!;
      const loaded = performance.getEntriesByType('resource').map(({ name }) => name.split('/').at(-1)!);
      return {
        things: ship.hazards.things.length,
        visit: ship.hazards.visit !== null,
        jolts: ['--jolt-right', '--jolt-down'].map((name) => document.body.style.getPropertyValue(name)).join(''),
        // The view is exactly where the visitor is, not where a shake put it.
        shaken: !ship.update(0.03, navigator.pose).position.equals(navigator.pose.position),
        note: /alien|obstacle/i.test(document.querySelector('#note')!.textContent!),
        // None of it is even downloaded before somebody gets into the ship.
        loaded: loaded.filter((name) => /cockpit|sculptor|obstacle/.test(name)).length,
      };
    });
  const NOTHING = { things: 0, visit: false, jolts: '', shaken: false, note: false };
  expect(await invented()).toEqual({ ...NOTHING, loaded: 0 });
  // Fly for a while without the ship.
  await page.locator('#view').focus();
  await page.keyboard.down('w');
  await page.waitForTimeout(2500);
  await page.keyboard.up('w');
  expect(await invented()).toEqual({ ...NOTHING, loaded: 0 });

  // Back from the ground, where nothing would be in the way of a ship either.
  await page.evaluate(() => {
    const { navigator } = window.universe!;
    navigator.focusOn(navigator.focus);
    navigator.jumpTo(Math.log10(6e8));
  });
  await board(page);
  await turnAside(page);
  await page.locator('#speed').evaluate((lever: HTMLInputElement) => {
    lever.valueAsNumber = 0.4;
    lever.dispatchEvent(new Event('input'));
  });
  await expect.poll(() => page.evaluate(() => window.universe!.ship.hazards.things.length), { timeout: 40_000 }).toBeGreaterThan(0);
  await page.evaluate(() => {
    const { ship, navigator } = window.universe!;
    ship.hazards.invite();
    ship.hazards.send('ice', navigator.pace, true, 0.25);
  });
  await page.waitForFunction(() => document.body.style.getPropertyValue('--jolt-right') !== '', null, { polling: 10 });
  // Get out in the middle of it.
  await page.keyboard.press('v');
  await expect(page.locator('#helm')).toBeHidden();
  expect(await invented()).toMatchObject(NOTHING);
});

test('aliens fly by, wave and leave', async ({ page }) => {
  const errors = await open(page, SATURN);
  await board(page);
  await page.evaluate(() => {
    const { hazards } = window.universe!.ship;
    hazards.invite();
    hazards.visit!.elapsed = 4;
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-results/stations/ship-aliens.png' });
  await page.waitForFunction(() => window.universe!.ship.hazards.visit === null, null, { timeout: 60_000 });
  // Getting out ends all of it.
  await page.evaluate(() => window.universe!.ship.hazards.invite());
  await page.getByRole('button', { name: '1st person' }).click();
  await expect.poll(() => page.evaluate(() => window.universe!.ship.hazards.visit)).toBeNull();
  expect(errors).toEqual([]);
});

test('nothing shakes for people who asked for less motion', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = await open(page, SATURN);
  await board(page);
  await turnAside(page);
  await page.locator('#speed').evaluate((lever: HTMLInputElement) => {
    lever.valueAsNumber = 0.4;
    lever.dispatchEvent(new Event('input'));
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.body.style.getPropertyValue('--jolt-right')) document.body.dataset.shook = 'yes';
    }).observe(document.body, { attributes: true, attributeFilter: ['style'] });
  });
  await aim(page);
  await expect(page.locator('#course')).toHaveText('A block of ice hit the ship.');
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => document.body.dataset.shook)).toBeUndefined();
  expect(errors).toEqual([]);
  await context.close();
});

test('the dashboard stays as it is where something moves, and the explanation of that has room above it', async ({ browser }) => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 412, height: 839 }, { width: 863, height: 360 }, { width: 1280, height: 720 }]) {
    const context = await browser.newContext(viewport.width < 1000 ? { ...phone, viewport } : { viewport });
    const page = await context.newPage();
    const errors = await open(page, '#at=sun&look=0.4,0.3,4e9');
    await board(page);
    await expect(page.locator('#motion')).not.toHaveAttribute('hidden');
    const controls = () => page.evaluate(() => ['helm', 'radar', 'readout', 'throttle', 'ship', 'leap', 'help'].map((id) => {
      const { x, y, width, height } = document.getElementById(id)!.getBoundingClientRect();
      return [id, ...[x, y, width, height].map(Math.round)];
    }));
    // In the longer language, with everything open that can be.
    await page.evaluate(() => document.querySelector<HTMLElement>('#language')!.click());
    await page.locator('#facts-switch').click();
    await page.locator('#motion-more').click();
    await expect(page.locator('#motion-text')).toBeVisible();
    const among = await controls();
    const crossed = await page.evaluate(() => {
      const [text, ...others] = ['motion', 'facts', 'top', 'helm', 'radar', 'throttle'].map((id) => document.getElementById(id)!).filter((part) => part.checkVisibility()).map((part) => ({ id: part.id, box: part.getBoundingClientRect() }));
      return others.filter(({ box }) => box.right > text!.box.left && box.left < text!.box.right && box.bottom > text!.box.top && box.top < text!.box.bottom).map(({ id }) => id);
    });
    await page.screenshot({ path: `test-results/stations/ship-motion-${viewport.width}.png` });
    const without = await page.evaluate(() => (document.querySelector<HTMLElement>('#motion')!.style.display = 'none')) && (await controls());
    expect(among).toEqual(without);
    expect(crossed).toEqual([]);
    expect(errors).toEqual([]);
    await context.close();
  }
});
