import { expect, test, type Page } from '@playwright/test';
import { open, settled } from './helpers';

const goTo = (page: Page, name: string, log: number) =>
  page.evaluate(
    ([wanted, value]) => {
      const { navigator, world } = window.universe!;
      navigator.focusOn(world.focusOnThing(world.garden!.things.find((thing) => thing.name === wanted)!));
      navigator.jumpTo(value);
    },
    [name, log] as const,
  );

test('the town behind something small is drawn once, and looks the same from then on', async ({ page }) => {
  const errors = await open(page, '#microscope');
  await goTo(page, 'petal', -3.3);
  await settled(page);
  const { calls, changed, later } = await page.evaluate(() => {
    const { renderer, navigator, draw, garden } = window.universe!;
    garden.flow.playing = false;
    const gl = renderer.gl.getContext();
    const [width, height] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    const view = (same: boolean) => {
      draw(navigator.pose, same);
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return { pixels, calls: renderer.gl.info.render.calls };
    };
    const compare = (one: Uint8Array, other: Uint8Array) => {
      let count = 0;
      for (let i = 0; i < one.length; i++) if (Math.abs(one[i]! - other[i]!) > 4) count++;
      return count;
    };
    const whole = view(false);
    const views = [view(true), view(true), view(true)];
    const last = views.at(-1)!;
    // Whoever turns around sees something else.
    navigator.turnBy(0.3, 0);
    navigator.update(0);
    const turned = view(true);
    return { calls: [whole, ...views, turned].map((one) => one.calls), changed: compare(whole.pixels, last.pixels), later: compare(last.pixels, turned.pixels) };
  });
  console.log(`pieces drawn: ${calls.join(', ')}; ${changed} values differ`);
  expect(calls[3]!).toBeLessThan(0.5 * calls[0]!);
  expect(calls[4]!).toBeGreaterThan(2 * calls[3]!);
  expect(changed).toBeLessThan(200);
  expect(later).toBeGreaterThan(10_000);
  expect(errors).toEqual([]);
});

test('what is not in view takes no memory on the graphics card, and is there again when somebody comes back', async ({ page }) => {
  const errors = await open(page, '#microscope');
  const pictures = () => page.evaluate(() => {
    const { renderer, world } = window.universe!;
    const thing = world.garden!.things.find(({ name }) => name === 'heap')!;
    let loaded = 0;
    renderer.rootOf(thing.grain).traverse((part) => {
      const { uniforms } = (part as unknown as { material?: { uniforms?: Record<string, { value: number[] }> } }).material ?? {};
      if (uniforms?.pictured) loaded = uniforms.loaded!.value.reduce((sum, one) => sum + one, 0);
    });
    return { loaded, all: thing.pictures.length, textures: renderer.gl.info.memory.textures };
  });
  /** The town goes on arriving for a few seconds, so this waits until it has all been drawn. */
  const atTheTable = async () => {
    await goTo(page, 'salt', 1.2);
    await settled(page);
    let [last, since] = [-1, 0];
    await expect
      .poll(async () => {
        const { textures } = await pictures();
        since = textures === last ? since + 1 : 0;
        last = textures;
        return since;
      }, { intervals: [1000], timeout: 60_000 })
      .toBeGreaterThanOrEqual(5);
    return pictures();
  };
  const start = await atTheTable();
  await goTo(page, 'heap', -8);
  await settled(page);
  const inside = await pictures();
  expect(inside.loaded).toBe(inside.all);
  // Down here, hardly more of the town is kept than what is in view.
  const { inTown, inMemory } = await page.evaluate(() => {
    const { terrain } = window.universe!.earth;
    const nodes = [...(terrain as unknown as { nodes: Map<number, { mesh: object | null; used: number }> }).nodes.values()].filter(({ mesh }) => mesh);
    return { inTown: nodes.filter(({ used }) => used === Math.max(...nodes.map((node) => node.used))).length, inMemory: nodes.length };
  });
  const between = await atTheTable();
  console.log(`textures: ${start.textures}, ${inside.textures} and ${between.textures}; ${inTown} pieces of the town in view and ${inMemory} in memory`);
  expect(inMemory).toBeLessThanOrEqual(Math.max(inTown, 121));
  expect(between.loaded).toBe(0);
  await goTo(page, 'heap', -8);
  await settled(page);
  expect((await pictures()).loaded).toBe(inside.all);
  expect(errors).toEqual([]);
});

test('a slow computer draws fewer pixels of what is small, and all of them of everything else', async ({ page }) => {
  const errors = await open(page, '#microscope');
  await goTo(page, 'salt', -8);
  await settled(page);
  const shares = await page.evaluate(() => {
    const { pace, renderer, navigator, draw } = window.universe!;
    const found = [renderer.share];
    pace.sharp = false;
    for (let i = 0; i < 8; i++) pace.drew(0.06, true);
    pace.sharp = true;
    draw(navigator.pose);
    found.push(renderer.share);
    navigator.jumpTo(3);
    draw(navigator.pose);
    found.push(renderer.share);
    return found;
  });
  expect(shares[0]).toBe(1);
  expect(shares[1]).toBeCloseTo(0.85);
  expect(shares[2]).toBe(1);
  expect(errors).toEqual([]);
});
