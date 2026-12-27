"""Reads parts of large scans: of cells, whole organs and brain tissue over the network, and from files of microscopes."""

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
BOXES = DATA / "phase14"
ORGANELLES = "https://janelia-cosem-datasets.s3.amazonaws.com"
ORGANS = "https://storage.googleapis.com/ucl-hip-ct-35a68e99feaae8932b1d44da0358940b"
CORTEX = "https://storage.googleapis.com/h01-release/data/20210601/4nm_raw"
FROZEN = "https://cryoet-data-portal-public.s3.amazonaws.com"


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


def blocks_of(low, high, sides):
    """The numbers of all blocks that a box touches."""
    return np.stack(np.meshgrid(*[np.arange(a // side, (b - 1) // side + 1) for a, b, side in zip(low, high, sides)], indexing="ij"), -1).reshape(-1, 3).tolist()


def put(out, low, values, start):
    """Copies the part of a block that begins at `start` and lies in the box that begins at `low`."""
    first = [max(a, b) for a, b in zip(start, low)]
    last = [min(a + side, b + size) for a, side, b, size in zip(start, values.shape, low, out.shape)]
    if all(a < b for a, b in zip(first, last)):
        out[tuple(slice(a - c, b - c) for a, b, c in zip(first, last, low))] = values[tuple(slice(a - c, b - c) for a, b, c in zip(first, last, start))]


def organ(name, level, low=(0, 0, 0), high=None):
    """
    A box out of a scan of the Human Organ Atlas, from the voxel `low` up to `high`, both as z, y, x. Level 0 is
    the sharpest, and each next one has half as many voxels along every side. The box is kept in data/phase14.
    """
    from numcodecs import Blosc

    zarr = name.endswith(".zarr")
    base = f"{ORGANS}/{name}/{level if zarr else f's{level}'}"
    about = json.loads(fetch(f"{base}/{'.zarray' if zarr else 'attributes.json'}"))
    # Both keep x, y and z in this order.
    size, sides = (about["shape"], about["chunks"]) if zarr else (about["dimensions"], about["blockSize"])
    high = [min(int(end), most) for end, most in zip(high or size[::-1], size[::-1])]
    low = [max(0, int(at)) for at in low]
    path = BOXES / "organs" / f"{name.replace('/', '_')}-{level}-{'-'.join(map(str, (*low, *high)))}.npy"
    if path.exists():
        return np.load(path)
    codec = Blosc()
    out = np.zeros([b - a for a, b in zip(low, high)], np.uint16)

    def one(block):
        packed = fetch(f"{base}/{'/'.join(map(str, block[::-1]))}")
        if packed is None:
            return
        if zarr:
            values = np.frombuffer(codec.decode(packed), "<u2").reshape(sides).transpose(2, 1, 0)
        else:
            count = struct.unpack(">H", packed[2:4])[0]
            shape = struct.unpack(f">{count}I", packed[4 : 4 + 4 * count])[::-1]
            values = np.frombuffer(codec.decode(packed[4 + 4 * count :]), ">u2").reshape(shape)
        put(out, low, values, [at * side for at, side in zip(block, sides[::-1])])

    with ThreadPoolExecutor(12) as pool:
        list(pool.map(one, blocks_of(low, high, sides[::-1])))
    path.parent.mkdir(parents=True, exist_ok=True)
    np.save(path, out)
    return out


def cortex(level, low, high):
    """
    A box out of the scan of a cubic millimetre of human brain, from the voxel `low` up to `high`, as z, y, x.
    Slices are 33 nm apart. Pixels are 4 nm wide in level 0, and twice as wide in each next one, which from some
    level on also puts slices together: `cortex_scales` says how.
    """
    import io

    from PIL import Image

    scale = cortex_scales()[level]
    sides, size, how = scale["chunk_sizes"][0][::-1], scale["size"][::-1], scale["sharding"]
    low, high = [int(at) for at in low], [min(int(end), most) for end, most in zip(high, size)]
    path = BOXES / "cortex" / f"s{level}-{'-'.join(map(str, (*low, *high)))}.npy"
    if path.exists():
        return np.load(path)
    # Blocks are numbered by weaving the bits of their three numbers together, as long as a side has any left.
    grid = [-(-most // side) for most, side in zip(size, sides)][::-1]
    bits = [int(count - 1).bit_length() for count in grid]

    def number(block):
        code, at = 0, 0
        for bit in range(max(bits)):
            for axis, value in enumerate(block[::-1]):
                if bit < bits[axis]:
                    code |= (value >> bit & 1) << at
                    at += 1
        return code

    def part(url, first, length):
        request = urllib.request.Request(url, headers={"User-Agent": "data-pipeline/1.0", "Range": f"bytes={first}-{first + length - 1}"})
        for _ in range(5):
            try:
                with urllib.request.urlopen(request, timeout=30) as answer:
                    return answer.read()
            except urllib.error.HTTPError as error:
                if error.code in (403, 404):
                    return None
            except OSError:
                pass
        raise SystemExit(f"No answer from {url}")

    index = {}
    assert how["hash"] == "identity"

    def lists(shard, group):
        """Which blocks a group of a shard has, where each begins, and how long it is."""
        url = f"{CORTEX}/{scale['key']}/{shard:0{-(-how['shard_bits'] // 4)}x}.shard"
        head = 16 << how["minishard_bits"]
        where = part(url, group * 16, 16)
        if where is None:
            return url, {}
        first, last = struct.unpack("<2Q", where)
        if first == last:
            return url, {}
        packed = part(url, head + first, last - first)
        rows = np.frombuffer(gzip.decompress(packed) if how.get("minishard_index_encoding") == "gzip" else packed, "<u8").reshape(3, -1)
        ids = np.cumsum(rows[0])
        starts = np.cumsum(rows[1]) + np.concatenate([[0], np.cumsum(rows[2])[:-1]]).astype(np.uint64)
        return url, {int(a): (head + int(b), int(c)) for a, b, c in zip(ids, starts, rows[2])}

    out = np.zeros([b - a for a, b in zip(low, high)], np.uint8)
    wanted = {}
    for block in blocks_of(low, high, sides):
        code = number(block)
        shifted = code >> how["preshift_bits"]
        group = shifted & (1 << how["minishard_bits"]) - 1
        wanted.setdefault((shifted >> how["minishard_bits"] & (1 << how["shard_bits"]) - 1, group), []).append((code, block))

    def one(job):
        url, code, block = job
        found = index[url, code] if (url, code) in index else None
        if not found:
            return
        picture = np.asarray(Image.open(io.BytesIO(part(url, *found))).convert("L"))
        start = [at * side for at, side in zip(block, sides)]
        shape = [min(side, most - at) for side, most, at in zip(sides, size, start)]
        put(out, low, picture.reshape(shape), start)

    with ThreadPoolExecutor(12) as pool:
        for (url, known), blocks in zip(pool.map(lambda key: lists(*key), wanted), wanted.values()):
            for code, block in blocks:
                index[url, code] = known.get(code)
                index.setdefault("jobs", []).append((url, code, block))
        list(pool.map(one, index.pop("jobs", [])))
    path.parent.mkdir(parents=True, exist_ok=True)
    np.save(path, out)
    return out


def cortex_scales():
    return json.loads(fetch(f"{CORTEX}/info"))["scales"]


def frozen(name, level, low, high):
    """
    A box out of a tomogram of something frozen on the CryoET Data Portal, from the voxel `low` up to `high`, both as z, y, x.
    `name` is its folder there. Level 0 is the sharpest, and each next one has half as many voxels along every side. The box
    is kept in data/phase14.
    """
    from numcodecs import get_codec

    base = f"{FROZEN}/{name}/{level}"
    path = BOXES / "tomograms" / f"{name.split('/')[-1]}-{level}-{'-'.join(map(str, (*low, *high)))}.npy"
    if path.exists():
        return np.load(path)
    about = json.loads(fetch(f"{base}/.zarray"))
    codec, sides = get_codec(about["compressor"]), about["chunks"]
    high = [min(end, size) for end, size in zip(high, about["shape"])]
    out = np.zeros([b - a for a, b in zip(low, high)], np.float32)

    def one(block):
        packed = fetch(f"{base}/{'/'.join(map(str, block))}")
        if packed is not None:
            put(out, low, np.frombuffer(codec.decode(packed), about["dtype"]).reshape(sides), [at * side for at, side in zip(block, sides)])

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(one, blocks_of(low, high, sides)))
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
