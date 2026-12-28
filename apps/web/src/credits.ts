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
  csiborg: { name: 'CSiBORG', use: 'Where matter is around us, from which the history of the universe is worked out', url: 'https://doi.org/10.5281/zenodo.5851241', credit: 'Hutt et al. 2022, CSiBORG', licence: CC_BY },
  starHistory: { name: 'Madau and Dickinson 2014', use: 'How many stars formed at which time', url: 'https://doi.org/10.1146/annurev-astro-081811-125615', credit: 'Madau & Dickinson 2014', licence: FACTS },
  clearing: { name: 'Battaglia et al. 2013', use: 'Where the gas between galaxies cleared first', url: 'https://arxiv.org/abs/1211.2821', credit: 'Battaglia et al. 2013', licence: FACTS },
  quasarHistory: { name: 'Madau and Haardt 2015', use: 'How brightly quasars shone at which time', url: 'https://arxiv.org/abs/1507.07678', credit: 'Madau & Haardt 2015', licence: FACTS },
  galaxyPast: { name: 'Xiang and Rix 2022, Helmi et al. 2018, Ruiz-Lara et al. 2020 and Sanders et al. 2024', use: 'When our galaxy got its parts, and what joined it', url: 'https://arxiv.org/abs/2203.12110', credit: 'Xiang & Rix 2022, Helmi et al. 2018', licence: FACTS },
  guests: { name: 'Vasiliev et al. 2021', use: 'Where the Sagittarius Dwarf and the Large Magellanic Cloud are, and how they move', url: 'https://arxiv.org/abs/2009.10726', credit: 'Vasiliev et al. 2021', licence: FACTS },
  solarPast: { name: 'Connelly et al. 2012, Kruijer et al. 2017 and 6 other studies', use: 'When the Sun and its planets formed', url: 'https://doi.org/10.1073/pnas.1704461114', credit: 'Connelly et al. 2012, Kruijer et al. 2017', licence: FACTS },
  earthMaps: { name: 'PaleoDEMs of Scotese and Wright 2018', use: 'Land and sea of the last 540 million years', url: 'https://doi.org/10.5281/zenodo.5460860', credit: 'Scotese & Wright 2018', licence: CC_BY },
  earthPlates: { name: 'PALEOMAP plates, Scotese 2016', use: 'How continents moved in the last 540 million years', url: 'https://doi.org/10.5281/zenodo.7994000', credit: 'Kocsis & Scotese 2021', licence: CC_BY },
  olderPlates: { name: 'Cao et al. 2024', use: 'Where continents were from 1.8 billion until 540 million years ago', url: 'https://doi.org/10.5281/zenodo.13628813', credit: 'Cao et al. 2024', licence: CC_BY },
  earthPast: { name: 'Hoffman et al. 2017, Poulton et al. 2021, Lantink et al. 2022 and 8 other studies', use: 'When the Earth got its air, its ice and its days', url: 'https://doi.org/10.1126/sciadv.1600983', credit: 'Hoffman et al. 2017, Poulton et al. 2021', licence: FACTS },
  blueMarble: { name: 'Blue Marble: Next Generation', use: 'Colours of the Earth in the last few million years of its history', url: 'https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/', credit: 'NASA Earth Observatory', licence: 'Free to use, with credit' },
  moonBlow: { name: 'Canup 2004, Marinova et al. 2011, Benz et al. 1989 and Tillotson 1962', use: 'Which blow made the Moon, and how rock and iron give way', url: 'https://doi.org/10.1016/j.icarus.2003.09.028', credit: 'Canup 2004, Marinova et al. 2011', licence: FACTS },
  arms: { name: 'Reid et al. 2019', use: 'Shapes of the spiral arms of the Milky Way', url: 'https://doi.org/10.3847/1538-4357/ab4a11', credit: 'Reid et al. 2019', licence: FACTS },
  gaia: { name: 'Gaia DR4', use: 'Stars', url: 'https://www.cosmos.esa.int/web/gaia/dr4', credit: 'ESA/Gaia/DPAC', licence: NO_SELLING },
  hipparcos: { name: 'Hipparcos', use: 'Bright stars that Gaia lacks', url: 'https://www.cosmos.esa.int/web/hipparcos', credit: 'ESA Hipparcos', licence: null },
  exoplanets: { name: 'NASA Exoplanet Archive', use: 'Planets of other stars, and distances of some of those stars', url: 'https://exoplanetarchive.ipac.caltech.edu/', credit: 'NASA Exoplanet Archive', licence: 'Free to use, with credit' },
  starNames: { name: 'IAU Catalog of Star Names', use: 'Official names of stars', url: 'https://www.pas.rochester.edu/~emamajek/WGSN/IAU-CSN.txt', credit: 'International Astronomical Union', licence: 'Free to use' },
  constellations: { name: 'd3-celestial', use: 'Lines of the constellations, and other names of stars', url: 'https://github.com/ofrohn/d3-celestial', credit: 'd3-celestial by Olaf Frohn', licence: 'BSD 3-Clause' },
  brightStars: { name: 'Yale Bright Star Catalogue', use: 'Spectra of the stars one can see, how fast they turn, and what sets them apart', url: 'https://github.com/brettonw/YaleBrightStarCatalog', credit: 'Hoffleit & Warren 1991, Yale Bright Star Catalogue', licence: null },
  starSizes: { name: 'Baines et al. 2023, Boyajian et al. 2013 and 11 other studies', use: 'Sizes of 243 stars, and how some of them are tilted', url: 'https://arxiv.org/abs/2505.23514', credit: 'Baines et al. 2023, Boyajian et al. 2013', licence: FACTS },
  starColors: { name: 'Pickles stellar spectral flux library', use: 'Colours of stars', url: 'https://doi.org/10.1086/316197', credit: 'Pickles 1998', licence: FACTS },
  dust: { name: 'Edenhofer et al. 2024', use: 'Dust between the stars', url: 'https://doi.org/10.5281/zenodo.10658339', credit: 'Edenhofer et al. 2024', licence: CC_BY },
  redDwarfs: { name: 'Table of dwarf star properties', use: 'Temperatures of stars from their colours, and sizes of red dwarfs', url: 'https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt', credit: 'E. Mamajek', licence: null },
  astronomy: { name: 'astronomy-engine', use: 'Positions and paths of the Sun, Moon and planets', url: 'https://github.com/cosinekitty/astronomy', credit: 'astronomy-engine by Don Cross', licence: 'MIT' },
  sizes: { name: 'IAU report on coordinates, 2015', use: 'Sizes of planets, moons and small worlds', url: 'https://doi.org/10.1007/s10569-017-9805-5', credit: 'Archinal et al. 2018', licence: FACTS },
  jpl: { name: 'JPL orbits', use: 'Paths and turning of moons and asteroids', url: 'https://ssd.jpl.nasa.gov/', credit: 'NASA/JPL, IAU', licence: FACTS },
  trek: { name: 'NASA Trek', use: 'Maps of Mercury, the Moon and Mars', url: 'https://trek.nasa.gov', credit: 'NASA', licence: null },
  lola: { name: 'LOLA height map', use: 'Heights of the Moon', url: 'https://astrogeology.usgs.gov/search/map/moon_lro_lola_dem_118m', credit: 'NASA LOLA', licence: 'Public domain' },
  mola: { name: 'MOLA and HRSC height maps', use: 'Heights of Mars', url: 'https://astrogeology.usgs.gov/search/map/mars_mgs_mola_mex_hrsc_blended_dem_global_200m', credit: 'NASA MOLA, ESA/DLR/FU Berlin HRSC', licence: 'CC BY-SA 3.0 IGO' },
  usgs: { name: 'USGS mosaics', use: 'Maps of Venus, 14 moons, 2 dwarf planets and 2 asteroids', url: 'https://astrogeology.usgs.gov/search', credit: 'NASA, ESA, DLR, USGS', licence: 'Public domain' },
  messenger: { name: 'MESSENGER height map', use: 'Heights of Mercury', url: 'https://astrogeology.usgs.gov/search/map/mercury_messenger_global_dem_665m', credit: 'NASA MESSENGER, USGS', licence: 'Public domain' },
  magellan: { name: 'Magellan height map', use: 'Heights of Venus', url: 'https://astrogeology.usgs.gov/search/map/venus_magellan_global_topography_4641m', credit: 'NASA Magellan, USGS', licence: 'Public domain' },
  marsExpress: { name: 'HRSC height map of Phobos', use: 'Heights of Phobos', url: 'https://astrogeology.usgs.gov/search/map/phobos_mars_express_hrsc_dem_global_100m', credit: 'ESA/DLR/FU Berlin HRSC, Europlanet', licence: 'Public domain' },
  dawn: { name: 'Dawn height maps', use: 'Heights of Ceres and Vesta', url: 'https://astrogeology.usgs.gov/search/map/vesta_dawn_fc_hamo_global_dtm_93m', credit: 'NASA Dawn team, DLR', licence: 'Public domain' },
  newHorizons: { name: 'New Horizons height maps', use: 'Heights of Pluto and Charon', url: 'https://astrogeology.usgs.gov/search/map/pluto_new_horizons_lorri_mvic_global_dem_300m', credit: 'NASA, Johns Hopkins APL, Southwest Research Institute, Lunar and Planetary Institute', licence: 'Public domain' },
  osirisRex: { name: 'OSIRIS-REx shape of Bennu', use: 'Heights of Bennu', url: 'https://astrogeology.usgs.gov/search/map/bennu_osiris_rex_ocams_global_pan_mosaic_5cm', credit: 'NASA/Goddard/University of Arizona, Bennett et al.', licence: 'Public domain' },
  planetNames: { name: 'Gazetteer of Planetary Nomenclature', use: 'Names of places on planets, moons and small worlds', url: 'https://planetarynames.wr.usgs.gov/', credit: 'International Astronomical Union, USGS', licence: 'Public domain' },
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
  nationalMap: { name: 'USGS National Map imagery', use: 'Photos of the United States, without Alaska and Hawaii', url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer', credit: 'USDA, USGS The National Map: Orthoimagery', licence: 'Public domain' },
  ign: { name: 'BD ORTHO', use: 'Photos of France', url: 'https://www.data.gouv.fr/datasets/bd-ortho-r', credit: '© IGN', licence: 'Licence Ouverte 2.0' },
  swisstopo: { name: 'SWISSIMAGE', use: 'Photos of Switzerland', url: 'https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices', credit: '© swisstopo', licence: 'Free to use, with credit' },
  basemapAt: { name: 'basemap.at orthophoto', use: 'Photos of Austria', url: 'https://basemap.at/en/', credit: 'basemap.at', licence: CC_BY },
  pnoa: { name: 'PNOA', use: 'Photos of Spain', url: 'https://www.ign.es/wmts/pnoa-ma?request=GetCapabilities&service=WMTS', credit: 'PNOA CC BY 4.0 scne.es', licence: CC_BY },
  cuzk: { name: 'Ortofoto of Czechia', use: 'Photos of Czechia', url: 'https://geoportal.cuzk.cz/', credit: '© ČÚZK', licence: CC_BY },
  gsi: { name: 'GSI seamless photos', use: 'Photos of Japan', url: 'https://maps.gsi.go.jp/development/ichiran.html', credit: 'Geospatial Information Authority of Japan, GRUS images © Axelspace', licence: 'Public Data License 1.0' },
  bavaria: { name: 'DOP orthophotos of Bavaria', use: 'Photos of Bavaria', url: 'https://geodaten.bayern.de/opengeodata/', credit: 'Bayerische Vermessungsverwaltung – www.geodaten.bayern.de', licence: CC_BY },
  google: { name: 'Google Photorealistic 3D Tiles', use: 'Ground and buildings, only for people who enter a key of their own', url: 'https://developers.google.com/maps/documentation/tile/policies', credit: 'Google Maps', licence: 'Terms of Google Maps Platform' },
  seaLevel: { name: 'EGM96', use: 'Height of sea level, to place the tiles of Google', url: 'https://geographiclib.sourceforge.io/C++/doc/geoid.html', credit: 'NASA and NGA', licence: null },
  terrainTiles: { name: 'Terrain Tiles', use: 'Heights of the ground', url: 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md', credit: 'Terrain Tiles', licence: 'Several, all needing credit' },
  overture: { name: 'Overture Maps', use: 'Outlines of buildings, and what is known of their heights, roofs and walls', url: 'https://docs.overturemaps.org/attribution/', credit: '© OpenStreetMap contributors, Microsoft, Google, Overture Maps', licence: ODBL },
  zones: { name: 'timezone-boundary-builder', use: 'Time zones of places on Earth', url: 'https://github.com/evansiroky/timezone-boundary-builder', credit: '© OpenStreetMap contributors', licence: ODBL },
  ambientcg: { name: 'ambientCG', use: 'Brick, plaster, wood and stone of the homestead up close', url: 'https://ambientcg.com/', credit: 'ambientCG', licence: 'CC0' },
  crystallography: { name: 'Crystallography Open Database', use: 'Places of the atoms in crystals', url: 'https://www.crystallography.net/cod/', credit: 'Crystallography Open Database', licence: 'CC0' },
  isotopes: { name: 'NIST isotopic compositions', use: 'How many neutrons the most common kind of each atom has', url: 'https://www.nist.gov/pml/atomic-weights-and-isotopic-compositions-relative-atomic-masses', credit: 'NIST', licence: FACTS },
  electronWaves: { name: 'NIST reference data for atoms', use: 'The energy of each electron wave, to check that the waves were worked out right', url: 'https://www.nist.gov/pml/atomic-reference-data-electronic-structure-calculations', credit: 'NIST', licence: FACTS },
  packing: { name: 'Halle 2002', use: 'How much the atoms of a large molecule can move', url: 'https://doi.org/10.1073/pnas.032522499', credit: 'B. Halle 2002', licence: FACTS },
  gluonString: { name: 'Bissey et al. 2007', use: 'The shape of the gluons between three quarks', url: 'https://arxiv.org/abs/hep-lat/0606016', credit: 'Bissey et al. 2007', licence: FACTS },
  vacuum: { name: 'TOPAZ Collaboration 1997', use: 'That the charge of an electron seems stronger from closer by', url: 'https://doi.org/10.1103/PhysRevLett.78.424', credit: 'TOPAZ Collaboration 1997', licence: FACTS },
  protonSize: { name: 'Particle Data Group, size of the proton', use: 'Size of the proton', url: 'https://pdglive.lbl.gov/view/S016CR', credit: 'Particle Data Group', licence: FACTS },
  protonInside: { name: 'DOE Explains Protons', use: 'What protons and neutrons are made of', url: 'https://www.energy.gov/science/doe-explainsprotons', credit: 'U.S. Department of Energy', licence: FACTS },
  quarkLimit: { name: 'ZEUS Collaboration 2016', use: 'The largest size that a quark can have', url: 'https://arxiv.org/abs/1604.01280', credit: 'ZEUS Collaboration 2016', licence: FACTS },
  electronLimit: { name: 'Bourilkov 2000', use: 'The largest size that an electron can have', url: 'https://arxiv.org/abs/hep-ph/0002172', credit: 'D. Bourilkov 2000', licence: FACTS },
  cementScan: { name: 'Cuesta et al. 2019', use: 'The inside of the cement', url: 'https://doi.org/10.5281/zenodo.2533863', credit: 'Cuesta et al. 2019', licence: CC_BY },
  silicaForces: { name: 'van Beest et al. 1990', use: 'The forces between the atoms of glass', url: 'https://doi.org/10.1103/PhysRevLett.64.1955', credit: 'van Beest et al. 1990', licence: FACTS },
  leafScans: { name: 'Théroux-Rancourt et al. 2020', use: 'The cells of leaves and grass', url: 'https://doi.org/10.5281/zenodo.3606064', credit: 'Théroux-Rancourt et al. 2020', licence: CC_BY },
  cellScan: { name: 'Czymmek et al. 2025', use: 'The inside of a plant cell', url: 'https://www.ebi.ac.uk/empiar/EMPIAR-12659/', credit: 'Czymmek, Burch-Smith and Hurník Konečná 2025, EMPIAR-12659', licence: 'CC0' },
  chloroplastScan: { name: 'Wickramanayake and Czymmek 2024', use: 'The inside of a chloroplast, and the wall of a cell', url: 'https://www.ebi.ac.uk/empiar/EMPIAR-11831/', credit: 'Wickramanayake and Czymmek 2024, EMPIAR-11831', licence: 'CC0' },
  petalScan: { name: 'Landis 2017', use: 'The cells of a petal', url: 'https://doi.org/10.6084/m9.figshare.5258662', credit: 'Jacob Landis 2017', licence: CC_BY },
  proteinBank: { name: 'Protein Data Bank', use: 'Places of the atoms in proteins and DNA, and the shape of the pigment', url: 'https://www.rcsb.org/', credit: 'RCSB Protein Data Bank', licence: 'CC0' },
  waterForces: { name: 'Wu et al. 2006', use: 'The forces between the molecules of water', url: 'https://doi.org/10.1063/1.2136877', credit: 'Wu et al. 2006', licence: FACTS },
  redCells: { name: 'Evans and Fung 1972', use: 'The shape of red blood cells', url: 'https://doi.org/10.1016/0026-2862(72)90069-6', credit: 'Evans and Fung 1972', licence: FACTS },
  bloodScan: { name: 'OpenOrganelle, mouse kidney', use: 'The inside of a red blood cell', url: 'https://doi.org/10.25378/janelia.24020799', credit: 'CellMap Project Team, HHMI Janelia, jrc_mus-kidney-3, on OpenOrganelle', licence: CC_BY },
  tCellScan: { name: 'OpenOrganelle, T cell', use: 'The white blood cell and its nucleus', url: 'https://doi.org/10.25378/janelia.13114259', credit: 'CellMap Project Team, HHMI Janelia, jrc_jurkat-1, on OpenOrganelle', licence: CC_BY },
  algaScan: { name: 'EMPIAR-11275', use: 'The alga in the drop of rain', url: 'https://www.ebi.ac.uk/empiar/EMPIAR-11275/', credit: 'Kelley et al. 2022, EMPIAR-11275', licence: 'CC0' },
  woodScan: { name: 'Koddenberg 2025', use: 'The cells of wood', url: 'https://doi.org/10.5281/zenodo.16525101', credit: 'Tim Koddenberg 2025', licence: CC_BY },
  wallMaps: { name: 'Arnould et al. 2022', use: 'The wall of a wood cell', url: 'https://doi.org/10.5281/zenodo.6487575', credit: 'Arnould et al. 2022', licence: CC_BY },
  soilScan: { name: 'Rippner et al. 2022', use: 'The crumb of soil', url: 'https://doi.org/10.15482/USDA.ADC/1524793', credit: 'Rippner et al. 2022', licence: CC_BY },
  bacteriaScan: { name: 'Obioma et al. 2026', use: 'Bacteria on a piece of a plant', url: 'https://doi.org/10.5281/zenodo.24507062', credit: 'Obioma, Yazdanipour, Iacoviello and Barr 2026', licence: CC_BY },
  subtilisScan: { name: 'Khanna and Villa 2021', use: 'The inside of a bacterium', url: 'https://www.ebi.ac.uk/emdb/EMD-23964', credit: 'Khanna and Villa 2021, EMD-23964', licence: 'CC0' },
  organAtlas: { name: 'Human Organ Atlas', use: 'The brain, the heart, the lung and the kidney, as a whole and into their tissue', url: 'https://human-organ-atlas.esrf.fr', credit: 'The Human Organ Atlas Collaboration, ESRF', licence: CC_BY },
  cortexScan: { name: 'H01', use: 'The nerve cells of a human brain', url: 'https://h01-release.storage.googleapis.com/data.html', credit: 'Shapson-Coe et al. 2024, Lichtman Laboratory at Harvard and Google', licence: CC_BY },
  synapseScan: { name: 'CryoET Data Portal, hippocampus', use: 'A synapse of a mouse', url: 'https://cryoetdataportal.czscience.com/datasets/10534', credit: 'Glynn et al. 2025, dataset 10534 on the CryoET Data Portal', licence: 'CC0' },
  heartScan: { name: 'OpenOrganelle, mouse heart', use: 'The muscle cells of a heart', url: 'https://doi.org/10.25378/janelia.24020919', credit: 'CellMap Project Team, HHMI Janelia, jrc_mus-heart-1, on OpenOrganelle', licence: CC_BY },
  airwayScan: { name: 'OpenOrganelle, human airway', use: 'The lining of an airway', url: 'https://openorganelle.janelia.org/datasets/jrc_hum-airway-14953vc', credit: 'CellMap Project Team, HHMI Janelia, jrc_hum-airway-14953vc, on OpenOrganelle', licence: CC_BY },
  tailScan: { name: 'CryoET Data Portal, tail of a sperm cell', use: 'The tubes inside a tail that is built like a cilium', url: 'https://cryoetdataportal.czscience.com/datasets/10005', credit: 'Chen et al. 2023, dataset 10005 on the CryoET Data Portal', licence: 'CC0' },
  hairScan: { name: 'OpenOrganelle, mouse hair', use: 'A hair in its root', url: 'https://openorganelle.janelia.org/datasets/jrc_mus-guard-hair-follicle', credit: 'CellMap Project Team, HHMI Janelia, jrc_mus-guard-hair-follicle, on OpenOrganelle', licence: CC_BY },
  filterScan: { name: 'OpenOrganelle, filters of mouse kidneys', use: 'The filters of a kidney', url: 'https://openorganelle.janelia.org/datasets/jrc_mus-kidney-glomerulus-2', credit: 'CellMap Project Team, HHMI Janelia, jrc_mus-kidney-3 and jrc_mus-kidney-glomerulus-2, on OpenOrganelle', licence: CC_BY },
  appleScan: { name: 'Schut et al. 2023', use: 'The rotten apple as a whole, and its colours', url: 'https://doi.org/10.5281/zenodo.8167285', credit: 'Schut, Trull and Couvée 2023', licence: CC_BY },
  bruisePicture: { name: 'Xu et al. 2024', use: 'The bruise in an apple', url: 'https://doi.org/10.3390/foods13040602', credit: 'Xu et al. 2024', licence: CC_BY },
  fleshPicture: { name: 'Rinaldi et al. 2024', use: 'The flesh of an apple', url: 'https://doi.org/10.3390/foods13142182', credit: 'Rinaldi et al. 2024', licence: CC_BY },
  appleCellScan: { name: 'Su et al. 2022', use: 'A cell of an apple', url: 'https://doi.org/10.3390/foods11213518', credit: 'Su et al. 2022', licence: CC_BY },
  mouldScan: { name: 'Zhou et al. 2023', use: 'The mould in an apple', url: 'https://doi.org/10.3390/foods12030479', credit: 'Zhou et al. 2023', licence: CC_BY },
  vinegarScan: { name: 'CryoET Data Portal, bacteria in cellulose', use: 'The bacteria that make vinegar', url: 'https://cryoetdataportal.czscience.com/datasets/10024', credit: 'Nicolas et al. 2021, dataset 10024 on the CryoET Data Portal', licence: 'CC0' },
  heartStrain: { name: 'Yingchoncharoen et al. 2013', use: 'How much shorter the chambers of a heart get with each beat', url: 'https://figshare.utas.edu.au/articles/journal_contribution/Normal_ranges_of_left_ventricular_strain_a_meta-analysis/22899308', credit: 'Yingchoncharoen et al. 2013', licence: FACTS },
  heartVolume: { name: 'Carlsson, Aspects on Cardiac Pumping', use: 'How little a whole heart changes its size as it beats', url: 'https://lup.lub.lu.se/record/548154', credit: 'M. Carlsson, Lund University', licence: FACTS },
  heartStripes: { name: 'Kobirumaki-Shimozawa et al. 2021', use: 'How far the stripes of a heart move together with each beat', url: 'https://doi.org/10.1085/jgp.202012860', credit: 'Kobirumaki-Shimozawa et al. 2021', licence: FACTS },
  breathing: { name: 'East Tennessee State University, volumes of the lungs', use: 'How much air goes in and out of lungs', url: 'https://faculty.etsu.edu/currie/respvolumes.htm', credit: 'East Tennessee State University', licence: FACTS },
  ciliaBeat: { name: 'Mesdjian et al. 2022', use: 'How fast the cilia of an airway beat', url: 'https://doi.org/10.1103/PhysRevLett.129.038101', credit: 'Mesdjian et al. 2022', licence: FACTS },
  ciliaWaves: { name: 'Dey, Massiera and Pitard 2023', use: 'How long the waves are that run over cilia', url: 'https://arxiv.org/abs/2310.16770', credit: 'Dey, Massiera and Pitard 2023', licence: FACTS },
  tubesSlide: { name: 'Satir 1968', use: 'That the tubes in a cilium slide and keep their length', url: 'https://doi.org/10.1083/jcb.39.1.77', credit: 'P. Satir 1968', licence: FACTS },
  brainPulse: { name: 'Terem et al. 2018', use: 'How far a brain moves with each heartbeat', url: 'https://doi.org/10.1002/mrm.27236', credit: 'Terem et al. 2018', licence: FACTS },
  brainFunnel: { name: 'Greitz et al. 1992', use: 'Which parts of a brain move most with each heartbeat', url: 'https://doi.org/10.1007/BF00596493', credit: 'Greitz et al. 1992', licence: FACTS },
  arteryPulse: { name: 'Warnert et al. 2016', use: 'How much wider an artery of the brain gets with each heartbeat', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5322578/', credit: 'Warnert et al. 2016', licence: FACTS },
  nerveSignals: { name: 'Simões et al. 2025', use: 'How often a nerve cell in our grey matter sends a signal', url: 'https://arxiv.org/abs/2512.10834', credit: 'Simões et al. 2025', licence: FACTS },
  messengers: { name: 'Clements et al. 1992', use: 'How long messengers stay in a synapse', url: 'https://doi.org/10.1126/science.1359647', credit: 'Clements et al. 1992', licence: FACTS },
  bubbleContent: { name: 'Counting the number of glutamate molecules in single synaptic vesicles', use: 'How many messengers are in one bubble of a nerve cell', url: 'https://pure.psu.edu/en/publications/counting-the-number-of-glutamate-molecules-in-single-synaptic-ves/', credit: 'Pennsylvania State University', licence: FACTS },
  messengerSpread: { name: 'Nielsen et al. 2004', use: 'How fast messengers spread in a synapse', url: 'https://doi.org/10.1016/j.neuron.2004.04.003', credit: 'Nielsen, DiGregorio and Silver 2004', licence: FACTS },
  capillaries: { name: 'BioNumbers 115133', use: 'How fast red cells go through the finest vessels', url: 'https://bionumbers.hms.harvard.edu/bionumber.aspx?id=115133', credit: 'BioNumbers', licence: FACTS },
  kidneyFlow: { name: 'European Renal Association, Understanding kidneys', use: 'How much our kidneys filter in a day', url: 'https://www.era-online.org/publications/understanding-kidneys', credit: 'European Renal Association', licence: FACTS },
  poreSpeed: { name: 'Wang et al. 2012', use: 'How fast the pores of a leaf open and close', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3510123/', credit: 'Wang et al. 2012', licence: FACTS },
  starchClock: { name: 'Scialdone et al. 2013', use: 'How a leaf uses up its starch at night', url: 'https://doi.org/10.7554/eLife.00669', credit: 'Scialdone et al. 2013', licence: FACTS },
  celluloseSpeed: { name: 'Paredez et al. 2006', use: 'How fast a cell makes threads of cellulose', url: 'https://doi.org/10.1126/science.1126551', credit: 'Paredez, Somerville and Ehrhardt 2006', licence: FACTS },
  mouldSpeed: { name: 'Tannous et al. 2016', use: 'How fast blue mould spreads', url: 'https://doi.org/10.1002/fsn3.324', credit: 'Tannous et al. 2016', licence: FACTS },
  threadSpeed: { name: 'Moore, Robson and Trinci, 21st Century Guidebook to Fungi', use: 'How fast threads of mould grow', url: 'https://www.davidmoore.org.uk/21st_Century_Guidebook_to_Fungi_PLATINUM/Ch04_09.htm', credit: 'Moore, Robson and Trinci', licence: FACTS },
  ribbonSpeed: { name: 'Brown et al. 1976', use: 'How fast bacteria spin cellulose', url: 'https://doi.org/10.1073/pnas.73.12.4565', credit: 'Brown, Willison and Richardson 1976', licence: FACTS },
  soilWater: { name: 'Cornell University, soil and water', use: 'How soil dries after rain', url: 'https://nrcca.cals.cornell.edu/soil/CA2/CA0212.1-3.php', credit: 'Cornell University', licence: FACTS },
  cellTexture: { name: 'PVEducation, surface texturing', use: 'What pyramids on a solar cell do to light', url: 'https://www.pveducation.org/pvcdrom/design/surface-texturing', credit: 'C. Honsberg and S. Bowden, PVEducation', licence: FACTS },
  cellDiffusion: { name: 'PVEducation, diffusion length', use: 'How far electrons stray in a solar cell', url: 'https://www.pveducation.org/node/85', credit: 'C. Honsberg and S. Bowden, PVEducation', licence: FACTS },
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
  /** Matter in the history of the universe. */
  matter: boolean;
  /** While its gas clears, and while there are more quasars than today. */
  clearing: boolean;
  flares: boolean;
  /** The history of our galaxy, or of the Solar System. */
  galaxyPast: boolean;
  solarPast: boolean;
  /** That of the Earth: from maps, only from its plates, or neither. */
  earthPast: 'maps' | 'plates' | 'older' | null;
  /** The glowing fog before that. How hot it was, and when, follows from what Planck measured. */
  fog: boolean;
}

/** Whom to credit for the current view, nearest things first. */
export function creditsInView({ ground, stars, figures, milkyWay, galaxies, matter, clearing, flares, galaxyPast, solarPast, earthPast, fog }: InView): Source[] {
  const keys: (SourceKey | false)[] = [
    ...ground,
    ...(stars ? (['gaia', 'hipparcos'] as const) : []),
    figures && 'constellations',
    solarPast && 'solarPast',
    ...(earthPast === 'maps' ? (['earthMaps', 'earthPlates', 'blueMarble'] as const) : []),
    earthPast === 'plates' && 'olderPlates',
    earthPast === 'older' && 'moonBlow',
    earthPast !== null && 'earthPast',
    ...(galaxyPast ? (['galaxyPast', 'guests', 'arms'] as const) : []),
    milkyWay && 'arms',
    ...(matter ? (['csiborg', 'starHistory'] as const) : []),
    clearing && 'clearing',
    flares && 'quasarHistory',
    (fog || clearing) && 'planck',
    ...(galaxies ? (['desi', 'cosmicflows', 'openngc', 'planck'] as const) : []),
  ];
  return [...new Set(keys)].flatMap((key) => (key ? [SOURCES[key]] : []));
}
