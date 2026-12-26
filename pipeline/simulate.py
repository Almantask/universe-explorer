"""Works out where the atoms are in things that have no repeating pattern to measure: glass, sap and water.

Usage: python pipeline/simulate.py glass|sap|water

All are made the way they are in nature, only much faster and in a much smaller amount. Atoms
push and pull on each other, move accordingly, and cool down. The block that comes out repeats in
all directions. The results go to data/simulated, for molecules.py to pack.

- Glass: quartz melted at 6,000 degrees and cooled to room temperature, with the forces of
  van Beest, Kramer and van Santen (1990), at the measured density of 2.20 g/cm3.
- Sap: water around one molecule of the pigment cyanidin, with the SPC/Fw model of water
  (Wu, Tepper and Voth 2006). The pigment keeps the shape that was measured with X-rays.
- Water: the same model with nothing in it, at 15 degrees Celsius.
"""

import re
import sys

import numpy as np
from scipy.spatial import cKDTree

from common import DATA, download

OUT = DATA / "simulated"
# Units: nanometres, picoseconds, atomic mass units. Energy is then in kJ/mol.
COULOMB = 138.935458
EV = 96.48533
BOLTZMANN = 0.00831446
# Steps in the tables of forces.
FINE = 20000
MASS = {"H": 1.008, "C": 12.011, "O": 15.999, "Si": 28.085}


class Box:
    """Atoms in a cube that repeats in all directions."""

    def __init__(self, side, elements, at, charges, cutoff, seed=1):
        self.side, self.elements, self.at, self.charges = side, elements, np.asarray(at) % side, np.asarray(charges)
        self.mass = np.array([MASS[element] for element in elements])[:, None]
        self.cutoff, self.skin = cutoff, 0.08
        self.random = np.random.default_rng(seed)
        self.speed = np.zeros_like(self.at)
        self.held = np.zeros(len(elements), bool)
        # Pairs that are held together by a bond, and therefore do not push each other away as well.
        self.apart = np.zeros((0, 2), int)
        self.bonds = None
        self.listed = None

    def pairs(self):
        if self.listed is None or np.max(np.linalg.norm(self.gap(self.at - self.listed), axis=1)) > self.skin / 2:
            self.listed = self.at.copy()
            found = cKDTree(self.at % self.side, boxsize=self.side).query_pairs(self.cutoff + self.skin, output_type="ndarray")
            if len(self.apart):
                count = len(self.at)
                found = found[~np.isin(found[:, 0] * count + found[:, 1], self.apart[:, 0] * count + self.apart[:, 1])]
            found = found[~(self.held[found[:, 0]] & self.held[found[:, 1]])]
            self.near = found[:, 0], found[:, 1]
            self.product = COULOMB * self.charges[found[:, 0]] * self.charges[found[:, 1]]
            self.row = self.pairing(*self.near) * FINE
        return self.near

    def gap(self, step):
        return step - self.side * np.round(step / self.side)

    def tabulate(self, force, constants, pairing):
        """Works the forces out once, for every distance squared, because that is much faster than doing it for every pair."""
        self.pairing = pairing
        # The last place is for everything beyond the cutoff.
        r = np.sqrt((np.arange(FINE) + 0.5) / (FINE - 1)) * self.cutoff
        self.table = np.concatenate([np.where(r < self.cutoff, force(r, *each) / r, 0) for each in constants])
        # Electric forces fade to nothing at the cutoff (Fennell and Gezelter 2006, without damping).
        self.electric = np.where(r < self.cutoff, (1 / r**2 - 1 / self.cutoff**2) / r, 0)

    def forces(self):
        a, b = self.pairs()
        steps = []
        squared = 0
        for axis in range(3):
            line = self.at[:, axis]
            step = line[a] - line[b]
            step -= self.side * np.rint(step / self.side)
            steps.append(step)
            squared = squared + step * step
        place = np.minimum(squared * ((FINE - 1) / self.cutoff**2), FINE - 1).astype(np.int64)
        push = self.table[self.row + place] + self.product * self.electric[place]
        total = np.empty_like(self.at)
        for axis in range(3):
            along = push * steps[axis]
            total[:, axis] = np.bincount(a, along, len(self.at)) - np.bincount(b, along, len(self.at))
        if self.bonds:
            self.bonds(self, total)
        total[self.held] = 0
        # Two atoms that start on top of each other would otherwise fly off.
        size = np.linalg.norm(total, axis=1, keepdims=True)
        return total * np.minimum(1, 2e5 / np.maximum(size, 1e-9))

    @property
    def temperature(self):
        return float((self.mass * self.speed**2).sum() / (3 * np.count_nonzero(~self.held) * BOLTZMANN))

    def run(self, steps, dt, start, end, say=5000):
        """Moves the atoms, while the temperature goes from `start` to `end` in kelvin."""
        moving = ~self.held[:, None]
        if not self.speed.any():
            self.speed = self.random.normal(size=self.at.shape) * np.sqrt(BOLTZMANN * start / self.mass) * moving
        force = self.forces()
        for i in range(steps):
            self.speed += 0.5 * dt * force / self.mass
            self.at += dt * self.speed
            force = self.forces()
            self.speed += 0.5 * dt * force / self.mass
            if i % 10 == 0:
                wanted = start + (end - start) * i / steps
                self.speed *= np.sqrt(1 + 0.2 * (wanted / max(self.temperature, 1) - 1))
            if say and i % say == 0:
                print(f"  step {i}: {self.temperature:.0f} K", flush=True)

    def distances(self, one, other, reach):
        """For each atom of one element, the distances to those of another."""
        elements = np.array(self.elements)
        a, b = self.at[elements == one] % self.side, self.at[elements == other] % self.side
        gaps = np.linalg.norm(self.gap(a[:, None] - b[None]), axis=-1)
        return [np.sort(row[(row > 1e-6) & (row < reach)]) for row in gaps]


