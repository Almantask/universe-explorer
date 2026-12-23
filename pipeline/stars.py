"""Turns the downloaded catalogues into star tiles, names and constellation figures for the app.

Tiles form an octree: a cube with the Sun inside, cut in eight, and again, as often as
needed. Each node holds the most luminous stars in its cube and its children hold
fainter ones, so the app can stop early where faint stars could not be seen anyway.

A star takes 12 bytes, as three little-endian 32-bit numbers. The low 21 bits of
each are its position in the cube along x, y and z. The high 11 bits are:
  1. absolute magnitude, in steps of 1/64 from -12
  2. temperature, on a logarithmic scale from 1,500 to 50,000 K
  3. where it comes from: 0 for Gaia, 1 for Hipparcos
"""
import json
import re
import shutil
import sys

import duckdb
import numpy as np
from astropy.io import fits
from scipy.spatial import cKDTree

from common import DATA, ROOT

SOURCE = DATA / "stars"
PUBLIC = ROOT / "apps/web/public/stars"

STARS = 10_000_000
# Positions are worked out for the start of this year. Few stars move an arcminute in a decade.
EPOCH = 2027.0
ROOT_SIZE = 96000.0
# The Sun sits a third of the way along each side. It is then a third or two thirds along
# the smaller cube around it too, at every level, so it is never near where cubes meet.
CORNER = np.full(3, -ROOT_SIZE / 3)
NODE_STARS = 16384
# A few more than that stay together, rather than leaving scraps for smaller cubes.
MOST_STARS = 24576
STEPS = 2**21
# Rows handled at a time, to stay within a few gigabytes of memory.
CHUNK = 1_000_000
# Seen from the Sun, rounding may shift a star by at most this many arcminutes.
MAX_SHIFT = 0.1

ARCSECOND = np.pi / 648000
# Rotates sky coordinates (ICRS) into galactic axes; the same numbers as in cosmos.ts.
TO_GALACTIC = np.array([
    [-0.0548755604162154, -0.873437090234885, -0.4838350155487132],
    [0.4941094278755837, -0.4448296299600112, 0.7469822444972189],
    [-0.8676661490190047, -0.1980763734312015, 0.4559837761750669],
])

# Published distances in parsecs, to check the result against before anything is written.
KNOWN = {
    "Sirius": 2.64, "Rigil Kentaurus": 1.33, "Toliman": 1.33, "Proxima Centauri": 1.30, "Barnard's Star": 1.83, "Procyon": 3.51,
    "Altair": 5.13, "Vega": 7.68, "Fomalhaut": 7.70, "Pollux": 10.3, "Arcturus": 11.3, "Capella": 13.1, "Aldebaran": 20.4,
    "Regulus": 24.3, "Alioth": 25.3, "Alkaid": 31.9, "Algol": 27.6, "Spica": 77, "Canopus": 95, "Polaris": 133, "Bellatrix": 77,
}


# --- Reading the catalogues ---------------------------------------------------


def native(column):
    """FITS files hold numbers in the opposite byte order."""
    values = np.asarray(column)
    return values.astype(values.dtype.newbyteorder("="))


def read_gaia():
    db = duckdb.connect()
    db.execute("SET memory_limit = '2GB'")
    source = f"read_parquet('{(SOURCE / 'rv-*.parquet').as_posix()}')"
    # Slightly more than needed; the faintest are dropped once the others are counted.
    available = db.execute(f"SELECT count(*) FROM {source}").fetchone()[0]
    faintest = db.execute(f"SELECT approx_quantile(phot_g_mean_mag, {min(1, STARS * 1.01 / available)}::FLOAT) FROM {source}").fetchone()[0]
    table = db.execute(f"""
        SELECT source_id, ra, dec, parallax::FLOAT AS parallax, pmra::FLOAT AS pmra, pmdec::FLOAT AS pmdec,
               phot_g_mean_mag::FLOAT AS g, bp_rp::FLOAT AS colour
        FROM {source} WHERE phot_g_mean_mag <= {faintest}
    """).fetchnumpy()
    gaia = {name: np.ma.filled(values, np.nan) if np.ma.isMaskedArray(values) and name != "source_id" else np.asarray(values) for name, values in table.items()}
    print(f"Gaia: {len(gaia['g']):,} stars")
    return gaia


