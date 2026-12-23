"""Turns Planck's map of the microwave background into a picture for the app.

The picture covers the whole sky: right ascension 0 to 360 degrees from left to right,
declination 90 to -90 from top to bottom. Its greys stand for temperatures from -400 to
+400 millionths of a degree around the average.
"""
import sys

import numpy as np
from astropy.cosmology import Planck18
from astropy.io import fits
from PIL import Image

from galaxies import PUBLIC, SOURCE, towards
from stars import TO_GALACTIC, native

WIDTH, HEIGHT = 2048, 1024
# Samples along each side of a pixel.
FINE = 3
# Side of each of the map's twelve faces, after averaging neighbours: 3.4 arcminutes a pixel.
SIDE = 1024
RANGE = 400e-6
# Light has travelled freely since the universe became clear, at this redshift. Planck 2018.
CLEAR = 1089.8


def pixel_of(side, direction):
    """Number of the HEALPix pixel in each direction, in the nested order. Górski et al. 2005."""
    z = direction[..., 2]
    turn = np.mod(np.arctan2(direction[..., 1], direction[..., 0]), 2 * np.pi) / (np.pi / 2)
    steep = np.abs(z)

    # Around the equator.
    a, b = side * (0.5 + turn), side * z * 0.75
    down, up = np.floor(a - b).astype(np.int64), np.floor(a + b).astype(np.int64)
    first, second = down // side, up // side
    face = np.where(first == second, (first & 3) + 4, np.where(first < second, first & 3, (second & 3) + 8))
    x, y = up & (side - 1), side - 1 - (down & (side - 1))

    # Around the poles.
    quarter = np.minimum(turn.astype(np.int64), 3)
    part = turn - quarter
    reach = side * np.sqrt(3 * (1 - steep))
    j = np.minimum((part * reach).astype(np.int64), side - 1)
    k = np.minimum(((1 - part) * reach).astype(np.int64), side - 1)
    north = z > 0
    polar = steep > 2 / 3
    face = np.where(polar, np.where(north, quarter, quarter + 8), face)
    x = np.where(polar, np.where(north, side - k - 1, j), x)
    y = np.where(polar, np.where(north, side - j - 1, k), y)

    inside = np.zeros_like(face)
    for bit in range(side.bit_length() - 1):
        inside |= (x >> bit & 1) << 2 * bit | (y >> bit & 1) << 2 * bit + 1
    return face * side**2 + inside


def main():
    with fits.open(SOURCE / "planck-smica.fits") as file:
        header = file[1].header
        assert header["ORDERING"].strip() == "NESTED" and header["COORDSYS"].strip() == "GALACTIC"
        # The version in which the brightest strip of the Milky Way is filled in. It is in millionths of a
        # degree, though the file says degrees: only then does it agree with the version that is not filled in.
        sky = native(file[1].data["I_STOKES_INP"]) * 1e-6
    # In the nested order, neighbours follow each other.
    sky = sky.reshape(12 * SIDE**2, -1).mean(axis=1, dtype=np.float64)

    # A large cold patch that Planck and WMAP both see, at galactic longitude 209 and latitude -57.
    spot = towards(209, -57)
    around = spot + np.random.default_rng(1).normal(0, np.radians(2), (4000, 3))
    cold = sky[pixel_of(SIDE, around / np.linalg.norm(around, axis=1, keepdims=True))].mean() * 1e6
    print(f"Average {sky.mean() * 1e6:.1f}, spread {sky.std() * 1e6:.0f}, Cold Spot {cold:.0f} millionths of a degree")
    if not (cold < -40 and 80 < sky.std() * 1e6 < 130):
        sys.exit("This does not look like the microwave background, nothing written")

    picture = np.zeros((HEIGHT, WIDTH))
    for i in range(FINE):
        for j in range(FINE):
            ra = (np.arange(WIDTH) + (i + 0.5) / FINE) / WIDTH * 360
            dec = 90 - (np.arange(HEIGHT) + (j + 0.5) / FINE) / HEIGHT * 180
            direction = towards(*np.meshgrid(ra, dec)) @ TO_GALACTIC.T
            picture += sky[pixel_of(SIDE, direction)]
    grey = np.clip(picture / FINE**2 / RANGE * 127.5 + 127.5, 0, 255).round().astype(np.uint8)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    path = PUBLIC / "background.jpg"
    Image.fromarray(grey, "L").save(path, quality=80, optimize=True)
    print(f"{path.name}: {path.stat().st_size / 1e3:.0f} kB. It belongs {Planck18.comoving_distance(CLEAR).value:,.0f} megaparsecs away")


if __name__ == "__main__":
    main()
