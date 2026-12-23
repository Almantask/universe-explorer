"""Turns the downloaded galaxies into tiles and names for the app.

Tiles form an octree, as for the stars (see stars.py), but each node holds a fair
sample of all galaxies in its cube rather than the brightest. Any set of nodes then
shows the true pattern, only more or less finely.

A galaxy takes 12 bytes, as three little-endian 32-bit numbers. The low 21 bits of
each are its position in the cube along x, y and z, in megaparsecs from the Sun along
the axes of the sky (ICRS). The high 11 bits are:
  1. diameter, on a logarithmic scale from 0.1 to 1,000 kiloparsecs
  2. colour, 10 bits from blue to red, and a top bit for galaxies without a disc
  3. where it comes from, 3 bits (see KINDS), then 8 bits for the way its axis points
"""
import csv
import json
import re
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from astropy import units
from astropy.cosmology import Planck18
from astropy.io import fits
from scipy.spatial import cKDTree

from common import DATA, ROOT
from stars import ARCSECOND, STEPS, TO_GALACTIC, native

SOURCE = DATA / "galaxies"
PUBLIC = ROOT / "apps/web/public/galaxies"
SEARCH = ROOT / "apps/web/public/search/galaxies.json"

NEARBY, BRIGHT, RED, BUSY, QUASAR = range(5)
KINDS = {"BGS_ANY": BRIGHT, "LRG": RED, "ELG_LOPnotqso": BUSY, "QSO": QUASAR}

ROOT_SIZE = 21000.0
# A third of the way along, for the same reason as the stars.
CORNER = np.full(3, -ROOT_SIZE / 3)
NODE_GALAXIES = 16384
MOST_GALAXIES = 24576
# Seen from the Sun, rounding may shift a galaxy by at most this many arcminutes.
MAX_SHIFT = 0.1

LIGHT = 299792.458
# The Sun's motion against the microwave background: km/s, and where to in galactic degrees. Planck 2018.
SUN_SPEED, SUN_TOWARDS = 369.82, (264.021, 48.253)
# A measured distance is used while its error is below this many megaparsecs. Beyond that the
# speed says more: motions within groups blur it by about as much.
SPEED_ERROR = 5.0
# Speeds below this, in km/s, say little about distance.
SLOW = 3000

# Published distances in megaparsecs, to check the result against before anything is written.
KNOWN = {
    "Andromeda Galaxy": 0.77, "Triangulum Galaxy": 0.86, "Large Magellanic Cloud": 0.0496, "Small Magellanic Cloud": 0.0625, "Messier 32": 0.78,
    "Bode's Galaxy": 3.63, "Cigar Galaxy": 3.6, "Sombrero Galaxy": 9.55, "Whirlpool Galaxy": 8.4, "Messier 106": 7.58, "Messier 87": 16.7, "Messier 86": 16.5,
}
# Measured distances of near galaxies that Cosmicflows-4 leaves out, in megaparsecs. McConnachie 2012, and Tully et al. 2009 for Circinus.
ALSO_MEASURED = {
    "ESO 351-030": 0.086, "ESO 356-004": 0.147, "PGC 88608": 0.086, "PGC 143": 0.933, "NGC 3109": 1.300, "UGC 5373": 1.426, "PGC 29653": 1.432,
    "IC 3104": 2.270, "ESO 97-013": 4.2,
}
# Where the distance of a galaxy with a name comes from. The app has the same list.
MEASURED, SPEED, OTHER_PAPER, REDSHIFT, NEIGHBOURS = range(5)
# Better known by these names than by the first one listed.
FIRST_NAMES = {"NGC 253": "Sculptor Galaxy", "ESO 351-030": "Sculptor Dwarf", "ESO 356-004": "Fornax Dwarf", "PGC 88608": "Sextans Dwarf"}
# The galaxy in the middle of each. The name of a cluster is shown there.
CLUSTERS = {
    "Virgo Cluster": "NGC 4486", "Fornax Cluster": "NGC 1399", "Antlia Cluster": "NGC 3268", "Centaurus Cluster": "NGC 4696",
    "Hydra Cluster": "NGC 3311", "Perseus Cluster": "NGC 1275", "Leo Cluster": "NGC 3842", "Coma Cluster": "NGC 4889",
    "Stephan's Quintet": "NGC 7319", "Seyfert's Sextet": "NGC 6027",
}


