"""
What lies at the surface of an opening among large molecules: the atoms for the page, and pictures of the same
molecules further out, where there are far too many atoms to send. Everything comes from what arrange.py saved.
"""

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation

import arrange
from arrange import OUT, names_of
from molecules import SLOPE, places, structure


def gap(at):
    """How far below the surface of the opening something lies, in nanometres."""
    return SLOPE * np.hypot(at[:, 0], at[:, 1]) - at[:, 2]


def repeated(kept, reach, size):
    """Where the bodies of a space that repeats lie near the surface, up to `reach` from the middle."""
    space = kept["space"]
    turns = Rotation.from_quat(kept["turns"])
    count = np.ceil((reach + space / 2) / space).astype(int)
    top = int(np.ceil(reach * SLOPE / space[2])) + 1
    middle = kept["at"] - space * np.round(kept["at"] / space)
    for i in range(-count[0], count[0] + 1):
        for j in range(-count[1], count[1] + 1):
            for k in range(-1, top + 1):
                at = middle + np.array([i, j, k]) * space
                below = gap(at)
                for n in np.flatnonzero((below > -size) & (below < size + 14) & (np.hypot(at[:, 0], at[:, 1]) < reach + size)):
                    yield turns[int(n)], at[n]


def haemoglobin(reach):
    kept = np.load(OUT / "haemoglobin.npz")
    at, elements, parts = arrange.tetramer()
    for turn, place in repeated(kept, reach, 4.0):
        yield turn.apply(at - kept["middle"]) + place, elements, parts


def ribosomes(reach):
    kept = np.load(OUT / "ribosomes.npz")
    atoms = structure("3J9W")
    chain = np.array([atom["auth_asym_id"] for atom in atoms])
    residues = np.array([atom["auth_comp_id"] for atom in atoms])
    parts = np.where(np.isin(chain, ["AX", "AY"]), "RNA with the plan", np.where(chain == "AZ", "new protein", np.where(np.char.str_len(residues) == 1, "RNA of the ribosome", "protein of the ribosome")))
    at = places(atoms) - kept["middle"]
    for turn, place in repeated(kept, reach, 15.0):
        yield turn.apply(at) + place, names_of(atoms), parts


def eased(at):
    """Where bent DNA brings two atoms nearer to each other than any bond does, they move apart, by less than their own size."""
    for _ in range(12):
        near = cKDTree(at).query_pairs(0.125, output_type="ndarray")
        if not len(near):
            break
        way = at[near[:, 0]] - at[near[:, 1]]
        far = np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-3)
        push = way / far * (0.135 - far) / 2
        np.add.at(at, near[:, 0], push)
        np.add.at(at, near[:, 1], -push)
    return at


def chromatin(reach):
    kept = np.load(OUT / "chromatin.npz")
    core = [atom for atom in structure("1KX5") if atom["auth_comp_id"] not in ("HOH", "CL", "MN")]
    at = places(core)
    elements = names_of(core)
    parts = np.array(["DNA" if atom["auth_asym_id"] in "IJ" else "protein" for atom in core])
    for body in kept["bodies"]:
        turned = Rotation.from_quat(body[:4]).apply(at) + body[4:]
        if np.hypot(*turned.mean(0)[:2]) < reach + 7:
            yield turned, elements, parts
    short = [atom for atom in structure("1BNA") if atom["auth_comp_id"] != "HOH"]
    number = np.array([int(atom["auth_seq_id"]) for atom in short])
    pair = np.where(number > 12, 25 - number, number) - 1
    where = places(short)
    letters = []
    # Each pair of letters, from the first of its own kind.
    for i in range(2, 10):
        turn, move = Rotation.from_quat(kept["frames"][i][:4]), kept["frames"][i][4:]
        letters.append((turn.inv().apply(where[pair == i] - move), names_of([short[n] for n in np.flatnonzero(pair == i)])))
    random = np.random.default_rng(2)
    near = [link for link in kept["links"] if np.hypot(link[4], link[5]) < reach + 2]
    batch = []
    for link in near:
        own, kinds = letters[random.integers(len(letters))]
        batch.append((Rotation.from_quat(link[:4]).apply(own) + link[4:], kinds))
    for start in range(0, len(batch), 400):
        some = batch[start : start + 400]
        kinds = np.concatenate([one for _, one in some])
        yield eased(np.concatenate([one for one, _ in some])), kinds, np.full(len(kinds), "DNA between")


