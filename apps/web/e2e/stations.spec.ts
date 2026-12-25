import { expect, test, type Page } from '@playwright/test';
import { open, settled, THINGS } from './helpers';

const LARGE = [27, 25, 23, 21, 19, 16, 13, 11, 8.5, 7.3, 5, 3, 1.5, 0.3];
/** From a metre to an atom, in every frame. */
const SMALL = [0, -1, -2.2, -3.3, -4.5, -5.8, -7, -8.5, -10];

/** From one atom to one quark. */
const INSIDE = [-9.6, -10.3, -11, -12, -13, -13.6, -14.3, -15, -16, -17, -17.7];

/** Goes to some distances from the focus, one after the other, and checks that there is something to see. */
async function visit(page: Page, name: string, logs: number[]): Promise<void> {
  for (const log of logs) {
    await page.evaluate((value) => window.universe!.navigator.jumpTo(value), log);
    await settled(page);
    const { lit, frame } = await page.evaluate((value) => {
      const { renderer, navigator, draw } = window.universe!;
      navigator.jumpTo(value);
      draw(navigator.pose);
      const gl = renderer.gl.getContext();
      const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i]! + pixels[i + 1]! + pixels[i + 2]! > 60) count++;
      return { lit: count, frame: navigator.pose.frame.id };
    }, log);
    expect(lit, `10^${log} m in ${frame}`).toBeGreaterThan(300);
    await page.waitForTimeout(80);
    await page.screenshot({ path: `test-results/stations/${name}${String(27 - log).padStart(4, '0')}-1e${log}m.png` });
  }
}

// Two halves, so they can run side by side.
for (const half of [0, 1]) {
  test(`something is visible at every scale (${half ? 'near' : 'far'} half)`, async ({ page }) => {
    const errors = await open(page);
    const size = LARGE.length / 2;
    await visit(page, '', LARGE.slice(half * size, (half + 1) * size));
    expect(errors).toEqual([]);
  });
}

// Every atom is drawn in the same way, so two are enough: a small one and the largest.
for (const name of ['leaf', 'iron']) {
  test(`something is visible at every scale (inside an atom of the ${name})`, async ({ page }) => {
    const errors = await open(page);
    await page.evaluate((wanted) => {
      const { navigator, world } = window.universe!;
      navigator.focusOn(world.focusOnThing(world.garden!.things.find((thing) => thing.name === wanted)!));
    }, name);
    await visit(page, `${name}-atom-`, INSIDE);
    expect(errors).toEqual([]);
  });
}

for (const name of THINGS) {
  test(`something is visible at every scale (${name}, down to an atom)`, async ({ page }) => {
    const errors = await open(page);
    await page.evaluate((wanted) => {
      const { navigator, world } = window.universe!;
      navigator.focusOn(world.focusOnThing(world.garden!.things.find((thing) => thing.name === wanted)!));
    }, name);
    await visit(page, `${name}-`, SMALL);
    expect(errors).toEqual([]);
  });
}