# --- Distances ----------------------------------------------------------------


def towards(ra, dec):
    """Unit vectors on the sky, from degrees."""
    a, d = np.radians(ra), np.radians(dec)
    return np.stack([np.cos(d) * np.cos(a), np.cos(d) * np.sin(a), np.sin(d)], -1)


def without_sun(z, direction):
    """Redshift as seen by someone at rest against the microwave background."""
    longitude, latitude = np.radians(SUN_TOWARDS)
    motion = np.array([np.cos(latitude) * np.cos(longitude), np.cos(latitude) * np.sin(longitude), np.sin(latitude)]) @ TO_GALACTIC
    return (1 + z) * (1 + direction @ motion * SUN_SPEED / LIGHT) - 1


_z = np.concatenate([np.linspace(0, 0.1, 2001), np.linspace(0.1, 4, 8001)[1:]])
_reach = Planck18.comoving_distance(_z).to_value(units.Mpc)


def distance_at(z):
    """Megaparsecs to where a galaxy of this redshift is now, in the universe Planck measured."""
    return np.interp(z, _z, _reach)


# --- Reading the catalogues ---------------------------------------------------


def read_desi():
    """All galaxies and quasars of DESI, each once."""
    def read(name, cap):
        kind = KINDS[name]
        with fits.open(SOURCE / f"desi-{name}-{cap}.fits") as file:
            rows = file[1].data
            part = {column.lower(): native(rows[column]) for column in ("TARGETID", "RA", "DEC", "Z")}
            part["kind"] = np.full(len(rows), kind)
            for band, column in (("red", "flux_r_dered"), ("green", "flux_g_dered")):
                part[band] = native(rows[column]).astype(float) if kind == BRIGHT else np.full(len(rows), np.nan)
        return part

    with ThreadPoolExecutor(4) as pool:
        parts = list(pool.map(read, *zip(*[(name, cap) for name in KINDS for cap in ("NGC", "SGC")])))
    table = {name: np.concatenate([part[name] for part in parts]) for name in parts[0]}
    # Some were picked for two reasons. A quasar's redshift is the most certain, so those win.
    order = np.lexsort((-table["kind"], table["targetid"]))
    first = np.ones(len(order), bool)
    first[1:] = np.diff(table["targetid"][order]) != 0
    table = {name: values[np.sort(order[first])] for name, values in table.items()}
    table["towards"] = towards(table["ra"], table["dec"])
    table["z"] = without_sun(table["z"], table["towards"])
    table["distance"] = distance_at(table["z"])

    # Size and colour from the light, as it would be without the stretching of light by the expansion.
    with np.errstate(invalid="ignore", divide="ignore"):
        apparent = 22.5 - 2.5 * np.log10(table["red"])
        absolute = apparent - 5 * np.log10(table["distance"] * (1 + table["z"])) - 25 - table["z"]
        colour = 2.5 * np.log10(table["red"] / table["green"]) / (1 + 2.9 * table["z"])
    bright = table["kind"] == BRIGHT
    # The others come without brightness, so they get what is usual for their kind.
    usual = {RED: (55, 0.8), BUSY: (18, 0.15), QUASAR: (40, 0.5)}
    table["diameter"] = np.where(bright, 25 * 10 ** (-0.16 * (absolute + 21)), 0)
    table["colour"] = np.where(bright, colour, 0)
    for kind, (diameter, tint) in usual.items():
        rows = table["kind"] == kind
        table["diameter"][rows], table["colour"][rows] = diameter, tint
    table["plain"] = np.where(bright, colour > 0.65, table["kind"] != BUSY)
    print(f"DESI: {len(order):,} rows, {len(table['z']):,} different galaxies")
    return table


def number(text):
    return float(text) if text.strip() else np.nan


