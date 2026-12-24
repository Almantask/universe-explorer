"""Vilnius, Birštonas and Plungė: outlines and heights from Overture Maps (ODbL, OpenStreetMap contributors and Microsoft).

Run it with the names of the places to build, or with none to build them all.
"""
import json
import math
import sys
import time

import duckdb
import numpy as np

from common import CITIES, DATA, PUBLIC
from pack import Building, write_files

RELEASE = "2026-12-16.0"
# A little more than each place, so that it can grow without another long download.
AREAS = {
    "vilnius": (25.02, 54.56, 25.49, 54.84),
    "birstonas": (23.95, 54.56, 24.12, 54.65),
    "plunge": (21.75, 55.87, 21.95, 55.96),
}
FLOOR = 3.2


def fetch(key, kind):
    """Overture is one worldwide dataset, so this takes a minute or two the first time."""
    out = DATA / f"overture-{RELEASE}-{key}-{kind}.parquet"
    if out.exists():
        return out
    DATA.mkdir(exist_ok=True)
    west, south, east, north = AREAS[key]
    columns = "id, height, min_height, num_floors, min_floor, roof_shape, names.primary AS name, ST_AsWKB(geometry) AS wkb"
    columns += ", building_id" if kind == "building_part" else ", has_parts, class, sources[1].dataset AS source"
    db = duckdb.connect()
    db.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial")
    db.execute("SET s3_region = 'us-west-2'; SET enable_progress_bar = false; SET preserve_insertion_order = false; SET threads = 16")
    started = time.time()
    db.execute(f"""
        COPY (
            SELECT {columns}
            FROM read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=buildings/type={kind}/*')
            WHERE bbox.xmin > {west} AND bbox.xmax < {east} AND bbox.ymin > {south} AND bbox.ymax < {north}
        ) TO '{out.with_suffix(".part").as_posix()}' (FORMAT parquet)
    """)
    out.with_suffix(".part").rename(out)
    print(f"{out.name} in {time.time() - started:.0f} s", flush=True)
    return out


def rows(key, kind, columns):
    west, south, east, north = CITIES[key]["bounds"]
    db = duckdb.connect()
    db.execute("INSTALL spatial; LOAD spatial")
    return db.execute(f"""
        WITH shapes AS (SELECT *, ST_GeomFromWKB(wkb) AS shape FROM '{fetch(key, kind).as_posix()}'),
        near AS (
            SELECT * FROM shapes
            WHERE ST_X(ST_Centroid(shape)) BETWEEN {west} AND {east} AND ST_Y(ST_Centroid(shape)) BETWEEN {south} AND {north}
        ),
        single AS (SELECT * EXCLUDE shape, UNNEST(ST_Dump(shape)).geom AS shape FROM near)
        SELECT {columns}, ST_X(ST_Centroid(shape)), ST_Y(ST_Centroid(shape)),
            ST_Area(ST_Transform(shape, 'EPSG:4326', 'EPSG:3346', always_xy := true)), ST_AsGeoJSON(shape)
        FROM single WHERE ST_GeometryType(shape) = 'POLYGON'
    """).fetchall()


def turn(ring):
    """Twice the signed area: positive if the ring runs anticlockwise."""
    return sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]))


def build(key):
    whole = rows(key, "building", "id, height, NULL, num_floors, name, has_parts")
    parts = rows(key, "building_part", "building_id, height, min_height, num_floors, name, false")
    with_parts = {row[0] for row in parts}
    everything = [row for row in whole if not (row[5] and row[0] in with_parts)] + parts
    everything = [row for row in everything if row[8] > 12]

    east = 111300 * math.cos(math.radians(CITIES[key]["home"]["latitude"]))
    places = np.array([[row[6] * east, row[7] * 111300] for row in everything])
    areas = np.array([row[8] for row in everything])
    known = np.array([row[1] or (row[3] or 0) * FLOOR for row in everything], dtype=float)
    measured = known > 0

    # Fill gaps from the nearest buildings of similar size, or failing that from size alone.
    cells = {}
    for i in np.flatnonzero(measured):
        cells.setdefault(tuple((places[i] // 150).astype(int)), []).append(i)
    heights = known.copy()
    for i in np.flatnonzero(~measured):
        cx, cy = (places[i] // 150).astype(int)
        near = np.array([j for dx in (-1, 0, 1) for dy in (-1, 0, 1) for j in cells.get((cx + dx, cy + dy), [])], dtype=int)
        near = near[(areas[near] > areas[i] / 2) & (areas[near] < areas[i] * 2)] if len(near) else near
        heights[i] = np.median(known[near]) if len(near) >= 3 else (3.2 if areas[i] < 60 else 6.5 if areas[i] < 300 else 9.6)

    buildings = []
    for row, height in zip(everything, heights):
        rings = [ring[:-1] for ring in json.loads(row[9])["coordinates"]]
        # Outside anticlockwise, holes clockwise, so that every wall faces outwards.
        rings = [ring if (turn(ring) > 0) == (n == 0) else ring[::-1] for n, ring in enumerate(rings)]
        corners, face = [], []
        for ring in rings:
            face.append(list(range(len(corners), len(corners) + len(ring))))
            corners += [(lon, lat, height) for lon, lat in ring]
        buildings.append(Building(corners, [face], rings, name=row[4] or "", estimated=not row[1]))
    print(f"{CITIES[key]['name']}: {len(buildings)} buildings, {np.mean([not one.estimated for one in buildings]):.0%} with a measured height", flush=True)

    files = write_files(buildings, PUBLIC / key / "buildings")
    size = sum((PUBLIC / key / f"buildings/{name}.bin").stat().st_size for name in files)
    print(f"{len(files)} files, {size / 1e6:.1f} MB", flush=True)


def main():
    for key in sys.argv[1:] or AREAS:
        build(key)


if __name__ == "__main__":
    main()
