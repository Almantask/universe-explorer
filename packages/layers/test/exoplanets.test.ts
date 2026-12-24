import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { AU, SUN_IN_GALAXY } from '@universe/engine';
import { Exoplanets, paint, PlanetOrbit, planetTint, type Exoplanet, type PlanetSystem, type StarRef, type Stars, type SystemRow } from '../src';
import { readIds, readStarList, testStars } from './support';

let stars: Stars;
const exoplanets = new Exoplanets(async () => JSON.parse(new TextDecoder().decode(readStarList('planets.json'))) as SystemRow[]);
beforeAll(async () => {
  [stars] = await Promise.all([testStars(), exoplanets.load()]);
}, 30_000);

const DAY = 86_400_000;
const momentOf = (julian: number) => new Date((julian - 2440587.5) * DAY);
const orbitOf = (system: PlanetSystem, planet: Exoplanet, towardsUs = new Vector3(0.3, -0.5, 0.8).normalize()) => new PlanetOrbit(system, planet, towardsUs);
const all = () => exoplanets.systems.flatMap((system) => system.planets.map((planet) => ({ system, planet })));

describe('planets of other stars', () => {
  it('are thousands, each with an orbit and a size', () => {
    expect(all().length).toBeGreaterThan(6000);
    for (const { planet } of all()) {
      const { name, axis, periodDays, radius, eccentricity } = planet;
      expect(axis > 0 && periodDays > 0 && radius > 0 && eccentricity >= 0 && eccentricity < 1, name).toBe(true);
      expect(planet.foundBy, name).not.toBe('');
      const where = orbitOf(exoplanets.named(name)!.system, planet).at(new Date('2027-06-01'));
      const away = where.length() / axis;
      expect(away > 1 - eccentricity - 1e-6 && away < 1 + eccentricity + 1e-6, `${name}: ${away}`).toBe(true);
    }
  });

  it('go round stars that are here, at about the distance the archive says', async () => {
    const known = { 'TRAPPIST-1 e': 12.47, '51 Peg b': 15.5, 'Proxima Cen b': 1.3, 'eps Eri b': 3.2, 'HR 8799 b': 40.9, 'Kepler-16 b': 75.2, 'HD 209458 b': 48.3 };
    for (const [name, parsecs] of Object.entries(known)) {
      const { star } = exoplanets.named(name)!.system;
      const ref = star.catalogue === 'Gaia' ? await stars.withGaiaNumber(star.number) : stars.named('Ran');
      expect(ref, name).not.toBeNull();
      expect(Math.abs(stars.position(ref!).distanceTo(SUN_IN_GALAXY) / parsecs - 1), name).toBeLessThan(0.03);
      expect(exoplanets.of(await stars.numberOf(ref!))?.planets.map((planet) => planet.name), name).toContain(name);
    }
  });

  it('never run into the star as it is drawn, but for a few whose light or orbit is uncertain', () => {
    const byNumber = new Map<string, StarRef>();
    const nodes = (stars as unknown as { byKey: Map<string, { count: number }> }).byKey;
    const wanted = new Set(exoplanets.systems.map(({ star }) => String(star.number)));
    for (const [key, { count }] of nodes) if (count) new BigInt64Array(readIds(key)).forEach((id, index) => wanted.has(String(id)) && byNumber.set(String(id), { key, index }));
    let missing = 0;
    const inside: string[] = [];
    for (const { system, planet } of all()) {
      const star = byNumber.get(String(system.star.number));
      if (!star) missing++;
      else if (planet.axis * (1 - planet.eccentricity) * AU < stars.facts(star).radiusMetres + planet.radiusMetres) inside.push(planet.name);
    }
    console.info(`${missing} without a star, ${inside.length} inside it: ${inside.slice(0, 20).join(', ')}`);
    expect(missing).toBe(0);
    expect(inside.length).toBeLessThan(30);
  });

  it('are between us and their star when they were seen to pass in front of it', () => {
    const towardsUs = new Vector3(0.3, -0.5, 0.8).normalize();
    let checked = 0;
    for (const { system, planet } of all()) {
      if (planet.inFrontAt === null || planet.tilt === null) continue;
      const orbit = orbitOf(system, planet, towardsUs);
      for (const turns of [0, 3]) {
        const at = orbit.at(momentOf(planet.inFrontAt + turns * planet.periodDays));
        // As far from our line of sight as its orbit is tilted, and on our side.
        expect(Math.abs(at.angleTo(towardsUs) - Math.abs(Math.PI / 2 - planet.tilt)), planet.name).toBeLessThan(2e-3);
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(3000);
  });

  it('are nearest to their star when they were measured to be, and move faster there', () => {
    const { system, planet } = all().find(({ planet: one }) => one.closestAt !== null && one.inFrontAt === null && one.eccentricity > 0.7 && one.eccentricity < 0.9)!;
    const orbit = orbitOf(system, planet);
    const { axis, eccentricity, periodDays, closestAt } = planet;
    const at = (share: number) => orbit.at(momentOf(closestAt! + share * periodDays));
    expect(at(0).length() / axis).toBeCloseTo(1 - eccentricity, 4);
    expect(at(0.5).length() / axis).toBeCloseTo(1 + eccentricity, 4);
    // Equal areas in equal times.
    const area = (share: number) => new Vector3().crossVectors(at(share), at(share + 1e-4)).length();
    expect(area(0.01) / area(0.5)).toBeCloseTo(1, 2);
    // And always on the line that is drawn.
    const path = orbit.path(1024);
    for (const share of [0.1, 0.37, 0.8]) expect(Math.min(...path.map((point) => point.distanceTo(at(share))))).toBeLessThan(axis * 0.01);
  });

  it('have written-out names, and faces that are always the same', () => {
    expect(exoplanets.named('51 Peg b')!.planet.title).toBe('51 Pegasi b');
    expect(exoplanets.named('TRAPPIST-1 e')!.planet.title).toBe('TRAPPIST-1 e');
    const face = (name: string) => {
      const pixels = new Uint8ClampedArray(512 * 256 * 4);
      paint(exoplanets.named(name)!.planet, pixels, 100, 104);
      return pixels.slice(100 * 512 * 4, 104 * 512 * 4);
    };
    const [one, again, other] = [face('51 Peg b'), face('51 Peg b'), face('TRAPPIST-1 e')];
    expect(one).toEqual(again);
    expect(one).not.toEqual(other);
    for (let i = 3; i < one.length; i += 4) expect(one[i]).toBe(255);
    // No seam where the map meets itself.
    const step = (a: number, b: number) => Math.abs(one[a * 4]! - one[b * 4]!);
    expect(step(0, 511)).toBeLessThan(12);
    expect(planetTint(exoplanets.named('51 Peg b')!.planet)).toBeGreaterThan(0);
  });
});
