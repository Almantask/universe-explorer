"""Downloads the planet maps that come with the app. Mercury, the Moon and Mars are loaded from NASA instead."""
import shutil

from common import DATA, ROOT, download_all

PUBLIC = ROOT / "apps/web/public/planets"
SOURCE = "https://www.solarsystemscope.com/textures/download/2k_{}"
# Venus is the radar map of its surface: its clouds hide the ground and have hardly any features to the eye.
MAPS = {
    "venus.jpg": "venus_surface.jpg",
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
