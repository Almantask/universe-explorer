"""Reads the large maps of whole worlds that the US Geological Survey keeps as uncompressed TIFF files."""
import struct

import numpy as np

KINDS = {1: "B", 3: "H", 4: "I", 12: "d", 16: "Q"}
WANTED = (256, 257, 258, 259, 273, 277, 284, 339)


def open_map(path):
    """The pixels as (bands, rows, columns), read from disk only where they are used."""
    with open(path, "rb") as file:
        head = file.read(16)
        order = "<" if head[:2] == b"II" else ">"
        big = struct.unpack(order + "H", head[2:4])[0] == 43
        file.seek(struct.unpack(order + ("Q" if big else "I"), head[8:16] if big else head[4:8])[0])
        count = struct.unpack(order + ("Q" if big else "H"), file.read(8 if big else 2))[0]
        size, start = (20, 12) if big else (12, 8)
        directory = file.read(count * size)
        tags = {}
        for i in range(count):
            entry = directory[i * size : (i + 1) * size]
            tag, kind, number = struct.unpack(order + ("HHQ" if big else "HHI"), entry[:start])
            if tag not in WANTED or kind not in KINDS:
                continue
            length = struct.calcsize(order + KINDS[kind]) * number
            value = entry[start:]
            if length > len(value):
                file.seek(struct.unpack(order + ("Q" if big else "I"), value)[0])
                value = file.read(length)
            tags[tag] = np.frombuffer(value[:length], np.dtype(KINDS[kind]).newbyteorder(order))
    one = lambda tag, usual: int(tags[tag][0]) if tag in tags else usual
    width, height, bits, bands = one(256, 0), one(257, 0), one(258, 8), one(277, 1)
    offsets = tags[273].astype(np.int64)
    # Everything in one piece: no compression, every band after the one before.
    assert one(259, 1) == 1 and (bands == 1 or one(284, 1) == 2) and len(set(np.diff(offsets).tolist())) <= 1, (path, tags)
    kind = np.dtype({1: "u", 2: "i", 3: "f"}[one(339, 1)] + str(bits // 8)).newbyteorder(order)
    return np.memmap(path, dtype=kind, mode="r", offset=int(offsets[0]), shape=(bands, height, width))