def read_hipparcos():
    parts = []
    for path in sorted(SOURCE.glob("hipparcos-*.fits")):
        with fits.open(path) as file:
            parts.append({name.lower(): native(file[1].data[name]) for name in file[1].columns.names})
    table = {name: np.concatenate([part[name] for part in parts]).astype(float) for name in parts[0]}
    print(f"Hipparcos: {len(table['hip']):,} stars")
    # The two halves of this pair were measured apart and came out 0.07 parsecs apart in
    # depth, a thousand times too far. This is their shared parallax from Akeson et al. 2021.
    for hip in (71683, 71681):
        table["plx"][table["hip"] == hip] = 750.81
        table["e_plx"][table["hip"] == hip] = 0.38
    return table


# --- Where things are and how they look ---------------------------------------


def directions(ra, dec, pm_ra, pm_dec, years):
    """Unit vectors on the sky, moved along by a number of years. Angles in degrees, motions in milliarcseconds a year."""
    out = np.empty((len(ra), 3))
    scale = years * ARCSECOND / 1000
    for first in range(0, len(ra), CHUNK):
        rows = slice(first, first + CHUNK)
        a, d = np.radians(ra[rows]), np.radians(dec[rows])
        east, north = np.nan_to_num(pm_ra[rows]) * scale, np.nan_to_num(pm_dec[rows]) * scale
        # How far out, and then sideways, along the direction itself.
        flat = np.cos(d) - north * np.sin(d)
        moved = np.stack([flat * np.cos(a) - east * np.sin(a), flat * np.sin(a) + east * np.cos(a), np.sin(d) + north * np.cos(d)], 1)
        out[rows] = moved / np.linalg.norm(moved, axis=1, keepdims=True)
    return out


def gaia_looks(g, colour):
    """Brightness as the eye sees it, and temperature, from Gaia's own measures."""
    c = np.where(np.isfinite(colour), colour, 0.8)
    v = np.clip(c, -0.5, 5)
    # Gaia DR3 documentation, table 5.9.
    visual = g + 0.02704 - 0.01424 * v + 0.2156 * v**2 - 0.01426 * v**3
    # Mucciarelli, Bellazzini and Massari 2021, for dwarfs with the Sun's composition.
    c = np.clip(c, -0.6, 6)
    return visual, 5040 / (0.4929 + 0.5092 * c - 0.0353 * c**2)


def hipparcos_looks(table):
    b_v = np.where(np.isfinite(table["b_v"]), table["b_v"], 0.6)
    visual = np.where(np.isfinite(table["vmag"]), table["vmag"], table["hp_mag"])
    c = np.clip(b_v, -0.4, 2.5)
    # Ballesteros 2012.
    return visual, 4600 * (1 / (0.92 * c + 1.7) + 1 / (0.92 * c + 0.62))


def match(gaia, hipparcos, visual, h_visual):
    """For each Hipparcos star, the row of the same star in Gaia, or -1."""
    # Compare where both put their stars at the time of Gaia's measurements.
    tree = cKDTree(directions(hipparcos["ra"], hipparcos["dec"], hipparcos["pm_ra"], hipparcos["pm_de"], 2017.5 - 1991.25))
    pairs = []
    for first in range(0, len(visual), CHUNK):
        rows = slice(first, first + CHUNK)
        still = np.zeros(len(visual[rows]))
        gaps, found = tree.query(directions(gaia["ra"][rows], gaia["dec"][rows], still, still, 0), distance_upper_bound=4 * ARCSECOND, workers=4)
        near = np.nonzero(np.isfinite(gaps))[0]
        pairs.append(np.stack([found[near], near + first, gaps[near]], 1))
    pairs = np.concatenate(pairs)
    pairs = pairs[np.abs(visual[pairs[:, 1].astype(int)] - h_visual[pairs[:, 0].astype(int)]) < 1.0]
    # The closest is written last, and so wins.
    pairs = pairs[np.argsort(-pairs[:, 2])]
    matched = np.full(len(h_visual), -1)
    matched[pairs[:, 0].astype(int)] = pairs[:, 1].astype(int)
    return matched


