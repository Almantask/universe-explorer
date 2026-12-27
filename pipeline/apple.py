"""Makes the rotten apple: its shape, the cut through it, and the pictures in the opening on it.

Usage: python pipeline/apple.py [shape|walls ...]

The apple is number 117 of 120 'Kanzi' apples that were scanned with X-rays after eight months in store (Schut et al. 2023).
It got the worst mark there was, for rot. Only its slices are read out of a file of 103 GB. It is cut through its stem, like the organs
in organs.py, and written in the same way. Scans have only greys, so its colours follow photographs of the same apple,
which was sliced after the scan.

What is smaller comes from pictures in articles, all under CC BY 4.0: a bruise (Xu et al. 2024), flesh (Rinaldi et al. 2024),
a cell of it (Su et al. 2022), and a mould in it (Zhou et al. 2023). At the end are the bacteria that turn it into vinegar:
two scans of the same slice of ice, one in the middle of the other, where they agree best (Nicolas et al. 2021).

Writes apple-shape.bin and apple-*.webp to apps/web/public/things/, and says how large they are in apps/web/src/organs.json
and apps/web/src/pictures.json.
"""

import io
import json
import struct
import sys
import time
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage

from common import DATA, download
from organs import INDEX, PICTURES, largest, smooth_within
from things import OUT, save, tint
from volumes import frozen

KEPT = DATA / "apple"

# --- The whole apple --------------------------------------------------------------

SLICES = "https://zenodo.org/api/records/8167285/files/CT_fdk_reconstructions.zip/content"
VOXEL = 0.1293
"""In millimetres."""
CUT = 276
"""The plane x where it is cut: through the stem, a seed and the largest cave."""
MIDDLE = (159, 279)
"""Of the opening, as y and z: at the rim of the rot."""


class Remote(io.RawIOBase):
    """A file on a server, read a part at a time."""

    def __init__(self, url, block=1 << 21):
        self.url, self.block, self.at, self.parts = url, block, 0, {}
        with urllib.request.urlopen(urllib.request.Request(url, headers={"Range": "bytes=0-0"}), timeout=60) as response:
            self.size = int(response.headers["Content-Range"].split("/")[1])

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.at

    def seek(self, offset, whence=0):
        self.at = offset + (0, self.at, self.size)[whence]
        return self.at

    def part(self, first, last):
        for attempt in range(6):
            try:
                with urllib.request.urlopen(urllib.request.Request(self.url, headers={"Range": f"bytes={first}-{last - 1}"}), timeout=90) as response:
                    return response.read()
            except OSError as error:
                failure = error
                time.sleep(2**attempt)
        raise RuntimeError(f"{self.url}: {failure}")

    def readinto(self, into):
        number = self.at // self.block
        if number not in self.parts:
            self.parts = dict(list(self.parts.items())[-3:])
            self.parts[number] = self.part(number * self.block, min(self.size, (number + 1) * self.block))
        found = self.parts[number][self.at - number * self.block :][: len(into)]
        into[: len(found)] = found
        self.at += len(found)
        return len(found)


def greys(values):
    """Air is about 0 in these scans, and healthy flesh 0.6. Kept as whole numbers from 0 to 255."""
    return np.clip(np.round((values + 0.1) * 200), 0, 255).astype(np.uint8)


def scan():
    """The whole apple as z, y and x."""
    path = KEPT / "scan-117.npy"
    if not path.exists():
        remote = Remote(SLICES)
        inside = sorted((one for one in zipfile.ZipFile(io.BufferedReader(remote)).infolist() if one.filename.startswith("CT_fdk_reconstructions/117/") and one.filename.endswith(".tif")), key=lambda one: one.filename)

        def read(one):
            # As it lies there: what the zip says about it, and then the slice.
            packed = remote.part(one.header_offset, one.header_offset + one.compress_size + 1000)
            names = sum(struct.unpack("<HH", packed[26:30]))
            body = packed[30 + names :][: one.compress_size]
            return greys(np.array(Image.open(io.BytesIO(zlib.decompress(body, -15) if one.compress_type else body)), np.float32))

        with ThreadPoolExecutor(5) as pool:
            slices = np.stack(list(pool.map(read, inside)))
        path.parent.mkdir(parents=True, exist_ok=True)
        np.save(path, slices)
    return np.load(path)


