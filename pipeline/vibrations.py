"""Works out how the atoms of a crystal move at room temperature, from how stiff the bonds between them are.

Usage: python pipeline/vibrations.py [salt|sand|iron|rock|concrete|grass|panel|glass ...]

Atoms hold on to their neighbours as if by springs. All of them together can only swing in certain ways: waves, each with a
length, a direction and a pace of its own, in which every atom of the block takes its own way (Born and von Kármán 1912).
Those follow from the springs and the weights of the atoms, and how strong each wave is follows from the temperature. Of the
countless waves a dozen are kept, with as much motion in each. How far the atoms go in all is then as X-rays measured it.

How stiff the springs are is taken from what is known of each: the pace of its fastest and slowest waves, and how far its
atoms go. For iron it was measured with neutrons (Minkiewicz, Shirane and Nathans 1967).

Writes apps/web/src/vibrations.json, and for glass, which has hundreds of atoms in a block, also
apps/web/public/things/glass-motion.bin.
"""

import base64
import json
import sys

import numpy as np

from common import ROOT

CRYSTALS = json.loads((ROOT / "apps/web/src/crystals.json").read_text(encoding="utf-8"))
MOLECULES = json.loads((ROOT / "apps/web/src/molecules.json").read_text(encoding="utf-8"))
OUT = ROOT / "apps/web/src/vibrations.json"
THINGS = ROOT / "apps/web/public/things"
MASS = {"H": 1.008, "C": 12.011, "O": 15.999, "Na": 22.990, "Al": 26.982, "Si": 28.085, "Cl": 35.45, "K": 39.098, "Ca": 40.078, "Fe": 55.845}
KEPT = 12
# Nanometres. Longer waves move all that is in view together, and so they could not be seen.
LONGEST = 4.5
# Trillions of times a second.
FASTEST = 36
# Units: nanometres, picoseconds, atomic mass units. A newton per metre is then this much.
NEWTON_PER_METRE = 602.214
BOLTZMANN, PLANCK, WARM = 0.00831446, 0.0635078, 295

# Pairs of elements: from how many nanometres to how many, and how stiff along the pair and across it, in newtons per metre.
SILICATE = [
    ("Si", "O", 0, 0.2, 440, 5), ("Al", "O", 0, 0.21, 300, 4), ("O", "O", 0, 0.3, 32, 0), ("Si", "Si", 0, 0.34, 6, 0), ("Al", "Si", 0, 0.34, 6, 0),
    ("O", "O", 0.3, 0.42, 1.1, 0), ("Si", "O", 0.3, 0.42, 1, 0), ("K", "O", 0, 0.36, 6, 0.3), ("K", "Si", 0, 0.42, 0.8, 0), ("Al", "O", 0.3, 0.42, 1, 0),
]
SPRINGS = {
    "salt": [("Na", "Cl", 0, 0.3, 17.5, 0.7), ("Cl", "Cl", 0, 0.42, 2.3, 0), ("Na", "Na", 0, 0.42, 0.5, 0)],
    "iron": [("Fe", "Fe", 0, 0.26, 46.9, 1.87), ("Fe", "Fe", 0.26, 0.3, 14.63, 0.55), ("Fe", "Fe", 0.3, 0.42, 0.8, -0.3)],
    "panel": [("Si", "Si", 0, 0.25, 134, 13), ("Si", "Si", 0.25, 0.4, 3, 0)],
    "sand": SILICATE,
    "rock": SILICATE,
    "glass": SILICATE,
    "concrete": [("O", "H", 0, 0.11, 720, 14), ("Ca", "O", 0, 0.26, 48, 3), ("O", "O", 0, 0.36, 5, 0), ("O", "H", 0.11, 0.3, 2.5, 0), ("H", "H", 0, 0.3, 1.2, 0), ("Ca", "H", 0, 0.32, 3, 0), ("Ca", "Ca", 0, 0.4, 5, 0)],
    "grass": [
        ("C", "C", 0, 0.17, 430, 14), ("C", "O", 0, 0.16, 480, 14), ("C", "H", 0, 0.12, 470, 14), ("O", "H", 0, 0.12, 690, 12),
        ("C", "C", 0.17, 0.27, 75, 0), ("C", "O", 0.16, 0.26, 75, 0), ("O", "O", 0, 0.24, 75, 0), ("C", "H", 0.12, 0.23, 28, 0), ("O", "H", 0.12, 0.17, 0, 0), ("O", "H", 0.17, 0.23, 18, 1.2), ("H", "H", 0, 0.19, 12, 0),
        ("C", "C", 0.27, 0.42, 3, 0), ("C", "O", 0.26, 0.4, 3, 0), ("O", "O", 0.24, 0.4, 3, 0), ("C", "H", 0.23, 0.31, 1.2, 0), ("O", "H", 0.23, 0.3, 1.2, 0), ("H", "H", 0.19, 0.28, 0.8, 0),
    ],
}
# How far each kind of atom usually is from its place along each axis, in nanometres, as measured (the same as in things.ts).
MEASURED = {
    "salt": {"Na": 0.0148, "Cl": 0.0134},
    "sand": {"Si": 0.008, "O": 0.0115},
    "iron": {"Fe": 0.0067},
    "rock": {"K": 0.0148, "Al": 0.0084, "Si": 0.0084, "O": 0.0126},
    "concrete": {"Ca": 0.0095, "O": 0.0105, "H": 0.021},
    "grass": {"C": 0.014, "O": 0.016, "H": 0.02},
    "panel": {"Si": 0.0076},
    "glass": {"Si": 0.009, "O": 0.0125},
}


