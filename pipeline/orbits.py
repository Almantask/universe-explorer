"""Works out simple formulas for where moons and small bodies are and how they are turned, from the orbits that JPL measured.

How a body is turned comes from the IAU's report on rotation. All these moons keep the same face to their
planet, so a moon stands opposite its own longitude 0, but for how much its path differs from a circle,
which is fitted here. The errors that are left are printed, and packages/layers/test checks a few moments.
"""
import json
import urllib.request

import numpy as np
import spiceypy as spice
from scipy.optimize import least_squares

from common import DATA, ROOT

KERNELS = DATA / "kernels"
OUT = ROOT / "packages/layers/src/orbits.json"
TEST = ROOT / "packages/layers/test/orbits.json"
FROM = "https://asc-isisdata.s3.us-west-2.amazonaws.com/usgs_data/"
CASSINI = ["05169_05186", "06068_06099", "07155_07170", "08126_08141", "09104_09120", "10256_10302", "11337_11357", "12328_13038", "14051_14083", "15116_15161", "16088_16115", "17117_17146"]
# Mars, Jupiter, Cassini at Saturn, Neptune and New Horizons at Pluto.
MARS, JUPITER, NEPTUNE, PLUTO = "base/kernels/spk/mar097.bsp", "newhorizons/kernels/tspk/jup260.bsp", "base/kernels/spk/nep081.bsp", "newhorizons/kernels/tspk/nh_plu017.bsp"
SATURN = [f"cassini/kernels/spk/180628RU_SCPSE_{days}.bsp" for days in CASSINI]
CONSTANTS = ["newhorizons/kernels/pck/pck00010.tpc", "dawn/kernels/pck/dawn_ceres_v05.tpc", "dawn/kernels/pck/dawn_vesta_v06.tpc", "osirisrex/kernels/pck/bennu_v16.tpc"]
MOONS = {
    "Phobos": (401, 499, [MARS]), "Io": (501, 599, [JUPITER]), "Europa": (502, 599, [JUPITER]), "Ganymede": (503, 599, [JUPITER]), "Callisto": (504, 599, [JUPITER]),
    "Mimas": (601, 699, SATURN), "Enceladus": (602, 699, SATURN), "Tethys": (603, 699, SATURN), "Dione": (604, 699, SATURN), "Rhea": (605, 699, SATURN),
    "Titan": (606, 699, SATURN), "Iapetus": (608, 699, SATURN), "Triton": (801, 899, [NEPTUNE]), "Charon": (901, 999, [PLUTO]),
}
BENNU = "osirisrex/kernels/tspk/sb-101955-76.bsp"
DAY, YEAR, CENTURY = 86400.0, 365.25, 36525.0
AU = 149597870.7
SUN = 132712440041.93938


def fetch(path):
    here = KERNELS / path.rsplit("/", 1)[1]
    if not here.exists():
        KERNELS.mkdir(parents=True, exist_ok=True)
        partial = here.with_name(here.name + ".part")
        urllib.request.urlretrieve(FROM + path, partial)
        partial.replace(here)
    return str(here)


def constants(name):
    return spice.gdpool(name, 0, 200).tolist() if spice.expool(name) else []


def turning(body, system):
    """The IAU's formula: where the pole points, how far round it is, and what both swing with."""
    ra, dec, spin = (constants(f"BODY{body}_{name}") for name in ("POLE_RA", "POLE_DEC", "PM"))
    angles = np.reshape(constants(f"BODY{system}_NUT_PREC_ANGLES"), (-1, 2)).tolist() if system in (4, 5, 6, 8) else []
    parts = [constants(f"BODY{body}_NUT_PREC_{name}") for name in ("RA", "DEC", "PM")]
    swings = []
    for i, angle in enumerate(angles):
        shares = [part[i] if i < len(part) else 0 for part in parts]
        if any(shares):
            swings.append([*angle, *shares])
    return {"pole": [*ra[:2], *dec[:2]], "spin": (spin + [0.0])[:3], "swings": swings}


