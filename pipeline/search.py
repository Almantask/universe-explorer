"""Prepares what the search box looks through: towns from GeoNames, and other names of the bright stars.

Run it after stars.py, whose tiles it reads.
"""
import json
import re
import zipfile

import numpy as np

from common import DATA, ROOT, download
from stars import EPOCH, PUBLIC as STARS, SOURCE, STEPS, TO_GALACTIC, directions, read_hipparcos

PLACES = "https://download.geonames.org/export/dump/cities15000.zip"
DESIGNATIONS = "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/starnames.json"
OUT = ROOT / "apps/web/public/search"
# Slightly fainter than any star in Hipparcos.
FAINTEST = 13
# Parts of a town, and places nobody lives in any more.
SKIPPED = {"PPLX", "PPLQ", "PPLH", "PPLW"}


def write(name, content):
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(content, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"{name}: {path.stat().st_size / 1e3:.0f} kB")


def towns():
    with zipfile.ZipFile(download(PLACES, DATA / "places/cities15000.zip")) as file:
        rows = [line.split("\t") for line in file.read("cities15000.txt").decode("utf-8").splitlines()]
    found = []
    for row in rows:
        name, country, region, people = row[1], row[8], row[10], int(row[14])
        if row[7] in SKIPPED:
            continue
        # The state tells American towns of the same name apart.
        found.append([name, country, region if country == "US" else "", round(float(row[4]), 4), round(float(row[5]), 4), people])
    # The largest first, so the first good matches are the likeliest.
    found.sort(key=lambda town: -town[5])
    print(f"{len(found):,} towns")
    write("towns.json", found)


def star_places():
    """All stars in the tiles that are bright enough to be in Hipparcos: which way they are, how bright they
    look, how many parsecs away, tile number and place in the tile, and Hipparcos numbers, or -1 for those from Gaia."""
    index = json.loads((STARS / "index.json").read_text(encoding="utf-8"))
    corner, size = np.array(index["corner"]), index["size"]
    found, looks, distances, listed, numbers = [], [], [], [], []
    for number, (key, (count, _, brightest)) in enumerate(index["nodes"].items()):
        if not count:
            continue
        low, side = corner.copy(), size
        for octant in map(int, key[1:]):
            side /= 2
            low += side * np.array([octant & 1, octant >> 1 & 1, octant >> 2 & 1])
        nearest = np.linalg.norm(np.maximum(np.maximum(low, -low - side), 0))
        if nearest and brightest + 5 * np.log10(nearest / 10) > FAINTEST:
            continue
        words = np.fromfile(STARS / f"{key}.bin", "<u4").reshape(-1, 3)
        at = low + ((words & (STEPS - 1)) + 0.5) / STEPS * side
        distance = np.linalg.norm(at, axis=1)
        apparent = (words[:, 0] >> 21) / 64 - 12 + 5 * np.log10(distance / 10)
        near = np.nonzero(apparent < FAINTEST)[0]
        found.append(at[near] / distance[near, None])
        looks.append(apparent[near])
        distances.append(distance[near])
        listed.append(np.stack([np.full(len(near), number), near], 1))
        own = words[near, 2] >> 21 == 1
        numbers.append(np.where(own, np.fromfile(STARS / f"ids/{key}.bin", "<i8")[near], -1) if own.any() else np.full(len(near), -1))
    return [np.concatenate(part) for part in (found, looks, distances, listed, numbers)]


def hipparcos_places():
    """For each Hipparcos number, 1 + tile number * 32768 + place in the tile, or 0 if the star is not there."""
    from scipy.spatial import cKDTree

    hipparcos = read_hipparcos()
    towards = directions(*(hipparcos[name] for name in ("ra", "dec", "pm_ra", "pm_de")), EPOCH - 1991.25) @ TO_GALACTIC.T
    magnitude = np.where(np.isfinite(hipparcos["vmag"]), hipparcos["vmag"], hipparcos["hp_mag"])
    hips = hipparcos["hip"].astype(int)
    found, looks, _, listed, numbers = star_places()
    table = np.zeros(hips.max() + 1, dtype="<u4")
    code = 1 + listed[:, 0] * 32768 + listed[:, 1]
    own = numbers > 0
    table[numbers[own]] = code[own]
    theirs = np.nonzero(~own)[0]
    # The same star in both catalogues lies within a few arcseconds and looks about as bright.
    # Rounding in the tiles moves stars by up to 6 arcseconds more.
    gaps, near = cKDTree(found[theirs]).query(towards, k=4, distance_upper_bound=12 * np.pi / 648000, workers=4)
    for row in np.nonzero(table[hips] == 0)[0]:
        for gap, candidate in zip(gaps[row], near[row]):
            if np.isfinite(gap) and abs(looks[theirs[candidate]] - magnitude[row]) < 1:
                table[hips[row]] = code[theirs[candidate]]
                break
    print(f"Hipparcos: {np.count_nonzero(table):,} of {len(hips):,} stars found, {np.sum(own):,} by number")
    OUT.mkdir(parents=True, exist_ok=True)
    table.tofile(OUT / "hipparcos.bin")
    return table


def designations(table):
    """Bayer letters, Flamsteed numbers and HD numbers, such as tau Ceti, 61 Cygni and HD 10700."""
    listed = {}
    for hip, star in json.loads(download(DESIGNATIONS, SOURCE / "starnames.json").read_text(encoding="utf-8")).items():
        listed[int(hip)] = [star.get("bayer", ""), star.get("flam", ""), star.get("c", ""), int(re.sub(r"\D", "", star.get("hd", "")) or 0)]
    known = {int(hip) for hip in np.nonzero(table)[0]}
    rows = [[hip, *star] for hip, star in sorted(listed.items()) if hip in known and any(star[:2] + star[3:])]
    constellations = {}
    for feature in json.loads((SOURCE / "constellations.json").read_text(encoding="utf-8"))["features"]:
        constellations[feature["id"]] = [feature["properties"]["name"], feature["properties"]["gen"]]
    # A few have another catalogue's number where the constellation belongs. Their letters mean nothing without it.
    for row in rows:
        if row[3] not in constellations:
            row[1:4] = ["", "", ""]
    rows = [row for row in rows if any(row[1:])]
    print(f"{len(rows):,} stars with other names; {len(listed) - len(rows)} not in the tiles")
    write("designations.json", {"constellations": constellations, "stars": rows})


if __name__ == "__main__":
    towns()
    designations(hipparcos_places())
