"""Turns the measured heights of other worlds into small files for the app.

A sheet has 513 x 513 heights. Level 0 is the whole globe in two sheets, and every level is
twice as fine as the one before. Each world has a few of them; the finest only around a few places.
All of them use the grid of packages/layers/src/globe.ts.
"""
import gzip
import json
import shutil
import sys
import time
import urllib.request
import zipfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates

from common import DATA, ROOT
from geotiff import open_map
from worlds import fetch

SOURCES = DATA / "relief"
PUBLIC = ROOT / "apps/web/public/relief"
STEPS = 512
MOSAICS = "https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/"

BODIES = {
    # Global map: samples per degree, metres per unit. Finer map: the same, with its size and where its first row of pixels starts.
    "moon": {
        "file": "LDEM_64.IMG", "type": "<i2", "per_degree": 64, "scale": 0.5, "unit": 2,
        "fine": {"url": MOSAICS + "Lunar_LRO_LOLA_Global_LDEM_118m_Mar2014.tif", "scale": 0.5},
        # Longitude and latitude in degrees.
        "places": {
            "Sea of Tranquillity": (23.47, 0.67), "Hadley Rille": (3.63, 26.13), "Taurus-Littrow": (30.77, 20.19), "Tycho": (-11.36, -43.31),
            "Copernicus": (-20.08, 9.62), "Aristarchus": (-47.49, 23.73), "Alpine Valley": (3.2, 48.5),
        },
    },
    "mars": {
        "file": "megt90n000fb.img", "type": ">i2", "per_degree": 32, "scale": 1, "unit": 2,
        "fine": {"url": MOSAICS + "Mars/HRSC_MOLA_Blend/Mars_HRSC_MOLA_BlendDEM_Global_200mp_v2.tif", "scale": 1},
        "places": {
            "Olympus Mons": (-133.8, 18.65), "Valles Marineris": (-70.0, -10.5), "Gale": (137.8, -5.4), "Jezero": (77.6, 18.4), "Noctis Labyrinthus": (-99.0, -7.0),
        },
    },
    # For these: the file, the longitude in its middle, metres per unit, and what to take off to get metres above the mean radius.
    "mercury": {
        "map": ("Mercury_Messenger_USGS_DEM_Global_665m_v2.tif", 180, 0.5, 0), "unit": 4, "levels": (0, 2, 4),
        "places": {"Caloris": (162.7, 17.0), "Rachmaninoff": (57.4, 27.6), "Rembrandt": (87.9, -33.0)},
    },
    # As fine as Magellan's radar measured it.
    "venus": {"map": ("Venus_Magellan_Topography_Global_4641m_v02.tif", 0, 1, 800), "unit": 10, "levels": (0, 3)},
    "phobos": {"map": ("Phobos_ME_HRSC_DEM_Global_2ppd.tif", 0, 1, -20), "unit": 1, "levels": (0,)},
    "ceres": {
        "map": ("Ceres_Dawn_FC_HAMO_DTM_DLR_Global_60ppd_Oct2016.tif", 180, 1, 0), "unit": 4, "levels": (0, 2, 4),
        "places": {"Occator": (-120.6, 19.8), "Ahuna Mons": (-43.8, -10.3)},
    },
    "vesta": {
        "map": ("Vesta_Dawn_HAMO_DTM_DLR_Global_48ppd.tif", 0, 1, 262_700), "unit": 4, "levels": (0, 2, 4),
        "places": {"Marcia": (-170.0, 9.5), "Rheasilvia": (-58.6, -71.9)},
    },
    "pluto": {
        "map": ("Pluto_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif", 180, 1, 0), "unit": 10, "levels": (0, 2, 4),
        "places": {"Tenzing Montes": (176.9, -16.0), "Wright Mons": (173.3, -21.4)},
    },
    "charon": {"map": ("Charon_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif", 0, 1, 0), "unit": 10, "levels": (0, 2)},
    "bennu": {"map": ("bennu-shape.npy", 180, 1, 245.0), "unit": 0.01, "levels": (0, 2)},
}


def sheet_axes(level, column, row):
    """Longitudes and latitudes of a sheet's samples, in degrees."""
    size = 180 / 2**level
    steps = np.arange(STEPS + 1) / STEPS
    return -180 + (column + steps) * size, 90 - (row + steps) * size


