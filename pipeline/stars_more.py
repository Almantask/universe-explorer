"""Packs the next 50 million stars after those of stars.py, small enough to come with the app.

These are all stars near the Sun whose distance Gaia knows to within 5%, however faint,
and then the brightest of the others. They become an octree whose keys start with d, as in
stars_all.py, but in the small form that star_packing.py describes: 6 bytes a star with
its number, instead of 20. Run stars.py, exoplanets.py and stars_all_fetch.py first.

  apps/web/public/stars-more/index.json    as for the other stars
  apps/web/public/stars-more/d07.bin       the stars of a tile
  apps/web/public/stars-more/ids/d07.bin   their Gaia numbers

The whole site may take up 1 GB on GitHub Pages. That is what sets how many there are.
"""
import json
import shutil
import sys
import time
from concurrent.futures import ProcessPoolExecutor

import duckdb
import numpy as np

from common import ROOT
from star_packing import bits_needed, pack_numbers, pack_stars
from stars import ARCSECOND, CORNER, EPOCH, ROOT_SIZE, STEPS, TO_GALACTIC
from stars_all import WORK, build, cube_of, downloads

PUBLIC = ROOT / "apps/web/public/stars-more"
STARS = 50_000_000
# Within so many parsecs of the Sun, 1,000 light-years, faint stars are kept too if their distance is certain enough.
NEAR = 307
# How many times its error a distance has to be for that. The usual five would let in a lot
# that is not there: where the sky is crowded, two faint stars far away can pass for a near one.
CERTAIN = 20
# Nor is that enough in Gaia DR4. Within 100 parsecs it has 1.3 million "stars" whose distance is
# as certain as that, while there are about 331,000 (Gaia Collaboration, Smart et al. 2021), and they
# crowd towards the middle of the galaxy. Most have no colour, and most others are too faint for
# their colour to be any kind of star. So a star has to be on the main sequence or brighter, or
# among the white dwarfs. Then 298,000 are left within 100 parsecs, spread evenly over the sky,
# and 5,450 within 25, where about 5,900 stars and brown dwarfs are known (Golovin et al. 2023).
REAL = "(colour IS NOT NULL AND (absolute < 4.5 + 3 * colour OR (colour < 2 AND absolute < 16.5)))".replace("absolute", "(g + 5 * log10(parallax / 100))")
# Seen from the Sun, rounding may shift a star by at most this many arcminutes. Of these, only a few companions of bright stars can be seen from there without a telescope.
MAX_SHIFT = 0.4
WORKERS = 4


def choose(files):
    """Which stars to take, as a condition in SQL."""
    db = duckdb.connect()
    db.execute("SET memory_limit = '4GB'")
    source = f"read_parquet({[path.as_posix() for path in files]!r})"
    if "signal" not in db.execute(f"SELECT * FROM {source} LIMIT 0").fetchnumpy():
        sys.exit("The downloads are from before the certainty of distances was kept. Remove data/stars-all and run stars_all_fetch.py again")
    near = f"(parallax > {1000 / NEAR:.4f} AND signal > {CERTAIN})"
    db.execute(f"CREATE TABLE steps AS SELECT floor(g * 1000)::INTEGER AS step, count(*) AS stars FROM {source} WHERE {REAL} AND NOT {near} GROUP BY step")
    close = db.execute(f"SELECT count(*) FROM {source} WHERE {REAL} AND {near}").fetchone()[0]
    # The brightest are in the app already.
    known = sum(path.stat().st_size for path in (PUBLIC.with_name("stars") / "ids").glob("*.bin")) // 8
    steps = db.execute("SELECT step, stars FROM steps ORDER BY step").fetchnumpy()
    faintest = steps["step"][np.searchsorted(np.cumsum(steps["stars"]), STARS + known - close)] / 1000
    return f"{REAL} AND ({near} OR g < {faintest})", close, faintest


def pack(job):
    """Writes one tile, which starts at star number `first`. Returns how much it takes, and by how much it moved a star at most."""
    key, first, count, folder = job
    corner, size = cube_of(key)
    words = np.fromfile(WORK / "stars.bin", "<u4", count * 3, offset=first * 12).reshape(-1, 3)
    numbers = np.fromfile(WORK / "ids.bin", "<i8", count, offset=first * 8)

    def places(words):
        at = corner + ((words & STEPS - 1).astype(float) + 0.5) / STEPS * size
        return at / np.linalg.norm(at, axis=1, keepdims=True)

    stars, order, rounded = pack_stars(words, bits_needed(corner, size, MAX_SHIFT * 60 * ARCSECOND))
    moved = np.linalg.norm(places(rounded) - places(words[order]), axis=1).max() / ARCSECOND / 60
    # From galactic axes back to those of the sky.
    ids, lost = pack_numbers(numbers[order], places(rounded) @ TO_GALACTIC)
    (folder / f"{key}.bin").write_bytes(stars)
    (folder / f"ids/{key}.bin").write_bytes(ids)
    return len(stars), len(ids), moved, lost


def main():
    started = time.time()
    say = lambda text: print(f"{time.time() - started:5.0f} s  {text}", flush=True)
    files = downloads()
    wanted, close, faintest = choose(files)
    say(f"{close:,} stars within {NEAR} parsecs with a certain distance, and others down to magnitude {faintest:.2f}")
    nodes = build(files, wanted, say)
    numbers = np.sort(np.fromfile(WORK / "ids.bin", "<i8"))
    if repeated := int(np.sum(numbers[1:] == numbers[:-1])):
        sys.exit(f"{repeated:,} stars were downloaded more than once, nothing written")
    del numbers
    write(nodes, say)
    shutil.rmtree(WORK)


def write(nodes, say):
    """Packs all tiles from the two files that `build` leaves."""
    fresh = PUBLIC.with_name("stars-more-new")
    shutil.rmtree(fresh, ignore_errors=True)
    (fresh / "ids").mkdir(parents=True)
    jobs, first = [], 0
    for key, (count, *_) in nodes.items():
        if count:
            jobs.append((key, first, count, fresh))
        first += count
    with ProcessPoolExecutor(WORKERS) as pool:
        stars, ids, moved, lost = zip(*pool.map(pack, jobs, chunksize=16))
    if max(moved) > MAX_SHIFT * 1.05:
        sys.exit(f"A star moved by {max(moved):.2f} arcminutes, nothing written")
    index = {"epoch": EPOCH, "corner": CORNER.tolist(), "size": ROOT_SIZE, "nodes": nodes}
    (fresh / "index.json").write_text(json.dumps(index, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    shutil.rmtree(PUBLIC, ignore_errors=True)
    fresh.rename(PUBLIC)
    say(f"{first:,} stars in {len(jobs):,} tiles, moved by at most {max(moved):.2f} arcminutes. {sum(lost):,} have a number from elsewhere on the sky")
    say(f"stars {sum(stars) / 1e6:.0f} MB, {sum(stars) / first:.2f} bytes each; numbers {sum(ids) / 1e6:.0f} MB, {sum(ids) / first:.2f} bytes each")


if __name__ == "__main__":
    main()