def block(name):
    """The sides of a block, and the elements and places of its atoms, in the order in which the app has them."""
    if name in CRYSTALS:
        data = CRYSTALS[name]
        sides = np.array(data["sides"])
        return sides, [atom[0] for atom in data["atoms"]], np.array([atom[1:4] for atom in data["atoms"]], float) @ sides
    data = MOLECULES[name]
    raw = (THINGS / data["file"]).read_bytes()
    count = data["count"]
    places = np.frombuffer(raw, "<i2", count * 3).reshape(-1, 3) / 1000
    return np.array(data["sides"]), [data["kinds"][kind][0] for kind in raw[count * 6 : count * 7]], places


def pairs(name, sides, elements, at):
    """Every pair of atoms that a spring joins: the two, the step between them, and its strength as three by three numbers."""
    reach = max(end for *_, end, _, _ in SPRINGS[name])
    lattice = [np.array([i, j, k]) @ sides for i in range(-3, 4) for j in range(-3, 4) for k in range(-3, 4)]
    height = [abs(np.linalg.det(sides)) / np.linalg.norm(np.cross(sides[(n + 1) % 3], sides[(n + 2) % 3])) for n in range(3)]
    assert all(3 * one > reach for one in height)
    elements = np.array(elements)
    found = []
    for shift in lattice:
        step = at[None] + shift - at[:, None]
        away = np.linalg.norm(step, axis=-1)
        a, b = np.nonzero((away > 1e-4) & (away < reach))
        for i, j in zip(a, b):
            length = away[i, j]
            names = {(elements[i], elements[j]), (elements[j], elements[i])}
            for one, other, start, end, along, across in SPRINGS[name]:
                if (one, other) in names and start < length <= end:
                    way = np.outer(step[i, j], step[i, j]) / length**2
                    found.append((i, j, step[i, j], NEWTON_PER_METRE * (along * way + across * (np.eye(3) - way))))
                    break
    return found


class Lattice:
    def __init__(self, name):
        self.sides, self.elements, self.at = block(name)
        found = pairs(name, self.sides, self.elements, self.at)
        self.mass = np.array([MASS[element] for element in self.elements])
        self.a, self.b = np.array([one[0] for one in found]), np.array([one[1] for one in found])
        self.steps, self.strengths = np.array([one[2] for one in found]), np.array([one[3] for one in found])
        self.back = 2 * np.pi * np.linalg.inv(self.sides).T

    def waves(self, q):
        """All ways in which the atoms can swing in a wave with so many radians for each nanometre: their pace, and the way of each atom."""
        count = len(self.mass)
        matrix = np.zeros((count, 3, count, 3), complex)
        turned = np.exp(1j * self.steps @ q)[:, None, None] * self.strengths
        np.add.at(matrix, (self.a, slice(None), self.a), self.strengths)
        np.add.at(matrix, (self.a, slice(None), self.b), -turned)
        matrix = matrix.reshape(3 * count, 3 * count)
        heavy = np.repeat(np.sqrt(self.mass), 3)
        squares, shapes = np.linalg.eigh(matrix / heavy[:, None] / heavy[None])
        pace = np.sqrt(np.maximum(squares, 1e-6))
        # How far each goes on average at this temperature, squared: that of a spring, as quantum mechanics has it.
        size = PLANCK / (2 * pace) / np.tanh(PLANCK * pace / (2 * BOLTZMANN * WARM))
        ways = (shapes / heavy[:, None]).reshape(count, 3, -1) * np.sqrt(size)
        return pace, ways, squares.min()


def shortest(lattice, q):
    """The wave seen from atom to atom is the longest of those that move them in the same way."""
    steps = np.array([[i, j, k] for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1)])
    return np.linalg.norm(q + steps @ lattice.back, axis=1).min()