def parts(small):
    """What is apple, and what of it is rotten, in a scan with a third of its sharpness."""
    ball = np.linalg.norm(np.indices((3, 3, 3)) - 1, axis=0) <= 1.5
    soft = ndimage.gaussian_filter(small, 0.8)
    body = largest(soft > 0.28)
    spaces, _ = ndimage.label(~body)
    whole = spaces != spaces[0, 0, 0]
    # Where it is rotten, juice fills the pores between the cells. So it weighs more than healthy flesh, and evenly so.
    flesh = ndimage.binary_erosion(soft > 0.45)
    # All of it weighs less towards the end where the flower was.
    level = np.interp(np.arange(len(small)), [8, 26, 46], [0.6, 0.64, 0.722])[:, None, None]
    dense = (smooth_within(small, flesh, 1.4) > level) & flesh
    # Where it dried out again it is full of bubbles, but for the chambers of the seeds.
    deep = ndimage.binary_erosion(whole, ball, iterations=3)
    bubbles = ndimage.gaussian_filter(((soft < 0.5) & deep & ~largest_ones(soft < 0.4, 60)).astype(np.float32), 3) > 0.03
    rotten = dense | bubbles
    # Healthy flesh is as dense at the stem. The rot came from the other end.
    rotten[118:] = False
    rotten = largest(ndimage.binary_opening(rotten, ball, iterations=2))
    rotten = ndimage.binary_closing(np.pad(ndimage.binary_dilation(rotten, ball), 10), ball, iterations=4)[10:-10, 10:-10, 10:-10]
    # A scan is blurred at the skin, so there it is as rotten as a little deeper.
    inward, nearest = ndimage.distance_transform_edt(~(ndimage.distance_transform_edt(whole) >= 6), return_indices=True)
    rotten = np.where(inward > 0, rotten[tuple(nearest)], rotten) & whole
    return body, whole, ndimage.gaussian_filter(rotten.astype(np.float32), 0.8)


HEALTHY = [(0.25, (150, 112, 62)), (0.45, (222, 190, 124)), (0.6, (243, 224, 172)), (0.72, (248, 233, 190)), (0.85, (214, 188, 130))]
ROTTEN = [(0.2, (38, 19, 9)), (0.5, (78, 41, 18)), (0.68, (118, 66, 30)), (0.78, (146, 87, 44)), (0.9, (176, 118, 68))]
SKIN = np.array([(196, 172, 82), (178, 44, 36)], float)
"""Yellow, and red where the sun was."""


def paint(values, rotten):
    return tint(values, HEALTHY) * (1 - rotten[..., None]) + tint(values, ROTTEN) * rotten[..., None]


