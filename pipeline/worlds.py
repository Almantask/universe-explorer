"""Turns the photos that spacecraft took of whole worlds into maps for the app.

Each world gets one small picture of all of it, and eight sharp ones of a quarter turn each, on the
grid of packages/layers/src/globe.ts. The photos are mosaics by the US Geological Survey and the teams
of the missions. Where nobody has taken a photo yet, the map fades to a plain colour.
"""
import sys
import time
import zipfile
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, label

from common import DATA, ROOT
from geotiff import open_map

SOURCES = DATA / "worlds"
PUBLIC = ROOT / "apps/web/public/planets"
MOSAICS = "https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/"

# The file, the longitude in its middle, the average colour, how strong its own colours are, how strong its contrast is, and the pixels
# of a quarter turn. Photos in black and white get the average colour, which has been measured for all of them.
# Colour filters differ from what eyes see, so the colours of those that have any are toned down.
WORLDS = {
    "venus": ("Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m.tif", 0, 0xB5763F, 1, 1, 2048),
    "io": ("Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif", 0, 0xC4B577, 0.65, 0.9, 2048),
    "europa": ("Europa_Voyager_GalileoSSI_global_mosaic_500m.tif", 180, 0xBFB3A2, 0, 1.3, 2048),
    "ganymede": ("Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m.tif", 180, 0x928A7F, 0.8, 1, 2048),
    "callisto": ("Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif", 180, 0x6B635A, 0, 0.8, 2048),
    "mimas": ("MI_170630_DLR_basemap_degrees.tif", 0, 0xB4B4B1, 0, 1, 1024),
    "enceladus": ("Enceladus_Cassini_mosaic_global_110m.tif", 0, 0xDFE3E6, 0, 0.6, 2048),
    "tethys": ("Tethys_Cassini_mosaic_global_293m.tif", 0, 0xCBCAC6, 0, 1, 2048),
    "dione": ("Dione_Cassini_Voyager_mosaic_global_154m.tif", 0, 0xBDBBB6, 0, 1, 2048),
    "rhea": ("Rhea_Cassini_Voyager_mosaic_global_417m.tif", 0, 0xB6B2AB, 0, 1.2, 2048),
    "titan": ("Titan_ISS_P19658_Mosaic_Global_4km.tif", 180, 0xB48A4A, 0, 0.7, 1024),
    "iapetus": ("Iapetus_Cassini_Voyager_mosaic_global_783m.tif", 0, 0x8F8371, 0, 1, 1024),
    "triton": ("Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif", 0, 0xC4B8AD, 0.35, 1, 2048),
    "phobos": ("Phobos_Viking_Mosaic_40ppd_DLRcontrol.tif", 0, 0x6A5F57, 0, 0.8, 2048),
    "pluto": ("Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif", 180, 0xB59D85, 0, 0.7, 2048),
    "charon": ("Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif", 0, 0x8C8580, 0, 0.9, 2048),
    "ceres": ("Ceres_Dawn_FC_DLR_global_20ppd_Oct2015.tif", 180, 0x67635E, 0, 0.8, 1024),
    "vesta": ("Vesta_Dawn_FC_HAMO_Mosaic_Global_74ppd.tif", 0, 0x928B80, 0, 0.9, 2048),
    "bennu": ("Bennu_global_FB34_FB56_ShapeV28_GndControl_MinnaertPhase30_PAN_8bit.tif", 180, 0x484746, 0, 0.8, 2048),
}
# What is black there is shade.
SHADY = ("bennu",)
QUALITY = 76
# Boulders everywhere take up a lot of room.
ROUGH = {"bennu": 58}


def fetch(name):
    import urllib.request

    path = SOURCES / name
    if path.exists():
        return path
    SOURCES.mkdir(parents=True, exist_ok=True)
    if name.startswith("MI_"):
        with zipfile.ZipFile(fetch("Cassini_DLR_Mimas.zip")) as file:
            path.write_bytes(file.read(f"Cassini_DLR/{name}"))
        return path
    folder = "Mimas/" if "Mimas" in name else "Bennu/" if name.startswith("Bennu") else ""
    partial = path.with_name(name + ".part")
    urllib.request.urlretrieve(MOSAICS + folder + name, partial)
    partial.replace(path)
    return path


