"""Lets the water in the rain and in the sap of a petal move on from the moment that is on the page.

Usage: python pipeline/motion.py barrel|petal

It starts from the atoms in apps/web/public/things/barrel.bin or petal.bin, gives each the speed it has at that
temperature, and works out where they go in the next few picoseconds, with the forces of simulate.py. Writes
apps/web/public/things/barrel-motion.bin or petal-motion.bin: for each picture of the film, and in it for each atom in the
order of the first file, how far it has gone since the picture before, as three whole numbers of a byte each, in steps
of UNIT nanometres. The first picture says how far it is from the place in the first file.

With forces that end after 0.9 nanometres, the molecules wander off about 2.5 times as fast as they do in real water. So a
picosecond of the film stands for about 2.5 real ones.
"""

import json
import sys

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree

from common import ROOT
from simulate import sap_box, water_box

THINGS = ROOT / "apps/web/public/things"
UNIT = 0.002
FRAMES = 64
# Picoseconds between two pictures of the film, and of a step in the simulation.
BETWEEN = 0.05
STEP = 0.0005
# Places are kept this often, and then smoothed over about this long: the fastest trembling of hydrogen would only flicker.
KEPT = 0.005
SMOOTH = 0.02
KELVIN = {"barrel": 288, "petal": 300}


def main():
    name = sys.argv[1]
    about = json.loads((ROOT / "apps/web/src/molecules.json").read_text(encoding="utf-8"))[name]
    count, side = about["count"], about["sides"][0][0]
    file = (THINGS / f"{name}.bin").read_bytes()
    start = np.frombuffer(file, "<i2", count * 3).reshape(-1, 3) / 1000
    kinds = [about["kinds"][kind] for kind in file[count * 6 :]]
    elements = np.array([kind[0] for kind in kinds])
    pigment = np.array([kind[1:] == ["pigment"] for kind in kinds])

    # Each water molecule together: an oxygen and the two hydrogens nearest to it.
    solute, oxygen, hydrogen = np.flatnonzero(pigment), np.flatnonzero((elements == "O") & ~pigment), np.flatnonzero((elements == "H") & ~pigment)
    near = cKDTree(start[hydrogen] % side, boxsize=side).query(start[oxygen] % side, k=2)
    assert near[0].max() < 0.13 and len(np.unique(near[1])) == len(hydrogen)
    order = np.concatenate([solute, np.column_stack([oxygen, hydrogen[near[1]]]).ravel()])
    names = [str(element) for element in elements[order]]
    if len(solute):
        gaps = np.linalg.norm((start[solute][:, None] - start[solute][None] + side / 2) % side - side / 2, axis=-1)
        reach = np.where((elements[solute][:, None] == "H") | (elements[solute][None] == "H"), 0.125, 0.17)
        beside = {i: [int(j) for j in np.flatnonzero((row < reach[i]) & (row > 0))] for i, row in enumerate(gaps)}
        box = sap_box(side, names, start[order], beside)
    else:
        box = water_box(side, names, start[order])

    # The places on the way, not put back into the block, from a little before the first picture to a little after the last.
    kelvin = KELVIN[name]
    kept = [box.at.copy()]
    for _ in range(round((FRAMES * BETWEEN + 6 * SMOOTH) / KEPT)):
        box.run(round(KEPT / STEP), STEP, kelvin, kelvin, say=0)
        kept.append(box.at.copy())
        if len(kept) % 100 == 0:
            print(f"  {len(kept) * KEPT:.2f} ps: {box.temperature:.0f} K", flush=True)
    path = np.array(kept) - kept[0]
    path = gaussian_filter1d(path, SMOOTH / KEPT, axis=0, mode="nearest")
    film = path[:: round(BETWEEN / KEPT)][:FRAMES]
    # Smoothing makes molecules a little smaller while they turn. Their bonds get their length back.
    first = len(solute) + np.arange(0, len(order) - len(solute), 3)
    base = np.array(kept[0])
    for n in (1, 2):
        arm = (base[first + n] - base[first] + side / 2) % side - side / 2
        moved = arm + film[:, first + n] - film[:, first]
        film[:, first + n] += moved * (0.1 / np.linalg.norm(moved, axis=-1, keepdims=True) - 1)

    # In the order of the file, and each step from where the last one really ended, so that nothing adds up.
    sorted_film = np.empty_like(film)
    sorted_film[:, order] = film
    at = np.zeros((count, 3))
    out = np.empty((FRAMES, count, 3), "i1")
    for i, frame in enumerate(sorted_film):
        steps = np.rint((frame - at) / UNIT)
        assert np.abs(steps).max() < 128, f"{np.abs(steps).max() * UNIT} nm in one step"
        out[i] = steps
        at += steps * UNIT
    target = THINGS / f"{name}-motion.bin"
    target.write_bytes(out.tobytes())
    far = np.linalg.norm(film[-1][first] - film[0][first], axis=1)
    # How fast they spread, once they have left the cage of their first neighbours.
    spread = [((film[n:, first] - film[:-n, first]) ** 2).sum(-1).mean() for n in (15, 40)]
    speed = (spread[1] - spread[0]) / (25 * BETWEEN) / 6
    print(f"{target.name}: {target.stat().st_size / 1000:.0f} kB, {FRAMES} pictures in {FRAMES * BETWEEN:.1f} ps; molecules went {np.sqrt((far**2).mean()):.3f} nm, "
          f"the farthest {far.max():.3f} nm; they spread with {speed * 1000:.1f}e-9 m2/s, and real water at 15 degrees with 1.8e-9")


if __name__ == "__main__":
    main()
