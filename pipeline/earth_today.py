"""Makes the picture of today's Earth that the history of the Earth ends with, from what NASA's satellites saw.

It is Blue Marble: Next Generation, a month without clouds, put together from the tiles that EOX serves.
Run it with "python earth_today.py". It downloads some 5 MB.
"""
from PIL import Image

from common import DATA, ROOT, download_all

OUT = ROOT / "apps/web/public/earth-past"
TILES = "https://tiles.maps.eox.at/wmts/1.0.0/bluemarble/default/WGS84/3/{row}/{column}.jpg"
ROWS, COLUMNS, SIDE = 8, 16, 256
# How wide each picture is, and how much of its detail is kept. The smaller one is for phones.
SIZES = {"today-fine": (4096, 72), "today": (2048, 72)}


def main():
    cells = [(row, column) for row in range(ROWS) for column in range(COLUMNS)]
    folder = DATA / "earth-today"
    files = download_all([(TILES.format(row=row, column=column), folder / f"{row}-{column}.jpg") for row, column in cells])
    whole = Image.new("RGB", (COLUMNS * SIDE, ROWS * SIDE))
    for (row, column), file in zip(cells, files):
        with Image.open(file) as tile:
            whole.paste(tile.convert("RGB"), (column * SIDE, row * SIDE))
    for name, (wide, quality) in SIZES.items():
        path = OUT / f"{name}.webp"
        whole.resize((wide, wide // 2), Image.Resampling.LANCZOS).save(path, quality=quality, method=6)
        print(f"{path.name}: {path.stat().st_size / 1e3:.0f} KB")


if __name__ == "__main__":
    main()
