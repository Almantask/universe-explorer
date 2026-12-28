import { expect, it } from 'vitest';
import { HOMESTEAD, toMap } from '../src';
import { loadAround, testEarth } from './support';

const GROUND = 100;

it('the homestead is only there if somebody asks for it', async () => {
  const ground = testEarth(() => GROUND);
  await loadAround(ground, HOMESTEAD.site, 1);
  const { u, v } = toMap(HOMESTEAD.site);
  const nearest = () => ground.buildings.index.distance({ u, v, height: GROUND + 1 }, 30);
  expect(ground.isHomestead(HOMESTEAD.site)).toBe(false);
  expect(nearest()).toBe(30);
  ground.showMadeUp();
  ground.showMadeUp();
  await loadAround(ground, HOMESTEAD.site, 1);
  expect(ground.isHomestead(HOMESTEAD.site)).toBe(true);
  expect(ground.homesteadBase()).toBeCloseTo(GROUND + 0.12, 3);
  // Nobody can walk into the house.
  expect(nearest()).toBeLessThan(30);
}, 30_000);
