"""Arranges molecules whose shape was measured the way they lie in living things, where nobody can measure every single one.

Usage: python pipeline/arrange.py haemoglobin|chromatin|cellulose|ribosomes ...

- Haemoglobin: as many as in a red cell, 330 grams in a litre, pushed apart until they do not overlap.
- Chromatin: nucleosomes on a string of DNA. The DNA between two of them is bent and twisted as in the crystal
  of a short piece, and its length varies. That alone decides where the next one goes.
- Cellulose: threads of 18 molecules in the wall of a wood cell, all in nearly the same direction.
- Ribosomes: as many as in a growing bacterium, at random.

The middle one lies so that the atom the zoom ends at is at the origin. The surface of the opening rises from there by
25 degrees. The results go to data/simulated, for molecules.py to pack and for the pictures around them.
"""

import sys

import numpy as np
from scipy import ndimage
from scipy.spatial.transform import Rotation

from common import DATA
from crowds import balls, crowd
from molecules import SLOPE, places, structure

OUT = DATA / "simulated"


def shape_of(at, voxel=0.35, around=0.3):
    """A molecule as a solid shape, for pushing it around, and where its middle is."""
    low = at.min(0) - 1
    grid = np.zeros(np.ceil((np.ptp(at, axis=0) + 2) / voxel).astype(int), bool)
    grid[tuple(((at - low) / voxel).round().astype(int).T)] = True
    solid = ndimage.binary_closing(ndimage.binary_dilation(grid, iterations=max(1, round(around / voxel))), iterations=2)
    return solid, low + np.array(ndimage.center_of_mass(solid)) * voxel


def packable(solid, voxel, smallest, most, margin):
    """Its balls, each a little larger, so that no two molecules come closer than atoms do."""
    at, radius = balls(solid, voxel, smallest, cover=0.99, most=most)
    return at, radius + margin


def names_of(atoms):
    return np.array([atom["type_symbol"].capitalize() for atom in atoms])


def tetramer():
    """Whole haemoglobin with its oxygen: the crystal holds half of it, and the other half follows by a turn."""
    atoms = [atom for atom in structure("2DN1") if atom["auth_comp_id"] not in ("HOH", "MBN", "TOL")]
    at = places(atoms)
    other = np.stack([at[:, 1], at[:, 0], -at[:, 2]], 1)
    parts = np.array([{"HEM": "haem", "OXY": "oxygen it carries"}.get(atom["auth_comp_id"], "protein") for atom in atoms])
    return np.concatenate([at, other]), np.tile(names_of(atoms), 2), np.tile(parts, 2)


def towards(normal, spin=0.0):
    """A turn that makes a direction point at the camera."""
    turn, _ = Rotation.align_vectors([[0, 0, 1]], [normal])
    return Rotation.from_euler("z", spin, degrees=True) * turn


def haemoglobin():
    at, elements, parts = tetramer()
    iron = int(np.flatnonzero(elements == "Fe")[0])
    ring = at[(parts == "haem") & (elements == "N") & (np.linalg.norm(at - at[iron], axis=1) < 0.25)]
    normal = np.linalg.svd(ring - ring.mean(0))[2][2]
    # From the side of its oxygen, which is where it is open.
    if normal @ (at[parts == "oxygen it carries"][0] - at[iron]) < 0:
        normal = -normal
    # A little aslant. The oxygen lies above, on the side that is cut away, but the whole ring is there.
    turn = Rotation.from_euler("x", 12, degrees=True) * towards(normal)
    solid, middle = shape_of(at)
    print(f"one molecule: {len(at)} atoms, {solid.sum() * 0.35**3:.0f} cubic nanometres", flush=True)
    space = np.array([120.0, 120.0, 48.0])
    # 330 grams in a litre, at 64,500 grams in a mole.
    count = round(330 / 64500 * 0.60221408 * np.prod(space))
    place, turns = crowd([packable(solid, 0.35, 0.45, 26, 0.13)], [0] * count, space, 7, held=[(turn.apply(middle - at[iron]), turn)], rounds=300)
    return {"at": place, "turns": turns.as_quat(), "space": space, "middle": middle, "count": count}


def pairs_of(atoms, first, second, length):
    """The backbone of each pair of letters in a double strand, as a list of matching places, and all its atoms."""
    names = ("P", "O5'", "C5'", "C4'", "C3'", "O3'", "C1'")
    where = {(atom["auth_asym_id"], int(atom["auth_seq_id"]), atom["auth_atom_id"].strip('"')): place for atom, place in zip(atoms, places(atoms))}
    out = []
    for a, b in zip(first, second):
        out.append(np.array([where.get((chain, number, name), [np.nan] * 3) for chain, number in (a, b) for name in names]))
    return out[:length]


def fit(source, target):
    """The turn and the step that lay one set of places over another."""
    known = np.isfinite(source).all(1) & np.isfinite(target).all(1)
    a, b = source[known], target[known]
    turn, _ = Rotation.align_vectors(b - b.mean(0), a - a.mean(0))
    return turn, b.mean(0) - turn.apply(a.mean(0))


