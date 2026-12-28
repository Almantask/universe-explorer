import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { creditsInView, SOURCES } from './credits';

const licences = readFileSync(new URL('../../../DATA_LICENSES.md', import.meta.url), 'utf8');

describe('credits', () => {
  it('agree with DATA_LICENSES.md', () => {
    const lines = licences.split('\n');
    for (const [key, { url, licence }] of Object.entries(SOURCES)) {
      const about = lines.find((line) => line.includes(`(${url}`));
      expect(about, `${key}: ${url}`).toBeDefined();
      // The short name of the licence, such as CC BY 4.0.
      const short = licence?.split(',')[0];
      if (short && /\d|MIT|BSD|CC0/.test(short)) expect(about, key).toContain(short);
      if (licence?.includes('no commercial use')) expect(about, key).toContain('no commercial use');
      if (licence === null) expect(about, key).toContain('None is stated');
    }
  });

  it('name whoever can be seen, each once and nearest first', () => {
    const nothing = { ground: [], stars: false, figures: false, milkyWay: false, galaxies: false, matter: false, clearing: false, flares: false, galaxyPast: false, solarPast: false, earthPast: null, fog: false };
    expect(creditsInView(nothing)).toEqual([]);
    expect(creditsInView({ ...nothing, fog: true }).map(({ credit }) => credit)).toEqual(['ESA/Planck']);
    const names = creditsInView({ ...nothing, ground: ['geoportal', 'eox', 'overture', 'terrainTiles', 'eox'], stars: true }).map(({ name }) => name);
    expect(names).toEqual(['ORT10LT orthophoto', 'EOxCloudless 2016', 'Overture Maps', 'Terrain Tiles', 'Gaia DR4', 'Hipparcos']);
  });
});
