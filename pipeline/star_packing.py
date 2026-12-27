"""The small form of a star tile: about 4 bytes a star, and 2.2 more for its number, instead of 12 and 8.

Nothing is lost that anyone could see or that was measured well enough to matter. It
is smaller because it leaves out what can be worked out:

- The order of the stars says nothing, so they are put in the one that takes the least
  room: by brightness, and stars of the same brightness by x. Then only the steps from
  one to the next are kept, which are small.
- A place gets as many bits as it takes to move the star by at most MAX_SHIFT, as seen
  from the Sun. Far from the Sun that is far fewer than 21.
- Gaia's numbers begin with the pixel of the sky that the star is in, which its place tells.
  The rest is often close to that of its neighbours on the sky.

The app has the same in packages/layers/src/packTiles.ts, for the ten million brightest
stars, which are packed when the site is built. Those keep their order, because lists of
names and numbers tell a star by its place in the tile, and all of their brightness and colour.

A tile of stars is a row of bits, the lowest bit of each byte first:

  1    whether this is one of the brightest stars' tiles, whose brightness and temperature are
       as fine as in the 12 bytes, in steps of 1/64 and 1/2047. Otherwise the steps are 1/16
       and 1/255. Here it is always 0
  6    bits of each coordinate, b
  11   the brightest magnitude, in those steps from -12
  11   how many steps there are up to the faintest, m
  4    k for the next list
  -    m counts of the stars in each step, as Rice codes with k
  4    k for the temperatures
  11   the middle temperature
  -    for the stars in each step: x, as Rice codes of how much it grew since the last one.
       Their k is as many bits as b has more than the count, less one. For the brightest
       stars simply b bits for x of every star
  b    y of every star, and then b bits for z of every star
  -    the temperature of every star, as Rice codes of how far it is from the middle one:
       0, -1, 1, -2, 2 and so on
  -    how many are from Hipparcos, as a Rice code with k = 0, and 15 bits for the place of
       each in the tile

And a tile of numbers, in the same order, needs the places too:

  1    whether nobody but 0 and 1 worked on these stars
  4    k
  -    for each star: which of the pixels around its place it is, in the order of
       `pixels_around`, as a Rice code with k = 0, and LOST with 28 more bits if it is none
       of them. Then three bits for who worked on it, or one, as told at the start. A number
       of another kind, such as those of Hipparcos, is ODD and 64 bits instead
  -    for each star that is not odd, by pixel, and by place in the tile within a pixel: the
       rest of its number without the lowest seven bits, which are zero. One bit tells
       whether it is counted from the last one or from the one before that, and then
       comes the difference as a Golomb code with k, folded as the temperatures are

A Rice code of n is n >> k ones, a zero, and the lowest k bits of n. If that would take
ESCAPE ones or more, there are ESCAPE of them, no zero, and n in 32 bits. A Golomb code is
for numbers that may be small or very large: if n + 2^k has e + k + 1 bits, it is e ones, a
zero, and all of those bits but the highest.
"""
import numpy as np

STEPS_BITS = 21
MAGNITUDE_STEPS = 16
HEATS = 255
ESCAPE = 24
LEVEL = 12
ARCSECOND = np.pi / 648000
# How far around a place its pixel is looked for. Stars move, and places are rounded.
RINGS = np.array([10, 25, 50, 100, 300, 1000]) * ARCSECOND
LOST = 1 + 8 * len(RINGS)
ODD = LOST + 1


# --- Rows of bits -------------------------------------------------------------


class Bits:
    """Collects numbers of up to 32 bits, many at a time."""

    def __init__(self):
        self.values, self.widths = [], []

    def add(self, values, width):
        values = np.atleast_1d(np.asarray(values, np.uint64))
        self.values.append(values)
        self.widths.append(np.broadcast_to(np.asarray(width, np.int64), values.shape))

    def rice(self, values, k):
        self.columns(rice(values, k))

    def columns(self, pairs):
        """One row after the other, each made of several (value, width)."""
        self.values.append(np.stack([value for value, _ in pairs], 1).ravel())
        self.widths.append(np.stack([width for _, width in pairs], 1).ravel())

    def bytes(self):
        values, widths = np.concatenate(self.values), np.concatenate(self.widths)
        ends = np.cumsum(widths)
        within = np.arange(ends[-1]) - np.repeat(ends - widths, widths)
        bits = np.repeat(values, widths) >> within.astype(np.uint64) & np.uint64(1)
        return np.packbits(bits.astype(np.uint8), bitorder="little").tobytes()


