"""Folders and downloads shared by every step."""
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).parent.parent
DATA = ROOT / "data"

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
