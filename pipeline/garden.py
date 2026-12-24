"""The pictures inside the wooden post, the compost heap, the water of the rain barrel and the solar panel."""

import io
import zipfile

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial.transform import Rotation

from blood import put, shaded
from things import SLOPE, save, tint, wall
from volumes import SCANS, probe, tomogram


def places(width, pixels):
    """How far every place of a square picture lies to the right of its middle, and below it."""
    steps = (np.arange(pixels) + 0.5) / pixels * width - width / 2
    return np.meshgrid(steps, steps)


def piece(image, voxel, row, column, width, pixels):
    """A square piece of a flat picture, `width` wide around a place, and where the picture has something."""
    x, y = places(width, pixels)
    at = [row + y / voxel, column + x / voxel]
    inside = np.all([(line >= 0) & (line <= size - 1) for line, size in zip(at, image.shape)], axis=0)
    return ndimage.map_coordinates(image, at, order=1, mode="nearest"), inside


def soft_edge(there, share):
    """Fades a picture out over a part of its width towards places where it has nothing."""
    distance = ndimage.distance_transform_edt(np.pad(there, 1))[1:-1, 1:-1] / len(there)
    return np.clip(distance / share, 0, 1)


def fence():
    """
    The end of a post of pine, from the scan by Koddenberg 2025. Then the wall between two cells of poplar wood, felt with a very
    fine needle by Arnould et al. 2022: light is stiff. Its thick inner layer is nearly pure cellulose. Ends in there.
    """
    depth, voxel, width = 40.0, 0.9, 440.0
    with zipfile.ZipFile(SCANS / "wood/pinus.zip") as file:
        names = sorted(name for name in file.namelist() if name.endswith(".tif") and not name.startswith("__MACOSX"))
        pages = names[: int(depth / voxel) + 12]
        volume = np.stack([np.asarray(Image.open(io.BytesIO(file.read(name)))) for name in pages]).astype(np.float32)
    volume = ndimage.gaussian_filter(volume, 0.6)
    dark, light = np.percentile(volume, [3, 97])
    volume = (volume - dark) / (light - dark)
    # A place in a wall with the hollow of a cell on its right, as in the pictures that follow.
    page = ndimage.gaussian_filter(volume[4], 1)
    score = np.minimum(page, 0.9) * 2 + np.minimum(np.roll(page, 5, 1), 0.9) - 1.2 * np.roll(page, -9, 1) - 1.2 * np.roll(page, -14, 1)
    row, column = np.indices(page.shape)
    score[np.hypot(row - 262, column - 250) > 42] = -9
    row, column = np.unravel_index(np.argmax(score), score.shape)
    print(f"the pit ends in a wall at {row}, {column}")
    values, there = wall(volume, [voxel] * 3, (4, row, column), (2, ~1, 0), width, 1100, depth)
    wood = [(0, (58, 33, 16)), (0.3, (104, 66, 34)), (0.6, (176, 128, 74)), (0.85, (222, 182, 122)), (1.1, (244, 214, 164))]
    first = save("fence-1", tint(values, wood), there, width)

    layers = [(0, (70, 42, 22)), (0.35, (132, 90, 50)), (0.65, (196, 150, 94)), (1, (240, 208, 154))]
    pictures = [first]
    with zipfile.ZipFile(SCANS / "wood-afm/afm.zip") as file:
        for number, (name, middle, wide, low, high) in enumerate(
            [("normal wood/717-1B4-BN2.0_00001", (0.36, 0.158), 24.0, 1.24e9, 1.396e9), ("radial ligne #1/717-1B4-1_800um-z.0_00001", (0.5, 0.52), 3.4, 1.272e9, 1.378e9)], 2
        ):
            image, size = probe(file.read(f"AFM files/{name}.spm"), "LogDMTModulus")
            # Single lines where the needle jumped.
            image = np.where(np.abs(image - ndimage.median_filter(image, (5, 1))) > 0.12 * (high - low), ndimage.median_filter(image, (5, 1)), image)
            image = ndimage.gaussian_filter((image - low) / (high - low), 0.6)
            cut, there = piece(image, size / len(image), middle[0] * len(image), middle[1] * len(image), wide, 1000)
            pictures.append(save(f"fence-{number}", tint(cut, layers), there, wide, soft_edge(there, 0.05)))
    return {"fence": {"depth": depth, "pictures": pictures}}


