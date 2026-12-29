# Universe Explorer: build plan

A browser app that opens on the whole mapped universe and zooms, without a cut or loading screen, down to a single house on Earth, then into the things around it: a grain of salt, a leaf, a drop of blood, down to their cells and atoms. You can also leave that path at any point and roam freely: between galaxies, around planets, or on foot down a street. Everything on screen is either real catalogue data or labelled as an illustration.

Facts marked ✅ were checked against the live source on 2026-12-22, or on 2026-12-23 and 24 for everything below one metre. Facts marked ◻ come from general knowledge and need checking before we build on them.

## 1. What "real" means at each scale

Real data does not exist at every scale for every place. This table is the honest scope.

| Scale | Real | Not real, shown with an "illustration" label |
|---|---|---|
| Observable universe | Galaxy and quasar positions from sky surveys; the cosmic microwave background as the outer shell | Nothing. Survey gaps stay visibly empty |
| Other galaxies | Position, distance, brightness; photographs of nearby ones | Their individual stars and planets |
| Milky Way | Stars with measured distances, mostly in our part of the disc | The overall spiral shape, and the far side |
| Other star systems | Star properties, planet orbits and sizes | Planet surfaces |
| Solar System | Positions, sizes, surface maps | Some touched-up maps: the colours of the giant planets. Venus is as radar saw it, and gaps in the maps of far moons are left dim |
| Moon and Mars | Orbital imagery and terrain | Nothing. No houses, obviously |
| Earth | Terrain, imagery, building footprints and heights, and whether most roofs slope | Building facades, unless Google 3D Tiles are used |
| Things at the homestead | Their sizes and what they are made of, and the meadow | The homestead and the objects themselves, which we place there |
| Tissue and cells | Electron microscope scans of real cells, as stand-ins | Colours, and the joins between one scan and the next |
| Molecules and crystals | Measured position of every atom | How molecules are packed between the measured ones; every atom in glass; all motion |
| Inside an atom (Phase 11) | How many protons, neutrons and electrons there are, how large a proton is, how far out the electrons are | Every picture of it: nobody has seen any. The zoom stops at one quark or electron, as neither has a size that anybody could measure |

**Consequence:** the full zoom to a house works along one path: universe → Milky Way → Sun → Earth → house. You can roam anywhere, including to any other galaxy, but there is no real data to land on there.

**Below one metre there is a third label, "stand-in".** Nobody has scanned one leaf all the way from its surface to its atoms. Each step is real data, but from a different specimen: one plant's cell, another's chloroplast, a protein from a third. The info card says which.

## 2. Main decisions

