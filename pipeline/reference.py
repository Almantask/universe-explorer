"""Works out where bright stars and planets stand in the sky with astropy, for the app's tests to compare against.

This shares nothing with stars.py or the app: star positions come from the official
list of names, their motions from Hipparcos as published, and everything after that is astropy.
"""
import json
import re

import astropy.units as u
import numpy as np
from astropy.coordinates import AltAz, Distance, EarthLocation, SkyCoord, get_body, solar_system_ephemeris
from astropy.io import fits
from astropy.time import Time

from common import DATA, ROOT

OUT = ROOT / "packages/layers/test/sky.json"
PLACES = [
    ("Amsterdam", 52.36936, 4.90122, "2026-12-23T22:00:00"),
    ("Sydney", -33.8568, 151.2153, "2027-07-01T11:30:00"),
]
BODIES = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune"]
FAINTEST = 3.5


def named_stars():
    motion = {}
    for path in sorted((DATA / "stars").glob("hipparcos-*.fits")):
        with fits.open(path) as file:
            for row in file[1].data:
                motion[int(row["hip"])] = (float(row["pm_ra"]), float(row["pm_de"]), float(row["plx"]))
    for line in (DATA / "stars/names.txt").read_text(encoding="utf-8").splitlines():
        date = re.search(r"\s\d{4}-\d{2}-\d{2}", line)
        if line[:1] in "#$" or not date:
            continue
        magnitude, _, hip, _, ra, dec = line[: date.start()].split()[-6:]
        if hip.isdigit() and int(hip) in motion and float(magnitude) < FAINTEST and motion[int(hip)][2] > 0.5:
            yield line[18:36].strip(), float(ra), float(dec), *motion[int(hip)]


def main():
    names, ra, dec, pm_ra, pm_dec, parallax = zip(*named_stars())
    stars = SkyCoord(
        ra=ra * u.deg, dec=dec * u.deg, pm_ra_cosdec=pm_ra * u.mas / u.yr, pm_dec=pm_dec * u.mas / u.yr,
        distance=Distance(parallax=parallax * u.mas), radial_velocity=np.zeros(len(ra)) * u.km / u.s, obstime=Time("J2000"),
    )
    skies = []
    for place, latitude, longitude, moment in PLACES:
        time = Time(moment, scale="utc", location=EarthLocation(lat=latitude * u.deg, lon=longitude * u.deg))
        frame = AltAz(obstime=time, location=time.location)
        seen = stars.apply_space_motion(new_obstime=time).transform_to(frame)
        with solar_system_ephemeris.set("builtin"):
            bodies = {body: get_body(body, time, time.location).transform_to(frame) for body in BODIES}
        skies.append({
            "place": place, "latitude": latitude, "longitude": longitude, "time": moment + "Z",
            # Altitude and azimuth in degrees, azimuth from north through east, as if there were no air.
            "stars": {name: [round(a, 5), round(z, 5)] for name, a, z in zip(names, seen.alt.deg.tolist(), seen.az.deg.tolist())},
            "bodies": {body: [round(float(at.alt.deg), 5), round(float(at.az.deg), 5)] for body, at in bodies.items()},
        })
    OUT.write_text(json.dumps(skies, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(names)} stars and {len(BODIES)} bodies from {len(PLACES)} places")


if __name__ == "__main__":
    main()
