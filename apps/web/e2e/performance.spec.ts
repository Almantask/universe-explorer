import { expect, test, type Page } from '@playwright/test';
import { LANDMARKS } from '../../../packages/layers/src/landmarks';
import { open, settled, THINGS, TIME } from './helpers';
import { serveTiles } from './tiles';

// One after the other, so that they do not slow each other down, and all of them even if one is too slow.
test.describe.configure({ mode: 'default' });

test('the opening view shows real galaxies within three seconds on broadband', async ({ page }) => {
  await serveTiles(page);
  const network = await page.context().newCDPSession(page);
  await network.send('Network.enable');
  await network.send('Network.setCacheDisabled', { cacheDisabled: true });
  // 25 megabits per second, and 40 milliseconds there and back.
  await network.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 25e6 / 8, uploadThroughput: 5e6 / 8 });
  let bytes = 0;
  network.on('Network.loadingFinished', ({ encodedDataLength }) => (bytes += encodedDataLength));
  await page.goto(`/${TIME}`, { waitUntil: 'commit' });
  /** Seconds since the start of loading until this many galaxies are on the screen. */
  const shows = async (count: number) => {
    const at = await page.waitForFunction((least) => {
      const { galaxies } = window.universe ?? {};
      // Dots with a tile that has arrived, fully faded in.
      const drawn = galaxies && galaxies.shownCount >= least;
      return drawn ? performance.now() : 0;
    }, count, { polling: 'raf' });
    return ((await at.jsonValue()) as number) / 1000;
  };
  const first = await shows(10_000);
  const megabytes = bytes / 1e6;
  await page.screenshot({ path: 'test-results/stations/opening-first.png' });
  const many = await shows(100_000);
  await settled(page);
  const all = await page.evaluate(() => performance.now() / 1000);
  console.log(`galaxies after ${first.toFixed(2)} s and ${megabytes.toFixed(1)} MB, 100,000 after ${many.toFixed(2)} s, everything after ${all.toFixed(1)} s and ${(bytes / 1e6).toFixed(1)} MB`);
  await page.screenshot({ path: 'test-results/stations/opening.png' });
  expect(first).toBeLessThan(3);
  expect(bytes / 1e6).toBeLessThan(20);
});

interface Smoothness {
  median: number;
  p95: number;
  worst: { gap: number; log: number };
}

/** Zooms steadily from one distance to another, turning along the way, and times every frame. */
const ride = (page: Page, from: number, to: number, seconds: number, turn = 0) =>
  page.evaluate(
    async ([start, end, length, angle]) => {
      const { navigator, renderer } = window.universe!;
      const gl = renderer.gl.getContext();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const gaps: { gap: number; log: number }[] = [];
      navigator.jumpTo(start);
      let last = performance.now();
      let calls = 0;
      const begun = last;
      for (let share = 0; share < 1; ) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        const log = start + (end - start) * share;
        gaps.push({ gap: now - last, log });
        share = Math.min(1, (now - begun) / 1000 / length);
        if (angle) navigator.turnBy((angle * (now - last)) / 1000, 0);
        last = now;
        navigator.jumpTo(start + (end - start) * share);
        calls = Math.max(calls, renderer.gl.info.render.calls);
      }
      const sorted = gaps.map((g) => g.gap).sort((a, b) => a - b);
      return {
        gpu: info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown',
        reversedDepth: renderer.reversedDepth,
        frames: gaps.length,
        median: sorted[Math.floor(sorted.length / 2)]!,
        p95: sorted[Math.floor(sorted.length * 0.95)]!,
        worst: gaps.reduce((a, b) => (b.gap > a.gap ? b : a)),
        calls,
      };
    },
    [from, to, seconds, turn] as const,
  );

function expectSmooth(name: string, result: Smoothness, check: typeof expect | typeof expect.soft = expect): void {
  console.log(`${name}: ${JSON.stringify(result)}`);
  check(result.median, name).toBeLessThan(18);
  check(result.p95, name).toBeLessThan(34);
}

test('the full zoom from universe to house stays smooth', async ({ page }) => {
  const errors = await open(page);
  expectSmooth('universe to house', await ride(page, 27, 0, 18));
  expect(errors).toEqual([]);
});

for (const name of THINGS) {
  test(`the zoom from the homestead to an atom stays smooth, and so do turning among the atoms and going into one (${name})`, async ({ page }) => {
    const errors = await open(page, '#microscope');
    await page.evaluate((wanted) => {
      const { navigator, world } = window.universe!;
      navigator.focusOn(world.focusOnThing(world.garden!.things.find((thing) => thing.name === wanted)!));
      navigator.jumpTo(1.5);
    }, name);
    await settled(page);
    expectSmooth(`homestead to ${name} atom`, await ride(page, 1.5, -9.3, 7));
    expectSmooth(`among ${name} atoms`, await ride(page, -8.3, -9.3, 4, 0.8));
    expectSmooth(`into ${name} atom`, await ride(page, -9.3, -17.7, 5, 0.3));
    expect(errors).toEqual([]);
  });
}

/** The largest models of each town, with the others around them. */
test('arriving at a landmark stays smooth, and so does turning around it', async ({ page }) => {
  test.setTimeout(170_000);
  const [first, ...others] = ['vilnius-cathedral', 'vilnius-st-johns', 'birstonas-church', 'plunge-palace'].map((id) => LANDMARKS.find((landmark) => landmark.id === id)!);
  const placeOf = ({ site, distance }: (typeof LANDMARKS)[number]) => `#${site.latitude},${site.longitude},${distance}`;
  const errors = await open(page, placeOf(first!));
  for (const landmark of [first!, ...others]) {
    const { name, distance } = landmark;
    await page.evaluate((place) => (location.hash = place), placeOf(landmark));
    await expect(page.locator('#focus-name')).toHaveText(name, { timeout: 20_000 });
    await settled(page);
    // For the first five seconds in a town, about 100 more pieces of ground and buildings are drawn. Those are not what this is about.
    await page.waitForTimeout(6000);
    const near = Math.log10(distance);
    expectSmooth(`down to ${name}`, await ride(page, 4.5, near, 6), expect.soft);
    expectSmooth(`around ${name}`, await ride(page, near, near, 5, 1.3), expect.soft);
  }
  expect(errors).toEqual([]);
});
