import { expect, test } from '@playwright/test';
import { open, settled, TIME } from './helpers';
import { serveTiles } from './tiles';

// One after the other, so that they do not slow each other down.
test.describe.configure({ mode: 'serial' });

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

test('the full zoom from universe to house stays smooth', async ({ page }) => {
  const errors = await open(page);
  const result = await page.evaluate(async () => {
    const { navigator, renderer } = window.universe!;
    const gl = renderer.gl.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gaps: { gap: number; log: number }[] = [];
    let last = performance.now();
    let calls = 0;
    const begun = last;
    for (let log = 27; log > 0; ) {
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      gaps.push({ gap: now - last, log });
      last = now;
      log = Math.max(0, 27 - ((now - begun) / 1000) * 1.5);
      navigator.jumpTo(log);
      calls = Math.max(calls, renderer.gl.info.render.calls);
    }
    const sorted = gaps.map((g) => g.gap).sort((a, b) => a - b);
    const worst = gaps.reduce((a, b) => (b.gap > a.gap ? b : a));
    return {
      gpu: info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown',
      reversedDepth: renderer.reversedDepth,
      frames: gaps.length,
      median: sorted[Math.floor(sorted.length / 2)]!,
      p95: sorted[Math.floor(sorted.length * 0.95)]!,
      worst,
      calls,
    };
  });
  console.log(JSON.stringify(result));
  expect(result.median).toBeLessThan(18);
  expect(result.p95).toBeLessThan(34);
  expect(errors).toEqual([]);
});
