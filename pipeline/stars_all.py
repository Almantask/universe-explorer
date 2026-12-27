"""Packs the stars that stars_all_fetch.py downloaded and that the app does not have yet: about 247 million.

They become an octree of their own, whose keys start with d, in the same cube and the
same 12 bytes a star as stars.py describes. Run that, exoplanets.py and
stars_all_fetch.py first. All tiles are in one file, one after another in the order
of the index, for reading a piece at a time:

  data/stars-deep/index.json   as for the other stars
  data/stars-deep/stars.bin    12 bytes a star
  data/stars-deep/ids.bin      8 bytes a star, their Gaia numbers

It works through them in three rounds, since they do not fit in memory at once:
sort each download by place, sort each part of the sky by brightness, and cut that up.
"""
import json
import shutil
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from itertools import repeat

import duckdb
import numpy as np
from scipy.spatial import cKDTree

from common import DATA
from stars import CORNER, EPOCH, MAX_SHIFT, MOST_STARS, NODE_STARS, PUBLIC, ROOT_SIZE, STEPS, ARCSECOND, TO_GALACTIC, directions, gaia_looks

SOURCE = DATA / "stars-all"
WORK = DATA / "stars-work"
OUT = DATA / "stars-deep"
WORKERS = 3
# Stars are first sorted into cubes this many times cut in eight, and those are put together to parts of at most so many stars.
DEPTH = 8
MOST_IN_PART = 5_000_000
RECORD = np.dtype([("place", "<f4", 3), ("magnitude", "<u2"), ("heat", "<u2"), ("id", "<i8")])
# How many times the size of a cube a star has to be from the Sun for the steps of that cube to be fine enough.
CLOSEST = (np.sqrt(3) / 2 / STEPS) / (MAX_SHIFT * 60 * ARCSECOND)


def octants(place, depth):
    """The path to the cube that holds each star, as a number of three bits a level, the largest cube first."""
    cell = np.floor((place.astype(np.float64) - CORNER) / ROOT_SIZE * 2**depth).astype(np.int64)
    code = np.zeros(len(place), np.int64)
    for level in range(depth - 1, -1, -1):
        bit = cell >> level & 1
        code = code << 3 | bit[:, 0] | bit[:, 1] << 1 | bit[:, 2] << 2
    return code


def from_hipparcos():
    """Where the stars that stars.py took from Hipparcos are on the sky, how bright, and how far rounding may have moved them. Only the files it reads lack them, so most are among these downloads too."""
    found = []
    for path in PUBLIC.glob("r*.bin"):
        words = np.fromfile(path, "<u4").reshape(-1, 3)
        words = words[words[:, 2] >> 21 == 1]
        corner, size = cube_of(path.stem)
        place = corner + ((words & STEPS - 1).astype(float) + 0.5) / STEPS * size
        distance = np.linalg.norm(place, axis=1, keepdims=True)
        moved = np.sqrt(3) / 2 / STEPS * size / distance
        found.append(np.hstack([place / distance, (words[:, :1] >> 21) / 64 - 12 + 5 * np.log10(distance / 10), moved]))
    return np.concatenate(found)


def seen_before(sky, visual, hipparcos):
    """Which of these stars are in the app as a star of Hipparcos: one within 4 arcseconds, as in stars.py, and not a magnitude fainter, so that a companion stays."""
    gaps, near = cKDTree(hipparcos[:, :3]).query(sky, distance_upper_bound=4 * ARCSECOND + hipparcos[:, 4].max())
    close = np.nonzero(np.isfinite(gaps))[0]
    close = close[gaps[close] < 4 * ARCSECOND + hipparcos[near[close], 4]]
    close = close[visual[close] < hipparcos[near[close], 3] + 1]
    # The closest comes first, and only the first counts.
    close = close[np.argsort(gaps[close])]
    return close[np.unique(near[close], return_index=True)[1]]