def work_out(name, random):
    lattice = Lattice(name)
    elements = np.array(lattice.elements)
    measured = MEASURED[name]
    count = len(elements)
    # Directions and lengths all over the place, as many of each as there are.
    trials = 220 if count < 100 else 5
    paces, ways, along = [], [], []
    for _ in range(trials):
        q = random.uniform(-0.5, 0.5, 3) @ lattice.back
        pace, way, lowest = lattice.waves(q)
        assert lowest > -1e-3 * pace.max() ** 2, f"{name} would fall apart: {lowest}"
        paces.append(pace)
        ways.append(np.moveaxis(way, 2, 0))
        along.append(np.repeat(q[None], len(pace), 0))
    paces, ways, along = np.concatenate(paces), np.concatenate(ways), np.concatenate(along)
    whole = np.sum(np.abs(ways) ** 2, axis=2)
    spread = {element: float(np.sqrt(whole[:, elements == element].mean() * count)) for element in measured}
    print(f"{name}: {count} atoms, {len(lattice.a) / count:.0f} springs each; up to {paces.max() / (2 * np.pi):.1f} THz; from its place " + ", ".join(f"{element} {value:.4f} (measured {measured[element]})" for element, value in spread.items()) + " nm")
    for element, value in spread.items():
        assert 0.7 < value / measured[element] < 1.35, "not what was measured"

    # In order of their pace, cut into parts with as much motion in each, and one wave out of each part.
    lengths = {tuple(q): shortest(lattice, q) for q in along}
    seen = np.array([lengths[tuple(q)] for q in along]) > 2 * np.pi / (LONGEST if count < 100 else 4 * LONGEST)
    # Hydrogen swings up to three times faster than anything else. That would only be a blur.
    seen &= paces < 2 * np.pi * FASTEST
    strength = whole.sum(1) * seen
    order = np.argsort(paces)
    part = np.minimum(KEPT - 1, (np.cumsum(strength[order]) / strength.sum() * KEPT).astype(int))
    best = (np.inf, None)
    for _ in range(4000):
        chosen = np.array([random.choice(order[part == n], p=strength[order[part == n]] / strength[order[part == n]].sum()) for n in range(KEPT)]) if best[1] is None or random.random() < 0.02 else best[1].copy()
        for n in random.integers(0, KEPT, 2):
            chosen[n] = random.choice(order[part == n], p=strength[order[part == n]] / strength[order[part == n]].sum())
        size = 1 / np.sqrt(strength[chosen])
        moved = ways[chosen] * size[:, None, None]
        # Each kind of atom goes as far in all directions, and as far compared with the others as it should.
        off = 0
        for element, far in measured.items():
            tensor = np.einsum("nai,naj->ij", moved[:, elements == element], moved[:, elements == element].conj()).real
            tensor /= np.count_nonzero(elements == element) * far**2
            off += np.sum((tensor / (np.trace(tensor) / 3) - np.eye(3)) ** 2)
            off += 3 * np.log(np.trace(tensor) / np.sum(np.abs(moved) ** 2) * np.sum([measured[one] ** 2 for one in elements])) ** 2
        ways_along = along[chosen] / np.linalg.norm(along[chosen], axis=1, keepdims=True)
        off += 0.5 * np.sum((ways_along.T @ ways_along / KEPT * 3 - np.eye(3)) ** 2)
        if off < best[0]:
            best = (off, chosen)
    chosen = best[1]
    moved = ways[chosen] / np.sqrt(strength[chosen])[:, None, None]
    for element, far in measured.items():
        # A wave that goes up and down by one is, on average, half of that squared away from its place.
        moved[:, elements == element] *= far / np.sqrt(np.sum(np.abs(moved[:, elements == element]) ** 2) / 2 / np.count_nonzero(elements == element) / 3)
    print("    off by", round(best[0], 3), "; kept", ", ".join(f"{pace / (2 * np.pi):.1f}" for pace in paces[chosen]), "THz")
    # For each atom, and in it for each wave: how far it goes along x, y and z, and the same a quarter of a turn later.
    table = np.stack([moved.real, -moved.imag], 2).transpose(1, 0, 2, 3)
    unit = np.abs(table).max() / 127
    return {"waves": [[*(round(float(value), 4) for value in q), round(float(pace), 3)] for q, pace in zip(along[chosen], paces[chosen])], "unit": float(f"{unit:.4g}")}, np.round(table / unit).astype(np.int8).tobytes()


def main():
    out = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    for name in sys.argv[1:] or SPRINGS:
        about, table = work_out(name, np.random.default_rng(3))
        if name in CRYSTALS:
            about["ways"] = base64.b64encode(table).decode()
        else:
            (THINGS / f"{name}-motion.bin").write_bytes(table)
        out[name] = about
    OUT.write_text(json.dumps(dict(sorted(out.items())), separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"{OUT.name}: {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