def heap():
    """
    A crumb of forest soil from the scan by Rippner et al. 2022, bacteria on a shell of a walnut by Obioma et al. 2026, and
    a soil bacterium by Khanna et al. 2021. Ends in one of its ribosomes.
    """
    depth = 12.0
    voxel, width = 0.65, 1500.0
    with zipfile.ZipFile(SCANS / "soil/forest.zip") as file:
        page = "soil_{} train/Copy of 20200216_023747_Devin_Forest10x.h5_00638.png"
        # Its makers marked by hand what is air outside, what is solid, and what is a gap inside.
        image, marks = (np.asarray(Image.open(io.BytesIO(file.read(page.format(kind)))).convert("L")).astype(np.float32) for kind in ("images", "masks"))
    soft = ndimage.gaussian_filter(image, 1.1)
    cut, there = piece(soft, voxel, *SOIL_MIDDLE, width, 1500)
    earth = [(0, (14, 10, 7)), (0.3, (38, 27, 18)), (0.5, (86, 62, 42)), (0.68, (134, 104, 74)), (0.85, (186, 160, 126)), (1, (236, 222, 196))]
    there &= piece(ndimage.binary_opening(marks > 0, iterations=3).astype(np.float32), voxel, *SOIL_MIDDLE, width, 1500)[0] > 0.5
    first = save("heap-1", tint(np.clip((cut - 96) / (160 - 96), 0, 1), earth), there, width)

    scan = Image.open(SCANS / "char/scan.tif")
    marks = Image.open(SCANS / "char/labels.tif")

    def pages(file):
        out = []
        for page in range(file.n_frames):
            file.seek(page)
            out.append(np.asarray(file))
        return np.stack(out)

    marks = pages(marks)
    volume = pages(scan).astype(np.float32)
    size = 0.12607894837856293
    # The bacteria that somebody marked by hand. This one lies nearest to the middle of the scan.
    found, _ = ndimage.label(marks == 3)
    sizes = np.bincount(found.ravel())
    middles = {n: np.array(ndimage.center_of_mass(found == n)) for n in range(1, len(sizes)) if sizes[n] > 100}
    number = min(middles, key=lambda n: np.hypot(*(middles[n][1:] - 252)))
    bottom = middles[number]
    print(f"a cluster of bacteria of {sizes[number] * size**3:.2f} cubic micrometres at {np.round(bottom)}")
    values, inside = wall(ndimage.gaussian_filter(volume, 0.7), [size] * 3, bottom, (2, ~1, 0), 58.0, 1000, depth)
    known = wall((marks > 0).astype(np.float32), [size] * 3, bottom, (2, ~1, 0), 58.0, 1000, depth)[0] > 0.9
    living = wall(ndimage.gaussian_filter((marks == 3).astype(np.float32), 0.8), [size] * 3, bottom, (2, ~1, 0), 58.0, 1000, depth)[0]
    low, high = np.percentile(values[known & inside], [1, 99.6])
    husk = [(0, (20, 13, 8)), (0.3, (62, 41, 25)), (0.5, (112, 80, 50)), (0.7, (158, 122, 82)), (1, (226, 200, 160))]
    share = np.clip((values - low) / (high - low), 0, 1)
    colors = tint(share, husk)
    alive = tint(share, [(0, (90, 104, 44)), (0.6, (164, 178, 92)), (1, (232, 236, 176))])
    weight = np.clip(living * 1.6, 0, 1)[..., None]
    second = save("heap-2", colors * (1 - weight) + alive * weight, inside & known, 58.0, soft_edge(inside & known, 0.04))

    slices, size = tomogram(SCANS / "bacteria/23964.map.gz", 0.45, 9)
    image = -ndimage.gaussian_filter(slices.mean(0), 1.1)
    low, high = np.percentile(image, [0.6, 99.4])
    image = (image - low) / (high - low)
    # The middle of the picture is a ribosome: a dark spot of the right size, well inside the cell.
    spots = ndimage.gaussian_filter(image, 5.5) - ndimage.gaussian_filter(image, 11)
    row, column = np.indices(image.shape)
    spots[np.hypot(row - 450, column - 470) > 110] = -9
    row, column = np.unravel_index(np.argmax(spots), spots.shape)
    width = 1.5
    cut, there = piece(image, size, row, column, width, 1000)
    cell = [(0, (238, 234, 206)), (0.35, (196, 194, 146)), (0.6, (134, 138, 86)), (0.85, (72, 80, 44)), (1, (34, 40, 22))]
    third = save("heap-3", tint(cut, cell), there, width, soft_edge(there, 0.05))
    return {"heap": {"depth": depth, "pictures": [first, second, third]}}


# At the edge of a dead root in the crumb.
SOIL_MIDDLE = (1597, 1918)


