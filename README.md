# universe-explorer

Zoom from the whole observable universe down to a front door, in the browser, without a cut.

**Status: Phase 0B.** You can zoom from end to end and roam freely, among placeholder objects. Distances and frame sizes are real, but the galaxies, stars, planet surfaces and house are invented. Real data starts in Phase 1. See [PLAN.md](PLAN.md).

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
| Double-click | Focus on a planet, star, galaxy or a spot on the ground |
| `Esc` | Let go of the focus |
| `H` | Return to the starting view |

With the view focused, `+` and `-` also zoom and the arrow keys turn.

## Check it

```sh
npm run typecheck
npm test           # maths: frames, zoom, precision, roaming
npm run test:e2e   # real rendering, in your installed Edge
```

Set `BROWSER_CHANNEL=chrome` to use Chrome for the browser tests. They save a screenshot at each scale in `apps/web/test-results/stations/`.

## Deploy

Every push to `main` is type checked, unit tested, built and published to <https://almantask.github.io/universe-explorer/> by [pages.yml](.github/workflows/pages.yml). Pull requests get the same checks without publishing. The browser tests run only on your own machine, because GitHub's runners have no graphics card.

This needs one setting, once: **Settings → Pages → Source → GitHub Actions**.

## Layout

| Folder | Contents |
|---|---|
| `packages/engine/` | Nested frames, orbiting, flying, walking, layered renderer. No interface code |
| `apps/web/` | The page, controls and placeholder scene |
