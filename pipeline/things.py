"""Makes the pictures on the walls of the openings in concrete, leaves, blood, wood and soil out of scans.

Usage: python pipeline/things.py [cement|leaf|grass|petal|hair|blood|white|barrel|fence|heap|panel ...]

An opening is a pit that rises evenly from its middle, by 25 degrees. So its wall is a surface
with only two dimensions, and one flat picture holds everything of a scan that can be seen in it.
Each picture shows what a scan has at the wall, seen from straight above. The next, sharper one
lies in its middle. Beside the edge of the pit, the picture goes on at the level of the edge.

The scans go to data/phase8 and data/phase9 by hand, because they are large. README.md says where they come from.
How blood, wood, water, soil and the solar panel are made is in blood.py and garden.py.
Writes apps/web/public/things/*.webp, and apps/web/src/pictures.json with how wide each one is.
"""

import json
import sys
import zipfile

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

import zvi
from common import DATA, ROOT

SCANS = DATA / "phase8"
OUT = ROOT / "apps/web/public/things"
INDEX = ROOT / "apps/web/src/pictures.json"
SLOPE = np.tan(np.radians(25))


def wall(volume, voxel, middle, axes, width, pixels, depth, order=1):
    """
    What a scan has at the wall of a pit, as a square picture. `volume` has a value for each voxel, `voxel` is
    their size in micrometres along each axis of the volume, and `middle` the bottom of the pit in voxels. `axes`
    says which axis of the volume goes to the right, up in the picture, and out of the pit: 0, 1 or 2,
    with a minus sign for the other way round written as ~0, ~1 and ~2. Also returns where the scan has something.
    """
    steps = (np.arange(pixels) + 0.5) / pixels * width - width / 2
    x, y = np.meshgrid(steps, -steps)
    place = [x, y, np.minimum(SLOPE * np.hypot(x, y), depth)]
    at = [None] * 3
    for value, axis in zip(place, axes):
        sign, axis = (1, axis) if axis >= 0 else (-1, ~axis)
        at[axis] = middle[axis] + sign * value / voxel[axis]
    inside = np.all([(line >= 0) & (line <= size - 1) for line, size in zip(at, volume.shape)], axis=0)
    return ndimage.map_coordinates(volume, at, order=order, mode="nearest"), inside


def tint(values, stops):
    """Colours for values from 0 to 1. Each stop has a value and an ordinary colour of three numbers up to 255."""
    places = [stop for stop, _ in stops]
    return np.stack([np.interp(values, places, [color[i] for _, color in stops]) for i in range(3)], -1)


def save(name, colors, there, width, fade=1):
    """Fades out where the scan ends, or as `fade` says, and says how wide the picture is, in micrometres."""
    soft = ndimage.gaussian_filter(np.where(there, 1.0, 0.0), len(there) / 80)
    alpha = np.where(there, np.clip(2 * soft - 1, 0, 1), 0) * fade
    picture = np.dstack([np.clip(colors, 0, 255), alpha * 255]).round().astype(np.uint8)
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    Image.fromarray(picture, "RGBA").save(path, quality=82, method=6)
    print(f"{path.name}: {len(there)} pixels, {width:.4g} micrometres wide, {path.stat().st_size / 1000:.0f} kB")
    return {"file": path.name, "width": round(width, 5)}


