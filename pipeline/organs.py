"""
Whole human organs, cut open, from scans of the Human Organ Atlas: their shape, the cut, and what lies in the opening.

Usage: python pipeline/organs.py [brain|heart|lung|kidney ...] [shape|walls ...]

Each organ was scanned whole, and then once more at one spot, ten times sharper. The atlas says where that spot is.
The organ is cut through it, so that the way in leads from the whole organ into the sharper scan of the same place.
What is smaller still comes from scans of cells: of the cortex of another person (H01, see volumes.cortex), and from
OpenOrganelle.

Writes to apps/web/public/things/, and says in apps/web/src/organs.json how large everything is:
<organ>-shape.bin: the number of corners and of triangles (uint32), then for each corner three int16 in hundredths of
a millimetre, for each triangle three uint16, and for each corner three uint8 for its colour.
<organ>-cut.webp: the cut, seen from above. Where there is no tissue, it is transparent.
The pictures in the openings go to apps/web/src/pictures.json, like all others.
"""

import json
import struct
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

from common import ROOT
from things import INDEX as PICTURES, OUT, SLOPE, save, tint, wall
from volumes import BOXES, cortex, cortex_scales, frozen, organ, organelle

INDEX = ROOT / "apps/web/src/organs.json"

# `whole` and `sharp` are scans of one organ, with their voxels in micrometres. `turn`, `scale` and `shift` say where the
# sharp one lies in the whole one: turned by so many degrees about the axis z, and then moved, in voxels as x, y and z.
# Tissue moves a little from one scan to the next, so near the opening it really is `nudge` further, in voxels as z, y and x.
# `cut` says which axes of the scan go to the right, up and out of the cut, as seen from above, with ~ for the other way
# round. It may lean by so many degrees about the axis z. `at` is the middle of the opening, in the plane of the cut.
ORGANS = {
    "brain": {
        "whole": ("LADAF-2020-31/brain/25.08um_complete-organ_bm05", 25.08),
        "sharp": ("LADAF-2020-31/brain/2.45um_frontal_bm05", 2.45),
        "turn": -1.5997541356060212, "scale": 0.09768748108851574, "shift": (2655.0149055007973, 2080.9878555664436, 5427.145104964328),
        "cut": ("~x", "z", "y"), "at": (5820, 2310, 2890), "nudge": (-4, 2, 4), "within": (230, 130, 150), "triangles": 24000, "pixels": 1500,
    },
    "heart": {
        "whole": ("LADAF-2021-17/heart/19.85um_complete-organ_bm18", 19.85),
        "sharp": ("LADAF-2021-17/heart/2.256um_ROI-7.1_bm18", 2.256),
        "turn": -49.799907863946416, "scale": 0.11365272393187391, "shift": (3928.343407477321, 3571.1408363084734, 5093.248773803768),
        "cut": ("x", "~z", "y"), "at": (6090, 3940, 3902), "nudge": (-4, 6, -6), "vivid": 0.75, "least": 17000, "triangles": 34000, "pixels": 1500,
    },
    "lung": {
        "whole": ("LADAF-2020-27/lung-left/25.08um_complete-organ_bm05", 25.08),
        "sharp": ("LADAF-2020-27/lung-left/2.5um_VOI-04-upper-lobe-medial_bm05", 2.5),
        "turn": -25.199964163423797, "scale": 0.09968074757885138, "shift": (3714.476471967571, 1982.5057659651186, 2365.745422674405),
        "cut": ("x", "~z", "y"), "at": (2698, 2303, 3818), "least": 42, "triangles": 20000, "pixels": 1600, "under": 0.4,
    },
    "kidney": {
        # A third one, sharper still, that the atlas doesn't place. Its voxel `from` is the voxel `to` of the sharp one.
        "sharpest": ("S-20-29/kidney/1.4um_VOI-01_bm05", 1.4), "from": (19847.5, 2002.5, 2002.5), "to": (5263.5, 1597.5, 1443.5),
        "whole": ("S-20-29/kidney/25.38um_complete-organ_bm05", 25.38),
        "sharp": ("S-20-29/kidney/6.5um_VOI-01_bm05", 6.5),
        "turn": 2.8001230588186976, "scale": 0.2561073033152994, "shift": (140.46230360139978, 218.81110115358288, 355.41619011588875),
        "cut": ("x", "~z", "y"), "lean": 60, "at": (2134.9, 686.3, 508.5), "nudge": (6, -12, 8), "vivid": 0.45, "least": 17600, "triangles": 14000, "pixels": 1200,
    },
}


