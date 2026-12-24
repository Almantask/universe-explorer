"""Simplified outlines of the places with national aerial photos, for the app to know whose photos to use where.

The Netherlands and Lithuania are done in index.py, which also looks for gaps in the Dutch photos.
"""
import json

import duckdb

from common import DATA, ROOT

RELEASE = "2026-12-16.0"
COUNTRIES = ("US", "FR", "CH", "AT", "ES", "CZ", "JP")
# West, south, east, north: leaves out far islands, and Alaska, whose pictures may not be used freely.
WITHIN = {
    "US": (-125.5, 24.0, -66.0, 49.6),
    "FR": (-6.0, 41.0, 10.0, 51.5),
}
# In degrees. Outlines stay this far inside land borders, and go this far out to sea, so that harbours are covered.
INSIDE, OUT_TO_SEA = 0.012, 0.012
SIMPLER = {"US": 0.012, "JP": 0.008}
SMALLEST = 0.004


def fetch():
    path = DATA / "photo-countries.parquet"
    if not path.exists():
        names = ", ".join(f"'{name}'" for name in COUNTRIES)
        db = duckdb.connect()
        db.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region = 'us-west-2'; SET threads = 16; SET enable_progress_bar = false")
        db.execute(f"""
            COPY (
                SELECT CASE WHEN region = 'DE-BY' THEN 'BY' ELSE country END AS key, is_land, is_territorial, ST_AsWKB(geometry) AS wkb
                FROM read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=divisions/type=division_area/*')
                WHERE (subtype = 'country' AND country IN ({names})) OR (subtype = 'region' AND region = 'DE-BY')
            ) TO '{path.with_suffix(".part").as_posix()}' (FORMAT parquet)
        """)
        path.with_suffix(".part").rename(path)
    return path


def main():
    path = fetch()
    db = duckdb.connect()
    db.execute("LOAD spatial")
    regions = {}
    for key in (*COUNTRIES, "BY"):
        box = "ST_MakeEnvelope({}, {}, {}, {})".format(*WITHIN.get(key, (-180, -90, 180, 90)))
        shapes = db.execute(f"""
            WITH parts AS (SELECT is_land, is_territorial, ST_Intersection(ST_MakeValid(ST_GeomFromWKB(wkb)), {box}) AS shape FROM '{path.as_posix()}' WHERE key = '{key}'),
            land AS (SELECT ST_Union_Agg(shape) AS shape FROM parts WHERE is_land),
            -- With the waters off the coast, if there are any.
            whole AS (SELECT ST_Union_Agg(shape) AS shape FROM parts),
            area AS (
                SELECT ST_Intersection(
                    ST_Buffer(ST_SimplifyPreserveTopology(land.shape, 0.003), {OUT_TO_SEA}, 2),
                    ST_Buffer(ST_SimplifyPreserveTopology(whole.shape, 0.003), -{INSIDE}, 2)
                ) AS shape FROM land, whole
            )
            SELECT ST_AsGeoJSON(piece) FROM (
                SELECT UNNEST(ST_Dump(ST_SimplifyPreserveTopology(shape, {SIMPLER.get(key, 0.006)}))).geom AS piece FROM area
            ) WHERE ST_Area(piece) > {SMALLEST} ORDER BY ST_Area(piece) DESC
        """).fetchall()
        # Holes, such as Büsingen in Switzerland, are too small to matter: photos do not stop sharp at a border.
        regions[key] = [[[round(x, 3), round(y, 3)] for x, y in json.loads(shape)["coordinates"][0][:-1]] for (shape,) in shapes]
        print(key, len(regions[key]), "pieces,", sum(map(len, regions[key])), "corners", flush=True)
    out = ROOT / "apps/web/src/photoRegions.json"
    out.write_text(json.dumps(regions, separators=(",", ":")) + "\n", encoding="utf-8")
    print(out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
