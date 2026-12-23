# Universe Explorer: build plan

A browser app that opens on the whole mapped universe and zooms, without a cut or loading screen, down to a single house on Earth, then into the things around it: a grain of salt, a leaf, a drop of blood, down to their cells and atoms. You can also leave that path at any point and roam freely: between galaxies, around planets, or on foot down a street. Everything on screen is either real catalogue data or labelled as an illustration.

Facts marked ✅ were checked against the live source on 2026-12-22, or on 2026-12-23 for everything below one metre. Facts marked ◻ come from general knowledge and need checking before we build on them.

## 1. What "real" means at each scale

Real data does not exist at every scale for every place. This table is the honest scope.

| Scale | Real | Not real, shown with an "illustration" label |
|---|---|---|
| Observable universe | Galaxy and quasar positions from sky surveys; the cosmic microwave background as the outer shell | Nothing. Survey gaps stay visibly empty |
| Other galaxies | Position, distance, brightness; photographs of nearby ones | Their individual stars and planets |
| Milky Way | Stars with measured distances, mostly in our part of the disc | The overall spiral shape, and the far side |
| Other star systems | Star properties, planet orbits and sizes | Planet surfaces |
| Solar System | Positions, sizes, surface maps | Some touched-up maps: gaps on Venus, and the colours of the giant planets |
| Moon and Mars | Orbital imagery and terrain | Nothing. No houses, obviously |
| Earth | Terrain, imagery, building footprints and heights | Building facades, unless Google 3D Tiles are used |
| Things around the house | Their sizes and what they are made of | The objects themselves, which we place there |
| Tissue and cells | Electron microscope scans of real cells, as stand-ins | Colours, and the joins between one scan and the next |
| Molecules and crystals | Measured position of every atom | How molecules are packed between the measured ones; all motion |
| Inside an atom | Nothing we can show honestly | The zoom stops at one atom, drawn as a ball by convention |

**Consequence:** the full zoom to a house works along one path: universe → Milky Way → Sun → Earth → house. You can roam anywhere, including to any other galaxy, but there is no real data to land on there.

**Below one metre there is a third label, "stand-in".** Nobody has scanned one leaf all the way from its surface to its atoms. Each step is real data, but from a different specimen: one plant's cell, another's chloroplast, a protein from a third. The info card says which.

## 2. Main decisions