def buckingham(r, a, b, c, deep, wide):
    """What keeps atoms in silica at their distance. The last part only stops them from falling into each other."""
    return a * b * np.exp(-b * r) - 6 * c / r**7 + 4 * deep / r * (30 * (wide / r) ** 30 - 6 * (wide / r) ** 6)


def glass():
    # A crystal of the same density to start from: 216 silicon and 432 oxygen atoms.
    side = (216 * 60.084 / (602.214 * 2.20)) ** (1 / 3)
    silicon = [(0, 0, 0), (0, 0.5, 0.5), (0.5, 0, 0.5), (0.5, 0.5, 0), (0.25, 0.25, 0.25), (0.25, 0.75, 0.75), (0.75, 0.25, 0.75), (0.75, 0.75, 0.25)]
    turns = [(1, 1, 1), (1, -1, -1), (-1, 1, -1), (-1, -1, 1)]
    cell = [("Si", at) for at in silicon] + [("O", np.array(at) + np.array(turn) / 8) for at in silicon[:4] for turn in turns]
    atoms = [(element, (np.array(at) + (i, j, k)) * side / 3) for i in range(3) for j in range(3) for k in range(3) for element, at in cell]
    elements = [element for element, _ in atoms]
    is_silicon = np.array([element == "Si" for element in elements])

    # Two oxygens, silicon and oxygen, two silicons.
    constants = [
        (1388.7730 * EV, 27.6000, 175.0000e-6 * EV, 1.0511e-3 * EV, 0.1779239),
        (18003.7572 * EV, 48.7318, 133.5381e-6 * EV, 3.097948e-3 * EV, 0.1313635),
        (0, 1, 0, 0, 0.1),
    ]
    box = Box(side, elements, [at for _, at in atoms], np.where(is_silicon, 2.4, -1.2), 0.9)
    box.tabulate(buckingham, constants, lambda a, b: is_silicon[a].astype(int) + is_silicon[b])
    print("melting", flush=True)
    box.run(8000, 0.001, 6000, 6000)
    print("cooling", flush=True)
    box.run(50000, 0.0016, 5000, 300)
    box.run(3000, 0.0016, 300, 300)
    near = box.distances("Si", "O", 0.22)
    print(f"{side:.4f} nm wide; silicon to oxygen {np.mean(np.concatenate(near)):.4f} nm; "
          f"{100 * np.mean([len(row) == 4 for row in near]):.1f}% of silicon has four oxygens, "
          f"{100 * np.mean([len(row) == 2 for row in box.distances('O', 'Si', 0.22)]):.1f}% of oxygen has two silicons; "
          f"nearest oxygens {np.mean([row[0] for row in box.distances('O', 'O', 0.4)]):.4f} nm", flush=True)
    return box, ["glass"] * len(elements)