def read_measured():
    """Cosmicflows-4: near galaxies whose distance was measured, by number in the Principal Galaxies Catalogue."""
    lines = [line.split("\t") for line in (SOURCE / "cosmicflows4.tsv").read_text(encoding="utf-8").splitlines() if line and line[0] != "#"]
    names, rows = lines[0], lines[3:]
    table = {name.strip(): np.array([number(row[i]) for row in rows]) for i, name in enumerate(names)}
    print(f"Cosmicflows-4: {len(rows):,} galaxies")
    return table


def sexagesimal(text, scale=1):
    sign = -1 if text.startswith("-") else 1
    whole, minutes, seconds = (abs(float(part)) for part in text.split(":"))
    return sign * scale * (whole + minutes / 60 + seconds / 3600)


def read_named():
    """Galaxies from the New General Catalogue and its additions, with their names, shapes and speeds."""
    constellations = {f["id"]: f["properties"]["name"] for f in json.loads((DATA / "stars/constellations.json").read_text(encoding="utf-8"))["features"]}
    found = []
    for file in ("ngc.csv", "ngc-addendum.csv"):
        for row in csv.DictReader((SOURCE / file).open(encoding="utf-8"), delimiter=";"):
            # Pairs and groups are left out: the galaxies in them have entries of their own.
            if row["Type"] != "G":
                continue
            code = re.fullmatch(r"(NGC|IC)0*(\d+)\s*(.*)", row["Name"])
            listed = " ".join(part for part in code.groups() if part) if code else re.sub(r"^([A-Z]+)0*", r"\1 ", row["Name"])
            # "Virgo Galaxy" is hardly ever used for Messier 87.
            common = [name.strip().replace("Virgo Galaxy", "Virgo A") for name in row["Common names"].split(",") if name.strip()]
            common = ([FIRST_NAMES[listed]] if listed in FIRST_NAMES else []) + common
            messier = f"Messier {int(row['M'])}" if row["M"] else ""
            pgc = re.search(r"PGC 0*(\d+)", row["Identifiers"])
            hubble = row["Hubble"]
            # Nicknames such as "Coma Pinwheel" are less well known than a Messier number.
            nickname = common and messier and not re.search(r"Galax|Cloud", common[0])
            names = [messier, *common, listed] if nickname else [*common, messier, listed]
            found.append({
                "names": [name for name in names if name],
                "famous": bool(common or messier),
                "pgc": int(pgc.group(1)) if pgc else 0,
                "ra": sexagesimal(row["RA"], 15),
                "dec": sexagesimal(row["Dec"]),
                "major": number(row["MajAx"]),
                "minor": number(row["MinAx"]),
                "angle": number(row["PosAng"]),
                "plain": bool(re.match(r"E|S0", hubble)),
                "colour": next((tint for start, tint in (("E", 0.78), ("S0", 0.75), ("SBm", 0.3), ("Sm", 0.3), ("I", 0.3), ("Sd", 0.35), ("SBd", 0.35), ("SBc", 0.45), ("Sc", 0.45), ("SABc", 0.45), ("Sbc", 0.5), ("Sa", 0.65)) if hubble.startswith(start)), 0.55),
                "z": number(row["Redshift"]),
                "constellation": constellations.get(row["Const"], "Serpens" if row["Const"].startswith("Se") else ""),
            })
    print(f"OpenNGC: {len(found):,} galaxies")
    return found


# --- Putting them together ----------------------------------------------------


