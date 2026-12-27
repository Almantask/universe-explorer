"""Works out how far from the nucleus the electrons of an atom are, by solving the equation of Schrödinger for them.

Usage: python pipeline/electrons.py

Each electron moves in the pull of the nucleus and in the push of all the others, spread out as they are. That push depends
on where the electrons are, so it is worked out again and again until nothing changes any more. This is density functional
theory in its simplest form, the local density approximation of Kohn and Sham (1965) with the correlation of Vosko, Wilk and
Nusair (1980). The energies are checked against the reference data of NIST, which were made in the same way.

Writes apps/web/src/electrons.json: for each element and each kind of orbital how tightly it is bound, in electronvolts, and
how high the wave is from near the nucleus to far out, times the distance, in steps that are as many times as far each.
"""

import json

import numpy as np
from scipy.integrate import cumulative_simpson, simpson
from scipy.linalg import eigh_tridiagonal, solve_banded

from common import ROOT

OUT = ROOT / "apps/web/src/electrons.json"
BOHR = 52.917721
HARTREE = 27.211386
# How many electrons are in each kind of orbital of an atom that is alone: the shell, and 0 to 2 for s, p and d.
ATOMS = {
    "H": (1, "1s1"),
    "C": (6, "1s2 2s2 2p2"),
    "N": (7, "1s2 2s2 2p3"),
    "O": (8, "1s2 2s2 2p4"),
    "Na": (11, "1s2 2s2 2p6 3s1"),
    "Mg": (12, "1s2 2s2 2p6 3s2"),
    "Al": (13, "1s2 2s2 2p6 3s2 3p1"),
    "Si": (14, "1s2 2s2 2p6 3s2 3p2"),
    "P": (15, "1s2 2s2 2p6 3s2 3p3"),
    "S": (16, "1s2 2s2 2p6 3s2 3p4"),
    "Cl": (17, "1s2 2s2 2p6 3s2 3p5"),
    "K": (19, "1s2 2s2 2p6 3s2 3p6 4s1"),
    "Ca": (20, "1s2 2s2 2p6 3s2 3p6 4s2"),
    "Mn": (25, "1s2 2s2 2p6 3s2 3p6 3d5 4s2"),
    "Fe": (26, "1s2 2s2 2p6 3s2 3p6 3d6 4s2"),
}
# Total energies in hartree, from the Atomic Reference Data for Electronic Structure Calculations of NIST (LDA).
KNOWN = {"H": -0.445671, "C": -37.425749, "N": -54.025016, "O": -74.473077, "Na": -161.440060, "Mg": -199.139406, "Al": -241.315573, "Si": -288.198397, "Cl": -458.664179, "Ca": -675.742283, "Fe": -1261.093056}
# Picometres, and steps in between.
FROM, TO, POINTS = 0.3, 800, 80


def exchange_correlation(density):
    """The energy for each electron and the potential, in hartree."""
    density = np.maximum(density, 1e-30)
    rs = (3 / (4 * np.pi * density)) ** (1 / 3)
    energy = -0.75 * (3 / np.pi) ** (1 / 3) * density ** (1 / 3)
    potential = 4 / 3 * energy
    a, x0, b, c = 0.0310907, -0.10498, 3.72744, 12.9352
    x = np.sqrt(rs)
    q = np.sqrt(4 * c - b * b)
    full = x * x + b * x + c
    at0 = x0 * x0 + b * x0 + c
    turn = np.arctan(q / (2 * x + b))
    correlation = a * (np.log(x * x / full) + 2 * b / q * turn - b * x0 / at0 * (np.log((x - x0) ** 2 / full) + 2 * (b + 2 * x0) / q * turn))
    slope = a * (2 / x - (2 * x + b) / full - 4 * b / (q * q + (2 * x + b) ** 2) - b * x0 / at0 * (2 / (x - x0) - (2 * x + b) / full - 4 * (b + 2 * x0) / (q * q + (2 * x + b) ** 2)))
    return energy + correlation, potential + correlation - x / 6 * slope