def cellulose(reach):
    """Each thread is a piece of the crystal, 18 molecules thick, standing up with a lean of 10 degrees."""
    from crystals import fill, lay, read_cif
    from common import DATA, download

    text = download("https://www.crystallography.net/cod/4114994.cif", DATA / "crystals/4114994.cif").read_text(encoding="utf-8")
    cell, symmetries, listed = read_cif(text)
    # Along the molecules is the third side here, and it stands upright.
    sides, atoms = lay(cell, fill(symmetries, listed))
    names = np.array([element for element, _ in atoms])
    shares = np.array([place for _, place in atoms])
    # The two molecules of a cell: one through its corner, one through its middle.
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components

    steps = np.stack(np.meshgrid(*[np.arange(-1, 2)] * 3, indexing="ij"), -1).reshape(-1, 3)
    block = (shares[None] + steps[:, None]).reshape(-1, 3)
    # Bonds to hydrogen are shorter. What is further from it is only held by a hydrogen bond, to the molecule beside.
    pairs = cKDTree(block @ sides).query_pairs(0.165, output_type="ndarray")
    light = np.tile(names, len(steps)) == "H"
    long = np.linalg.norm((block[pairs[:, 0]] - block[pairs[:, 1]]) @ sides, axis=1)
    pairs = pairs[(long < 0.12) | ~(light[pairs[:, 0]] | light[pairs[:, 1]])]
    _, chain = connected_components(coo_matrix((np.ones(len(pairs)), pairs.T), shape=(len(block),) * 2), directed=False)
    middles = {}
    for n in np.unique(chain):
        own = block[chain == n]
        # Only those that are whole in all three layers, but for an atom at either end.
        if len(own) > 3 * len(shares) / 2 - 3:
            middles[n] = own[:, :2].mean(0)
    # Hydrogen bonds hold them side by side in sheets. Of these, one with 2, then 3, 4, 4, 3 and 2 molecules make a thread.
    strands = {}
    for n, middle in middles.items():
        kind = "corner" if np.abs(middle - np.round(middle)).max() < 0.12 else "centre"
        base = np.round(middle) if kind == "corner" else np.floor(middle) + 0.5
        if kind not in strands:
            own = block[chain == n]
            keep = (own[:, 2] >= 0) & (own[:, 2] < 1)
            strands[kind] = (own[keep] - [*base, 0], np.tile(names, len(steps))[chain == n][keep])
    assert set(strands) == {"corner", "centre"}, middles
    pieces, kinds = [], []
    for sheet, count in enumerate((2, 3, 4, 4, 3, 2)):
        x = sheet * 0.5
        kind = "corner" if sheet % 2 == 0 else "centre"
        own, element = strands[kind]
        first = -(count - 1) / 2
        # Every other sheet lies half a step along.
        offset = np.round(first * 2) / 2
        if (offset % 1 != 0) != (kind == "centre"):
            offset += 0.5
        for n in range(count):
            pieces.append(own + [x, offset + n, 0])
            kinds.append(element)
    thread, kinds = np.concatenate(pieces), np.concatenate(kinds)
    thread[:, :2] -= thread[:, :2].mean(0)
    length = np.linalg.norm(sides[2])
    kept = np.load(OUT / "cellulose.npz")
    lean = Rotation.from_euler("x", 10, degrees=True)
    print(f"a thread: {len(thread)} atoms on {length:.3f} nm, {np.ptp((thread @ sides)[:, 0]):.2f} by {np.ptp((thread @ sides)[:, 1]):.2f} nm", flush=True)
    # The middle one has a carbon at the very middle of the opening.
    start = lean.apply(Rotation.from_euler("z", kept["spin"][0], degrees=True).apply(thread @ sides))
    carbon = start[kinds == "C"][np.argmin(np.linalg.norm(start[kinds == "C"] - [0, 0, 0.5], axis=1))]
    for place, spin in zip(kept["at"], kept["spin"]):
        if np.hypot(*place) > reach + 3:
            continue
        top = SLOPE * np.hypot(*place) + carbon[2]
        steps_up = np.arange(np.floor((top - 7) / length), np.ceil((top + 4) / length) + 1)
        whole = (thread[None] + np.array([[0, 0, step] for step in steps_up])[:, None]).reshape(-1, 3) @ sides
        turned = lean.apply(Rotation.from_euler("z", spin, degrees=True).apply(whole))
        yield turned + [*place, 0] - carbon, np.tile(kinds, len(steps_up)), np.full(len(whole), "cellulose")


