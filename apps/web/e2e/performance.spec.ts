import { expect, test } from '@playwright/test';
import { open } from './helpers';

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