def nearby(measured, named):
    """Near galaxies from both lists. Each has a distance from the best source for it."""
    direction = towards(measured["RAJ2000"], measured["DEJ2000"])
    speed = measured["Vcmb"]
    z = speed / LIGHT
    ruler = 10 ** (measured["DM"] / 5 - 5) / (1 + z)
    error = 0.4605 * ruler * measured["e_DM"]
    use = (error < SPEED_ERROR) | (speed < 1000)
    distance = np.where(use, ruler, distance_at(np.maximum(z, 0)))
    print(f"  {np.sum(use):,} at their measured distance, {np.sum(~use):,} by speed, which is more exact that far out")

    early = np.isfinite(measured["DMfp"]) | np.isfinite(measured["DMsbf"])
    small = ruler < 12
    table = {
        "towards": direction, "distance": distance, "z": z, "pgc": measured["PGC"].astype(np.int64), "plain": early,
        # Usual sizes, until something better is known. Near galaxies without another name are nearly all dwarfs.
        "diameter": np.where(small, 3.0, np.where(early, 35.0, 25.0)), "colour": np.where(early, 0.78, 0.5),
    }
    row_of = {int(pgc): row for row, pgc in enumerate(table["pgc"])}
    normal = np.full((len(z), 3), np.nan)

    added, lost, by_neighbours = [], [], 0
    settled = use & (speed < SLOW)
    sky = cKDTree(direction[settled])
    names = {}
    for galaxy in named:
        at = towards(galaxy["ra"], galaxy["dec"])
        row = row_of.get(galaxy["pgc"])
        if row is not None:
            far = distance[row]
            origin = MEASURED if use[row] else SPEED
        elif galaxy["names"][-1] in ALSO_MEASURED:
            far = ALSO_MEASURED[galaxy["names"][-1]]
            origin = OTHER_PAPER
            row = len(z) + len(added)
            added.append({"towards": at, "distance": far, "z": 0.0, "pgc": galaxy["pgc"]})
        else:
            if not np.isfinite(galaxy["z"]):
                lost.append(galaxy["names"][-1])
                continue
            shift = float(without_sun(galaxy["z"], at))
            far = float(distance_at(max(shift, 0)))
            origin = REDSHIFT
            if shift * LIGHT < SLOW:
                # It may even be coming towards us, as some in the Virgo Cluster are. Its neighbours tell where it is.
                _, near = sky.query(at, k=12, distance_upper_bound=np.radians(3))
                near = near[near < sky.n]
                near = near[np.abs(speed[settled][near] - shift * LIGHT) < 1500]
                if len(near) >= 3:
                    far = float(np.median(distance[settled][near]))
                    by_neighbours += 1
                    origin = NEIGHBOURS
                elif shift * LIGHT < 500:
                    lost.append(galaxy["names"][-1])
                    continue
            row = len(z) + len(added)
            added.append({"towards": at, "distance": far, "z": shift, "pgc": galaxy["pgc"]})
        if row in names:
            continue
        names[row] = galaxy
        galaxy["origin"] = origin
        galaxy["diameter"] = float(np.clip(np.radians(galaxy["major"] / 60) * far * 1000, 0.3, 300))
        galaxy["normal"] = axis_of(at, galaxy)
    print(f"  {len(added):,} more by name, {by_neighbours} of them placed by their neighbours; {len(lost)} have no known distance, such as {', '.join(lost[:4])}")

    for name in ("towards", "distance", "z", "pgc"):
        table[name] = np.concatenate([table[name], np.array([galaxy[name] for galaxy in added])])
    for name, value in (("plain", False), ("diameter", 0.0), ("colour", 0.0)):
        table[name] = np.concatenate([table[name], np.full(len(added), value)])
    table["normal"] = np.concatenate([normal, np.full((len(added), 3), np.nan)])
    for row, galaxy in names.items():
        for name in ("plain", "diameter", "colour", "normal"):
            table[name][row] = galaxy[name]
    table["kind"] = np.full(len(table["z"]), NEARBY)
    table["pgc"] = table["pgc"].astype(np.int64)
    return table, names


def axis_of(at, galaxy):
    """Which way a galaxy's axis points, from how flat and at what angle it looks. Which side is nearer cannot be seen; for Andromeda this is right."""
    if not np.isfinite(galaxy["minor"]) or not np.isfinite(galaxy["angle"]) or galaxy["major"] <= 0:
        return np.full(3, np.nan)
    # How thick they are seen from the side.
    thick = 0.6 if galaxy["plain"] else 0.2
    flat = np.clip(galaxy["minor"] / galaxy["major"], thick, 1)
    facing = np.sqrt((flat**2 - thick**2) / (1 - thick**2))
    east = np.cross([0, 0, 1], at)
    east /= np.linalg.norm(east)
    north = np.cross(at, east)
    angle = np.radians(galaxy["angle"])
    across = np.cos(angle) * east - np.sin(angle) * north
    return -facing * at + np.sqrt(1 - facing**2) * across


