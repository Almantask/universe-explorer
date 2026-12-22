# Universe Explorer: build plan

A browser app that opens on the whole mapped universe and zooms, without a cut or loading screen, down to a single house on Earth. You can also leave that path at any point and roam freely: between galaxies, around planets, or on foot down a street. Everything on screen is either real catalogue data or labelled as an illustration.

Facts marked ✅ were checked against the live source on 2026-12-22. Facts marked ◻ come from general knowledge and need checking before we build on them.

## 1. What "real" means at each scale

Real data does not exist at every scale for every place. This table is the honest scope.

| Scale | Real | Not real, shown with an "illustration" label |
|---|---|---|
| Observable universe | Galaxy and quasar positions from sky surveys; the cosmic microwave background as the outer shell | Nothing. Survey gaps stay visibly empty |
| Other galaxies | Position, distance, brightness; photographs of nearby ones | Their individual stars and planets |
| Milky Way | Stars with measured distances, mostly in our part of the disc | The overall spiral shape, and the far side |
| Other star systems | Star properties, planet orbits and sizes | Planet surfaces |
| Solar System | Positions, sizes, surface maps | Nothing significant |
| Moon and Mars | Orbital imagery and terrain | Nothing. No houses, obviously |
| Earth | Terrain, imagery, building footprints and heights | Building facades, unless Google 3D Tiles are used |

**Consequence:** the full zoom to a house works along one path: universe → Milky Way → Sun → Earth → house. You can roam anywhere, including to any other galaxy, but there is no real data to land on there.

## 2. Main decisions

