"""
The pictures inside a drop of blood: real cells from scans, put together the way they are in blood.

Nobody has published a scan of a whole drop that may be used. So whole red cells are cut out of a vessel in
the scan of a mouse kidney (jrc_mus-kidney-3), and a white cell out of a scan of human T cells (jrc_jurkat-1),
both from OpenOrganelle. Copies of them are pushed together until they fill as much of the space as in blood.
Only where each one lies is made up.
"""

from concurrent.futures import ThreadPoolExecutor

import numpy as np
from scipy import ndimage
from scipy.spatial.transform import Rotation

from closeups import picture
from crowds import balls, crowd
from things import SLOPE, save, tint, wall
from volumes import SCANS, organelle

KIDNEY = 0.008
# As much of blood as red cells take up in most people.
FILLED = 0.42
PLASMA = np.array([226, 186, 112.0])
RED = [(0, (74, 8, 8)), (0.35, (128, 16, 14)), (0.7, (164, 30, 22)), (1, (196, 58, 40))]
# How far one can see through plasma that has a few small things in it, in micrometres.
CLEAR = 16.0


def red_cells():
    """Whole red cells out of a small vessel, as shapes with voxels of 0.128 micrometres, and where each one lies in the scan."""
    path = SCANS / "blood/red-cells.npz"
    corner = np.array([480, 430, 100])
    if not path.exists():
        scan = organelle("jrc_mus-kidney-3", 4, corner, corner + (320, 290, 220)).astype(np.float32)
        around = ndimage.uniform_filter(scan, 5)
        rough = np.sqrt(np.maximum(ndimage.uniform_filter(scan * scan, 5) - around * around, 0))
        # Nothing else is as even as the inside of a red cell. The vessel around them is empty and light.
        core = ndimage.binary_erosion((around > 95) & (around < 140) & (rough < 5), iterations=2)
        labels, _ = ndimage.label(core)
        sizes = np.bincount(labels.ravel())
        soft = ndimage.gaussian_filter(scan, 0.7)
        found = {}
        for number, place in enumerate(ndimage.find_objects(labels), 1):
            if not 4000 < sizes[number] < 20000:
                continue
            box = tuple(slice(max(0, side.start - 12), side.stop + 12) for side in place)
            own = labels[box] == number
            others = np.isin(labels[box], [i for i in np.flatnonzero(sizes > 4000) if i not in (0, number)])
            mask = ndimage.binary_dilation(own, iterations=9) & (soft[box] < 143) & ~ndimage.binary_dilation(others, iterations=4)
            mask = ndimage.binary_opening(mask)
            pieces, _ = ndimage.label(mask)
            mask = ndimage.binary_fill_holes(pieces == np.bincount(pieces[own & mask]).argmax())
            # The middle of some is so thin that the scan hardly shows it. No red cell has a hole there.
            ball = np.linalg.norm(np.indices((9, 9, 9)) - 4, axis=0) <= 4.2
            mask = ndimage.binary_closing(np.pad(mask, 5), ball)[5:-5, 5:-5, 5:-5]
            shell = ndimage.binary_dilation(mask, iterations=3) & ~ndimage.binary_dilation(mask, iterations=2)
            free = float((soft[box][shell] > 148).mean())
            volume = mask.sum() * 0.128**3
            print(f"red cell {number}: {volume:.0f} cubic micrometres, {100 * free:.0f}% of it touches nothing")
            if free > 0.86 and 40 < volume < 110:
                found[str(number)] = mask
                found[f"at{number}"] = np.array([side.start for side in box]) + corner
        path.parent.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(path, **found)
    kept = np.load(path)
    names = [name for name in kept.files if not name.startswith("at")]
    return {name: (kept[name], kept[f"at{name}"]) for name in names}


def put(solid, voxel, corner, space, mask, size, middle, place, turn):
    """Adds a turned copy of a shape to a grid, wherever the space that repeats brings it."""
    reach = np.linalg.norm((np.array(mask.shape) / 2) * size) + size
    soft = mask.astype(np.float32)
    for shift in np.stack(np.meshgrid(*[(-1, 0, 1)] * 3, indexing="ij"), -1).reshape(-1, 3):
        at = place + shift * space
        low = np.maximum(np.floor((at - reach - corner) / voxel).astype(int), 0)
        high = np.minimum(np.ceil((at + reach - corner) / voxel).astype(int) + 1, solid.shape)
        if (low >= high).any():
            continue
        grid = np.stack(np.meshgrid(*[np.arange(a, b) for a, b in zip(low, high)], indexing="ij"), -1) * voxel + corner - at
        own = turn.inv().apply(grid.reshape(-1, 3)) / size + middle
        value = ndimage.map_coordinates(soft, own.T, order=1, cval=0).reshape(grid.shape[:3])
        part = solid[tuple(slice(a, b) for a, b in zip(low, high))]
        np.maximum(part, (value * 255).astype(np.uint8), out=part)