| Decision | Choice | Why |
|---|---|---|
| Platform | Web, desktop browsers first | No install, shareable links to any location |
| Renderer | three.js `WebGLRenderer` with a reversed depth buffer | Mature, and precise from 1 m to the edge of the universe. WebGPU support in the 3D Tiles library is still an [open issue](https://github.com/NASA-AMMOS/3DTilesRendererJS/issues/1380) ✅ |
| Planet surfaces | Our own, in `packages/layers` (changed in Phase 1) | It drapes photos over roofs, joins several countries' photos and handles collisions. `3d-tiles-renderer` only draws Google's tiles, for people with a key (Phase 5) |
| Language and build | TypeScript and Vite. React for the overlay UI only | The render loop needs direct control, so no react-three-fiber |
| Data pipeline | Python: astropy, numpy, pyarrow, duckdb | Standard astronomy tools; Python 3.10 is already installed |
| Data hosting | Static files on any host with HTTP range requests | No backend to run |

**Rejected:** CesiumJS (excellent for Earth, but its scene is built around one globe) and Unreal or Unity (heavy install, no easy sharing). [Gaia Sky](https://gaiasky.space) and [OpenSpace](https://www.openspaceproject.com) are open-source desktop apps that already cover much of this. They are worth trying first as references, and Gaia Sky's star octree is the model for ours.

## 3. The hard problem: 45 orders of magnitude

The universe is about 10²⁷ m across, a front door is about 1 m, an atom is about 10⁻¹⁰ m and the zoom ends 10⁻¹⁸ m from a quark. Even a 64-bit number cannot hold all three:

| Position measured from the centre, at | Smallest 64-bit step | Smallest 32-bit (GPU) step |
|---|---|---|
| Edge of the observable universe | 69 million km | useless |
| Edge of the Milky Way | 66 km | useless |
| Neptune's orbit | 1 mm | 524 km |
| Earth's surface | 1 nm, wider than an atom | 0.5 m |
| A house, measured from its own ground frame 10 m away | 0.000002 nm | 1 µm |

Six techniques solve it together:

1. **Nested reference frames.** Each has its own origin, units and 64-bit coordinates.
   `Universe (Mpc) → Milky Way (pc) → Star system (AU) → Planet (m) → Local ground (m)`
   The camera always belongs to exactly one frame. Crossing a boundary re-expresses the same view in the next frame, with different enter and exit distances so it never flickers between two.
2. **Camera-relative rendering.** Subtract the camera position on the CPU in 64-bit, then send only small offsets to the GPU. Each data tile stores a 64-bit centre plus small local offsets.
3. **Layered drawing.** Draw one layer for each frame the camera is inside, farthest first, and clear depth between them. That is one layer in deep space and four on Earth, where stars, planets and ground are all in view. Ground and planet share a layer so that hills and buildings can hide each other.
4. **Logarithmic zoom.** One scroll step changes distance by a fixed percentage. Fly-to routes go up to the shared parent frame, across, then down.
5. **Frames on demand.** Roaming means any star, planet or patch of ground can be the place you are standing, so frames cannot be a fixed list. One is created around whatever you approach and dropped when you leave. A planet needs only one, because 64-bit metres measured from its centre are accurate to a nanometre anywhere on the surface. That is enough down to about a millimetre; smaller things need the next technique.
6. **Frames inside objects** (Phase 6). Each object you can zoom into hangs its own chain off the local ground frame, never off the planet:
   `Local ground (m) → Object (mm) → Cell or grain (µm) → Molecule or crystal (nm)`
   Phase 11 goes on inside whichever atom the camera is at, with frames that are made there and removed again:
   `Molecule or crystal (nm) → Atom (pm) → Nucleus (fm) → Quark or electron (am)`
   Space is empty, but matter is solid, so the zoom also has to get through the surface. A cutaway opens ahead of the camera and closes behind it. Once inside, the sky and landscape are hidden and need not be drawn.

Brightness needs the same care: exposure adapts automatically with scale, or the view is either black or white almost everywhere.

## 4. Data sources

| Layer | Source | Size and status | Licence |
|---|---|---|---|
| Distant galaxies, quasars | [DESI DR1](https://data.desi.lbl.gov/doc/releases/dr1/) clustering catalogues v1.5 | 11.3M rows, 1.26 GB; avoids the 22 GB full catalogue ✅ | CC BY 4.0 ✅ |
| Nearby galaxies | [Cosmicflows-4](https://cdsarc.cds.unistra.fr/viz-bin/cat/J/ApJ/944/94) | 55,877 galaxies, 2.4 MB ✅. Their measured distances are used where they are more exact than those from speed: for 1,998 of them | CC BY 4.0 ✅ |
| Names and shapes of galaxies | [OpenNGC](https://github.com/mattiaverga/OpenNGC) | 10,522 galaxies ✅ | CC BY-SA 4.0 ✅ |
| Background shell | [Planck 2018 SMICA map](https://www.cosmos.esa.int/web/planck/planck-data-use) of the microwave background | 384 MB, made into one picture of 0.5 MB ✅ | **CC BY-NC 3.0 IGO** ✅ |
| Stars | [Gaia DR4](https://www.cosmos.esa.int/web/gaia/dr4), released this month | 2.0B stars, 586 GB; query only the columns we need ✅ | **CC BY-NC 3.0 IGO** ✅ |
| Brightest stars | Hipparcos, because Gaia is incomplete for the very brightest | 117,955 ✅ | None stated ✅ |
| Exoplanets | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu) | 6,488 planets around 4,877 stars ✅ | Free to use, with credit ✅ |
| Planet positions | `astronomy-engine` 2.1.19 | Computed in the browser ✅ | MIT ✅ |
| Mercury, Moon, Mars imagery | [NASA Trek](https://trek.nasa.gov/tiles/apidoc/trekAPI.html?body=moon) tiles | Load from a browser ✅ | None stated; NASA pictures are generally free of copyright ✅ |
| Other planets' imagery | [Solar System Scope](https://www.solarsystemscope.com/textures/) | 1.9 MB, comes with the app ✅ | CC BY 4.0 ✅ |
| Earth terrain | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Zoom 0–15, load from a browser ✅ | [Credits required](DATA_LICENSES.md) ✅ |
| Earth imagery | [Sentinel-2 cloudless 2016](https://cloudless.eox.at/documentation/license) | 10 m per pixel, load from a browser ✅ | CC BY 4.0; 2018 and later are non-commercial ✅ |
| Sharper photos of nine countries and Bavaria | Their own mapping agencies, see Phase 5 | 8 cm to 2 m per pixel, load from a browser ✅ | [Open, most need credit](DATA_LICENSES.md) ✅ |
| Maps of Venus, 14 moons, 2 dwarf planets and 2 asteroids | [USGS Astrogeology](https://astrogeology.usgs.gov/search) mosaics of spacecraft photos and radar | 50 MB, comes with the app ✅ | Public domain ✅ |
| Heights of Mercury, Venus, Phobos, Ceres, Vesta, Pluto, Charon and Bennu | The same, made by the teams of the spacecraft | Comes with the app ✅ | Public domain ✅ |
| Heights of the Moon and Mars | LOLA, MOLA and HRSC, through USGS and MIT | 61 MB, comes with the app ✅ | Public domain, CC0 and CC BY-SA 3.0 IGO ✅ |
| Buildings | [Overture Maps](https://docs.overturemaps.org/guides/buildings/) release 2026-12-16 | Global, monthly ✅ | ODbL ✅ |

**How many stars are usable?** In a 500,000-row random sample of DR4, 12.8% had a distance signal at least five times its error ✅. That suggests roughly 257 million stars overall. At 12 bytes each that is about 3 GB of tiles. Version 1 ships the brightest 10 million, about 120 MB in total, streamed as needed. Since Phase 17 another 50 million come with the app, in a form that takes 6 bytes a star with its number instead of 20. All others are packed since Phase 5: 5 GB for 247 million, which needs a host of its own.

### The house level

10 m imagery makes a house about one pixel, so satellite data alone is not enough.

| Option | Result | Catch |
|---|---|---|
| **A. Open data** (default) | Correct footprint, height and terrain, with plain walls | Needs sharper aerial photos per country to look good |
| **B. Google Photorealistic 3D Tiles** | Real textured houses | Returns [403 for projects under EEA terms](https://developers.google.com/maps/comms/eea/map-tiles) ✅; 1,000 free sessions a month, then [$6 per 1,000](https://developers.google.com/maps/billing-and-pricing/pricing) ✅; no offline caching ✅ |

A is built, in Phase 1. B is an optional switch since Phase 5, for people with an eligible key.

### Below one metre

| Layer | Source | Size and status | Licence |
|---|---|---|---|
| Crystals: salt, sand, iron | [Crystallography Open Database](https://www.crystallography.net/cod/) | Salt is entry 9003308, sand (quartz) 9000775 and iron 9000657 ✅. Silicon, for the solar panel, is 9011998 ✅ | CC0 ✅ |
| Proteins, DNA | [Protein Data Bank](https://www.rcsb.org) | Every atom's position; loads straight into a browser ✅ | CC0 ✅ |
| Animal and human cells | [OpenOrganelle](https://openorganelle.janelia.org) | Whole-cell scans in small blocks, so we fetch only what is needed; loads straight into a browser ✅ | [CC BY 4.0](https://registry.opendata.aws/janelia-cosem/) ✅ |
| Plant cells | [EMPIAR](https://www.ebi.ac.uk/empiar/) 12659, leaf of *Nicotiana benthamiana*, a relative of tobacco | 624 GB. We use 103 slices of its low resolution images ✅ | CC0 ✅ |
| Chloroplast | EMPIAR 11831, tobacco leaf | 544 MB, of which three slices are used ✅ | CC0 ✅ |
| Leaf and grass, inside | [X-ray scans of 74 plants](https://zenodo.org/records/3606064), among them tree leaves and reed grass (*Calamagrostis arundinacea*) | 0.63 GB, of which maple and reed grass are used ✅. Pores do not show in it, so they are drawn in | CC BY 4.0 ✅ |
| Petal | [Skin of a *Gilia stellata* petal](https://doi.org/10.6084/m9.figshare.5258662), by light microscope | 2.3 GB ✅ | CC BY 4.0 ✅ |
| Cement | X-ray scans of hardened cement: [wide](https://zenodo.org/records/7275149) and [close up](https://zenodo.org/records/2533863) | 15.1 and 13.5 GB. Only 4.2 GB of the close one is used ✅. The wide one only comes as a whole, so pebbles and sand are drawn in | CC BY 4.0 ✅ |
| Crystals in rock, concrete and grass | Crystallography Open Database: feldspar 9000189, calcium hydroxide 1001768 and cellulose 4114994 ✅ | A few kB each ✅ | CC0 ✅ |
| Hair | OpenOrganelle `jrc_mus-guard-hair-follicle`, a hair of a mouse in its root. No open scan of a human one was found | Only blocks of it ✅ | CC BY 4.0 ✅ |
| Red cells | OpenOrganelle [`jrc_mus-kidney-3`](https://doi.org/10.25378/janelia.24020799), a vessel in the kidney of a mouse | Only blocks of it ✅. No open scan of human ones was found | CC BY 4.0 ✅ |
| White cell | OpenOrganelle [`jrc_jurkat-1`](https://doi.org/10.25378/janelia.13114259), human T cells grown in a laboratory | Only blocks of it ✅ | CC BY 4.0 ✅ |
| Alga | [EMPIAR 11275](https://www.ebi.ac.uk/empiar/EMPIAR-11275/), *Chlamydomonas* frozen in water | 112 slices around one cell ✅ | CC0 ✅ |
| Pine wood | [X-ray scan](https://doi.org/10.5281/zenodo.16525101) with voxels of 0.9 µm | ✅ | CC BY 4.0 ✅ |
| Wall of a wood cell | [Maps of poplar](https://doi.org/10.5281/zenodo.6487575), made with an atomic force microscope | Two of them ✅. None of pine was found | CC BY 4.0 ✅ |
| Soil | [X-ray scan of forest soil](https://doi.org/10.15482/USDA.ADC/1524793) with voxels of 0.65 µm | One slice, and its outline marked by hand by its makers ✅ | CC BY 4.0 ✅ |
| Bacteria on a plant | [X-ray scan of walnut shell char](https://doi.org/10.5281/zenodo.24507062) with voxels of 0.126 µm | One of 12 samples ✅ | CC BY 4.0 ✅ |
| Inside of a bacterium | [EMD-23964](https://www.ebi.ac.uk/emdb/EMD-23964), *Bacillus subtilis* | One volume ✅ | CC0 ✅ |
| Whole organs | [Human Organ Atlas](https://human-organ-atlas.esrf.fr): X-ray scans of whole human organs, and of spots in them ten times sharper | Read in blocks from its open storage ✅ | CC BY 4.0 ✅ |
| Nerve cells | [H01](https://h01-release.storage.googleapis.com/data.html), a cubic millimetre of human cortex | 1.4 PB, of which 0.2 GB are used ✅ | CC BY 4.0 ✅ |
| Heart, airway and kidney cells | OpenOrganelle `jrc_mus-heart-1`, `jrc_hum-airway-14953vc`, `jrc_mus-kidney-3` and `jrc_mus-kidney-glomerulus-2` | Only blocks of them ✅ | CC BY 4.0 ✅ |
| Synapse, and the tail of a sperm cell | [CryoET Data Portal](https://cryoetdataportal.czscience.com), datasets 10534 and 10005 | Some slices ✅ | CC0 ✅ |
| Rotten apple | [X-ray scans of 120 apples](https://doi.org/10.5281/zenodo.8167285) after eight months in a store, with photos of the same apples cut to slices | 103 GB, of which the slices of one apple are used ✅ | CC BY 4.0 ✅ |
| Bruise, flesh, a cell and mould of apples | Pictures in four articles: [bruise](https://doi.org/10.3390/foods13040602), [flesh](https://doi.org/10.3390/foods13142182), [cell](https://doi.org/10.3390/foods11213518) and [mould](https://doi.org/10.3390/foods12030479) | No open scan of the flesh of an apple at this size was found, so these are printed pictures ✅ | CC BY 4.0 ✅ |
| Bacteria that make vinegar | [CryoET Data Portal](https://cryoetdataportal.czscience.com/datasets/10024), dataset 10024 | Some slices of two scans ✅ | CC0 ✅ |
| Surface of a solar cell | No open picture found, so its pyramids are drawn at the angle that the crystal gives them | | |

[Mol*](https://molstar.org) 5.14 (MIT ✅) is the standard web viewer for molecules, but it brings its own renderer and camera. We use it to read the files at most, and draw the atoms ourselves so that the zoom stays unbroken.

## 5. Structure

```
apps/web/            Vite app: HUD, search, info cards
packages/engine/     frames, camera, layered renderer, exposure (no UI, no React)
packages/layers/     galaxies, milky-way, stars, solar-system, planet-surface, objects, cells, atoms
pipeline/            Python: fetch → clean → convert → tile → validate
data/                git-ignored; downloads and generated tiles
DATA_LICENSES.md     per-source licence and credit text
```

**Point tiles** (stars and galaxies share one format): an octree where children add to what their parent holds. For stars a node holds the brightest, and for galaxies a fair sample, so that the web looks the same however much of it has loaded. Each point is 12 bytes: position within the node, brightness or size, colour, and for galaxies the way they are tilted. Object IDs live in separate files, loaded only when something is clicked. The Sun sits a third of the way along each side of the outermost cube. In the middle it would lie on the edge of eight cubes at every level, and all of them would have to be drawn.

## 6. Phases

Each phase ends in something you can use. The riskiest work comes first.

### Phase 0: Scale engine (medium)
Frames, camera, layered renderer and zoom, using placeholder spheres and grids instead of data.
- [x] Zoom from 10²⁷ m to 1 m and back in one continuous gesture
- [x] Automated test: no object moves more than 0.5 px when the frame changes
- [x] No visible jitter 2 m above Earth's surface
- **If this fails, stop and rethink. Everything else depends on it.**

### Phase 0B: Free roaming (medium)
Phase 0 on its own can only turn around and zoom on one fixed house. This adds free movement, still with placeholder objects. It comes before real data because frames on demand change the engine that every later phase builds on. The zoom slider stays; there are no fly buttons.

| Mode | How it works |
|---|---|
| **Fly** | `W A S D` to move, `Q` and `E` for down and up, drag to look. Speed scales with the distance to the nearest object, so it feels the same beside a house and between galaxies. `Shift` goes faster |
| **Focus** | Double-click any object to make it the new centre for turning and zooming. `Esc` returns to flying |
| **Walk** | Land anywhere on a planet and move at eye height, following the ground |
| **Home** | `H` returns to the starting view, so nobody gets stranded in empty space |

- [x] Take off from the house, fly to the far side of Earth, land and walk, with no visible jump
- [x] Fly to Mars, another star and another galaxy without passing through the house, then return with one key
- [x] Frames appear and disappear around you without shifting anything by more than 0.5 px
- [x] No jitter 2 m above the ground at 100 random places on Earth, not only at the house
- [x] The camera never ends up inside a planet or below ground, at any speed

### Phase 1: Earth to house (medium) — done 2026-12-23
Real terrain and imagery for the whole Earth, and real buildings in two cities, chosen on 2026-12-23: **Amsterdam** as the main one, because its open data is the most detailed, and **Vilnius** as the second.

| Part | Amsterdam | Vilnius | Everywhere else |
|---|---|---|---|
| Photos | [Dutch national photos](https://www.beeldmateriaal.nl/), about 8 cm per pixel, all of the Netherlands. CC BY 4.0 ✅ | [Lithuanian national photos](https://www.geoportal.lt/), about 35 cm per pixel, all of Lithuania. CC BY 4.0 ✅ | Sentinel-2 cloudless 2016, 10 m per pixel. CC BY 4.0 ✅ |
| Ground | AHN bare-ground model, CC0 ✅ | AWS Terrain Tiles ✅ | AWS Terrain Tiles ✅ |
| Buildings | [3DBAG](https://3dbag.nl): 78,381, with measured walls and roof shapes. CC BY 4.0 ✅ | Overture: 31,331, with flat roofs. 60% have a measured height, and the rest are estimated from floors or neighbours. ODbL ✅ | Overture, since Phase 5. ODbL ✅ |
| Starts at | The Rembrandt House | The House of Signatories | Any `#latitude,longitude,metres` |

Two faults in the sources are corrected: where the Dutch photos are blank, as over the IJsselmeer lakes, the satellite picture shows instead, and false needles in the worldwide heights, up to 4,000 m tall along some coasts, are removed.

All credits are in [DATA_LICENSES.md](DATA_LICENSES.md). Not used: Vilnius's own 3D building model, because no licence is stated ✅.

**Birštonas and Plungė** were added later the same day, in the same way as Vilnius: 1,975 and 7,987 buildings, starting at St Anthony's Church and the Oginski Palace. Their outlines and photos are real, but nearly all their heights are guesses from the size of the building, because the map records a height or number of floors for only 3% of buildings in Birštonas and almost none in Plungė.

Known limits: windows and wall colours are drawn in; trees and cars are flat, as part of the photo; canals lie at street level; land below sea level outside Amsterdam is drawn at 0 m; and it is always daytime near the ground, unless you press `N` (since Phase 2).
- [x] Go from the full globe to 50 m above a chosen house, by coordinates in the URL
- [x] Buildings sit on the terrain, neither floating nor buried. Checked on 8,444 buildings around the two starting points: none float, and one in Vilnius has a corner under a steep slope
- [x] Walk the city's streets without passing through buildings
- [x] Roam the rest of Earth over real terrain and imagery. Buildings exist only in the four towns until Phase 5
- [x] Works with no API keys

### Phase 2: Solar System and stars (large) — done 2026-12-23
Planets, Moon and the first 10 million stars, with the tile pipeline.

| Part | What is there |
|---|---|
| Stars | 9,999,940: the brightest from Gaia DR4, down to magnitude 13.5, and 9,904 bright ones from Hipparcos that Gaia lacks. 120 MB in 1,541 tiles, of which the sky seen from Earth needs about 12 MB |
| Names | 446 official star names. Every other star shows its catalogue number |
| Constellations | All 88, drawn through the stars themselves, so they come apart as you leave the Sun |
| Planets and Moon | Real positions, tilts and rotation, for the moment the page is opened or `?time=` in the address |
| Surfaces | NASA maps of Mercury, the Moon and Mars; Venus by radar; pictures of the giant planets, and Saturn's rings |

`N` switches between day and night near the ground (since Phase 20, between the light of the moment and always day or night), and `C` shows or hides the constellations.

Known limits:
- About 3% of the stars down to magnitude 13.5 are missing, mostly hot ones fainter than magnitude 8, because Gaia's smaller bulk files leave them out.
- Dust between us and a star was not allowed for, and sizes were within 40% for nine stars checked. Phase 18 mended both.
- Of all the moons, only ours was there. Others came in Phase 14. Planets move since Phase 5.
- Standing on the Moon or Mars, one pixel of the photo is over 100 m wide. Their mountains came in Phase 5.
- The view leaves out the bending of light by air, and the shift of up to 0.35 arcminutes caused by Earth's own speed.
- The 60 fps target is not confirmed yet. On 2026-12-23 the performance test failed, with a median of 19 to 32 ms a frame, on a laptop that was on battery and busy with other work. The same zoom without any stars was just as slow, so it was run again on an idle, plugged-in one: see Phase 3.

- [x] From Earth, constellations match the real sky to within 1 arcminute. 183 bright named stars, the Sun, Moon and planets were compared with astropy, from Amsterdam and Sydney. The worst star is 0.44 arcminutes off and the worst planet 0.71
- [x] Known distances check out, such as Sirius at 2.64 pc
- [x] Zooming out from Earth passes the planets, then the stars, with no gap
- [x] Fly to any planet, or to any star in the catalogue, and look around from there

### Phase 3: Galaxies and the opening view (large) — done 2026-12-23
DESI, Cosmicflows-4, the Milky Way model and the microwave background.

| Part | What is there |
|---|---|
| Galaxies and quasars | 11,305,135: 11,242,949 from DESI DR1, out to 23 billion light-years, and 62,186 nearer ones all over the sky. 136 MB in 1,700 tiles, of which the opening view loads about 8 MB |
| Names | 77 well-known galaxies and 10 clusters and groups are labelled as you pass. Search finds 10,249 by name or number. Any other shows its catalogue number, or its place on the sky |
| Up close | Any galaxy opens up into a disc, a smooth ball or, if small, an irregular patch, at its own size and colour. The stars in it are an illustration, and the page says so |
| Milky Way | A picture with its bar and six arms where [radio telescopes have measured them](https://doi.org/10.3847/1538-4357/ab4a11). The far side is a guess, and the page says it is an illustration |
| Oldest light | Planck's map as the outer shell, in false colours, 45 billion light-years away |

The page now opens 1.3 billion light-years out, where the web shows best, instead of outside everything. Zooming out still shows all of it.

Known limits:
- The catalogue puts Andromeda at 0.748 Mpc, 4% nearer than the usual 0.78. The catalogue's value is kept.
- Beyond roughly 100 million light-years most distances come from redshift, which stretches clusters into streaks that point at us. The page explains this. Small groups come apart in the same way: at Stephan's Quintet only one of the five galaxies is in sight.
- DESI gives no brightness for its red, busy and quasar samples in these files, so their size and colour are typical of their kind. Only galaxies with a name have a known tilt; the rest point any way at all.
- The round patches in the south are real: they are the places where DESI had pointed its telescope by its first release.
- 273 named galaxies are left out because nobody has published how far away they are.
- Flying out of the Milky Way by hand can take two minutes, because the speed follows the nearest star. Zooming or searching takes seconds.
- Frame rate: with the laptop otherwise idle, the full zoom passes its test, with a median of 17.6 ms a frame and 24 to 27 ms for the slowest twentieth. That is about 57 frames a second, just short of 60. It fails when other programs are busy, or once the laptop has slowed itself down: under load its processor was seen to drop to 13% of its normal speed within a minute. Measured again on 2026-12-24, with the processor at 40% of its normal speed: a median of 16.7 ms for the full zoom, so 60 a second. The browser tests then run out of time too, a few different ones each run, so give it a few minutes' rest and run those again. Galaxies make no measurable difference to the zoom.
- [x] Opening view shows the real cosmic web within 3 seconds on broadband. At 25 megabits a second the first 10,000 or more galaxies show after 1.6 to 2.5 seconds and about 3 MB, 100,000 after 2 to 3, and everything after 4.5 seconds and 10 MB. With the laptop slowed down (see above) the first ones took 4.9 seconds
- [x] Andromeda sits at about 0.78 Mpc, in the right direction. It is at 0.748, and within 0.1 degrees of its true direction
- [x] Fly to any mapped galaxy and look back at our own. Checked for all 77 well-known ones, with the Sun exactly behind each
- [x] **The whole trip works: universe to house. This is version 1**

### Phase 4: Explorer features (medium) — done 2026-12-23
Search, fly-to, click for details, shareable links, scale bar, real/illustration labels, credits.

| Part | What is there |
|---|---|
| Details | A click opens a card: what it is, whether it is real, partly drawn in or an illustration, some facts, and a link to the source of each part. It covers planets, stars, galaxies, clusters, buildings, the ground, constellations, paths of planets, the daytime sky and the oldest light. `I` opens it for the focus |
| Links | *Copy link* or `L`. The address holds the focus, the angle and distance, the moment, day or night and the constellations. While roaming it holds the place and direction of the camera instead |
| Scale bar | A round length, right at the distance of the focus, or of the nearest thing while roaming |
| Labels and credits | A badge and a sentence for the whole view, then only the credits for what is in view. *All credits* opens the full list |

Known limits:
- Older links with only a place still work. A link does not hold an open card, or the size of the window: a wider one shows more at the sides.
- Links to imagined stars and galaxies rely on the current catalogue. After a rebuild of the data, a galaxy that moved by more than 65,000 light-years is no longer found, and the page says so.
- The circles at round distances from Earth are guides, and do not answer a click.
- The card names the source of a galaxy's distance, but not of each redshift or photo taken by that source.

Search was brought forward to 2026-12-23. It finds the Sun, planets, Moon and Milky Way, 10,249 other galaxies and 10 clusters and groups of them (since Phase 3), all 88 constellations, 446 named stars and 4,777 with other names (Alpha Centauri, 61 Cygni, HD 10700), any star by its Gaia or Hipparcos number, 31,844 towns of 15,000 people or more, and coordinates. Everything is looked up in files that come with the app, so nothing typed leaves the browser. Streets, villages and landmarks are not in it, and neither are the millions of galaxies without a name.
- [x] Search finds anything in the catalogue and flies there
- [x] Every object on screen can name its source. In 8 views, from the edge of the universe to the street, 860 lit places spread over the screen were asked, and all had an answer. Only what the page made up has no source, and it says so
- [x] A shared link reopens the same view. Checked for 15 kinds of places, 12 distances from the house and 7 flights and walks: nothing moves by half a pixel, also after the buildings have loaded

### Phase 5: Breadth — done 2026-12-24
All eight parts are built.

| Part | What is there |
|---|---|
| All 257M stars | 257,395,522: the 10 million that come with the app and 247,393,544 more from Gaia DR4, all with a distance signal of at least five times its error. The rest are 5 GB in one file each for places and numbers, read a piece at a time. **They are on this machine only, until you choose a host**: see question 7 in section 9 |
| Buildings worldwide | Overture's newest monthly release, read straight from its own store as you look around, with walls, flat roofs and collisions, as in Vilnius |
| Moon and Mars terrain | Measured heights every 1.3 km on the Moon and 2.6 km on Mars, and eight times finer around twelve places, such as Tycho, Hadley, Olympus Mons and Gale crater. You can land, and walk there |
| Exoplanet systems | 6,127 planets around 4,534 stars. They go round their star at the measured distance and speed. Search finds them all by name |
| Time controls | A date and time, a play button and speeds either way, from 1700 to 2200. The Sun, Moon, planets, exoplanets and night sky all follow. Near the ground on Earth it stayed day until you pressed `N`. Since Phase 20 day and night follow too |
| Sharper photos | The national photos of the United States, France, Switzerland, Austria, Spain, Czechia, Bavaria and Japan, besides those of the Netherlands and Lithuania. Since 2026-12-28 they reach all the way to coasts and borders, see below |
| Google 3D Tiles | A switch at the top right, for people with a key of their own. The key stays in their browser |
| Mobile | One row and a menu on small screens, + and − to zoom, a stick and arrows that only show while flying, double-tap, large buttons, room for notches, and fewer stars and pixels to draw. It starts with the view alone: hints, explanations and credits wait behind *Help*, apart from Google's name, which has to stay beside its pictures |
| Spaceship | A cockpit to switch to from the first person, on every screen: stick, speed lever, a radar and a mark in the window that show where to go, and *Lightspeed* to get there in seconds. Searching sets the course. The controls are ordinary parts of the page and the ship is drawn around them, so it still works if the picture does not load |
| Obstacles | Meteor showers, asteroids, ice, comets, satellites and balloons, each in its own places. They are measured in seconds of flight instead of metres, so they work the same over a street and between planets. A hit shakes the ship and cracks the glass. Aliens drop by about once in four minutes of flying. None of it exists in 1st person, and nothing of it is downloaded there |
| Realistic obstacles | Rock, ice, metal and skin are worked out once by the graphics chip, a small piece per picture, and only the kind that is near. After that they cost as little as a photo. The cockpit is photographed while nothing in it moves, which saves more than all of the obstacles cost |

Known limits:
- The ship has been tried in an emulated phone without a graphics card, so how smoothly it runs on a real one is not known yet.
- Google's tiles were tested with a stand-in for its server, never with a real key, because none was at hand. Google wants its logo shown "whenever possible"; the page shows the name *Google Maps* as text.
- How an exoplanet's orbit is turned, what its surface looks like and, for most, its size or mass are not measured. The page says so. Planets are left out if their star is missing from Gaia or has no known distance.
- Overture often has no height for a building. In one map tile from the middle of each city, 97% have one in New York, 27% in Vilnius, 5% in Tokyo, 3% in Paris and 0.4% in Lagos. The rest are guessed from the number of floors, from neighbours or from the size of the building. The page and the info card say so.
- The sharp heights of the Moon and Mars cover only the twelve places. Elsewhere the ground is smooth between points that lie kilometres apart.
- The phone layout was checked in an emulated phone, on three screen shapes, not on a real one.
- With all stars, one view draws up to 600,000 of them, picked by how bright they look from there. From near the Sun that is every star visible to magnitude 8.6, checked one by one.
- [x] With all 257 million stars the frame time is the same as with 10 million: a median of 17.6 ms
- [x] A star that only the larger set has can be found by its number, and opens with a link
- [x] A click on a building in Paris gives its height and names Overture as the source
- [x] Heights on Mars match the published ones: 21.2 km at the top of Olympus Mons and 8.2 km below zero at the bottom of Hellas
- [x] Without a key nothing is asked of Google, and with a wrong one the page says why and shows its own ground
- [x] On a phone, nothing overlaps or sticks out, and every button is at least 44 pixels in size

**Photos up to the edge**, added 2026-12-28. Half of Palanga was a blur, because a country's own photos were only used a kilometre inside its border, and coasts counted as borders too. About 70 towns had the same fault, such as Klaipėda, Den Helder, Basel, El Paso and Melilla. Now:
- The outlines hold all of the land and a little of the sea. None of the 6,934 towns in those ten places has land around it that is left out, within 1.5 km.
- Where a photo ends inside a map tile, the picture of the neighbour or the satellite shows in the rest of it. Suppliers mark that part as see-through, white or black, and the app tells it from snow and white roofs. Putting such a tile together takes 1 to 5 ms, and only tiles at an edge need it.
- A server that answers with an error is asked again after 15 seconds, and then less and less often. Before, two errors were enough to leave a blur for the whole visit. The sharp photo takes its place even if nobody moves. After six errors in a row, the whole server is left alone for that time, so that the satellite picture is there at once.

Known limits: a step in colour shows where photos of the sea end. Off Spain, there may be large dark squares right behind that edge. The port of Klaipėda is blurred by geoportal.lt itself.

### Phase 6: Below one metre (medium) — done 2026-12-24
This extends the engine from 1 m to a single atom. It came with the real crystals of Phase 7 at once, so the placeholder boxes and balls were not needed.

A table with salt, a sandpit and an iron gate stand near the starting place, on open ground, wherever that is. Each has its own three frames inside the ground frame: millimetres around the grain, micrometres in it and nanometres between its atoms. An opening in the surface lets the camera in, and is always there. A house still ends a metre from its door, as nobody has measured what is behind it.

- [x] Zoom from 10²⁷ m to 10⁻¹⁰ m and back in one gesture, on the same slider
- [x] Nothing moves more than 0.5 px when the frame changes, at any of the new changes. At most one pixel of the picture differs
- [x] No jitter when one atom fills the screen
- [x] Three objects stand around the house. Labels show which ones open up; double-click one, zoom in, come back out and walk to the next
- [x] The readout switches to mm, µm and nm
- [x] Every Phase 0 and 0B check still passes

### Phase 7: Salt, sand and iron (small) — done 2026-12-24
Crystals come first because they are the easiest real matter: one measured pattern, repeated. A salt shaker on the garden table, a sandpit and an iron gate.

Known limits:
- The table, the sandpit, the gate and the shapes of the grains are made up. The pattern of the atoms is measured, but in another crystal of the same kind, so the page calls it a stand-in.
- Every crystal is perfect: no faults, no dirt, and atoms that do not tremble. The balls and their colours are a convention.
- Between 0.5 µm and 50 nm there is nothing to see in reality, so faint lines are drawn in to show how far you are.
- [x] Zoom from the table to one salt grain, then to single sodium and chlorine atoms
- [x] Neighbouring sodium and chlorine atoms sit 0.282 nm apart, as measured
- [x] 60 fps inside a grain of about 10¹⁸ atoms, because only those near the camera exist: a median of 16.7 ms a frame while turning among the atoms of each of the three, and at most 48,000 atoms at a time
- [x] Click an atom to see its element and the source of its position

### Phase 8: A leaf and six everyday materials, down to the atom (large) — done 2026-12-24
The first living thing, end to end, on the tree beside the house:
`tree → leaf → cell → chloroplast → photosystem II → chlorophyll → magnesium atom`

Photosystem II is the protein complex that splits water using sunlight. Its structure is known for a garden pea (5XNL, 98,986 atoms ✅).

Six more things in the garden open up as far as the zoom goes, to a single atom (added 2026-12-24):

| Object | Path | What is real |
|---|---|---|
| **Hair**, in a brush on the garden table | Hair → overlapping scales and long cells → bundles → threads of keratin → keratin → the pair of sulphur atoms that ties two strands together | Only the atoms: keratin 3TNU, from skin rather than hair. The rest is drawn in the usual sizes |
| **Concrete**, a slab of the path | Slab → pebbles and sand → cement → crystal of calcium hydroxide → calcium atom | The cement, by X-ray scan, and the crystal. Pebbles and sand are drawn in |
| **Grass**, in a flower bed | Blade → cells → cell wall → cellulose → carbon atom | Reed grass by X-ray scan, then the cells and the cell wall of the leaf's tobacco as stand-ins, and the cellulose crystal |
| **Flower petal**, in the same bed | Petal → cells of its skin → sap → pigment → oxygen atom | The cells, by light microscope, and the shape of the pigment. The sap around it is simulated |
| **Rock**, a granite boulder | Boulder → grains of quartz, feldspar and mica → feldspar → potassium atom | The feldspar crystal. The grains are drawn in |
| **Glass**, the lid of a cold frame | Pane → chip in the glass → jumbled silicon and oxygen atoms | Simulated: glass has no repeating pattern to measure |

How it works: an opening is a pit with sloping sides, so a whole scan comes down to one flat picture of what it has on those sides. Each finer scan lies in the middle of the one before. Atoms by the thousand come in small files of their own.

Known limits:
- Each step inside a leaf, a blade and a petal is a different plant. One can see the edge of each scan where the next one starts.
- Concrete ends in one of its crystals, not in the glue around them, which has no exact pattern.
- Real threads of cellulose are about 3 nm thick. Here they are drawn as one large crystal, and the page says so.
- Of photosystem II one sees what the opening cuts through, not the whole.
- The real pigment of petals carries sugars. How much of it there is differs from flower to flower.
- The glass is pure silica. Window glass also has sodium and calcium in it.
- The way into the hair is only just fast enough. A hair is so thin that the city behind it stays in view longest: 17.8 to 18.1 ms a frame in the middle, where the test asks for less than 18. Of six runs, three were just too slow. So this test can fail now and then on this laptop, whose best is 17.5

Speed: ten things around the house instead of three first made every frame inside a grain slower, 28 ms instead of 19.5. Four changes took that back: things too small to see are skipped, parts of one colour are drawn in one go, the programs for the graphics card are made before they are needed, and once a grain fills the view nothing behind it is drawn. A test compares pictures with and without what is left out: not a single pixel differs.
- [x] Each of the seven paths in one gesture, with no loading screen: tested from the whole universe down to 0.4 nm. A frame takes 17.5 to 17.9 ms in the middle on the way in, and 17.4 to 17.7 among the atoms
- [x] Every step says whether it is a stand-in, simulated, partly drawn in or an illustration. Nothing below 1 m is called real, because none of it was measured in this very garden
- [x] Each step is the right size inside the one before, checked against published sizes:

  | | Here | Published |
  |---|---|---|
  | Chloroplast, long side | 4.5 to 7.6 µm, half of them under 5.5 (45 measured in the scan) | [About 5 µm](https://bionumbers.hms.harvard.edu/bionumber.aspx?id=107012) |
  | Photosystem II | 31 × 20 × 11 nm | The same, as it is the measured structure |
  | Hair | 70 µm thick | [60 to 140 µm](https://pmc.ncbi.nlm.nih.gov/articles/PMC4663634) |
  | Grain in granite | About 2.6 mm | [1 to 5 mm](https://physci.mesacc.edu/Geology/Luther/GLG101IN/GLG101IN_Lab05_PlutonicRocks/GLG101IN_Lab05_PlutonicRocks2.html) |
  | Leaf cells of the maple | 6 to 12 µm wide, in a leaf 0.12 mm thick | Not looked up: this is what the scan shows |

- [x] Under 50 MB downloaded for any one path, and nothing before you zoom in on it: 0.9 MB for the leaf, which is the most
- [x] All seven have a label, open with a double-click and turn up in search
- [x] Click an atom in any of them to see its element and the source of its position
- [x] **The whole trip works: universe to atom. This is version 2**

### Phase 9: More things to zoom into (large) — done 2026-12-24
Six more things in the garden, each down to a single atom:

| Object | Path | What is real |
|---|---|---|
| **Drop of blood** on a plaster | Drop → red cells → inside one of them → haemoglobin → iron atom | Every red cell is a real one, from a mouse. The haemoglobin is human (2DN1). How cells and molecules lie side by side comes from a computer |
| **The same drop** | Drop → white cell among red ones → its nucleus → DNA → carbon atom | A human T cell and its nucleus, from one scan (`jrc_jurkat-1`). DNA wound around its beads is measured (1KX5), and a computer laid out the string, with 1BNA for the pieces between the beads |
| **Rain barrel** | Drop on a floating leaf → algae and bacteria → beside an alga → water | The alga, by electron microscope. The bacteria are drawn in, and the water is simulated |
| **Wooden fence** | Top of a post → year rings → cells of pine → wall of a cell → cellulose → carbon atom | The cells, by X-ray scan, then two maps of the wall in poplar, and the cellulose crystal, cut into threads |
| **Compost heap** | Crumb of soil → bacteria on a piece of a plant → inside a bacterium → ribosome → nitrogen atom | A crumb of forest soil and the bacteria, by X-ray scan; the inside of *Bacillus subtilis*, by electron microscope; and its ribosome (3J9W) |
| **Solar panel** | Panel → cell → pyramids on its surface → silicon crystal → silicon atom | Only the crystal. The surface is drawn, because no open picture of it was found |

The window became the glass lid in Phase 8.

How it works:
- The two paths in the drop are 3.8 mm apart. They share their surroundings, and each opening takes over only once the camera is nearer to it than to the other.
- A computer packs whole cells or molecules side by side, as closely as they are in life, and the pit is cut through all of them. The picture on its walls and the atoms further in come from the same arrangement, so one leads into the other.
- The new objects have surfaces with relief and gloss that are worked out for each pixel, without any picture to download: gauze, weathered wood, zinc, water, soil and glass over silicon.
- The slanted panel needed a third direction to look from, besides from above and from the front.

Known limits:
- The objects themselves are drawn, all six of them, and say so.
- The red cells are from a mouse a week old. They are about as large as human ones, unlike those of a grown mouse.
- The T cell comes from a line that has been grown in laboratories since the 1970s. It is one white cell among about 1,300 red ones, and in real blood there are about 700 red cells for each white one.
- There are far more algae and bacteria in the drop than in clean rain.
- The bacteria on the plant are on burnt walnut shell and belong to species that cause disease. They stand in for those of compost, and one can hardly tell them apart at this sharpness.
- From pine to poplar, and from soil to walnut shell to *Bacillus subtilis*, each step is a different specimen, and one can see the edge of each scan.
- Between the last scan and the atoms, wood, water, bacterium and silicon have nothing to show. Lines are drawn in there, and the page says so.
- How many molecules make up one thread of cellulose in wood is still argued about: 18 are drawn. The entry for cellulose has no hydrogen on oxygen, so that is missing. So is all that lies between the threads.
- Some molecules of haemoglobin touch a little too closely where a computer pushed them together: nine places are nearer than 0.24 nm.
- The glass and plastic over the solar cell are left out from 1 mm on.

Checks:
- [x] Each of the six paths in one gesture, with no loading screen: tested in the browser from the whole universe down to 0.4 nm, as were seven of the ten earlier things
- [x] Every step has a label, and a test makes sure that each one names a source, except for those that are drawn
- [x] No change of frame moves anything by more than half a pixel, on the way in and on the way out, and the camera never ends up inside anything
- [x] All six have a label, open with a double-click and turn up in search
- [x] A click on an atom gives its element and who measured its place
- [x] All eleven stands find room at each of the four starting places
- [x] Under 50 MB downloaded for any one path, and nothing before somebody comes near: 0.9 MB for the compost, which is the most of the six on its own. Things that stand close together load together, which makes 2.6 MB in the drop of blood
- [ ] Frame rate: four of the six pass, the drop of blood does not. Measured on 2026-12-25 with the laptop idle, though its processor ran at 40% of its normal speed. The test asks for less than 18 ms for the frame in the middle on the way in. The fence took 17.4, the barrel and the panel 17.5 and the compost 17.9, but the white cell took 18.0 and the red one 18.2. The slowest twentieth stayed between 20 and 28 ms, well below the limit of 34. Turning among the atoms took 17.4 to 17.9, with next to nothing to draw, so the limit is hardly above the best that this laptop can do
- [x] Phase 9 did not make the earlier things much slower. With both versions taking turns, twice each, salt, iron, concrete and petal took 17.9 to 18.2 ms with it and 17.8 to 18.3 without. For salt the slowest twentieth went from 24 to 28 ms. Salt, concrete and petal now miss the limit of 18 at times, with or without Phase 9
- [x] The view no longer stands still where the garden is first drawn, 400 m from the house. The new surfaces had made that worse: 1 to 1.9 seconds, against 0.35 in Phase 8. Their programs are now made while the camera is still far above, and in three runs the longest frame there took 0.16 seconds
- [x] Nor at the table, where thirteen pictures used to reach the graphics card in one frame, which took up to 0.47 seconds. Now they are unpacked in the background and handed over one at a time, and with the laptop idle the longest frame there took 0.11 seconds
- [ ] Now and then the view stands still for half a second about 25 m from the house. Phase 8 does that too, and why is not known
- [x] Each step is the right size, checked against published sizes:

  | | Here | Published |
  |---|---|---|
  | Red cells of a mouse 7 days old | 57 to 101 µm³ each, and 5.8 to 9.3 µm at their widest (9 measured in the scan) | [87.5 ± 6.2 µm³ on average](https://www.jstage.jst.go.jp/article/expanim1978/36/2/36_2_177/_article/-char/en) |
  | T cell | 607 µm³, as much as a ball of 10.5 µm | [11.5 ± 1.5 µm](https://bionumbers.hms.harvard.edu/bionumber.aspx?id=104668) |
  | Haemoglobin in a red cell | 330 g in a litre, as it was packed | Not looked up |
  | *Chlamydomonas* | 282 µm³ | [272 µm³](https://bionumbers.hms.harvard.edu/bionumber.aspx?id=110530) |
  | Pine cells, along a year ring's growth | About 50 µm in early wood and 24 µm in late wood | [34 and 25 µm on average](https://doi.org/10.14214/sf.188). The first cells of a year, which are the ones here, are the widest |
  | Threads of cellulose | 4.1 nm from the middle of one to the next | [3.0 nm in dry spruce, more when wet](https://pmc.ncbi.nlm.nih.gov/articles/PMC3223458) |
  | *Bacillus subtilis* | 0.74 µm wide in this cut, which need not go through its middle | [0.81 to 0.86 µm](https://pmc.ncbi.nlm.nih.gov/articles/PMC106920/table/T2) |
  | Haemoglobin, DNA on its bead, ribosome | As measured | The same, as they are the measured structures |
  | Water | 0.276 nm from one oxygen atom to the next | [About 0.28 nm](https://doi.org/10.1063/1.4790861) |
  | Silicon | 0.2352 nm from atom to atom, 2.329 g/cm³ | The same, from the measured crystal |

### Phase 10: Landmarks of Vilnius, Birštonas and Plungė (medium) — done 2026-12-25, taken out 2026-12-28
46 buildings and monuments had models made by eye from photos, shadows and published heights. Phase 19 replaced them, and the files made for four towns, with buildings that are worked out for the whole world in the same way. The models are still in the history of the repository, up to commit `3d9416e`.

### Phase 11: A place for the microscope, and into the atom (large) — done 2026-12-25
The sixteen things to zoom into no longer stand in the cities. They have a homestead of their own, which appears only when somebody asks for it, and the zoom goes on inside the atom.

**Where they are.** *Microscope*, beside the names of the cities, leads there. So does a search for any of the things, and a link to one. Until then nothing of it is drawn or downloaded, and no city has any of it.

The homestead is a small farm in a real meadow 3 km north of Birštonas: a wooden house with a terrace, a shed, a well, a vegetable garden, flower beds, trees and a fence along a lane. Each thing is where it would be in life:

| Part of the homestead | Things |
|---|---|
| Garden table on the terrace, laid for breakfast, with a first-aid box | Salt, glass slide with a hair beside a hairbrush, plaster with the drop of blood |
| Under the gutter of the house | Rain barrel |
| Path from the gate to the door | Concrete, and the granite boulder beside it |
| Flower bed along the terrace | Grass, flower petal |
| Vegetable garden | Glass of the cold frame |
| Behind the shed | Compost |
| Sandpit with toys, near the apple tree | Sand |
| Front corner | Young maple |
| Fence along the lane | Iron gate, wooden post |
| Lawn beside the house | Solar panel, now one of a row of three |

**Into the atom.** Every atom of all sixteen things opens:

| Step | Size | What was measured | What is drawn |
|---|---|---|---|
| Cloud of electrons | 0.1 nm | How far out each shell is, by Slater's rules | Each dot is one place where an electron could be |
| Nucleus | 2 to 10 fm | How many protons and neutrons the most common kind has, for all 15 elements (NIST) | How they lie, and their colours |
| Proton or neutron | 1.7 fm | The size of the proton, and three quarks in each | The springs for gluons, and pairs of quarks that come and go |
| Quark | Under 0.86 am | The largest size it could have (ZEUS 2016) | The ball, which is that limit and not a surface |
| Electron | Under 0.56 am | The largest size it could have (Bourilkov 2000) | The same |

The zoom ends there because no experiment has found that either has a size or is made of anything.

How it works:
- The homestead is built by a program, as the landmarks are, and uses the same surfaces. No model files are downloaded.
- Three more frames, in picometres, femtometres and attometres, are made inside whichever atom the camera is at, and removed on the way out.
- The view first turns around the top of the ball that stands for an atom, then the nucleus, then the proton or neutron and then the quark nearest to the usual view. After a double-click on a particle, it turns around that one.
- Near the atoms the camera stays out of the balls around it. In the last half nanometre those that are in the way fade.

Known limits:
- Everything inside an atom is an illustration, and the badge and the cards say so. Nobody can take a picture of it, and at that size nothing has a colour, an edge or a fixed place.
- The electrons follow a simple rule from 1930 for atoms on their own. In a crystal or a molecule the outermost are shared or given away, which changes the shape of the cloud. Only how many there are is adjusted for that, in salt for instance.
- The nucleus is drawn as balls side by side, 1.9 fm apart. That number comes from memory and not from a source.
- In truth the nucleus could not be seen from outside the atom: it is some ten thousand times smaller. It is drawn as a spark there.
- The homestead is made up, down to its Lithuanian name. The photo of the meadow under it is from the air, so the ground looks soft up close.

Checks:
- [x] No city has any of the things, their labels or their files. Tested in the browser in all four, down to 40 m
- [x] *Microscope*, a search and a shared link each lead there, with all sixteen labels in the first view. In a browser window on this laptop the homestead was there after 4 seconds, and in full detail after 6.5
- [x] One gesture on the slider goes from the whole universe to a quark and back. It passes through ten changes of frame, and none of them moves the picture by more than half a pixel, for all sixteen things. Compared pixel by pixel in the browser, going into the atom, its nucleus and one of its quarks changes nothing at all
- [x] Turning around a quark or an electron from the nearest distance, nothing trembles by as much as a tenth of a pixel
- [x] The camera never gets into the material, or into any of the atoms around, down to half a nanometre
- [x] The nuclei of all 15 elements have the right number of protons and neutrons, and the quarks in each add up to its charge
- [x] Electrons, protons, neutrons and quarks can be clicked, searched for and shared, and each card names its sources
- [x] The homestead looked at from above, from close by, at night and on a phone
- [ ] Frame rate: at the edge of the target, as before. Measured on 2026-12-25 on the laptop, where even a view with next to nothing in it takes 17.4 ms a frame. The target is less than 18 for the frame in the middle, and 34 for the slowest twentieth. The hair, the panel, one of two runs with iron, the white cell and two of the four landmarks missed the first by a little. For the hair, the two rides after the first were not measured:

  | | Middle | Slowest twentieth |
  |---|---|---|
  | From the homestead to an atom, 13 of the 16 things | 17.4 to 17.5 | 18.5 to 26.5 |
  | The same for the red cell, the white cell and the hair | 17.8, 17.7 and 18.0 | 21.7 to 22.8 |
  | Turning among the atoms | 17.3 to 17.9 | 18.0 to 18.5 |
  | From an atom to a quark | 17.4 to 18.1 | 18.2 to 18.8 |
  | Landmarks of Phase 10, on the way down | 17.3 to 19.5 | 30.9 to 34.0 |
  | Landmarks of Phase 10, turning around them | 17.0 to 18.5 | 27.4 to 33.0 |

- [ ] The first time that one comes within about 3 m of a thing, the view can stand still for 0.15 to 0.27 seconds. For the solar panel, that is the graphics card finishing a program when it is first used. The others were not looked into
- [ ] The half second for which the view now and then stands still, known since Phase 8, is still not explained. It came twice in 58 rides: once 25 m from the homestead, but once inside an atom, where nothing is loaded. So it does not seem to depend on the place

### Phase 12: Explanations, and Lithuanian (medium) — done 2026-12-25
Until now a card said how much of something is real and who measured it, but not what it is or how it works. And everything was in English only.

**Explanations.** Each card has a part called *Explained*, of three to seven short sentences, and a link to a page of Wikipedia that says more. There are 128 of them in each language:

| About | How many |
|---|---|
| The Sun, the planets and the Moon, and their ground | 15 |
| Kinds of stars, planets of other stars, galaxies and clusters, and paths | 22 |
| The Milky Way, the oldest light, constellations, the daytime sky and imagined stars | 5 |
| Buildings and the ground on Earth | 2 |
| The sixteen things, the homestead, 15 kinds of atoms and 6 things inside them | 38 |
| Landmarks | 46 |

A star, galaxy or planet of another star gets the explanation of its kind, which is worked out from what was measured: brightness and temperature for stars, for instance. The borders between the kinds are rough, as they are in nature.

**Lithuanian.** *EN LT* beside the search box switches everything on the page, and shows both at all times, on phones too.

How it works:
- English stays where it is used in the code, and is also what the Lithuanian is looked up by. So there are no made-up keys, and a text without a translation still shows up, in English.
- Links, and the names that the code goes by, stay in English. A link sent from a Lithuanian page opens in an English one, and the other way around.
- Nothing is loaded again when the language changes: the view, the card and a moment that is running stay as they are.
- Names that exist in Lithuanian are used for constellations, planets, bright stars, galaxies, large cities, landmarks and elements. Stars without one keep their official name, and so do places on other planets. Of several towns with one name, only the largest is translated: Paris in Texas is not Paryžius.
- Lithuanian adds 41 KB to the first load, only for those who read it. The explanations are another 21 to 23 KB, and load with the first card.

Known limits:
- The explanations were written from general knowledge, not taken from the linked pages. Only some of the facts in them were looked up, mainly about the landmarks of Birštonas and Plungė. The pages behind the links were checked to exist, not compared sentence by sentence.
- No native speaker has read through the Lithuanian yet.
- Most towns in the list are not translated, only about 90 large ones. The names of data sources and artists are as their owners write them.

Checks:
- [x] A test goes through every text in the code, on the page, on the cards, in the search and in the credits, and fails if one has no Lithuanian
- [x] Every kind of card was put together in Lithuanian, all 46 landmarks among them, without an English word or an empty place left in it
- [x] Every kind of thing that can be clicked has an explanation in both languages, and all linked pages of Wikipedia exist
- [x] The search finds things by their Lithuanian and by their English names, and leads to the same place
- [x] Everything fits on three sizes of phone in both languages, and can be tapped

### Phase 13: A spaceship, facts, and motion (large) — done 2026-12-26
**A spaceship.** *Ship* puts a cockpit around the camera, with a stick, a lever, a radar and *Lightspeed*. Meteors, asteroids, ice, comets and satellites get in the way depending on where one is, and rarely aliens come by. All of that is made up and only there in the ship: in 1st person everything stays as real as it was. The rocks are few shapes drawn many times over, and their surfaces are worked out once, on the graphics chip, so they cost less than the plain ones before.

**Facts.** *Facts* tells one short fact after the other about wherever one is: 606 written ones in each language, by topic, and others worked out for the place and the moment. Whatever moves in the view is told about too.

**Motion.** Small things move as slowly, and things in space as fast, as it takes to see what they do. One control says how fast, explains it, and stops it. Nothing moves that is not explained.

How it works:
- Water and sap are films of a simulation that carries on from the atoms on the page. Atoms in solids tremble as far as was measured. Everything else follows a rule, such as how fast algae swim.
- In space, time itself runs, so all bodies stand where they were at each moment. The view holds still against how things stood when time began to run, and follows a planet until its whole path is in view.
- A chosen moment stands still. So links show what they showed when they were made. Near the ground it is the moment from before again.
- Cells on a star are as large, and last as long, as its size and temperature make them. Up to five sizes of them are drawn, whichever can be seen.

Known limits:
- Winds of the giant planets, the motion of rings, and the bar of the Milky Way turning faster than its arms are left out, and the explanations say so.
- Stars keep their places while time runs.
- Where the cells and spots of a star and the folds of auroras are is made up.
- How smoothly all of it runs was only tried without a graphics chip, not on a real phone.
- The facts were written from general knowledge, and only some were looked up. No native speaker has read through the Lithuanian yet.

Checks:
- [x] Obstacles, hits and aliens are never there outside the ship
- [x] Every text has its Lithuanian, and the longest explanation fits on three sizes of phone in both languages
- [x] The view never jumps: not when landing after days have gone by, not on the way to another place, and not on the way into the Milky Way from outside
- [x] Nothing moves by itself for whoever asked for less motion, or at a chosen moment

### Phase 14: As many scans as possible (large) — done 2026-12-27
Whatever has been scanned, by a spacecraft or a microscope, should come from the scan.

**Worlds.** Eighteen more moons, dwarf planets and asteroids, with maps that USGS put together from spacecraft photos: Phobos, the four large moons of Jupiter, seven of Saturn, Triton, Pluto and Charon, Ceres, Vesta and Bennu. Mercury, Venus and six of the new ones have their measured heights, and Venus the radar map of Magellan. The search knows 2,000 names of places on them.

**Organs.** A brain, a heart, a lung and a kidney lie on a bench at the homestead. They are no models: each is one real organ of a person who gave their body to science, scanned as a whole and then once or twice more at one spot. The cut goes through that spot, so the first steps in all lead into the same organ.

| Organ | The same organ, sharper | Then, from others | Ends in |
|---|---|---|---|
| Brain | 2.45 µm | Human cortex at 4 nm (H01), a frozen synapse of a mouse | A human NMDA receptor |
| Heart | 2.26 µm | Heart of a mouse at 8 nm | Human cardiac myosin on actin |
| Lung | 2.5 µm | Lining of a human airway, the frozen tail of a sperm cell of a mouse | A double tube of a human cilium |
| Kidney | 6.5 µm and 1.4 µm | Two filters of mice | Human collagen IV |

**Hair.** It was drawn, for want of a scan. Now a thin slice of the skin of a mouse lies on a glass slide on the table, with a scanned hair in its root. Only the threads of keratin in it are still drawn, because they are too thin for the scan.

How it works:
- The shape of an organ is a surface around everything denser than the liquid it was scanned in, thinned out to triangles, with colours by density. The cut is a picture with holes where there is no tissue, and comes with the shape: neither is shown without the other.
- The first picture in the opening is laid over the cut before the opening takes its place, so that nothing jumps.
- Only what surrounds the opening is downloaded from the big scans, block by block.

Known limits:
- The colours are added. X-rays and electrons show density only.
- From about a tenth of a millimetre down, the scans are of other people or of mice, and the card says so at each step.
- Between the last scan and the molecule nothing is in between: where the molecule lies in the tissue is made up.
- Where the sharper scan lies in the whole organ is known from the atlas. Tissue shifts a little between two scans, so near the opening it was moved by up to 0.4 mm more to fit.

Checks:
- [x] Every picture lies within the one before it, and every step has a source and a note in both languages
- [x] The four organs take less than 2 MB each, and are only loaded from 25 m away
- [x] No medical details of the donors are shown anywhere, although the scans come with some

### Phase 15: Light work among the small (medium) — done 2026-12-27
The way into a thing took a strong graphics card and hundreds of megabytes. Now it asks for much less of both, and looks the same.

What was in the way, and what is done instead:

| | Before | Now |
|---|---|---|
| The town behind a thing | Drawn again for each view, although nothing in it changes | Drawn once, and kept as a picture until the view, the time or the town changes |
| Smooth edges | The whole picture was smoothed after each of about 25 parts | Once, at the end |
| Atoms | Each one worked out its own movement for every corner and pixel, and told the graphics card how deep each pixel lies | The movement is worked out once for each atom, in a small picture. The balls are drawn from front to back, so what is hidden costs nothing |
| Bonds | As round far away as from close by | Fewer corners from further than 5 nm |
| Walls of an opening | All scans and all their relief for every pixel | Only what can be told apart there |
| Neighbours of an atom | Looked for again in each view, up to 98 ms | Looked for once |
| Pictures | All of them stayed unpacked in memory, twice | Unpacked when somebody comes near, and let go when they leave |
| Views in a second | As many as the screen shows | 30 for what moves by itself. If a computer cannot keep up, it draws fewer pixels of what is small, down to half, and more again when it can. Nothing moves? Then nothing is drawn |

Measured without any graphics card, on four cores and at 800 × 450. The first two columns are milliseconds for a view with all its pixels:

| | Before | Now |
|---|---|---|
| In front of the petal, 0.5 mm | 341 | 33 |
| At the rain barrel, 3 mm | 404 | 24 |
| Among red blood cells, 16 µm | 810 | 280 |
| At the filter of the kidney, 16 nm | 283 | 182 |
| Among its atoms, 2.5 nm | 381 | 165 |
| Work for the processor in each view | 74 to 98 | Less than 1 |
| Views in a second at the filter of the kidney, with fewer pixels | 2.5 | 11 |
| The same among red blood cells | 1.1 | 6 |
| Pictures on the graphics card after four things | 262 to 288 MB | 63 MB |
| The screen itself there | 69 MB | 39 MB |
| Shapes there | 45 MB | 13 MB |
| Pictures kept unpacked beside those | About 200 MB | None |

Checks:
- [x] 30 views in seven things look the same as before: with the movement stopped at the same moment, no more than 0.2% of the pixels differ visibly, all at the edges of balls. Only two things differ on purpose. Light in a leaf hops at random, and so never the same way twice. Of the threads between water molecules there are too many to draw, and now it is the furthest that are left out
- [x] A test draws the town once and then leaves it alone, and another makes sure that a turn of the head brings it back
- [x] The pictures of a thing leave the memory when somebody leaves, and are there again later
- [ ] On a computer with a graphics card it has not been measured yet

### Phase 16: A rotten apple (small) — done 2026-12-27
Half an apple lies on the compost. Like the organs, it is no model: it is number 117 of 120 'Kanzi' apples that were scanned with X-rays after eight months in a store. Two got the worst mark: number 98 was brown inside, and this one was rotten. The rest of the way in tells who eats an apple.

| From | What | Kind |
|---|---|---|
| 7 cm | The apple, cut through its stem, a seed and the caves in the rot | Real, X-rays, 0.13 mm |
| 3 mm | A bruise, with the dead cells dyed | Stand-in, light microscope, another kind of apple |
| 1 mm | The cells of the flesh | Stand-in, light microscope, another kind |
| 0.15 mm | One empty cell | Stand-in, electron microscope, another kind |
| 42 µm | Blue mould in a wound, a day after its spores got in | Stand-in, electron microscope |
| 4.4 µm and 1.4 µm | Bacteria that make vinegar, and the cellulose they spin | Stand-in, frozen, electron microscope |
| 16 nm | The enzyme that starts to turn alcohol into vinegar | Stand-in, from a relative of these bacteria |

How it works:
- Where flesh rots, juice fills the pores between its cells. So rot is a tenth denser than healthy flesh, and that is how it is told apart. The photographs of the same apple in slices agree: a healthy crescent on one side, and a lobe of rot that reaches up beside the core.
- Near the stem healthy flesh is just as dense. There the rot is cut off by hand, at the height where the photographs show none any more.
- The colours follow those photographs. Which side of the skin is red and which is yellow is made up.
- The closest scan of the bacteria is a part of the wider one. Where it lies in there was found by comparing the two.

Known limits:
- The five specimens after the apple are not from it, and the bacteria come from a laboratory. The card says so at each step.
- The scale of the bruise follows from how deep its dead cells lie under the skin, because its picture has no scale.

Checks:
- [x] Every picture lies within the one before it, and every step has a source and a note in both languages
- [x] It takes less than 2 MB, and is only loaded once somebody comes near

### Phase 17: Fifty million more stars (medium) — done 2026-12-27
Six times as many stars as before come with the app, on the same page and at the same cost for each picture.

| Part | What is there |
|---|---|
| Stars | 50,013,529 more from Gaia DR4, 60,013,469 in all. 4.3 million of them complete the space within 1,000 light-years: all stars there whose distance is known to within 5%, however faint, among them 3.8 million red dwarfs and about 100,000 white dwarfs. The others are the brightest that were not there yet, down to magnitude 15.8 instead of 13.5 |
| Size | 313 MB in 7,525 tiles: 4.0 bytes a star, and 2.2 for its number, instead of 12 and 8 |
| The whole site | 714 MB. The brightest stars take 97 MB there instead of 201, and the galaxies 89 instead of 137, because they are packed when the site is built |
| Holes filled | Stars that Gaia's smaller files leave out, which Phase 2 lacked: 3,600 hot ones between magnitude 8 and 13.5, and the fainter halves of pairs such as Gamma Leonis and Epsilon Lyrae |
| How full space is | Within 30 light-years of a place 300 light-years from the Sun there are 235 stars on average, and there were 59. At 900 light-years 149 instead of 25. Within 100 light-years of a place 5,000 light-years away 219 instead of 28 |

How it works:
- A tile keeps only what cannot be worked out. The order of its stars says nothing, so they are put in the one that takes the least room. A place has as many digits as can be told apart from the Sun. A Gaia number begins with the star's place on the sky, which is known already, and goes on much like those of its neighbours. `pipeline/star_packing.py` describes all of it.
- The ten million brightest stars and the galaxies are in this repository as before. `packages/layers/src/packTiles.ts` packs them in the built copy, which takes about 25 seconds. That way the repository does not hold them twice. They keep their order, because lists of names and numbers point to places in the tiles. They also keep every step of their brightness, size and colour. Rounding moves the stars by up to 0.025 arcminutes, and the galaxies by up to 0.1. `npm run dev` reads the files as they are.
- Tiles are unpacked in the background, into the same 12 bytes a star as before, so drawing is unchanged: at most 600,000 stars at once, the ones that look brightest from there.
- Sorting a tile by how bright its stars look takes half as long as before. There are up to a third more tiles to sort in a view.
- Stars of Phase 2 that came from Hipparcos, because Gaia's smaller files lack them, are in its full catalogue about half of the time. Those would be there twice, side by side, so a star within 4 arcseconds of one that is not a magnitude fainter is left out: 4,896 in all. Their companions stay.
- Near the Sun, "usable" is not good enough. Where the sky is crowded, two faint stars far away can pass for a near one. With the usual limit, five times the error, Gaia DR3 has 541,000 stars within 100 parsecs, but only 331,000 are real, as its own team found out. So here it is twenty times the error. In DR4 that is still not enough: it lists many more faint specks, and 1.3 million of them seem to lie within 100 parsecs even so. Most have no colour, and most others are far too faint for theirs. So a star also has to have a colour, and be on the main sequence or brighter, or among the white dwarfs. That leaves 298,000, spread evenly over the sky.

Known limits:
- Rounding moves these stars by up to 0.34 arcminutes as seen from the Sun, a third of what an eye can tell apart, and about three times as much as the others. Their brightness is in steps of 1/16 of a magnitude. Only some sixty of them can be seen from there without a telescope, and those are companions of brighter stars.
- Among the 247 million of the larger set, the false near ones and the twins of Hipparcos stars are still there until it is made again. `pipeline/stars_all.py` now leaves out the twins, but not the false ones.
- Wide views look much as before, because the number of dots is still limited for the sake of the graphics card. Beyond 10,000 light-years from the Sun the faintest stars are even a little dimmer, as brighter ones take their places. The new stars show up close.
- Dust was still not allowed for, so far stars looked redder and fainter than they are. That came in Phase 18.
- GitHub Pages takes 1,000 MB, so there is room for about 280 more. The number of these stars is one line in `pipeline/stars_more.py`.

Checks:
- [x] No star is there twice, and every number leads back to its star
- [x] Every one of the 15,050 files can be read, and in a built copy every one of the ten million brightest stars and of the galaxies is in its old place, with its old brightness, colour and number
- [x] 303,236 stars within 100 parsecs, against 331,312 in the Gaia Catalogue of Nearby Stars, which has fainter ones too, and 5,832 within 25, against 5,931 stars and brown dwarfs in the Fifth Catalogue of Nearby Stars. The fullest eighth of the sky has 1.15 times as many as the emptiest
- [x] No star that Phase 2 took from Hipparcos has a twin, apart from real pairs of like stars
- [x] A picture takes as long as before, measured with a graphics card imitated in software. On a real one it has yet to be measured

### Phase 18: Stars as they really are (medium) — done 2026-12-27
The stars that were there look and behave as real ones do, and no two are the same. Constellations came first, and the Big Dipper before all others.

| Part | What is there |
|---|---|
| Constellations | Bright stars stand out from faint ones much more than before, with a glow around them that grows with their light. The stars of the constellation in the middle of the view get their names |
| Colours | From spectra of real stars and how eyes see them. Before, a star had the colour of something glowing as hot, which is too red for cool stars |
| Spectra | 8,868 stars that one can see with the naked eye have their type, such as A1 V, a temperature worked out from it, and 3,001 of them the speed of their edge |
| Sizes | 243 stars have the size that telescopes joined together measured, or that a study of them found. All seven of the Big Dipper are among them |
| Turning | A star that turns fast is flattened, and cooler and darker around its equator. For 12 stars, such as Phecda, Megrez, Alkaid, Vega and Regulus, it is known how they are tilted as seen from the Earth |
| Dust | A map of the dust up to 4,000 light-years away. From the Sun, all stars look as they do in the sky. On the way to a star the dust between clears, and it gets brighter and bluer |
| What sets a star apart | 1,046 stars have what astronomers noted about them. 503 have a companion that is too close to be seen from here, 145 a disc of gas, 126 patches of metals, 122 waves on their face and 19 huge spots, and 185 swell and shrink. How long one turn takes is known for 100 |
| Companions | One can fly to them. They go round in the days that were measured, and what is turned to a hot star glows more. Mizar, Capella, Spica and Algol follow close studies |
| All other stars | Each has its own speed, axis, cells, spots, waves and streamers, drawn from what is usual for its size and temperature. A number that belongs to the star decides, so it looks the same on every visit |
| Size of the data | 0.7 MB more |

How it works:
- The face of a star follows from physics. Its middle is brighter than its edge, by the law of Eddington and the light that something so hot gives off in red, green and blue. How flat it is follows from its speed and mass, and how much cooler its equator is from Espinosa Lara and Rieutord 2011. That gives 0.92 of the heat of the poles for Alkaid and 0.79 for Altair, as in the best models of both.
- When a tile arrives, the app works out once for each star how much dust is in front of it, and what colour it has. The graphics card does the rest, so drawing costs what it did before.
- What is usual comes from measurements: speeds from the Bright Star Catalogue, how stars slow down with age from Mamajek and Hillenbrand 2008 and Newton et al. 2016, spots from Wright et al. 2011 and Berdyugina 2005, where they come up from Schüssler and Solanki 1992, and bright spots on the heaviest stars from Cantiello and Braithwaite 2011. One in twelve A and B stars gets patches of metals, and one in six B stars a disc.
- A star in the Bright Star Catalogue never gets a disc, patches or a companion that nobody noted. It was looked at closely enough to say that it has none.
- How much of the dust is still in the way from another place is a guess: the same share as that of the distance. It is exact at the Sun and at the star.

Known limits:
- Without measurements, sizes are worked out from light and temperature. On the measured stars, that is right to within a tenth for seven out of ten, and to within a quarter for 95 of 100.
- In the sky, close pairs are still one star with the light of both. The companion shows up close to it. Those of the 60 million stars without a spectrum are not known, so none is shown.
- Where a companion is on its round is made up, and all go in circles. For most, what it weighs follows from how it pulls at its star, at an unknown tilt, so its size can be far off. 7 of the 503 would touch their star and are drawn farther out.
- Waves, patches and bright spots show a few times more strongly than on real stars, or nobody would see them.
- Mira and stars like it hide most of their light in dust and steam, so their size comes from how long they swing.
- Which way a star is turned around the line to us is made up, and so is the tilt of all but those 12.
- Behind the end of the map there is a little more dust than it shows, and it is spread evenly.
- Some distances of Hipparcos are off, and sizes with them. Deneb comes out half as wide as it may be.
- Stars swell, shrink and flare up close by, but seen from afar they do not change their brightness.

Checks:
- [x] Seen from the Earth, every star is as bright as it is measured to be
- [x] Red clump giants, which are all alike, have the same colour near by and behind much dust, to within a tenth of a magnitude
- [x] No star that should show is missing, from the Sun and from 0.03 to 20 parsecs away, with the dust that is in the way there
- [x] Of 20 famous stars, those of the Big Dipper among them, sizes are within 27% and temperatures within 8% of what others published
- [x] Hundreds of stars of each of seven kinds were made up, and no two were the same, none was torn apart by its speed, and each came out the same again
- [x] For the stars checked, made-up shares and speeds fit: the Sun would turn in 26 days, Betelgeuse in about 30 years, and Alioth's 5.09 days fit the speed of its edge
- [x] Seen from afar, stars take as long to draw as before. Right next to one, a picture takes up to a third longer, and about twice as long if it has a disc of gas, which is still less than the slowest view of a star before. Measured with a graphics card imitated in software. On a real one it has yet to be measured

### Phase 19: Varied buildings everywhere (large) — done 2026-12-28
Every building on Earth is now worked out from the map and from the photo of its roof, in place of plain blocks. All that was made by hand for Amsterdam, Vilnius, Birštonas and Plungė is gone: the 46 landmarks of Phase 10, and 32 MB of files with buildings and heights. Only the homestead of the microscope is still a model.

| What | Where it comes from |
|---|---|
| Outline, parts, height, floors | Overture Maps. Where a height is missing, it follows from the floors, from similar houses near by, or from the size and the part of the world |
| Shape of the roof | The map, for the few that have one there. Then the aerial photo, read by the app itself. Then what is usual |
| Colour of the roof | The photo itself lies on it |
| Which walls are shared with the neighbour | Worked out from the outlines. They get no windows, and no gable stands on them |
| Fronts | Ten kinds, by what the building is used for, its age and height where they are known, and where it stands: houses, old flats, concrete panels, ribbons of windows, glass, sheds, churches, garages and others, with a shop below where that is usual |
| Usual roofs, colours, floors and balconies | A table of 17 parts of the world |

How a photo is read: photos are taken around noon, so a slope that faces the sun is brighter. For each house the app lays the three roofs that would fit over the photo, compares light and dark with where the sun stood, and adds colour and size. The weights were fitted to and tested on 17,883 houses in 44 cities of 10 countries whose roofs are on the map.

How it works:
- A roof rises from any outline by moving all sides inwards together, as rain would drain. Sides that stay where they are become gables. Hips, mansards, half-hips, pyramids, domes and sheds all come out of the same code.
- Everything about a building depends on nothing but itself, so it is the same from every side, in every map tile and on every visit.
- Reading photos and building walls is done in the background. A block waits for its photos for at most six seconds. If they come later, or not at all, it does with what is usual.
- Windows and doors are drawn by the graphics card and add no triangles. Chimneys, balconies and the like are only drawn within 700 m.

Known limits:
- Whether a roof slopes is told right for 74 of 100, tested on countries that it had not learned from, and which way it runs for 82, or 90 where light and shade are clear. So one roof in four has the wrong shape.
- Only the ten regions with sharp photos can be read: the Netherlands, Lithuania, the United States, France, Switzerland, Austria, Spain, Czechia, Bavaria and Japan. Elsewhere the satellite sees no roofs, and what is usual there decides.
- Fronts are made up. Famous buildings have their outline, their parts and their height, but not their face: Vilnius Cathedral has no columns, and nothing marks the statues and monuments that had models before.
- Amsterdam used to have roofs measured by laser. Now they are read from the photo there too, which is less exact, and the ground there is as rough as elsewhere.
- With everything around the Louvre loaded, the graphics card is sent about 75 MB of shapes, where it was 26 MB with plain blocks.

Checks:
- [x] All buildings around the starting points in Amsterdam, Vilnius, Birštonas and Plungė stand on the ground, and none floats. A building of which the map has only the towers or the dome as parts keeps the rest of its body too: before, one in four with parts did not, and the dome of the Opera in Paris hung in the air
- [x] Roofs cover their outline to within 0.1% for more than 94% of 2,000 real houses, and the rest are flat
- [x] A house has the same roof in every map tile that shows a part of it
- [x] No view starts behind a roof: a camera near the ground stays above every ridge that is in the way
- [x] Looked at in Vilnius, Amsterdam, Paris, London, New York, Phoenix, Tokyo, Delhi, Cairo and Lagos, by day, and by night in two of them
- [x] Loading takes longer than with plain blocks: around the Louvre 15 to 17 seconds in place of 9 to 10, once the photos have been fetched before, with a graphics card imitated in software. It was 30 until all photos were read off one canvas instead of a new one for each

### Phase 20: Day and night, and a clearer clock (medium) — done 2026-12-28
Near the ground it used to be noon all the time, with a switch to night. Now the light is that of the moment shown.

| What | How it comes about |
|---|---|
| Colours of the sky | Worked out from how molecules, dust and ozone scatter and swallow the light of the Sun, for red, green and blue, along 2,400 lines of sight in each view. Light that is scattered many times comes from a small table ([Hillaire 2020](https://doi.org/10.1111/cgf.14050)), made once in about 0.2 seconds |
| How bright it looks | A table that follows the eye, which gets used to the dark. In truth a clear night without a Moon is a hundred million times darker than noon |
| Light on the ground and on houses | From the Sun, with the colour that is left after its way through the air, and from the whole sky. At noon both together show the photos of the ground just as they are |
| The Sun on the horizon | Bent up by half a degree, as air does it, and it falls below with height: from an airliner the Sun sets later |
| Moonlight | By how much of the Moon is lit, and how high it is |
| Eclipses of the Sun | By how much of the Sun the Moon covers. At Málaga on 2 August 2027 totality is right to within a few seconds |
| Lit windows | They light up one after the other from sunset on. Most go dark from about half past ten, by the Sun |

The clock:
- The time of day is always there at the top, with a sun, a sunset or a moon beside it. On phones too, where the clock used to be hidden in the menu. All about time opens from there: a slider over the day in the colours that the sky has at that place and date, the times of sunrise and sunset to jump to, the date, whether time runs and which way, how fast, and the light near the ground.
- It goes by the clocks of the place in view, with summer time where there is one. The map of time zones (73 kB) is only loaded near the Earth.
- Three buttons say what they do, *Backwards*, *Stopped* and *Forwards*, and a list has the speeds. Before, two arrows changed both at once.
- `N` makes it always night or always day, and goes back to the light as it is. A link remembers that.
- Under the search only the link to the microscope is left. The four towns are still found by searching, and their old addresses work.

Known limits:
- There are no clouds, and the air is always as clear as on a good day.
- Shadows of the Sun do not fall from one house onto another, except at the homestead. Aerial photos have the shadows of the hour at which they were taken.
- Which windows are lit is made up, and there are no street lamps.
- The map of time zones is a simplified one, and can be wrong close to a border.

Checks:
- [x] The sky is blue at noon and red around the setting Sun, and its top stays blue at dusk, because of ozone
- [x] Sunrise and sunset in Vilnius are right to the minute, and in Tromsø the Sun does not set in June nor rise in December
- [x] Totality at Málaga starts and ends when `astronomy-engine` says it does
- [x] Looked at from 2 m to 1,500 km up, by day, in all three stages of twilight, under a full Moon and without one
- [x] All of it fits on the smallest phones, upright and on their side, in both languages, with every button large enough for a finger
- [ ] On a computer with a graphics card it has not been measured yet

### Phase 21: What was scanned moves as it did in life (medium) — done 2026-12-28
Everything under a microscope is dead, dried or frozen, so the scans keep still. Now they show what went on in them. At each step into a thing, either something moves and is explained, or a line says why nothing does.

| Thing | What moves | How fast it is shown |
|---|---|---|
| Heart | The chambers get a fifth shorter with each beat, and the fibres and stripes a tenth. Thin threads slide in between thick ones | Real speed, then 10 times slower |
| Lung | It fills and empties. Cilia beat in waves, and the tubes in them slip along each other | Real speed, then 10 times slower |
| Brain | It is pressed together a little with each heartbeat, and an artery widens. Cells and branches light up with signals, and messengers cross the gap at a synapse | Real speed, then 1,000 and 5,000 times slower |
| Kidney | Red cells squeeze through a filter, water goes through its wall, and proteins stay behind | 40, 100 and 10 times slower |
| Apple | Rot spreads, mould grows at its tips, and bacteria spin ribbons | 50,000, 100 and 10 times faster |
| Leaf and grass | Pores open and close, starch comes and goes, and machines spin the wall of a cell | 400, 7,000 and 20 times faster |
| Soil | Water leaves the wide gaps first | 17,000 times faster |
| Solar panel | Light bounces between pyramids, and sets electrons free that stray off | 4 trillion and 10 billion times slower |

How it works:
- Scans are pictures, so what moved is moved in them: the shader looks up another place. How far follows from the time alone, and is nothing at the start. So whatever is stopped stands still, and shows the scan as it is.
- A whole organ and the pictures in its opening are moved by the same rule, so that nothing tears between them. The camera goes along with the middle.
- Blood, messengers, threads and light are drawn in as bodies on the walls, along ways that were read off the scans.
- Each rule has a number from a study, which is in the credits of that step. The text says how much slower, faster or larger it is than in truth, and what is made up.

Known limits:
- The brain and its artery move twenty times as far as in truth, or nobody would see it.
- The heart does not twist, and its chambers do not get narrower. In the lung, no blood is shown around the air sacs.
- Most studies were read only as summaries, and some numbers come from other species: mice, rats and thale cress.
- Where nothing moves, such as in stone, glass, dry wood and hair, nothing was added.

Checks:
- [x] Every step either moves with an explanation or says why it does not, in both languages
- [x] What moves starts from the scan as it is, is somewhere else a moment later, and comes back to the same place at the same moment
- [x] Numbers in the code give the lengths and speeds that the texts name
- [x] Looked at in both languages, step by step
- [x] Most pictures take about as long as before, measured with a graphics card imitated in software. The threads in the heart took about half as long again, and the signals in the brain a third. On a real card it has yet to be measured
- [x] No new files to download

### Phase 22: From the Big Bang to today (large) — done 2026-12-28
A switch, *History*, that takes the view of the galaxies back to the first moments, and lets time run from there to now, backwards, or to wherever the slider is dragged. Matter gathers into the web that is there today, and the galaxies end up exactly where they have been measured.

It is a recording, not a simulation in the browser: the motion is worked out once, by gravity, and stored at 12 moments. The page only fills in between them. So every moment looks the same whichever way one gets there, and running backwards is as easy as forwards.

**What is real**

| Part | Where it comes from | Label |
|---|---|---|
| Age, size, temperature and colour at each moment | Worked out from the universe that Planck measured | Real |
| Where the galaxies are at the end | The 11.3 million that are already here | Real |
| How matter moved, within about 650 million light-years | A simulation that starts from what our own neighbourhood must have looked like at first, so that the Virgo, Coma and Perseus clusters form where they are | Partly |
| How it moved farther out | Not known, so galaxies there only light up and keep their places. They would typically move by 16 Mpc: 8% of their distance where the recording ends, and under 1% from 5 billion light-years on | Partly |
| When each single galaxy lit up | Made up, but as many at each time as the measured history of star formation says | Illustration |
| Ripples in the glowing fog before 370,000 years | Made up, with sizes as measured. Planck's map only shows what can be seen from here and now, so it only comes up at the end | Illustration |
| Before a trillionth of a second | Nobody knows. The slider begins there, and a text says what is thought to have come before | None |

**What there is to see**

| Time | What happens | How it is drawn |
|---|---|---|
| From 10⁻¹² seconds | All that can be seen today, 93 billion light-years across, is about as wide as from the Earth to the Sun. Quarks, then protons, then the first nuclei | Glowing fog that fills the view, in the colour of its temperature |
| 370,000 years | It has cooled to 2,970 K and becomes clear | Orange light fades to red, then to what eyes cannot see |
| Up to about 200 million years | Dark. Matter gathers slowly | Matter that cannot be seen, in made-up colours |
| From about 280 million years | The first galaxies known ([MoM-z14](https://arxiv.org/abs/2505.11263)) ✅ | First lights, blue |
| 0.5 to 0.9 billion | The gas between galaxies clears again ✅ | Bubbles that open and join (Phase 23) |
| 3.5 billion | More stars form than ever before or since ([review](https://arxiv.org/abs/1403.0007)) ✅, and quasars are at their brightest ✅ | Galaxies at their brightest and blue, and some that flare up (Phase 23) |
| 7.6 billion | The expansion begins to speed up | The web still grows, but more and more slowly |
| 9.2 billion | The Sun forms | A mark at our place |
| 13.8 billion | Today | Goes over into the page as it is now |

**How it works**
- *A clock of its own.* The one there is ends at 1700, and dates in a browser reach back only 270,000 years. The new one counts from the Big Bang. The first quarter of the slider goes up to 370,000 years and the second to 1 billion, both in equal factors, and the other half is even. Playing it all takes 90 seconds, or 30, or 5 minutes.
- *Two ways to see it.* With the growth of space taken out, one sees what forms, while the scale bar tells how large it all was. With it left in, everything moves apart. The first is the default, because with the second almost nothing can be made out for the first 2 billion years.
- *No explosion.* The Big Bang had no centre and no edge. So the view is always filled up to its edges, never by a ball that grows in the dark. Beyond the recording, copies of it fade into an even haze.
- *Galaxies go with the matter.* The recording also gives, for each place today, where what is there was before. The shader adds that to each galaxy, and today it is nothing.
- *Everything smaller waits.* Stars, planets and the ground are hidden, and the zoom stops at about 33 million light-years, because the recording is no finer. It was 100 million before Phase 23.

**Tried out on 2026-12-28** with a made-up universe of 2.1 million particles in a cube of 1.6 billion light-years, which is as many as would be shown:

| Question | Answer |
|---|---|
| How long to work out | Under 3 minutes on four processor cores. The real one also needs what lies around that cube, and is 8 times as large |
| How many moments to store | 12. In between, 99 of 100 particles are within 0.10 Mpc of where they should be, a quarter of a pixel in the opening view. A sharper simulation may need more |
| How large | 38 MB, only loaded when *History* is opened. The files of the site go from 830 to about 870 MB, and GitHub Pages allows 1 GB |
| How far matter moves | Typically 16 Mpc, 3% of the width of that cube. What one sees is less a journey than a gathering |
| What went wrong | Particles that start on a grid show it as a pattern for billions of years, so they have to start from an irregular, even spread. Plain copies side by side are easily noticed |

**Steps**, the riskiest first. After the third it can be used.

1. [x] **The recording** (large). `pipeline/cosmic_web_fetch.py` and `cosmic_web.py`: get the beginnings, let gravity work, check, pack. In order of preference:
   - a. The beginnings of one of the 80 universes of [Manticore-Local](https://arxiv.org/abs/2505.10682), worked out from 69,000 galaxies around us, on a grid with steps of 3.9 Mpc ✅. Their [Python package](https://pypi.org/project/manticore-data/) has a field for them in files of about 400 MB ✅. Its servers cut every connection from the cloud session on 2026-12-28, so whether the files are open to everyone is still not known ◻. The project says "freely available for scientific use" but names no licence for the data, so its authors have to be asked before anything made from it is published ◻.
   - b. **Chosen.** The [halos of CSiBORG](https://zenodo.org/records/5851241), 101 versions of our neighbourhood out to 750 million light-years, worked out from the same kind of galaxies. CC BY 4.0, 275 MB ✅. They say where matter is today, which is run back to an even spread, with made-up detail below about 8 Mpc. In the trial, the simplest way of doing that was still 10 Mpc off, out of the 16 that matter typically moves, so it has been repeated and corrected until today comes out right.
   - c. A made-up universe with the right statistics, as in the trial. All of it would be an illustration.

   Checked for b on 2026-12-28: our galaxies lie where 21 of its versions together are 4.0 times as dense as on average. Turned at random, the same galaxies get 0.99 ± 0.07.

   *Corrected since.* An earlier note here said that 21 of the 101 versions have Virgo, Coma and Perseus where they are, and named version 7780. That compared distances on two different scales. On the scale of the app, none of them has all three within 8 Mpc of the app's own labels, whose distances are uncertain by about as much. Compared with the [list of clusters](https://digitaltwin.fysik.su.se/data-access.html) of Manticore, which was worked out separately, 95 of the 101 have. Version 9652 is the nearest: 3.2 Mpc off on average, over 14 clusters.

   *How it went.* The beginnings were found by letting gravity work on a guess, comparing today with the halos, and correcting the guess, first on a grid of 64³ and then of 128³. What came out agrees with the halos to 0.95 (1 would be perfect) in lumps of 10 to 20 Mpc, and to 0.92 at 5 to 8 Mpc. Everything smaller is made up. The real run then had 17 million particles, in a cube of 640 Mpc.

   | Check | Result |
   |---|---|
   | Clusters, compared with Manticore's list | Virgo 4.0, Coma 4.8 and Perseus 5.5 Mpc off. The limit is 8. The others are between 2.9 and 13.4 Mpc off: Hercules (A2063), Abell 119 and Centaurus are off by more than 8 |
   | Matter at 29,723 real galaxies | 2.48 times the average. Turned at random: 0.99 ± 0.04 |
   | How fast lumps grow | 0.996 to 1.002 of what theory says, at five moments |
   | Between the 12 moments | 99 of 100 particles are within 0.18 Mpc of where they should be |
   | Size | 57 MB, or 10 on a phone. The site comes to 739 MB once built, and GitHub Pages allows 1 GB |
2. [x] **Drawing it** (medium). `packages/layers/src/cosmicWeb.ts`: four of the moments on the graphics card at a time (67 MB), and a curve through them in the shader. Phones get every eighth particle. Only what is near is drawn in full: 4.8 million points in the opening view, galaxies included.
3. [x] **Clock, slider and view** (medium). `packages/layers/src/cosmology.ts` for age, size, growth and temperature; `apps/web/src/history.ts` and `historyPanel.ts` for the switch, the slider with its chapters, and both ways to see it.
4. [x] **The first 370,000 years** (medium). Fog with ripples of sound in it, in the colour of its heat, in `cosmicWeb.ts`.
5. [x] **Galaxies** (medium). They light up, change colour and go with the matter, in `galaxies.ts`.
6. [x] **Words** (medium). A title and an explanation for each of 13 stretches of time, what is real in it, credits, links that hold the moment (`?age=`), all in both languages. There are no entries for it among the *Facts*, as the button for them is hidden while it is open.

**Done when**
- [x] At today, no galaxy is more than half a pixel from where the page shows it without *History*
- [x] The Virgo, Coma and Perseus clusters form within 8 Mpc of where an independent list has them. If not, step 1 is not done
- [x] Matter gets lumpier as fast as theory says, to within 5%, at five moments
- [x] Age, size and temperature agree with astropy to within 0.1% at 20 moments
- [x] A moment looks the same, pixel by pixel, when reached from before and from after
- [ ] It plays at 60 views a second on a mid-range laptop, and at 30 on a phone. Not measured yet: it was made on a computer without a graphics card
- [x] Nothing plays by itself for whoever asked for less motion, and all of it works with a keyboard

**Left out:** how the Milky Way, the Sun and the planets formed. The recording is far too coarse for that, and what is known about it is of another kind. Phase 23 adds it.

### Phase 23: How the Milky Way and the Solar System formed (large) — done 2026-12-28
Two more histories beside that of the universe, each with a slider, chapters and a view of its own, and more to see in the first one. Buttons in the panel of *History* switch between the three.

**What is real**

| History | Real | Worked out | Made up |
|---|---|---|---|
| Milky Way, from 200 million years after the Big Bang, 11 chapters | When the [thick disc](https://arxiv.org/abs/2203.12110), [Gaia-Enceladus](https://arxiv.org/abs/1806.06038), the [bar](https://arxiv.org/abs/2311.00035) and the [bursts of new stars](https://doi.org/10.1038/s41550-020-1097-0) came. Where the Sagittarius Dwarf and the Large Magellanic Cloud are today, and [how they move](https://arxiv.org/abs/2009.10726) | Their paths before that, with simple gravity. How stars go round | Streams of gas, all other galaxies that fall in, when each dot lights up, what the arms once looked like |
| Solar System, from when a cloud began to fall together, 12 chapters | When the [first grains](https://arxiv.org/abs/2404.15715) formed, [Jupiter](https://doi.org/10.1073/pnas.1704461114) and [Mars](https://www.nature.com/articles/nature10077) grew, and the [gas went](https://cfa.harvard.edu/news/lifetime-solar-nebula). How bright the Sun [was](https://arxiv.org/abs/astro-ph/0010346). Where the planets are today | How the cloud becomes a disc, how the planets go round | All small worlds, all paths. The Moon formed 50 to 150 million years after the beginning, and is drawn at 70. When the [large planets moved](https://arxiv.org/abs/2404.14982) is as uncertain |

Both are labelled as illustrations. What each has made up is told in the credits while it is open.

**How it works**
- *No recording.* Where each dot is follows from its number and the moment alone, worked out on the graphics card (`milkyWayPast.ts`, `solarBirth.ts`). So nothing has to be downloaded, and any moment looks the same from either side.
- *They end where the page begins.* At today, the Milky Way goes over into the picture that is always there, and each planet is where it is right now.
- *The view goes along.* A cloud 12,000 times as far across to its middle as from here to the Sun becomes a disc, and then planets. The view comes nearer by itself, and keeps whatever somebody has zoomed.
- *The slider.* That of the Milky Way is even, but for a little more room for the first billion years. That of the Solar System gives the first 300 million years 86% of its length.

**More to see in the history of the universe**
- [x] *A finer web near us.* A second run of gravity, out to 240 million light-years, with 64 times as many particles in the same space as are shown of the first run. It shows when one zooms in, down to 33 million light-years instead of 100. It has the same large lumps as the first run, and its small ones are made up.
- [x] *The gas clears.* Between 480 and 900 million years, bubbles open around the first galaxies and join. Where they do is worked out from how dense matter is ([Battaglia et al. 2013](https://arxiv.org/abs/1211.2821)), and when from what [Planck measured](https://arxiv.org/abs/1807.06209).
- [x] *Quasars.* Some galaxies flare up, most often 3.5 billion years after the Big Bang, [as measured](https://arxiv.org/abs/1507.07678). Which ones is made up.

| Check | Result |
|---|---|
| The finer run against the first one | They agree to 0.990 (1 would be perfect), smoothed over 5 Mpc |
| Size | The recording has grown from 57 to 91 MB, or from 10 to 14 on a phone. 34 of the 91 are only loaded once somebody zooms in. The site comes to 773 MB once built, and GitHub Pages allows 1 GB |
| Points drawn at once | At most 5.0 million, at every distance that was tried |

**Done when**
- [x] A moment looks the same, pixel by pixel, when reached from before and from after, in both
- [x] At today, the planets are where the page shows them without *History*
- [x] The Sagittarius Dwarf and the Large Magellanic Cloud end up where they have been measured
- [x] Everything fits on a phone of 320 × 568, in both languages, large enough for a finger
- [ ] It plays at 60 views a second on a mid-range laptop, and at 30 on a phone. Not measured yet, for the same reason as in Phase 22

**Left out:** what happened on the Earth itself, and what will become of the Sun and the Milky Way. Phase 24 adds the first.

### Phase 24: How the Earth got its shape, and a view without anything in front (large) — done 2026-12-28
A fourth history, from the molten Earth 4.54 billion years ago to today, in 24 chapters. And a button that folds all panels away during any history.

**What is real**

| Time | Real | Made up |
|---|---|---|
| Since 540 million years ago | Land, sea and mountains, from [109 maps](https://doi.org/10.5281/zenodo.5460860) by Scotese and Wright. How they move in between, from the [plates](https://doi.org/10.5281/zenodo.7994000) that belong to them | Colours, clouds, how far plants had spread, and the exact edge of the ice |
| 1.8 billion to 540 million years ago | Where the continents were ([Cao et al. 2024](https://doi.org/10.5281/zenodo.13628813)), and when there was [ice everywhere](https://doi.org/10.1126/sciadv.1600983) | Coasts and mountains |
| Before that | Dates: the Moon, the first sea, the first land, [oxygen](https://doi.org/10.1038/s41586-021-03393-7), [haze](https://www.nature.com/articles/ngeo1425) | All of the land. That the sea was [green](https://doi.org/10.1038/s41559-025-02637-3) is one study's idea |

**How it works**
- *Maps that move.* `pipeline/earth_past.py` stores 223 maps, and for each of them how every place moves until the next. The shader carries both along and fades from one to the other, so continents drift instead of fading in and out (`earthPast.ts`).
- *Everything else follows from the moment.* Ice, plants, colours, the Moon and what hits the Earth are worked out from the time alone, so any moment looks the same from either side.
- *The side with most land.* Nobody knows how far east or west anything was, so the globe turns slowly to keep land in view. Today, it stands as it really does.
- *Out of the way.* The globe is drawn above the panel, and moves to the middle once everything is folded away with `U`.

| Check | Result |
|---|---|
| Every other map left out, and worked out from its neighbours | 1.7% of the Earth is land instead of sea or the other way round. Without the motion it would be 2.8% |
| The two studies of where land was, where they meet | 26 degrees apart on average. Land rushes there, and the chapter says so |
| Size | 35 MB, or 14 on a phone, only loaded when this history is opened. The site comes to about 810 MB once built, and GitHub Pages allows 1 GB |

**Done when**
- [x] A moment looks the same, pixel by pixel, when reached from before and from after
- [x] At today, places are where the page has them
- [x] Everything fits on a phone of 320 × 568, in both languages, large enough for a finger
- [ ] It plays at 60 views a second on a mid-range laptop, and at 30 on a phone. Not measured yet, for the same reason as in Phase 22

**Left out:** night, seasons, rivers, and what the Earth will look like in the future.

### Phase 25: Real blows, and a finer Earth (large) — done 2026-12-28
The blows that shaped the Earth were a few dots, and its surface was flat colours. Now both are worked out: what a world does to the Earth when it hits, and what the ground looks like from up close.

**The blows**
- *The Moon.* `pipeline/moon_impact.py` lets two worlds of rock and iron collide: 45,000 particles, with gravity between all of them and with how rock and iron resist, melt and boil (Tillotson 1962). The app gets the shape and heat of the Earth and of Theia at each moment, and the path of every piece that was ever thrown up. The shaders bend the globes by those, and draw a dozen glowing dots and some vapour along each path (`earthPastImpact.ts`).
- *Before and after it.* Rocks fall with a tail, flash, throw glowing splinters around the Earth, and leave a lake of melt that sets from its shore, or a cloud of steam where they hit the sea (`earthPastStrikes.ts`).
- *The end of the dinosaurs.* A flash, walls of water, a front of falling splinters that runs around the Earth, forests on fire under it, and dust that winds pull into bands. The globe turns to show Mexico in time.
- *Still no clock.* All of it follows from where the slider is, so it runs backwards as well as forwards, and any moment looks the same from either side.

**The ground** (`earthPastGround.ts`)
- Mountains with valleys worn into them, dunes, rivers, forests, moss, old lava and pale sand, each where height, latitude and distance from the sea put them.
- Clouds in streaks and storms that wind them up, with shadows below; the Sun on the sea; shelves and reefs; ice that breaks into floes at its edge; air that is thicker towards the edge of the globe.
- Molten rock with a crust that tears, whose seams get finer the nearer one comes.
- The last few million years have the colours that satellites see today.

| Check | Result |
|---|---|
| Energy and spin in the simulation | After 10.4 hours and 5,567 steps, energy differs by some 0.04%, and spin by less than 0.1% |
| What went into orbit | 1.77 times as much as the Moon weighs, two thirds of it from Theia. 9% of it is iron, which is more than the Moon has. Another 0.36 Moons are gone for good |
| Size | 38 MB, or 16 on a phone, instead of 35 and 14 |

**Done when**
- [x] A moment looks the same, pixel by pixel, when reached from before and from after
- [x] The recording passes through each moment of the simulation, and nothing in it jumps
- [x] Each text says what is from a simulation, what is measured and what is made up
- [ ] It plays at 60 views a second on a mid-range laptop, and at 30 on a phone. Not measured yet, for the same reason as in Phase 22

**Left out:** night, seasons, and what the disc really did. Studies differ on how long the Moon took to form, from hours to a century.

### Phases 26 to 30: Histories that show what matters, up close, and say why — planned 2026-12-29
Today a history shows one ball, disc or web from afar, and tells what happened. From here on the view goes by itself to whatever matters most at each moment, down to the ground and among the animals. Each step says why it happened, and there are 116 steps instead of 61.

**How it is now**, tried out on 2026-12-29:

| Question | Answer |
|---|---|
| Where does the view look? | Only its distance follows the story (`views` in `stories.ts`). It never turns to anything, but for the globe of the Earth, which shows its land and the rock that hits Mexico |
| Can one see what matters? | Not always. In three of the four histories the panel covers the middle of the view, and with it the young Sun and the young Milky Way. Only the Earth moves up out of its way |
| How near does one get to the Earth? | 1,860 km above the ground. The globe still looks good there, so that is where a close-up has to take over |
| Can creatures be made in code, without downloads? | Yes. `sculpt.ts`, which already makes the aliens, made a long-necked dinosaur of 83,000 triangles in 2.1 seconds. It is easy to recognise among ferns and tall trees. Its joints were lumpy, and the sky and the ground plain |
| How much was drawn for that? | 4.2 million triangles with their shadows, too many for a phone |
| How much room is left? | The built site takes 817 MB of the 1 GB that GitHub Pages allows. So everything new is made in code, not downloaded |

**The rules stay as they are**
- *No clock of its own.* What is where follows from the slider alone, creatures too, so it runs backwards and looks the same from either side. Something that lasted a day gets room on the slider, as the blow that made the Moon already has.
- *No cut.* The view falls through clouds from the globe down to the ground, and rises again.
- *Labels.* Made-up detail is welcome, and says that it is made up. Sizes and shapes follow skeletons. Colours and most behaviour are made up.
- *Less motion.* Whoever asked for that gets a slow fade from one view to the next instead of a flight.

### Phase 26: The view follows the story (medium) — done on 2026-12-29
The riskiest part for how it feels, and it already improves all four histories before anything new is drawn.

- *Shots.* Each step has one to three: what to look at, from which side, how near, and how slowly to go round it. What is looked at may move, such as Theia. They take the place of `views`, in a new `apps/web/src/shots.ts`.
- *From one to the next.* The view first backs away far enough to see both, turns, and goes in. Never faster than 2.5 powers of ten or 40 degrees a second, so the way from the globe to the ground takes about 3 seconds. Between two close-ups in a row, clouds pass and the ground below has changed.
- *Your hand wins.* Drag or zoom and the view is yours until the next step begins. A button, *Follow*, keeps it yours for good.
- *The middle is the middle of what one can see.* The renderer shifts the picture up by as much as the panel covers, for all histories. Names and clicks have to follow (`renderer.ts`, `camera.ts`, `cosmicWeb.ts`). `lift`, which does this for the Earth alone, goes.
- *A smaller panel.* While it plays, only the age, the title, the text and its *Why* are left at the lower edge. The slider and the buttons come back when one moves the pointer, taps or stops. On a phone there is no room for both texts at once, so *Why* takes the place of the first one by itself, once there was time to read that.
- *Time to read.* A history runs slowly enough to read all of it, unless somebody chooses otherwise. This new pace, *Read along*, stays at each step for as long as its text and its *Why* take to read in the language shown: some 16 minutes for the Earth, worked out from 17 letters a second. The three paces there are stay, but have no time for every way down and up again: at 5 minutes the view goes down to the dozen greatest close-ups, and at 30 or 90 seconds it stays far away. The buttons for the step before and after work at any pace.

**Steps**
1. [x] Shift the middle of the view, with tests that names and clicks still hit
2. [x] `shots.ts`, and a way for `Navigator` to be led that gives way to a hand
3. [x] Shots for the 61 steps there are
4. [x] Panel, *Why*, *Follow* and *Read along*, in both languages

**Done when**
- [x] At every step, what it is about lies within the middle third of what the panel leaves free, at 1280 × 720 and at 320 × 568
- [x] At no place on the slider does the view go faster than the limits above, at any pace
- [x] A moment still looks the same, pixel by pixel, from before and from after
- [x] A drag stops the view from being led within one picture, and all of it works with a keyboard
- [x] Without touching anything, every text and every *Why* is shown in full for as long as it takes to read, on a phone too

What turned out differently:
- *Sagittarius* now dives through the disc at the moment that its step tells of. Before, it came by some hundred million years off, and nobody saw it.
- On a phone 320 points wide, the marks below the slider and the line of help make way for the texts.
- How smooth it is has to be tried on a real graphics card, which the cloud does not have.

### Phase 27: Nine close-ups (large)
The four things asked for first, and mountains, a fight, the first animal ashore and the first people, asked for on 2026-12-29, each on a different kind of ground. If they do not look good, better to know before the other thirty.

| Close-up | What one sees |
|---|---|
| **Giants**, 150 million years ago | Through a gap in the clouds onto a river plain with ferns and monkey puzzle trees. Young long-necks between the legs of their mothers. The view goes up along a neck to a head that strips a branch, while small flyers go by. Wind in the ferns, insects in the low sun |
| **India meets Asia** and **The Himalayas rise**, 63 million years ago until today | Two steps in one landscape that moves with the slider: a warm sea closes between two shores, its floor buckles, and layers of rock bend into folds, break, and ride up over each other. In a cut through the ground one sees them do it, down to single layers with shells in them. Boulders fall, slopes slide, rivers saw valleys into what rises. Then snow stays on the peaks, glaciers grow and carve them sharp, and in the end the light of an evening lies on Mount Everest, whose top is made of the floor of that sea |
| **The sea fills with animals**, 539 million years ago | Down through the surface, with rays of light, to a slope of sponges. Trilobites plough the mud. *Anomalocaris*, half a metre long, comes out of the blue with its stalked eyes, and everything that can rolls up or digs in |
| **The last great hunter**, 67 million years ago | A flying reptile as tall as a giraffe glides along a river and lands at the bank, where a *Triceratops* drinks. *Tyrannosaurus* breaks out of the wood. It bites into the frill, the horns drive it back, and it gives up |
| **Out of the water**, 375 million years ago | Golden mist over a lagoon, and a back with a wake. A fish with a flat head, after *Tiktaalik*, lifts its head and gulps air. It props itself up on its fins, crawls onto the mud, and leaves prints and the wavy line of its tail. From behind a millipede on a log one sees it look at its first prey on land |
| **Under the dust**, 66 million years ago | Ash falls on a burnt forest without a shadow. The view goes down to the ground, and on into the dust, until single grains are as large as boulders: glass beads, soot, and quartz with the stripes that only such a blow makes. A small furry animal looks out of its burrow |
| **People like us**, 300,000 years ago | An evening on a ledge above a savanna in Africa. Somebody with a spear and a child watch the Sun go down over herds and a river. A woman strikes flakes off a stone. Then it gets dark: an old man tells a story by the fire, and his arms throw the shadow of a great animal on the rock. It shines in the eyes of a child, and the stars come out |
| **The last ice age**, about 21,000 years ago | From a globe that is white far down to the south, along the edge of the ice, to the cold grassland in front of it. A blue wall of ice with streams of melt. Mammoths dig through the snow with their tusks, their breath freezes in their fur, and woolly rhinos and wild horses graze behind. Then down among the plants: grass, moss, and willows no higher than a hand, all of them in frost. One leaf fills the view, and on its edge the ice grows crystal by crystal |

**How it works**
- *A place on the globe.* Each close-up has a frame of its own, as the homestead has, that sits on the old globe and drifts along with its plate. Below some 1,500 km clouds close in, and under them the ground of the close-up takes over in the same colours.
- *A stage* (`packages/layers/src/pastScenes/stage.ts`): ground with stones and mud, sky and haze, water from above and below, light with shadows, rain, snow, ash and spray. Eight kinds of ground will serve all 35 close-ups: melt and crust, bare shore, shallow sea, open sea, ice, swamp and forest, open land, and very small things.
- *Creatures* (`creature.ts`): a skeleton of smooth curves, flesh around it, a coat of scales, feathers, fur or shell, and a gait. One description each, sculpted beside the page while the step before is shown. Phones get coarser ones.
- *Plants* (`plants.ts`): fronds, trunks, leaves, moss and coral, thousands at a time from a few shapes, and simpler ones farther off.
- *While time stands still*, plants sway, water glitters and animals breathe, so that nobody reads beside a frozen picture. Not for those who asked for less motion, nor in tests.

**Steps**
1. [x] One stage and the way down to it, with nothing on it: the hardest join
2. [x] The creature kit, and the long-neck again, without its lumps
3. [x] *Giants*, complete, on 2026-12-29. **Stop here and look at it together**
4. [x] *India meets Asia* and *The Himalayas rise*, asked for while the third was being built, on 2026-12-29. **Look at these together too, before the others**
5. [x] *The sea fills with animals*, on 2026-12-29
6. [x] *Under the dust*, on 2026-12-29. A step of its own right after the rock from space, and the globe stays dark for as long as the view is down there. It ends with the first fern in the first sunlight. On a computer it draws 1.1 to 2.2 million triangles with shadows, and up to 0.6 million on a phone, which is more than planned
7. [ ] *The last ice age*, a step of its own since 2026-12-29
8. [x] Asked for on 2026-12-29, and so brought forward from Phase 29: *The last great hunter*, *Tyrannosaurus* against *Triceratops*, with flying reptiles close to the view
9. [x] Asked for as well: *Out of the water*, the first animal with a backbone that comes out of the water, on 2026-12-29
10. [x] Asked for as well: the first humans, *People like us*, on 2026-12-29

**Done when**
- [ ] No jump in colour or place on the way down, in pictures taken at 12 heights from 2,000 km to 2 m
- [ ] At most 1.5 million triangles at once, or 300,000 on a phone, shadows included
- [ ] Nothing that is fetched grows by more than 1 MB, and nothing of it loads before this history is opened
- [ ] The next close-up is ready before the view gets there, at *Read along*
- [ ] 60 views a second on a mid-range laptop and 30 on a phone. This needs a real graphics card, which the cloud does not have, so somebody has to try it

What turned out differently:
- Mountains take two steps, with *Ice comes back* in between, because folding and rising are two stories. A close-up may now belong to several steps, and what it looks at may move.
- The mountains are not drawn but simulated: rock folds and breaks by a formula, and rivers, landslides and ice wear it down over 144 steps. That takes some 17 seconds beside the page here, during the steps before. Whoever jumps right to it waits behind clouds for as long.
- The view only goes down at *Read along* or while time stands still. At the quicker paces there is no time for the way.
- Up to 0.9 million triangles in the mountains, and 0.2 million on a phone. In the sea it is 1.6 million, and 0.4 million on a phone, a little more than planned.
- While time runs, the land of a close-up drifts by dozens of metres from one picture to the next. The view has to be told where it is before the camera is placed, or it flickers. The first two were published with that fault, because all checks had been made with time standing still. Now a test plays them.
- Shadows go along with the view in whole pixels, or their edges would crawl.
- Where the story goes faster than the view may, as on the way up from a close-up, the view used to start again from a standstill, with a jerk. Now it stays on the same way, a little behind, and catches up.
- The colours of the slider are told by age now. They had stayed behind when steps were added.
- People need more than animals: hands that hold things, elbows that bend the right way, lids that follow the eyes, and a fire that lights them. All six take some 20 seconds beside the page here, during the steps before. Up to 1.8 million triangles, and 0.5 million on a phone, more than planned.
- On a screen that is higher than wide, the view steps back from close-ups, up to twice as far, so that its sides do not cut off what it is of.


### Phase 28: More steps, and why (medium)
- Each step gets two texts: what one sees, in up to 160 letters, and why it happened, in up to 215. Where it can, *Why* starts from what came before, so that the steps form a chain.
- Slider and paces are cut anew, so that every step has room.
- All of it in English and Lithuanian, with sources and credits. Every date and reason below is from general knowledge ◻, so checking them comes first. Where studies disagree, the text says so.

**The Earth, from 24 steps to 51.** New ones are marked +. In the last column, *near* is a close-up on the ground or under water, and *far* is the globe, a view past it, or a cut through it.

| Million years ago | Step | Why | View |
|---|---|---|---|
| 4,540 | A ball of molten rock | Each rock that hits turns its speed into heat, faster than the Earth can shed it | far, low over the melt |
| 4,530 | + Iron sinks | It is heavier than molten rock, so it rains down and becomes the core. That will give the Earth its magnetic field | far, cut open |
| 4,497 | The blow that made the Moon | Two worlds had nearly the same path round the Sun, and sooner or later had to meet | far, from behind Theia |
| 4,496 | + The Moon comes together | Close to the Earth, its pull tears every lump apart. A little farther out, lumps hold and sweep up the rest | far, among the lumps |
| 4,490 | + The first crust | The surface loses its heat to space, so it sets from the top, like skin on hot milk | near: black crust that tears, and a huge Moon |
| 4,478 | Rain for ages | Once the air is cool enough, steam turns into water, and that cools the rock further | near: rain that boils on the ground |
| 4,400 | + A crystal that remembers | Zircon outlasts the rock around it, and what kind of oxygen is in it tells that there was water | near: a crystal thinner than a pin |
| 4,300 | A world of water | The crust is still thin and heavy, so hardly any of it stands out of the sea. The near Moon raises great tides | near: a tide under a huge Moon |
| 4,000 | + Hot springs in the deep | Sea water seeps into hot rock and comes back full of minerals. Life may have begun at such a place | near: black smokers |
| 3,480 | Life in the sea | Slime catches grains of sand, and what lives in it grows up towards the light, layer upon layer | near: mats and domes, then single cells |
| 3,200 | Land rises, under a green sea | Rock that melts again and again gets lighter, and light rock floats higher | far |
| 3,000 | + The ground begins to move | Old sea floor is cold and heavy. It sinks and pulls the rest along. When that began is disputed | far, cut open |
| 2,655 | An orange sky | Sunlight breaks up methane, and the pieces join to form a haze | near: a shore in dim orange light |
| 2,500 | + The sea rusts | The first oxygen meets iron in the water, and rust snows down. Most iron ore is from then | near: red snow under water |
| 2,460 | Oxygen, and then ice | Oxygen uses up the methane that kept the Earth warm, while the Sun is still faint | far |
| 2,210 | Pieces come together | Sinking sea floor pulls land along, until two pieces meet that are too light to sink | far |
| 1,800 | Nuna | The same, all over the world | far |
| 1,650 | + A cell inside a cell | One cell took in another and did not digest it. That one has made energy for both ever since | near: two cells |
| 1,300 | Rodinia | Heat gathers under a large land and tears it apart, and the pieces meet again elsewhere | far |
| 718 | Snowball Earth | Fresh lava weathers and takes carbon dioxide out of the air. Then ice throws light back, which makes more ice | far, as the ice closes in |
| 700 | + Feathers of ice | Very cold air takes vapour straight from new ice and sets it down again as crystals. Life lasts in cracks and melt | near |
| 660 | + The thaw | Under ice, rock no longer takes up what volcanoes breathe out, until the air is a hothouse | near: a volcano that breaks through ice |
| 634 | The first animals | More oxygen lets bodies grow that are thicker than a few cells | near: soft fronds and discs on the sea floor |
| 539 | The sea fills with animals | Some begin to eat others. From then on, shells, eyes and speed pay off | near |
| 485 | + A sea full of shells | Warm, shallow seas flood the land and give more places to live than ever | near: sea lilies, and a hunter in a shell some metres long |
| 470 | Land turns green | Fungi help plants to get food out of bare rock, and ozone now keeps out the harshest light | near: moss as a forest, seen from its floor |
| 385 | + The first forests | Wood lifts leaves above those of others, and all of them race for light | near |
| 375 | + A fish with wrists | In shallow water full of plants, it pays to push oneself up and gulp air | near |
| 335 | Pangaea | The sea floor between the last lands has gone down below them | far, along its mountains |
| 310 | + Forests that became coal | Dead trees sink into swamps and do not rot, so oxygen stays in the air. That may be why insects got so large | near: a dragonfly as wide as a gull |
| 280 | + Eggs for dry land | The inside of a huge land gets no rain. Eggs with a shell can do without a pond | near: *Dimetrodon* on a dune |
| 252 | The worst of all | Lava burns its way through coal and salt, and the gases heat the air and take oxygen from the sea | near: curtains of lava, then a dead reef |
| 232 | + The first dinosaurs | Most of their rivals are gone, and legs straight below the body run far | near |
| 195 | The Atlantic opens | Pangaea is stretched until it tears, and the sea runs into the rift | far, along the rift |
| 150 | + Giants | Hollow bones, eggs instead of heavy young, and no need to chew let them grow and grow | near |
| 140 | + Hunters in the sea | Several kinds of reptiles went back to the water, and came to look like dolphins | near: ichthyosaurs in a swarm of squid |
| 120 | India on its way | Hot rock from below makes the ground slippery, and sinking sea floor in the north pulls | far |
| 100 | + The first flowers | Insects carry pollen to the right place, so a plant that attracts them wastes less | near: a beetle in a magnolia |
| 68 | + The last great hunter | *Tyrannosaurus* has a bite that breaks bones, and *Triceratops* has horns against that. Each made the other what it was | near |
| 66.04 | A rock from space | Chance. Had it come minutes later, it would have hit deep sea, and thrown up less soot and sulphur | near and far in turn: a new star in the sky, the flash, the wave, the glowing sky |
| 66.03 | + Under the dust | Without sunlight plants die, then those who eat them, then their hunters. What is small, lives in burrows and eats seeds gets through | near |
| 56 | + Palms in the Arctic | Carbon from below the sea floor heats the Earth by 5 degrees or more within some thousand years | near: crocodiles and first small horses |
| 50, until then 63 | India meets Asia | India is too light to sink below Asia, so the rock in between folds like a rug that is pushed against a wall | near: layers of rock that fold, and shells in them ✅ |
| 47 | + Whales go to sea | The shallows were full of food, and the great reptiles were gone | near: a whale that still has legs |
| 34 | Ice comes back | Carbon dioxide falls, and a cold stream closes around Antarctica | near: a glacier that pushes over a wood |
| 24 | The Himalayas rise | India still pushes, and thick land floats high, like an iceberg. What rivers and ice carry off makes it lighter still | near: sheets of rock that ride up over each other, up to Mount Everest, whose top was the floor of a sea ✅ |
| 3.7 | + First steps | Forest gives way to grass, and two legs save strength and free the hands | near: footprints in fresh ash |
| 2.7 | Ice ages | The path and tilt of the Earth sway. If northern summers get too cool, snow stays | near: mammoths in front of a wall of ice, then plants in frost, down to one leaf |
| 0.021 | + Ice at its greatest | So much water is locked up as ice that one can walk from Asia to America | near: a camp and a painted cave, then up to the ice over Lithuania |
| 0.0117 | + The first fields | The climate calms down, so sowing pays off, and people stay | near: a village in a field of wheat |
| 0.005 | Today | | far, and on to the street you live in |

**The others.** What is new in them:

| History | New steps, each with its reason |
|---|---|
| Universe, from 14 to 24 | *Almost everything vanishes*: matter and antimatter wipe each other out, and one part in a billion is left, nobody knows why. *Matter outweighs light. The first threads. The first star*: nothing but hydrogen and helium, so it gets huge. *The first explosion*: it has burnt out, and spreads the first carbon and iron. *The first black holes. Inside a quasar*: falling gas gets hotter than any star. *Two galaxies become one. Enough for planets. Gas between galaxies*: a cluster traps it, millions of degrees hot |
| Milky Way, from 11 to 18 | *Balls of old stars. The black hole in the middle. A galaxy torn apart*: our side of it is pulled harder than the far side. *A star explodes, and others light up. The nursery of the Sun. Inside an arm*: gas piles up there as cars do in a jam. *The Sun's brothers and sisters*: scattered, and nobody has found many |
| Solar System, from 12 to 24 | *A star explodes nearby*: it may have set off the fall, and left its traces in meteorites. *Jets. Two grains touch*: they stick because they are slow and small. *Drops of molten rock. The line of ice*: beyond it there is more to build with, so giants form there. *A swarm becomes a world. Iron sinks. Saturn and its moons. The belt that never became a planet*: Jupiter stirs it too much. *Water comes in. Scars on the Moon. The rings of Saturn*: perhaps a moon that came too near |

**Steps**
1. [ ] Check every date and reason, and note its source
2. [ ] Write both texts for all 117 steps, first in English, then in Lithuanian
3. [ ] Cut the sliders anew, and give each new step a shot from afar, so that all of them work before their close-ups exist

**Done when**
- [ ] Every step has a *Why* and a source, but for *Today*
- [ ] Every step lasts at least 4 seconds at 5 minutes, and as long as it takes to read at *Read along*
- [ ] Everything fits on a phone of 320 × 568, in both languages
- [ ] Links from before still lead to the same moment

### Phase 29: The other thirty close-ups of the Earth (large)
In four parts, each of which can be published by itself. The order is by how much is new in each: a later part mostly reuses the ground of an earlier one.

| Part | Close-ups | New to make |
|---|---|---|
| a. Dinosaurs and what came after | First dinosaurs, hunters in the sea, flowers, the last great hunter, the rock from space, palms in the Arctic, whales | 9 creatures, a wave, a burning sky |
| b. From the first cell to the first forest | Shells, moss, first forests, fish with wrists, coal, dry land, first animals | 10 creatures, a swamp |
| c. Fire, rain and stone | First crust, rain, crystal, tide, hot springs, life in the sea, orange sky, rust, a cell inside a cell, the worst of all | Lava from close by, steam, black smokers, cells |
| d. Ice and people | Feathers of ice, the thaw, ice comes back, first steps, ice at its greatest, first fields | People from afar and their traces, a wood under a glacier, frost flowers on the sea |

People are only seen from afar or by what they leave: footprints, a fire, painted hands. Faces made in code would look wrong.

**Done when**, for each part: the same as in Phase 27, and a picture of each close-up is among those the tests take

### Phase 30: Close-ups of the universe, the Milky Way and the Solar System (large)
Sixteen, some of them from what is there already:

| History | Close-ups | From what |
|---|---|---|
| Universe | Three quarks become a proton; an atom catches its electron; the first star; its explosion; the disc of a quasar; two galaxies that merge | The first two from the inside of atoms (`quarks.ts`, `orbitals.ts`), the star from `starBall.ts`. The rest is new |
| Milky Way | A ball of old stars; the black hole; the galaxy that is torn apart; the nursery of the Sun | Clouds of glowing gas are new, and serve the Solar System too |
| Solar System | Two grains with a coat of ice that touch; a drop of molten rock; a swarm that becomes a world; iron that sinks; Jupiter in its gap; Theia | Planets become globes with a surface when one is near, instead of dots. Theia is there already |

**Done when**
- [ ] The same as in Phase 27, and at most 5 million points at once, as now
- [ ] The first grains can be reached from the whole disc without a cut: from 3 billion km to a hundredth of a millimetre

**Left out of all five:** sound and spoken text, blood, seasons, and the future of the Earth.

## 7. Targets and tests

- **Performance:** 60 fps on a mid-range laptop GPU, and a steady 30 inside the small things on much less than that. Under 20 MB before the first view, under 1.5 GB GPU memory, at most 5M points drawn.
- **Maths:** unit tests that convert positions through every frame and back; random roaming routes that check for jumps and for passing through the ground; reference positions generated with astropy.
- **Visuals:** Playwright screenshots at about 12 fixed camera positions, from 10²⁷ m to 10 m, plus 9 more from 1 m to 10⁻¹⁰ m in each of the twenty-one things at the homestead, and 11 from there to a quark in two of their atoms.
- **Data:** each pipeline run checks row counts and a list of well-known objects before it publishes tiles.

## 8. Risks

| Risk | Response |
|---|---|
| Visible jumps when frames change | Phase 0 exists to prove this first |
| Free roaming is disorienting in empty space | Labels for the nearest objects, a scale readout, and the Home key |
| Fast flight outruns the data being loaded | Keep coarse tiles for everywhere in memory; slow down near anything still loading |
| Gaia and Planck are non-commercial | Fine for a free project. Charging money would need ESA's agreement, or another source of stars and of the background |
| House level looks plain without Google | Roofs from photos and fronts that are usual in each part of the world; keep Google as an option |
| Redshift distances stretch galaxy clusters into streaks pointing at us | Use measured distances nearby; explain the effect in the UI further out |
| Stars shift slightly when approached, because tiles store rounded positions | Solved: a star's own frame is placed at its rounded position too, so nothing moves. Seen from the Sun, rounding moves no star by more than 0.083 arcminutes |
| Joins between microscope scans look fake, since each comes from a different specimen | Fade the edges, match sizes to published figures, and label them as stand-ins |
| Colour means nothing below about 0.5 µm, the size of a light wave | Keep the microscope's greys, add tints only to tell parts apart, and say so in the UI |
| Cell scans run to hundreds of GB | Only what an opening shows is kept, as flat pictures. All twenty-one things together take 14 MB, and none more than 2 MB |
| Many public human cell scans are HeLa cells, taken from Henrietta Lacks without her consent | Use other cells by default |
| Third-party tile servers change or throttle | Provider interface, plus our own copy where the licence allows |
| Animals made in code look like toys (Phase 27) | One close-up is finished first and looked at before the rest is made. Light, haze and plants do much of the work, and none is shown from nearer than it can bear |
| A view that moves by itself makes people dizzy (Phase 26) | Limits to how fast it goes and turns, a fade instead for those who ask for less motion, and any drag stops it |
| Close-ups are too much for a phone (Phase 27) | A fixed number of triangles, coarser creatures and fewer plants there |
| Made-up scenes are taken for real | Each close-up is labelled as an illustration, and says what is known from finds and what is not |

## 9. Your call

The defaults apply unless you say otherwise.

1. **Is your Google billing address in the EEA?** Default: assume yes, so open data leads.
2. **Will this ever make money?** Default: no, so Gaia DR4 is usable.
3. **Which city comes first for buildings?** Answered: Amsterdam as the main one, Vilnius as the second, then Birštonas and Plungė.
4. **Is a browser app right, rather than desktop or VR?** Default: yes.
5. **Should the zoom into objects (Phases 6 to 9) come before real Earth, stars and galaxies?** Default: no, the outward trip is finished first.
6. **Where do the things to zoom into belong?** Answered: not in the cities, but in a place of their own that appears only when it is asked for (Phase 11).
7. **Which object matters most to you?** Answered: after salt and the leaf, hair, concrete, grass, a flower petal, rock and glass. All are in Phase 8. The rest of the list followed in Phase 9.
8. **Where should all 257 million stars live?** They are 5 GB, five times what GitHub Pages allows for a whole site. Default: only on your own machine, while the published page has 60 million. Any host for static files works, and the address goes into `VITE_STARS_URL`.
9. **How should *History* begin: with the growth of space taken out, or left in?** Answered: taken out, with a switch for the other. One sees the web form, and the scale bar tells how small it all was.
10. **What should the recording of *History* start from?** The options are a, b and c in step 1 of Phase 22. Answered: b, as it is real, may be published and is here already. If a can be had later, only the recording has to be made again.
11. **How fast should a history run by itself?** Answered: slowly enough to read all of it. That is *Read along*, some 14 minutes for the Earth.
12. **Which close-ups come after the first four?** Default: dinosaurs and what came after them, then early life, then fire and rain, then ice and people.
13. **What is "foliage of ice"?** Answered: the Ice Age. So *Ice ages*, with its frozen plants, is one of the first five close-ups, and *Feathers of ice* from Snowball Earth comes later.
