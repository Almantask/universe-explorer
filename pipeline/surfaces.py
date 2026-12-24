"""What brick, plaster, stone and wood look like up close, for the landmarks: photos from ambientCG (CC0).

Writes apps/web/public/landmarks/surfaces.webp: one row for each surface, its colours on
the left and its height on the right. Colours are kept relative to their average, so that the
app can give each wall a colour of its own. Update packages/layers/src/landmarks/surfaces.ts
along with this.
"""
import io
import zipfile

import numpy as np
from PIL import Image

from common import DATA, ROOT, download

OUT = ROOT / "apps/web/public/landmarks/surfaces.webp"
PIXELS = 512
# The average colour is stored as this share of full brightness, which leaves room for what is brighter.
AVERAGE = 0.4
# In the order of the rows.
SURFACES = [
    "Bricks101",
    "Bricks097",
    "Bricks075A",
    "RoofingTiles006",
    "RoofingTiles001",
    "Plaster007",
    "Concrete034",
    "Granite002A",
    "PavingStones070",
    "Planks037A",
]


def pictures(name):
    path = download(f"https://ambientcg.com/get?file={name}_1K-JPG.zip", DATA / "phase10/textures" / f"{name}.zip")
    with zipfile.ZipFile(path) as files:
        for kind in ("Color", "Displacement"):
            image = Image.open(io.BytesIO(files.read(f"{name}_1K-JPG_{kind}.jpg")))
            yield image.convert("RGB" if kind == "Color" else "L").resize((PIXELS, PIXELS), Image.Resampling.LANCZOS)


def row(name):
    colour, height = pictures(name)
    values = np.asarray(colour, dtype=float) / 255
    light = np.where(values <= 0.04045, values / 12.92, ((values + 0.055) / 1.055) ** 2.4)
    light = np.clip(light / light.mean(axis=(0, 1)) * AVERAGE, 0, 1)
    values = np.where(light <= 0.0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - 0.055)
    up = np.asarray(height, dtype=float)
    low, high = np.percentile(up, [0.5, 99.5])
    up = np.clip((up - low) / max(1, high - low), 0, 1)
    return np.concatenate([values, np.repeat(up[..., None], 3, axis=2)], axis=1)


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray((np.concatenate([row(name) for name in SURFACES]) * 255).round().astype(np.uint8)).save(OUT, quality=82, method=6)
    print(OUT.name, OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