SCENES = {"haemoglobin": haemoglobin, "ribosomes": ribosomes, "chromatin": chromatin, "cellulose": cellulose}


def surface(name, depth, reach=28.0):
    """The atoms that can be seen at the surface, for the page."""
    found = [[], [], []]
    for at, elements, parts in SCENES[name](reach):
        below = gap(at)
        keep = (below >= -1e-6) & (below <= depth) & (np.hypot(at[:, 0], at[:, 1]) < reach)
        for out, values in zip(found, (at, elements, parts)):
            out.append(values[keep])
    return [np.concatenate(values) for values in found]


def picture(name, width, pixels, reach_down, tones):
    """
    The same molecules in a picture `width` nanometres wide, seen from above. `tones` has a colour for each part. What lies
    deeper is darker. Returns the colours.
    """
    pixel = width / pixels
    nearest = np.full(pixels * pixels, 1e9, np.float32)
    kind = np.zeros(pixels * pixels, np.uint8)
    order = list(tones)
    for at, _, parts in SCENES[name](width / 2 * 1.02):
        below = gap(at)
        keep = (below >= 0) & (below < reach_down)
        if not keep.any():
            continue
        at, below = at[keep], below[keep].astype(np.float32)
        what = np.array([order.index(part) for part in parts[keep]], np.uint8)
        # An atom covers a little more than one place.
        for dx, dy in ((0, 0), (0.16, 0), (-0.16, 0), (0, 0.16), (0, -0.16)):
            column = np.floor((at[:, 0] + dx + width / 2) / pixel).astype(int)
            row = np.floor((width / 2 - at[:, 1] - dy) / pixel).astype(int)
            inside = (column >= 0) & (column < pixels) & (row >= 0) & (row < pixels)
            index = row[inside] * pixels + column[inside]
            value = below[inside] + (0.05 if dx or dy else 0)
            before = np.argsort(-value, kind="stable")
            index, value, seen = index[before], value[before], what[inside][before]
            better = value < nearest[index]
            nearest[index[better]] = value[better]
            kind[index[better]] = seen[better]
    nearest, kind = nearest.reshape(pixels, pixels), kind.reshape(pixels, pixels)
    there = nearest < reach_down
    height = -np.where(there, nearest, reach_down)
    soft = ndimage.gaussian_filter(height, 0.7)
    down, right = np.gradient(soft, pixel)
    light = np.clip((0.8 + 0.42 * down * 0.5 + 0.42 * right * 0.5) / np.sqrt(1 + 0.25 * (down**2 + right**2)), 0, 1.2)
    # Narrow gaps between molecules get little light.
    hidden = np.clip(1 + (soft - ndimage.gaussian_filter(height, 3.0 / pixel)) / 4.5, 0.35, 1.15)
    shade = (0.35 + 0.8 * light) * hidden * np.clip(1 + soft / reach_down * 0.8, 0.12, 1)
    colors = np.array([tones[part] for part in order], float)[kind]
    colors = np.stack([ndimage.gaussian_filter(colors[..., i], 0.5) for i in range(3)], -1)
    print(f"{name}: {100 * there.mean():.0f}% of the picture shows a molecule", flush=True)
    return colors * shade[..., None]
