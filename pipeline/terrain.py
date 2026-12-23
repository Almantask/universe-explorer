"""Bare-ground heights for Amsterdam, from the Dutch national height model AHN (CC0).

The worldwide terrain counts rooftops and trees as ground, which lifts central
Amsterdam by several metres. These tiles replace it there and blend into it
around the edge. Heights are above NAP, the Dutch sea level.
"""
import math

import numpy as np
from PIL import Image
from pyproj import Transformer

from common import CITIES, DATA, PUBLIC, download, from_map, tiles_over, to_map

SIZE = 256
LEVELS = range(10, 14)
CELL = 8.0
# Width of the blend into the worldwide terrain.
BLEND = 700.0


def worldwide(z, x, y):
    path = download(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png", DATA / f"terrarium/{z}-{x}-{y}.png")
    rgb = np.asarray(Image.open(path).convert("RGB"), dtype=float)
    return np.maximum(rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768, 0)


def ground(west, south, east, north):
    """Heights over a rectangle in Dutch coordinates, row 0 in the north, with gaps filled in."""
    step = 1000
    rows = []
    for top in range(north, south, -step):
        row = []
        for left in range(west, east, step):
            url = (
                "https://service.pdok.nl/rws/ahn/wcs/v1_0?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=dtm_05m&FORMAT=image/tiff"
                f"&SUBSET=x({left},{left + step})&SUBSET=y({top - step},{top})&SCALESIZE=x({int(step / CELL)}),y({int(step / CELL)})"
            )
            row.append(np.asarray(Image.open(download(url, DATA / f"ahn/{left}-{top}.tif")), dtype=float))
        rows.append(np.hstack(row))
    return fill(np.vstack(rows))


def fill(heights):
    """Buildings and water have no ground height: take it from the surroundings, nearest first."""
    known = np.abs(heights) < 400
    layers = [(np.where(known, heights, 0.0), known.astype(float))]
    while min(layers[-1][0].shape) > 1:
        total, weight = (np.pad(a, [(0, a.shape[0] % 2), (0, a.shape[1] % 2)]) for a in layers[-1])
        halve = lambda a: a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]
        layers.append((halve(total), halve(weight)))
    total, weight = layers.pop()
    result = total / np.maximum(weight, 1e-9)
    while layers:
        total, weight = layers.pop()
        result = np.repeat(np.repeat(result, 2, 0), 2, 1)[: total.shape[0], : total.shape[1]]
        result = np.where(weight > 0, total / np.maximum(weight, 1e-9), result)
    return result


def main():
    bounds = CITIES["amsterdam"]["bounds"]
    to_dutch = Transformer.from_crs(4326, 28992, always_xy=True)
    tiles = tiles_over(bounds, LEVELS[-1])
    n = 2 ** LEVELS[-1]
    (x0, y0), (x1, y1) = np.min(tiles, 0), np.max(tiles, 0) + 1
    corners = [to_dutch.transform(*from_map(x / n, y / n)) for x in (x0, x1) for y in (y0, y1)]
    west, south = (math.floor(min(c[i] for c in corners) / 1000) * 1000 for i in (0, 1))
    east, north = (math.ceil(max(c[i] for c in corners) / 1000) * 1000 for i in (0, 1))
    heights = ground(west, south, east, north)
    print(f"{heights.shape} cells, {np.percentile(heights, [1, 50, 99]).round(1)} m", flush=True)

    folder = PUBLIC / "amsterdam/terrain"
    folder.mkdir(parents=True, exist_ok=True)
    names = []
    for z in LEVELS:
        for x, y in tiles_over(bounds, z):
            m = 2**z
            lon = np.array([from_map((x + (i + 0.5) / SIZE) / m, 0.5)[0] for i in range(SIZE)])
            lat = np.array([from_map(0.5, (y + (j + 0.5) / SIZE) / m)[1] for j in range(SIZE)])
            px, py = to_dutch.transform(*np.meshgrid(lon, lat))
            # Average over the area of one sample, so coarse levels do not pick out single cells.
            spread = max(1, round((x1 - x0) / n * 40075017 * math.cos(math.radians(52.37)) / (x1 - x0) * n / m / SIZE / CELL))
            kernel = np.ones(spread) / spread
            smooth = np.apply_along_axis(lambda a: np.convolve(np.pad(a, spread, mode="edge"), kernel, "same")[spread:-spread], 0, heights)
            smooth = np.apply_along_axis(lambda a: np.convolve(np.pad(a, spread, mode="edge"), kernel, "same")[spread:-spread], 1, smooth)
            col, row = (px - west) / CELL - 0.5, (north - py) / CELL - 0.5
            c = np.clip(np.floor(col).astype(int), 0, heights.shape[1] - 2)
            r = np.clip(np.floor(row).astype(int), 0, heights.shape[0] - 2)
            fc, fr = np.clip(col - c, 0, 1), np.clip(row - r, 0, 1)
            local = (smooth[r, c] * (1 - fc) + smooth[r, c + 1] * fc) * (1 - fr) + (smooth[r + 1, c] * (1 - fc) + smooth[r + 1, c + 1] * fc) * fr
            # Distance inside the block of finest tiles, in metres.
            u, v = np.meshgrid((x + (np.arange(SIZE) + 0.5) / SIZE) / m * n, (y + (np.arange(SIZE) + 0.5) / SIZE) / m * n)
            metres = 40075017 / n * math.cos(math.radians(52.37))
            inside = np.minimum.reduce([u - x0, x1 - u, v - y0, y1 - v]) * metres
            share = np.clip(inside / BLEND, 0, 1)
            share = share * share * (3 - 2 * share)
            final = local * share + worldwide(z, x, y) * (1 - share)
            code = np.round((final + 32768) * 256).astype(int)
            rgb = np.dstack([code >> 16, (code >> 8) & 255, code & 255]).astype(np.uint8)
            Image.fromarray(rgb).save(folder / f"{z}-{x}-{y}.png", optimize=True)
            names.append(f"{z}/{x}/{y}")
    size = sum((folder / f"{name.replace('/', '-')}.png").stat().st_size for name in names)
    print(f"{len(names)} tiles, {size / 1e6:.1f} MB", flush=True)
    return names


if __name__ == "__main__":
    main()