def drop(centre, width, pixels, depth, seed, voxel=0.18):
    """
    Blood around one cell that stays where it is: `centre` is its mask, the size of its voxels, and the
    voxel where the opening ends. Returns the colours seen from above, and which places belong to that cell.
    """
    cells = red_cells()
    shapes = [mask for mask, _ in cells.values()]
    packed = [balls(mask[::2, ::2, ::2], 0.256, 0.4, most=26) for mask in shapes]
    volumes = [mask.sum() * 0.128**3 for mask in shapes]
    held, size, bottom = centre
    coarse = max(1, round(0.25 / size))
    middle = np.array(ndimage.center_of_mass(held))
    kinds = [len(shapes)]
    space = np.array([26.0, width + 6, width + 6])
    random = np.random.default_rng(seed)
    room = FILLED * np.prod(space) - held.sum() * size**3
    while room > 0:
        kinds.append(int(random.integers(len(shapes))))
        room -= volumes[kinds[-1]]
    print(f"{len(kinds)} cells in {' x '.join(f'{side:.0f}' for side in space)} micrometres", flush=True)
    place = (middle - bottom) * size
    path = SCANS / f"blood/crowd-{seed}.npz"
    if path.exists():
        kept = np.load(path)
        kinds, at, turns = kept["kinds"].tolist(), kept["at"], Rotation.from_quat(kept["turns"])
    else:
        at, turns = crowd([*packed, balls(held[::coarse, ::coarse, ::coarse], size * coarse, 0.4, most=40)], kinds, space, seed, held=[(place, Rotation.identity())], rounds=220)
        np.savez(path, kinds=kinds, at=at, turns=turns.as_quat())
    # From below what can be seen up to the edge of the pit.
    low = -11.0
    corner = np.array([low, -width / 2, -width / 2])
    grid = (int((depth - low) / voxel) + 2, int(width / voxel), int(width / voxel))
    solid = np.zeros(grid, np.uint8)
    middles = [np.array(ndimage.center_of_mass(mask)) for mask in shapes]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda i: put(solid, voxel, corner, space, shapes[kinds[i]], 0.128, middles[kinds[i]], at[i], turns[i]), range(1, len(kinds))))
    own = np.zeros(grid, np.uint8)
    put(own, voxel, corner, space, held, size, middle, place, Rotation.identity())
    print(f"cells take up {100 * (np.maximum(solid, own) > 127).mean():.0f}% of the space", flush=True)
    steps = (np.arange(pixels) + 0.5) / pixels * width - width / 2
    x, y = np.meshgrid(steps, steps)
    start = (np.minimum(SLOPE * np.hypot(x, y), depth) - low) / voxel
    rows = (y + width / 2) / voxel - 0.5
    columns = (x + width / 2) / voxel - 0.5
    return solid, own, start, rows, columns, voxel


def shaded(solid, start, rows, columns, voxel, clear=CLEAR):
    """Looks down into a grid at any places, and returns depth, whether it is cut, and light from the upper left."""
    volume = ndimage.gaussian_filter(solid.astype(np.float32) / 255, 0.8)
    depth = np.full(start.shape, np.inf)
    # Most of clear water has nothing in it all the way down.
    column = ndimage.maximum_filter(volume.max(0), 3)
    left = ndimage.map_coordinates(column, [rows, columns], order=0, mode="nearest") > 0.4
    at = np.stack([start[left], rows[left], columns[left]])
    where = np.flatnonzero(left)
    before = np.zeros(len(where))
    for step in range(int(clear / voxel)):
        value = ndimage.map_coordinates(volume, [at[0] - step, at[1], at[2]], order=1, mode="nearest")
        value[at[0] < step] = 0
        new = value >= 0.5
        depth.flat[where[new]] = (step - 1 + (0.5 - before[new]) / np.maximum(value[new] - before[new], 1e-6)) * voxel if step else 0
        go = ~new & (at[0] >= step)
        at, where, before = at[:, go], where[go], value[go]
        if not len(where):
            break
    height = start - np.where(np.isfinite(depth), depth, 0) / voxel
    slopes = [ndimage.map_coordinates(ndimage.sobel(volume, axis), [height, rows, columns], order=1, mode="nearest") for axis in range(3)]
    length = np.maximum(np.sqrt(sum(slope**2 for slope in slopes)), 1e-6)
    up, down, right = (-slope / length for slope in slopes)
    light = np.clip(0.80 * up - 0.42 * down - 0.42 * right, 0, 1)
    inside = ndimage.map_coordinates(volume, [start, rows, columns], order=1, mode="nearest")
    return depth, light, inside