def sort_by_place(path, wanted):
    """Round one, for the stars that fit a condition in SQL. Returns the cubes with stars in this file, how many in each, and how many were left out."""
    known = np.load(WORK / "known.npy", mmap_mode="r")
    db = duckdb.connect()
    db.execute("SET threads = 1; SET memory_limit = '1GB'")
    table = db.execute(f"SELECT * FROM read_parquet('{path.as_posix()}') WHERE {wanted}").fetchnumpy()
    # A star without a colour gets a usual one.
    column = {name: np.ma.filled(values, np.nan) if np.ma.isMaskedArray(values) and values.dtype.kind == "f" else np.asarray(values) for name, values in table.items()}
    at = np.minimum(np.searchsorted(known, column["source_id"]), len(known) - 1)
    new = known[at] != column["source_id"]
    column = {name: values[new] for name, values in column.items()}
    visual, temperature = gaia_looks(column["g"].astype(float), column["colour"].astype(float))
    distance = 1000 / column["parallax"].astype(float)
    sky = directions(column["ra"] / 1e7, column["dec"] / 1e7, column["pmra"], column["pmdec"], EPOCH - 2017.5) @ TO_GALACTIC.T
    place = sky * distance[:, None]
    stars = np.empty(len(place), RECORD)
    stars["place"] = place
    stars["magnitude"] = np.clip(np.floor((visual - 5 * np.log10(distance / 10) + 12) * 64), 0, 2047)
    stars["heat"] = np.round(np.log(np.clip(temperature, 1500, 50000) / 1500) / np.log(50000 / 1500) * 2047)
    stars["id"] = column["source_id"]
    inside = np.all((stars["place"] >= CORNER) & (stars["place"] < CORNER + ROOT_SIZE), axis=1)
    twice = seen_before(sky, visual, np.load(WORK / "hipparcos.npy"))
    new = inside.copy()
    new[twice] = False
    stars = stars[new]
    code = octants(stars["place"], DEPTH)
    order = np.argsort(code, kind="stable")
    np.save(WORK / f"{path.stem}.npy", stars[order])
    cubes, counts = np.unique(code, return_counts=True)
    return path.stem, cubes, counts, int(np.sum(~inside)), len(twice)


def plan(cubes, counts):
    """Puts cubes together to parts, each a whole cube of the octree: key, first and last code, and stars."""
    parts = []
    before = np.concatenate([[0], np.cumsum(counts)])

    def visit(key, level, first):
        last = first + 8 ** (DEPTH - level)
        a, b = np.searchsorted(cubes, [first, last])
        total = int(before[b] - before[a])
        if total == 0:
            return
        if total <= MOST_IN_PART or level == DEPTH:
            parts.append((key, first, last, total))
            return
        for i in range(8):
            visit(f"{key}{i}", level + 1, first + i * 8 ** (DEPTH - level - 1))

    visit("d", 0, 0)
    return parts


def cube_of(key):
    corner, size = CORNER.copy(), ROOT_SIZE
    for digit in key[1:]:
        size /= 2
        i = int(digit)
        corner = corner + size * np.array([i & 1, i >> 1 & 1, i >> 2 & 1])
    return corner, size


def sort_by_brightness(job):
    """Round two. Returns the brightest of a part, which may belong to the larger cubes around it."""
    key, slices = job
    stars = np.concatenate([np.load(WORK / f"{name}.npy", mmap_mode="r")[a:b] for name, a, b in slices])
    stars = stars[np.argsort(stars["magnitude"], kind="stable")]
    np.save(WORK / f"part-{key}.npy", stars)
    distance = np.linalg.norm(stars["place"], axis=1)
    wanted = np.zeros(len(stars), bool)
    for level in range(len(key) - 1):
        fine = np.nonzero(distance > ROOT_SIZE / 2**level * CLOSEST)[0]
        wanted[fine[: NODE_STARS * (level + 1)]] = True
        # And the brightest of those that are too near for this cube, which its smaller cubes will hold.
        wanted[np.nonzero(distance <= ROOT_SIZE / 2**level * CLOSEST)[0][:1]] = True
    chosen = np.nonzero(wanted)[0]
    return key, chosen, stars[chosen]