def pyramids(width, pixels, seed=4):
    """
    The surface of a solar cell. Nobody has published a map of one that may be used. But its shape follows from the crystal: lye eats
    silicon away until only its slowest faces are left, and these lean by 54.7 degrees. Returns the height in micrometres.
    """
    random = np.random.default_rng(seed)
    pixel = width / pixels
    height = np.zeros((pixels, pixels), np.float32)
    count = int(width**2 * 0.42)
    # Most are 1 to 5 micrometres wide.
    bases = np.clip(random.lognormal(np.log(2.6), 0.42, count), 0.8, 6.5)
    centres = random.uniform(-width / 2 - 3, width / 2 + 3, (count, 2))
    lean = np.tan(np.radians(54.74))
    for base, (x, y) in zip(bases, centres):
        column, row, reach = (x + width / 2) / pixel, (y + width / 2) / pixel, base / 2 / pixel
        c0, c1, r0, r1 = (int(max(0, min(pixels, value))) for value in (column - reach, column + reach + 2, row - reach, row + reach + 2))
        if c0 >= c1 or r0 >= r1:
            continue
        rows, columns = np.ogrid[r0:r1, c0:c1]
        away = np.maximum(np.abs(rows - row), np.abs(columns - column)) * pixel
        part = height[r0:r1, c0:c1]
        np.maximum(part, (base / 2 - away) * lean, out=part)
    return height


def panel():
    """Pyramids on silicon under a thin blue layer. The pit is square like the crystal, and cuts through them into plain silicon."""
    depth, width, pixels = 10.0, 110.0, 1400
    fine = 2
    height = pyramids(width, pixels * fine)
    x, y = places(width, pixels * fine)
    pit = SLOPE * np.maximum(np.abs(x), np.abs(y))
    # The valleys between the pyramids lie at the edge of the pit, 10 micrometres above its middle.
    top = depth - 1.5 + height
    cut = pit < top
    down, right = np.gradient(height, width / pixels / fine)
    length = np.sqrt(1 + down**2 + right**2)
    # From an uneven angle, so that each of the four faces of a pyramid looks different.
    light = np.clip((0.62 + 0.62 * down + 0.26 * right) / length, 0, 1)
    glint = np.clip((0.80 + 0.55 * down + 0.15 * right) / length, 0, 1) ** 10
    valley = np.clip(0.45 + height / 2.2, 0, 1)
    blue = np.array([17, 29, 62.0]) * (0.35 + 1.5 * light[..., None]) * valley[..., None] + np.array([104, 124, 168.0]) * glint[..., None] * 0.4
    side = np.where(np.abs(x) > np.abs(y), np.where(x > 0, 0.92, 1.1), np.where(y > 0, 0.95, 1.06))
    plain = np.array([104, 108, 116.0]) * side[..., None]
    # The layer against reflections is 75 nanometres thick, and shows as a thin line around whatever is cut.
    line = cut & (top - pit < 0.10)
    colors = np.where(cut[..., None], plain, blue)
    colors[line] = (92, 122, 190)
    colors = colors.reshape(pixels, fine, pixels, fine, 3).mean((1, 3))
    return {"panel": {"depth": depth, "pictures": [save("panel-1", colors, np.ones((pixels, pixels), bool), width)]}}


# The outline of the alga in the scan, by eye: which slice, and there its middle and half its size, in pixels of 40 nanometres.
ALGA = np.array([[-6, 156, 112, 1, 1], [0, 158, 112, 48, 35], [10, 155, 112, 85, 65], [20, 155, 115, 100, 70], [30, 150, 113, 110, 72], [40, 143, 122, 111, 69], [50, 142, 129, 112, 71], [60, 130, 139, 96, 57], [70, 135, 148, 86, 53], [80, 143, 162, 48, 24], [86, 143, 164, 1, 1]], float)


def frozen(number):
    """One slice of the scan, with pixels of 5 nanometres."""
    return np.asarray(Image.open(SCANS / f"algae/{number:03d}.tif")).astype(np.float32)


