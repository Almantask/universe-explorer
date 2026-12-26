"""Takes the algae and bacteria out of the picture of the rain water, so that the page can let others swim there.

Usage: python pipeline/swimmers.py

Run it once, right after `things.py barrel`. In apps/web/public/things/barrel-1.webp it leaves only the alga in the middle,
which the pictures further in are of, with the water around it.
"""

import numpy as np
from PIL import Image
from scipy import ndimage

from common import ROOT

PICTURE = ROOT / "apps/web/public/things/barrel-1.webp"


def main():
    image = np.asarray(Image.open(PICTURE).convert("RGB")).astype(float)
    water = np.median(image.reshape(-1, 3), axis=0)
    away = np.abs(image - water).max(-1)
    bodies, count = ndimage.label(ndimage.binary_dilation(away > 7, iterations=3))
    middle = np.array(image.shape[:2]) / 2
    # The one that stays is the nearest to the middle, among those as large as an alga.
    sizes = ndimage.sum_labels(np.ones(bodies.shape), bodies, range(1, count + 1))
    centres = np.array(ndimage.center_of_mass(np.ones(bodies.shape), bodies, range(1, count + 1)))
    large = np.flatnonzero(sizes > 1500)
    stays = large[np.argmin(np.linalg.norm(centres[large] - middle, axis=1))] + 1
    clean = np.where((bodies == stays)[..., None], image, water)
    Image.fromarray(clean.round().astype(np.uint8)).save(PICTURE, quality=88, method=6)
    print(f"barrel-1.webp {PICTURE.stat().st_size / 1000:.0f} kB")


if __name__ == "__main__":
    main()
