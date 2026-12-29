"""Makes the history of the Earth's surface that the app shows, from what earth_past_fetch.py downloads.

A series of maps of how high the ground is, and for each how far everything moves until the next
one. The app carries both maps along with that, so that land drifts rather than fades.

- For the last 540 million years, the maps are those of Scotese and Wright, every 5 million years.
- From 1,800 until 540 million years ago, continents are where the plates of Cao et al. were. Only
  their outlines are known. How high they were, and what of them was flooded, is made up.
- Before that, everything is made up: pieces of the same continents, fewer the older it is.

How to run it: "python earth_past.py" makes the files, "python earth_past.py check" compares
each map with what the two next to it make of its moment.
"""
import gzip
import json
import re
import sys
import warnings
import zipfile

import netCDF4
import numpy as np
import pygplates
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

from common import ROOT
from earth_past_fetch import FOLDER

OUT = ROOT / "apps/web/public/earth-past"
# Rows of each map, and of the one for computers with a large screen. There are twice as many columns.
ROWS = 360
FINE_ROWS = 720
# Rows of what says how far everything moves.
MOVE_ROWS = 60
# Millions of years ago.
KNOWN = 540
PLATES = 1800
OLDEST = 4400
SEAM = 580
TIMES = [*range(OLDEST, PLATES, -50), *range(PLATES, SEAM - 1, -20)]
# The byte that is sea level. Steps are finer near it.
SEA = 154
DEEPEST, HIGHEST = 9000, 7500
# Maps in one file.
TOGETHER = 12
POINTS = 500_000

# Where some places are today, whose way through time is told. The first ones have names in the app.
PLACES = {
    "North America": (45, -100), "South America": (-10, -57), "Africa": (4, 22), "Vilnius": (54.69, 25.28), "Siberia": (64, 105),
    "China": (38, 112), "India": (20, 78), "Australia": (-25, 130), "Antarctica": (-79, 70),
    "Chicxulub": (21.4, -89.5), "Siberian Traps": (66, 98),
}


def direction(latitude, longitude):
    latitude, longitude = np.radians(latitude), np.radians(longitude)
    return np.stack([np.cos(latitude) * np.cos(longitude), np.cos(latitude) * np.sin(longitude), np.sin(latitude)], -1)


def cells(rows):
    """The middle of each cell of a map, from the north-west on."""
    latitude, longitude = np.meshgrid(90 - (np.arange(rows) + 0.5) * 180 / rows, (np.arange(2 * rows) + 0.5) * 180 / rows - 180, indexing="ij")
    return direction(latitude, longitude)


def cell_of(places, rows):
    row = ((90 - np.degrees(np.arcsin(np.clip(places[..., 2], -1, 1)))) * rows / 180).astype(int).clip(0, rows - 1)
    column = ((np.degrees(np.arctan2(places[..., 1], places[..., 0])) + 180) * rows / 180).astype(int) % (2 * rows)
    return row * 2 * rows + column


def around(field, sigma):
    """Smooths a map, which goes on at its other side."""
    return gaussian_filter(field, sigma, mode=("nearest", "wrap"))


def noise(places, size, seed):
    """Smooth hills between about -1 and 1, some so many radians wide, that are the same wherever a place has moved."""
    side = int(4 / size) + 6
    grid = np.random.default_rng(seed).normal(size=(side,) * 3).astype(np.float32)
    grid = gaussian_filter(grid, 0.8)
    return map_coordinates(grid / grid.std() / 2, ((places + 1.2) / size + 2).reshape(-1, 3).T, order=1).reshape(places.shape[:-1])


def smoothstep(low, high, value):
    share = np.clip((value - low) / (high - low), 0, 1)
    return share * share * (3 - 2 * share)