class WholeMap:
    """A map of the whole body with pixels centred between lines of longitude, starting at 0 east and 90 north."""

    def __init__(self, body):
        n = body["per_degree"]
        self.n, self.scale = n, body["scale"]
        self.data = np.memmap(SOURCES / body["file"], dtype=body["type"], mode="r", shape=(180 * n, 360 * n))

    def sample(self, longitudes, latitudes):
        n = self.n
        step = abs(latitudes[1] - latitudes[0])
        # Smooth first where samples are further apart than pixels, or small craters would flicker in and out.
        blur = max(0.0, 0.45 * step * n)
        margin = int(4 * blur) + 3
        rows = (90 - latitudes) * n - 0.5
        first, last = max(0, int(rows.min()) - margin), min(180 * n, int(rows.max()) + margin + 2)
        columns = np.mod(longitudes, 360) * n - 0.5
        west = (longitudes[0] % 360) * n - 0.5
        start = int(np.floor(west)) - margin
        count = int(np.ceil((longitudes[-1] - longitudes[0]) * n)) + 2 * margin + 2
        window = np.asarray(self.data[first:last][:, np.arange(start, start + count) % (360 * n)], dtype=np.float32) * self.scale
        if blur > 0.3:
            window = gaussian_filter1d(gaussian_filter1d(window, blur, axis=0, mode="nearest"), blur, axis=1, mode="nearest")
        x = west - start + (longitudes - longitudes[0]) * n
        yy, xx = np.meshgrid(np.clip(rows - first, 0, last - first - 1), x, indexing="ij")
        return map_coordinates(window, [yy, xx], order=1, mode="nearest")


class WorldMap:
    """The heights of a whole world from a picture file, with the gaps filled in."""

    def __init__(self, body):
        name, middle, scale, off = body["map"]
        data = bennu() if name == "bennu-shape.npy" else np.asarray(open_map(fetch(name))[0], np.float32)
        missing = data <= -32_000
        self.data = data * scale - off
        self.width, self.height, self.middle = data.shape[1], data.shape[0], middle
        if missing.any():
            self.data[missing] = 0
            self.data = close_gaps(self.data, missing)

    def sample(self, longitudes, latitudes):
        across, down = self.width / 360, self.height / 180
        rows = (90 - latitudes) * down - 0.5
        columns = (longitudes - self.middle + 180) * across - 0.5
        step = abs(latitudes[1] - latitudes[0])
        blur = max(0.0, 0.45 * step * down)
        margin = int(4 * blur) + 3
        first, last = max(0, int(rows.min()) - margin), min(self.height, int(rows.max()) + margin + 2)
        start, count = int(np.floor(columns[0])) - margin, int(np.ceil(columns[-1] - columns[0])) + 2 * margin + 2
        window = self.data[first:last][:, np.arange(start, start + count) % self.width]
        if blur > 0.3:
            window = gaussian_filter1d(gaussian_filter1d(window, blur, axis=0, mode="nearest"), blur, axis=1, mode="nearest")
        yy, xx = np.meshgrid(np.clip(rows - first, 0, last - first - 1), columns - start, indexing="ij")
        return map_coordinates(window, [yy, xx], order=1, mode="nearest")


def bennu():
    """How far the ground is from the middle, in metres, from three maps of where every pixel lies in space."""
    path = SOURCES / "bennu-shape.npy"
    if not path.exists():
        archive = zipfile.ZipFile(fetch("Bennu_global_FB34_FB56_ShapeV28_BodyFixedXYZ.zip"))
        square = 0
        for name in sorted(name for name in archive.namelist() if name.endswith(".tif")):
            here = SOURCES / name
            if not here.exists():
                SOURCES.mkdir(parents=True, exist_ok=True)
                archive.extract(name, SOURCES)
            # In kilometres, and about 10 times finer than is needed.
            part = np.asarray(open_map(here)[0][::4, ::4], np.float64)
            square = square + np.where(np.abs(part) < 1, part, np.nan) ** 2
            here.unlink()
        np.save(path, np.nan_to_num(np.sqrt(square) * 1000, nan=-1e6).astype(np.float32))
    return np.load(path)