def outer_cubes(parts, candidates):
    """The cubes that hold more than one part, with their stars and the magnitude of the brightest. Also which stars they take from each part."""
    ranks = np.concatenate([chosen for _, chosen, _ in candidates])
    owner = np.concatenate([np.full(len(chosen), i) for i, (_, chosen, _) in enumerate(candidates)])
    stars = np.concatenate([found for _, _, found in candidates])
    order = np.argsort(stars["magnitude"], kind="stable")
    ranks, owner, stars = ranks[order], owner[order], stars[order]
    distance = np.linalg.norm(stars["place"], axis=1)
    keys = np.array([key for key, *_ in candidates])
    free = np.ones(len(stars), bool)
    taken = [[] for _ in candidates]
    nodes = []
    outer = sorted({key[:length] for key, *_ in parts for length in range(1, len(key))}, key=lambda key: (len(key), key))
    for key in outer:
        within = np.array([other.startswith(key) for other in keys])
        size = ROOT_SIZE / 2 ** (len(key) - 1)
        left = np.nonzero(free & within[owner])[0]
        members = left[distance[left] > size * CLOSEST][:NODE_STARS]
        nodes.append((key, stars[members], stars["magnitude"][left[0]] / 64 - 12))
        free[members] = False
        for i in np.unique(owner[members]):
            taken[i].append(ranks[members[owner[members] == i]])
    return nodes, {key: np.concatenate(found) if found else np.zeros(0, np.int64) for (key, *_), found in zip(candidates, taken)}


def encode(stars, corner, size):
    steps = np.clip(np.floor((stars["place"].astype(np.float64) - corner) / size * STEPS), 0, STEPS - 1).astype(np.uint32)
    words = steps | np.stack([stars["magnitude"], stars["heat"], np.zeros(len(stars), np.uint16)], 1).astype(np.uint32) << 21
    if len(stars):
        at = corner + (steps + 0.5) / STEPS * size
        place = stars["place"].astype(np.float64)
        moved = at / np.linalg.norm(at, axis=1, keepdims=True) - place / np.linalg.norm(place, axis=1, keepdims=True)
        return words.astype("<u4"), np.linalg.norm(moved, axis=1).max() / ARCSECOND / 60
    return words.astype("<u4"), 0.0


def write(first, words, ids):
    """Puts stars in their place in the two files, which already have their full size."""
    with open(WORK / "stars.bin", "r+b") as file:
        file.seek(first * 12)
        file.write(words.tobytes())
    with open(WORK / "ids.bin", "r+b") as file:
        file.seek(first * 8)
        file.write(ids.astype("<i8").tobytes())


def cut(job):
    """Round three. Cuts a part into tiles and writes them from star number `first` on. Returns the list of tiles."""
    key, taken, first = job
    stars = np.load(WORK / f"part-{key}.npy")
    keep = np.ones(len(stars), bool)
    keep[taken] = False
    stars = stars[keep]
    distance = np.linalg.norm(stars["place"], axis=1)
    listing, words, ids = [], [], []
    worst = 0

    def visit(key, corner, size, members):
        nonlocal worst
        chosen = np.nonzero(distance[members] > size * CLOSEST)[0]
        if len(members) > MOST_STARS or len(chosen) < len(members):
            chosen = chosen[:NODE_STARS]
        rest = np.ones(len(members), bool)
        rest[chosen] = False
        mine = stars[members[chosen]]
        packed, moved = encode(mine, corner, size)
        worst = max(worst, moved)
        words.append(packed)
        ids.append(mine["id"])
        listing.append([key, len(mine), len(members), stars["magnitude"][members[0]] / 64 - 12])
        members = members[rest]
        if len(members) == 0:
            return
        half = size / 2
        side = stars["place"][members].astype(np.float64) >= corner + half
        octant = side[:, 0] + 2 * side[:, 1] + 4 * side[:, 2]
        for i in range(8):
            part = members[octant == i]
            if len(part):
                visit(f"{key}{i}", corner + half * np.array([i & 1, i >> 1 & 1, i >> 2 & 1]), half, part)

    if len(stars):
        visit(key, *cube_of(key), np.arange(len(stars)))
        write(first, np.concatenate(words), np.concatenate(ids))
    return listing, worst


def downloads():
    files = sorted(SOURCE.glob("gaia-*.parquet"))
    if not files or list(SOURCE.glob("*.part")):
        sys.exit("Run stars_all_fetch.py until it is done")
    return files