def cyanidin():
    """The pigment as it was found in a crystal, with the hydrogens that X-rays do not show put where they belong."""
    text = download("https://files.rcsb.org/ligands/download/HWB.cif", DATA / "molecules" / "HWB.cif").read_text(encoding="utf-8")
    lines = text[text.index("_chem_comp_atom.") :].split("#")[0].splitlines()
    names = [line.strip().split(".")[1] for line in lines if line.startswith("_chem_comp_atom.")]
    rows = [line.split() for line in lines if line.startswith("HWB")]
    # As measured. The file also has an idealised shape, but in that one two bonds are far too short.
    place = [names.index(f"model_Cartn_{axis}") for axis in "xyz"]
    at = np.array([[float(row[column]) for column in place] for row in rows]) / 10
    # Laid flat, so that it is seen from above.
    turn = np.linalg.svd(at - at.mean(0))[2]
    at = (at - at.mean(0)) @ (turn * np.linalg.det(turn)).T
    atoms = [(row[names.index("type_symbol")].capitalize(), place) for row, place in zip(rows, at)]
    lines = text[text.index("_chem_comp_bond.") :].split("#")[0].splitlines()
    label = names.index("atom_id")
    order = [row[label] for row in rows]
    bonds = [(order.index(row[1]), order.index(row[2])) for row in (re.split(r"\s+", line) for line in lines) if row[0] == "HWB"]
    return atoms, bonds


def lennard_jones(r, deep, wide):
    return 24 * deep / r * (2 * (wide / r) ** 12 - (wide / r) ** 6)


def springs(first):
    """What keeps each water molecule together. Its two hydrogens come right after its oxygen."""

    def hold(box, total):
        """The springs inside each water molecule."""
        arms = [box.gap(box.at[first + n] - box.at[first]) for n in (1, 2)]
        lengths = [np.linalg.norm(arm, axis=1, keepdims=True) for arm in arms]
        for n in (1, 2):
            pull = -443153.38 * (lengths[n - 1] - 0.1012) * arms[n - 1] / lengths[n - 1]
            total[first + n] += pull
            total[first] -= pull
        units = [arm / length for arm, length in zip(arms, lengths)]
        cosine = np.clip((units[0] * units[1]).sum(1, keepdims=True), -0.999999, 0.999999)
        angle = np.arccos(cosine)
        strength = 317.5656 * (angle - np.radians(113.24)) / np.sqrt(1 - cosine**2)
        for n in (0, 1):
            pull = strength * (units[1 - n] - cosine * units[n]) / lengths[n]
            total[first + n + 1] += pull
            total[first] -= pull

    return hold


def bonded(first):
    """The pairs that are held together in water molecules with these oxygens."""
    return np.sort(np.concatenate([np.stack([first, first + 1], 1), np.stack([first, first + 2], 1), np.stack([first + 1, first + 2], 1)]), axis=1)


def water_box(side, elements, at):
    """Nothing but water. Each oxygen is followed by its two hydrogens."""
    first = np.arange(0, len(elements), 3)
    is_oxygen = np.array(elements) == "O"
    box = Box(side, elements, at, np.tile([-0.82, 0.41, 0.41], len(first)), 0.9, seed=9)
    box.tabulate(lennard_jones, [(0.0, 0.1), (0.0, 0.1), (0.650299, 0.3165492)], lambda a, b: is_oxygen[a].astype(int) + is_oxygen[b])
    box.apart = bonded(first)
    box.bonds = springs(first)
    return box


def sap_box(side, elements, at, beside):
    """Water around a molecule that comes first and stays in place. `beside` says which of its atoms are bound to each."""
    size = len(beside)
    first = np.arange(size, len(elements), 3)
    charges = []
    for i, element in enumerate(elements[:size]):
        around = [elements[j] for j in beside[i]]
        if element == "O":
            charges.append(-0.55 if "H" in around else -0.15)
        elif element == "H":
            charges.append(0.42 if "O" in around else 0.12)
        else:
            charges.append(0.15 if "O" in around else -0.12 if "H" in around else 0.0)
    # Sap is sour, and there the whole molecule has one positive charge.
    charges = np.array(charges)
    charges += (1 - charges.sum()) / len(charges)
    charges = np.concatenate([charges, np.tile([-0.82, 0.41, 0.41], len(first))])
    # A negative ion belongs with it. Spread out over the water it changes nothing that can be seen.
    charges[size::3] -= 1 / len(first)
    kinds = np.array([0 if element == "H" else 1 if element == "C" else 2 for element in elements])
    # Hydrogen of the pigment that is bound to carbon keeps its distance too.
    for i in range(size):
        if elements[i] == "H" and elements[beside[i][0]] == "C":
            kinds[i] = 3
    deep, wide = [0.0, 0.29288, 0.650299, 0.12552], [0.04, 0.355, 0.3165492, 0.242]
    constants = [(np.sqrt(deep[a] * deep[b]), (wide[a] + wide[b]) / 2) for a in range(4) for b in range(4)]

    box = Box(side, elements, at, charges, 0.9, seed=5)
    box.tabulate(lennard_jones, constants, lambda a, b: kinds[a] * 4 + kinds[b])
    box.held[:size] = True
    box.apart = bonded(first)
    box.bonds = springs(first)
    return box