def chromatin():
    core = [atom for atom in structure("1KX5") if atom["auth_comp_id"] not in ("HOH", "CL", "MN")]
    at = places(core)
    chain = np.array([atom["auth_asym_id"] for atom in core])
    strand = sorted({int(atom["auth_seq_id"]) for atom in core if atom["auth_asym_id"] == "I"})
    ends = pairs_of(core, [("I", n) for n in strand], [("J", -n) for n in strand], len(strand))
    short = [atom for atom in structure("1BNA") if atom["auth_comp_id"] != "HOH"]
    straight = pairs_of(short, [("A", n) for n in range(1, 13)], [("B", 25 - n) for n in range(1, 13)], 12)
    # From one pair to the next, on average, seen from the first of the two.
    steps = [fit(straight[i], straight[i + 1]) for i in range(1, 10)]
    template = straight[5]
    frames = [fit(template, pair) for pair in straight]
    inner = [(a[0].inv() * b[0], a[0].inv().apply(b[1] - a[1])) for a, b in zip(frames[1:-2], frames[2:-1])]
    turn_step = Rotation.concatenate([turn for turn, _ in inner]).mean()
    move_step = np.mean([move for _, move in inner], axis=0)
    print(f"{len(steps)} steps of DNA: {np.degrees(turn_step.magnitude()):.1f} degrees and {np.linalg.norm(move_step):.3f} nm each", flush=True)
    # The nucleosome seen from its own first and last pair of letters.
    enter, leave = fit(template, ends[0]), fit(template, ends[-1])
    middle = at[np.isin(chain, list("ABCDEFGH"))].mean(0)
    axis = np.linalg.svd(at[np.isin(chain, ["I", "J"])] - middle, full_matrices=False)[2][2]
    # End at a carbon of the DNA, in the outer turn, with the disc lying aslant.
    turn = Rotation.from_euler("x", 32, degrees=True) * towards(axis)
    laid = turn.apply(at - middle)
    dna = np.array([atom["type_symbol"] == "C" and atom["auth_asym_id"] == "I" and atom["auth_atom_id"].strip('"') == "C1'" for atom in core])
    first = int(np.flatnonzero(dna)[np.argmin(np.hypot(laid[dna][:, 0], laid[dna][:, 1] + 4.2) + 0.6 * np.abs(laid[dna][:, 2] - 1.0))])
    start = (turn, -turn.apply(at[first]))

    # A coarse shape of each, to see whether there is room.
    grain = 0.6
    size = np.array([420, 420, 150])
    low = np.array([-210.0, -210.0, -45.0])
    taken = np.zeros(np.ceil(size / grain).astype(int), bool)
    beads = np.unique(np.concatenate([np.round((at + [dx, dy, dz]) / 0.6) for dx in (-0.2, 0.2) for dy in (-0.2, 0.2) for dz in (-0.2, 0.2)]), axis=0) * 0.6
    pair_beads = template[np.isfinite(template).all(1)]
    pair_beads = np.concatenate([pair_beads * scale for scale in (1.0, 0.75)])
    random = np.random.default_rng(11)

    def cells(points):
        return np.floor((points - low) / grain).astype(int)

    def inside(point):
        """Only what lies near the surface of the opening is ever seen."""
        gap = SLOPE * np.hypot(point[0], point[1]) - point[2]
        return -9 < gap < 26 and np.hypot(point[0], point[1]) < 196

    def fits(points):
        index = cells(points)
        ok = ((index >= 0) & (index < taken.shape)).all(1)
        return ok.all() and not taken[tuple(index.T)].any()

    def mark(points):
        index = cells(points)
        index = index[((index >= 0) & (index < taken.shape)).all(1)]
        taken[tuple(index.T)] = True

    found, links = [], []

    def grow(turn, move, forward, most):
        """Adds DNA and nucleosomes to an end until there is no room any more."""
        for _ in range(most):
            for _try in range(14):
                # Between two nucleosomes lie 20 to 60 pairs of letters.
                length = int(random.integers(18, 58))
                a, b = (leave, enter) if forward else (enter, leave)
                here = (turn * a[0], turn.apply(a[1]) + move)
                path = []
                step_turn, step_move = (turn_step, move_step) if forward else (turn_step.inv(), -turn_step.inv().apply(move_step))
                for _pair in range(length):
                    bend = Rotation.from_rotvec(random.normal(0, np.radians(4.0), 3) * (1, 1, 0.3))
                    here = (here[0] * step_turn * bend, here[1] + here[0].apply(step_move))
                    path.append(here)
                after = (here[0] * step_turn, here[1] + here[0].apply(step_move))
                new_turn = after[0] * b[0].inv()
                new_move = after[1] - new_turn.apply(b[1])
                if not inside(new_turn.apply(middle) + new_move):
                    continue
                string = np.concatenate([one[0].apply(pair_beads) + one[1] for one in path[4:-4]])
                body = new_turn.apply(beads) + new_move
                if fits(string) and fits(body):
                    mark(string)
                    mark(body)
                    links.append(np.array([[*one[0].as_quat(), *one[1]] for one in path]))
                    found.append([*new_turn.as_quat(), *new_move])
                    turn, move = new_turn, new_move
                    break
            else:
                return

    def begin(turn, move):
        found.append([*turn.as_quat(), *move])
        mark(turn.apply(beads) + move)
        grow(turn, move, True, 40)
        grow(turn, move, False, 40)

    begin(*start)
    for _ in range(9000):
        turn = Rotation.random(random_state=int(random.integers(1 << 30)))
        x, y = random.uniform(-196, 196, 2)
        move = np.array([x, y, SLOPE * np.hypot(x, y) - random.uniform(-6, 20)]) - turn.apply(middle)
        if inside(turn.apply(middle) + move) and fits(turn.apply(beads) + move):
            begin(turn, move)
    found = np.array(found)
    room = np.pi * 196**2 * 35
    print(f"{len(found)} nucleosomes, {1e6 * len(found) / room / 0.60221408:.0f} micromoles in a litre, {len(links)} pieces of DNA between them", flush=True)
    return {"bodies": found, "links": np.concatenate(links), "first": first, "template": template, "frames": np.array([[*turn.as_quat(), *move] for turn, move in frames])}


