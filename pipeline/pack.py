"""Packs buildings into files the browser can use directly.

One file covers a level 14 map tile and holds up to 16 blocks, one per level 16
tile, about 350 m across. Within a block, places are 16-bit numbers relative to
the tile, precise to about 1 cm.
"""
import gzip
import json
import struct
from dataclasses import dataclass

import mapbox_earcut
import numpy as np

from common import BLOCK_LEVEL, FILE_LEVEL, to_map

MAGIC = 0x31444C42  # "BLD1"
OWNED, ESTIMATED = 1, 2


@dataclass
class Building:
    # Corners as (longitude, latitude, metres above the ground at the building).
    corners: list
    # Roof faces: lists of rings of corner numbers. The first ring is the outside, anticlockwise from above.
    roof: list
    # Outline on the ground: rings of (longitude, latitude).
    outline: list
    year: int = 0
    name: str = ""
    # The height is a guess from nearby buildings.
    estimated: bool = False


def triangles_of(building):
    """Split each roof face into triangles, seen from above."""
    out = []
    corners = np.array([to_map(lon, lat) for lon, lat, _ in building.corners])
    if len(corners) == 0:
        return out
    flat = (corners - corners[0]) * 2**26
    for rings in building.roof:
        numbers = [n for ring in rings for n in ring]
        ends = np.cumsum([len(ring) for ring in rings]).astype(np.uint32)
        cut = mapbox_earcut.triangulate_float64(flat[numbers], ends)
        for a, b, c in cut.reshape(-1, 3).tolist():
            a, b, c = numbers[a], numbers[b], numbers[c]
            (ax, ay), (bx, by), (cx, cy) = flat[a], flat[b], flat[c]
            area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
            if area:
                # The map's y points south, so anticlockwise on the ground is negative here.
                out.append((a, b, c) if area < 0 else (a, c, b))
    return out


def wall_tops(building):
    """Roof edges with no other roof face against them: every wall starts at one of these."""
    edges = set()
    for rings in building.roof:
        for ring in rings:
            edges.update((a, b) for a, b in zip(ring, ring[1:] + ring[:1]) if a != b)
    return [(a, b) for a, b in edges if (b, a) not in edges]


def write_files(buildings, folder):
    """Returns the files written, as "x-y"."""
    blocks = {}
    n = 2**BLOCK_LEVEL
    for building in buildings:
        places = np.array([to_map(lon, lat) for ring in building.outline for lon, lat in ring]) * n
        home = tuple(np.floor((places.min(0) + places.max(0)) / 2).astype(int))
        prepared = (building, triangles_of(building), wall_tops(building))
        (x0, y0), (x1, y1) = np.floor(places.min(0)).astype(int), np.floor(places.max(0)).astype(int)
        # Neighbouring tiles get a copy, so that each tile can lay its own photo over its part of the roof.
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                if abs(x - home[0]) <= 1 and abs(y - home[1]) <= 1:
                    blocks.setdefault((x, y), []).append((prepared, (x, y) == home))

    files = {}
    shift = BLOCK_LEVEL - FILE_LEVEL
    for (x, y), members in blocks.items():
        files.setdefault((x >> shift, y >> shift), []).append(((x, y), encode(x, y, members)))
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.bin"):
        old.unlink()
    for (x, y), parts in files.items():
        body = struct.pack("<II", MAGIC, len(parts))
        at = 8 + 12 * len(parts)
        for (bx, by), block in parts:
            body += struct.pack("<III", bx, by, at)
            at += len(block)
        body += b"".join(block for _, block in parts)
        (folder / f"{x}-{y}.bin").write_bytes(gzip.compress(body, 9, mtime=0))
    return sorted(f"{x}-{y}" for x, y in files)


def encode(tile_x, tile_y, members):
    n = 2**BLOCK_LEVEL

    def place(longitude, latitude):
        u, v = to_map(longitude, latitude)
        # From half a tile before the start to half a tile past the end.
        return [min(32767, max(-32768, round((c - 0.5) * 32768))) for c in (u * n - tile_x, v * n - tile_y)]

    corners, heights, triangles, edges, outline, ring_ends = [], [], [], [], [], []
    ends, years, flags, names = [], [], [], {}
    for i, ((building, cut, tops), owned) in enumerate(members):
        base = len(corners)
        corners += [place(lon, lat) for lon, lat, _ in building.corners]
        heights += [min(65535, max(0, round(h * 20) * 5)) for _, _, h in building.corners]
        triangles += [(a + base, b + base, c + base) for a, b, c in cut]
        if owned:
            edges += [(a + base, b + base) for a, b in tops]
            for ring in building.outline:
                outline += [place(lon, lat) for lon, lat in ring]
                ring_ends.append(len(outline))
            if building.name:
                names[i] = building.name
        ends.append((len(corners), len(triangles), len(edges), len(ring_ends)))
        years.append(building.year)
        flags.append(OWNED * owned + ESTIMATED * building.estimated)
    assert len(corners) < 65536, "too many corners in one block"

    text = json.dumps({str(k): v for k, v in names.items()}, ensure_ascii=False, separators=(",", ":")).encode()
    head = struct.pack("<7I", len(members), len(corners), len(triangles), len(edges), len(outline), len(ring_ends), len(text))
    body = (
        np.array(ends, "<u4").tobytes()
        + np.array(ring_ends, "<u4").tobytes()
        + np.array(corners, "<i2").tobytes()
        + np.array(heights, "<u2").tobytes()
        + np.array(triangles, "<u2").tobytes()
        + np.array(edges, "<u2").tobytes()
        + np.array(outline, "<i2").tobytes()
        + np.array(years, "<u2").tobytes()
        + np.array(flags, "u1").tobytes()
        + text
    )
    whole = head + body
    return whole + b"\0" * (-len(whole) % 4)
