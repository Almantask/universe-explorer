"""What astronomers read in the light of the stars that one can see with the naked eye, for the app.

The Yale Bright Star Catalogue has the kind of spectrum of nearly all of them. That tells how hot a star
is, even one so hot that its colour hardly changes, and what colour it would have if there were no dust
in front of it. For a third of them it also has how fast they turn, from how much that blurs their light.
Telescopes joined together measured the size of a few hundred, and how some that turn fast are tilted.

Run it after stars.py, whose tiles it reads. It writes stars/bright.json, a row for each star:
  1 + 32768 * number of the tile + place there, spectrum, temperature in K,
  dust in front of it in hundredths of a magnitude, speed of its edge in km/s or 0,
  how many times it is as wide as the Sun at its equator, and degrees between its axis and the line
  to us, if close studies of it found that, or 0,
  and what else sets it apart, if there is anything: see star_traits.py.
"""
import json
import re
import tarfile

import numpy as np
from PyAstronomy import pyasl
from scipy.spatial import cKDTree

from common import DATA, download
from search import star_places
from star_looks import dwarfs
from star_traits import traits_of
from stars import EPOCH, PUBLIC as STARS, TO_GALACTIC, directions

URL = "https://raw.githubusercontent.com/brettonw/YaleBrightStarCatalog/master/bsc5.json"
OUT = STARS / "bright.json"
ARCSECOND = np.pi / 648000
PARSEC, SUN_RADIUS = 3.0857e16, 6.957e8
CLASSES = "OBAFGKM"
# How much redder than Vega giants and supergiants look in B-V without dust, from the spectra that Pickles measured in 1998.
GIANT_COLORS = {8: -0.31, 11: -0.27, 13: -0.22, 15: -0.17, 18: -0.11, 20: -0.02, 23: 0.10, 25: 0.15, 27: 0.21, 30: 0.27, 32: 0.38, 35: 0.43, 40: 0.66, 45: 0.90, 48: 0.95, 50: 0.99, 51: 1.07, 52: 1.14, 53: 1.25, 54: 1.41, 55: 1.48, 60: 1.55, 65: 1.55}
SUPERGIANT_COLORS = {8: -0.29, 10: -0.24, 13: -0.15, 15: -0.10, 18: -0.03, 20: 0.00, 22: 0.06, 30: 0.18, 35: 0.28, 38: 0.55, 40: 0.77, 42: 0.90, 45: 1.05, 48: 1.20, 50: 1.33, 52: 1.50, 53: 1.57, 55: 1.62, 60: 1.67, 65: 1.67}
# Effective temperatures of the coolest giants, after Dyck et al. 1996 as printed by Houdashelt et al. 2000, and of supergiants, after Levesque et al. 2005.
GIANT_HEATS = {55: 3920, 60: 3880, 61: 3835, 62: 3740, 63: 3675, 64: 3595, 65: 3470, 66: 3380, 67: 3210}
SUPERGIANT_HEATS = {51: 4100, 52.5: 4015, 55: 3840, 60: 3790, 61: 3745, 61.5: 3710, 62: 3660, 62.5: 3615, 63: 3605, 63.5: 3550, 64: 3535, 65: 3450}
# There is next to no dust within this many parsecs.
CLEAR = 70

PAPER = "https://arxiv.org/e-print/"
# Two papers that collect measured sizes: Baines et al. 2023, with 180 angles across the sky, and Boyajian et al. 2013,
# with stars much like the Sun or somewhat hotter. Where both have a star, the second had the sharper sight.
ANGLES = "2505.23514", "ms_astroph.tex", "Current and Previous NPOI Diameters"
SIZES = "1306.2974", "diameters_literature.tex", "Angular Diameter Anthology"
# An angle that is not known better than this tells no more than the light of the star does.
SHARP = 0.05
# Nor does one this much off what the authors expect from the colour of the star. Most of those are pairs.
ODD = 0.25
# Stars that were studied one by one, by HD number: Suns across at the equator, mean temperature in K, speed of the edge in km/s, tilt in degrees.
# The temperature is that of a ball with the light and the surface of the star.
STUDIED = {
    # Jones et al. 2015: Phecda, Megrez and Alcor in the Big Dipper, and Chow.
    103287: (3.385, 8640, 184.5, 28.5),
    106591: (2.511, 8240, 244.2, 50.0),
    116842: (2.001, 8030, 233.7, 86.8),
    141003: (4.195, 8160, 216.6, 50.1),
    # Lazzarotto et al. 2026: Alkaid and Rasalhague, and the tilt of the second from Zhao et al. 2009.
    120315: (2.894, 16800, 160.6, 42.0),
    159561: (2.865, 8290, 242, 87.7),
    # Mizar is two stars alike, too close together to see apart: this is one of them, after Hummel et al. 1998.
    116656: (2.4, 9000, None, None),
    # Che et al. 2011: Caph and Regulus. Zhao et al. 2009: Alderamin.
    432: (3.79, 6590, 72.4, 19.9),
    87901: (4.21, 12600, 336, 86.3),
    203280: (2.740, 7460, 225, 55.7),
    # Vega (Monnier et al. 2012), Altair (Bouchaud et al. 2020) and Achernar (Domiciano de Souza et al. 2014).
    172167: (2.726, 9340, 21.3, 6.2),
    187642: (2.008, 7590, 242, 50.7),
    # The temperature of the last one makes its equator 12,700 K hot, as they found.
    10144: (9.16, 15300, 260, 60.6),
    # The larger one of three more pairs: Capella (Torres et al. 2015), Spica (Tkachenko et al. 2016) and Algol (Baron et al. 2012).
    34029: (11.98, 4970, 4.1, None),
    116658: (7.47, 25300, None, None),
    19356: (2.73, None, None, None),
}