| Decision | Choice | Why |
|---|---|---|
| Platform | Web, desktop browsers first | No install, shareable links to any location |
| Renderer | three.js `WebGLRenderer` with a reversed depth buffer | `3d-tiles-renderer` supports reversed depth ✅, but its WebGPU support is still an [open issue](https://github.com/NASA-AMMOS/3DTilesRendererJS/issues/1380) ✅ |
| Planet surfaces | `3d-tiles-renderer` 0.5.5 (Apache-2.0) ✅ | Has terrain, draped imagery, Google and Cesium plugins ✅ |
| Language and build | TypeScript and Vite. React for the overlay UI only | The render loop needs direct control, so no react-three-fiber |
| Data pipeline | Python: astropy, numpy, pyarrow, duckdb | Standard astronomy tools; Python 3.10 is already installed |
| Data hosting | Static files on any host with HTTP range requests | No backend to run |

**Rejected:** CesiumJS (excellent for Earth, but its scene is built around one globe) and Unreal or Unity (heavy install, no easy sharing). [Gaia Sky](https://gaiasky.space) and [OpenSpace](https://www.openspaceproject.com) are open-source desktop apps that already cover much of this. They are worth trying first as references, and Gaia Sky's star octree is the model for ours.

## 3. The hard problem: 27 orders of magnitude

The universe is about 10²⁷ m across and a front door is about 1 m. Even a 64-bit number cannot hold both:

| Position measured from the centre, at | Smallest 64-bit step | Smallest 32-bit (GPU) step |
|---|---|---|
| Edge of the observable universe | 69 million km | useless |
| Edge of the Milky Way | 66 km | useless |
| Neptune's orbit | 1 mm | 524 km |
| Earth's surface | 1 nm | 0.5 m |

Five techniques solve it together:

1. **Nested reference frames.** Each has its own origin, units and 64-bit coordinates.
   `Universe (Mpc) → Milky Way (pc) → Star system (AU) → Planet (m) → Local ground (m)`
   The camera always belongs to exactly one frame. Crossing a boundary re-expresses the same view in the next frame, with different enter and exit distances so it never flickers between two.
2. **Camera-relative rendering.** Subtract the camera position on the CPU in 64-bit, then send only small offsets to the GPU. Each data tile stores a 64-bit centre plus small local offsets.
3. **Layered drawing.** Draw one layer for each frame the camera is inside, farthest first, and clear depth between them. That is one layer in deep space and four on Earth, where stars, planets and ground are all in view. Ground and planet share a layer so that hills and buildings can hide each other.
4. **Logarithmic zoom.** One scroll step changes distance by a fixed percentage. Fly-to routes go up to the shared parent frame, across, then down.
5. **Frames on demand.** Roaming means any star, planet or patch of ground can be the place you are standing, so frames cannot be a fixed list. One is created around whatever you approach and dropped when you leave. A planet needs only one, because 64-bit metres measured from its centre are accurate to a nanometre anywhere on the surface.

Brightness needs the same care: exposure adapts automatically with scale, or the view is either black or white almost everywhere.

## 4. Data sources

| Layer | Source | Size and status | Licence |
|---|---|---|---|
| Distant galaxies, quasars | [DESI DR1](https://data.desi.lbl.gov/doc/releases/dr1/) clustering catalogues v1.5 | 11.3M rows, 1.26 GB; avoids the 22 GB full catalogue ✅ | CC BY 4.0 ✅ |
| Nearby galaxies | [Cosmicflows-4](https://cdsarc.cds.unistra.fr/viz-bin/cat/J/ApJ/944/94) | 55,877 measured distances, 2.4 MB ✅ | ◻ |
| Background shell | Planck microwave background map | ◻ | ◻ |
| Stars | [Gaia DR4](https://www.cosmos.esa.int/web/gaia/dr4), released this month | 2.0B stars, 586 GB; query only the columns we need ✅ | **CC BY-NC 3.0 IGO** ✅ |
| Brightest stars | Hipparcos, because Gaia is incomplete for the very brightest | about 118,000 ◻ | ◻ |
| Exoplanets | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu) | 6,488 planets around 4,877 stars ✅ | ◻ |
| Planet positions | `astronomy-engine` 2.1.19 | Computed in the browser ✅ | MIT ✅ |
| Moon, Mars imagery | [NASA Trek](https://trek.nasa.gov/tiles/apidoc/trekAPI.html?body=moon) tiles | Load from a browser ✅ | ◻ |
| Earth terrain | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Zoom 0–15, load from a browser ✅ | Attribution required ◻ |
| Earth imagery | [Sentinel-2 cloudless 2016](https://cloudless.eox.at/documentation/license) | 10 m per pixel, load from a browser ✅ | CC BY 4.0; 2018 and later are non-commercial ✅ |
| Buildings | [Overture Maps](https://docs.overturemaps.org/guides/buildings/) release 2026-12-16 | Global, monthly ✅ | ODbL ✅ |

**How many stars are usable?** In a 500,000-row random sample of DR4, 12.8% had a distance signal at least five times its error ✅. That suggests roughly 257 million stars overall. At 12 bytes each that is about 3 GB of tiles. Version 1 ships the brightest 10 million, about 120 MB in total, streamed as needed.

### The house level

10 m imagery makes a house about one pixel, so satellite data alone is not enough.

| Option | Result | Catch |
|---|---|---|
| **A. Open data** (default) | Correct footprint, height and terrain, with plain walls | Needs sharper aerial photos per country to look good |
| **B. Google Photorealistic 3D Tiles** | Real textured houses | Returns [403 for projects under EEA terms](https://developers.google.com/maps/comms/eea/map-tiles) ✅; 1,000 free sessions a month, then [$6 per 1,000](https://developers.google.com/maps/billing-and-pricing/pricing) ✅; no offline caching ✅ |

Build A so the app works for everyone, behind a `SurfaceProvider` interface, and add B as an optional switch for people with an eligible key.

## 5. Structure

```
apps/web/            Vite app: HUD, search, info cards
packages/engine/     frames, camera, layered renderer, exposure (no UI, no React)
packages/layers/     galaxies, milky-way, stars, solar-system, planet-surface
packages/formats/    tile format reader, shared types
pipeline/            Python: fetch → clean → convert → tile → validate
data/                git-ignored; downloads and generated tiles
DATA_LICENSES.md     per-source licence and credit text
```

**Point tiles** (stars and galaxies share one format): an octree where each node holds its brightest objects and children add fainter ones. Each point is 12 bytes: position within the node, brightness, colour. Object IDs live in separate files, loaded only when something is clicked.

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

### Phase 1: Earth to house (medium)
Terrain, imagery and Overture buildings for one city, plus the optional Google provider.
- [ ] Go from the full globe to 50 m above a chosen house, by coordinates in the URL
- [ ] Buildings sit on the terrain, neither floating nor buried
- [ ] Walk the city's streets without passing through buildings
- [ ] Roam the rest of Earth over real terrain and imagery. Buildings exist only in the chosen city until Phase 5
- [ ] Works with no API keys

### Phase 2: Solar System and stars (large)
Planets, Moon and the first 10 million stars, with the tile pipeline.
- [ ] From Earth, constellations match the real sky to within 1 arcminute
- [ ] Known distances check out, such as Sirius at 2.64 pc
- [ ] Zooming out from Earth passes the planets, then the stars, with no gap
- [ ] Fly to any planet, or to any star in the catalogue, and look around from there

### Phase 3: Galaxies and the opening view (large)
DESI, Cosmicflows-4, the Milky Way model and the microwave background.
- [ ] Opening view shows the real cosmic web within 3 seconds on broadband
- [ ] Andromeda sits at about 0.78 Mpc, in the right direction
- [ ] Fly to any mapped galaxy and look back at our own
- [ ] **The whole trip works: universe to house. This is version 1**

### Phase 4: Explorer features (medium)
Search, fly-to, click for details, shareable links, scale bar, real/illustration labels, credits.
- [ ] Every object on screen can name its source
- [ ] A shared link reopens the same view

### Phase 5: Breadth (pick as wanted)
All 257M stars · buildings worldwide · Moon and Mars terrain · exoplanet systems · time controls · sharper national aerial imagery · mobile.

## 7. Targets and tests

- **Performance:** 60 fps on a mid-range laptop GPU, under 20 MB before the first view, under 1.5 GB GPU memory, at most 5M points drawn.
- **Maths:** unit tests that convert positions through every frame and back; random roaming routes that check for jumps and for passing through the ground; reference positions generated with astropy.
- **Visuals:** Playwright screenshots at about 12 fixed camera positions, from 10²⁷ m to 10 m.
- **Data:** each pipeline run checks row counts and a list of well-known objects before it publishes tiles.

## 8. Risks

| Risk | Response |
|---|---|
| Visible jumps when frames change | Phase 0 exists to prove this first |
| Free roaming is disorienting in empty space | Labels for the nearest objects, a scale readout, and the Home key |
| Fast flight outruns the data being loaded | Keep coarse tiles for everywhere in memory; slow down near anything still loading |
| Gaia is non-commercial | Fine for a free project. Charging money would need ESA's agreement or another star source |
| House level looks plain without Google | Start with a city that has open aerial photos; keep Google as an option |
| Redshift distances stretch galaxy clusters into streaks pointing at us | Use measured distances nearby; explain the effect in the UI further out |
| Stars shift slightly when approached, because tiles store rounded positions | Switch to the exact catalogue position for the selected star |
| Third-party tile servers change or throttle | Provider interface, plus our own copy where the licence allows |

## 9. Your call

The defaults apply unless you say otherwise.

1. **Is your Google billing address in the EEA?** Default: assume yes, so open data leads.
2. **Will this ever make money?** Default: no, so Gaia DR4 is usable.
3. **Which city comes first for buildings?** Default: whichever you name at the start of Phase 1.
4. **Is a browser app right, rather than desktop or VR?** Default: yes.