def cellulose():
    """
    Threads that stand nearly upright, because the end of a post shows wood cut across. In spruce wood they are about 3
    nanometres thick, and several lie together in bundles. What fills the gaps, lignin and hemicellulose, is left out.
    """
    random = np.random.default_rng(3)
    # At this distance they fill half of the wall, as much as cellulose does in wood.
    reach, spacing = 260.0, 4.4
    count = int(reach / spacing) + 3
    i, j = np.meshgrid(np.arange(-count, count + 1), np.arange(-count, count + 1))
    points = np.stack([(i + 0.5 * (j % 2)).ravel(), (j * np.sqrt(3) / 2).ravel()], 1) * spacing
    # Bundles of a few threads each drew together as the wood dried.
    seeds = random.uniform(-reach * 1.2, reach * 1.2, (int((2.4 * reach) ** 2 / 170), 2))
    from scipy.spatial import cKDTree

    middle = np.argmin(np.hypot(*points.T))
    which = cKDTree(seeds).query(points)[1]
    centres = np.array([points[which == n].mean(0) if (which == n).any() else seeds[n] for n in range(len(seeds))])
    points = points + 0.05 * (centres[which] - points) + random.normal(0, 0.05, points.shape)
    points -= points[middle]
    keep = np.hypot(*points.T) < reach
    spin = (random.normal(0, 3, len(points)) + 25 * random.normal(size=len(seeds))[which])[keep]
    print(f"{keep.sum()} threads, {np.median(cKDTree(points[keep]).query(points[keep], k=2)[0][:, 1]):.2f} nm from each to the next", flush=True)
    order = np.argsort(np.hypot(*points[keep].T))
    return {"at": points[keep][order], "spin": spin[order]}


def ribosomes():
    """The middle one ends where the growing protein hangs on. Around it are as many as in a bacterium that grows fast."""
    atoms = [atom for atom in structure("3J9W")]
    at = places(atoms)
    chain = np.array([atom["auth_asym_id"] for atom in atoms])
    last = max(int(atom["auth_seq_id"]) for atom in atoms if atom["auth_asym_id"] == "AZ")
    first = next(i for i, atom in enumerate(atoms) if atom["auth_asym_id"] == "AZ" and int(atom["auth_seq_id"]) == last and atom["auth_atom_id"] == "N")
    trna = at[chain == "AX"]
    print("ends at", atoms[first]["auth_comp_id"], last, "of the new protein,", round(float(np.linalg.norm(trna - at[first], axis=1).min()), 2), "nm from the RNA that brought it", flush=True)
    solid, middle = shape_of(at, voxel=0.8, around=0.8)
    # Looking along the gap between the halves, with the smaller one on the left.
    small = at[np.char.startswith(chain, "A") & ~np.isin(chain, ["AX", "AY", "AZ"])].mean(0)
    large = at[np.char.startswith(chain, "B")].mean(0)
    across = (large - small) / np.linalg.norm(large - small)
    rna = np.linalg.svd(trna - trna.mean(0))[2][0]
    ahead = np.cross(across, rna)
    ahead /= np.linalg.norm(ahead)
    turn, _ = Rotation.align_vectors([[1, 0, 0], [0, 0, 1]], [across, ahead])
    space = np.array([190.0, 190.0, 90.0])
    count = round(2.4e-5 * np.prod(space))
    place, turns = crowd([balls(solid, 0.8, 1.6, most=24)], [0] * count, space, 5, held=[(turn.apply(middle - at[first]), turn)], rounds=160)
    return {"at": place, "turns": turns.as_quat(), "space": space, "middle": middle, "first": first}


JOBS = {"haemoglobin": haemoglobin, "chromatin": chromatin, "cellulose": cellulose, "ribosomes": ribosomes}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[1:] or JOBS:
        np.savez_compressed(OUT / f"{name}.npz", **JOBS[name]())
        print("saved", OUT / f"{name}.npz", flush=True)


if __name__ == "__main__":
    main()