class Plates:
    """Which plate each of many points spread evenly over today's Earth belongs to, and where it was."""

    def __init__(self, polygons, rotations):
        self.rotations = pygplates.RotationModel([str(file) for file in rotations])
        i = np.arange(POINTS) + 0.5
        height, turn = 1 - 2 * i / POINTS, np.pi * (1 + 5**0.5) * i
        exact = np.stack([np.cos(turn) * np.sqrt(1 - height**2), np.sin(turn) * np.sqrt(1 - height**2), height], -1)
        self.points = exact.astype(np.float32)
        found = []
        for feature in pygplates.FeatureCollection(str(polygons)):
            first, last = feature.get_valid_time()
            if first <= 1:
                continue
            for shape in feature.get_geometries():
                if not isinstance(shape, pygplates.PolygonOnSphere):
                    continue
                rim = np.array([point.to_xyz() for point in shape.get_points()], np.float32)
                middle = np.array(shape.get_boundary_centroid().to_xyz(), np.float32)
                near = np.flatnonzero(self.points @ middle > (rim @ middle).min() - 1e-3)
                inside = [i for i in near if shape.is_point_in_polygon(exact[i].tolist())]
                found.append((np.array(inside, int), feature.get_reconstruction_plate_id(), first, last))
        self.of = np.concatenate([some for some, *_ in found])
        self.plate, self.first, self.last = (np.concatenate([np.full(len(row[0]), row[k], float) for row in found]) for k in (1, 2, 3))

    def turn(self, plate, time):
        """How a plate has turned between that time and today, as a matrix."""
        latitude, longitude, angle = self.rotations.get_rotation(float(time), int(plate)).get_lat_lon_euler_pole_and_angle_degrees()
        x, y, z = direction(latitude, longitude)
        across = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
        return np.eye(3) + np.sin(np.radians(angle)) * across + (1 - np.cos(np.radians(angle))) * across @ across

    def there(self, time):
        """The points that were on some plate then, and which one."""
        found = np.flatnonzero((self.first >= time) & (self.last <= time))
        # Where shapes overlap, one of them will do.
        points, one = np.unique(self.of[found], return_index=True)
        return points, self.plate[found[one]]

    def at(self, points, plates, time):
        places = np.empty((len(points), 3), np.float32)
        for plate in np.unique(plates):
            some = plates == plate
            places[some] = self.points[points[some]] @ self.turn(plate, time).T.astype(np.float32)
        return places


class Older:
    """The plates of Cao et al., and before their time the same pieces on ways of their own."""

    def __init__(self):
        folder = FOLDER / "older-plates" / "1.8Ga_model_GSF"
        self.plates = Plates(folder / "shapes_continents.gpmlz", [folder / "1000_0_rotfile.rot", folder / "1800_1000_rotfile.rot"])
        # How far round its own axis the whole Earth is turned, since nobody knows how far east or west anything was.
        self.east = 0.0
        places = self.plates.points
        self.hills = 700 * noise(places, 0.22, 1) + 380 * noise(places, 0.09, 2) + 200 * noise(places, 0.04, 3)
        # Which parts of continents are the oldest: their insides, in patches.
        self.rank = np.argsort(np.argsort(noise(places, 0.3, 4) + 0.5 * noise(places, 0.12, 5))) / POINTS

    def there(self, time):
        points, plates = self.plates.there(min(time, PLATES))
        if time <= PLATES:
            return points, plates
        share = np.interp(time, [1800, 2100, 2500, 3000, 3500, 4000, 4300], [1, 0.95, 0.75, 0.35, 0.12, 0.03, 0])
        some = self.rank[points] < share
        return points[some], plates[some]

    def at(self, points, plates, time):
        places = self.plates.at(points, plates, min(time, PLATES))
        if time > PLATES:
            before = (time - PLATES) / 1000
            for plate in np.unique(plates):
                random = np.random.default_rng(int(plate) + 7)
                axis = random.normal(size=3)
                axis /= np.linalg.norm(axis)
                angle = random.uniform(0.7, 1.5) * np.sin(before * random.uniform(1, 1.8)) * random.choice([-1, 1])
                some = plates == plate
                places[some] = turned(places[some], axis, angle)
        return turned(places, np.array([0, 0, 1.0]), self.east).astype(np.float32)

    def map(self, time, rows):
        """How high the ground was, nearly all of it made up."""
        points, plates = self.there(time)
        places = self.at(points, plates, time)
        cell = cell_of(places, rows)
        size = 2 * rows * rows
        count = np.bincount(cell, minlength=size)
        hills = np.bincount(cell, self.hills[points], minlength=size) / np.maximum(count, 1)
        # Cells that no point fell into, though those around them have some.
        land = around((count > 0).reshape(rows, -1).astype(np.float32), 0.8) > 0.5
        nearest = distance_transform_edt((count == 0).reshape(rows, -1), return_distances=False, return_indices=True)
        hills = around(hills.reshape(rows, -1)[tuple(nearest)].astype(np.float32), 0.6)
        inside = around(land.astype(np.float32), rows / 120)
        # Continents rose out of the sea between 3.3 and 2.5 billion years ago.
        risen = np.interp(time, [580, 2500, 3300, 4400], [60, 60, -450, -700])
        ground = hills + risen + 900 * (inside - 0.75)
        floor = -4300 + 250 * noise(cells(rows), 0.15, 6)
        shelf = smoothstep(0.02, 0.5, inside)
        return around(np.where(land, ground, floor + (-250 - floor) * shelf).astype(np.float32), 0.5)