def combine(desi, near, random):
    """One list in random order, leaving out DESI's copy of galaxies that are also in the near list. Also says where the near ones went."""
    radius = 8 * ARCSECOND
    candidates = np.nonzero(desi["z"] < near["z"].max() + 0.01)[0]
    gaps, found = cKDTree(desi["towards"][candidates]).query(near["towards"], distance_upper_bound=radius, workers=4)
    rows = np.nonzero(np.isfinite(gaps))[0]
    theirs = candidates[found[rows]]
    same = np.abs(desi["z"][theirs] - near["z"][rows]) * LIGHT < 600
    rows, theirs = rows[same], theirs[same]
    # DESI measured their light, which beats a usual size.
    plain_guess = np.ones(len(near["z"]), bool)
    plain_guess[list(near["names"])] = False
    better = plain_guess[rows]
    for name in ("diameter", "colour"):
        near[name][rows[better]] = desi[name][theirs[better]]
    keep = np.ones(len(desi["z"]), bool)
    keep[theirs] = False
    print(f"Together: {np.sum(~keep):,} near galaxies are in DESI too")
    galaxies = {name: np.concatenate([near[name], desi[name][keep]]) for name in ("towards", "distance", "kind", "diameter", "colour", "plain")}
    galaxies["normal"] = np.concatenate([near["normal"], np.full((int(keep.sum()), 3), np.nan)])
    # In random order, the first of any group are a fair sample of it.
    order = random.permutation(len(galaxies["distance"]))
    galaxies = {name: values[order] for name, values in galaxies.items()}
    galaxies["position"] = galaxies["towards"] * galaxies["distance"][:, None]
    went = np.empty(len(order), dtype=np.int64)
    went[order] = np.arange(len(order))
    return galaxies, went[: len(near["z"])]


# --- Tiles --------------------------------------------------------------------


def axes():
    """256 directions spread evenly over half a sphere. The app has the same list."""
    i = np.arange(256)
    z = (i + 0.5) / 256
    turn = i * np.pi * (3 - np.sqrt(5))
    flat = np.sqrt(1 - z**2)
    return np.stack([flat * np.cos(turn), flat * np.sin(turn), z], 1)


def looks(galaxies, random):
    """The high bits of the three numbers for each galaxy."""
    size = np.round(np.log10(np.clip(galaxies["diameter"], 0.1, 1000) / 0.1) / 4 * 2047).astype(np.uint32)
    colour = np.round(np.clip(galaxies["colour"], 0, 1) * 1023).astype(np.uint32) | galaxies["plain"].astype(np.uint32) << 10
    # Most have never been seen sharply enough to tell, and point any way at all.
    axis = random.integers(0, 256, len(size))
    known = np.nonzero(np.isfinite(galaxies["normal"][:, 0]))[0]
    axis[known] = np.argmax(np.abs(galaxies["normal"][known] @ axes().T), axis=1)
    return np.stack([size, colour, galaxies["kind"].astype(np.uint32) | axis.astype(np.uint32) << 3], 1)


def build(position, distance):
    """The octree, as (key, corner, size, members, total) for each node."""
    closest = (np.sqrt(3) / 2 / STEPS) / (MAX_SHIFT * 60 * ARCSECOND)
    assert np.all((position >= CORNER) & (position < CORNER + ROOT_SIZE)), "some galaxies lie outside the cube"
    nodes = []

    def visit(key, corner, size, members):
        # Too close to the Sun for this cube's steps: these go into a smaller cube.
        chosen = np.nonzero(distance[members] > size * closest)[0]
        if len(members) > MOST_GALAXIES or len(chosen) < len(members):
            chosen = chosen[:NODE_GALAXIES]
        rest = np.ones(len(members), bool)
        rest[chosen] = False
        nodes.append((key, corner, size, members[chosen], len(members)))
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

    visit("r", CORNER, ROOT_SIZE, np.arange(len(position)))
    return nodes