def in_whole(about, at):
    """Where a voxel of the sharp scan lies in the whole one, near the opening. Both as z, y and x."""
    angle = np.radians(about["turn"])
    z, y, x = at
    right, forward, up = about["shift"]
    placed = (about["scale"] * z + up, about["scale"] * (np.cos(angle) * y - np.sin(angle) * x) + forward, about["scale"] * (np.sin(angle) * y + np.cos(angle) * x) + right)
    return np.array([line + off for line, off in zip(placed, about.get("nudge", (0, 0, 0)))])


def in_sharp(about, at):
    """The other way round."""
    angle = np.radians(about["turn"])
    right, forward, up = about["shift"]
    z, y, x = ((np.asarray(line) - off - start) / about["scale"] for line, off, start in zip(at, about.get("nudge", (0, 0, 0)), (up, forward, right)))
    return np.array([z, np.cos(angle) * y + np.sin(angle) * x, -np.sin(angle) * y + np.cos(angle) * x])


AXES = {"z": 0, "y": 1, "x": 2}


def frame(about):
    """How the cut lies in the whole scan: which way is right, up and out of it, as steps in z, y and x, and the middle of the opening."""
    ways = []
    for name in about["cut"]:
        way = np.zeros(3)
        way[AXES[name.strip("~")]] = -1 if name.startswith("~") else 1
        ways.append(way)
    right, up, out = ways
    lean = np.radians(about.get("lean", 0))
    right, out = right * np.cos(lean) + out * np.sin(lean), out * np.cos(lean) - right * np.sin(lean)
    # As x, y and z this has to be a turn, and not a mirror image.
    assert np.allclose(np.cross(right[::-1], up[::-1]), out[::-1])
    return right, up, out, np.array(about["at"], float)


def read(scan, level, places):
    """A scan at any places, given in voxels of its sharpest level as z, y and x. The part around them is fetched. Returns 0 where it has nothing."""
    # The middle of a voxel of a coarser level lies between those of the finer ones.
    own = [(line + 0.5) / 2**level - 0.5 for line in places]
    low = [max(0, int(np.floor(line.min())) - 2) for line in own]
    high = [max(first + 1, int(np.ceil(line.max())) + 3) for line, first in zip(own, low)]
    box = organ(scan, level, low, high).astype(np.float32)
    if min(box.shape) < 1:
        return np.zeros(places[0].shape, np.float32)
    return ndimage.map_coordinates(box, [line - first for line, first in zip(own, low)], order=1, cval=0)


def smooth_within(values, mask, size):
    """A blurred picture that knows nothing of what is outside of the mask."""
    weight = ndimage.gaussian_filter(mask.astype(np.float32), size)
    return ndimage.gaussian_filter(np.where(mask, values, 0).astype(np.float32), size) / np.maximum(weight, 1e-3)


def largest(mask, at=None):
    """Only the largest piece of a mask, or the one at a place."""
    labels, count = ndimage.label(mask)
    if not count:
        return mask
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    return labels == (labels[tuple(at)] if at is not None and labels[tuple(at)] else sizes.argmax())


