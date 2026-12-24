"""Turns measured crystal structures into blocks of atoms that the app can repeat for ever.

Each file of the Crystallography Open Database lists a few atoms, and the symmetries
that produce the rest of one cell. Here they are worked out in full. Quartz and calcium
hydroxide have a cell with corners of 120 degrees, so they are written as a block with square corners
that is twice as large: the same crystal, but easier to cut. The others keep their slanted cell.
"""
import json
import re

import numpy as np

from common import DATA, ROOT, download

OUT = ROOT / "apps/web/src/crystals.json"
SOURCE = "https://www.crystallography.net/cod/{}.cif"
# Entry, and what is known about it from elsewhere, to check the result against: the shortest
# distance between two atoms in nanometres, and grams per cubic centimetre. `axes` says which side of
# the cell goes along the surface first, `first` which element is at the bottom of the opening, and `depth` how
# many nanometres below the surface atoms can still be seen, where there is much room between them.
CRYSTALS = {
    "salt": {"entry": 9003308, "nearest": 0.282, "density": 2.165},
    "sand": {"entry": 9000775, "nearest": 0.161, "density": 2.65},
    "iron": {"entry": 9000657, "nearest": 0.248, "density": 7.87},
    # Feldspar, which granite has most of.
    "rock": {"entry": 9000189, "nearest": 0.160, "density": 2.567, "first": "K"},
    # Calcium hydroxide, which grows in cement as it hardens.
    "concrete": {"entry": 1001768, "nearest": 0.094, "density": 2.246, "first": "Ca"},
    # Cellulose, with its long molecules lying along the surface.
    "grass": {"entry": 4114994, "nearest": 0.096, "density": 1.605, "axes": "cab", "first": "C", "depth": 0.9},
    # Silicon, as in solar cells. Its atoms lie like those of a diamond.
    "panel": {"entry": 9011998, "nearest": 0.2352, "density": 2.329, "depth": 0.8},
}
# Atomic weights, in grams per mole.
WEIGHTS = {"H": 1.008, "C": 12.011, "O": 15.999, "Na": 22.990, "Al": 26.982, "Si": 28.085, "Cl": 35.45, "K": 39.098, "Ca": 40.078, "Fe": 55.845}


def number(text):
    """CIF puts the uncertainty of the last digits in brackets."""
    return float(re.sub(r"\(.*\)", "", text))


def read_cif(text):
    """The cell, the symmetries and the atoms listed."""
    cell = [number(re.search(rf"^_cell_{name}\s+(\S+)", text, re.M).group(1)) for name in ("length_a", "length_b", "length_c", "angle_alpha", "angle_beta", "angle_gamma")]
    loops = []
    for part in re.split(r"^loop_\s*$", text, flags=re.M)[1:]:
        lines = [line.strip() for line in part.strip().splitlines()]
        names = [line for line in lines if line.startswith("_")]
        rows = []
        for line in lines[len(names):]:
            if not line or line[0] in "_#;":
                break
            rows.append([a or b or c for a, b, c in re.findall(r"'([^']*)'|\"([^\"]*)\"|(\S+)", line)])
        loops.append((names, rows))
    symmetries = next([row[-1] for row in rows] for names, rows in loops if any(name in ("_space_group_symop_operation_xyz", "_symmetry_equiv_pos_as_xyz") for name in names))
    names, rows = next(loop for loop in loops if "_atom_site_fract_x" in loop[0])
    label = names.index("_atom_site_label")
    places = [names.index(f"_atom_site_fract_{axis}") for axis in "xyz"]
    kind = names.index("_atom_site_type_symbol") if "_atom_site_type_symbol" in names else label
    share = names.index("_atom_site_occupancy") if "_atom_site_occupancy" in names else None
    # In feldspar, aluminium and silicon take turns in the same places. Whichever is there most often gets it.
    best = {}
    for row in rows:
        place = tuple(number(row[at]) for at in places)
        found = (number(row[share]) if share is not None else 1.0, re.match(r"[A-Z][a-z]?", row[kind]).group(0))
        best[place] = max(found, best.get(place, (0.0, "")))
    return cell, symmetries, [(element, list(place)) for place, (_, element) in best.items()]


def apply(symmetry, place):
    """Works out something like "-y,x-y,z+1/3"."""
    out = []
    for part in symmetry.lower().replace(" ", "").split(","):
        value = 0.0
        for sign, term in re.findall(r"([+-]?)([xyz]|\d+/\d+|\d*\.?\d+)", part):
            if term in "xyz":
                amount = place["xyz".index(term)]
            else:
                top, _, bottom = term.partition("/")
                amount = float(top) / float(bottom or 1)
            value += -amount if sign == "-" else amount
        out.append(value)
    return np.array(out)


