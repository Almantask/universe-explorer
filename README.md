# universe-explorer

Zoom from the whole observable universe down to a front door, in the browser, without a cut.

**Status: Phase 4.** Everything along the way is real: eleven million galaxies and quasars, ten million stars, the planets and the Moon, each where it has been measured to be, and Earth with its terrain and imagery, and buildings in Amsterdam, Vilnius, Birštonas and Plungė. Two things are illustrations, and say so: the Milky Way beyond the stars around us, and the stars inside other galaxies. See [PLAN.md](PLAN.md).

## Run it

Needs Node 20.19+ or 22.12+.

```sh
npm install
npm run dev        # http://localhost:5180
```

| Control | Does |
|---|---|
| `/` or the search box | Find anything and fly to it |
| Scroll, pinch or the slider | Zoom |
| Drag | Turn around the focus, or look around while flying |
| `W` `A` `S` `D` | Fly, at a speed that suits the surroundings |
| `Q` / `E` | Down / up. Touch the ground to walk, press `E` to take off |
| `Shift` | Go faster |
| Click | Ask what something is, how much of it is real and who measured it |
| Double-click | Focus on a planet, star, galaxy, building or spot on the ground |
| `I` | Ask about the focus. Its name in the panel does the same |
| `L` or *Copy link* | Copy a link to exactly this view |
| `Esc` | Close the card about something, or else let go of the focus |
| `H` | Return to the starting view |
| `N` | Near the ground, switch between day and night. Night shows the real sky |
| `C` | Show or hide the constellations |

With the view focused, `+` and `-` also zoom and the arrow keys turn.

### Search

Type the name of a planet, star, constellation, galaxy or town, or coordinates such as `54.6, 24.03`. Stars also go by their other names and numbers: `Alpha Centauri`, `61 Cygni`, `HD 10700`, `HIP 8102` or `Gaia DR4 5853498713190525696`. So do galaxies: `Andromeda`, `M31` or `NGC 224`. There are ten great clusters and groups too, such as the `Virgo Cluster`. The arrow keys move through the list, `Enter` goes there and `Esc` closes it. A constellation is shown behind Earth, as it looks from here. Nothing you type leaves the browser.

### What is real

The badge at the top right says whether the current view is real, partly drawn in or an illustration, and names whoever supplied the data in it. Click anything for a card with the same about that one thing. *All credits* lists every source and its licence.

The bar above the panel shows a round length. The view has depth, so the bar is right at one distance only: that of the focus, or while roaming that of the nearest thing.

### Share a view

*Copy link* gives an address that reopens the same view: the same thing from the same angle and distance, at the same moment, with the same settings. It also works while flying or walking. Links name stars by their catalogue number and galaxies by their place, so they should survive an update of the data. A link holds the exact spot you look at, so think before sharing a view of your own home.

### Go anywhere on Earth

Put a place at the end of the address. No API keys are needed, but the map pictures come from the internet.

| Address | Goes to |
|---|---|
| `#amsterdam` | The Rembrandt House. This is also the default |
| `#vilnius` | The House of Signatories |
| `#birstonas` | St Anthony's Church |
| `#plunge` | The Oginski Palace |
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

The building and terrain files are already in `apps/web/public/cities/` (32 MB). You need this only to change the cities or update their data. It needs Python 3.10+ and downloads about 200 MB into `data/`.

```sh
python -m venv pipeline/.venv
pipeline/.venv/Scripts/python -m pip install -r pipeline/requirements.txt   # bin/python on Mac and Linux
```

Then run `amsterdam.py`, `lithuania.py`, `terrain.py` and `index.py` from `pipeline/`, in that order, with the same Python.

## Rebuild the star and planet data

The files are already in `apps/web/public/stars/` (198 MB, of which a visit to the night sky loads about 12) and `apps/web/public/planets/` (2 MB). To rebuild them, use the same Python and run these from `pipeline/`:

| Script | Does | Takes |
|---|---|---|
| `stars_fetch.py` | Reads about 5 GB from ESA and keeps 630 MB in `data/stars/` | Depends on your connection |
| `stars.py` | Turns that into tiles, after checking 21 known distances. Stop the development server first | About 3 minutes |
| `search.py` | Prepares the towns and star names for the search box, in `apps/web/public/search/` (2 MB). Run it after `stars.py` | Under a minute |
| `planets.py` | Downloads the planet maps | Seconds |
| `reference.py` | Works out with astropy where 183 stars, the Sun, Moon and planets stand in the sky, for the tests to compare with | Seconds |

## Rebuild the galaxy data

The files are already in `apps/web/public/galaxies/` (137 MB, of which the opening view loads about 8). To rebuild them, use the same Python and run these from `pipeline/`, after `stars_fetch.py`, whose list of constellations they need:

| Script | Does | Takes |
|---|---|---|
| `galaxies_fetch.py` | Downloads 1.6 GB from DESI, VizieR, OpenNGC and the Planck archive into `data/galaxies/` | Depends on your connection |
| `galaxies.py` | Turns the galaxies into tiles, after checking 12 known distances. Stop the development server first | About 80 seconds |
| `background.py` | Turns Planck's map of the oldest light into one picture | Under a minute |

## Deploy

Every push to `main` is type checked, unit tested, built and published to <https://almantask.github.io/universe-explorer/> by [pages.yml](.github/workflows/pages.yml). Pull requests get the same checks without publishing. The browser tests run only on your own machine, because GitHub's runners have no graphics card.

This needs one setting, once: **Settings → Pages → Source → GitHub Actions**.

## Layout

| Folder | Contents |
|---|---|
| `packages/engine/` | Nested frames, orbiting, flying, walking, layered renderer. No interface code |
| `packages/layers/` | Real things. Earth: map tiles, terrain, photos, buildings, collisions, sky. Space: planet positions and maps, star tiles, galaxy tiles, the microwave background |
| `apps/web/` | The page, controls, data sources, and the scene with its illustrated galaxies |
| `pipeline/` | Python scripts that turn open city, star and galaxy data into the files the app loads |

## Data

Credits and terms for every source are in [DATA_LICENSES.md](DATA_LICENSES.md).