def shape():
    """Everything below the cut as triangles, and the cut as a picture."""
    import fast_simplification
    from skimage.measure import marching_cubes

    full = scan()
    size = [side // 3 * 3 for side in full.shape]
    small = full[: size[0], : size[1], : size[2]].reshape(size[0] // 3, 3, size[1] // 3, 3, size[2] // 3, 3).mean((1, 3, 5), dtype=np.float32) / 200 - 0.1
    body, whole, rotten = parts(small)
    # Out of the cut is along x, up in its picture along z, and so y goes to the right.
    at = np.array([MIDDLE[1], MIDDLE[0], CUT], float)
    layer = CUT // 3
    kept = small[:, :, : layer + 1].copy()
    # Caves that the cut doesn't open are of no use to anyone.
    below = ndimage.gaussian_filter(np.where(body | whole, small, np.minimum(small, 0.2)), 0.6)[:, :, : layer + 1] > 0.28
    spaces, _ = ndimage.label(~below)
    open_ones = np.unique(np.r_[spaces[:, :, -1].ravel(), spaces[0, 0, 0]])
    closed = ~np.isin(spaces, open_ones)
    solid = np.where(closed, 0.6, ndimage.gaussian_filter(kept, 0.6))
    # Seeds lie loose in their chambers.
    solid = np.where(largest_ones(solid > 0.28, 60) | (solid <= 0.28), solid, 0)
    points, faces, _, _ = marching_cubes(np.pad(solid, ((2, 2), (2, 2), (2, 0))), 0.28)
    points -= 2
    millimetres = lambda points: ((points * 3 + 1) - at) * VOXEL
    own = millimetres(points)[:, [1, 0, 2]].astype(np.float32)
    # The last layer lies at the cut.
    own[:, 2] = np.minimum(own[:, 2] - own[:, 2].max(), 0)
    own, faces = fast_simplification.simplify(own, faces.astype(np.int64), target_count=22000, agg=9)
    used, faces = np.unique(faces, return_inverse=True)
    own, faces = own[used], faces.reshape(-1, 3)
    a, b, c = own[faces[:, 0]], own[faces[:, 1]], own[faces[:, 2]]
    if np.einsum("ij,ij->i", a, np.cross(b, c)).sum() < 0:
        faces = faces[:, ::-1]
    normals = np.zeros_like(own)
    side = np.cross(own[faces[:, 1]] - own[faces[:, 0]], own[faces[:, 2]] - own[faces[:, 0]])
    for i in range(3):
        np.add.at(normals, faces[:, i], side)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-6)

    outside = ndimage.distance_transform_edt(whole) * 3 * VOXEL
    in_small = lambda places: np.array([(places[:, 1] / VOXEL + at[0] - 1) / 3, (places[:, 0] / VOXEL + at[1] - 1) / 3, (places[:, 2] / VOXEL + at[2] - 1) / 3])
    look = lambda volume, places: ndimage.map_coordinates(volume, in_small(places), order=1, mode="nearest")
    inner = own - 0.9 * normals
    bad = look(rotten, own - 1.6 * normals)
    colors = paint(np.clip(look(ndimage.gaussian_filter(small, 1), inner), 0.45, 0.8), look(rotten, inner))
    # The skin: red on one side, and brown where it rots underneath. The stem is wood.
    centre = own[:, 0] - own[:, 0].mean()
    streaks = 0.5 + 0.5 * np.sin(np.arctan2(own[:, 0], own[:, 2]) * 23 + 3 * np.sin(own[:, 1] / 5)) * np.sin(np.arctan2(own[:, 0], own[:, 2]) * 41 + own[:, 1] / 7)
    red = np.clip(0.72 + centre / 90 + 0.35 * (streaks - 0.5) - own[:, 2] / 200, 0, 1)
    skin = SKIN[0] * (1 - red[:, None]) + SKIN[1] * red[:, None]
    thick = ndimage.binary_dilation(ndimage.binary_erosion(whole, iterations=5), iterations=8)
    thin = np.clip(1 - look(thick.astype(np.float32), own), 0, 1)
    # What is left of the flower dried long ago.
    dry = np.maximum(bad, thin * (own[:, 1] < 0))[:, None]
    skin = skin * (1 - dry) + np.array((104, 58, 30)) * dry
    is_skin = np.clip(1.6 - look(outside, own) / 0.8, 0, 1)[:, None]
    colors = colors * (1 - is_skin) + skin * is_skin
    stem = (thin * (own[:, 1] > 0))[:, None]
    colors = colors * (1 - stem) + np.array((98, 72, 42)) * stem
    assert len(own) < 65536
    path = OUT / "apple-shape.bin"
    path.write_bytes(struct.pack("<2I", len(own), len(faces)) + np.round(own * 100).astype("<i2").tobytes() + faces.astype("<u2").tobytes() + np.clip(colors, 0, 255).round().astype(np.uint8).tobytes())
    reach = [own.min(0).round(2).tolist(), own.max(0).round(2).tolist()]
    print(f"{path.name}: {len(own)} corners, {len(faces)} triangles, {path.stat().st_size / 1000:.0f} kB; from {reach[0]} to {reach[1]} mm around the opening")

    # The cut, from three layers together, which are less grainy than one.
    pixel = 0.052
    sides = [reach[0][0] - 0.5, reach[1][0] + 0.5, reach[0][1] - 0.5, reach[1][1] + 0.5]
    across, high = int((sides[1] - sides[0]) / pixel), int((sides[3] - sides[2]) / pixel)
    x, y = np.meshgrid(sides[0] + (np.arange(across) + 0.5) * pixel, sides[3] - (np.arange(high) + 0.5) * pixel)
    sheet = full[:, :, CUT - 1 : CUT + 2].mean(2, dtype=np.float32) / 200 - 0.1
    places = [y / VOXEL + at[0], x / VOXEL + at[1]]
    sharp = ndimage.map_coordinates(ndimage.gaussian_filter(sheet, 0.75), places, order=3, mode="nearest")
    coarse = lambda volume: ndimage.map_coordinates(volume[:, :, layer].astype(np.float32), [(line - 1) / 3 for line in places], order=1, mode="nearest")
    bad = np.clip((coarse(rotten) - 0.3) / 0.4, 0, 1)
    picture = paint(sharp, bad)
    # A seed lies loose in its chamber, with a dark skin of its own.
    pieces, _ = ndimage.label(sharp > 0.4)
    loose = np.bincount(pieces.ravel())
    loose = np.flatnonzero((loose > 4 / pixel**2) & (np.arange(len(loose)) > 0) & (loose < loose[1:].max()))
    deep = ndimage.gaussian_filter(ndimage.distance_transform_edt(ndimage.binary_fill_holes(np.isin(pieces, loose))) * pixel, 1.5)[..., None]
    kernel = np.clip((deep - 0.38) / 0.12, 0, 1)
    seed = np.array((78, 40, 20)) * (1 - kernel) + np.array((228, 212, 176)) * kernel * np.clip(sharp / 0.8, 0.8, 1.04)[..., None]
    picture = picture + (seed - picture) * np.clip(deep / 0.05, 0, 1)
    # The skin around it.
    around, _ = ndimage.label(np.pad(sharp < 0.28, 1, constant_values=True))
    edge = ndimage.gaussian_filter(ndimage.distance_transform_edt(around != around[0, 0])[1:-1, 1:-1] * pixel, 1)
    rim = (np.clip(1.6 - edge / 0.3, 0, 1) * np.clip(3 - coarse(outside) / 0.6, 0, 1))[..., None]
    dry = np.maximum(bad, coarse(whole & ~thick))[..., None]
    picture = picture + (SKIN[1] * (1 - dry) + np.array((86, 46, 24)) * dry - picture) * rim
    # The stem is wood, and so is the first of what leads from it into the flesh.
    wood = coarse(whole & ~thick) * (y > 0)
    for _ in range(35):
        wood = np.maximum(wood, np.roll(wood, 3, 0) * 0.97)
    wood = np.clip(wood * 1.4 - 0.2, 0, 1)[..., None]
    picture = picture + (np.array((122, 92, 54)) * np.clip(sharp / 0.8, 0.5, 1.1)[..., None] - picture) * wood
    there = np.clip((sharp - 0.22) / 0.12, 0, 1)
    path = OUT / "apple-cut.webp"
    Image.fromarray(np.dstack([np.clip(picture, 0, 255), there * 255]).round().astype(np.uint8), "RGBA").save(path, quality=80, method=6)
    print(f"{path.name}: {across} by {high} pixels, {path.stat().st_size / 1000:.0f} kB")
    return {"shape": "apple-shape.bin", "cut": {"file": path.name, "from": [round(sides[0], 3), round(sides[0] + across * pixel, 3)], "to": [round(sides[3] - high * pixel, 3), round(sides[3], 3)]}, "low": reach[0], "high": reach[1]}


def largest_ones(mask, least):
    """Only pieces of a mask with at least so many voxels."""
    labels, _ = ndimage.label(mask)
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    return (sizes >= least)[labels]


# --- In the opening ---------------------------------------------------------------

DEPTH = 450.0
"""How deep it is, in micrometres."""

ARTICLES = "https://pub.mdpi-res.com/foods/{0}/article_deploy/html/images/{0}-{1}.png"
# Which picture, the corner of the part to show and its size in pixels, how many micrometres a pixel is, and how large to make it.
FLESH = [
    # The scale follows from how deep under the skin the dead cells lie.
    {"from": ("foods-13-00602", "g004"), "at": (1036, 379), "size": 364, "pixel": 8.4, "pixels": 728, "dyed": True},
    {"from": ("foods-13-02182", "g001"), "at": (430, 388), "size": 420, "pixel": 100 / 42, "pixels": 840, "dark": 0.42, "colors": [(0, (70, 34, 14)), (0.45, (150, 92, 44)), (0.8, (222, 176, 108)), (1, (241, 212, 152))]},
    {"from": ("foods-11-03518", "g005"), "at": (2393, 2507), "size": 366, "pixel": 50 / 126, "pixels": 732, "colors": [(0, (54, 27, 12)), (0.35, (112, 66, 32)), (0.65, (188, 134, 78)), (1, (250, 226, 180))]},
    {"from": ("foods-12-00479", "g001"), "at": (1208, 1020), "size": 740, "pixel": 10 / 177, "pixels": 900, "colors": [(0, (40, 21, 10)), (0.3, (104, 62, 32)), (0.55, (160, 122, 78)), (0.75, (196, 186, 150)), (1, (236, 246, 232))]},
]


def printed(about):
    """A part of a picture in an article, in the colours of a rotten apple."""
    article, figure = about["from"]
    path = download(ARTICLES.format(article, figure), KEPT / f"{article}-{figure}.png")
    (left, top), size = about["at"], about["size"]
    part = Image.open(path).convert("RGB").crop((left, top, left + size, top + size)).resize((about["pixels"],) * 2, Image.Resampling.LANCZOS)
    colors = np.asarray(part, np.float32) / 255
    bright = colors.max(-1)
    if about.get("dyed"):
        # Dead cells took up a blue dye. So the bluer, the browner.
        dead = np.clip((ndimage.gaussian_filter((colors[..., 2] - colors[..., 0]) / np.maximum(bright, 0.05), 1.5) - 0.25) / 0.65, 0, 1)[..., None]
        light = bright / ndimage.gaussian_filter(bright, 60)
        look = np.clip(0.35 + 0.65 * light, 0.3, 1.25)[..., None]
        return look * ((1 - dead) * np.array((226, 184, 118)) + dead * np.array((104, 56, 24))), np.ones(bright.shape, bool)
    if "dark" in about:
        # The light was not the same everywhere.
        grey = colors.mean(-1) / ndimage.maximum_filter(ndimage.gaussian_filter(colors.mean(-1), 6), 90)
        return tint(np.clip((grey - about["dark"]) / (1 - about["dark"]), 0, 1), about["colors"]), np.ones(bright.shape, bool)
    # Made for print, so the greys have a pattern of dots.
    grey = ndimage.gaussian_filter(colors.mean(-1), 1.2)
    low, high = np.percentile(grey, (0.5, 99.7))
    return tint(np.clip((grey - low) / (high - low), 0, 1), about["colors"]), np.ones(bright.shape, bool)


# From what is darkest in ice, which are the skins and the threads, to what is empty. The colours are made up.
COLORS = [(0, (58, 30, 12)), (0.3, (138, 84, 34)), (0.55, (198, 146, 74)), (0.8, (236, 206, 146)), (1, (253, 243, 218))]
SLICE = "10024/wnj2019-02-21-{0}/Reconstructions/VoxelSpacing{1}/Tomograms/100/wnj2019-02-21-{0}.zarr"
# The way in ends at the inner skin of a bacterium: here in the sharp scan, as x and y. And where its middle is in the wide one.
AT = np.array([562, 602])
SHARP_MIDDLE, THERE = np.array([480, 464]), np.array([1070, 165])
SHARP, WIDE = 2.164, 4.544
"""Their voxels, in nanometres."""
over = THERE + (AT - SHARP_MIDDLE) * SHARP / WIDE
COLONY = [
    {"scan": SLICE.format(1, "45.440"), "voxel": WIDE, "middle": (88, *over[::-1]), "width": 4.4, "pixels": 960, "thick": 11, "soft": 0.7},
    {"scan": SLICE.format(7, "21.640"), "voxel": SHARP, "middle": (73, *AT[::-1]), "width": 1.4, "pixels": 760, "thick": 9, "soft": 0.9},
]


def frozen_picture(about):
    """A few neighbouring slices of a tomogram together, and where there is something in them."""
    step, reach = about["voxel"] / 1000, int(about["width"] / 2 / about["voxel"] * 1000) + 3
    first = about["middle"][0] - about["thick"] // 2
    low = [first, *(max(0, int(at) - reach) for at in about["middle"][1:])]
    flat = frozen(about["scan"], 0, low, [first + about["thick"], *(int(at) + reach for at in about["middle"][1:])]).mean(0)
    # Nothing was seen at the borders, where all is one even grey.
    rough = ndimage.maximum_filter(flat, 9) - ndimage.minimum_filter(flat, 9)
    seen = ndimage.binary_erosion(ndimage.uniform_filter((rough > 0.25 * np.median(rough)).astype(np.float32), 25) > 0.6, iterations=6)
    steps = ((np.arange(about["pixels"]) + 0.5) / about["pixels"] - 0.5) * about["width"] / step
    down, across = np.meshgrid(*(steps + at - start for at, start in zip(about["middle"][1:], low[1:])), indexing="ij")
    # These scans are grainy. A little softer they show no less.
    values = ndimage.map_coordinates(ndimage.gaussian_filter(flat, about["soft"]), [down, across], order=1)
    there = ndimage.map_coordinates(seen.astype(np.float32), [down, across], order=1) > 0.5
    # Where the slice is thicker less gets through it. That is evened out.
    values -= ndimage.gaussian_filter(np.where(there, values, values[there].mean()), about["pixels"] / 5)
    darkest, brightest = np.percentile(values[there], (0.5, 99.6))
    return tint(np.clip((values - darkest) / (brightest - darkest), 0, 1), COLORS), there


def walls():
    """All pictures in the opening, from the widest to the narrowest."""
    pictures = [(printed(about), about["size"] * about["pixel"]) for about in FLESH] + [(frozen_picture(about), about["width"]) for about in COLONY]
    return {"depth": DEPTH, "pictures": [save(f"apple-{i + 1}", colors, there, width) for i, ((colors, there), width) in enumerate(pictures)]}


def main():
    chosen = [part for part in sys.argv[1:] if part in ("shape", "walls")] or ["shape", "walls"]
    for part, path, make in (("shape", INDEX, shape), ("walls", PICTURES, walls)):
        if part in chosen:
            known = json.loads(path.read_text(encoding="utf-8"))
            path.write_text(json.dumps(dict(sorted({**known, "apple": make()}.items())), indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
