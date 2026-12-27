"""Makes a small map of the dust between the stars, which dims and reddens what lies behind it.

Edenhofer et al. 2024 worked out where the dust is, up to 1,250 parsecs from the Sun, from the light of
54 million stars. The app needs only how much of it lies between the Sun and each star. The result,
stars/dust.bin, is zipped and has a byte for each of
  24 distances, from the first to the last one there, each the same share farther than the last,
  256 bands of the sky, from the south pole of the galaxy to the north pole, all with the same area,
  512 places in each band, from the middle of the galaxy on:
how much dust there is between the last distance and this one, in steps of 0.02 magnitudes.
"""
import gzip
import urllib.request

import astropy.units as u
import numpy as np
from astropy_healpix import HEALPix

from common import DATA
from stars import PUBLIC

URL = "https://zenodo.org/api/records/10658339/files/mean_and_std_healpix.fits/content"
FOLDER = DATA / "dust"
# The file has 3.2 GB. Its second half says how certain the first is, which is not needed.
PARTS = {"mean.fits": (0, 1623202559), "rest.fits": (3246402240, "")}
PIXELS, SHELLS = 786432, 516
# Magnitudes of visible light for each of their units, as they say.
VISIBLE = 2.8
AROUND, BANDS, DISTANCES = 512, 256, 24
STEP = 0.02


def fetch(name):
    path = FOLDER / name
    if path.exists():
        return path
    FOLDER.mkdir(parents=True, exist_ok=True)
    first, last = PARTS[name]
    request = urllib.request.Request(URL, headers={"Range": f"bytes={first}-{last}", "User-Agent": "map-data-pipeline/1.0"})
    partial = path.with_name(name + ".part")
    with urllib.request.urlopen(request, timeout=60) as response, open(partial, "wb") as file:
        if response.status != 206:
            raise RuntimeError(f"{URL}: {response.status} instead of a part")
        while block := response.read(1 << 22):
            file.write(block)
    partial.replace(path)
    return path


def tables():
    """Where the shells begin and end, and how much dust there is within the first."""
    content = fetch("rest.fits").read_bytes()

    def values(start, count):
        end = start
        while True:
            block = content[end : end + 2880]
            end += 2880
            if any(block[i : i + 80].strip() == b"END" for i in range(0, 2880, 80)):
                return np.frombuffer(content, ">f4", count, end).astype(float)

    return values(5760, SHELLS + 1), values(11520, PIXELS)


def main():
    edges, inside = tables()
    density = np.memmap(fetch("mean.fits"), ">f4", "r", 5760, (SHELLS, PIXELS))
    sky = HEALPix(256, order="nested")
    longitude, latitude = sky.healpix_to_lonlat(np.arange(PIXELS))
    band = np.minimum(BANDS - 1, (np.sin(latitude.value) + 1) / 2 * BANDS).astype(int)
    cell = band * AROUND + np.minimum(AROUND - 1, longitude.value % (2 * np.pi) / (2 * np.pi) * AROUND).astype(int)
    count = np.bincount(cell, minlength=BANDS * AROUND)
    # Near the poles a few cells have no pixel in their middle.
    empty = np.nonzero(count == 0)[0]
    around, up = (empty % AROUND + 0.5) / AROUND * 360 * u.deg, np.arcsin((empty // AROUND + 0.5) / BANDS * 2 - 1) * u.rad
    nearest = sky.lonlat_to_healpix(around, up)

    def averaged(row):
        out = np.bincount(cell, row, BANDS * AROUND) / np.maximum(count, 1)
        out[empty] = row[nearest]
        return out

    total = VISIBLE * averaged(inside)
    behind = [total]
    for shell, thickness in enumerate(np.diff(edges)):
        total = total + VISIBLE * thickness * averaged(density[shell].astype(float))
        behind.append(total)
    distances = np.geomspace(edges[0], edges[-1], DISTANCES)
    chosen = np.abs(edges[:, None] - distances).argmin(0)
    steps = np.round(np.array(behind)[chosen] / STEP).astype(int)
    content = gzip.compress(np.diff(steps, axis=0, prepend=0).astype(np.uint8).tobytes(), 9, mtime=0)
    (PUBLIC / "dust.bin").write_bytes(content)
    print(f"From {edges[0]:.1f} to {edges[-1]:.1f} parsecs, {np.median(total):.2f} magnitudes in the middle and {total.max():.1f} at most: {len(content) / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
