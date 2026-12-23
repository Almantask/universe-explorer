"""Amsterdam: measured building shapes from 3DBAG (CC BY 4.0, 3D geoinformation research group and 3DGI)."""
import gzip
import json

import duckdb
import numpy as np
from pyproj import Transformer

from common import CITIES, DATA, PUBLIC, download, download_all
from pack import Building, write_files

VERSION = "v20250903"
CITY = CITIES["amsterdam"]
to_degrees = Transformer.from_crs(28992, 4326, always_xy=True)
to_dutch = Transformer.from_crs(4326, 28992, always_xy=True)


def tiles():
    index = download(f"https://data.3dbag.nl/{VERSION}/tile_index.fgb", DATA / "3dbag/index.fgb")
    west, south, east, north = CITY["bounds"]
    (x0, y0), (x1, y1) = to_dutch.transform(west, south), to_dutch.transform(east, north)
    db = duckdb.connect()
    db.execute("INSTALL spatial; LOAD spatial")
    rows = db.execute(
        f"SELECT tile_id, cj_download FROM ST_Read('{index.as_posix()}') WHERE ST_Intersects(geom, ST_MakeEnvelope({x0}, {y0}, {x1}, {y1}))"
    ).fetchall()
    return [(url, DATA / f"3dbag/{tile.replace('/', '-')}.json.gz") for tile, url in rows]


def read(path):
    model = json.loads(gzip.decompress(path.read_bytes()))
    scale, shift = np.array(model["transform"]["scale"]), np.array(model["transform"]["translate"])
    points = np.array(model["vertices"]) * scale + shift
    longitude, latitude = to_degrees.transform(points[:, 0], points[:, 1])
    objects = model["CityObjects"]
    west, south, east, north = CITY["bounds"]
    for item in objects.values():
        if item["type"] != "Building" or not item.get("children"):
            continue
        facts = item["attributes"]
        ground = facts.get("b3_h_maaiveld")
        if ground is None:
            continue
        numbers, corners, roof, outline = {}, [], [], []
        for child in item["children"]:
            shape = next((g for g in objects[child]["geometry"] if g["lod"] == "2.2"), None)
            if shape is None:
                continue
            kinds = [surface["type"] for surface in shape["semantics"]["surfaces"]]
            for shell, values in zip(shape["boundaries"], shape["semantics"]["values"]):
                for face, kind in zip(shell, values):
                    if kinds[kind] == "GroundSurface":
                        outline += [[(longitude[i], latitude[i]) for i in ring] for ring in face]
                    elif kinds[kind] == "RoofSurface":
                        rings = []
                        for ring in face:
                            for i in ring:
                                if i not in numbers:
                                    numbers[i] = len(corners)
                                    corners.append((longitude[i], latitude[i], max(0.0, points[i, 2] - ground)))
                            rings.append([numbers[i] for i in ring])
                        roof.append(rings)
        if not roof or not outline:
            continue
        middle = np.mean([p for ring in outline for p in ring], axis=0)
        if not (west <= middle[0] <= east and south <= middle[1] <= north):
            continue
        yield item["attributes"]["identificatie"], Building(corners, roof, outline, year=facts.get("oorspronkelijkbouwjaar") or 0)


def main():
    wanted = tiles()
    print(f"{len(wanted)} source tiles", flush=True)
    found = {}
    for path in download_all(wanted):
        found.update(read(path))
    buildings = list(found.values())
    print(f"{len(buildings)} buildings", flush=True)
    files = write_files(buildings, PUBLIC / "amsterdam/buildings")
    size = sum((PUBLIC / f"amsterdam/buildings/{name}.bin").stat().st_size for name in files)
    print(f"{len(files)} files, {size / 1e6:.1f} MB", flush=True)


if __name__ == "__main__":
    main()