def combine(gaia, hipparcos):
    """All Gaia stars, plus the Hipparcos ones Gaia lacks. Returns the stars and where each Hipparcos number went."""
    visual, temperature = gaia_looks(gaia["g"], gaia["colour"])
    h_visual, h_temperature = hipparcos_looks(hipparcos)
    matched = match(gaia, hipparcos, visual, h_visual)
    missing = matched < 0
    signal = hipparcos["plx"] / hipparcos["e_plx"]
    # Stars you can see without a telescope are kept even if their distance is a rough guess, or constellations would have holes.
    rough = missing & (h_visual < 6.5) & (signal <= 5)
    keep = missing & ((signal > 5) | rough)
    print(f"  {np.sum(~missing):,} also in Gaia, {np.sum(keep):,} added, of which {np.sum(rough):,} visible to the eye with a rough distance")
    parallax = np.where(rough, np.maximum(hipparcos["plx"], hipparcos["e_plx"]), hipparcos["plx"])

    # Leave out the faintest from Gaia so that the total is exact.
    spare = len(visual) + int(keep.sum()) - STARS
    kept = np.ones(len(visual), bool)
    kept[np.argpartition(-gaia["g"], spare)[:spare]] = False
    count = int(kept.sum())
    print(f"  {count:,} from Gaia, down to magnitude {gaia['g'][kept].max():.2f}")

    def join(ours, theirs):
        return np.concatenate([ours[kept], theirs[keep]])

    def seen_in(year):
        ours = directions(*(gaia[name][kept] for name in ("ra", "dec", "pmra", "pmdec")), year - 2017.5)
        return np.concatenate([ours, directions(*(hipparcos[name][keep] for name in ("ra", "dec", "pm_ra", "pm_de")), year - 1991.25)])

    distance = 1000 / join(gaia["parallax"], parallax).astype(float)
    apparent = join(visual, h_visual)
    position = seen_in(EPOCH) @ TO_GALACTIC.T
    position *= distance[:, None]
    stars = {
        "position": position,
        "distance": distance,
        "apparent": apparent,
        "absolute": apparent - 5 * np.log10(distance / 10),
        "temperature": join(temperature, h_temperature),
        "id": join(gaia["source_id"], hipparcos["hip"].astype(np.int64)),
        "origin": (np.arange(count + int(keep.sum())) >= count).astype(np.uint32),
        # For matching names and figures, which are listed by their places in that year.
        "towards_2000": seen_in(2000.0),
    }
    row = np.where(missing, count + np.cumsum(keep) - 1, (np.cumsum(kept) - 1)[matched])
    row[(missing & ~keep) | (~missing & ~kept[matched])] = -1
    return stars, {int(hip): int(r) for hip, r in zip(hipparcos["hip"], row) if r >= 0}


# --- Names and figures --------------------------------------------------------


def read_names(stars, by_hip):
    """Names approved by the International Astronomical Union, by star."""
    names = {}
    lost = []
    for line in (SOURCE / "names.txt").read_text(encoding="utf-8").splitlines():
        date = re.search(r"\s\d{4}-\d{2}-\d{2}", line)
        if line[:1] in "#$" or not date:
            continue
        name = line[18:36].strip()
        magnitude, _, hip, _, ra, dec = line[: date.start()].split()[-6:]
        star = by_hip.get(int(hip)) if hip.isdigit() else None
        if star is None:
            at = directions(np.array([float(ra)]), np.array([float(dec)]), np.zeros(1), np.zeros(1), 0)[0]
            gaps = np.linalg.norm(stars["towards_2000"] - at, axis=1)
            near = [i for i in np.nonzero(gaps < 5 * ARCSECOND)[0] if magnitude == "_" or abs(stars["apparent"][i] - float(magnitude)) < 1]
            star = int(min(near, key=lambda i: gaps[i])) if near else None
        if star is None or star in names:
            lost.append(name)
        else:
            names[star] = name
    print(f"Names: {len(names)}; not in the catalogue: {len(lost)}, such as {', '.join(lost[:6])}")
    return names


