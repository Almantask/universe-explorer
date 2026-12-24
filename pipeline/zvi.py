"""Reads pictures out of .zvi files, which older Zeiss microscopes write. Only what the petal scans need."""

import struct

import numpy as np

LAST = 0xFFFFFFF0


class Compound:
    """A file with files in it, in the way that older Microsoft Office documents have them."""

    def __init__(self, data):
        assert data[:8] == bytes.fromhex("d0cf11e0a1b11ae1"), "Not a compound file"
        self.data = data
        self.size = 1 << struct.unpack_from("<H", data, 30)[0]
        self.small = 1 << struct.unpack_from("<H", data, 32)[0]
        start, self.cutoff, small_start = struct.unpack_from("<I4xII", data, 48)
        more, count = struct.unpack_from("<II", data, 68)
        tables = list(struct.unpack_from("<109I", data, 76))
        for _ in range(count):
            *part, more = struct.unpack_from(f"<{self.size // 4}I", data, (more + 1) * self.size)
            tables += part
        self.next = np.concatenate([np.frombuffer(data, "<u4", self.size // 4, (table + 1) * self.size) for table in tables if table < LAST])
        folder = self.chain(start)
        self.entries = []
        for at in range(0, len(folder), 128):
            length, kind = struct.unpack_from("<HB", folder, at + 64)
            left, right, child = struct.unpack_from("<III", folder, at + 68)
            first, size = struct.unpack_from("<IQ", folder, at + 116)
            self.entries.append((folder[at : at + max(length - 2, 0)].decode("utf-16-le"), kind, left, right, child, first, size))
        self.small_next = np.frombuffer(self.chain(small_start), "<u4") if small_start < LAST else np.zeros(0, "<u4")
        self.small_data = self.chain(self.entries[0][5])
        self.files = {}
        self.walk(self.entries[0][4], "")

    def chain(self, sector):
        parts = []
        seen = 0
        while sector < LAST:
            parts.append(self.data[(sector + 1) * self.size : (sector + 2) * self.size])
            sector = int(self.next[sector])
            seen += 1
            assert seen <= len(self.next), "The file goes round in circles"
        return b"".join(parts)

    def walk(self, start, path):
        waiting = [(start, path)]
        seen = set()
        while waiting:
            at, folder = waiting.pop()
            if at >= len(self.entries) or at in seen:
                continue
            seen.add(at)
            name, kind, left, right, child, _, _ = self.entries[at]
            waiting += [(left, folder), (right, folder)]
            if kind == 2:
                self.files[folder + name] = at
            else:
                waiting.append((child, f"{folder}{name}/"))

    def read(self, name):
        *_, first, size = self.entries[self.files[name]]
        if size >= self.cutoff:
            return self.chain(first)[:size]
        parts = []
        while first < LAST:
            parts.append(self.small_data[first * self.small : (first + 1) * self.small])
            first = int(self.small_next[first])
        return b"".join(parts)[:size]


def tags(data):
    """The settings of the microscope, by number. Each is a value, a number and a flag, and each of those says what type it is."""
    found = {}
    at = 0

    def value():
        nonlocal at
        kind = struct.unpack_from("<H", data, at)[0]
        at += 2
        sizes = {2: "<h", 3: "<i", 4: "<f", 5: "<d", 7: "<d", 11: "<h", 16: "<b", 17: "<B", 18: "<H", 19: "<I", 20: "<q", 21: "<Q", 22: "<i", 23: "<I"}
        if kind in sizes:
            result = struct.unpack_from(sizes[kind], data, at)[0]
            at += struct.calcsize(sizes[kind])
            return result
        if kind in (8, 65, 69):
            length = struct.unpack_from("<I", data, at)[0]
            result = data[at + 4 : at + 4 + length]
            at += 4 + length
            return result.decode("utf-16-le", "replace").rstrip("\0") if kind == 8 else None
        if kind in (0, 1):
            return None
        if kind in (9, 13):
            at += 16
            return None
        raise ValueError(f"Unknown type {kind}")

    try:
        value()
        count = value()
        for _ in range(count):
            content, number = value(), value()
            value()
            found[number] = content
    except (struct.error, ValueError, TypeError):
        pass  # What was read so far is enough.
    return found


def read(data):
    """All pictures in the file, by their place in it: numbers for the channel, the slice and so on. And the size of a pixel in micrometres."""
    file = Compound(data)
    pictures = {}
    scale = {}
    for name in file.files:
        if not name.endswith("/Contents") or "Item(" not in name:
            continue
        content = file.read(name)
        # The picture is at the end. Before it are its width, height, depth, bytes for each pixel, type and bits.
        for at in range(0, min(len(content) - 24, 4096)):
            width, height, depth, size, kind, bits = struct.unpack_from("<6I", content, at)
            if 64 <= width <= 8192 and 64 <= height <= 8192 and depth <= 1 and size in (1, 2) and width * height * size == len(content) - at - 24:
                number = int(name.split("Item(")[1].split(")")[0])
                pictures[number] = np.frombuffer(content, "<u2" if size == 2 else "u1", width * height, at + 24).reshape(height, width)
                break
    for name in file.files:
        if name.endswith("Image/Tags/Contents") or name == "Image/Tags/Contents":
            scale = tags(file.read(name))
    return pictures, scale, file
