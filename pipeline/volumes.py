"""Reads parts of large scans: from OpenOrganelle over the network, and from files of microscopes."""

import gzip
import json
import re
import struct
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from common import DATA

SCANS = DATA / "phase9"
ORGANELLES = "https://janelia-cosem-datasets.s3.amazonaws.com"


def fetch(url):
    """What is at an address, or None where a scan has nothing."""
    for _ in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "data-pipeline/1.0"}), timeout=30) as answer:
                return answer.read()
        except urllib.error.HTTPError as error:
            if error.code in (403, 404):
                return None
        except OSError:
            pass
    raise SystemExit(f"No answer from {url}")


def organelle(name, level, low, high, original=False):
    """
    A box out of a scan on OpenOrganelle, from the voxel `low` up to `high`, both as z, y, x. Level 0 is the
    sharpest, and each next one has half as many voxels along every side. `original` is for the greys as they
    were measured, where the copy with fewer of them is too coarse. The box is kept in data/phase9.
    """
    low, high = [int(at) for at in low], [int(at) for at in high]
    path = SCANS / "organelles" / f"{name}{'-original' if original else ''}-s{level}-{'-'.join(map(str, (*low, *high)))}.npy"
    if path.exists():
        return np.load(path)
    if original:
        base = f"{ORGANELLES}/{name}/{name}.n5/em/fibsem-uint16/s{level}"
        about = json.loads(fetch(f"{base}/attributes.json"))
        shape, sides = about["dimensions"][::-1], about["blockSize"][::-1]
    else:
        from numcodecs import get_codec

        base = f"{ORGANELLES}/{name}/{name}.zarr/recon-1/em/fibsem-uint8/s{level}"
        about = json.loads(fetch(f"{base}/.zarray"))
        codec, shape, sides = get_codec(about["compressor"]), about["shape"], about["chunks"]
    high = [min(end, size) for end, size in zip(high, shape)]
    out = np.zeros([b - a for a, b in zip(low, high)], np.uint16 if original else np.uint8)

    def one(block):
        packed = fetch(f"{base}/{'/'.join(map(str, block[::-1] if original else block))}")
        if packed is None:
            return
        if original:
            # A block starts with how many sides it has, and how long they are. The last ones are cut short.
            count = struct.unpack(">H", packed[2:4])[0]
            size = struct.unpack(f">{count}I", packed[4 : 4 + 4 * count])[::-1]
            values = np.zeros(sides, np.uint16)
            values[tuple(slice(0, side) for side in size)] = np.frombuffer(gzip.decompress(packed[4 + 4 * count :]), ">u2").reshape(size)
        else:
            values = np.frombuffer(codec.decode(packed), np.uint8).reshape(sides)
        start = [at * side for at, side in zip(block, sides)]
        first = [max(a, b) for a, b in zip(start, low)]
        last = [min(a + side, b) for a, side, b in zip(start, sides, high)]
        out[tuple(slice(a - c, b - c) for a, b, c in zip(first, last, low))] = values[tuple(slice(a - c, b - c) for a, b, c in zip(first, last, start))]

    blocks = np.stack(np.meshgrid(*[np.arange(a // side, (b - 1) // side + 1) for a, b, side in zip(low, high, sides)], indexing="ij"), -1).reshape(-1, 3)
    with ThreadPoolExecutor(12) as pool:
        list(pool.map(one, blocks.tolist()))
    path.parent.mkdir(parents=True, exist_ok=True)
    np.save(path, out)
    return out


def tomogram(path, share, slices):
    """Neighbouring slices of a map from the EM Data Bank, `share` of the way through it, together. And how wide a voxel is, in micrometres."""
    with gzip.open(path) as file:
        head = file.read(1024)
        columns, rows, pages, mode = struct.unpack("<4i", head[:16])
        width = struct.unpack("<f", head[40:44])[0] / struct.unpack("<i", head[28:32])[0]
        extra = struct.unpack("<i", head[92:96])[0]
        kind = {0: np.int8, 1: np.dtype("<i2"), 2: np.dtype("<f4"), 6: np.dtype("<u2")}[mode]
        size = columns * rows * np.dtype(kind).itemsize
        file.seek(1024 + extra + int(pages * share) * size)
        return np.frombuffer(file.read(size * slices), kind).reshape(slices, rows, columns).astype(np.float32), width * 1e-4


def probe(data, channel):
    """One channel of a file from a Bruker atomic force microscope, and how wide it is in micrometres."""
    head = data[: data.index(b"File list end")].decode("latin1")
    for part in re.split(r"\\\*", head)[1:]:
        def value(key):
            return re.search(r"\\" + key + r": ([^\r\n]+)", part).group(1)

        if part.startswith("Ciao image list") and f'"{channel}"' in part:
            across, down, start, length = (int(value(key)) for key in ("Samps/line", "Number of lines", "Data offset", "Data length"))
            kind = {2: "<i2", 4: "<i4"}[length // (across * down)]
            image = np.frombuffer(data[start : start + length], kind).reshape(down, across)[::-1].astype(np.float32)
            return image, float(value("Scan Size").split()[0])
    raise ValueError(f"No channel {channel}")