def cement():
    """Hardened cement, scanned with X-rays by Cuesta et al. 2019. Ends in a crystal of calcium hydroxide."""
    voxel, depth = 0.03895, 6.0
    files = sorted((SCANS / "cement/out").glob("*beta*/*.tif"))
    volume = np.stack([np.asarray(Image.open(file)) for file in files]).astype(np.float32)
    # A quarter of the size is enough to find a place. The most common greys are 22,300 for the glass tube around the
    # sample, 24,900 for the glue of cement, 28,400 for calcium hydroxide and 32,600 for cement that never met water.
    size = [side // 4 * 4 for side in volume.shape]
    small = volume[: size[0], : size[1], : size[2]].reshape(size[0] // 4, 4, size[1] // 4, 4, size[2] // 4, 4).mean((1, 3, 5))
    small = ndimage.gaussian_filter(small, 1)
    crystal = (small > 27200) & (small < 30200)
    # The middle of the pit goes as deep inside one crystal as possible, where the whole pit still lies within the sample.
    within = ndimage.distance_transform_edt(crystal, sampling=4 * voxel)
    rows, columns = np.nonzero((small > 24000).mean(0) > 0.5)
    middle_row, middle_column = rows.mean(), columns.mean()
    radius = np.sqrt(len(rows) / np.pi) * 4 * voxel
    row, column = np.ogrid[: small.shape[1], : small.shape[2]]
    room = radius - np.hypot(row - middle_row, column - middle_column) * 4 * voxel
    rim = depth / SLOPE
    within[:, room < rim * 0.96] = 0
    within[small.shape[0] - int(depth / voxel / 4) :] = 0
    within[:8] = 0
    best = np.unravel_index(np.argmax(within), within.shape)
    middle = [4 * at + 1.5 for at in best]
    print(f"sample {2 * radius:.1f} micrometres wide, pit {2 * rim:.1f}; its middle is {within[best]:.2f} micrometres from the edge of a crystal, at {best}, grey {small[best]:.0f}")
    width = 36.0
    values, there = wall(ndimage.gaussian_filter(volume, 0.8), [voxel] * 3, middle, (2, ~1, 0), width, 1200, depth)
    there &= values > 21000
    # Air is dark, the glue of cement grey, crystals lighter, and what never met water the lightest.
    shade = np.interp(values, [19000, 22000, 24900, 28400, 32600, 35000], [0, 0.1, 0.42, 0.68, 0.95, 1])
    steps = np.linspace(-width / 2, width / 2, 1200)
    x, y = np.meshgrid(steps, steps)
    # Outside the tube there is only noise.
    away = np.hypot(x / voxel / 4 + best[2] - middle_column, y / voxel / 4 + best[1] - middle_row) * 4 * voxel
    away = np.maximum(away, np.hypot(x, y) + radius * 0.97 - 16.4)
    colors = tint(shade, [(0, (22, 21, 20)), (0.42, (122, 119, 112)), (0.68, (178, 176, 168)), (1, (236, 232, 220))])
    return {"concrete": {"depth": depth, "pictures": [save("concrete-1", colors, (away < radius * 0.97), width)]}}


def pages(path):
    """Every page of a scan in one file."""
    image = Image.open(path)
    volume = []
    for page in range(image.n_frames):
        image.seek(page)
        volume.append(np.asarray(image))
    return np.stack(volume)


def share(classes, *kinds):
    """How much of the place around each voxel is of these kinds, with softened edges."""
    return ndimage.gaussian_filter(np.isin(classes, kinds).astype(np.float32), 0.9)


def within(volume, voxel, axes, middle, width, pixels, depth, kinds, colors):
    """The wall of a pit in a leaf where somebody marked which voxel is what. Cells get darker towards their edges."""
    there = 1 - wall(share(volume, *kinds["outside"]), voxel, middle, axes, width, pixels, depth)[0]
    inside = wall(np.ones(volume.shape, np.uint8), voxel, middle, axes, width, pixels, depth, order=0)[1]
    shares = {name: wall(share(volume, *values), voxel, middle, axes, width, pixels, depth)[0] for name, values in kinds.items() if name != "outside"}
    total = np.maximum(sum(shares.values()), 1e-3)
    picture = sum(shares[name][..., None] * np.array(colors[name], float) for name in shares) / total[..., None]
    # Air next to a cell throws it into relief.
    edge = np.clip(1 - np.abs(shares["air"] / total - 0.5) * 2, 0, 1)
    return picture * (1 - 0.35 * edge[..., None]), inside & (there > 0.5)


def cell_slices(first, last):
    """Part of the scan of a tobacco leaf, with its slices lined up. Each voxel is 50 by 50 nanometres, and the slices used are 48 apart."""
    numbers = range(first, last + 1, 8)
    slices = []
    before = None
    moved = np.zeros(2)
    for number in numbers:
        image = np.asarray(Image.open(SCANS / f"plant-cell/{number:04d}.tif")).astype(np.float32)
        plain = np.minimum(image, 200)
        plain = (plain - np.median(plain)) / plain.std()
        detail = ndimage.gaussian_filter(plain, 1.5) - ndimage.gaussian_filter(plain, 12)
        spectrum = np.fft.rfft2(detail)
        if before is not None:
            match = np.fft.irfft2(before * np.conj(spectrum), detail.shape)
            shift = np.array(np.unravel_index(np.argmax(match), match.shape))
            shift = np.where(shift > np.array(match.shape) / 2, shift - match.shape, shift)
            if np.abs(shift).max() < 60:
                moved = moved + shift
        before = spectrum
        low, high = np.percentile(image, 2), np.percentile(image[image < 215], 98)
        slices.append(ndimage.shift((image - low) / (high - low), moved, order=1, mode="constant", cval=np.nan))
    print(f"slices {first} to {last}, moved by up to {np.abs(moved).max():.0f} pixels in the end")
    return np.stack(slices)


def cells(name, volume, row, column, width, pixels):
    """A cell seen from the side. The pit goes in from the last slice, which is not moved much, back to the first ones."""
    known = np.isfinite(volume)
    filled = np.where(known, volume, 0)
    # Three slices together have less noise.
    blur = (0.8, 0.9, 0.9)
    smooth = ndimage.gaussian_filter(filled, blur) / np.maximum(ndimage.gaussian_filter(known.astype(np.float32), blur), 1e-3)
    voxel, axes, middle = (0.048, 0.05, 0.05), (2, ~1, ~0), (volume.shape[0] - 3, row, column)
    values, there = wall(smooth, voxel, middle, axes, width, pixels, 99)
    there &= wall(known.astype(np.float32), voxel, middle, axes, width, pixels, 99)[0] > 0.99
    colors = tint(values, [(0, (196, 212, 176)), (0.25, (186, 204, 160)), (0.5, (138, 172, 104)), (0.85, (62, 112, 48)), (1.1, (40, 84, 34)), (1.5, (236, 240, 226))])
    return save(name, colors, there & (values < 1.45), width)


def stack_slices(first, last):
    """Neighbouring slices of the chloroplast scan together, which leaves less noise. Pixels are 3.67 nanometres wide."""
    names = [SCANS / f"chloroplast/{number:07d}.tiff" for number in range(first, last + 1)]
    image = np.mean([np.asarray(Image.open(name)).astype(np.float32) for name in names], axis=0)
    low, high = np.percentile(image, [0.5, 98])
    return ndimage.gaussian_filter((image - low) / (high - low), 0.7)


def flat(name, image, row, column, pixels, turns, stops):
    """A piece of one slice, turned by quarters so that it fits what lies around it. It is flat, while the wall is not."""
    half = pixels // 2
    padded = np.pad(image, half, constant_values=np.nan)
    piece = np.rot90(padded[row : row + pixels, column : column + pixels], turns)
    there = np.isfinite(piece)
    return save(name, tint(np.where(there, piece, 0), stops), there, pixels * 0.00367)


def under(classes, outside, voxel, depth, reach):
    """A place in a leaf for the end of a pit: straight below where the surface is flat, and as deep inside a cell as possible."""
    surface = np.argmax(classes != outside, axis=1)
    pit = int(depth / voxel)
    inside = ndimage.distance_transform_edt(classes[:, : surface.max() + pit + 40] == 0)
    page, column = np.meshgrid(np.arange(classes.shape[0]), np.arange(classes.shape[2]), indexing="ij")
    room = inside[page, np.minimum(surface + pit, inside.shape[1] - 1), column]
    margin = int(reach / voxel)
    room[:margin], room[-margin:], room[:, :margin], room[:, -margin:] = 0, 0, 0, 0
    wide = 2 * margin + 1
    uneven = ndimage.maximum_filter(surface, wide) - ndimage.minimum_filter(surface, wide)
    room[uneven > np.percentile(uneven[room > 0], 35)] = 0
    page, column = np.unravel_index(np.argmax(room), room.shape)
    middle = (page, surface[page, column] + pit, column)
    print(f"the pit ends {room.max() * voxel:.1f} micrometres inside a cell, at {[int(at) for at in middle]}")
    return middle


MEMBRANES = [(0, (14, 44, 20)), (0.2, (32, 78, 34)), (0.5, (118, 156, 92)), (0.75, (170, 194, 138)), (1, (226, 232, 208))]


def leaf():
    """Maple by Theroux-Rancourt et al. 2020, then tobacco (EMPIAR-12659), then a chloroplast (EMPIAR-11831)."""
    depth, voxel = 45.0, 0.638
    maple = pages(next((SCANS / "leaf/out/A_Acer-monspessulanum").rglob("*.tif")))
    middle = under(maple, 152, voxel, depth, 125)
    kinds = {"outside": [152], "air": [255], "vein": [170], "cell": [0]}
    colors = {"air": (30, 46, 26), "vein": (182, 200, 132), "cell": (98, 142, 70)}
    first = save("leaf-1", *within(maple, [voxel] * 3, (2, 0, ~1), middle, 260.0, 1024, depth, kinds, colors), 260.0)
    second = cells("leaf-2", cell_slices(1001, 1817), 294, 340, 19.0, 1024)
    third = flat("leaf-3", stack_slices(64, 66), 500, 333, 1000, -1, MEMBRANES)
    return {"leaf": {"depth": depth, "pictures": [first, second, third]}}


def grass():
    """Reed grass by Theroux-Rancourt et al. 2020. From there on the same scans as for the leaf, but at the wall of a cell."""
    depth, voxel = 40.0, 0.636
    reed = pages(next((SCANS / "leaf/out/A_Calamagrostis-arundinacea").rglob("*.tif")))
    middle = under(reed, 177, voxel, depth, 90)
    kinds = {"outside": [177], "air": [255], "vein": [147], "sheath": [102], "skin": [30, 60], "cell": [0]}
    colors = {"air": (30, 44, 24), "vein": (196, 206, 140), "sheath": (66, 112, 52), "skin": (156, 186, 112), "cell": (104, 150, 66)}
    # The long way of the blade goes to the right.
    first = save("grass-1", *within(reed, [voxel] * 3, (0, 2, ~1), middle, 220.0, 1024, depth, kinds, colors), 220.0)
    second = cells("grass-2", cell_slices(1001, 1817), 278, 278, 20.0, 1024)
    third = flat("grass-3", stack_slices(64, 66), 1320, 390, 760, 0, MEMBRANES)
    return {"grass": {"depth": depth, "pictures": [first, second, third]}}


def petal():
    """The skin of a Gilia petal, by Jacob Landis. Its cells stand up like cones. The first slice is at their tips."""
    folder = "Gilia_stellata"
    with zipfile.ZipFile(SCANS / "petal/Gilia_stellata.zip") as scans:
        pictures, settings, _ = zvi.read(scans.read(f"{folder}/Plant1/{folder}_Plant1_full_01.zvi"))
    volume = np.stack([pictures[number] for number in sorted(pictures)]).astype(np.float32)
    voxel = [settings[775], settings[772], settings[769]]
    print(f"petal: {volume.shape} voxels of {voxel} micrometres")
    volume = ndimage.gaussian_filter(volume, (0, 1, 1))
    # Less light comes back from deeper down, so each place is compared with what lies around it.
    around = np.stack([ndimage.gaussian_filter(page, 70) for page in volume])
    volume = volume / around
    # From the fourth slice to the eleventh, so that the pit is about as wide as the cell that it opens.
    top, bottom = 3, 10
    depth = (bottom - top) * voxel[0]
    # The middle goes as far from the walls of its cell as possible.
    inside = ndimage.distance_transform_edt(volume[bottom] < 0.9) * voxel[1]
    width = 120.0
    margin = int(width / 2 / voxel[1])
    inside[:margin], inside[-margin:], inside[:, :margin], inside[:, -margin:] = 0, 0, 0, 0
    row, column = np.unravel_index(np.argmax(inside), inside.shape)
    print(f"the pit ends {inside.max():.1f} micrometres from the wall of a cell, at {row}, {column}")
    pixels = 1024
    cut, there = wall(volume, voxel, (bottom, row, column), (2, ~1, ~0), width, pixels, depth)
    # Around the pit the cells are whole, seen from above.
    whole, _ = wall(np.repeat(volume.max(0, keepdims=True), 2, axis=0), voxel, (0, row, column), (2, ~1, 0), width, pixels, 0)
    steps = (np.arange(pixels) + 0.5) / pixels * width - width / 2
    far = np.hypot(*np.meshgrid(steps, steps))
    outside = np.clip((far - depth / SLOPE) / 1.5 + 0.5, 0, 1)
    values = cut * (1 - outside) + (0.35 + 0.55 * whole / np.percentile(whole, 90)) * outside
    colors = tint(values, [(0.2, (92, 44, 112)), (0.7, (158, 92, 172)), (1.0, (200, 148, 208)), (1.7, (244, 218, 242))])
    return {"petal": {"depth": round(depth, 3), "pictures": [save("petal-1", colors, there, width)]}}


def scattered(spacing, reach, uneven, seed):
    """Points at about the same distance from each other, but in no strict order."""
    random = np.random.default_rng(seed)
    count = int(np.ceil(reach / spacing)) + 2
    i, j = np.meshgrid(np.arange(-count, count + 1), np.arange(-count, count + 1))
    points = np.stack([(i + 0.5 * (j % 2)).ravel(), (j * np.sqrt(3) / 2).ravel()], 1) * spacing
    points += random.uniform(-0.5, 0.5, points.shape) * spacing * uneven
    # The one in the middle stays there, because the pit ends in it.
    points[np.argmin(np.hypot(*points.T))] = 0
    return points


def hair():
    """The cut end of a hair. Nobody has published a scan of it that may be used, so this is drawn, in sizes that were measured."""
    depth = 12.0
    # In micrometres: the hair and its shell of overlapping scales, the long cells inside, the bundles in those, and the threads of keratin in these.
    radius, shell, scale = 35.0, 3.5, 0.5
    cells, bundles, threads = 4.6, 0.32, 0.0098
    pictures = []
    for number, (width, pixels) in enumerate([(84.0, 1200), (7.0, 1000), (0.6, 1000)], 1):
        pixel = width / pixels
        steps = (np.arange(pixels) + 0.5) / pixels * width - width / 2
        x, y = np.meshgrid(steps, -steps)
        # Borders are not straight.
        bend = [x + 0.22 * np.sin(y * 2.1 + 1) + 0.1 * np.sin(y * 5.3), y + 0.22 * np.sin(x * 1.9 + 2) + 0.1 * np.sin(x * 4.7 + 1)]
        middle = [0.22 * np.sin(1) , 0.22 * np.sin(2) + 0.1 * np.sin(1)]
        at = np.stack([bend[0] - middle[0], bend[1] - middle[1]], -1)
        far = np.hypot(x, y)

        def sorted_out(points, places):
            """Which one a place belongs to, and how far the border to the next is."""
            distance, which = cKDTree(points).query(places, k=2)
            return which[..., 0], (distance[..., 1] - distance[..., 0]) / 2

        def soft(distance, wide):
            """From 1 at a border to 0 beside it, never thinner than a pixel can show, but fainter then."""
            broad = max(wide, 1.2 * pixel)
            return np.clip(1.5 - distance / broad, 0, 1) * min(1, wide / broad + 0.25)

        luck = np.random.default_rng(5).uniform(-1, 1, 400_000)
        which, edge = sorted_out(scattered(cells, radius, 0.75, 1), at)
        color = np.ones(x.shape) * 0.5 + 0.07 * luck[which]
        # Bundles, as far as they can be told apart.
        show = np.clip((bundles / pixel - 2.5) / 4, 0.25, 1)
        bundle, seam = sorted_out(scattered(bundles, width * 0.75, 0.7, 2), at)
        color += show * (0.07 * luck[bundle + 1000] - 0.13 * soft(seam, 0.012))
        if threads / pixel > 3:
            _, gap = sorted_out(scattered(threads, width * 0.75, 0.3, 3), np.stack([x, y], -1))
            # Between the threads is a protein with much more sulphur. It is darker in pictures from electron microscopes.
            thread = np.clip((gap - 0.0011) / 0.0012, 0, 1)
            color = color * (0.62 + 0.55 * thread)
        # Between the cells is a thin layer that glues them together.
        color -= 0.3 * soft(edge, 0.03 if pixel < 0.02 else 0.09)
        # Grains of melanin give a hair its colour.
        spots = scattered(1.3, radius, 0.95, 4)
        kept = spots[(luck[: len(spots)] > 0.35) & (np.hypot(*spots.T) > 0.9)]
        distance, _ = cKDTree(kept).query(at)
        color -= 0.34 * np.clip((0.2 - distance) / max(0.05, pixel) + 0.5, 0, 1)
        # The shell: scales on top of each other.
        layer = (radius - far + 0.12 * np.sin(np.arctan2(y, x) * 9)) / scale
        around = np.clip((far - (radius - shell)) / max(0.1, pixel) + 0.5, 0, 1)
        color = color * (1 - around) + (0.72 - 0.3 * soft(np.abs(layer - np.round(layer)) * scale, 0.05)) * around
        # What the way in passes last is plain.
        colors = tint(color, [(0, (18, 11, 8)), (0.3, (74, 46, 31)), (0.55, (139, 95, 64)), (0.8, (190, 146, 106)), (1, (226, 194, 158))])
        pictures.append(save(f"hair-{number}", colors, far < radius - 0.05, width))
    return {"hair": {"depth": depth, "pictures": pictures}}


JOBS = {"cement": cement, "leaf": leaf, "grass": grass, "petal": petal, "hair": hair}


def main():
    # They use what is in here.
    import blood
    import garden

    jobs = {**JOBS, **blood.JOBS, **garden.JOBS}
    index = json.loads(INDEX.read_text(encoding="utf-8")) if INDEX.exists() else {}
    for name in sys.argv[1:] or jobs:
        index.update(jobs[name]())
    INDEX.write_text(json.dumps(dict(sorted(index.items())), indent=1) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