def turned(places, axis, angle):
    """Turned round an axis by so many radians."""
    return places * np.cos(angle) + np.cross(axis, places) * np.sin(angle) + np.outer(places @ axis, axis) * (1 - np.cos(angle))


class Maps:
    """The maps of Scotese and Wright."""

    def __init__(self):
        self.archive = zipfile.ZipFile(FOLDER / "maps.zip")
        names = [name for name in self.archive.namelist() if re.search(r"Ma\.nc$", name) and "__MACOSX" not in name]
        self.names = {float(re.search(r"_([\d.]+)Ma\.nc$", name)[1]): name for name in names}
        self.times = sorted(self.names, reverse=True)

    def map(self, time, rows):
        data = netCDF4.Dataset("map", memory=self.archive.read(self.names[time]))
        heights = np.asarray(data["z"][:], np.float32)
        if data["latitude"][0] < 0:
            heights = heights[::-1]
        # The last column is the first one again.
        step = (heights.shape[0] - 1) / rows
        heights = around(heights[:, :-1], step * 0.35)
        rows_at, columns_at = np.meshgrid((np.arange(rows) + 0.5) * step, (np.arange(2 * rows) + 0.5) * step, indexing="ij")
        return map_coordinates(heights, [rows_at, columns_at], order=1, mode="grid-wrap")


def to_bytes(heights):
    """Heights with steps that are finer near the coast: those of the sea up to SEA, and those of land after it."""
    sea = SEA - 0.5 - np.sqrt(np.clip(-heights / DEEPEST, 0, 1)) * (SEA - 0.5)
    land = SEA + 0.5 + np.sqrt(np.clip(heights / HIGHEST, 0, 1)) * (254.5 - SEA)
    return np.clip(np.round(np.where(heights < 0, np.minimum(sea, SEA - 0.51), np.maximum(land, SEA + 0.51))), 0, 255).astype(np.uint8)


def filtered(bytes_):
    """What is different from what the cells to the left and above suggest, which packs better."""
    left = np.pad(bytes_, ((0, 0), (1, 0)))[:, :-1]
    above = np.pad(bytes_, ((1, 0), (0, 0)))[:-1]
    corner = np.pad(bytes_, ((1, 0), (1, 0)))[:-1, :-1]
    return bytes_ - left - above + corner


class Mover:
    """Spreads what is known about how some places move over the whole Earth."""

    def __init__(self):
        cell = cells(MOVE_ROWS).reshape(-1, 3).astype(np.float32)
        apart = np.degrees(np.arccos(np.clip(cell @ cell.T, -1, 1)))
        self.near = np.exp(-((apart / 3.5) ** 2))
        self.far = np.exp(-apart / 9) * 1e-3

    def spread(self, before, after):
        middle = before + after
        middle /= np.maximum(np.linalg.norm(middle, axis=1, keepdims=True), 1e-6)
        cell = cell_of(middle, MOVE_ROWS)
        size = 2 * MOVE_ROWS * MOVE_ROWS
        count = np.bincount(cell, minlength=size).astype(np.float32)
        total = np.stack([np.bincount(cell, (after - before)[:, axis], minlength=size) for axis in range(3)], -1).astype(np.float32)
        weights = self.near + self.far
        # Out at sea, the floor moves less the farther it is from any land.
        return (weights @ total) / (weights @ count + 1e-3 * weights.sum(1) / 40)[:, None]


