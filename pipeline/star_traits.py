"""What sets a star apart from others like it, from the notes in the Yale Bright Star Catalogue.

A star's traits are, as far as they are known:
  turns    days for one turn, where spots or patches showed it
  patches  its face has patches of metals that a magnetic field holds in place
  spots    it has far larger dark spots than the Sun
  disc     a disc of gas goes round it, which it threw off by turning fast
  ripples  days for one swing of the waves on its face
  swells   days in which it swells and shrinks, or 0 if nobody knows, and by how many magnitudes its light changes
  pair     days for one round of a companion that is too close to be seen apart, how many times the Sun's
           radius it is away, its size in Suns, its temperature in K, the share of the light that comes from
           the star itself, and the angle in degrees between the axis of the orbit and the line to us or null
"""
import math
import re

NUMBER = r"(\d+\.?\d*)"
# Notes that begin like this are about another star next to it.
OTHER = re.compile(r"(ADS \d+ ?[B-Z]|Component [B-Z]|Comp\. [B-Z]|[B-Z] )")
SWELLS = r"\b(CDelta|C delta|CW|RR|M|SR[abcd]?|L[bc]?)\??,? "
KEPLER = 4.2083  # The Sun's radii between two stars that weigh as much as one Sun and take a day.
PULL = 1.036149e-7  # Suns, for a speed in km/s and a time in days.
# The third power of how much of a speed we see, on average over all tilts.
TYPICAL = 3 * math.pi / 16

# Pairs that were studied closely, by HD number: days, distance, size and temperature of the companion, share of the light, and tilt.
STUDIED = {
    # Mizar, after Hummel et al. 1998. Capella: Torres et al. 2015. Spica: Tkachenko et al. 2016.
    116656: [20.54, 53.6, 2.4, 9000, 0.5, 60],
    34029: [104.0, 160.0, 8.83, 5730, 0.47, 43],
    116658: [4.014, 28.2, 3.74, 20900, 0.83, 63],
    # What goes round Almaaz is hidden in a disc of dust, which is nothing like a star to look at.
    31964: None,
    # Algol: Baron et al. 2012, with the temperature that stars like the companion have.
    19356: [2.867, 13.3, 3.48, 4500, 0.95, 81],
}
# Later measurements often did not find wobbles that were slower than this again, in km/s.
FAINTEST_WOBBLE = 4
DOUBTED = re.compile(r"questioned|probable|constant velocity|doubt|spurious|not confirmed|\bor \d")
TYPE = r"([OBAFGKM])(\d(?:\.5)?)[IVab/:\-]*n*"


def solve(rising, wanted, low, high):
    for _ in range(60):
        middle = (low + high) / 2
        low, high = (middle, high) if rising(middle) < wanted else (low, middle)
    return low


def companion(notes, star, mass, absolute, twin):
    """The pair, or None. `mass` is in Suns, and `twin` tells about a dwarf from its mass, or from its type as a number."""
    if star in STUDIED:
        return STUDIED[star]
    orbit = next(((note, found) for note in notes if not OTHER.match(note) and not DOUBTED.search(note) and (found := re.search(rf"(?:^|[ ,]){NUMBER}:?d, K1? ?{NUMBER} ?k/s", note))), None)
    if not orbit or float(orbit[1][2]) < FAINTEST_WOBBLE:
        return None
    note, found = orbit
    days, speed = float(found[1]), float(found[2])
    second = re.search(rf"K2 ?{NUMBER}", note)
    both = re.search(rf"m1?sin3i ?{NUMBER}", note)
    tilt = next((float(found[1]) for text in notes if (found := re.search(rf"\bi ?=? ?{NUMBER} ?d\b", text)) and 20 < float(found[1]) <= 90), None)
    kind = next((found for text in notes if (found := re.search(rf"\b{TYPE} ?\+ ?{TYPE}", text) or re.match(rf"{TYPE}, {TYPE}", text))), None)
    kind = 10 * "OBAFGKM".index(kind[3]) + float(kind[4]) if kind else None
    if second or both:
        # How fast the companion goes, or else from what the star itself weighs at least.
        other = mass * speed / (float(second[1]) if second else solve(lambda k: PULL * (speed + k) ** 2 * k * days, float(both[1]), 1, 1000))
        if both and not tilt:
            tilt = math.degrees(math.asin(min(1, (float(both[1]) / mass) ** (1 / 3))))
    elif kind is not None:
        other = twin("mass", kind=kind)
    else:
        seen = PULL * speed ** 3 * days / (math.sin(math.radians(tilt)) ** 3 if tilt else TYPICAL)
        # What seems heavier than the star that outshines it is most likely misjudged.
        other = min(solve(lambda m: m ** 3 / (mass + m) ** 2, seen, 0.08, 100), mass)
    if any(re.search(r"\b(EA|EB)\b", text) for text in notes):
        tilt = max(tilt or 0, 85)
    looks = {"kind": kind} if kind is not None else {"mass": other}
    share = 1 - min(0.5, 10 ** (0.4 * (absolute - twin("absolute", **looks))))
    apart = KEPLER * (mass + other) ** (1 / 3) * days ** (2 / 3)
    return [float(f"{days:.4g}"), float(f"{apart:.3g}"), float(f"{twin('radius', **looks):.3g}"), int(float(f"{twin('kelvin', **looks):.3g}")), round(share, 2), round(tilt) if tilt else None]