def report(box, oxygen):
    """How the water compares with what is known of it."""
    oxygen = oxygen % box.side
    gaps = np.linalg.norm(box.gap(oxygen[:, None] - oxygen[None]), axis=-1)
    counts, edges = np.histogram(gaps[(gaps > 0.2) & (gaps < 0.6)], bins=40)
    centres = (edges[1:] + edges[:-1]) / 2
    print(f"oxygen to oxygen in water most often {centres[np.argmax((counts / centres**2)[:16])]:.3f} nm; "
          f"{np.mean((gaps < 0.35).sum(1) - 1):.2f} neighbours within 0.35 nm", flush=True)


def water():
    side, count = 2.6, 9
    random = np.random.default_rng(8)
    grid = (np.stack(np.meshgrid(*[np.arange(count)] * 3, indexing="ij"), -1).reshape(-1, 3) + 0.5) * side / count
    # Molecules in a cubic nanometre at 0.999 grams per cubic centimetre.
    grid = random.permutation(grid)[: round(side**3 * 33.39)]
    at = []
    for place in grid:
        turn = np.linalg.qr(random.normal(size=(3, 3)))[0]
        at.append(place + np.array([[0, 0, 0], [0.0816, 0.0577, 0], [-0.0816, 0.0577, 0]]) @ turn)
    elements = ["O", "H", "H"] * len(grid)
    print(f"{len(grid)} water molecules in {side} nm", flush=True)
    box = water_box(side, elements, np.concatenate(at))
    box.run(1500, 0.0002, 50, 400, say=500)
    box.run(7000, 0.0005, 400, 288, say=1000)
    box.run(6000, 0.0005, 288, 288, say=1000)
    report(box, box.at[np.array(elements) == "O"])
    return box, ["water"] * len(elements)


def sap():
    pigment, bonds = cyanidin()
    side = 2.8
    middle = np.mean([at for _, at in pigment], axis=0)
    solute = np.array([at - middle + side / 2 for _, at in pigment])
    elements = [element for element, _ in pigment]
    beside = {i: [b if a == i else a for a, b in bonds if i in (a, b)] for i in range(len(pigment))}

    # Water molecules on a grid, turned at random, wherever the pigment leaves room.
    random = np.random.default_rng(4)
    count = 10
    grid = (np.stack(np.meshgrid(*[np.arange(count)] * 3, indexing="ij"), -1).reshape(-1, 3) + 0.5) * side / count
    grid = grid[cKDTree(solute).query(grid)[0] > 0.27]
    wanted = round(side**3 * 33.33) - 9
    grid = random.permutation(grid)[:wanted]
    print(f"{len(grid)} water molecules around one of the pigment, in {side} nm", flush=True)
    at = [solute]
    for place in grid:
        turn = np.linalg.qr(random.normal(size=(3, 3)))[0]
        at.append(place + np.array([[0, 0, 0], [0.0816, 0.0577, 0], [-0.0816, 0.0577, 0]]) @ turn)
    elements += ["O", "H", "H"] * len(grid)

    size = len(pigment)
    box = sap_box(side, elements, np.concatenate(at), beside)
    box.run(1500, 0.0002, 50, 400, say=500)
    box.run(7000, 0.0005, 400, 300, say=1000)
    box.run(5000, 0.0005, 300, 300, say=1000)
    water = np.array(elements) == "O"
    water[:size] = False
    report(box, box.at[water])
    return box, ["pigment"] * size + ["water"] * (len(elements) - size)


def main():
    name = sys.argv[1]
    box, parts = {"glass": glass, "sap": sap, "water": water}[name]()
    OUT.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(OUT / f"{name}.npz", side=box.side, elements=np.array(box.elements), parts=np.array(parts), at=box.at % box.side)
    print("saved", OUT / f"{name}.npz")


if __name__ == "__main__":
    main()