def table(paper, file, title):
    """The rows of a table in the source of a paper."""
    with tarfile.open(download(PAPER + paper, DATA / f"papers/{paper}.tar.gz")) as archive:
        text = archive.extractfile(file).read().decode("latin-1")
    start = text.index(title)
    for line in text[start:text.index("\\enddata", start)].splitlines():
        if re.match(r"\s*\d+\D*&", line):
            yield int(re.match(r"\s*(\d+)", line)[1]), line, [(float(value), float(error)) for value, error in re.findall(r"\$?([\d.]+)\$?\\pm\$?([\d.]+)", line)]


def close_studies():
    """Measured angles in milliarcseconds, and sizes with temperatures, by HD number."""
    # In each row come the angle, brightness in green and in infrared, and what the angle should be.
    angles = {star: found[0][0] for star, _, found in table(*ANGLES) if found[0][1] < SHARP * found[0][0] and abs(found[0][0] / found[3][0] - 1) < ODD}
    sizes = {}
    for star, line, found in table(*SIZES):
        # The mean of several papers follows after them. Rows without one have the light of the star in between.
        (radius, error), kelvin = found[0], found[-1][0]
        if error < SHARP * radius and (star not in sizes or "multicolumn" in line):
            sizes[star] = radius, kelvin
    return angles, sizes


def look_up(table, x):
    return float(np.interp(x, list(table), list(table.values())))