def rice(values, k):
    """Each number as three (value, width): the ones and the zero, the lowest bits, and all of it if it is too large."""
    values = np.atleast_1d(np.asarray(values, np.int64))
    k = np.broadcast_to(np.asarray(k, np.int64), values.shape)
    ones = values >> k
    large = ones >= ESCAPE
    ones = np.where(large, ESCAPE, ones)
    return [
        (((1 << ones) - 1).astype(np.uint64), np.where(large, ESCAPE, ones + 1)),
        ((values & (1 << k) - 1).astype(np.uint64), np.where(large, 0, k)),
        (values.astype(np.uint64), np.where(large, 32, 0)),
    ]


def best_k(values):
    """The k that makes the shortest Rice codes."""
    values = np.asarray(values, np.int64)
    lengths = []
    for k in range(32):
        ones = values >> k
        lengths.append(int(np.where(ones >= ESCAPE, ESCAPE + 32, ones + 1 + k).sum()))
    return int(np.argmin(lengths[:16]))


def fold(values):
    return np.where(values >= 0, 2 * values, -2 * values - 1)


def golomb(values, k):
    """Each number as two (value, width): the ones and the zero, and the bits after them."""
    whole = np.asarray(values, np.int64) + (1 << k)
    ones = np.frexp(whole.astype(float))[1] - 1 - k
    assert np.all(ones < ESCAPE)
    return [(((1 << ones) - 1).astype(np.uint64), ones + 1), ((whole - (1 << ones + k)).astype(np.uint64), ones + k)]


# --- Pixels of the sky --------------------------------------------------------


def spread_bits(values):
    """Puts a zero before each bit."""
    out = np.zeros_like(values)
    for bit in range(LEVEL):
        out |= (values >> bit & 1) << 2 * bit
    return out


def pixel_of(directions):
    """The nested HEALPix pixel at level 12 of each direction on the sky (ICRS). From Górski et al. 2005."""
    side = 1 << LEVEL
    x, y, z = np.moveaxis(directions, -1, 0)
    turn = np.mod(np.arctan2(y, x) * 2 / np.pi, 4)
    height = np.abs(z)
    # Around the equator: lines that rise and fall.
    up = side * (0.5 + turn)
    down = side * z * 0.75
    rising, falling = np.floor(up - down).astype(np.int64), np.floor(up + down).astype(np.int64)
    p, m = rising >> LEVEL, falling >> LEVEL
    face = np.where(p == m, (p & 3) | 4, np.where(p < m, p & 3, (m & 3) + 8))
    column, row = falling & side - 1, side - (rising & side - 1) - 1
    # Around the poles.
    polar = height > 2 / 3
    quarter = np.minimum(np.floor(turn).astype(np.int64), 3)
    within = turn - quarter
    toward = side * np.sqrt(3 * (1 - height))
    near = np.minimum(np.floor(within * toward).astype(np.int64), side - 1)
    far = np.minimum(np.floor((1 - within) * toward).astype(np.int64), side - 1)
    north = z > 0
    face = np.where(polar, np.where(north, quarter, quarter + 8), face)
    column = np.where(polar, np.where(north, side - far - 1, near), column)
    row = np.where(polar, np.where(north, side - near - 1, far), row)
    return (face << 2 * LEVEL) | spread_bits(column) | spread_bits(row) << 1


def pixels_around(directions):
    """The pixel at each direction, and at eight points on each of the rings around it. Some are the same."""
    steep = np.abs(directions[:, 2]) > 0.9
    axis = np.where(steep[:, None], [1.0, 0, 0], [0, 0, 1.0])
    right = np.cross(axis, directions)
    right /= np.linalg.norm(right, axis=1, keepdims=True)
    up = np.cross(directions, right)
    found = [pixel_of(directions)]
    for reach in RINGS:
        for turn in range(8):
            a = turn * np.pi / 4
            at = directions + reach * (np.cos(a) * right + np.sin(a) * up)
            found.append(pixel_of(at / np.linalg.norm(at, axis=1, keepdims=True)))
    return np.stack(found, 1)


# --- Tiles --------------------------------------------------------------------


