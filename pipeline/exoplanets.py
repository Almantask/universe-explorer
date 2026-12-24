"""Planets of other stars, from the NASA Exoplanet Archive. Run it after stars.py and search.py.

Hosts that are too faint for the ten million stars get a few tiles of their own, whose
keys start with x instead of r. Planets are listed by the catalogue number of their star.
"""
import csv
import json
import sys
import urllib.parse

import duckdb
import numpy as np

from common import DATA, ROOT, download
from stars import CORNER, EPOCH, MAX_SHIFT, PUBLIC, ROOT_SIZE, STEPS, TO_GALACTIC, build, directions, encode, gaia_looks

COLUMNS = (
    "pl_name,hostname,gaia_dr3_id,hip_name,ra,dec,sy_dist,sy_gaiamag,cb_flag,pl_orbper,pl_orbsmax,pl_rade,pl_rade_reflink,pl_bmasse,pl_bmassprov,"
    "pl_eqt,pl_orbeccen,pl_orbincl,pl_orblper,pl_orbtper,pl_tranmid,disc_year,discoverymethod,st_rad,st_teff,st_mass"
)
URL = "https://exoplanetarchive.ipac.caltech.edu/TAP/sync?" + urllib.parse.urlencode({"query": f"select {COLUMNS} from pscomppars", "format": "csv"})
OUT = PUBLIC / "planets.json"
METHODS = ["Transit", "Radial Velocity", "Imaging", "Microlensing", "Transit Timing Variations", "Eclipse Timing Variations", "Astrometry", "Orbital Brightness Modulation", "Pulsar Timing", "Pulsation Timing Variations", "Disk Kinematics"]
GREEK = {
    "alf": "Alpha", "bet": "Beta", "gam": "Gamma", "del": "Delta", "eps": "Epsilon", "zet": "Zeta", "eta": "Eta", "tet": "Theta", "iot": "Iota", "kap": "Kappa", "lam": "Lambda", "mu": "Mu",
    "nu": "Nu", "ksi": "Xi", "xi": "Xi", "omi": "Omicron", "pi": "Pi", "rho": "Rho", "sig": "Sigma", "tau": "Tau", "ups": "Upsilon", "phi": "Phi", "chi": "Chi", "psi": "Psi", "ome": "Omega",
}


def number(row, column):
    return float(row[column]) if row[column] else None


def tidy(value, digits=5):
    return None if value is None else float(f"{value:.{digits}g}")


def written_out(host, genitives):
    """51 Peg is 51 Pegasi, and eps Eri is Epsilon Eridani."""
    words = host.split()
    if len(words) < 2 or words[1] not in genitives:
        return ""
    return " ".join([GREEK.get(words[0], words[0]), genitives[words[1]], *words[2:]])


def our_numbers():
    parts = [np.fromfile(path, "<i8") for path in sorted((PUBLIC / "ids").glob("r*.bin"))]
    return set(np.concatenate(parts).tolist())


def planet(row, mass):
    period, axis = number(row, "pl_orbper"), number(row, "pl_orbsmax")
    # Kepler's third law fills in the one from the other.
    if axis is None and period:
        axis = (mass * (period / 365.25) ** 2) ** (1 / 3)
    if period is None and axis:
        period = 365.25 * (axis**3 / mass) ** 0.5
    if not axis:
        return None
    weight, radius = number(row, "pl_bmasse"), number(row, "pl_rade")
    guessed = "CALCULATED" in row["pl_rade_reflink"] or radius is None
    if radius is None:
        radius = 12 if (weight or 0) > 100 else (weight or 1) ** 0.4
    kind = {"Msini": 1, "M-R relationship": 2}.get(row["pl_bmassprov"], 0)
    return [
        row["pl_name"], tidy(period, 9), tidy(axis), min(0.98, number(row, "pl_orbeccen") or 0), tidy(number(row, "pl_orbincl")), tidy(number(row, "pl_orblper")),
        number(row, "pl_orbtper"), number(row, "pl_tranmid"), tidy(radius, 3), int(guessed), tidy(weight, 3), kind, tidy(number(row, "pl_eqt"), 4), int(row["disc_year"]), METHODS.index(row["discoverymethod"]),
    ]