def tissue(name):
    """Which voxels of the whole scan belong to the organ, at a sixteenth of its sharpness, and the scan itself."""
    about = ORGANS[name]
    scan = organ(about["whole"][0], 4).astype(np.float32)
    path = BOXES / f"organs/{name}-tissue.npz"
    if path.exists():
        known = np.load(path)
        mask = np.unpackbits(known["mask"])[: np.prod(known["shape"])].reshape(known["shape"]).astype(bool)
        return mask, scan[:, : mask.shape[1]]
    ball = np.linalg.norm(np.indices((3, 3, 3)) - 1, axis=0) <= 1.5
    if name == "lung":
        # Mostly holes, so it is no brighter than what is around it. But it is far less even.
        around = ndimage.uniform_filter(scan, 5)
        rough = np.sqrt(np.maximum(ndimage.uniform_filter((scan - 20000) ** 2, 5) - (around - 20000) ** 2, 0))
        rows, columns = np.ogrid[: scan.shape[1], : scan.shape[2]]
        inside = np.hypot(rows - scan.shape[1] / 2, columns - scan.shape[2] / 2) < 0.44 * scan.shape[1]
        rough = ndimage.gaussian_filter(rough, 1)
        mask = (rough > about["least"]) & inside
        mask[-45:] = False
        mask = ndimage.binary_opening(mask, ball)
        mask = largest(mask)
        mask = ndimage.binary_closing(np.pad(mask, 12), ball)[12:-12, 12:-12, 12:-12]
        for at in range(3):
            for i in range(mask.shape[at]):
                slab = [slice(None)] * 3
                slab[at] = i
                layer = mask[tuple(slab)]
                # Airways, but not what lies between the lobes.
                holes, _ = ndimage.label(~layer)
                layer |= (np.bincount(holes.ravel()) < 350)[holes]
        # Strips of plastic held it in place.
        mask = largest(ndimage.binary_opening(ndimage.binary_erosion(mask, ball), ball, iterations=4))
    elif name == "brain":
        # What surrounds it gets brighter towards the dish, but slowly. The brain ends within a few tenths of a millimetre. So
        # its rim is what is clearly brighter than something near it, and all that such a rim encloses is brain as well.
        scan = scan[:, : int(about["at"][1] / 16) + 40]
        soft = ndimage.gaussian_filter(scan, 0.7)
        rows, columns = np.ogrid[: scan.shape[1], : scan.shape[2]]
        away = np.hypot(rows - 186.5, columns - 186.5)[None]
        rim = ((soft - ndimage.minimum_filter(soft, 7) > 420) | (soft > 20000)) & (away < 171)
        rim[:18], rim[-24:] = False, False
        # Everything that can be reached from outside without crossing the rim is not brain.
        outside, _ = ndimage.label(~rim)
        mask = outside != outside[5, 5, 186]
        mask = largest(ndimage.binary_erosion(mask, ball, iterations=3), about["within"])
        mask = largest(ndimage.binary_dilation(mask, ball, iterations=4) & (outside != outside[5, 5, 186]), about["within"])
    else:
        # The dish around the organ is bright too, but only thin threads lead there.
        seen = ndimage.gaussian_filter(scan, 0.8) > about["least"]
        core = largest(ndimage.binary_erosion(seen, ball))
        mask = ndimage.binary_dilation(core, ball, iterations=2) & seen
        if name != "heart":
            mask = ndimage.binary_closing(np.pad(mask, 4), ball)[4:-4, 4:-4, 4:-4]
        # Bubbles inside of it that nobody could look into.
        mask = ndimage.binary_fill_holes(mask)
    np.savez_compressed(path, mask=np.packbits(mask), shape=mask.shape)
    return mask, scan


