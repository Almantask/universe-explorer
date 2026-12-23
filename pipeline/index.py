"""Lists what the other steps produced, and where national aerial photos exist, for the app to read."""
import json

import duckdb
import numpy as np
from PIL import Image

from common import CITIES, DATA, PUBLIC, ROOT, download_all, from_map, to_map

RELEASE = "2026-12-16.0"


def names(folder, suffix):
    return sorted(path.name.removesuffix(suffix) for path in folder.glob(f"*{suffix}"))


def photo_regions():
    """Simplified outlines of the two countries, drawn slightly inside the real borders."""
    path = DATA / "countries.parquet"
    db = duckdb.connect()
    db.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region = 'us-west-2'; SET threads = 16")
    if not path.exists():
        db.execute(f"""
            COPY (
                SELECT country, is_land, class, ST_AsWKB(geometry) AS wkb
                FROM read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=divisions/type=division_area/*')
                WHERE subtype = 'country' AND country IN ('NL', 'LT')
            ) TO '{path.as_posix()}' (FORMAT parquet)
        """)
    regions = {}
    for country, shape in db.execute(f"""
        WITH land AS (
            SELECT country, UNNEST(ST_Dump(ST_SimplifyPreserveTopology(ST_Buffer(ST_GeomFromWKB(wkb), -0.012), 0.008))).geom AS shape
            FROM '{path.as_posix()}' WHERE is_land
        )
        SELECT country, ST_AsGeoJSON(shape) FROM land
        WHERE ST_Area(shape) > 0.01 AND ST_Y(ST_Centroid(shape)) > 45
    """).fetchall():
        outer = json.loads(shape)["coordinates"][0]
        regions.setdefault(country, []).append([[round(a, 3), round(b, 3)] for a, b in outer])
    return regions


# Gaps are looked for on an overview, where one picture covers 16 x 16 tiles of the level they are listed at.
OVERVIEW_LEVEL = 10
GAP_LEVEL = 14
PHOTOS = "https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg"


def inside(rings, longitude, latitude):
    found = False
    for ring in rings:
        for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
            if (ay > latitude) != (by > latitude) and longitude < (bx - ax) * (latitude - ay) / (by - ay) + ax:
                found = not found
    return found


def dutch_gaps(rings):
    """Tiles within the Netherlands where the photos are blank: large waters are left white."""
    corners = [to_map(longitude, latitude) for ring in rings for longitude, latitude in ring]
    cells = 2**OVERVIEW_LEVEL
    columns = range(int(min(u for u, _ in corners) * cells), int(max(u for u, _ in corners) * cells) + 1)
    rows = range(int(min(v for _, v in corners) * cells), int(max(v for _, v in corners) * cells) + 1)
    tiles = [(x, y) for y in rows for x in columns]
    paths = download_all([(PHOTOS.format(z=OVERVIEW_LEVEL, x=x, y=y), DATA / f"overview/{x}-{y}.jpeg") for x, y in tiles])
    share = 2 ** (GAP_LEVEL - OVERVIEW_LEVEL)
    gaps = []
    for (x, y), path in zip(tiles, paths):
        if path is None:
            continue
        blank = np.asarray(Image.open(path).convert("RGB")).min(axis=2) >= 250
        parts = blank.reshape(share, 256 // share, share, 256 // share).mean(axis=(1, 3))
        for j, i in zip(*np.nonzero(parts > 0.04)):
            column, row = x * share + int(i), y * share + int(j)
            if inside(rings, *from_map((column + 0.5) / 2**GAP_LEVEL, (row + 0.5) / 2**GAP_LEVEL)):
                gaps.append([column, row])
    return sorted(gaps)


def as_runs(gaps):
    """Shorter to write down: column, first row, how many rows."""
    runs = []
    for column, row in gaps:
        if runs and runs[-1][0] == column and runs[-1][1] + runs[-1][2] == row:
            runs[-1][2] += 1
        else:
            runs.append([column, row, 1])
    return runs


def main():
    cities = {
        key: {
            "name": city["name"],
            "home": city["home"],
            "buildings": names(PUBLIC / key / "buildings", ".bin"),
            "terrain": names(PUBLIC / key / "terrain", ".png"),
        }
        for key, city in CITIES.items()
    }
    regions = photo_regions()
    out = ROOT / "apps/web/src/cities.json"
    gaps = dutch_gaps(regions["NL"])
    out.write_text(json.dumps({"cities": cities, "photoRegions": regions, "photoGaps": {"level": GAP_LEVEL, "NL": as_runs(gaps)}}, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
    print(len(gaps), "tiles without Dutch photos")
    print({country: [len(ring) for ring in rings] for country, rings in regions.items()}, out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
