"""Simplified outlines of the places with national aerial photos, for the app to know whose photos to use where.

They hold all of the land, and the water right off the coast. Where a photo ends before its outline does,
the app fills the rest with what is below it: see packages/layers/src/patching.ts.
Name some countries to make only those anew.
"""
import json
import sys

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq
import shapely
from shapely.ops import unary_union

from common import DATA, ROOT

RELEASE = "2026-12-16.0"
COUNTRIES = ("NL", "LT", "US", "FR", "CH", "AT", "ES", "CZ", "JP", "BY")
# West, south, east, north: leaves out far islands, and Alaska, whose pictures may not be used freely.
WITHIN = {
    "NL": (3.0, 50.0, 8.0, 54.0),
    "US": (-125.5, 24.0, -66.0, 49.6),
    "FR": (-6.0, 41.0, 10.0, 51.5),
}
# In degrees. Outlines go this far out to sea, so that beaches and harbours are covered. Spain's go less far:
# where its photos end, it sends a satellite picture with pixels of 400 m, which cannot be told from a calm sea.
OUT_TO_SEA = 0.012
OUT_TO_SEA_OF = {"ES": 0.006}
# They may be off by this much, and always to the outside, so that no town is cut in half.
ROUGH = {"US": 0.01, "JP": 0.008, "ES": 0.002}
ROUGHLY = 0.004
SMALLEST = 0.0003


def fetch():
    path = DATA / "photo-countries.parquet"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        areas = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme=divisions/type=division_area/", filesystem=fs.S3FileSystem(anonymous=True, region="us-west-2"), format="parquet")
        country = (pc.field("subtype") == "country") & pc.field("country").isin([key for key in COUNTRIES if key != "BY"])
        bavaria = (pc.field("subtype") == "region") & (pc.field("region") == "DE-BY")
        pq.write_table(areas.to_table(columns=["country", "region", "is_land", "geometry"], filter=country | bavaria), path)
    return pq.read_table(path).to_pylist()


def outlines(rows, key):
    box = shapely.box(*WITHIN.get(key, (-180, -90, 180, 90)))
    # Coasts are drawn to the metre, which takes minutes to work with.
    parts = [(row["is_land"], shapely.simplify(shapely.make_valid(shapely.from_wkb(row["geometry"])), 0.0004).buffer(0)) for row in rows]
    land = unary_union([shape for is_land, shape in parts if is_land]).intersection(box)
    # With the waters off the coast, if there are any.
    whole = unary_union([shape for _, shape in parts]).intersection(box)
    rough = ROUGH.get(key, ROUGHLY)
    area = land.buffer(OUT_TO_SEA_OF.get(key, OUT_TO_SEA), quad_segs=2).intersection(whole).union(land).buffer(rough, quad_segs=1).simplify(rough)
    pieces = sorted((piece for piece in getattr(area, "geoms", [area]) if piece.area > SMALLEST), key=lambda piece: -piece.area)
    # Holes, such as Büsingen in Switzerland, are too small to matter: photos do not stop sharp at a border.
    rings = [[(round(x * 1000), round(y * 1000)) for x, y in piece.exterior.coords[:-1]] for piece in pieces]
    left_out = land.difference(unary_union([shapely.Polygon(ring).buffer(0) for ring in [[(x / 1000, y / 1000) for x, y in ring] for ring in rings]])).area / land.area
    print(f"{key}: {len(rings)} pieces, {sum(map(len, rings))} corners, {left_out:.4%} of the land left out", flush=True)
    return rings


def shortly(ring):
    """Thousandths of a degree east and north, each from the corner before, which is half as long to write down."""
    return [step for (x, y), (px, py) in zip(ring, [(0, 0), *ring]) for step in (x - px, y - py)]


def main():
    rows = fetch()
    out = ROOT / "apps/web/src/photoRegions.json"
    regions = json.loads(out.read_text(encoding="utf-8")) if len(sys.argv) > 1 else {}
    for key in sys.argv[1:] or COUNTRIES:
        mine = [row for row in rows if (row["region"] == "DE-BY" if key == "BY" else row["country"] == key)]
        regions[key] = [shortly(ring) for ring in outlines(mine, key)]
    out.write_text(json.dumps(regions, separators=(",", ":")) + "\n", encoding="utf-8")
    print(out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