def main():
    warnings.filterwarnings("ignore")
    maps, older, mover = Maps(), Older(), Mover()
    folder = FOLDER / "plates"
    newer = Plates(folder / "PALEOMAP_PlatePolygons.gpml", [folder / "PALEOMAP_PlateModel.rot"])
    align(older, newer)
    if sys.argv[1:] == ["check"]:
        return check(maps, newer, mover)
    times = [*TIMES, *maps.times]
    known = len(TIMES)
    OUT.mkdir(parents=True, exist_ok=True)
    # What moon_impact.py and earth_today.py have put there stays.
    for old in OUT.glob("*.bin"):
        if old.name != "impact.bin":
            old.unlink()

    moves, reaches = [], []
    for k, time in enumerate(times):
        if k + 1 < len(times):
            later = times[k + 1]
            if k < known - 1:
                model = older
                points, plates = older.there(time)
                before, after = older.at(points, plates, time), older.at(points, plates, later)
            elif k == known - 1:
                before, after = across(older, newer, time)
            else:
                points, plates = newer.there((time + later) / 2)
                before, after = newer.at(points, plates, time), newer.at(points, plates, later)
            move = mover.spread(before, after)
        reach = max(1e-3, np.abs(move).max())
        reaches.append(round(float(reach), 5))
        moves.append(np.round(move / reach * 127).astype(np.int8))

    sizes = {"": 0, "-fine": 0}
    middles = []
    for first in range(0, len(times), TOGETHER):
        parts, fine = [], []
        for k in range(first, min(first + TOGETHER, len(times))):
            source = older if k < known else maps
            small = source.map(times[k], ROWS)
            middles.append(middle_of(small))
            # From 0 to 255, how much sea there is around a place, which is what brings it rain.
            wet = around((small < 0).astype(np.float32), ROWS / 25)
            wet = wet.reshape(MOVE_ROWS, ROWS // MOVE_ROWS, 2 * MOVE_ROWS, ROWS // MOVE_ROWS).mean((1, 3))
            parts += [filtered(to_bytes(small)).tobytes(), moves[k].tobytes(), np.round(wet * 255).astype(np.uint8).tobytes()]
            if k >= known:
                fine.append(filtered(to_bytes(source.map(times[k], FINE_ROWS))).tobytes())
        for name, some in (("", parts), ("-fine", fine)):
            if some:
                packed = gzip.compress(b"".join(some), 9, mtime=0)
                (OUT / f"{first // TOGETHER}{name}.bin").write_bytes(packed)
                sizes[name] += len(packed)
        print(f"{times[first]:.0f} million years ago", {name or "all": f"{size / 1e6:.1f} MB" for name, size in sizes.items()}, flush=True)

    index = {
        "times": times, "known": known, "plates": TIMES.index(PLATES), "rows": ROWS, "fineRows": FINE_ROWS, "moveRows": MOVE_ROWS, "together": TOGETHER,
        "sea": SEA, "deepest": DEEPEST, "highest": HIGHEST, "reach": reaches, "face": facing(middles), "places": ways(older, newer, times, known),
    }
    (OUT / "index.json").write_text(json.dumps(index, separators=(",", ":"), allow_nan=False))


def middle_of(heights):
    """Towards the middle of all land, and of continents under shallow sea: farther the more there is."""
    here = cells(heights.shape[0])
    weights = (heights > -500) * np.sqrt(1 - here[..., 2] ** 2)
    return (here * weights[..., None]).sum((0, 1))


def facing(middles):
    """The longitude to look at, so that most land is in view, which only changes slowly from map to map."""
    middles = gaussian_filter(np.array(middles), (5, 0), mode="nearest")
    # Before there was any land, one side is as good as another.
    middles[: np.argmax(np.hypot(middles[:, 0], middles[:, 1]) > 1)] = middles[np.argmax(np.hypot(middles[:, 0], middles[:, 1]) > 1)]
    turn = np.degrees(np.unwrap(np.arctan2(middles[:, 1], middles[:, 0])))
    turn = gaussian_filter(turn, 3, mode="nearest")
    return [round(float(some), 1) for some in turn - 360 * np.round(turn[-1] / 360)]


def anchors(plates, time):
    """For each of the places, the point nearest to it and its plate at some time, or None."""
    points, plate = plates.there(time)
    found = {}
    for name, place in PLACES.items():
        near = plates.points[points] @ direction(*place)
        best = near.argmax()
        # Within some 400 km, or it had no ground yet.
        found[name] = (points[best : best + 1], plate[best : best + 1]) if near[best] > np.cos(0.06) else None
    return found


def ways(older, newer, times, known):
    """Latitude and longitude of the places on each map, or null where nobody knows."""
    told = {name: [] for name in PLACES}
    for k, time in enumerate(times):
        model = older if k < known else newer
        found = anchors(model.plates if model is older else model, time) if time <= PLATES else {}
        for name, way in told.items():
            anchor = found.get(name)
            if anchor is None:
                way.append(None)
                continue
            x, y, z = model.at(*anchor, time)[0].astype(float)
            way.append([round(float(np.degrees(np.arcsin(np.clip(z, -1, 1)))), 1), round(float(np.degrees(np.arctan2(y, x))), 1)])
    return told


def both(older, newer, time):
    """The same points in both studies, where they were on the oldest map and in the older study at a time."""
    old_points, old_plates = older.there(time)
    new_points, new_plates = newer.there(KNOWN)
    _, old, new = np.intersect1d(old_points, new_points, return_indices=True)
    return older.at(old_points[old], old_plates[old], time), newer.at(new_points[new], new_plates[new], KNOWN)


def align(older, newer):
    """Turns the older Earth round its axis so that both studies agree as well as they can."""
    before, after = both(older, newer, KNOWN)
    x = (before[:, 0] * after[:, 0] + before[:, 1] * after[:, 1]).sum()
    y = (before[:, 0] * after[:, 1] - before[:, 1] * after[:, 0]).sum()
    older.east = float(np.arctan2(y, x))
    before, after = both(older, newer, KNOWN)
    apart = np.degrees(np.arccos(np.clip((before * after).sum(1), -1, 1)))
    print(f"The two studies are {np.median(apart):.0f} degrees apart, 9 in 10 places within {np.quantile(apart, 0.9):.0f}, after turning one by {np.degrees(older.east):.0f}")


def across(older, newer, time):
    return both(older, newer, time)


def carried(heights, places):
    """What a map has at some places."""
    rows = heights.shape[0]
    row = (90 - np.degrees(np.arcsin(np.clip(places[..., 2], -1, 1)))) * rows / 180 - 0.5
    column = (np.degrees(np.arctan2(places[..., 1], places[..., 0])) + 180) * rows / 180 - 0.5
    return map_coordinates(np.pad(heights, ((0, 0), (1, 1)), mode="wrap"), [row.clip(0, rows - 1), column + 1], order=1, mode="nearest")


def check(maps, plates, mover):
    """Leaves out a map and makes it from the two next to it, as the app makes what lies between two maps."""
    here = cells(180)
    weights = np.sqrt(1 - here[..., 2] ** 2)
    totals = []
    for k in range(1, len(maps.times) - 1, 9):
        first, time, last = maps.times[k - 1 : k + 2]
        points, of = plates.there(time)
        move = mover.spread(plates.at(points, of, first), plates.at(points, of, last)).reshape(MOVE_ROWS, 2 * MOVE_ROWS, 3)
        move = np.stack([carried(move[..., axis], here) for axis in range(3)], -1)
        share = (first - time) / (first - last)
        before, real, after = (maps.map(when, 180) for when in (first, time, last))
        unit = lambda places: places / np.linalg.norm(places, axis=-1, keepdims=True)
        faded = before * (1 - share) + after * share
        moved = carried(before, unit(here - move * share)) * (1 - share) + carried(after, unit(here + move * (1 - share))) * share
        wrong = [np.average((made > 0) != (real > 0), weights=weights) * 100 for made in (faded, moved)]
        totals.append(wrong)
        print(f"{time:.0f} million years ago: {wrong[0]:.1f}% of the Earth is land instead of sea or the other way round if maps only fade, {wrong[1]:.1f}% if they move")
    faded, moved = np.mean(totals, 0)
    print(f"On average {faded:.2f}% and {moved:.2f}%")
    assert moved < 0.85 * faded


if __name__ == "__main__":
    main()
