"""Turns the measured heights of the Moon and Mars into small files for the app.

A sheet has 513 x 513 heights. Level 0 is the whole globe in two sheets, level 3
is 8 times finer, and level 6 is 64 times finer, but only around a few places.
All of them use the grid of packages/layers/src/globe.ts.
"""
import gzip
import json
import shutil
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from scipy.ndimage import gaussian_filter1d, map_coordinates

from common import DATA, ROOT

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


def fine_sheets(places):
    """The four level 6 sheets around each place."""
    size = 180 / 2**6
    found = set()
    for longitude, latitude in places.values():
        x, y = (longitude + 180) / size, (90 - latitude) / size
        for i in (round(x) - 1, round(x)):
            for j in (round(y) - 1, round(y)):
                found.add((i % 128, j))
    return sorted(found)


def main():
    for key in sys.argv[1:] or BODIES:
        body = BODIES[key]
        started = time.time()
        folder = PUBLIC / key
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)
        whole = WholeMap(body)
        lowest, highest, total = 0.0, 0.0, 0
        sheets = {}
        coarser = {}

        def write(level, column, row, heights):
            nonlocal lowest, highest, total
            data = pack(heights, body["unit"])
            (folder / f"{level}-{column}-{row}.bin").write_bytes(data)
            sheets.setdefault(level, []).append(f"{column}-{row}")
            lowest, highest, total = min(lowest, heights.min()), max(highest, heights.max()), total + len(data)

        for level in (0, 3):
            for row in range(2**level):
                for column in range(2 ** (level + 1)):
                    heights = whole.sample(*sheet_axes(level, column, row))
                    # All samples on a pole are the same place.
                    for edge, at_pole in ((0, row == 0), (-1, row == 2**level - 1)):
                        if at_pole:
                            heights[edge] = heights[edge].mean()
                    if level == 3:
                        coarser[column, row] = heights
                    write(level, column, row, heights)
            print(f"{key} level {level}: {len(sheets[level])} sheets, {total / 1e6:.1f} MB, {time.time() - started:.0f} s", flush=True)

        fine = FineMap(body["fine"])
        chosen = fine_sheets(body["places"])
        for column, row in chosen:
            heights = fine.sample(*sheet_axes(6, column, row))
            # What the level 3 sheet has there, to which it has to fade at edges without a fine neighbour.
            share = np.arange(STEPS + 1) / 8
            yy, xx = np.meshgrid((row % 8) * STEPS / 8 + share, (column % 8) * STEPS / 8 + share, indexing="ij")
            base = map_coordinates(coarser[column // 8, row // 8], [yy, xx], order=1)
            fade = np.ones_like(heights)
            ramp = np.clip(np.arange(STEPS + 1) / 48, 0, 1)
            ramp = ramp * ramp * (3 - 2 * ramp)
            for (i, j), weight in {(-1, 0): ramp[None, :], (1, 0): ramp[None, ::-1], (0, -1): ramp[:, None], (0, 1): ramp[::-1, None]}.items():
                if ((column + i) % 128, row + j) not in chosen:
                    fade = np.minimum(fade, weight)
            gap = float(np.abs(heights - base).mean())
            write(6, column, row, base + (heights - base) * fade)
            print(f"{key} 6-{column}-{row}: {gap:.0f} m from the coarser sheet on average", flush=True)

        index = {"unit": body["unit"], "lowest": round(float(lowest)), "highest": round(float(highest)), "sheets": sheets}
        (folder / "index.json").write_text(json.dumps(index, separators=(",", ":")) + "\n")
        print(f"{key}: {lowest:.0f} to {highest:.0f} m, {sum(map(len, sheets.values()))} sheets, {total / 1e6:.1f} MB in {time.time() - started:.0f} s", flush=True)


if __name__ == "__main__":
    main()