def build(files, wanted, say):
    """Makes the octree of all stars that fit a condition in SQL. Leaves stars.bin and ids.bin in WORK, and returns the list of tiles in their order."""
    shutil.rmtree(WORK, ignore_errors=True)
    WORK.mkdir(parents=True)
    known = np.concatenate([np.fromfile(path, "<i8") for path in (PUBLIC / "ids").glob("*.bin")])
    np.save(WORK / "known.npy", np.sort(known))
    np.save(WORK / "hipparcos.npy", from_hipparcos())
    say(f"{len(known):,} stars are in the app already")

    with ProcessPoolExecutor(WORKERS) as pool:
        sorted_files = list(pool.map(sort_by_place, files, repeat(wanted)))
        outside, twice = (sum(found[i] for found in sorted_files) for i in (3, 4))
        cubes, back = np.unique(np.concatenate([found[1] for found in sorted_files]), return_inverse=True)
        counts = np.bincount(back, np.concatenate([found[2] for found in sorted_files])).astype(np.int64)
        say(f"{counts.sum():,} others in {len(files)} files. Left out are {outside} outside the cube and {twice:,} that the app has from Hipparcos")

        parts = plan(cubes, counts)
        assert sum(part[3] for part in parts) == counts.sum()
        jobs = []
        for key, first, last, _ in parts:
            slices = []
            for name, found, many, *_ in sorted_files:
                before = np.concatenate([[0], np.cumsum(many)])
                a, b = before[np.searchsorted(found, [first, last])]
                if b > a:
                    slices.append((name, int(a), int(b)))
            jobs.append((key, slices))
        candidates = list(pool.map(sort_by_brightness, jobs))
        for name, *_ in sorted_files:
            (WORK / f"{name}.npy").unlink()
        say(f"sorted into {len(parts)} parts of at most {max(part[3] for part in parts):,}")

        outer, taken = outer_cubes(parts, candidates)
        total = int(counts.sum())
        for name, width in (("stars.bin", 12), ("ids.bin", 8)):
            with open(WORK / name, "wb") as file:
                file.truncate(total * width)
        nodes = {}
        first, worst = 0, 0
        for key, stars, brightest in outer:
            words, moved = encode(stars, *cube_of(key))
            worst = max(worst, moved)
            write(first, words, stars["id"])
            first += len(stars)
            nodes[key] = [len(stars), 0, round(float(brightest), 2)]
        jobs = []
        for key, _, _, count in parts:
            jobs.append((key, taken[key], first))
            first += count - len(taken[key])
        assert first == total
        for (key, *_), (listing, moved) in zip(parts, pool.map(cut, jobs)):
            worst = max(worst, moved)
            for name, count, below, brightest in listing:
                nodes[name] = [count, below, round(float(brightest), 2)]
        say(f"{len(nodes):,} tiles, stars moved by at most {worst:.3f} arcminutes")

    # The larger cubes hold what is in them and in all their parts.
    for key, *_ in outer:
        inside = [part for part in parts if part[0].startswith(key)]
        above = sum(len(stars) for other, stars, _ in outer if other.startswith(key))
        nodes[key][1] = sum(count - len(taken[part]) for part, _, _, count in inside) + above
    assert nodes["d"][1] == total == sum(count for count, *_ in nodes.values())
    assert worst < MAX_SHIFT * 1.05

    return nodes


def main():
    started = time.time()
    say = lambda text: print(f"{time.time() - started:5.0f} s  {text}", flush=True)
    nodes = build(downloads(), "true", say)
    OUT.mkdir(parents=True, exist_ok=True)
    for name in ("stars.bin", "ids.bin"):
        (WORK / name).replace(OUT / name)
    index = {"epoch": EPOCH, "corner": CORNER.tolist(), "size": ROOT_SIZE, "nodes": nodes}
    (OUT / "index.json").write_text(json.dumps(index, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    shutil.rmtree(WORK)
    sizes = ", ".join(f"{path.name} {path.stat().st_size / 1e6:,.0f} MB" for path in sorted(OUT.iterdir()))
    say(f"{nodes['d'][1]:,} stars: {sizes}")


if __name__ == "__main__":
    main()