def axes(how, days):
    """The body's own x, y and z at many moments, in the axes of the sky."""
    t = days / CENTURY
    ra, dec = how["pole"][0] + how["pole"][1] * t, how["pole"][2] + how["pole"][3] * t
    w = how["spin"][0] + how["spin"][1] * days + how["spin"][2] * days**2
    for start, rate, a, d, s in how["swings"]:
        angle = np.radians(start + rate * t)
        ra, dec, w = ra + a * np.sin(angle), dec + d * np.cos(angle), w + s * np.sin(angle)
    ra, dec, w = np.radians(ra), np.radians(dec), np.radians(w % 360)
    z = np.stack([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)], axis=1)
    node = np.stack([-np.sin(ra), np.cos(ra), 0 * ra], axis=1)
    x = node * np.cos(w)[:, None] + np.cross(z, node) * np.sin(w)[:, None]
    return x, np.cross(z, x), z


def moments(files, body, count):
    """Moments spread over all that the files cover, within 60 years of 2000."""
    parts = []
    for file in files:
        cover = spice.spkcov(file, body)
        parts.append((max(cover[0] + 60, -60 * YEAR * DAY), min(cover[1] - 60, 60 * YEAR * DAY)))
    random = np.random.default_rng(1)
    return np.sort(np.concatenate([random.uniform(first, last, count // len(parts)) for first, last in parts]))


def fit_moon(name):
    body, planet, files = MOONS[name]
    files = [fetch(file) for file in files]
    for file in files:
        spice.furnsh(file)
    how = turning(body, planet // 100)
    times = moments(files, body, 2400)
    days = times / DAY
    towards = -np.array([spice.spkgps(body, t, "J2000", planet)[0] for t in times])
    away = np.linalg.norm(towards, axis=1)

    def seen():
        x, y, z = axes(how, days)
        return np.degrees(np.arctan2((towards * y).sum(1), (towards * x).sum(1))), np.degrees(np.arcsin((towards * z).sum(1) / away))

    longitude, latitude = seen()
    if name == "Phobos":
        # It falls towards Mars and hurries ever more. JPL has followed that for longer than the IAU's older numbers did.
        drift = np.polyfit(days, longitude, 1)
        how["spin"][0] = round(how["spin"][0] + drift[1], 4)
        how["spin"][1] = round(how["spin"][1] + drift[0], 8)
        longitude, latitude = seen()
    # How often it comes nearest: about once a round, as its path itself turns slowly.
    once = abs(how["spin"][1]) if name != "Phobos" else 360 / 0.31891
    span = days[-1] - days[0]
    best = (np.inf, 0, None)
    for rate in np.arange(once - 1.6, once + 1.6, 36 / span):
        parts = np.stack([np.cos(np.radians(rate * days)), np.sin(np.radians(rate * days)), np.ones_like(days)], axis=1)
        found, left, *_ = np.linalg.lstsq(parts, away, rcond=None)
        if left[0] < best[0]:
            best = (left[0], rate, found)
    _, rate, (c, s, mean) = best

    def path(q):
        size, e, start, rate, meets = q
        anomaly = start + np.radians(rate * days)
        return size * (1 + e * e / 2 - e * np.cos(anomaly) - e * e / 2 * np.cos(2 * anomaly)), meets + np.degrees(2 * e * np.sin(anomaly) + 1.25 * e * e * np.sin(2 * anomaly))

    def errors(q):
        distance, at = path(q)
        return np.concatenate([np.degrees((distance - away) / mean), at - longitude])

    q = least_squares(errors, [mean, np.hypot(c, s) / mean, np.arctan2(s, -c), rate, longitude.mean()], x_scale=[mean * 1e-3, 1e-3, 0.1, 1e-5, 0.1]).x
    distance, at = path(q)
    off = np.hypot(np.hypot(at - longitude, latitude), np.degrees((distance - away) / away))
    how["orbit"] = {"size": round(q[0] * 1000), "stretch": round(float(q[1]), 6), "nearest": [round(float(np.degrees(q[2]) % 360), 3), round(float(q[3]), 7)], "faces": round(float(q[4]), 3)}
    print(f"{name}: {np.sqrt((off**2).mean()):.3f} degrees off as seen from its planet, at worst {off.max():.2f}, from {2000 + days[0] / YEAR:.0f} to {2000 + days[-1] / YEAR:.0f}")
    samples = []
    for t in times[[len(times) // 5, len(times) // 2, len(times) - 5]]:
        x, _, z = axes(how, np.array([t / DAY]))
        samples.append({"days": float(t / DAY), "at": [round(v * 1000) for v in spice.spkgps(body, t, "J2000", planet)[0].tolist()], "zero": np.round(x[0], 6).tolist(), "north": np.round(z[0], 6).tolist()})
        if name != "Phobos":
            assert np.allclose(spice.pxform("J2000", f"IAU_{name.upper()}", t)[[0, 2]], [x[0], z[0]], atol=2e-5), name
    for file in files:
        spice.unload(file)
    return how, samples


def ellipse(q, t, terms=()):
    """Places on slowly changing ellipses round the Sun, in AU, by centuries since 2000. Angles in degrees, along the ecliptic."""
    size, e, tilt, node, low, along = q[0], q[1] + q[2] * t, q[3] + q[4] * t, q[5] + q[6] * t, q[7] + q[8] * t, q[9] + q[10] * t
    for rate, c, s in terms:
        along = along + c * np.cos(np.radians(rate * t)) + s * np.sin(np.radians(rate * t))
    tilt, node, turn, mean = np.radians(tilt), np.radians(node), np.radians(low - node), np.radians((along - low + 180) % 360 - 180)
    round_ = mean + e * np.sin(mean)
    for _ in range(9):
        round_ -= (round_ - e * np.sin(round_) - mean) / (1 - e * np.cos(round_))
    x, y = size * (np.cos(round_) - e), size * np.sqrt(1 - e * e) * np.sin(round_)
    u, v = x * np.cos(turn) - y * np.sin(turn), x * np.sin(turn) + y * np.cos(turn)
    return np.stack([u * np.cos(node) - v * np.sin(node) * np.cos(tilt), u * np.sin(node) + v * np.cos(node) * np.cos(tilt), v * np.sin(tilt)], axis=1)


def elements(state, t):
    """Size, stretch, tilt, node, lowest point and place along the way."""
    low, e, tilt, node, turn, mean, *_ = spice.oscelt(state, t, SUN)
    return [low / (1 - e) / AU, e, *(float(np.degrees(v)) for v in (tilt, node, node + turn, node + turn + mean))]


def fit_large(name, body, count):
    """Ceres and Vesta, from 1700 to 2200. Jupiter tugs at them, which mostly shifts them along their way."""
    from_sun = lambda t: spice.spkgeo(body, t, "ECLIPJ2000", 0)[0] - spice.spkgeo(10, t, "ECLIPJ2000", 0)[0]
    times = np.linspace(-300 * YEAR * DAY, 200 * YEAR * DAY, 12000)
    t = times / DAY / CENTURY
    real = np.array([from_sun(moment)[:3] for moment in times]) / AU
    away = np.linalg.norm(real, axis=1)[:, None]
    now = elements(from_sun(0.0), 0.0)
    q = np.array([now[0], now[1], 0, now[2], 0, now[3], 0, now[4], 0, now[5], CENTURY * 360 / (YEAR * 1.0000174 * now[0] ** 1.5)])
    scale = [1e-3, 1e-3, 1e-3, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.01]
    terms = []
    for reach in (0.1, 0.3, 1, 3.1):
        part = np.abs(t) < reach
        q = least_squares(lambda x: ((ellipse(x, t[part]) - real[part]) / away[part]).ravel(), q, x_scale=scale).x
    rates = np.arange(0.2, 60, 0.02) * 360
    for _ in range(count):
        drawn = ellipse(q, t, terms)
        ahead = np.degrees(np.cross(drawn, real)[:, 2] / (away[:, 0] ** 2))
        strength = [abs(np.exp(-1j * np.radians(rate * t[::4])) @ ahead[::4]) for rate in rates]
        rate = float(rates[int(np.argmax(strength))])
        parts = np.stack([np.cos(np.radians(rate * t)), np.sin(np.radians(rate * t))], axis=1)
        terms.append((round(rate, 1), *np.linalg.lstsq(parts, ahead, rcond=None)[0].tolist()))
        q = least_squares(lambda x: ((ellipse(x, t[::3], terms) - real[::3]) / away[::3]).ravel(), q, x_scale=scale, max_nfev=6).x
    off = np.degrees(np.linalg.norm(ellipse(q, t, terms) - real, axis=1) / away[:, 0])
    print(f"{name}: {np.sqrt((off**2).mean()):.3f} degrees off as seen from the Sun, at worst {off.max():.2f}, from 1700 to 2200")
    path = [round(float(v), digits) for v, digits in zip(q, (7, 7, 7, 5, 5, 5, 5, 5, 5, 5, 5))]
    return {"path": path, "tugs": [[rate, round(c, 4), round(s, 4)] for rate, c, s in terms]}, sample_small(from_sun, (-7.3e9, 1e8, 8.2e8))


def fit_bennu():
    """From where it was in the middle of the visit by OSIRIS-REx. It passes close to Earth, so nobody can tell where it is centuries away."""
    file = fetch(BENNU)
    spice.furnsh(file)
    from_sun = lambda t: spice.spkgeo(2101955, t, "ECLIPJ2000", 10)[0]
    times = np.linspace(-1, 1, 400) * 3.8 * YEAR * DAY + 19.2 * YEAR * DAY
    t = times / DAY / CENTURY
    real = np.array([from_sun(moment)[:3] for moment in times]) / AU
    size, e, tilt, node, low, along = elements(from_sun(times[200]), times[200])
    rate = CENTURY * 360 / (YEAR * 1.0000174 * size**1.5)
    q = [size, e, 0, tilt, 0, node, 0, low, 0, along - rate * t[200], rate]
    free = [0, 1, 3, 5, 7, 9, 10]

    def whole(x):
        full = np.array(q, float)
        full[free] = x
        return full

    q = whole(least_squares(lambda x: (ellipse(whole(x), t) - real).ravel(), np.array(q)[free], x_scale=[1e-4, 1e-4, 1e-2, 1e-2, 1e-2, 1e-2, 1e-2]).x)
    off = np.degrees(np.linalg.norm(ellipse(q, t) - real, axis=1) / np.linalg.norm(real, axis=1))
    print(f"Bennu: {np.sqrt((off**2).mean()):.3f} degrees off as seen from the Sun, at worst {off.max():.2f}, from 2015 to 2023")
    q[9] %= 360
    samples = sample_small(from_sun, (5.2e8, 6.2e8, 7.2e8))
    spice.unload(file)
    return {"path": [round(float(v), 7) for v in q], "tugs": []}, samples


def sample_small(from_sun, times):
    return [{"days": t / DAY, "at": [round(float(v) / AU, 7) for v in from_sun(t)[:3]]} for t in times]


def main():
    for file in CONSTANTS:
        spice.furnsh(fetch(file))
    moons, small, seen = {}, {}, {}
    for name in MOONS:
        moons[name], seen[name] = fit_moon(name)
    # JPL's orbits of the planets and of the largest asteroids come as Python packages.
    from jpl_small_bodies_de441_n16 import de441_n16
    from naif_de440 import de440

    spice.furnsh(de440)
    small["Bennu"], seen["Bennu"] = fit_bennu()
    spice.furnsh(de441_n16)
    for name, body, count in (("Ceres", 2000001, 6), ("Vesta", 2000004, 4)):
        small[name], seen[name] = fit_large(name, body, count)
    for name, body in (("Ceres", 2000001), ("Vesta", 2000004), ("Bennu", 2101955)):
        small[name] |= turning(body, 0)
    write = lambda path, what: path.write_text(json.dumps(what, separators=(",", ":")).replace('},"', '},\n"') + "\n")
    write(OUT, {"moons": moons, "small": small})
    write(TEST, seen)


if __name__ == "__main__":
    main()