def write(path, content):
    path.write_text(json.dumps(content, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"{path.name}: {path.stat().st_size / 1e3:.0f} kB")


def main():
    random = np.random.default_rng(20261223)
    near, names = nearby(read_measured(), read_named())
    near["names"] = names
    galaxies, went = combine(read_desi(), near, random)
    count = len(galaxies["distance"])
    unnamed = np.array([went[row] for row, pgc in enumerate(near["pgc"]) if row not in names and pgc > 0])
    pgc_of = dict(zip(went, near["pgc"]))
    names = {int(went[row]): galaxy for row, galaxy in names.items()}
    where = {name: row for row, galaxy in reversed(names.items()) for name in galaxy["names"]}

    failures = [f"{name}: {galaxies['distance'][where[name]]:.3f} instead of {known}" if name in where else f"{name} is missing"
                for name, known in KNOWN.items() if name not in where or abs(galaxies["distance"][where[name]] / known - 1) > 0.05]
    if failures:
        sys.exit("Wrong distances, nothing written:\n  " + "\n  ".join(failures))
    print(f"All {len(KNOWN)} known distances are right to within 5%")

    high = looks(galaxies, random)
    nodes = build(galaxies["position"], galaxies["distance"])
    fresh = PUBLIC.with_name("galaxies-new")
    shutil.rmtree(fresh, ignore_errors=True)
    fresh.mkdir(parents=True)
    listing = {key: [len(members), within] for key, _, _, members, within in nodes}
    total = sum(here for here, _ in listing.values())
    place = np.zeros((count, 2), dtype=np.int64)
    exact = np.zeros((count, 3))

    def save(index):
        """Writes one tile. Says how far its galaxies moved, seen from the Sun."""
        key, corner, size, members, _ = nodes[index]
        if not len(members):
            return 0
        steps = np.clip(np.floor((galaxies["position"][members] - corner) / size * STEPS), 0, STEPS - 1).astype(np.uint32)
        (fresh / f"{key}.bin").write_bytes((steps | high[members] << 21).astype("<u4").tobytes())
        place[members] = np.stack([np.full(len(members), index), np.arange(len(members))], 1)
        at = exact[members] = corner + (steps + 0.5) / STEPS * size
        return np.linalg.norm(at / np.linalg.norm(at, axis=1, keepdims=True) - galaxies["towards"][members], axis=1).max()

    with ThreadPoolExecutor(4) as pool:
        worst = max(pool.map(save, range(len(nodes)))) / ARCSECOND / 60
    print(f"{len(nodes)} nodes, {total:,} galaxies, moved by at most {worst:.3f} arcminutes")
    assert total == count and count > 11_200_000 and worst < MAX_SHIFT * 1.01

    keys = [node[0] for node in nodes]
    def row(member):
        galaxy = names[member]
        return [
            galaxy["names"][0], galaxy["names"][1:], galaxy["constellation"], keys[place[member, 0]], int(place[member, 1]),
            *(float(f"{x:.9g}") for x in exact[member]), *(int(bits) for bits in high[member]), galaxy["origin"],
        ]
    # The largest on the sky first: those are the ones people look for.
    listed = sorted(names, key=lambda member: -np.nan_to_num(names[member]["major"]))
    write(fresh / "names.json", {
        # Name, other names, constellation, tile, place in it, megaparsecs from the Sun, the high bits as above, and where the distance comes from.
        "galaxies": [row(member) for member in listed if names[member]["famous"]],
        "clusters": [[name, *(float(f"{x:.6g}") for x in exact[where[middle]])] for name, middle in CLUSTERS.items()],
    })
    SEARCH.parent.mkdir(parents=True, exist_ok=True)
    write(SEARCH, [row(member) for member in listed if not names[member]["famous"]])
    write(fresh / "index.json", {"corner": CORNER.tolist(), "size": ROOT_SIZE, "nodes": listing})
    # Numbers of the near galaxies without a name: 32768 times the tile, plus the place in it, and the number.
    pairs = np.stack([place[unnamed, 0] * 32768 + place[unnamed, 1], [pgc_of[member] for member in unnamed]], 1)
    pairs[np.argsort(pairs[:, 0])].astype("<u4").tofile(fresh / "numbers.bin")

    # The background picture is made separately, by background.py.
    if (PUBLIC / "background.jpg").exists():
        shutil.copy(PUBLIC / "background.jpg", fresh)
    old = PUBLIC.with_name("galaxies-old")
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
    print(f"Tiles {sum(path.stat().st_size for path in PUBLIC.glob('*.bin')) / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