def close_gaps(heights, missing):
    """Lets the ground run on smoothly where nothing was measured, level with the average further away."""
    height, width = heights.shape
    small = (1024, 512)
    known = np.asarray(Image.fromarray((~missing).astype(np.float32)).resize(small, Image.BOX))
    values = np.asarray(Image.fromarray(heights).resize(small, Image.BOX))
    total, weight = np.zeros_like(known), np.full_like(known, 1e-3)
    for blur, trust in ((2, 1), (6, 0.1), (18, 0.02)):
        total += trust * gaussian_filter(values, blur, mode=("nearest", "wrap"))
        weight += trust * gaussian_filter(known, blur, mode=("nearest", "wrap"))
    smooth = np.asarray(Image.fromarray(total / weight).resize((width, height), Image.BICUBIC))
    # Without a step along the edge.
    away = distance_transform_edt(~missing[:: height // 512, :: width // 1024])
    share = np.asarray(Image.fromarray(np.clip(away / 5, 0, 1).astype(np.float32)).resize((width, height), Image.BICUBIC))
    share = np.where(missing, 0, share)
    return smooth + (heights - smooth) * share


class FineMap:
    """A large picture file on the web, of which only the parts that are needed are read. One row of pixels per strip, not compressed."""

    def __init__(self, about):
        import struct

        self.url, self.scale = about["url"], about["scale"]
        head = self.read(0, 16)
        order = "<" if head[:2] == b"II" else ">"
        big = struct.unpack(order + "H", head[2:4])[0] == 43
        at = struct.unpack(order + ("Q" if big else "I"), head[8:16] if big else head[4:8])[0]
        raw = self.read(at, 4096)
        count = struct.unpack(order + ("Q" if big else "H"), raw[: 8 if big else 2])[0]
        start, size = (8, 20) if big else (2, 12)
        kinds = {1: "B", 2: "c", 3: "H", 4: "I", 12: "d", 16: "Q"}
        tags = {}
        for i in range(count):
            entry = raw[start + i * size : start + (i + 1) * size]
            tag, kind, number = struct.unpack(order + ("HHQ" if big else "HHI"), entry[: 12 if big else 8])
            if tag not in (256, 257, 258, 259, 273, 278, 339, 33550, 33922) or kind not in kinds:
                continue
            length = struct.calcsize(order + kinds[kind]) * number
            value = entry[12 if big else 8 :]
            if length > len(value):
                value = self.read(struct.unpack(order + ("Q" if big else "I"), value)[0], length)
            tags[tag] = np.frombuffer(value[:length], dtype=np.dtype(kinds[kind]).newbyteorder(order))
        assert tags[259][0] == 1 and tags[258][0] == 16 and tags[278][0] == 1, tags
        self.width, self.height, self.strips = int(tags[256][0]), int(tags[257][0]), tags[273]
        self.type = np.dtype("i2").newbyteorder(order)
        # Pixels cover the whole globe, from 180 west and 90 north.
        self.n = self.width / 360
        assert abs(self.height / 180 - self.n) < 0.01, (self.width, self.height)

    def read(self, start, length):
        request = urllib.request.Request(self.url, headers={"Range": f"bytes={start}-{start + length - 1}"})
        for attempt in range(5):
            try:
                with urllib.request.urlopen(request, timeout=30) as response:
                    return response.read()
            except OSError:
                time.sleep(1 + attempt)
        raise RuntimeError(f"Could not read {self.url}")

    def sample(self, longitudes, latitudes):
        rows, columns = (90 - latitudes) * self.n - 0.5, (longitudes + 180) * self.n - 0.5
        first, last = max(0, int(rows.min()) - 3), min(self.height, int(rows.max()) + 5)
        left, right = max(0, int(columns.min()) - 3), min(self.width, int(columns.max()) + 5)
        with ThreadPoolExecutor(24) as pool:
            parts = pool.map(lambda r: self.read(int(self.strips[r]) + left * 2, (right - left) * 2), range(first, last))
            window = np.stack([np.frombuffer(part, dtype=self.type) for part in parts]).astype(np.float32) * self.scale
        blur = 0.45 * abs(latitudes[1] - latitudes[0]) * self.n
        if blur > 0.3:
            window = gaussian_filter1d(gaussian_filter1d(window, blur, axis=0, mode="nearest"), blur, axis=1, mode="nearest")
        yy, xx = np.meshgrid(rows - first, columns - left, indexing="ij")
        return map_coordinates(window, [yy, xx], order=1, mode="nearest")


def pack(heights, unit):
    """Differences from what the neighbours suggest, low bytes before high bytes: that zips to about half the size."""
    whole = np.round(heights / unit).astype(np.int16)
    padded = np.zeros((whole.shape[0] + 1, whole.shape[1] + 1), np.int32)
    padded[1:, 1:] = whole
    rest = (padded[1:, 1:] - padded[1:, :-1] - padded[:-1, 1:] + padded[:-1, :-1]).astype(np.int16).astype("<u2")
    # The very first row and column go by one neighbour only, which the zeros around the sheet already see to.
    return gzip.compress(rest.ravel().astype("u1").tobytes() + (rest.ravel() >> 8).astype("u1").tobytes(), 9, mtime=0)


def fine_sheets(places, level):
    """The four sheets of the finest level around each place."""
    size = 180 / 2**level
    found = set()
    for longitude, latitude in places.values():
        x, y = (longitude + 180) / size, (90 - latitude) / size
        for i in (round(x) - 1, round(x)):
            for j in (round(y) - 1, round(y)):
                found.add((i % 2 ** (level + 1), j))
    return sorted(found)


def make(key):
    body = BODIES[key]
    started = time.time()
    folder = PUBLIC / key
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    whole = WorldMap(body) if "map" in body else WholeMap(body)
    levels = body.get("levels", (0, 3, 6))
    spread = levels[:2] if "places" in body else levels
    lowest, highest, total = 0.0, 0.0, 0
    sheets = {}
    coarser = {}

    def write(level, column, row, heights):
        nonlocal lowest, highest, total
        data = pack(heights, body["unit"])
        (folder / f"{level}-{column}-{row}.bin").write_bytes(data)
        sheets.setdefault(level, []).append(f"{column}-{row}")
        lowest, highest, total = min(lowest, heights.min()), max(highest, heights.max()), total + len(data)

    for level in spread:
        for row in range(2**level):
            for column in range(2 ** (level + 1)):
                heights = whole.sample(*sheet_axes(level, column, row))
                # All samples on a pole are the same place.
                for edge, at_pole in ((0, row == 0), (-1, row == 2**level - 1)):
                    if at_pole:
                        heights[edge] = heights[edge].mean()
                if level == spread[-1]:
                    coarser[column, row] = heights
                write(level, column, row, heights)
        print(f"{key} level {level}: {len(sheets[level])} sheets, {total / 1e6:.1f} MB, {time.time() - started:.0f} s", flush=True)

    fine = FineMap(body["fine"]) if "fine" in body else whole
    finest = levels[-1]
    chosen = fine_sheets(body.get("places", {}), finest)
    times = 2 ** (finest - spread[-1])
    for column, row in chosen:
        heights = fine.sample(*sheet_axes(finest, column, row))
        # What the coarser sheet has there, to which it has to fade at edges without a fine neighbour.
        share = np.arange(STEPS + 1) / times
        yy, xx = np.meshgrid((row % times) * STEPS / times + share, (column % times) * STEPS / times + share, indexing="ij")
        base = map_coordinates(coarser[column // times, row // times], [yy, xx], order=1)
        fade = np.ones_like(heights)
        ramp = np.clip(np.arange(STEPS + 1) / 48, 0, 1)
        ramp = ramp * ramp * (3 - 2 * ramp)
        for (i, j), weight in {(-1, 0): ramp[None, :], (1, 0): ramp[None, ::-1], (0, -1): ramp[:, None], (0, 1): ramp[::-1, None]}.items():
            if ((column + i) % 2 ** (finest + 1), row + j) not in chosen:
                fade = np.minimum(fade, weight)
        gap = float(np.abs(heights - base).mean())
        write(finest, column, row, base + (heights - base) * fade)
        print(f"{key} {finest}-{column}-{row}: {gap:.0f} m from the coarser sheet on average", flush=True)

    index = {"unit": body["unit"], "lowest": int(np.floor(lowest)), "highest": int(np.ceil(highest)), "sheets": sheets}
    (folder / "index.json").write_text(json.dumps(index, separators=(",", ":")) + "\n")
    print(f"{key}: {lowest:.0f} to {highest:.0f} m, {sum(map(len, sheets.values()))} sheets, {total / 1e6:.1f} MB in {time.time() - started:.0f} s", flush=True)


def main():
    with ProcessPoolExecutor(3) as pool:
        list(pool.map(make, sys.argv[1:] or BODIES))


if __name__ == "__main__":
    main()
