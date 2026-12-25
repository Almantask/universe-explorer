import { expect, test } from '@playwright/test';
import { open, settled, THINGS } from './helpers';

/** Draws one view twice, from the frames either side of a boundary, and compares the pixels. */
const CHANGES = [
  ['universe', 'galaxy'],
  ['galaxy', 'system'],
  ['system', 'planet'],
  ['planet', 'garden'],
  // Both kinds of blood cells are in one drop, and have its surroundings in common.
  ...THINGS.flatMap((thing) => [...(thing === 'white' ? [] : [['garden', thing]]), [thing === 'white' ? 'blood' : thing, `${thing}-grain`], [`${thing}-grain`, `${thing}-atoms`]]),
  // Inside the one atom that the camera is at.
  ['iron-atoms', 'atom'],
  ['atom', 'nucleus'],
  ['nucleus', 'smallest'],
] as [string, string][];
const INSIDE = ['atom', 'nucleus', 'smallest'];
for (const [outer, inner] of CHANGES) {
  test(`the picture does not change between ${outer} and ${inner}`, async ({ page }) => {
    const errors = await open(page);
    // Go to the distance at which zooming in crosses the boundary, and let the map there finish loading.
    const log = await page.evaluate(([innerId, inside]) => {
      const { navigator, world } = window.universe!;
      // Only the homestead has a frame of its own on the ground.
      const thing = world.garden!.things.find(({ name }) => (inside ? name === 'iron' : innerId === 'garden' ? name === 'salt' : innerId.startsWith(name)));
      if (thing) navigator.focusOn(world.focusOnThing(thing));
      let at = thing ? 3 : 27;
      navigator.jumpTo(at);
      while (navigator.pose.frame.id !== innerId) navigator.jumpTo((at -= 0.01));
      return at;
    }, [inner, INSIDE.includes(inner)] as const);
    await settled(page);
    // The walls inside a grain are smooth, so a small turn changes little there. Look for smaller differences, and turn a little more.
    const [step, turn] = inner.endsWith('-atoms') ? [3, 0.01] : [24, 0.0025];
    const result = await page.evaluate(
      ([outerId, innerId, noticeable, angle]) => {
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
            if (gap > noticeable) count++;
          }
          return count;
        };

        const before = capture(outerId);
        const after = capture(innerId);
        let lit = 0;
        for (let i = 0; i < after.length; i += 4) if (after[i]! + after[i + 1]! + after[i + 2]! > 60) lit++;

        // The same comparison for a view turned by a pixel or a few, to show the test can see that much.
        // Tilted as well as turned: the lines inside an opening are round, so turning alone can leave them where they are.
        navigator.turnBy(angle, angle);
        navigator.update(0);
        const nudged = capture(innerId);
        return { lit, changed: changed(before, after), nudged: changed(after, nudged) };
      },
      [outer, inner, step, turn] as const,
    );
    console.log(`${outer} > ${inner} at 10^${log.toFixed(2)} m: ${result.changed} of ${result.lit} lit pixels changed; a small turn changes ${result.nudged}`);
    expect(result.lit).toBeGreaterThan(500);
    expect(result.nudged).toBeGreaterThan(200);
    expect(result.changed).toBeLessThan(result.nudged * 0.02);
    expect(errors).toEqual([]);
  });
}

// What a grain hides is not drawn at all. From wherever that is so, drawing it anyway must give the same picture.
for (const name of THINGS) {
  test(`nothing that is left out around the ${name} could have been seen`, async ({ page }) => {
    const errors = await open(page);
    const near = (thing: string) => {
      const { navigator, world } = window.universe!;
      navigator.focusOn(world.focusOnThing(world.garden!.things.find((one) => one.name === thing)!));
      navigator.jumpTo(-3);
    };
    await page.evaluate(near, name);
    await settled(page);
    const { views, worst } = await page.evaluate(() => {
      const { renderer, navigator, draw } = window.universe!;
      const gl = renderer.gl.getContext();
      const [width, height] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      const capture = () => {
        draw(navigator.pose);
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return pixels;
      };
      const views: number[] = [];
      let worst = { changed: 0, log: 0, tilt: 0 };
      // From a low view to a steep one, and in between.
      navigator.turnBy(0, -3);
      for (let tilt = 0; tilt < 5; tilt++) {
        for (let log = -2.6; log > -6.6; log -= 0.4) {
          navigator.jumpTo(log);
          const less = capture();
          if (!renderer.outermost) continue;
          views.push(log);
          Object.defineProperty(renderer, 'outermost', { configurable: true, get: () => null, set: () => {} });
          const all = capture();
          Object.defineProperty(renderer, 'outermost', { configurable: true, writable: true, value: null });
          let changed = 0;
          for (let i = 0; i < all.length; i += 4) if (Math.max(Math.abs(all[i]! - less[i]!), Math.abs(all[i + 1]! - less[i + 1]!), Math.abs(all[i + 2]! - less[i + 2]!)) > 3) changed++;
          if (changed > worst.changed) worst = { changed, log, tilt };
        }
        navigator.turnBy(0, 0.35);
      }
      return { views, worst };
    });
    console.log(`${name}: ${views.length} of 50 views leave something out, from 10^${Math.max(...views).toFixed(1)} m on; at worst ${worst.changed} pixels change`, worst.changed ? worst : '');
    expect(views.length).toBeGreaterThan(5);
    expect(worst.changed).toBeLessThan(10);
    expect(errors).toEqual([]);
  });
}
