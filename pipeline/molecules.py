"""Packs what has thousands of atoms for the page: glass, sap, and the proteins of leaves and hair.

Usage: python pipeline/molecules.py [glass|leaf|petal|hair ...]

Run simulate.py first. Each file has three whole numbers for each atom, its place in thousandths of a
nanometre, and then one byte for each that says which kind it is. The first atom is the one the zoom ends at.
Writes apps/web/public/things/*.bin, and apps/web/src/molecules.json with everything else there is to know.
"""

import gzip
import json
import shlex
import sys

import numpy as np
from scipy.spatial import cKDTree

from common import DATA, ROOT, download

OUT = ROOT / "apps/web/public/things"
INDEX = ROOT / "apps/web/src/molecules.json"
SLOPE = np.tan(np.radians(25))


def pack(name, elements, parts, at, first, sides, depth, density=None, single=False):
    """Everything is moved so that the atom called `first` is in the corner, at the bottom of the opening."""
    sides = np.asarray(sides, float)
    at = np.asarray(at, float) - at[first]
    if not single:
        # Into the one block that starts there.
        shares = at @ np.linalg.inv(sides)
        at = (shares - np.floor(shares + 1e-9)) @ sides
    order = np.concatenate([[first], np.delete(np.arange(len(at)), first)])
    whole = np.round(at[order] * 1000)
    assert np.abs(whole).max() < 32768
    names = [(str(elements[i]), str(parts[i])) if parts is not None else (str(elements[i]),) for i in order]
    kinds = sorted(set(names))
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.bin"
    path.write_bytes(whole.astype("<i2").tobytes() + bytes(kinds.index(kind) for kind in names))
    # Copies all around, so that neighbours across a border count too.
    around = at if single else np.concatenate([at + np.array([i, j, k]) @ sides for i in (0, -1, 1) for j in (0, -1, 1) for k in (0, -1, 1)])
    gaps = cKDTree(around).query(at, k=2)[0][:, 1]
    density = density or len(at) / abs(np.linalg.det(sides))
    about = {
        "sides": np.round(sides, 5).tolist(),
        "nearest": round(float(gaps.min()), 4),
        "depth": depth,
        "density": round(float(density), 2),
        **({"single": True} if single else {}),
        "atoms": [[names[0][0], 0, 0, 0, *names[0][1:]]],
        "count": len(at),
        "file": path.name,
        "kinds": [list(kind) for kind in kinds],
    }
    print(f"{path.name}: {len(at)} atoms, {path.stat().st_size / 1000:.0f} kB, {density:.1f} in a cubic nanometre, shortest distance {gaps.min():.4f} nm; first {names[0]}, its neighbour at {gaps[first]:.4f} nm")
    return {name: about}


def glass():
    block = np.load(DATA / "simulated/glass.npz")
    elements, at, side = block["elements"], block["at"], float(block["side"])
    # A silicon atom with four oxygens around it, like nearly all of them.
    tree = cKDTree(at[elements == "O"], boxsize=side)
    counts = np.array([len(near) for near in tree.query_ball_point(at, 0.2)])
    first = int(np.flatnonzero((elements == "Si") & (counts == 4))[0])
    return pack("glass", elements, None, at, first, np.eye(3) * side, 0.5)


def petal():
    block = np.load(DATA / "simulated/sap.npz")
    elements, parts, at, side = block["elements"], block["parts"], block["at"], float(block["side"])
    pigment = np.flatnonzero(parts == "pigment")
    # The one oxygen that is part of a ring has two carbons, and no hydrogen.
    beside = {i: [elements[j] for j in pigment if j != i and np.linalg.norm(at[i] - at[j]) < 0.16] for i in pigment if elements[i] == "O"}
    first = next(i for i, near in beside.items() if near == ["C", "C"])
    return pack("petal", elements, parts, at, first, np.eye(3) * side, 0.9)


def structure(entry):
    """The atoms of an entry in the Protein Data Bank, as rows with the names of their columns."""
    path = download(f"https://files.rcsb.org/download/{entry}.cif.gz", DATA / f"molecules/{entry}.cif.gz")
    with gzip.open(path, "rt", encoding="utf-8") as file:
        text = file.read()
    lines = text[text.index("loop_\n_atom_site.") :].split("\n#")[0].splitlines()[1:]
    names = [line.strip().split(".")[1] for line in lines if line.startswith("_atom_site.")]
    # Names of atoms such as "O5'" are in quotes.
    rows = [shlex.split(line) if '"' in line else line.split() for line in lines if line.startswith(("ATOM", "HETATM"))]
    atoms = [dict(zip(names, row)) for row in rows]
    # Where part of the molecule was seen in two places, keep the first.
    return [atom for atom in atoms if atom["label_alt_id"] in (".", "A")]


def places(atoms):
    return np.array([[float(atom[f"Cartn_{axis}"]) for axis in "xyz"] for atom in atoms]) / 10


PARTS = {
    **dict.fromkeys(["CLA", "CHL", "PHO"], "chlorophyll"),
    **dict.fromkeys(["LUT", "BCR", "XAT", "NEX"], "carotene"),
    **dict.fromkeys(["LHG", "LMG", "DGD", "SQD"], "fat"),
    **dict.fromkeys(["PL9", "HEM"], "carrier of electrons"),
    "OEX": "group that splits water",
    "HOH": "water",
}


