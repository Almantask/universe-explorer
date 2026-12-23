"""Places, map tiles and downloads shared by every step."""
import math
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).parent.parent
DATA = ROOT / "data"
PUBLIC = ROOT / "apps/web/public/cities"

# West, south, east, north, in degrees.
CITIES = {
    "amsterdam": {
        "name": "Amsterdam",
        "bounds": (4.84, 52.345, 4.95, 52.395),
        # The Rembrandt House, where the painter lived from 1639 to 1658.
        "home": {"title": "the Rembrandt House", "latitude": 52.36936, "longitude": 4.90122},
    },
    "vilnius": {
        "name": "Vilnius",
        "bounds": (25.20, 54.65, 25.36, 54.73),
        # Where Lithuania's independence was signed in 1918.
        "home": {"title": "the House of Signatories", "latitude": 54.68229, "longitude": 25.28930},
    },
    "birstonas": {
        "name": "Birštonas",
        "bounds": (23.995, 54.585, 24.065, 54.625),
        # In the middle of the spa town, a short walk from the river.
        "home": {"title": "St Anthony's Church", "latitude": 54.60155, "longitude": 24.03394},
    },
    "plunge": {
        "name": "Plungė",
        "bounds": (21.79, 55.89, 21.885, 55.935),
        # The manor of the Oginski family, now the Samogitian Art Museum.
        "home": {"title": "the Oginski Palace", "latitude": 55.91801, "longitude": 21.84455},
    },
}

FILE_LEVEL = 14
BLOCK_LEVEL = 16


def to_map(longitude, latitude):
    """Position on the square world map, 0 to 1, y pointing south. Works on numbers only."""
    return longitude / 360 + 0.5, 0.5 - math.asinh(math.tan(math.radians(latitude))) / (2 * math.pi)


def from_map(u, v):
    return (u - 0.5) * 360, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * v))))


def tiles_over(bounds, level):
    west, south, east, north = bounds
    (x0, y0), (x1, y1) = to_map(west, north), to_map(east, south)
    n = 2**level
    return [(x, y) for x in range(int(x0 * n), int(x1 * n) + 1) for y in range(int(y0 * n), int(y1 * n) + 1)]


_opener = urllib.request.build_opener()
# Some servers refuse Python's default name.
_opener.addheaders = [("User-Agent", "map-data-pipeline/1.0")]


def download(url: str, path: Path, attempts=4) -> Path | None:
    """Fetch once and keep it. None if the server says there is nothing there."""
    if path.exists():
        return path if path.stat().st_size else None
    path.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(attempts):
        try:
            with _opener.open(url, timeout=60) as response:
                body = response.read()
            partial = path.with_name(path.name + ".part")
            partial.write_bytes(body)
            partial.replace(path)
            return path
        except urllib.error.HTTPError as error:
            if error.code == 404:
                path.write_bytes(b"")
                return None
            failure = error
        except OSError as error:
            failure = error
        time.sleep(2**attempt)
    raise RuntimeError(f"{url}: {failure}")


def download_all(items, workers=6):
    """Fetch many (url, path) pairs, a few at a time so as not to burden anyone's server."""
    with ThreadPoolExecutor(workers) as pool:
        return list(pool.map(lambda item: download(*item), items))