def solve(protons, filling, points=4000):
    """The radial functions u = r R of all kinds of orbital, on a grid that is fine near the nucleus."""
    # r = exp(x) / Z. With u = sqrt(r) v the equation becomes an eigenproblem with a banded matrix.
    x = np.linspace(-8.5, np.log(60 * protons), points)
    h = x[1] - x[0]
    r = np.exp(x) / protons
    density = first_guess(protons, r)
    orbitals = []
    for step in range(200):
        shell = 4 * np.pi * r**3 * density
        inside = cumulative_simpson(shell, dx=h, initial=0)
        outside = cumulative_simpson((shell / r)[::-1], dx=h, initial=0)[::-1]
        push = inside / r + outside
        energy_xc, potential_xc = exchange_correlation(density)
        potential = -protons / r + push + potential_xc
        orbitals = []
        for l in sorted({l for _, l, _ in filling}):
            wanted = [(n, count) for n, l_, count in filling if l_ == l]
            # -v''/2 + ((l + 1/2)²/2 + r² V) v = E r² v, made symmetric by dividing by r on both sides.
            main = (1 / h**2 + 0.5 * (l + 0.5) ** 2 + r**2 * potential) / r**2
            side = -0.5 / h**2 / (r[:-1] * r[1:])
            # Between the first point and the nucleus, v goes with r to the power of l + 1/2.
            missing = np.exp(-h * (l + 0.5))
            main[0] -= 0.5 * missing / h**2 / r[0] ** 2
            _, vectors = eigh_tridiagonal(main, side, select="i", select_range=(0, max(n for n, _ in wanted) - l - 1))
            for n, count in wanted:
                v = vectors[:, n - l - 1] / r
                # The numbers in that matrix are so far apart that what comes out is not exact. A few more steps make it so.
                for _ in range(3):
                    energy = (0.5 * (np.sum(np.diff(v, append=0) ** 2) + (1 - missing) * v[0] ** 2) / h**2 + np.sum((0.5 * (l + 0.5) ** 2 + r**2 * potential) * v * v)) / np.sum(r * r * v * v)
                    middle = main * r**2 - energy * r**2
                    beside = np.full(points, -0.5 / h**2)
                    v = solve_banded((1, 1), [beside, middle, beside], r**2 * v)
                    v /= np.sqrt(np.sum(r * r * v * v))
                u = v * np.sqrt(r)
                u /= np.sqrt(simpson(u * u * r, dx=h))
                orbitals.append((n, l, count, energy, u))
        fresh = sum(count * u * u for _, _, count, _, u in orbitals) / (4 * np.pi * r**2)
        change = simpson(np.abs(fresh - density) * 4 * np.pi * r**3, dx=h)
        density = density + 0.35 * (fresh - density)
        if change < 1e-7:
            break
    shell = 4 * np.pi * r**3 * density
    total = sum(count * energy for _, _, count, energy, _ in orbitals) - 0.5 * simpson(shell * push, dx=h) + simpson(shell * (energy_xc - potential_xc), dx=h)
    return r, h, orbitals, total, step


def first_guess(protons, r):
    """Thomas and Fermi's atom, roughly: enough to start from."""
    size = 0.8853 / protons ** (1 / 3)
    guess = np.exp(-r / size) / r
    volume = 4 * np.pi * np.trapezoid(guess * r**2, r)
    return guess * protons / volume


def main():
    out = {"from": FROM, "to": TO, "atoms": {}}
    for element, (protons, text) in ATOMS.items():
        filling = [(int(one[0]), "spd".index(one[1]), int(one[2:])) for one in text.split()]
        assert sum(count for *_, count in filling) == protons
        r, h, orbitals, total, steps = solve(protons, filling)
        known = KNOWN.get(element)
        print(f"{element}: {total:.4f} hartree after {steps} rounds" + (f", NIST {known:.4f}" if known else ""))
        assert known is None or abs(total - known) < 2e-3 * max(1, abs(known) / 50), "not what NIST has"
        about = {}
        if protons == 1:
            # An electron on its own can be worked out exactly: only between several of them it takes an approximation.
            orbitals = [(1, 0, 1, -0.5, 2 * r * np.exp(-r))]
        for n, l, _, energy, u in orbitals:
            share = cumulative_simpson(u * u * r, dx=h, initial=0)
            half, outside = np.interp([0.5 * share[-1], 0.9 * share[-1]], share, r)
            # The outermost part always counts as a crest.
            u = u * np.sign(np.interp(outside, r, u))
            wave = np.interp(np.log(FROM * (TO / FROM) ** np.linspace(0, 1, POINTS) / BOHR), np.log(r), u)
            wave = np.round(999 * wave / np.abs(wave).max()).astype(int)
            assert np.count_nonzero(np.diff(np.sign(wave[wave != 0]))) == n - l - 1, (element, n, l, wave)
            about[f"{n}{'spd'[l]}"] = {"eV": round(float(-energy * HARTREE), 1), "wave": wave.tolist()}
            print(f"    {n}{'spd'[l]}: {-energy * HARTREE:.0f} eV, half of the time within {half * BOHR:.1f} pm")
        out["atoms"][element] = about
    OUT.write_text(json.dumps(out, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"{OUT.name}: {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