def fill(picture, missing):
    """Lets the colours along the edge of the photos run out over the parts without any, fading to the average."""
    small = (picture.shape[1] // 8, picture.shape[0] // 8)
    known = np.asarray(Image.fromarray((~missing).astype(np.float32)).resize(small, Image.BOX))
    average = picture[~missing].mean(axis=0)
    out = np.empty((*known.shape, 3), np.float32)
    for band in range(3):
        values = np.asarray(Image.fromarray(np.where(missing, 0, picture[..., band]).astype(np.float32)).resize(small, Image.BOX))
        # Near the edge what is close counts most, and further away the average takes over.
        total, weight = np.full_like(known, average[band] * 1e-4), np.full_like(known, 1e-4)
        for blur, trust in ((4, 1), (12, 0.1), (36, 0.01)):
            total += trust * gaussian_filter(values, blur, mode=("nearest", "wrap"))
            weight += trust * gaussian_filter(known, blur, mode=("nearest", "wrap"))
        out[..., band] = total / weight
    whole = np.stack([np.asarray(Image.fromarray(out[..., band]).resize(missing.shape[::-1], Image.BICUBIC)) for band in range(3)], axis=-1)
    # The very edge is often dark or smeared.
    edge = np.clip(gaussian_filter(missing.astype(np.float32), 3, mode=("nearest", "wrap")) * 4, 0, 1)
    edge[missing] = 1
    return picture + (whole - picture) * edge[..., None]


def without_photos(raw):
    """Where every band is empty, if that is more than a shadow or two."""
    empty = (raw == 0).all(axis=-1)
    parts, count = label(empty)
    sizes = np.bincount(parts.ravel(), minlength=count + 1)
    sizes[0] = 0
    return (sizes > empty.size * 1e-4)[parts]


def make(key):
    started = time.time()
    name, middle, color, strength, contrast, quarter = WORLDS[key]
    bands = open_map(fetch(name))
    size = (quarter * 4, quarter * 2)
    raw = np.stack([np.asarray(Image.fromarray(np.asarray(band)).resize(size, Image.BOX, reducing_gap=None)) for band in bands], axis=-1).astype(np.float32)
    # Longitude 180 goes to the edges.
    raw = np.roll(raw, round(middle / 360 * size[0]), axis=1)
    missing = np.zeros(raw.shape[:2], bool) if key in SHADY else without_photos(raw)
    # Rows near the poles are smaller than they look.
    weights = np.cos(np.linspace(-np.pi / 2, np.pi / 2, size[1]))[:, None] * ~missing
    gray = raw.mean(axis=-1)
    level = float((gray * weights).sum() / weights.sum())
    share = 1 + (gray / level - 1) * contrast
    wanted = np.array([color >> 16, color >> 8 & 255, color & 255], np.float32)
    if raw.shape[-1] == 3:
        tint = raw / np.maximum(gray, 1)[..., None]
        usual = (tint * weights[..., None]).sum(axis=(0, 1)) / weights.sum()
        picture = share[..., None] * wanted * (1 + (tint / usual - 1) * strength)
    else:
        picture = share[..., None] * wanted
    picture = np.clip(picture, 0, 255)
    if missing.any():
        picture = fill(picture, missing)
    picture = Image.fromarray(np.clip(np.round(picture), 0, 255).astype(np.uint8))
    folder = PUBLIC / key
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.webp"):
        old.unlink()
    picture.resize((1024, 512), Image.BOX).save(folder / "0.webp", quality=80, method=6)
    for row in range(2):
        for column in range(4):
            box = (column * quarter, row * quarter, (column + 1) * quarter, (row + 1) * quarter)
            picture.crop(box).save(folder / f"1-{column}-{row}.webp", quality=ROUGH.get(key, QUALITY), method=5)
    total = sum(path.stat().st_size for path in folder.iterdir()) / 1e6
    average = [int(v) for v in (np.asarray(picture, np.float32) * weights[..., None]).sum(axis=(0, 1)) / weights.sum()]
    print(f"{key}: {total:.1f} MB, {missing.mean():.0%} without photos, colour {'%02x%02x%02x' % tuple(average)}, {time.time() - started:.0f} s", flush=True)


def main():
    with ProcessPoolExecutor(3) as pool:
        list(pool.map(make, sys.argv[1:] or WORLDS))


if __name__ == "__main__":
    main()