def main():
    rows = json.loads(download(URL, DATA / "stars/bsc5.json").read_text(encoding="utf-8"))
    scale = dwarfs()
    order = [10 * CLASSES.index(row[0][0]) + float(row[0][1:]) for row in scale]
    dwarf = lambda x, column: float(np.interp(x, order, [row[column] for row in scale]))
    columns = {"kelvin": 1, "absolute": 4, "radius": 6, "mass": 7}

    def twin(wanted, mass=None, kind=None):
        return dwarf(kind, columns[wanted]) if kind is not None else float(np.interp(mass, [row[7] for row in scale[::-1]], [row[columns[wanted]] for row in scale[::-1]]))

    def angle(text):
        a, b, c = map(float, re.findall(r"[\d.]+", text))
        return (-1 if text.strip().startswith("-") else 1) * (a + b / 60 + c / 3600)

    ra, dec = (np.array([angle(row[key]) for row in rows]) for key in ("RA", "Dec"))
    motion = [np.array([float(row[key]) * 1000 for row in rows]) for key in ("pmRA", "pmDE")]
    towards = directions(ra * 15, dec, *motion, EPOCH - 2000) @ TO_GALACTIC.T
    found, looks, distances, listed, _ = star_places()
    gaps, near = cKDTree(found).query(towards, k=6, distance_upper_bound=25 * ARCSECOND, workers=4)

    angles, sizes = close_studies()
    of_type, of_giants = pyasl.SpecTypeDeJager(), pyasl.Ramirez2005()

    def heat_and_dust(x, luminosity, b_v, absolute, distance):
        """Temperature, and dust in magnitudes."""
        if luminosity is None:
            luminosity = "V" if absolute > dwarf(x, 4) - 1.5 else "III" if absolute > -3 else "Ib"
        # Types of giants are read as the smallest of their class.
        large = "supergiant" if luminosity.startswith("I") and luminosity not in ("II", "III", "IV") else "giant" if luminosity in ("II", "III") or luminosity == "IV" and x >= 45 else "dwarf"
        color = {"dwarf": lambda: dwarf(x, 2), "giant": lambda: look_up(GIANT_COLORS, x), "supergiant": lambda: look_up(SUPERGIANT_COLORS, x)}[large]()
        redder = 0 if distance < CLEAR or b_v is None else max(0, b_v - color)
        own = color if b_v is None else b_v - redder
        if large == "dwarf":
            # From stars like Altair on, the colour says more than the kind of spectrum.
            kelvin = dwarf(x, 1) if x < 25 else float(np.interp(own, [row[2] for row in scale], [row[1] for row in scale]))
        elif x >= 55:
            kelvin = look_up(GIANT_HEATS if large == "giant" else SUPERGIANT_HEATS, x)
        elif large == "supergiant" and x >= 51:
            kelvin = look_up(SUPERGIANT_HEATS, x)
        elif large == "giant" and x >= 35:
            kelvin = float(of_giants.colorToTeff("B-V", min(max(own, 0.35), 1.6), 0.0, "g"))
        else:
            kelvin = 10 ** float(of_type.lumAndTeff(f"{CLASSES[int(x // 10)]}{x % 10:g}", {"I": "Iab"}.get(luminosity, luminosity))[1])
        return kelvin, 3.1 * redder

    out, lost = {}, 0
    # The brightest of close pairs come first.
    for at in np.argsort([float(row["Vmag"]) for row in rows], kind="stable"):
        row = rows[at]
        magnitude = float(row["Vmag"])
        # Some change so much that catalogues do not agree on their brightness.
        loose = 4 if any(re.search(r"\bM \d", note["Remark"]) for note in row.get("Notes", [])) else 0.8
        fits = [(abs(looks[i] - magnitude) + gap / ARCSECOND / 20, i) for gap, i in zip(gaps[at], near[at]) if np.isfinite(gap) and abs(looks[i] - magnitude) < loose]
        kind = re.match(r"[a-z]*([OBAFGKM])(\d(?:\.5)?)", row.get("SpectralCls", ""))
        i = min(fits)[1] if fits else -1
        code = int(1 + 32768 * listed[i, 0] + listed[i, 1])
        if not kind or not fits or code in out:
            lost += 1
            continue
        luminosity = row.get("LuminosityCls")
        x = 10 * CLASSES.index(kind[1]) + float(kind[2])
        kelvin, dust = heat_and_dust(x, luminosity, float(row["B-V"]) if "B-V" in row else None, looks[i] - 5 * np.log10(distances[i] / 10), distances[i])
        turns = 0 if row.get("l_RotVel") else int(row.get("RotVel", 0))
        if x >= 50 and row.get("LuminosityCls", "V") != "V":
            # What widens the lines of red giants is mostly gas that boils, not turning.
            turns = 0
        star, radius, tilt = int(row.get("HD", 0)), None, None
        if star in STUDIED:
            radius, warm, speed, tilt = STUDIED[star]
            kelvin, turns = warm or kelvin, turns if speed is None else speed
        elif star in sizes:
            radius, kelvin = sizes[star]
        elif star in angles:
            radius = angles[star] / 1000 * ARCSECOND / 2 * distances[i] * PARSEC / SUN_RADIUS
        out[code] = [code, f"{kind[1]}{kind[2]}{' ' + luminosity if luminosity else ''}", int(float(f"{kelvin:.3g}")), round(100 * dust), round(turns)]
        absolute = looks[i] - 5 * np.log10(distances[i] / 10) - dust
        giant = absolute < dwarf(x, 4) - 1.5
        # Cool giants began as stars somewhat heavier than the Sun, and supergiants as the heaviest.
        mass = dwarf(x, 7) * (1.3 if giant else 1) if x < 35 else (12 if absolute < -4 else 2) if giant else dwarf(x, 7)
        more = [float(f"{radius:.3g}") if radius else 0, round(tilt or 0), traits_of(row, x, giant, mass, absolute, twin)]
        while more and not more[-1]:
            more.pop()
        out[code] += more
    OUT.write_text(json.dumps([out[code] for code in sorted(out)], separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(out):,} of {len(rows):,} stars, {sum(row[4] > 0 for row in out.values()):,} with their speed, {sum(len(row) > 5 and row[5] > 0 for row in out.values()):,} with their size, {sum(len(row) > 7 for row in out.values()):,} with traits: {OUT.stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