def traits_of(row, x, giant, mass, absolute, twin):
    """`x` says what type of spectrum it has: 10 for B0, 20 for A0 and so on."""
    of = lambda *kinds: [note["Remark"] for note in row.get("Notes", []) if note["Category"] in kinds and not OTHER.match(note["Remark"])]
    changes, spectra, every = of("Variability"), of("Spectra"), of("Variability", "Spectra", "Spectroscopic binaries", "Radial and/or rotational velocities", "Miscellaneous")
    has = lambda notes, pattern: any(re.search(pattern, note) for note in notes)
    traits = {}

    def period(pattern, notes=changes):
        """The first number of days in a note that fits."""
        for note in notes:
            if re.search(pattern, note) and (found := re.search(rf"\b{NUMBER}:?d\b(?! ?y)", note)):
                return float(found[1])
        return None

    turns = next((float(found[1]) for note in every if (found := re.search(rf"[Rr]otation(?:al)? period ?(?:of )?{NUMBER}d|{NUMBER}d rotation", note)) and found[1]), None)
    if x < 40 and not giant and (has(changes, r"\b(Alpha CV?|SX Ari)\b") or has(spectra, r"\d[IVab:/\-+]*:?p[A-Z]|\bp?(SrCr|CrEu|SrEu|EuCr|SiCr)|[Mm]agnetic star|Helium-(weak|strong)|HgMn")):
        traits["patches"] = 1
        turns = turns or period(r"\b(Alpha CV?|SX Ari)\b")
    if x >= 35 and has(changes, r"\b(RS|BY)\b"):
        traits["spots"] = 1
        turns = turns or period(r"\b(RS|BY)\b")
    if turns and 0.2 < turns < 1000:
        traits["turns"] = turns
    # Around Sheliak, the gas goes round its companion.
    if 8 <= x < 23 and not has(changes, r"\bEB\b") and (has(changes, r"\bGamma Cas\b") or has(spectra, r"[Ss]hell star|\bBe star|emission.line star|classified [^.]*\bB[\d./\-]+[IVab:/\-+]*n*e")):
        traits["disc"] = 1
    if swings := period(r"\b(Beta C|Delta Sct)\b(?!\?| type\?)"):
        if swings < 2:
            traits["ripples"] = swings
    for note in changes:
        if found := re.search(rf"{SWELLS}(.*)", note):
            bright, days = re.search(rf"{NUMBER} - {NUMBER}:?[VvBbpy]", found[2]), re.search(rf"\b{NUMBER}:?d\b", found[2])
            days = float(days[1]) if days else 0
            if bright and (days > 0.3 or (x >= 45 and not days)):
                traits["swells"] = [float(f"{days:.4g}"), round(float(bright[2]) - float(bright[1]), 2)]
                break
    if pair := companion(of("Spectroscopic binaries", "Variability", "Spectra"), int(row.get("HD", 0)), mass, absolute, twin):
        traits["pair"] = pair
    return traits
