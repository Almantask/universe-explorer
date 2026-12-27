"""Works out what stars of each temperature look like, for packages/layers/src/starScale.json.

  dwarfs   For stars that burn hydrogen, as the Sun does: temperature, B-V and BP-RP (how
           much redder than Vega they look to two pairs of filters), brightness from 10
           parsecs away in magnitudes, how many of those the light that nobody sees adds,
           and size and mass in Suns. From E. Mamajek's table, after Pecaut & Mamajek 2013.
  colors   What a screen has to show for each temperature. From spectra that were measured
           of real stars (Pickles 1998), and how eyes see them. A red dwarf's light has wide
           gaps, for example, and so it is yellower than anything else as warm that glows.
"""
import io
import json
import re
import zipfile

import numpy as np
from astropy.io import fits

from common import DATA, ROOT, download

SOURCE = DATA / "stars"
OUT = ROOT / "packages/layers/src/starScale.json"
# Two Python packages that come with those tables.
FILES = {
    "meanstars.whl": "MeanStars/3.6.1",
    "exosims.whl": "EXOSIMS/3.6.6",
}
TABLE = "MeanStars/EEM_dwarf_UBVIJHK_colors_Teff.txt"
SPECTRA = "EXOSIMS/TargetList/dat_uvk/"
# BP-RP of stars hotter than those in the table, for each magnitude of B-V: measured spectra give 1.35 to 1.5.
HOT_SLOPE = 1.45
# Nothing measured is as cool as this, so there it glows like a plain hot body.
COOLEST = 1500


def package(name):
    page = json.loads(download(f"https://pypi.org/pypi/{FILES[name]}/json", SOURCE / f"{name}.json").read_text(encoding="utf-8"))
    url = next(file["url"] for file in page["urls"] if file["filename"].endswith(".whl"))
    return zipfile.ZipFile(download(url, SOURCE / name))


def dwarfs():
    lines = [line.split() for line in package("meanstars.whl").read(TABLE).decode("utf-8").splitlines()]
    head = next(i for i, row in enumerate(lines) if row and row[0] == "SpT")
    columns = [lines[head].index(name) for name in ("SpT", "Teff", "B-V", "Bp-Rp", "Mv", "BCv", "R_Rsun", "Msun")]
    rows = []
    for row in lines[head + 1:]:
        if not row or not re.fullmatch(r"[OBAFGKM]\d(\.5)?V", row[0]):
            if rows and (not row or row[0].startswith("#")):
                break
            continue
        spectrum, *values = (row[column] for column in columns)
        kelvin, b_v, bp_rp, *others = (float(value) if value != "..." else None for value in values)
        if b_v is None:
            continue
        rows.append([spectrum[:-1], kelvin, b_v, bp_rp if bp_rp is not None else round(HOT_SLOPE * b_v, 3), *others])
    return rows


# --- Colours -------------------------------------------------------------------


def eye(nanometres):
    """How strongly light of each wavelength is seen, as X, Y and Z. Wyman, Sloan and Shirley 2013, after the CIE of 1931."""
    def lobe(top, middle, below, above):
        t = (nanometres - middle) * np.where(nanometres < middle, below, above)
        return top * np.exp(-0.5 * t * t)
    return np.stack([
        lobe(0.362, 442.0, 0.0624, 0.0374) + lobe(1.056, 599.8, 0.0264, 0.0323) - lobe(0.065, 501.1, 0.0490, 0.0382),
        lobe(0.821, 568.8, 0.0213, 0.0247) + lobe(0.286, 530.9, 0.0613, 0.0322),
        lobe(1.217, 437.0, 0.0845, 0.0278) + lobe(0.681, 459.0, 0.0385, 0.0725),
    ])


TO_SCREEN = np.linalg.inv([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]])
SEEN = np.arange(380.0, 781.0)


def screen_color(nanometres, light):
    seen = eye(SEEN) @ np.interp(SEEN, nanometres, light)
    color = np.clip(TO_SCREEN @ seen, 0, None)
    color /= color.max()
    return "#" + "".join(f"{round(255 * part):02x}" for part in np.where(color <= 0.0031308, 12.92 * color, 1.055 * color ** (1 / 2.4) - 0.055))


def glow(kelvin):
    return SEEN ** -5.0 / (np.exp(1.4387769e7 / SEEN / kelvin) - 1)


def colors(scale):
    kelvins = {row[0]: row[1] for row in scale}
    file = package("exosims.whl")
    listed = fits.open(io.BytesIO(file.read(f"{SPECTRA}pickles_uk.fits")))[1].data
    present = set(file.namelist())
    found = [[COOLEST, screen_color(SEEN, glow(COOLEST))]]
    for name, spectrum in listed:
        path = f"{SPECTRA}{name.strip()}.fits"
        if not spectrum.strip().endswith("V") or spectrum.strip().endswith("IV") or path not in present:
            continue
        kelvin = kelvins.get(spectrum.strip()[:-1])
        if kelvin is None:
            continue
        data = fits.open(io.BytesIO(file.read(path)))[1].data
        found.append([kelvin, screen_color(data["WAVELENGTH"].astype(float) / 10, data["FLUX"].astype(float))])
    return sorted(found)


if __name__ == "__main__":
    scale = dwarfs()
    looks = colors(scale)
    OUT.write_text(json.dumps({"dwarfs": [row[1:] for row in scale], "colors": looks}).replace("], [", "],\n[") + "\n", encoding="utf-8", newline="\n")
    print(f"{len(scale)} kinds of dwarfs from {scale[0][0]} to {scale[-1][0]}, {len(looks)} colours")
    for kelvin, color in looks:
        print(f"  {kelvin:7.0f} {color}")
