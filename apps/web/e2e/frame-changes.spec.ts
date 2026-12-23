import { expect, test } from '@playwright/test';
import { open, settled } from './helpers';

/** Draws one view twice, from the frames either side of a boundary, and compares the pixels. */
for (const [outer, inner] of [['universe', 'galaxy'], ['galaxy', 'system'], ['system', 'planet']] as const) {
  test(`the picture does not change between ${outer} and ${inner}`, async ({ page }) => {
    const errors = await open(page);
    // Go to the distance at which zooming in crosses the boundary, and let the map there finish loading.
    const log = await page.evaluate((innerId) => {
      const { navigator } = window.universe!;
      let at = 27;
      navigator.jumpTo(at);
      while (navigator.pose.frame.id !== innerId) navigator.jumpTo((at -= 0.01));
      return at;
    }, inner);
    await settled(page);
    const result = await page.evaluate(
      ([outerId, innerId]) => {
        const { tree, renderer, navigator, draw } = window.universe!;
        const gl = renderer.gl.getContext();
        const [width, height] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
        const capture = (frameId: string) => {
          draw(navigator.poseIn(tree.get(frameId)));
          const pixels = new Uint8Array(width * height * 4);
          gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          return pixels;
        };
        const changed = (a: Uint8Array, b: Uint8Array) => {
          let count = 0;
          for (let i = 0; i < a.length; i += 4) {
            const gap = Math.max(Math.abs(a[i]! - b[i]!), Math.abs(a[i + 1]! - b[i + 1]!), Math.abs(a[i + 2]! - b[i + 2]!));
            if (gap > 24) count++;
          }
          return count;
        };

        const before = capture(outerId);
        const after = capture(innerId);
        let lit = 0;
        for (let i = 0; i < after.length; i += 4) if (after[i]! + after[i + 1]! + after[i + 2]! > 60) lit++;

        // The same comparison for a view turned by about one pixel, to show the test can see that much.
        navigator.turnBy(0.0025, 0);
        navigator.update(0);
        const nudged = capture(innerId);
        return { lit, changed: changed(before, after), nudged: changed(after, nudged) };
      },
      [outer, inner] as const,
    );
    console.log(`${outer} > ${inner} at 10^${log.toFixed(2)} m: ${result.changed} of ${result.lit} lit pixels changed; a small turn changes ${result.nudged}`);
    expect(result.lit).toBeGreaterThan(500);
    expect(result.nudged).toBeGreaterThan(200);
    expect(result.changed).toBeLessThan(result.nudged * 0.02);
    expect(errors).toEqual([]);
  });
}