def barrel():
    """
    An alga in water that was frozen in a split second, so that nothing had time to move, from EMPIAR-11275 (Kelley et al. 2022).
    Around it are copies of it, and bacteria that are drawn in. Ends in the water right beside it.
    """
    depth, width, pixels, voxel = 10.0, 120.0, 1300, 0.25
    slab = 40
    slices = np.arange(-6, 87)
    outline = np.stack([ndimage.gaussian_filter1d(np.interp(slices, ALGA[:, 0], ALGA[:, column]), 4, mode="nearest" if column < 3 else "constant") for column in range(1, 5)], 1)
    rows, columns = np.indices((228, 312))
    # The slices are 120 nanometres apart. For the crowd, all voxels get 120 by 120 by 120.
    alga = np.stack([(((columns - x) / w) ** 2 + ((rows - y) / h) ** 2 < 1)[1::3, 1::3] for x, y, w, h in outline])
    print(f"the alga: {alga.sum() * 0.12**3:.0f} cubic micrometres")
    # The pit goes in along the slices. Its middle is in the water, right beside the alga.
    middle = np.array([116.0, 268.0])
    bottom = np.array([slab + 6, middle[0] / 3, middle[1] / 3])
    # A rod 0.8 micrometres thick and 1.9 long, like many bacteria in water.
    z, y, x = np.indices((14, 14, 30))
    rod = np.hypot(np.hypot(z - 6.5, y - 6.5), np.maximum(np.abs(x - 14.5) - 7, 0)) < 5
    random = np.random.default_rng(12)
    low = -34.0
    corner = np.array([low, -width / 2, -width / 2])
    grid = (int((depth - low) / voxel) + 2, int(width / voxel), int(width / voxel))
    green, pale = np.zeros(grid, np.uint8), np.zeros(grid, np.uint8)
    far = np.array([1e4, 1e4, 1e4])
    centre = np.array(ndimage.center_of_mass(alga))
    first = (centre - bottom) * 0.12
    put(green, voxel, corner, far, alga, 0.12, centre, first, Rotation.identity())
    taken = [(first, 7.0), (np.zeros(3), 9.0)]
    for solid, shape, size, count, room in ((green, alga, 0.12, 9, 6.5), (pale, rod, 0.08, 26, 1.5)):
        while count:
            at = random.uniform((low + 5, -width / 2, -width / 2), (depth + 2, width / 2, width / 2))
            if all(np.linalg.norm(at - other) > room + own for other, own in taken):
                put(solid, voxel, corner, far, shape, size, np.array(ndimage.center_of_mass(shape)), at, Rotation.random(random_state=int(random.integers(1 << 30))))
                taken.append((at, room))
                count -= 1
    x, y = places(width, pixels)
    start = (np.minimum(SLOPE * np.hypot(x, y), depth) - low) / voxel
    rows, columns = (y + width / 2) / voxel - 0.5, (x + width / 2) / voxel - 0.5
    clear = 44.0
    water = np.array([38, 62, 58.0])
    colors = np.broadcast_to(water, (pixels, pixels, 3)).copy()
    leaf = [(0, (34, 62, 18)), (0.4, (74, 120, 32)), (0.75, (128, 172, 58)), (1, (188, 214, 112))]
    skin = [(0, (96, 100, 72)), (0.6, (168, 170, 126)), (1, (222, 222, 184))]
    nearest = np.full(start.shape, np.inf)
    for solid, stops in ((green, leaf), (pale, skin)):
        away, light, _ = shaded(solid, start, rows, columns, voxel, clear)
        front = away < nearest
        fog = np.exp(-np.where(np.isfinite(away), away, 1e9) / clear * 1.8)[..., None]
        seen = tint(np.clip(0.12 + 0.85 * light, 0, 1), stops) * fog + water * (1 - fog)
        colors[front] = seen[front]
        nearest = np.minimum(nearest, away)

    # One slice, because the next one in this selection is 120 nanometres away. It is flat, while the wall is not.
    image = frozen(slab * 4)
    fine = ndimage.gaussian_filter(image, 1.4)
    around = ndimage.gaussian_filter(np.where(image > 0, image, np.median(image)), 60)
    detail = (fine - around) / 5200
    size = 0.005
    row, column = middle * 8 + 3.5
    outline = np.array([np.interp(slab, ALGA[:, 0], ALGA[:, column_]) for column_ in range(1, 5)])

    def cut(width, pixels):
        """The slice in colour: green inside the alga, water outside."""
        values, there = piece(detail, size, row, column, width, pixels)
        x, y = places(width, pixels)
        px, py = middle[1] + x / 0.04, middle[0] + y / 0.04
        inside = np.clip((1 - np.hypot((px - outline[0]) / outline[2], (py - outline[1]) / outline[3])) * 26 + 0.5, 0, 1)
        body = tint(0.55 + 0.75 * values, leaf)
        return water * (1 - inside[..., None]) + body * inside[..., None], there, inside

    face, there, inside = cut(width, pixels)
    colors = np.where((there & (inside > 0.5))[..., None], face, colors)
    one = save("barrel-1", colors, np.ones(start.shape, bool), width)
    wide, fine_pixels = 21.0, 1400
    face, there, inside = cut(wide, fine_pixels)
    # The water froze as a thin film, so beyond the alga the scan soon shows other things than water.
    x, y = places(wide, fine_pixels)
    px, py = middle[1] + x / 0.04, middle[0] + y / 0.04
    rim = np.clip((1.05 - np.hypot((px - outline[0]) / outline[2], (py - outline[1]) / outline[3])) / 0.04, 0, 1)
    two = save("barrel-2", face, there, wide, rim)
    return {"barrel": {"depth": depth, "pictures": [one, two]}}


JOBS = {"fence": fence, "heap": heap, "panel": panel, "barrel": barrel}