def read_figures(stars):
    """Constellation figures, joined to the real stars at their corners."""
    eye = np.nonzero(stars["apparent"] < 7.5)[0]
    tree = cKDTree(stars["towards_2000"][eye])
    titles = {f["id"]: f["properties"]["name"] for f in json.loads((SOURCE / "constellations.json").read_text(encoding="utf-8"))["features"]}
    figures = {}
    worst = 0
    for feature in json.loads((SOURCE / "lines.json").read_text(encoding="utf-8"))["features"]:
        lines = figures.setdefault(titles[feature["id"]], [])
        for path in feature["geometry"]["coordinates"]:
            ra, dec = np.array(path, dtype=float).T
            corners = []
            for at in directions(ra, dec, np.zeros(len(ra)), np.zeros(len(ra)), 0):
                near = eye[tree.query_ball_point(at, 0.1 * 3600 * ARCSECOND)]
                if len(near) == 0:
                    near = eye[[tree.query(at)[1]]]
                star = int(near[np.argmin(stars["apparent"][near])])
                worst = max(worst, np.linalg.norm(stars["towards_2000"][star] - at) / ARCSECOND / 3600)
                corners.append(star)
            lines.append(corners)
    print(f"Figures: {len(figures)}, the farthest corner {worst:.2f} degrees from its star")
    return figures


# --- Tiles --------------------------------------------------------------------


def build(stars):
    """The octree, as (key, corner, size, stars) for each node, with the most luminous first."""
    position, distance = stars["position"], stars["distance"]
    # Half a step along each axis at once is the most a star can be moved.
    closest = (np.sqrt(3) / 2 / STEPS) / (MAX_SHIFT * 60 * ARCSECOND)
    inside = np.all((position >= CORNER) & (position < CORNER + ROOT_SIZE), axis=1)
    print(f"Tiles: {np.sum(~inside)} stars lie outside the cube and are left out")
    order = np.argsort(stars["absolute"], kind="stable")
    nodes = []

    def visit(key, corner, size, members):
        # Too close to the Sun for this cube's steps: these go into a smaller cube.
        fine = distance[members] > size * closest
        chosen = np.nonzero(fine)[0]
        if len(members) > MOST_STARS or len(chosen) < len(members):
            chosen = chosen[:NODE_STARS]
        rest = np.ones(len(members), bool)
        rest[chosen] = False
        nodes.append((key, corner, size, members[chosen], members[0], len(members)))
        members = members[rest]
        if len(members) == 0:
            return
        half = size / 2
        side = position[members] >= corner + half
        octant = side[:, 0] + 2 * side[:, 1] + 4 * side[:, 2]
        for i in range(8):
            part = members[octant == i]
            if len(part):
                visit(f"{key}{i}", corner + half * np.array([i & 1, i >> 1 & 1, i >> 2 & 1]), half, part)

    visit("r", CORNER, ROOT_SIZE, order[inside[order]])
    return nodes


def encode(stars, corner, size, members):
    steps = np.clip(np.floor((stars["position"][members] - corner) / size * STEPS), 0, STEPS - 1).astype(np.uint32)
    magnitude = np.clip(np.floor((stars["absolute"][members] + 12) * 64), 0, 2047).astype(np.uint32)
    heat = np.log(np.clip(stars["temperature"][members], 1500, 50000) / 1500) / np.log(50000 / 1500)
    extra = np.stack([magnitude, np.round(heat * 2047).astype(np.uint32), stars["origin"][members]], 1)
    return steps, steps | extra << 21


