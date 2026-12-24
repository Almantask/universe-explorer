"""Writes how far sea level lies above or below the smooth ellipsoid that satellites measure from.

Google's 3D tiles count heights from that ellipsoid, everything else in the app from sea level.
In Amsterdam the two are 43 metres apart. The file has one number every half a degree, in
centimetres, from the north pole down and from Greenwich to the east.
"""
import io
import urllib.request
import zipfile

import numpy as np

from common import DATA, ROOT

# The EGM96 model of NASA and the US National Geospatial-Intelligence Agency, as repacked for GeographicLib.
URL = "https://sourceforge.net/projects/geographiclib/files/geoids-distrib/egm96-15.zip/download"
SOURCE = DATA / "sea-level/egm96-15.zip"
PUBLIC = ROOT / "apps/web/public/sea-level.bin"
WIDTH, ROWS = 1440, 721


def main() -> None:
    if not SOURCE.exists():
        SOURCE.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(URL, timeout=60) as response:
            SOURCE.write_bytes(response.read())
    packed = zipfile.ZipFile(io.BytesIO(SOURCE.read_bytes())).read("geoids/egm96-15.pgm")
    head = packed[: -WIDTH * ROWS * 2].decode("latin1")
    offset, scale = (float(head.split(f"# {word} ")[1].split("\n")[0]) for word in ("Offset", "Scale"))
    metres = np.frombuffer(packed[-WIDTH * ROWS * 2 :], ">u2").reshape(ROWS, WIDTH) * scale + offset
    np.round(metres[::2, ::2] * 100).astype("<i2").tofile(PUBLIC)
    at = lambda latitude, longitude: metres[round((90 - latitude) * 4), round(longitude * 4) % WIDTH]
    print(f"{metres.min():.1f} to {metres.max():.1f} m, Amsterdam {at(52.37, 4.9):.1f} m, Vilnius {at(54.69, 25.28):.1f} m, {PUBLIC.stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
