import { expect, test } from '@playwright/test';
import { open, settled } from './helpers';

const STATIONS = [27, 25, 23, 21, 19, 16, 13, 11, 8.5, 7.3, 5, 3, 1.5, 0.3];

// Two halves, so they can run side by side.
for (const half of [0, 1]) {
  test(`something is visible at every scale (${half ? 'near' : 'far'} half)`, async ({ page }) => {
    const errors = await open(page);
    const size = STATIONS.length / 2;
    for (const log of STATIONS.slice(half * size, (half + 1) * size)) {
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
      await page.screenshot({ path: `test-results/stations/${String(27 - log).padStart(4, '0')}-1e${log}m.png` });
    }
    expect(errors).toEqual([]);
  });
}