def main():
    path = download(URL, DATA / "exoplanets/planets.csv")
    rows = list(csv.DictReader(path.read_text(encoding="utf-8").splitlines()))
    constellations = json.loads((ROOT / "apps/web/public/search/designations.json").read_text(encoding="utf-8"))["constellations"]
    genitives = {short: genitive for short, (_, genitive) in constellations.items()}
    ours = our_numbers()

    systems, extra = {}, {}
    skipped = {"star never catalogued": 0, "orbit unknown": 0, "distance unknown": 0}
    for row in rows:
        gaia = int(row["gaia_dr3_id"].split()[-1]) if row["gaia_dr3_id"] else 0
        hip = row["hip_name"].split()[1] if row["hip_name"] else ""
        hip = int(hip) if hip.isdigit() else 0
        if gaia in ours:
            key = (0, gaia)
        elif hip in ours:
            key = (1, hip)
        elif not gaia:
            skipped["star never catalogued"] += 1
            continue
        else:
            key = (0, gaia)
            extra.setdefault(gaia, row)
        mass = number(row, "st_mass") or 1
        found = planet(row, mass)
        if found is None:
            skipped["orbit unknown"] += 1
            continue
        host = row["hostname"]
        system = systems.setdefault(key, [key[0], str(key[1]), host, written_out(host, genitives), int(row["cb_flag"] or 0), []])
        system[5].append(found)

    # The hosts that are missing here, from the full Gaia catalogue where it has a good distance for them, and else from the archive.
    db = duckdb.connect()
    db.execute("SET threads = 6; SET memory_limit = '2GB'")
    wanted = [gaia for gaia in extra if (0, gaia) in systems]
    table = db.execute(f"SELECT * FROM read_parquet('{(DATA / 'stars-all/*.parquet').as_posix()}') WHERE source_id IN (SELECT unnest(?))", [wanted]).fetchnumpy()
    table = {name: np.ma.filled(values.astype(float), np.nan) if name != "source_id" else np.asarray(values) for name, values in table.items()}
    visual, temperature = gaia_looks(table["g"], table["colour"])
    distance = 1000 / table["parallax"]
    towards = directions(table["ra"] / 1e7, table["dec"] / 1e7, table["pmra"], table["pmdec"], EPOCH - 2017.5)
    known = set(table["source_id"].tolist())
    print(f"{len(wanted):,} hosts are not among the ten million stars, {len(known):,} of them in the full catalogue")
    added = {"id": [], "towards": [], "distance": [], "apparent": [], "temperature": []}
    for gaia in wanted:
        row = extra[gaia]
        if gaia in known:
            continue
        parsecs, magnitude = number(row, "sy_dist"), number(row, "sy_gaiamag")
        if not parsecs or magnitude is None:
            skipped["distance unknown"] += len(systems.pop((0, gaia))[5])
            continue
        still = np.zeros(1)
        added["id"].append(gaia)
        added["towards"].append(directions(np.array([number(row, "ra")]), np.array([number(row, "dec")]), still, still, 0)[0])
        added["distance"].append(parsecs)
        added["apparent"].append(magnitude)
        added["temperature"].append(number(row, "st_teff") or 5000)
    distance = np.concatenate([distance, added["distance"]])
    apparent = np.concatenate([visual, added["apparent"]])
    stars = {
        "position": (np.concatenate([towards, np.array(added["towards"]).reshape(-1, 3)]) @ TO_GALACTIC.T) * distance[:, None],
        "distance": distance,
        "absolute": apparent - 5 * np.log10(distance / 10),
        "temperature": np.concatenate([temperature, added["temperature"]]),
        "id": np.concatenate([table["source_id"], np.array(added["id"], dtype=np.int64)]),
        "origin": np.zeros(len(distance), np.uint32),
    }

    index = json.loads((PUBLIC / "index.json").read_text(encoding="utf-8"))
    assert index["epoch"] == EPOCH and index["size"] == ROOT_SIZE and index["corner"] == CORNER.tolist()
    index["nodes"] = {key: value for key, value in index["nodes"].items() if key[0] == "r"}
    for old in [*PUBLIC.glob("x*.bin"), *(PUBLIC / "ids").glob("x*.bin")]:
        old.unlink()
    placed, worst = 0, 0
    for key, corner, size, members, brightest, total in build(stars):
        key = f"x{key[1:]}"
        steps, words = encode(stars, corner, size, members)
        if len(members):
            words.astype("<u4").tofile(PUBLIC / f"{key}.bin")
            stars["id"][members].astype("<i8").tofile(PUBLIC / f"ids/{key}.bin")
            at = corner + (steps + 0.5) / STEPS * size
            moved = at / np.linalg.norm(at, axis=1, keepdims=True) - stars["position"][members] / stars["distance"][members, None]
            worst = max(worst, np.degrees(np.linalg.norm(moved, axis=1).max()) * 60)
        index["nodes"][key] = [len(members), total, round(float(stars["absolute"][brightest]), 2)]
        placed += len(members)
    if placed != len(distance) or worst > MAX_SHIFT * 1.01:
        sys.exit(f"{placed} of {len(distance)} stars placed, moved by up to {worst} arcminutes")
    (PUBLIC / "index.json").write_text(json.dumps(index, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")

    for system in systems.values():
        # From the inside out.
        system[5].sort(key=lambda found: found[2])
    listing = sorted(systems.values(), key=lambda system: system[2])
    OUT.write_text(json.dumps(listing, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    planets = sum(len(system[5]) for system in listing)
    print(f"{planets:,} planets of {len(listing):,} stars, {placed:,} stars added in {sum(key[0] == 'x' for key in index['nodes'])} tiles; left out: {skipped}")
    print(f"{OUT.stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