def colours(depth, light, inside, stops):
    """Red where a cell is cut, rounder and lit where it lies below clear plasma, and yellow where there is only plasma."""
    cut = depth <= 0
    # A cell is darker the more of it the light goes through, so its cut face is darkest, and its edge lighter.
    face = tint(np.clip(0.62 - 0.5 * (inside - 0.75), 0, 1), stops)
    bulge = tint(np.clip(0.18 + 0.75 * light, 0, 1), stops)
    fog = np.exp(-np.where(np.isfinite(depth), depth, 1e9) / CLEAR * 1.6)[..., None]
    deep = np.array([150, 62, 38.0])
    below = bulge * fog + (PLASMA * 0.55 + deep * 0.45) * (1 - fog)
    return np.where(cut[..., None], face, below)


def blood():
    """Ends inside a red cell of a mouse, near the middle of its thick edge."""
    depth, width = 7.0, 90.0
    cells = red_cells()
    name = max(cells, key=lambda one: ndimage.distance_transform_edt(cells[one][0]).max())
    mask, corner = cells[name]
    inside = ndimage.distance_transform_edt(np.pad(mask, 1))[1:-1, 1:-1, 1:-1] * 0.128
    bottom = np.array(np.unravel_index(np.argmax(inside), inside.shape), float)
    print(f"red cell {name}: the pit ends {inside.max():.2f} micrometres below its skin")
    solid, own, start, rows, columns, voxel = drop((mask, 0.128, bottom), width, 1400, depth, 3)
    depths, light, within = shaded(np.maximum(solid, own), start, rows, columns, voxel)
    first = save("blood-1", colours(depths, light, within, RED), np.ones(start.shape, bool), width)

    # The same cell once more, straight from the scan and eight times as sharp.
    wide, pixels = 9.0, 900
    middle = (corner + bottom) * 8 + 3.5
    half = int(wide / 2 / 0.016) + 4
    low = np.round(middle - (6, half, half)).astype(int)
    scan = organelle("jrc_mus-kidney-3", 1, low, low + (int(wide / 2 * SLOPE / 0.016) + 12, 2 * half, 2 * half)).astype(np.float32)
    # Only this cell. What is around it here is an empty vessel.
    grid = [(np.arange(size) + at) / 8 - 3.5 / 8 for size, at in zip(scan.shape, low)]
    own = ndimage.map_coordinates(ndimage.binary_dilation(mask, iterations=1).astype(np.float32), np.meshgrid(*[line - at for line, at in zip(grid, corner)], indexing="ij"), order=1)
    # Some slices of the scan came out a little brighter than the next, which would show as rings in the pit. For the same reason it is smoothed over a few of them.
    levels = [np.median(page[part > 0.95]) if (part > 0.95).any() else np.nan for page, part in zip(scan, own)]
    scan += (np.nanmedian(levels) - np.nan_to_num(levels, nan=np.nanmedian(levels)))[:, None, None].astype(np.float32)
    values, there = wall(ndimage.gaussian_filter(scan, (4, 1, 1)), [0.016] * 3, middle - low, (2, ~1, 0), wide, pixels, 99)
    share = wall(own, [0.016] * 3, middle - low, (2, ~1, 0), wide, pixels, 99)[0]
    print("greys", np.percentile(values[share > 0.9], [1, 50, 99]))
    dark = np.percentile(values[share > 0.9], 50)
    shade = np.clip(0.55 + (values - dark) / 60, 0, 1)
    second = save("blood-2", tint(shade, RED), there & (share > 0.5) & (values < dark + 28), wide)
    tones = {"protein": (206, 62, 48), "haem": (255, 150, 120), "oxygen it carries": (255, 190, 170)}
    third = save("blood-3", picture("haemoglobin", 420, 1000, 14, tones), np.ones((1000, 1000), bool), 0.42)
    return {"blood": {"depth": depth, "pictures": [first, second, third]}}


T_CELL = (0.05504, 0.064, 0.064)
# The box around the cell in the scan with voxels of about 64 nanometres, as z, y, x.
T_BOX = np.array([50, 0, 380])
STAIN = [(0, (232, 214, 232)), (0.25, (206, 178, 214)), (0.5, (158, 122, 182)), (0.75, (104, 66, 140)), (1, (58, 28, 98))]


def grey(values):
    """The greys of the T cell scan from 0, thin, to 1, dense. Resin without any cell is at 0.25."""
    return (values - 20600) / (25900 - 20600)


