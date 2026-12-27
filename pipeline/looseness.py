"""Works out how loosely each atom of a large molecule is held, from how many others are packed around it.

Usage: python pipeline/looseness.py

Where a protein is packed tightly its atoms hardly move, and where it sticks out into the water they flap about. How far an
atom goes, squared, is one over the number of others within 0.735 nanometres of it, which agrees well with what X-rays
measure (Halle 2002, Proceedings of the National Academy of Sciences 99, 1274). Checks that on haemoglobin first.

Writes it into the upper three bits of the kinds in apps/web/public/things/*.bin. Can be run again: it reads only the lower ones.
"""

import json

import numpy as np
from scipy.spatial import cKDTree

from common import ROOT
from molecules import INDEX, OUT, SLOPE, places, structure

# Those made of proteins, DNA, RNA and cellulose.
SOFT = ["blood", "fence", "hair", "heap", "leaf", "white", "brain", "heart", "lung", "kidney", "apple"]
REACH = 0.735
# From the tightest step to the loosest one: the same as in crystal.ts.
LOW, HIGH = 0.76, 1.6


def held(at, sides=None, depth=None):
    """How far each atom goes, as a share of what is usual among them."""
    around = at
    if sides is not None:
        around = np.concatenate([at + np.array([i, j, k]) @ sides for i in (0, -1, 1) for j in (0, -1, 1) for k in (0, -1, 1)])
        around = around[((around > at.min(0) - REACH) & (around < at.max(0) + REACH)).all(1)]
    near = cKDTree(around).query_ball_point(at, REACH, return_length=True, workers=-1) - 1.0
    if depth:
        # Only a slab along the opening is kept. What was cut away above and below still holds on to what is left.
        lean = np.cos(np.arctan(SLOPE))
        above = (SLOPE * np.hypot(at[:, 0], at[:, 1]) - at[:, 2]) * lean
        whole = np.ones(len(at))
        for gap in (above, depth * lean - above):
            cap = np.clip(REACH - np.maximum(gap, 0), 0, REACH)
            whole -= cap**2 * (3 * REACH - cap) / (4 * REACH**3)
        near /= np.maximum(whole, 0.2)
    far = 1 / np.sqrt(np.maximum(near, 4))
    # Bonds are stiff, so an atom can hardly go further than the ones it is bound to.
    pairs = cKDTree(at).query_pairs(0.2, output_type="ndarray")
    for _ in range(3):
        beside = np.bincount(pairs.ravel(), far[pairs[:, ::-1]].ravel(), len(at))
        far = (far + beside) / (1 + np.bincount(pairs.ravel(), minlength=len(at)))
    return far / np.sqrt(np.mean(far**2))


def main():
    atoms = [atom for atom in structure("2DN1") if atom["group_PDB"] == "ATOM"]
    at = places(atoms)
    whole = np.concatenate([at, np.stack([at[:, 1], at[:, 0], -at[:, 2]], 1)])
    blur = np.array([float(atom["B_iso_or_equiv"]) for atom in atoms])
    print(f"haemoglobin: goes along with what X-rays found by {np.corrcoef(held(whole)[: len(at)] ** 2, blur)[0, 1]:.2f}, where 1 would be perfect")
    index = json.loads(INDEX.read_text(encoding="utf-8"))
    for name in SOFT:
        about = index[name]
        path = OUT / about["file"]
        raw = path.read_bytes()
        count = about["count"]
        where = np.frombuffer(raw, "<i2", count * 3).reshape(-1, 3) / 1000
        kinds = np.frombuffer(raw, np.uint8, count, count * 6) & 31
        assert kinds.max() < len(about["kinds"]) <= 32
        far = held(where, None if about.get("single") else np.array(about["sides"]), about["depth"] if about.get("single") and name != "leaf" else None)
        step = np.clip(np.round(7 * np.log(far / LOW) / np.log(HIGH / LOW)), 0, 7).astype(np.uint8)
        path.write_bytes(raw[: count * 6] + (kinds | step << 5).tobytes())
        about["loose"] = True
        print(f"{name}: {np.bincount(step, minlength=8) * 100 // count} % in each step")
    INDEX.write_text(json.dumps(index, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