def fill(symmetries, atoms):
    """Every atom of one cell, as shares of its sides."""
    found = []
    for element, place in atoms:
        # Printed numbers such as 0.3333 stand for a third.
        place = [round(value * 24) / 24 if abs(value * 24 - round(value * 24)) < 0.002 else value for value in place]
        for symmetry in symmetries:
            at = apply(symmetry, place) % 1
            if not any(name == element and np.abs((at - other + 0.5) % 1 - 0.5).max() < 1e-3 for name, other in found):
                found.append((element, at))
    return found


def lay(cell, atoms, axes="abc"):
    """The sides of the block as vectors in nanometres, the first two of them along the surface, and its atoms as shares of them."""
    a, b, c, alpha, beta, gamma = cell
    if alpha == beta == 90 and gamma == 120:
        return square(a, c, atoms)
    order = ["abc".index(axis) for axis in axes]
    lengths = np.array([a, b, c])[order] / 10
    # The angle opposite each side, once they are in their new order.
    cosines = np.cos(np.radians(np.array([alpha, beta, gamma])[order]))
    sine = np.sqrt(1 - cosines[2] ** 2)
    slant = (cosines[0] - cosines[1] * cosines[2]) / sine
    sides = np.array([[1, 0, 0], [cosines[2], sine, 0], [cosines[1], slant, np.sqrt(1 - cosines[1] ** 2 - slant**2)]]) * lengths[:, None]
    sides[np.abs(sides) < 1e-12] = 0
    return sides, [(element, np.asarray(at)[order]) for element, at in atoms]


def square(a, c, atoms):
    """A crystal with corners of 120 degrees as a block with square ones."""
    sides = np.diag([a, a * np.sqrt(3), c]) / 10
    out = []
    for element, (x, y, z) in atoms:
        # Two slanted cells side by side fill the block.
        for i, j in ((0, 0), (1, 1), (0, 1), (1, 0), (1, 2), (2, 1), (2, 2), (0, 2), (2, 0)):
            u, v = x + i, y + j
            at = np.array([u - v / 2, v / 2, z])
            if -1e-9 <= at[0] < 1 - 1e-9 and -1e-9 <= at[1] < 1 - 1e-9:
                out.append((element, at))
    return sides, out


def nearest(sides, atoms):
    """The shortest distance between two atoms, and between which elements, counting those in the next blocks."""
    places = np.array([at for _, at in atoms])
    steps = np.array([[i, j, k] for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1)])
    gaps = np.linalg.norm((places[None, :, None] + steps[None, None] - places[:, None, None]) @ sides, axis=-1)
    gaps[gaps < 1e-6] = np.inf
    first, second, _ = np.unravel_index(gaps.argmin(), gaps.shape)
    # A real bond has the same length wherever the atom is repeated.
    return gaps.min(), atoms[first][0], atoms[second][0]


def main():
    out = {}
    for name, known in CRYSTALS.items():
        text = download(SOURCE.format(known["entry"]), DATA / f"crystals/{known['entry']}.cif").read_text(encoding="utf-8")
        cell, symmetries, listed = read_cif(text)
        sides, atoms = lay(cell, fill(symmetries, listed), known.get("axes", "abc"))
        gap, first, second = nearest(sides, atoms)
        grams = sum(WEIGHTS[element] for element, _ in atoms) / 6.02214076e23
        density = grams / (np.linalg.det(sides) * 1e-21)
        print(f"{name}: {len(atoms)} atoms in {' x '.join(f'{side:.4f}' for side in np.linalg.norm(sides, axis=1))} nm, {first}-{second} {gap:.4f} nm, {density:.3f} g/cm3")
        assert abs(gap - known["nearest"]) < 0.0015 and abs(density / known["density"] - 1) < 0.01, "not what others measured"
        # One atom in the very corner, where the cut through the grain ends.
        bottom = known.get("first", atoms[0][0])
        atoms.sort(key=lambda atom: atom[0] != bottom)
        start = atoms[0][1]
        out[name] = {
            "entry": known["entry"],
            "sides": [[round(float(value), 6) for value in side] for side in sides],
            "nearest": round(float(gap), 4),
            **({"depth": known["depth"]} if "depth" in known else {}),
            "atoms": [[element, *(round(float(value) % 1, 6) % 1 for value in (at - start + 1e-9))] for element, at in atoms],
        }
    OUT.write_text(json.dumps(out, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"{OUT.name}: {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
