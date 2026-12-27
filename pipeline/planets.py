"""Downloads the maps of the giant planets. Those of all other worlds are made by worlds.py or loaded from NASA."""
import shutil

from common import DATA, ROOT, download_all

PUBLIC = ROOT / "apps/web/public/planets"
SOURCE = "https://www.solarsystemscope.com/textures/download/2k_{}"
MAPS = {
    "jupiter.jpg": "jupiter.jpg",
    "saturn.jpg": "saturn.jpg",
    "saturn-rings.png": "saturn_ring_alpha.png",
    "uranus.jpg": "uranus.jpg",
    "neptune.jpg": "neptune.jpg",
}


def main():
    paths = download_all([(SOURCE.format(theirs), DATA / "planets" / ours) for ours, theirs in MAPS.items()])
    PUBLIC.mkdir(parents=True, exist_ok=True)
    for path in paths:
        shutil.copy(path, PUBLIC / path.name)
    print(f"{len(paths)} maps, {sum(path.stat().st_size for path in paths) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
