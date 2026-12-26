"""Takes the algae and bacteria out of the picture of the rain water, so that the page can let them swim.

Usage: python pipeline/swimmers.py

Run it once, right after `garden.py barrel`. In apps/web/public/things/barrel-1.webp it leaves only the alga in the middle,
which the pictures further in are of, with the water around it. The others go to swimmers.webp: a row of squares of SIDE pixels, each with
one alga that lies along the row, without the water. What the wall of the pit had cut open is left out, and so are the bacteria,
which are easier to draw anew.
"""

import numpy as np
from PIL import Image
from scipy import ndimage

from common import ROOT

THINGS = ROOT / "apps/web/public/things"
SIDE = 160
WATER = np.array([38, 62, 58.0])


def main():
    path = THINGS / "barrel-1.webp"
    image = np.asarray(Image.open(path).convert("RGB")).astype(float)
    water = np.median(image.reshape(-1, 3), axis=0)
    print("water", water, "expected", WATER)
    away = np.abs(image - water).max(-1)
    bodies, count = ndimage.label(ndimage.binary_dilation(away > 7, iterations=3))
    middle = np.array(image.shape[:2]) / 2
    # The one that stays is the nearest to the middle, among those as large as an alga.
    sizes = ndimage.sum_labels(np.ones(bodies.shape), bodies, range(1, count + 1))
    centres = np.array(ndimage.center_of_mass(np.ones(bodies.shape), bodies, range(1, count + 1)))
    large = np.flatnonzero(sizes > 1500)
    stays = large[np.argmin(np.linalg.norm(centres[large] - middle, axis=1))] + 1
    tiles = []
    for body in large + 1:
        rows, columns = np.nonzero(bodies == body)
        borders = min(rows.min(), columns.min(), image.shape[0] - 1 - rows.max(), image.shape[1] - 1 - columns.max())
        if body == stays or borders <= 2:
            continue
        mask = ndimage.binary_fill_holes(ndimage.binary_opening((away > 7) & (bodies == body), iterations=2))
        area = image[mask]
        # Where it was cut open, the light falls on a flat face, much brighter than anything else.
        cut = (area[:, 1] > 150).mean()
        y, x = np.nonzero(mask)
        spread = np.cov(np.stack([x, y]))
        values, ways = np.linalg.eigh(spread)
        turn = np.degrees(np.arctan2(ways[1, 1], ways[0, 1]))
        print(f"body of {mask.sum()} pixels at {x.mean():.0f}, {y.mean():.0f}: {100 * cut:.0f}% cut, {np.sqrt(values[1] / values[0]):.2f} times as long as wide")
        if cut > 0.02 or mask.sum() > 9000:
            continue
        soft = np.clip(ndimage.gaussian_filter(mask.astype(float), 1.0) * 2 - 1, 0, 1)
        # Its colour goes on a little beyond its edge, so that no water shines through there.
        nearest = ndimage.distance_transform_edt(~ndimage.binary_erosion(mask, iterations=2), return_distances=False, return_indices=True)
        color = image[nearest[0], nearest[1]]
        layers = np.dstack([color, 255 * soft])
        angle = np.radians(turn)
        rows, columns = np.indices((SIDE, SIDE)) - (SIDE - 1) / 2
        at = [y.mean() + np.sin(angle) * columns + np.cos(angle) * rows, x.mean() + np.cos(angle) * columns - np.sin(angle) * rows]
        tiles.append(np.dstack([ndimage.map_coordinates(layers[..., n], at, order=1, mode="nearest" if n < 3 else "constant") for n in range(4)]))
    clean = np.where((bodies == stays)[..., None], image, water)
    Image.fromarray(clean.round().astype(np.uint8)).save(path, quality=88, method=6)
    row = Image.fromarray(np.concatenate(tiles, axis=1).round().astype(np.uint8), "RGBA")
    row.save(THINGS / "swimmers.webp", quality=88, method=6)
    print(f"{len(tiles)} algae in swimmers.webp, {(THINGS / 'swimmers.webp').stat().st_size / 1000:.0f} kB; barrel-1.webp {path.stat().st_size / 1000:.0f} kB")


if __name__ == "__main__":
    main()