def main():
    stars, by_hip = combine(read_gaia(), read_hipparcos())
    names, figures = read_names(stars, by_hip), read_figures(stars)

    failures = []
    where = {name: star for star, name in names.items()}
    for name, parsecs in KNOWN.items():
        ours = stars["distance"][where[name]] if name in where else np.nan
        if not abs(ours / parsecs - 1) < 0.05:
            failures.append(f"{name}: {ours:.2f} instead of {parsecs}")
    if failures:
        sys.exit("Wrong distances, nothing written:\n  " + "\n  ".join(failures))
    print(f"All {len(KNOWN)} known distances are right to within 5%")

    nodes = build(stars)
    fresh = PUBLIC.with_name("stars-new")
    shutil.rmtree(fresh, ignore_errors=True)
    (fresh / "ids").mkdir(parents=True)
    listing = {}
    place = np.full(len(stars["distance"]), -1, dtype=np.int64)
    exact = np.zeros((len(place), 3))
    worst = 0
    for number, (key, corner, size, members, brightest, total) in enumerate(nodes):
        steps, words = encode(stars, corner, size, members)
        if len(members):
            words.astype("<u4").tofile(fresh / f"{key}.bin")
            stars["id"][members].astype("<i8").tofile(fresh / f"ids/{key}.bin")
        listing[key] = [len(members), total, round(float(stars["absolute"][brightest]), 2)]
        place[members] = number * MOST_STARS + np.arange(len(members))
        if len(members):
            at = exact[members] = corner + (steps + 0.5) / STEPS * size
            moved = at / np.linalg.norm(at, axis=1, keepdims=True) - stars["position"][members] / stars["distance"][members, None]
            worst = max(worst, np.linalg.norm(moved, axis=1).max() / ARCSECOND / 60)
    count = int(np.sum(place >= 0))
    print(f"{len(nodes)} nodes, {count:,} stars, moved by at most {worst:.3f} arcminutes")
    assert count > STARS * 0.999 and worst < MAX_SHIFT * 1.01

    # Stars with a name or a place in a figure, so they can be used without loading any tiles.
    corners = {star for lines in figures.values() for line in lines for star in line}
    special = sorted(corners | set(names), key=lambda star: stars["absolute"][star])
    row = {star: i for i, star in enumerate(special)}
    keys = [node[0] for node in nodes]
    (fresh / "names.json").write_text(json.dumps({
        # Tile, place in it, position in parsecs from the Sun, absolute magnitude, name.
        "stars": [
            [keys[place[s] // MOST_STARS], int(place[s] % MOST_STARS), *(float(f"{x:.9g}") for x in exact[s]), round(float(stars["absolute"][s]), 2), names.get(s, "")]
            for s in special
        ],
        "figures": {title: [[row[s] for s in line] for line in lines] for title, lines in figures.items()},
    }, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    (fresh / "index.json").write_text(json.dumps({"epoch": EPOCH, "corner": CORNER.tolist(), "size": ROOT_SIZE, "nodes": listing}, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")

    # Only this step writes here, so the old tiles can go once the new ones are in their place.
    old = PUBLIC.with_name("stars-old")
    shutil.rmtree(old, ignore_errors=True)
    try:
        if PUBLIC.exists():
            PUBLIC.rename(old)
        fresh.rename(PUBLIC)
    except PermissionError:
        if old.exists() and not PUBLIC.exists():
            old.rename(PUBLIC)
        sys.exit(f"The new tiles are ready in {fresh.name}, but something such as a development server is using {PUBLIC.name}. Stop it, then rename the folder.")
    shutil.rmtree(old, ignore_errors=True)
    tiles = sum(path.stat().st_size for path in PUBLIC.glob("*.bin"))
    ids = sum(path.stat().st_size for path in (PUBLIC / "ids").glob("*.bin"))
    print(f"Tiles {tiles / 1e6:.0f} MB, identifiers {ids / 1e6:.0f} MB, index {(PUBLIC / 'index.json').stat().st_size / 1e3:.0f} kB, names {(PUBLIC / 'names.json').stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