def leaf():
    """Photosystem II of a pea, with all the chlorophyll around it that catches light for it (Su et al. 2017)."""
    atoms = structure("5XNL")
    at = places(atoms)
    at -= at.mean(0)
    # Its flat sides lie along the membranes. Those are seen from their edge in the picture around it, 14 degrees from level.
    # Turning it by half a turn puts it onto itself, so its shape says which way is which: longest along the membrane.
    spread, axes = np.linalg.eigh(np.cov(at.T))
    print("reaches", np.round(np.ptp(at @ axes, axis=0), 1), "nm along its own axes, spread", np.round(np.sqrt(spread), 1))
    proteins = np.array([atom["group_PDB"] == "ATOM" for atom in atoms])
    rings = [i for i, atom in enumerate(atoms) if atom["type_symbol"] == "MG"]
    tree = cKDTree(at)
    # The planes of the chlorophylls stand upright in the membrane, so its normal is the direction most of them avoid.
    normals = []
    for i in rings:
        near = [j for j in tree.query_ball_point(at[i], 0.23) if atoms[j]["type_symbol"] == "N" and atoms[j]["auth_comp_id"] in ("CLA", "CHL")]
        plane = at[near] - at[near].mean(0)
        normals.append(np.linalg.svd(plane)[2][2])
    normals = np.array(normals)
    _, frame = np.linalg.eigh(normals.T @ normals)
    up = frame[:, 0]
    print("planes of the chlorophylls against the membrane:", np.round(np.degrees(np.arccos(np.abs(normals @ up))).mean(), 1), "degrees on average")
    flat = at - np.outer(at @ up, up)
    _, own = np.linalg.eigh(np.cov(flat.T))
    long = own[:, 2]
    side = np.cross(long, up)
    tilt = np.radians(14)
    turn = np.stack([long, up, side], 1) @ np.array([[np.cos(tilt), np.sin(tilt), 0], [-np.sin(tilt), np.cos(tilt), 0], [0, 0, 1]])
    if np.linalg.det(turn) < 0:
        turn[:, 2] *= -1
    at = at @ turn
    print("reaches", np.round(np.ptp(at @ np.linalg.inv(np.array([[np.cos(tilt), np.sin(tilt), 0], [-np.sin(tilt), np.cos(tilt), 0], [0, 0, 1]])), axis=0), 1), "nm: along the membrane, across it, and into the picture")
    # End at a chlorophyll of the core that faces the camera, near the middle.
    facing = np.abs(normals @ turn[:, 2])
    choice = [(np.linalg.norm(at[i] * (1, 1, 0.6)) + 12 * (1 - facing[n]), i, n) for n, i in enumerate(rings) if atoms[i]["auth_comp_id"] == "CLA" and facing[n] > 0.85]
    _, first, n = min(choice)
    print("ends at", atoms[first]["auth_comp_id"], atoms[first]["auth_asym_id"], atoms[first]["auth_seq_id"], "facing", round(float(facing[n]), 2), "at", np.round(at[first], 1))
    parts = np.array([PARTS.get(atom["auth_comp_id"], "protein") for atom in atoms])
    elements = np.array([atom["type_symbol"].capitalize() for atom in atoms])
    return pack("leaf", elements, parts, at, first, np.eye(3) * 40, 1.2, density=45, single=True)


def hair():
    """Keratins 5 and 14, as they are packed in their crystal (Lee et al. 2012). The whole crystal follows from one piece by symmetry."""
    atoms = structure("3TNU")
    a, c = 15.0991, 14.1623
    sides = np.array([[a, 0, 0], [-a / 2, a * np.sqrt(3) / 2, 0], [0, 0, c]])
    shares = places(atoms) @ np.linalg.inv(sides)
    x, y, z = shares.T
    # Space group R32: three turns, each also upside down, and all of that in three places.
    turned = [(x, y, z), (-y, x - y, z), (y - x, -x, z), (y, x, -z), (x - y, -y, -z), (-x, y - x, -z)]
    copies = [np.stack(one, 1) + shift for one in turned for shift in ((0, 0, 0), (2 / 3, 1 / 3, 1 / 3), (1 / 3, 2 / 3, 2 / 3))]
    at = np.concatenate(copies) @ sides
    names = atoms * len(copies)
    first = next(i for i, atom in enumerate(names) if atom["label_atom_id"] == "SG" and atom["auth_asym_id"] == "A" and atom["auth_seq_id"] == "367")
    parts = np.array(["water" if atom["auth_comp_id"] == "HOH" else "keratin" for atom in names])
    return pack("hair", np.array([atom["type_symbol"].capitalize() for atom in names]), parts, at, first, sides, 2.5)


JOBS = {"glass": glass, "petal": petal, "leaf": leaf, "hair": hair}


def main():
    index = json.loads(INDEX.read_text(encoding="utf-8")) if INDEX.exists() else {}
    for name in sys.argv[1:] or JOBS:
        index.update(JOBS[name]())
    INDEX.write_text(json.dumps(dict(sorted(index.items())), separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
