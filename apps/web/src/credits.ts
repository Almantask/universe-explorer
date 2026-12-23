/** Somebody's data. The full terms are in DATA_LICENSES.md, and a test checks that the two agree. */
export interface Source {
  name: string;
  /** What it supplies. */
  use: string;
  url: string;
  /** The words its makers ask for, or else their name. */
  credit: string;
  /** Null if none is stated. */
  licence: string | null;
}

const CC_BY = 'CC BY 4.0';
const NO_SELLING = 'CC BY-NC 3.0 IGO, no commercial use';
const ODBL = 'ODbL 1.0';
const FACTS = 'none needed for facts';

const list = {
  desi: { name: 'DESI DR1', use: 'Far galaxies and quasars', url: 'https://data.desi.lbl.gov/doc/releases/dr1/', credit: 'DESI Collaboration', licence: CC_BY },
  cosmicflows: { name: 'Cosmicflows-4', use: 'Distances of near galaxies', url: 'https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=J/ApJ/944/94', credit: 'Tully et al. 2023, Cosmicflows-4', licence: CC_BY },
  openngc: { name: 'OpenNGC', use: 'Names, shapes and tilts of galaxies', url: 'https://github.com/mattiaverga/OpenNGC', credit: 'OpenNGC by Mattia Verga', licence: 'CC BY-SA 4.0' },
  dwarfs: { name: 'McConnachie 2012 and Tully et al. 2009', use: 'Distances of nine galaxies that the lists lack', url: 'https://doi.org/10.1088/0004-6256/144/1/4', credit: 'McConnachie 2012, Tully et al. 2009', licence: FACTS },
  planck: { name: 'Planck 2018 SMICA map', use: 'The oldest light', url: 'https://www.cosmos.esa.int/web/planck/planck-data-use', credit: 'ESA/Planck', licence: NO_SELLING },
  arms: { name: 'Reid et al. 2019', use: 'Shapes of the spiral arms of the Milky Way', url: 'https://doi.org/10.3847/1538-4357/ab4a11', credit: 'Reid et al. 2019', licence: FACTS },
  gaia: { name: 'Gaia DR4', use: 'Stars', url: 'https://www.cosmos.esa.int/web/gaia/dr4', credit: 'ESA/Gaia/DPAC', licence: NO_SELLING },
  hipparcos: { name: 'Hipparcos', use: 'Bright stars that Gaia lacks', url: 'https://www.cosmos.esa.int/web/hipparcos', credit: 'ESA Hipparcos', licence: null },
  starNames: { name: 'IAU Catalog of Star Names', use: 'Official names of stars', url: 'https://www.pas.rochester.edu/~emamajek/WGSN/IAU-CSN.txt', credit: 'International Astronomical Union', licence: 'Free to use' },
  constellations: { name: 'd3-celestial', use: 'Lines of the constellations, and other names of stars', url: 'https://github.com/ofrohn/d3-celestial', credit: 'd3-celestial by Olaf Frohn', licence: 'BSD 3-Clause' },
  redDwarfs: { name: 'Table of dwarf star properties', use: 'Sizes of red dwarfs', url: 'https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt', credit: 'E. Mamajek', licence: null },
  astronomy: { name: 'astronomy-engine', use: 'Positions and paths of the Sun, Moon and planets', url: 'https://github.com/cosinekitty/astronomy', credit: 'astronomy-engine by Don Cross', licence: 'MIT' },
  sizes: { name: 'IAU report on coordinates, 2015', use: 'Sizes of the planets and the Moon', url: 'https://doi.org/10.1007/s10569-017-9805-5', credit: 'Archinal et al. 2018', licence: FACTS },
  trek: { name: 'NASA Trek', use: 'Maps of Mercury, the Moon and Mars', url: 'https://trek.nasa.gov', credit: 'NASA', licence: null },
  solarSystemScope: { name: 'Solar System Scope', use: 'Maps of the other planets, and the rings of Saturn', url: 'https://www.solarsystemscope.com/textures/', credit: 'Solar System Scope', licence: CC_BY },
  eox: {
    name: 'EOxCloudless 2016',
    use: 'Satellite photos of the whole Earth',
    url: 'https://cloudless.eox.at',
    credit: 'EOxCloudless by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016)',
    licence: CC_BY,
  },
  beeldmateriaal: { name: 'Actueel_orthoHR aerial photos', use: 'Photos of the Netherlands', url: 'https://www.beeldmateriaal.nl/', credit: '© Beeldmateriaal.nl', licence: CC_BY },
  geoportal: { name: 'ORT10LT orthophoto', use: 'Photos of Lithuania', url: 'https://www.geoportal.lt/', credit: 'NŽT © geoportal.lt', licence: CC_BY },
  terrainTiles: { name: 'Terrain Tiles', use: 'Heights of the ground', url: 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md', credit: 'Terrain Tiles', licence: 'Several, all needing credit' },
  ahn: { name: 'AHN height model', use: 'Heights of the ground around Amsterdam', url: 'https://www.ahn.nl/', credit: 'AHN', licence: 'CC0' },
  bag3d: { name: '3DBAG', use: 'Buildings of Amsterdam', url: 'https://docs.3dbag.nl/en/copyright/', credit: '© 3DBAG by tudelft3d and 3DGI', licence: CC_BY },
  overture: { name: 'Overture Maps', use: 'Buildings of Vilnius, Birštonas and Plungė', url: 'https://www.openstreetmap.org/copyright', credit: '© OpenStreetMap contributors, Overture Maps', licence: ODBL },
  geonames: { name: 'GeoNames', use: 'Towns in the search box', url: 'https://www.geonames.org/', credit: 'GeoNames', licence: CC_BY },
} satisfies Record<string, Source>;

export type SourceKey = keyof typeof list;
export const SOURCES: Record<SourceKey, Source> = list;

/** What there is to see, as far as the credits are concerned. */
export interface InView {
  /** Whose photos of the Earth, heights, buildings and maps of planets are drawn. */
  ground: SourceKey[];
  stars: boolean;
  figures: boolean;
  milkyWay: boolean;
  galaxies: boolean;
}

/** Whom to credit for the current view, nearest things first. */
export function creditsInView({ ground, stars, figures, milkyWay, galaxies }: InView): Source[] {
  const keys: (SourceKey | false)[] = [
    ...ground,
    ...(stars ? (['gaia', 'hipparcos'] as const) : []),
    figures && 'constellations',
    milkyWay && 'arms',
    ...(galaxies ? (['desi', 'cosmicflows', 'openngc', 'planck'] as const) : []),
  ];
  return [...new Set(keys)].flatMap((key) => (key ? [SOURCES[key]] : []));
}