# Scans have only greys. From dark to bright, in the order of what is dark and bright in each organ: fat, muscle and
# the walls of vessels in the heart, for instance. `greys` are those of the whole scan that the first and the last stand for.
COLORS = {
    "brain": {"greys": (17300, 24300), "stops": [(0, (88, 46, 42)), (0.08, (138, 86, 78)), (0.18, (190, 142, 128)), (0.34, (214, 174, 157)), (0.5, (232, 204, 184)), (0.65, (244, 226, 206)), (0.82, (250, 239, 222)), (1, (255, 251, 242))]},
    "heart": {"greys": (16500, 24500), "stops": [(0, (62, 18, 16)), (0.1, (84, 24, 20)), (0.24, (140, 42, 34)), (0.42, (176, 60, 48)), (0.6, (212, 130, 112)), (0.8, (240, 208, 192)), (1, (252, 240, 230))]},
    "lung": {"greys": (19850, 22400), "stops": [(0, (74, 24, 26)), (0.05, (120, 46, 46)), (0.11, (196, 104, 98)), (0.28, (232, 164, 152)), (0.5, (246, 208, 194)), (1, (255, 246, 234))]},
    "kidney": {"greys": (17500, 32500), "stops": [(0, (62, 22, 18)), (0.3, (122, 46, 36)), (0.55, (164, 74, 56)), (0.75, (214, 150, 126)), (1, (250, 228, 208))]},
}
FAT = [(0, (150, 104, 56)), (0.02, (206, 158, 92)), (0.12, (232, 192, 122)), (0.3, (214, 150, 100))]
"""That around the heart. It is darker than muscle, but so are the gaps in muscle. Only fat is dark for a millimetre around."""


def shade(name, values):
    first, last = COLORS[name]["greys"]
    return np.clip((values - first) / (last - first), 0, 1)


def paint(name, values, around=None):
    colors = tint(shade(name, values), COLORS[name]["stops"])
    if around is None:
        return colors
    share = np.clip((18000 - around) / 500, 0, 1)[..., None]
    return share * tint(shade(name, values), FAT) + (1 - share) * colors