def bits_needed(corner, size, max_shift):
    """How fine the steps of a cube have to be for no star in it to move by more than so many radians, as seen from the Sun."""
    closest = np.linalg.norm(np.maximum(np.maximum(corner, -corner - size), 0))
    if closest == 0:
        return STEPS_BITS
    return int(np.clip(np.ceil(np.log2(np.sqrt(3) / 2 * size / closest / max_shift)), 8, STEPS_BITS))


def pack_stars(words, bits):
    """The stars of a tile from their 12 bytes each. Returns the tile, the order of the stars in it, and their 12 bytes afterwards."""
    place = (words & (1 << STEPS_BITS) - 1).astype(np.int64) >> STEPS_BITS - bits
    extra = (words >> STEPS_BITS).astype(np.int64)
    magnitude = extra[:, 0] * MAGNITUDE_STEPS // 64
    heat = np.round(extra[:, 1] / 2047 * HEATS).astype(np.int64)
    order = np.lexsort((place[:, 0], magnitude))
    place, magnitude, heat, hipparcos = place[order], magnitude[order], heat[order], extra[order, 2]
    first = int(magnitude[0])
    counts = np.bincount(magnitude - first)

    out = Bits()
    out.add(0, 1)
    out.add(bits, 6)
    out.add(first, 11)
    out.add(len(counts), 11)
    k = best_k(counts)
    out.add(k, 4)
    out.rice(counts, k)
    middle = int(np.sort(heat)[len(heat) // 2])
    folded = fold(heat - middle)
    k = best_k(folded)
    out.add(k, 4)
    out.add(middle, 11)
    starts = np.concatenate([[True], magnitude[1:] != magnitude[:-1]])
    grown = place[:, 0] - np.where(starts, 0, np.concatenate([[0], place[:-1, 0]]))
    out.rice(grown, step_k(bits, counts)[magnitude - first])
    out.add(place[:, 1], bits)
    out.add(place[:, 2], bits)
    out.rice(folded, k)
    out.rice(np.sum(hipparcos == 1), 0)
    out.add(np.nonzero(hipparcos)[0], 15)

    # In the middle of the larger steps, as the app puts them.
    half = 1 << STEPS_BITS - bits >> 1
    back = (place << STEPS_BITS - bits) + half
    step = 64 // MAGNITUDE_STEPS
    looks = np.stack([magnitude * step + step // 2, np.round(heat / HEATS * 2047).astype(np.int64), hipparcos], 1)
    return out.bytes(), order, (back | looks << STEPS_BITS).astype(np.uint32)


def step_k(bits, counts):
    """How long the steps along x are if so many stars share the whole length, as a number of bits."""
    width = np.array([int(count).bit_length() for count in counts])
    return np.maximum(bits - width, 0)


def pack_numbers(numbers, directions):
    """The numbers of a tile. `directions` are those of its stars on the sky (ICRS), from their places in the tile."""
    pixel, who, run = numbers >> 35, numbers >> 32 & 7, (numbers & 0xFFFFFFFF) >> 7
    odd = (numbers & 127 != 0) | (numbers < 1 << 32)
    same = pixels_around(directions) == pixel[:, None]
    rank = np.where(odd, ODD, np.where(same.any(1), same.argmax(1), LOST))
    few = bool(np.all(who[~odd] < 2))
    # From one star to the next across the sky.
    across = np.nonzero(~odd)[0]
    across = across[np.argsort(pixel[across], kind="stable")]
    steps = np.stack([fold(np.diff(run[across], prepend=0)), fold(run[across] - np.concatenate([[0, 0], run[across]])[: len(across)])])
    smaller = steps.min(0)
    k = min(range(16), key=lambda k: sum(int(width.sum()) for _, width in golomb(smaller, k)))
    out = Bits()
    out.add(few, 1)
    out.add(k, 4)
    count = len(numbers)
    out.columns([
        *rice(rank, 0),
        (pixel.astype(np.uint64), np.where(rank == LOST, 28, 0)),
        (who.astype(np.uint64), np.where(odd, 0, 1 if few else 3)),
        ((numbers & 0xFFFFFFFF).astype(np.uint64), np.where(odd, 32, 0)),
        ((numbers >> 32).astype(np.uint64), np.where(odd, 32, 0)),
    ])
    out.columns([((steps[1] < steps[0]).astype(np.uint64), np.ones(len(across), np.int64)), *golomb(smaller, k)])
    return out.bytes(), int(np.sum(rank == LOST))
