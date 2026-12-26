"""The measured shapes of large molecules, small enough for the page to draw hundreds of them.

Usage: python pipeline/bodies.py

Each is a map of how far its surface lies from its middle in every direction, like the relief of a globe, and of what
is at the surface there. Writes apps/web/src/bodies.json.
"""

import base64
import json

import numpy as np
from scipy.spatial import cKDTree

from common import ROOT
from molecules import places, structure

OUT = ROOT / "apps/web/src/bodies.json"
ROWS, COLUMNS = 32, 64
# How far around the middle of an atom water cannot get, in nanometres.
ATOM = 0.2
RNA = {"A", "C", "G", "U", "DA", "DC", "DG", "DT"}


def level(at):
    """Turned so that its longest side lies along x and its shortest along z."""
    at = at - (at.min(0) + at.max(0)) / 2
    _, axes = np.linalg.eigh(np.cov(at.T))
    axes = axes[:, ::-1]
    axes[:, 2] *= np.sign(np.linalg.det(axes))
    return at @ axes


def haemoglobin():
    """In a human, with oxygen (Park et al. 2006). The file has one half of it, and the other is the same turned around."""
    atoms = [atom for atom in structure("2DN1") if atom["auth_comp_id"] not in ("HOH", "MBN", "TOL")]
    at = places(atoms)
    haem = np.array([atom["auth_comp_id"] in ("HEM", "OXY") for atom in atoms])
    return np.concatenate([at, np.stack([at[:, 1], at[:, 0], -at[:, 2]], 1)]), np.tile(haem, 2)


def nucleosome():
    """A bead of protein with DNA around it (Davey et al. 2002)."""
    atoms = [atom for atom in structure("1KX5") if atom["auth_comp_id"] not in ("HOH", "CL", "MN")]
    at = places(atoms)
    dna = np.array([atom["auth_comp_id"] in RNA for atom in atoms])
    # The loose ends of the proteins stick out like threads, and differ from one bead to the next.
    kept = dna | (cKDTree(at).query_ball_point(at, 1.0, return_length=True) > 150)
    return at[kept], dna[kept]


def ribosome():
    """Of a soil bacterium (Sohmen et al. 2015)."""
    atoms = structure("3J9W")
    return places(atoms), np.array([atom["auth_comp_id"] in RNA for atom in atoms])


def photosystem():
    """Photosystem II of a pea, with what catches light for it (Su et al. 2017)."""
    atoms = structure("5XNL")
    return places(atoms), np.array([atom["auth_comp_id"] in ("CLA", "CHL", "PHO", "LUT", "BCR", "XAT", "NEX") for atom in atoms])


def globe(at, marked):
    """For every direction, how far out the surface is, and which share of what is close to it is marked."""
    at = level(at)
    tree = cKDTree(at)
    down = (np.arange(ROWS) + 0.5) / ROWS * np.pi
    around = np.arange(COLUMNS) / COLUMNS * 2 * np.pi
    down, around = np.meshgrid(down, around, indexing="ij")
    ways = np.stack([np.sin(down) * np.cos(around), np.sin(down) * np.sin(around), np.cos(down)], -1).reshape(-1, 3)
    far = np.linalg.norm(at, axis=1).max() + ATOM
    surface = np.zeros(len(ways))
    share = np.zeros(len(ways))
    for i, way in enumerate(ways):
        # From outside to the first atom that is in the way.
        for reach in np.arange(far, 0, -0.05):
            near = tree.query_ball_point(way * reach, 1.6 * ATOM)
            if near:
                surface[i] = reach
                close = tree.query_ball_point(way * (reach - 0.3), 0.7)
                share[i] = marked[close].mean() if close else marked[near].mean()
                break
    # Where one can look right through, there is still something close by.
    surface = np.maximum(surface, 0.35 * np.median(surface))
    return surface.reshape(ROWS, COLUMNS), share.reshape(ROWS, COLUMNS), np.ptp(at, axis=0)


def main():
    index = {}
    for make in (haemoglobin, nucleosome, ribosome, photosystem):
        surface, share, size = globe(*make())
        text = lambda values: base64.b64encode(np.round(np.clip(values, 0, 1) * 255).astype(np.uint8).tobytes()).decode()
        index[make.__name__] = {"far": round(float(surface.max()), 3), "surface": text(surface / surface.max()), "marked": text(share)}
        print(f"{make.__name__}: {np.round(size, 1)} nm, from {surface.min():.1f} to {surface.max():.1f} nm from its middle, {100 * share.mean():.0f}% marked")
    OUT.write_text(json.dumps({"rows": ROWS, "columns": COLUMNS, **index}, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"{OUT.name}: {OUT.stat().st_size / 1000:.0f} kB")


if __name__ == "__main__":
    main()