def uneven(name):
    """How much brighter than elsewhere a whole region of the scan is, at the sharpness of `tissue`. The scans of the brain and the lung are that uneven."""
    if name not in ("brain", "lung"):
        return None
    path = BOXES / f"organs/{name}-uneven.npz"
    if not path.exists():
        mask, scan = tissue(name)
        # Where scans made one above the other were joined, a band of layers is brighter and has less contrast.
        band, gain = np.zeros(len(scan)), np.ones(len(scan))
        if name == "lung":
            known = [at for at in range(len(scan)) if mask[at].sum() > 500]
            greys = np.array([np.percentile(scan[at][mask[at]], (10, 50, 90)) for at in known])
            middle = np.interp(np.arange(len(scan)), known, greys[:, 1])
            spread = np.interp(np.arange(len(scan)), known, greys[:, 2] - greys[:, 0])
            band = middle - ndimage.median_filter(middle, 81)
            gain = ndimage.median_filter(spread, 81) / spread
        # At a quarter of that sharpness. The walls of large airways and vessels say nothing about their surroundings.
        size = [side // 4 * 4 for side in scan.shape]
        soft = np.minimum(scan, 20400) if name == "lung" else scan
        parts = (np.where(mask, soft - band[:, None, None].astype(np.float32), 0), mask.astype(np.float32))
        small = [part[: size[0], : size[1], : size[2]].reshape(size[0] // 4, 4, size[1] // 4, 4, size[2] // 4, 4).mean((1, 3, 5)) for part in parts]
        blurred = [ndimage.gaussian_filter(part, 11) for part in small]
        middle = float(soft[mask].mean())
        np.savez_compressed(path, region=(blurred[0] / np.maximum(blurred[1], 1e-3) - middle).astype(np.float32), band=band, gain=gain, middle=middle)
    return np.load(path)


def even(name, values, places):
    """Values of the whole scan without what `uneven` found, at places given in its voxels."""
    known = uneven(name)
    if known is None:
        return values
    region = ndimage.map_coordinates(known["region"], [(line + 0.5) / 64 - 0.5 for line in places], order=1, mode="nearest")
    layer = (places[0] + 0.5) / 16 - 0.5
    band, gain = (np.interp(layer, np.arange(len(known[which])), known[which]) for which in ("band", "gain"))
    return (values - region - band - known["middle"]) * gain + known["middle"]


def whole(name, level, places):
    """The scan of the whole organ, as even as it should be."""
    return even(name, read(ORGANS[name]["whole"][0], level, places), places)


def shape(name):
    """The organ below the cut, as triangles, and the cut itself as a picture."""
    import fast_simplification
    from skimage.measure import marching_cubes

    about = ORGANS[name]
    voxel = about["whole"][1] / 1000
    right, up, out, at = frame(about)
    mask, scan = tissue(name)
    # Everything below the cut, as layers with 16 voxels between them. The last one is exactly at the cut.
    corners = np.array([[z, y, x] for z in (0, mask.shape[0]) for y in (0, mask.shape[1]) for x in (0, mask.shape[2])]) * 16 - at
    low = [np.floor((corners @ way).min() / 16) - 3 for way in (out, up, right)]
    high = [0, *(np.ceil((corners @ way).max() / 16) + 3 for way in (up, right))]
    steps = np.stack([out, up, right], 1)
    first = (at + steps @ low * 16 + 0.5) / 16 - 0.5
    size = [int(last - start) + 1 for start, last in zip(low, high)]
    solid = ndimage.affine_transform(ndimage.gaussian_filter(mask.astype(np.float32), 0.75), steps, first, size, order=1)
    # Only what still hangs together there.
    kept = largest(solid > 0.5)
    solid *= ndimage.binary_dilation(kept, iterations=2)
    points, faces, _, _ = marching_cubes(solid, 0.5)
    own = (points + low)[:, ::-1].astype(np.float32) * 16 * voxel
    own, faces = fast_simplification.simplify(own, faces.astype(np.int64), target_count=about["triangles"], agg=10)
    # Loose crumbs.
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components

    _, piece = connected_components(coo_matrix((np.ones(len(faces) * 2), (np.r_[faces[:, 0], faces[:, 1]], np.r_[faces[:, 1], faces[:, 2]])), shape=(len(own), len(own))), directed=False)
    faces = faces[np.bincount(piece[faces[:, 0]], minlength=piece.max() + 1)[piece[faces[:, 0]]] > about.get("crumbs", 200)]
    used, faces = np.unique(faces, return_inverse=True)
    own, faces = own[used], faces.reshape(-1, 3)
    # Outwards all around, by how much they hold.
    a, b, c = own[faces[:, 0]], own[faces[:, 1]], own[faces[:, 2]]
    if (np.einsum("ij,ij->i", a, np.cross(b, c))).sum() < 0:
        faces = faces[:, ::-1]
    normals = np.zeros_like(own)
    side = np.cross(own[faces[:, 1]] - own[faces[:, 0]], own[faces[:, 2]] - own[faces[:, 0]])
    for i in range(3):
        np.add.at(normals, faces[:, i], side)
    normals /= np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-6)
    # The colour of what is just below the surface.
    inner = own - about.get("under", 0.8) * normals
    inside = at + (inner[:, :1] * right + inner[:, 1:2] * up + inner[:, 2:] * out) / voxel
    soft = smooth_within(scan, mask, 1.0)
    grey = ndimage.map_coordinates(soft, ((inside + 0.5) / 16 - 0.5).T, order=1, mode="nearest")
    colors = paint(name, even(name, grey, inside.T), grey if name == "heart" else None)
    assert len(own) < 65536 and np.abs(own).max() < 327
    path = OUT / f"{name}-shape.bin"
    path.write_bytes(struct.pack("<2I", len(own), len(faces)) + np.round(own * 100).astype("<i2").tobytes() + faces.astype("<u2").tobytes() + np.clip(colors, 0, 255).round().astype(np.uint8).tobytes())
    reach = [own.min(0).round(2).tolist(), own.max(0).round(2).tolist()]
    print(f"{path.name}: {len(own)} corners, {len(faces)} triangles, {path.stat().st_size / 1000:.0f} kB; from {reach[0]} to {reach[1]} mm around the opening")

    # The cut. Its pixels are square.
    sides = [reach[0][0] - 0.6, reach[1][0] + 0.6, reach[0][1] - 0.6, reach[1][1] + 0.6]
    pixel = max(sides[1] - sides[0], sides[3] - sides[2]) / about["pixels"]
    across, high = int((sides[1] - sides[0]) / pixel), int((sides[3] - sides[2]) / pixel)
    x, y = np.meshgrid(sides[0] + (np.arange(across) + 0.5) * pixel, sides[3] - (np.arange(high) + 0.5) * pixel)
    places = [at[i] + (x * right[i] + y * up[i]) / voxel for i in range(3)]
    values = whole(name, 2, places)
    there = ndimage.map_coordinates(solid[-1], [line / voxel / 16 - start for line, start in zip((y, x), low[1:])], order=1)
    if name == "lung":
        there = np.clip((there - 0.35) / 0.3, 0, 1)
    else:
        raw = ndimage.gaussian_filter(read(about["whole"][0], 2, places), 0.7)
        bound = ndimage.gaussian_filter(ndimage.minimum_filter(raw, 31), 8) + 420 if name == "brain" else about["least"] - 150
        edge = np.clip((raw - bound) / 500 + 0.5, 0, 1)
        there = np.maximum(edge * np.clip(there / 0.15, 0, 1), np.clip((there - 0.8) / 0.15, 0, 1))
    around = None
    if name == "heart":
        values = ndimage.gaussian_filter(values, 0.6)
        around = smooth_within(values, there > 0.5, 6)
    picture = np.dstack([np.clip(paint(name, values, around), 0, 255), there * 255]).round().astype(np.uint8)
    path = OUT / f"{name}-cut.webp"
    Image.fromarray(picture, "RGBA").save(path, quality=78, method=6)
    print(f"{path.name}: {across} by {high} pixels of {pixel:.3f} mm, {path.stat().st_size / 1000:.0f} kB")
    return {"shape": f"{name}-shape.bin", "cut": {"file": path.name, "from": [round(sides[0], 3), round(sides[0] + across * pixel, 3)], "to": [round(sides[3] - high * pixel, 3), round(sides[3], 3)]}, "low": reach[0], "high": reach[1]}


DEPTH = 1000.0
"""How deep the openings are, in micrometres."""


def places(name, width, pixels):
    """Where the wall of the opening is in the whole scan, for each pixel of a picture so many micrometres wide."""
    about = ORGANS[name]
    right, up, out, at = frame(about)
    steps = (np.arange(pixels) + 0.5) / pixels * width - width / 2
    x, y = np.meshgrid(steps, -steps)
    z = np.minimum(SLOPE * np.hypot(x, y), DEPTH) - DEPTH
    return [at[i] + (x * right[i] + y * up[i] + z * out[i]) / about["whole"][1] for i in range(3)]


def agreeing(ours, theirs, blur, vivid=1):
    """The greys of a sharper scan mean something else. How to stretch them so that both agree about the same places."""
    there = ours > 0
    soft = smooth_within(ours, there, blur)
    deep = ndimage.binary_erosion(there, iterations=int(3 * blur) + 1, border_value=1)
    gain = theirs[deep].std() / soft[deep].std()
    print(f"  the sharper scan agrees by {np.corrcoef(soft[deep], theirs[deep])[0, 1]:.2f}, there on {there.mean():.2f} of the picture")
    return lambda values: (values - soft[deep].mean()) * gain * vivid + theirs[deep].mean()


def sharp(name, pictures):
    """What the sharp scan has at the wall of the opening, in the colours of the whole one."""
    about = ORGANS[name]
    voxel = about["whole"][1]
    at = places(name, 6400, 800)
    stretch = agreeing(read(about["sharp"][0], 1, in_sharp(about, at)), whole(name, 0, at), 0.4 * voxel / 8, about.get("vivid", 1))
    for width, pixels, level in pictures:
        inside = in_sharp(about, places(name, width, pixels))
        values = read(about["sharp"][0], level, inside)
        there = values > 0
        if width < 1200 and "sharpest" in about:
            finer = [(line - to) * about["sharp"][1] / about["sharpest"][1] + start for line, to, start in zip(inside, about["to"], about["from"])]
            theirs = values
            values = read(about["sharpest"][0], 0, finer)
            there = values > 0
            values = agreeing(values, theirs, 0.5 * about["sharp"][1] / (width / pixels))(values)
        yield width, paint(name, stretch(values)), there


# Scans of cells, in the middle of that of the organ: which one, the level, its voxels in nanometres there, the middle as
# z, y and x, how wide the picture is in micrometres, and its pixels. Those with `axes` are cut along the wall of the
# opening, for `wall`. The others are flat slices, `thick` of them together, turned by so many degrees.
CELLS = {
    "brain": [
        {"scan": "cortex", "level": 5, "middle": (2640, 355910, 524890), "width": 180, "pixels": 1000, "soft": 0.9},
        {"scan": "cortex", "level": 1, "middle": (2640, 355910, 524890), "width": 14, "pixels": 1100, "soft": 1.1},
        {"scan": "cortex", "level": 0, "middle": (2640, 355910, 524890), "width": 2.1, "pixels": 640, "soft": 0.8},
        {"scan": "10534/Position005/Reconstructions/VoxelSpacing10.012/Tomograms/101/Position005.zarr", "level": 0, "voxel": 1.0012, "middle": (280, 545, 470), "width": 0.66, "pixels": 600, "thick": 8, "soft": 0.7},
    ],
    "heart": [
        {"scan": "jrc_mus-heart-1", "level": 4, "voxel": 128, "middle": (11603, 10861, 10050), "width": 100, "pixels": 1000, "axes": (1, ~0, ~2)},
        {"scan": "jrc_mus-heart-1", "level": 0, "voxel": 8, "middle": (11603, 10861, 10050), "width": 8, "pixels": 1000, "axes": (1, ~0, ~2)},
    ],
    "lung": [
        {"scan": "jrc_hum-airway-14953vc", "level": 4, "voxel": 128, "middle": (7544, 5628, 23268), "width": 100, "pixels": 1000, "axes": (~2, 1, ~0)},
        {"scan": "jrc_hum-airway-14953vc", "level": 0, "voxel": 8, "middle": (7544, 5628, 23268), "width": 9, "pixels": 1100, "axes": (~2, 1, ~0)},
        {"scan": "10005/0347/Reconstructions/VoxelSpacing5.224/Tomograms/100/0347.zarr", "level": 1, "voxel": 1.0448, "middle": (375, 700, 497), "width": 0.6, "pixels": 600, "thick": 8, "soft": 0.7, "turned": -69.5},
    ],
    "kidney": [
        {"scan": "jrc_mus-kidney-3", "level": 3, "voxel": 64, "middle": (14272, 5728, 4704), "width": 100, "pixels": 1200, "axes": (2, ~1, ~0)},
        {"scan": "jrc_mus-kidney-glomerulus-2", "level": 1, "voxel": 8, "middle": (3316, 2840, 3322), "width": 9, "pixels": 1100, "axes": (2, ~1, ~0)},
        {"scan": "jrc_mus-kidney-glomerulus-2", "level": 0, "voxel": 4, "middle": (3316, 2840, 3322), "width": 1.6, "pixels": 640, "axes": (2, ~1, ~0)},
    ],
}

# The colours of cells, from what is darkest under an electron microscope to what is empty. They are made up.
CELL_COLORS = {
    "brain": [(0, (62, 26, 34)), (0.3, (142, 84, 84)), (0.55, (206, 156, 142)), (0.8, (240, 212, 194)), (1, (255, 247, 236))],
    "heart": [(0, (44, 10, 14)), (0.3, (118, 32, 32)), (0.55, (188, 74, 62)), (0.8, (236, 170, 148)), (1, (255, 240, 228))],
    "lung": [(0, (58, 18, 30)), (0.3, (146, 66, 76)), (0.55, (214, 134, 130)), (0.8, (246, 204, 192)), (1, (255, 246, 238))],
    "kidney": [(0, (52, 18, 16)), (0.3, (128, 56, 44)), (0.55, (190, 106, 82)), (0.8, (238, 190, 160)), (1, (255, 244, 230))],
}


def cell_picture(name, about):
    level, width, pixels = about["level"], about["width"], about["pixels"]
    scale = 2**level
    middle = [(at + 0.5) / scale - 0.5 for at in about["middle"]]
    if "axes" in about:
        voxel = about["voxel"] / 1000
        # Only as much of the scan as the wall touches.
        reach = [0, 0, 0]
        for axis, far in zip(about["axes"], (width / 2, width / 2, SLOPE * width / 2 * 1.45)):
            reach[axis if axis >= 0 else ~axis] = far / voxel + 3
        low = [max(0, int(at - far)) for at, far in zip(middle, reach)]
        high = [int(at + far) + 2 for at, far in zip(middle, reach)]
        volume = organelle(about["scan"], level, low, high)
        values, inside = wall(volume, (voxel,) * 3, [at - first for at, first in zip(middle, low)], about["axes"], width, pixels, 1e9)
        there = inside & (values > 0)
    else:
        if about["scan"] == "cortex":
            voxel = [size / 1000 for size in cortex_scales()[level]["resolution"]]
            finest = cortex_scales()[0]["resolution"]
            middle = [(at + 0.5) * size / 1000 / own - 0.5 for at, size, own in zip(about["middle"], finest[::-1], voxel[::-1])]
            slab, get, step = 1, lambda low, high: cortex(level, low, high), voxel[0]
        else:
            slab, get, step = about["thick"], lambda low, high: frozen(about["scan"], level, low, high), about["voxel"] / 1000
            middle = about["middle"]
        turned = np.radians(about.get("turned", 0))
        steps = (np.arange(pixels) + 0.5) / pixels * width - width / 2
        x, y = np.meshgrid(steps, -steps)
        across, down = (np.cos(turned) * x - np.sin(turned) * y) / step + middle[2], -(np.sin(turned) * x + np.cos(turned) * y) / step + middle[1]
        first = round(middle[0] - (slab - 1) / 2)
        low = [first, max(0, int(down.min()) - 2), max(0, int(across.min()) - 2)]
        volume = get(low, [first + slab, int(down.max()) + 3, int(across.max()) + 3]).astype(np.float32)
        # These scans are grainy. A little softer they show no less.
        flat = volume.mean(0)
        flat = np.where(flat != 0, smooth_within(flat, flat != 0, about["soft"]), 0) if about["scan"] != "cortex" else ndimage.gaussian_filter(flat, about["soft"])
        at = [down - low[1], across - low[2]]
        values = ndimage.map_coordinates(flat, at, order=1)
        there = np.all([(line >= 0) & (line <= size - 1) for line, size in zip(at, flat.shape)], axis=0)
        # Where a tomogram ends there is nothing. What is darkest in the other one is something.
        if about["scan"] != "cortex":
            there &= ndimage.map_coordinates(ndimage.binary_erosion(flat != 0, iterations=4, border_value=1).astype(np.float32), at, order=1) > 0.5
    first, last = np.percentile(values[there], about.get("greys", (0.6, 99.6)))
    return tint(np.clip((values - first) / (last - first), 0, 1), CELL_COLORS[name]), there


def walls(name):
    """All pictures in the opening, from the widest to the narrowest."""
    wide = [(6400, 1100 if name == "brain" else 1280, 0 if name == "kidney" else 1), (1000, 800, 0) if name == "kidney" else (1600, 800, 0)]
    pictures = [save(f"{name}-{i + 1}", colors, there, width) for i, (width, colors, there) in enumerate(sharp(name, wide))]
    for i, about in enumerate(CELLS[name]):
        colors, there = cell_picture(name, about)
        pictures.append(save(f"{name}-{len(wide) + i + 1}", colors, there, about["width"]))
    return {"depth": DEPTH, "pictures": pictures}


def main():
    names = [name for name in sys.argv[1:] if name in ORGANS] or list(ORGANS)
    parts = [part for part in sys.argv[1:] if part in ("shape", "walls")] or ["shape", "walls"]
    for part, path, make in (("shape", INDEX, shape), ("walls", PICTURES, walls)):
        if part not in parts:
            continue
        for name in names:
            made = make(name)
            # Read just before it is written, so that several organs can be made at once.
            known = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
            path.write_text(json.dumps(dict(sorted({**known, name: made}.items())), indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
