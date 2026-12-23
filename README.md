# universe-explorer

Zoom from the whole observable universe down to a front door, in the browser, without a cut.

**Status: Phase 2.** Earth is real: terrain and imagery everywhere, and buildings in Amsterdam and Vilnius. So are the planets, the Moon and ten million stars, each where it really is. The spiral shape of the Milky Way and all other galaxies are still placeholders. See [PLAN.md](PLAN.md).

## Run it

Needs Node 20.19+ or 22.12+.

```sh
npm install
npm run dev        # http://localhost:5180
```

| Control | Does |
|---|---|
| Scroll, pinch or the slider | Zoom |
| Drag | Turn around the focus, or look around while flying |
| `W` `A` `S` `D` | Fly, at a speed that suits the surroundings |
| `Q` / `E` | Down / up. Touch the ground to walk, press `E` to take off |
| `Shift` | Go faster |
| Double-click | Focus on a planet, star, galaxy, building or spot on the ground |
| `Esc` | Let go of the focus |
| `H` | Return to the starting view |
| `N` | Near the ground, switch between day and night. Night shows the real sky |
| `C` | Show or hide the constellations |

With the view focused, `+` and `-` also zoom and the arrow keys turn.

### Go anywhere on Earth

Put a place at the end of the address. No API keys are needed, but the map pictures come from the internet.

| Address | Goes to |
|---|---|
| `#amsterdam` | The Rembrandt House. This is also the default |
| `#vilnius` | The House of Signatories |
| `#27.9881,86.925,9000` | Latitude, longitude and, if you like, a distance in metres: here, 9 km from the top of Everest |

### Pick a moment

The Sun, Moon and planets stand where they are when you open the page. To see another moment, put it before the place. `?time=2027-08-02T08:50Z#36.72,-4.42,30` is Málaga during the total solar eclipse of 2027: press `N` and look east. Any time from 1700 to 2200 works. The stars are shown as they are in 2027 and always stay put.

## Check it

```sh
npm run typecheck
npm test           # maths: frames, zoom, precision, roaming, the real sky, and walking among the real buildings
npm run test:e2e   # real rendering, in your installed Edge
```

Set `BROWSER_CHANNEL=chrome` to use Chrome for the browser tests. They answer all requests for map pictures themselves, so they need no network. They save a screenshot at each scale in `apps/web/test-results/stations/`.

## Rebuild the city data

The building and terrain files are already in `apps/web/public/cities/` (31 MB). You need this only to change the cities or update their data. It needs Python 3.10+ and downloads about 200 MB into `data/`.

```sh
python -m venv pipeline/.venv
pipeline/.venv/Scripts/python -m pip install -r pipeline/requirements.txt   # bin/python on Mac and Linux
```

Then run `amsterdam.py`, `vilnius.py`, `terrain.py` and `index.py` from `pipeline/`, in that order, with the same Python.

## Rebuild the star and planet data

The files are already in `apps/web/public/stars/` (198 MB, of which a visit to the night sky loads about 12) and `apps/web/public/planets/` (2 MB). To rebuild them, use the same Python and run these from `pipeline/`:

| Script | Does | Takes |
|---|---|---|
| `stars_fetch.py` | Reads about 5 GB from ESA and keeps 630 MB in `data/stars/` | Depends on your connection |
| `stars.py` | Turns that into tiles, after checking 21 known distances. Stop the development server first | About 3 minutes |
| `planets.py` | Downloads the planet maps | Seconds |
| `reference.py` | Works out with astropy where 183 stars, the Sun, Moon and planets stand in the sky, for the tests to compare with | Seconds |

## Deploy

Every push to `main` is type checked, unit tested, built and published to <https://almantask.github.io/universe-explorer/> by [pages.yml](.github/workflows/pages.yml). Pull requests get the same checks without publishing. The browser tests run only on your own machine, because GitHub's runners have no graphics card.

This needs one setting, once: **Settings → Pages → Source → GitHub Actions**.

## Layout

| Folder | Contents |
|---|---|
| `packages/engine/` | Nested frames, orbiting, flying, walking, layered renderer. No interface code |
| `packages/layers/` | Real things. Earth: map tiles, terrain, photos, buildings, collisions, sky. Space: planet positions and maps, star tiles |
| `apps/web/` | The page, controls, data sources and placeholder scene |
| `pipeline/` | Python scripts that turn open city and star data into the files the app loads |

## Data

Credits and terms for every source are in [DATA_LICENSES.md](DATA_LICENSES.md).