| Decision | Choice | Why |
|---|---|---|
| Platform | Web, desktop browsers first | No install, shareable links to any location |
| Renderer | three.js `WebGLRenderer` with a reversed depth buffer | Mature, and precise from 1 m to the edge of the universe. WebGPU support in the 3D Tiles library is still an [open issue](https://github.com/NASA-AMMOS/3DTilesRendererJS/issues/1380) ✅ |
| Planet surfaces | Our own, in `packages/layers` (changed in Phase 1) | It drapes photos over roofs, joins several countries' photos and handles collisions. `3d-tiles-renderer` comes back if Google's tiles are added |
| Language and build | TypeScript and Vite. React for the overlay UI only | The render loop needs direct control, so no react-three-fiber |
| Data pipeline | Python: astropy, numpy, pyarrow, duckdb | Standard astronomy tools; Python 3.10 is already installed |
| Data hosting | Static files on any host with HTTP range requests | No backend to run |

**Rejected:** CesiumJS (excellent for Earth, but its scene is built around one globe) and Unreal or Unity (heavy install, no easy sharing). [Gaia Sky](https://gaiasky.space) and [OpenSpace](https://www.openspaceproject.com) are open-source desktop apps that already cover much of this. They are worth trying first as references, and Gaia Sky's star octree is the model for ours.

## 3. The hard problem: 37 orders of magnitude

The universe is about 10²⁷ m across, a front door is about 1 m and an atom is about 10⁻¹⁰ m. Even a 64-bit number cannot hold all three:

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
| Exoplanets | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu) | 6,488 planets around 4,877 stars ✅ | ◻ |
| Planet positions | `astronomy-engine` 2.1.19 | Computed in the browser ✅ | MIT ✅ |
| Mercury, Moon, Mars imagery | [NASA Trek](https://trek.nasa.gov/tiles/apidoc/trekAPI.html?body=moon) tiles | Load from a browser ✅ | None stated; NASA pictures are generally free of copyright ✅ |
| Other planets' imagery | [Solar System Scope](https://www.solarsystemscope.com/textures/) | 1.9 MB, comes with the app ✅ | CC BY 4.0 ✅ |
| Earth terrain | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Zoom 0–15, load from a browser ✅ | [Credits required](DATA_LICENSES.md) ✅ |
| Earth imagery | [Sentinel-2 cloudless 2016](https://cloudless.eox.at/documentation/license) | 10 m per pixel, load from a browser ✅ | CC BY 4.0; 2018 and later are non-commercial ✅ |
| Buildings | [Overture Maps](https://docs.overturemaps.org/guides/buildings/) release 2026-12-16 | Global, monthly ✅ | ODbL ✅ |

**How many stars are usable?** In a 500,000-row random sample of DR4, 12.8% had a distance signal at least five times its error ✅. That suggests roughly 257 million stars overall. At 12 bytes each that is about 3 GB of tiles. Version 1 ships the brightest 10 million, about 120 MB in total, streamed as needed.

### The house level

10 m imagery makes a house about one pixel, so satellite data alone is not enough.

| Option | Result | Catch |
|---|---|---|
| **A. Open data** (default) | Correct footprint, height and terrain, with plain walls | Needs sharper aerial photos per country to look good |
| **B. Google Photorealistic 3D Tiles** | Real textured houses | Returns [403 for projects under EEA terms](https://developers.google.com/maps/comms/eea/map-tiles) ✅; 1,000 free sessions a month, then [$6 per 1,000](https://developers.google.com/maps/billing-and-pricing/pricing) ✅; no offline caching ✅ |

A is built, in Phase 1. B moves to Phase 5, as an optional switch for people with an eligible key.

### Below one metre

| Layer | Source | Size and status | Licence |
|---|---|---|---|
| Crystals: salt, sand, iron | [Crystallography Open Database](https://www.crystallography.net/cod/) | Salt is entry 9003308 ✅. Sand (quartz), iron and silicon are in there too ✅; which entries to use ◻ | CC0 ✅ |
| Proteins, DNA | [Protein Data Bank](https://www.rcsb.org) | Every atom's position; loads straight into a browser ✅ | CC0 ✅ |
| Animal and human cells | [OpenOrganelle](https://openorganelle.janelia.org) | Whole-cell scans in small blocks, so we fetch only what is needed; loads straight into a browser ✅ | [CC BY 4.0](https://registry.opendata.aws/janelia-cosem/) ✅ |
| Plant cells | [EMPIAR](https://www.ebi.ac.uk/empiar/) 12659, tobacco leaf surface cell | 624 GB, so the pipeline has to shrink it ✅ | CC0 ✅ |
| Chloroplast | EMPIAR 11831, tobacco leaf | 544 MB ✅ | CC0 ✅ |
| Leaf surface and pores | Not found yet ◻ | ◻ | ◻ |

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
| Buildings | [3DBAG](https://3dbag.nl): 78,381, with measured walls and roof shapes. CC BY 4.0 ✅ | Overture: 31,331, with flat roofs. A third of the heights are estimated from floors or neighbours. ODbL ✅ | None until Phase 5 |
| Starts at | The Rembrandt House | The House of Signatories | Any `#latitude,longitude,metres` |

Two faults in the sources are corrected: 673 map tiles over the IJsselmeer lakes have no Dutch photos and show the satellite picture instead, and false needles in the worldwide heights, up to 4,000 m tall along some coasts, are removed.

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

`N` switches between day and night near the ground, and `C` shows or hides the constellations.

Known limits:
- About 3% of the stars down to magnitude 13.5 are missing, mostly hot ones fainter than magnitude 8, because Gaia's smaller bulk files leave them out.
- Dust between us and a star is not allowed for. Sizes are worked out from brightness and temperature: within 40% for nine stars checked, but further out for some red supergiants, such as Antares.
- Nothing moves: planets stay where they were when the page opened. Of all the moons, only ours is there.
- The Moon and Mars are smooth balls with a photo on them until Phase 5. Standing on them, one pixel of the photo is over 100 m wide.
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
- Frame rate: with the laptop otherwise idle, the full zoom passes its test, with a median of 17.6 ms a frame and 24 to 27 ms for the slowest twentieth. That is about 57 frames a second, just short of 60. It fails when other programs are busy, or once the laptop has slowed itself down: under load its processor was seen to drop to 13% of its normal speed within a minute. The browser tests then run out of time too, a few different ones each run, so give it a few minutes' rest and run those again. Galaxies make no measurable difference to the zoom.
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

### Phase 5: Breadth (pick as wanted)
All 257M stars · buildings worldwide · Moon and Mars terrain · exoplanet systems · time controls · sharper national aerial imagery · Google 3D Tiles for people with an eligible key · mobile.

### Phase 6: Below one metre (medium)
The zoom stops at 1 m today. This extends the engine to a single atom, with placeholder boxes and balls, for the same reason Phase 0 came first: if it isn't smooth, the rest has no point.

Phases 6 to 9 need only Phase 0B. They can come before real stars and galaxies if you prefer, using the placeholder garden until Phase 1 replaces it.

- [ ] Zoom from 10²⁷ m to 10⁻¹⁰ m and back in one gesture, on the same slider
- [ ] Nothing moves more than 0.5 px when the frame changes, at any of the new changes
- [ ] No jitter when one atom fills the screen
- [ ] Three objects stand around the house. Labels show which ones open up; double-click one, zoom in, come back out and walk to the next
- [ ] The readout switches to mm, µm and nm
- [ ] Every Phase 0 and 0B check still passes

### Phase 7: Salt, sand and iron (small)
Crystals come first because they are the easiest real matter: one measured pattern, repeated. A salt shaker on the garden table, a sandpit and an iron gate.
- [ ] Zoom from the table to one salt grain, then to single sodium and chlorine atoms
- [ ] Neighbouring sodium and chlorine atoms sit 0.282 nm apart, as measured
- [ ] 60 fps inside a grain of about 10¹⁸ atoms, because only those near the camera exist
- [ ] Click an atom to see its element and the source of its position

### Phase 8: A leaf, from tree to atom (large)
The first living thing, end to end, on the tree beside the house:
`tree → leaf → pore → cell → chloroplast → photosystem II → chlorophyll → magnesium atom`

Photosystem II is the protein complex that splits water using sunlight. Its structure is known for a garden pea (5XNL, 98,986 atoms ✅).
- [ ] The whole path in one gesture, with no loading screen
- [ ] Every step says whether it is real, a stand-in or an illustration
- [ ] Each step is the right size inside the one before: cell, chloroplast and protein are checked against published sizes
- [ ] Under 50 MB downloaded for the whole path
- [ ] **The whole trip works: universe to atom. This is version 2**

### Phase 9: More things to zoom into (pick as wanted)
Each is a separate small project that reuses Phases 6 to 8.

| Object | Path | Real data |
|---|---|---|
| **Drop of blood** on a plaster | Red cell → haemoglobin → iron atom | Haemoglobin 2DN1 ✅; red cell shape ◻ |
| **The same drop** | White cell → nucleus → DNA → carbon atom | T cell scan jrc_jurkat-1 ✅, DNA 1KX5 and 1BNA ✅ |
| **Rain barrel** | Drop → microbes → water molecules | Microbe scans ◻; the arrangement of the water is simulated |
| **Wooden fence** | Grain → cell wall → cellulose → carbon atom | ◻ |
| **Compost heap** | Soil crumb → bacterium → ribosome → atoms | ◻ |
| **Solar panel** | Cell → silicon crystal → silicon atom | Silicon crystal ✅; the panel is an illustration |
| **Window** | Glass → jumbled silicon and oxygen atoms | Simulated: glass has no repeating pattern to measure |

### Phase 10: Landmarks of Vilnius, Birštonas and Plungė (medium)
The most famous buildings and monuments get their true shape, in place of a flat-roofed block or nothing at all. This is a proposed list, so add or strike out as you like.

| Town | Landmark | In the app today |
|---|---|---|
| **Vilnius** | Gediminas' Tower, on its hill | Block |
| | Cathedral and its Bell Tower | Blocks; the bell tower's 57 m is real |
| | St Anne's Church, with the Bernardine church beside it | Block, height guessed |
| | Gate of Dawn | Block |
| | Church of St Peter and St Paul | Block |
| | Palace of the Grand Dukes | Block |
| | University and St John's Church | Block |
| | Three Crosses | Missing |
| | TV Tower | Missing |
| **Birštonas** | Observation tower above the Nemunas | Block; its 55 m is real |
| | St Anthony's Church | Block, height guessed |
| | Kurhaus | Block, height guessed |
| | Mineral water pavilion (Biuvetė) | Block, height guessed |
| | Vytautas Hill | Only the shape of the ground |
| **Plungė** | Oginski Palace | Block, height guessed |
| | Clock tower and orangery in the palace park | Block, height guessed |
| | Palace stables | Block, height guessed |
| | St John the Baptist's Church | Block, height guessed |

For each one, first look for an open 3D model or scan whose licence allows it ◻. Failing that, build a simple model from published measurements and photos, and label it as a model.
- [ ] Every landmark on the list is recognisable from the street and from the air
- [ ] Heights are within 5% of published ones, and each names its source
- [ ] Each has a short name label, and search finds it in Lithuanian and in English
- [ ] It replaces the block, with nothing sticking through, and you still cannot walk through its walls
- [ ] Every licence is in DATA_LICENSES.md, and the frame rate stays on target

## 7. Targets and tests

- **Performance:** 60 fps on a mid-range laptop GPU, under 20 MB before the first view, under 1.5 GB GPU memory, at most 5M points drawn.
- **Maths:** unit tests that convert positions through every frame and back; random roaming routes that check for jumps and for passing through the ground; reference positions generated with astropy.
- **Visuals:** Playwright screenshots at about 12 fixed camera positions, from 10²⁷ m to 10 m, plus about 8 more from 1 m to 10⁻¹⁰ m from Phase 6.
- **Data:** each pipeline run checks row counts and a list of well-known objects before it publishes tiles.

## 8. Risks

| Risk | Response |
|---|---|
| Visible jumps when frames change | Phase 0 exists to prove this first |
| Free roaming is disorienting in empty space | Labels for the nearest objects, a scale readout, and the Home key |
| Fast flight outruns the data being loaded | Keep coarse tiles for everywhere in memory; slow down near anything still loading |
| Gaia and Planck are non-commercial | Fine for a free project. Charging money would need ESA's agreement, or another source of stars and of the background |
| House level looks plain without Google | Amsterdam has sharp open photos and measured roofs; keep Google as an option |
| Redshift distances stretch galaxy clusters into streaks pointing at us | Use measured distances nearby; explain the effect in the UI further out |
| Stars shift slightly when approached, because tiles store rounded positions | Solved: a star's own frame is placed at its rounded position too, so nothing moves. Seen from the Sun, rounding moves no star by more than 0.083 arcminutes |
| Joins between microscope scans look fake, since each comes from a different specimen | Blend over a wide range of zoom, match sizes to published figures, and label them as stand-ins |
| Colour means nothing below about 0.5 µm, the size of a light wave | Keep the microscope's greys, add tints only to tell parts apart, and say so in the UI |
| Cell scans run to hundreds of GB | The pipeline cuts out one cell and stores it as small surface meshes plus blocks loaded on demand |
| Many public human cell scans are HeLa cells, taken from Henrietta Lacks without her consent | Use other cells by default |
| Third-party tile servers change or throttle | Provider interface, plus our own copy where the licence allows |

## 9. Your call

The defaults apply unless you say otherwise.

1. **Is your Google billing address in the EEA?** Default: assume yes, so open data leads.
2. **Will this ever make money?** Default: no, so Gaia DR4 is usable.
3. **Which city comes first for buildings?** Answered: Amsterdam as the main one, Vilnius as the second, then Birštonas and Plungė.
4. **Is a browser app right, rather than desktop or VR?** Default: yes.
5. **Should the zoom into objects (Phases 6 to 9) come before real Earth, stars and galaxies?** Default: no, the outward trip is finished first.
6. **Which object matters most to you?** Default: salt as the easy test, then the leaf.
