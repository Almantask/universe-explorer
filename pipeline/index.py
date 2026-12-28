"""Lists what the other steps produced, for the app to read."""
import json

from common import CITIES, PUBLIC, ROOT


def names(folder, suffix):
    return sorted(path.name.removesuffix(suffix) for path in folder.glob(f"*{suffix}"))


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
    out = ROOT / "apps/web/src/cities.json"
    out.write_text(json.dumps({"cities": cities}, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
    print(out.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
