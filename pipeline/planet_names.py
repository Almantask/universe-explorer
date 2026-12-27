"""The official names of places on planets, moons and small worlds, for the search box."""
import re
import zipfile
from html import unescape

from common import DATA, download
from search import write

SOURCE = "https://asc-planetarynames-data.s3.us-west-2.amazonaws.com/{}_nomenclature_center_pts.kmz"
BODIES = (
    "Moon", "Mars", "Venus", "Mercury", "Phobos", "Io", "Europa", "Ganymede", "Callisto", "Mimas", "Enceladus", "Tethys", "Dione", "Rhea", "Titan", "Iapetus", "Triton",
    "Pluto", "Charon", "Ceres", "Vesta", "Bennu",
)
# What the Latin words for kinds of places mean. Others are left out: spots that only look brighter
# or darker, and small craters called after a larger one beside them.
KINDS = {
    "Astronaut-named features": "Place named by astronauts", "Catena": "Chain of craters", "Cavus": "Hollow", "Chaos": "Broken ground", "Chasma": "Canyon",
    "Collis": "Hills", "Corona": "Ring of ridges", "Crater": "Crater", "Dorsum": "Ridge", "Facula": "Bright spot", "Farrum": "Flat domes", "Fluctus": "Lava flow", "Fossa": "Trench",
    "Labes": "Landslide", "Labyrinthus": "Maze of valleys", "Lacus": "Small lava plain", "Linea": "Long line", "Lingula": "Tongue of a plateau", "Mare": "Lava plain", "Mensa": "Table mountain",
    "Mons": "Mountain", "Oceanus": "Lava plain", "Palus": "Small lava plain", "Patera": "Shallow crater", "Planitia": "Low plain", "Planum": "High plain", "Promontorium": "Cape", "Regio": "Region",
    "Rima": "Narrow valley", "Rupes": "Cliff", "Scopulus": "Cliff", "Serpens": "Winding ridge", "Sinus": "Lava bay", "Statio": "Landing site", "Sulcus": "Grooves", "Terra": "Highland",
    "Tessera": "Cracked ground", "Tholus": "Small mountain", "Unda": "Dunes", "Vallis": "Valley", "Vastitas": "Wide plain",
    "Arcus": "Bright arc", "Eruptive center": "Volcano", "Flexus": "Curved ridge", "Flumen": "River", "Fretum": "Strait", "Insula": "Island", "Lacuna": "Dry lake",
    "Large ringed feature": "Rings of an impact", "Macula": "Dark spot", "Plume": "Geyser", "Saxum": "Boulder", "Virga": "Dark streak",
}
# Where the same word means something else. The seas of Titan are real ones.
ELSEWHERE = {
    "Titan": {"Albedo Feature": "Region", "Fluctus": "Frozen flow", "Lacus": "Lake", "Mare": "Sea", "Sinus": "Bay"},
    "Pluto": {"Lacus": "Small plain", "Palus": "Small plain"},
}


def main():
    found = []
    for number, body in enumerate(BODIES):
        with zipfile.ZipFile(download(SOURCE.format(body.upper()), DATA / f"names/{body.upper()}_nomenclature_center_pts.kmz")) as file:
            text = file.read(next(name for name in file.namelist() if name.endswith(".kml"))).decode("utf-8")
        before = len(found)
        for part in text.split("<Placemark")[1:]:
            values = {key: unescape(value) for key, value in re.findall(r'<SimpleData name="(\w+)">(.*?)</SimpleData>', part, re.S)}
            name = unescape(re.search(r"<name>(.*?)</name>", part, re.S)[1]).strip()
            latin = values["type"].split(",")[0]
            kind = ELSEWHERE.get(body, {}).get(latin) or KINDS.get(latin)
            if not kind:
                continue
            longitude = (float(values["center_lon"]) + 180) % 360 - 180
            across = float(values["diameter"])
            found.append([name, number, kind, round(float(values["center_lat"]), 3), round(longitude, 3), round(across, 3 if across < 1 else 1 if across < 100 else 0)])
        print(f"{body}: {len(found) - before:,} names")
    # The largest first, so the first good matches are the likeliest.
    found.sort(key=lambda place: -place[5])
    write("planets.json", found)


if __name__ == "__main__":
    main()
