"""Packs what has thousands of atoms for the page: glass, sap, water, and the large molecules of living things.

Usage: python pipeline/molecules.py [glass|leaf|petal|hair|blood|white|barrel|fence|heap|brain|heart|lung|kidney|apple ...]

Run simulate.py and arrange.py first. Each file has three whole numbers for each atom, its place in thousandths of a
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
BANK = "https://pdbsnapshots.s3.us-west-2.amazonaws.com/20260101/pub/pdb/data/structures/divided/mmCIF"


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
    # From the copy of the archive that Amazon hosts, as it was at the start of 2026.
    path = download(f"{BANK}/{entry[1:3].lower()}/{entry.lower()}.cif.gz", DATA / f"molecules/{entry}.cif.gz")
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


def near_surface(name, scene, depth):
    """Large molecules as arrange.py laid them out. Only the atoms at the surface of the opening are kept."""
    from closeups import surface

    at, elements, parts = surface(scene, depth)
    first = int(np.argmin(np.linalg.norm(at, axis=1)))
    print(f"{scene}: the first atom was {np.linalg.norm(at[first]):.4f} nm from the middle")
    # How crowded the most crowded part is, because the app decides by this how many to draw.
    far = np.hypot(at[:, 0], at[:, 1])
    density = max((far < reach).sum() / (np.pi * reach**2) for reach in (12, 16, 20, 25)) / depth
    return pack(name, elements, parts, at, first, np.eye(3) * 40, depth, density=density, single=True)


def blood():
    """Haemoglobin as it is packed in a red cell (Park et al. 2006). Ends at the iron that holds the oxygen."""
    return near_surface("blood", "haemoglobin", 2.6)


def white():
    """DNA wound around proteins (Davey et al. 2002), and between them (Drew et al. 1981)."""
    return near_surface("white", "chromatin", 3.0)


def fence():
    """The ends of threads of cellulose (Nishiyama et al. 2002) in the wall of a wood cell."""
    return near_surface("fence", "cellulose", 1.0)


def heap():
    """Ribosomes of a soil bacterium at work (Sohmen et al. 2015). Ends where the new protein grows."""
    return near_surface("heap", "ribosomes", 1.6)


def barrel():
    block = np.load(DATA / "simulated/water.npz")
    elements, at, side = block["elements"], block["at"], float(block["side"])
    # An oxygen with four neighbours, as in ice. In water that is so for some at any moment.
    oxygen = at[elements == "O"]
    counts = np.array([len(near) - 1 for near in cKDTree(oxygen, boxsize=side).query_ball_point(oxygen, 0.33)])
    first = int(np.flatnonzero(elements == "O")[np.flatnonzero(counts == 4)[0]])
    return pack("barrel", elements, None, at, first, np.eye(3) * side, 0.6)


def at_opening(name, atoms, parts, axes, first, depth, reach, density):
    """
    One large molecule at the bottom of an opening. Only the atoms are kept that are not cut away with the opening, and no
    deeper below its surface than `depth`. The rows of `axes` say what goes to the right, up, and towards the camera.
    """
    axes = np.array(axes, float)
    axes /= np.linalg.norm(axes, axis=1, keepdims=True)
    assert np.allclose(axes @ axes.T, np.eye(3), atol=1e-6) and np.linalg.det(axes) > 0
    at = places(atoms)
    at = (at - at[first]) @ axes.T
    far = np.hypot(at[:, 0], at[:, 1])
    gap = SLOPE * far - at[:, 2]
    kept = np.flatnonzero((gap >= 0) & (gap <= depth) & (far <= reach))
    elements = np.array([atom["type_symbol"].capitalize() for atom in atoms])
    print(f"{len(atoms)} atoms, {len(kept)} of them at the opening")
    return pack(name, elements[kept], np.array(parts)[kept], at[kept], int(np.flatnonzero(kept == first)[0]), np.eye(3) * 40, depth, density=density, single=True)


def across(angle):
    """Which way something lies in a picture that is turned by so many degrees from the right, and which way is a quarter turn further."""
    turned = np.radians(angle)
    return np.array([np.cos(turned), np.sin(turned)]), np.array([-np.sin(turned), np.cos(turned)])


def lying(long, out, angle):
    """The axes for a molecule whose axis `long` lies in the picture, turned by so many degrees from the right, with `out` towards the camera."""
    long, out = np.array(long, float), np.array(out, float)
    side = np.cross(out, long)
    along, beside = across(angle)
    return [along[0] * long + beside[0] * side, along[1] * long + beside[1] * side, out]


def brain():
    """
    A receptor for glutamate, in the membrane where one nerve cell listens to another (Wang et al. 2021). Its outer end
    points to the other cell, which lies down and to the right in the picture around it. Ends at the narrowest place of its channel.
    """
    atoms = structure("7EOS")
    first = next(i for i, atom in enumerate(atoms) if atom["auth_asym_id"] == "B" and atom["auth_seq_id"] == "616" and atom["label_atom_id"] == "ND2")
    parts = ["sugar" if atom["auth_comp_id"] == "NAG" else {"A": "half for glutamate", "C": "half for glutamate", "B": "half for glycine", "D": "half for glycine"}[atom["auth_asym_id"]] for atom in atoms]
    return at_opening("brain", atoms, parts, lying((0, 0, 1), (1, 0, 0), -41), first, 3, 30, 45)


def heart():
    """Myosin that pulls at a thread of actin, both of a human heart (Doran et al. 2023). Ends at the magnesium in its engine."""
    atoms = structure("8EFH")
    first = next(i for i, atom in enumerate(atoms) if atom["type_symbol"] == "MG" and atom["auth_asym_id"] == "A")
    kinds = {"A": "myosin", "O": "tropomyosin", "P": "tropomyosin"}
    parts = ["spent fuel" if atom["auth_comp_id"] == "ADP" else kinds.get(atom["auth_asym_id"], "actin") for atom in atoms]
    return at_opening("heart", atoms, parts, lying((0, 0, 1), (0, 1, 0), -50), first, 2.4, 30, 45)


def lung():
    """
    The double tube that keeps a cilium of a human airway stiff, and that it bends with (Gui et al. 2022). It lies along
    the one in the picture around it, opened lengthwise. Ends at a magnesium beside the fuel in its wall.
    """
    atoms = structure("7UNG")
    at = places(atoms)
    middle = (at.min(0) + at.max(0)) / 2
    metals = [i for i, atom in enumerate(atoms) if atom["type_symbol"] == "MG"]
    # Where there is a tube to look into, and a wall behind it.
    first = min(metals, key=lambda i: np.linalg.norm((at[i] - middle - np.array([-6, -9, 0])) * (1, 1, 0.5)))
    print("ends", np.round(at[first] - middle, 1), "nm from the middle")
    kinds = {"8": "alpha tubulin", "9": "beta tubulin"}
    parts = ["fuel" if atom["auth_comp_id"] in ("GTP", "GDP", "MG") else kinds.get(atom["label_entity_id"], "protein inside the tube") for atom in atoms]
    return at_opening("lung", atoms, parts, lying((0, 0, 1), (0, 1, 0), 0), first, 1.5, 24, 45)


def tetragonal(a, c):
    """The sides of a block with the symmetry P 41 21 2, and the eight places in it that one molecule turns up in, as turns and shifts of shares."""
    rules = [
        ([[1, 0, 0], [0, 1, 0], [0, 0, 1]], (0, 0, 0)),
        ([[-1, 0, 0], [0, -1, 0], [0, 0, 1]], (0, 0, 1 / 2)),
        ([[0, -1, 0], [1, 0, 0], [0, 0, 1]], (1 / 2, 1 / 2, 1 / 4)),
        ([[0, 1, 0], [-1, 0, 0], [0, 0, 1]], (1 / 2, 1 / 2, 3 / 4)),
        ([[-1, 0, 0], [0, 1, 0], [0, 0, -1]], (1 / 2, 1 / 2, 1 / 4)),
        ([[1, 0, 0], [0, -1, 0], [0, 0, -1]], (1 / 2, 1 / 2, 3 / 4)),
        ([[0, 1, 0], [1, 0, 0], [0, 0, -1]], (0, 0, 0)),
        ([[0, -1, 0], [-1, 0, 0], [0, 0, -1]], (0, 0, 1 / 2)),
    ]
    return np.diag([a, a, c]), [(np.array(turn, float), np.array(shift, float)) for turn, shift in rules]


def kidney():
    """The ends of threads of the collagen in the filter of a kidney, as they are packed in their crystal (Boudko et al. 2021). Ends at a chloride that holds them together."""
    atoms = structure("6WKU")
    sides, copies = tetragonal(12.842, 10.471)
    shares = places(atoms) @ np.linalg.inv(sides)
    at = np.concatenate([shares @ turn.T + shift for turn, shift in copies]) @ sides
    names = atoms * len(copies)
    first = next(i for i, atom in enumerate(names) if atom["type_symbol"] == "CL")
    parts = np.array(["collagen" if atom["group_PDB"] == "ATOM" or atom["type_symbol"] == "CL" else "water" if atom["auth_comp_id"] == "HOH" else "glycol" for atom in names])
    return pack("kidney", np.array([atom["type_symbol"].capitalize() for atom in names]), parts, at, first, sides, 2.2)


def apple():
    """
    The enzyme that turns alcohol into vinegar, from a bacterium that spoils fruit (Adachi et al. 2023). It stands on the inner
    skin of the bacterium, and hands electrons down to it along four irons. Ends at the calcium in the middle of its engine.
    """
    atoms = structure("8GY2")
    first = next(i for i, atom in enumerate(atoms) if atom["type_symbol"] == "CA")
    special = {"PQQ": "engine", "HEC": "haem", "U10": "carrier of electrons", "CA": "engine"}
    parts = [special.get(atom["auth_comp_id"]) or {"A": "large part", "B": "part with the wire", "C": "small part"}[atom["auth_asym_id"]] for atom in atoms]
    # Its foot in the skin is where z is largest. In the picture around it the skin lies down and to the left.
    return at_opening("apple", atoms, parts, lying((0, 0, 1), (0, -1, 0), -142.6), first, 3, 30, 45)


JOBS = {"glass": glass, "petal": petal, "leaf": leaf, "hair": hair, "blood": blood, "white": white, "barrel": barrel, "fence": fence, "heap": heap, "brain": brain, "heart": heart, "lung": lung, "kidney": kidney, "apple": apple}


def main():
    index = json.loads(INDEX.read_text(encoding="utf-8")) if INDEX.exists() else {}
    for name in sys.argv[1:] or JOBS:
        index.update(JOBS[name]())
    INDEX.write_text(json.dumps(dict(sorted(index.items())), separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