def white():
    """Ends in a patch of tightly packed DNA in the nucleus of a T cell. The colours are like those of the usual stain for blood."""
    depth, width = 7.0, 90.0
    scan = organelle("jrc_jurkat-1", 4, T_BOX, T_BOX + (380, 150, 200), original=True).astype(np.float32)
    soft = ndimage.gaussian_filter(scan, 1)
    # The resin around it gets lighter towards the top.
    resin = np.array([np.median(soft[:60, y, 60:]) for y in range(150)])[None, :, None]
    z, y, x = np.indices(scan.shape)
    # Rough limits, so that nothing of its neighbours comes along.
    near = ((z - 222) / 155) ** 2 + ((y - 58) / 53) ** 2 + ((x - 102) / 89) ** 2 < 1
    mask = (np.abs(soft - resin) > 330) & near
    mask = ndimage.binary_closing(np.pad(mask, 6), iterations=5)[6:-6, 6:-6, 6:-6]
    for axis in (0, 1, 2):
        mask = np.stack([ndimage.binary_fill_holes(page) for page in np.moveaxis(mask, axis, 0)])
        mask = np.moveaxis(mask, 0, axis)
    pieces, _ = ndimage.label(ndimage.binary_opening(mask, iterations=5))
    mask = pieces == pieces[200, 70, 110]
    print(f"the T cell: {mask.sum() * np.prod(T_CELL):.0f} cubic micrometres")
    # The middle of the pit is deep inside a dense patch, near the middle of the nucleus.
    dense = grey(soft) > 0.72
    deep = ndimage.distance_transform_edt(dense, sampling=T_CELL)
    deep[~(((z - 215) / 60) ** 2 + ((y - 60) / 8) ** 2 + ((x - 105) / 40) ** 2 < 1)] = 0
    bottom = np.array(np.unravel_index(np.argmax(deep), deep.shape), float)
    print(f"the pit ends {deep.max():.2f} micrometres inside a dense patch, at {bottom + T_BOX}")

    # The scan is cut so that the pit goes in along its y. For the crowd, all voxels get the same length.
    upright = ndimage.zoom(np.moveaxis(mask, 1, 0).astype(np.float32), (1, T_CELL[0] / 0.064, 1), order=1) > 0.5
    end = np.array([bottom[1], bottom[0] * T_CELL[0] / 0.064, bottom[2]])
    solid, own, start, rows, columns, voxel = drop((upright, 0.064, end), width, 1400, depth, 6)
    depths, light, within = shaded(solid, start, rows, columns, voxel)
    around = colours(depths, light, within, RED)
    depths, light, within = shaded(own, start, rows, columns, voxel)
    pale = tint(0.05 + 0.3 * (1 - light), STAIN) * np.exp(-np.where(np.isfinite(depths), depths, 0) / CLEAR)[..., None]
    cut, there = wall(soft, T_CELL, bottom, (2, 0, 1), width, 1400, depth)
    face = tint(grey(cut), STAIN)
    colors = np.where(((depths <= 0) & there)[..., None], face, np.where(np.isfinite(depths)[..., None], pale, around))
    first = save("white-1", colors, np.ones(start.shape, bool), width)

    middle = (bottom + T_BOX + 0.5) * 4 - 0.5
    size = np.array([0.01376, 0.016, 0.016])
    wide, pixels = 15.0, 1100
    half = np.ceil(wide / 2 / size).astype(int) + 4
    low = np.round(middle - (half[0], 5, half[2])).astype(int)
    high = np.round(middle + (half[0], 175, half[2])).astype(int)
    part = ndimage.gaussian_filter(organelle("jrc_jurkat-1", 2, low, high, original=True).astype(np.float32), 0.7)
    cut, there = wall(part, size, middle - low, (2, 0, 1), wide, pixels, 99)
    share = wall(mask.astype(np.float32), T_CELL, bottom, (2, 0, 1), wide, pixels, 99)[0]
    second = save("white-2", tint(grey(cut), STAIN), there & (share > 0.5), wide)

    middle = (bottom + T_BOX + 0.5) * 16 - 0.5
    size = np.array([0.00344, 0.004, 0.004])
    wide, pixels = 2.4, 900
    half = np.ceil(wide / 2 / size).astype(int) + 4
    low = np.round(middle - (half[0], 5, half[2])).astype(int)
    high = np.round(middle + (half[0], wide / 2 * SLOPE * 1.5 / 0.004 + 8, half[2])).astype(int)
    part = ndimage.gaussian_filter(organelle("jrc_jurkat-1", 0, low, high, original=True).astype(np.float32), 1.6)
    cut, there = wall(part, size, middle - low, (2, 0, 1), wide, pixels, 99)
    third = save("white-3", tint(grey(cut), STAIN), there, wide)

    tones = {"DNA": (178, 142, 214), "DNA between": (206, 168, 226), "protein": (112, 74, 150)}
    fourth = save("white-4", picture("chromatin", 330, 1000, 26, tones), np.ones((1000, 1000), bool), 0.33)
    return {"white": {"depth": depth, "pictures": [first, second, third, fourth]}}


JOBS = {"blood": blood, "white": white}

if __name__ == "__main__":
    print(blood())
