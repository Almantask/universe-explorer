"""Lets a world as heavy as Mars hit the Earth, and records what happens, for the history of the Earth.

Usage: python pipeline/moon_impact.py run|pack|check. The first takes over an hour on four processor cores, the others some minutes.

run    makes two worlds of rock around iron, lets them come to rest, and lets them collide. Both are made of
       many particles that push each other away as rock and iron do (smoothed particle hydrodynamics), and
       pull at each other with gravity. It writes down where all of them are at many moments.
pack   makes the file for the app: the shape and heat of the Earth, and the particles that are thrown up.
check  says how well energy and spin were kept, and how much went into orbit.

How rock and iron resist is from Tillotson (1962), with the numbers of Marinova et al. (2011) for rock and of
Benz et al. (1989) for iron. The blow is the one that is thought to be the most likely: Canup (2004).

The Earth has a mass of 1 and a radius of 1 here, and gravity a strength of 1, so that something close above
the ground goes round it in 2 pi. One hour is 4.47 of that time.
"""
import gzip
import json
import sys
import time as clock

import numba as nb
import numpy as np

from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

from common import DATA, ROOT

FOLDER = DATA / "moon-impact"
OUT = ROOT / "apps/web/public/earth-past"

RADIUS, MASS, PULL = 6.371e6, 5.972e24, 6.674e-11
TIME = (RADIUS**3 / (PULL * MASS)) ** 0.5
SPEED = RADIUS / TIME
HOUR = 3600 / TIME
DENSITY, ENERGY = MASS / RADIUS**3, SPEED**2
PRESSURE = DENSITY * ENERGY

# How heavy each is, what part of it is iron, and how much the blow misses the middle: 1 would only graze.
EARTH, THEIA, CORE = 0.90, 0.13, 0.30
ASIDE = 0.72
# How far apart they are when it begins, how long it goes on, and how often it is written down, in hours.
APART = 3.6
LASTS = 16.0
# Every so many hours, from so many hours after it began.
KEPT = ((0.0, 1 / 15), (3.0, 1 / 8), (9.0, 1 / 5))

# Tillotson's numbers: density, a, b, A, B, E0, Eiv, Ecv, alpha, beta. The first is rock, the second iron.
STUFF = np.array([
    [3500, 0.5, 1.4, 1.31e11, 4.9e10, 5.5e8, 4.5e6, 1.5e7, 5, 5],
    [7860, 0.5, 1.5, 1.28e11, 1.05e11, 9.5e6, 1.42e6, 8.45e6, 5, 5],
]) / np.array([DENSITY, 1, 1, PRESSURE, PRESSURE, ENERGY, ENERGY, ENERGY, 1, 1])
# Joules to make a kilogram a degree hotter, and how hot each is at first.
WARMS, BEGINS = np.array([1000.0, 450.0]), np.array([2000.0, 4000.0])

NEIGHBOURS = 1.25
LEAF = 12


@nb.njit(fastmath=True, inline="always")
def pressure(kind, density, energy, stuff):
    """How hard something pushes back, and how fast sound goes in it."""
    rho0, a, b, A, B, e0, eiv, ecv, alpha, beta = stuff[kind]
    eta = density / rho0
    mu = eta - 1
    w = energy / (e0 * eta * eta) + 1
    cold = a * density * energy + b * density * energy / w + A * mu + B * mu * mu
    # How that changes with density and energy, for the speed of sound.
    cold_rho = a * energy + b * energy * (3 * w - 2) / (w * w) + (A + 2 * B * mu) / rho0
    cold_e = a * density + b * density / (w * w)
    if eta >= 1 or energy < eiv:
        if eta < 1:
            # Nothing holds it together once it is broken.
            cold = max(cold, 0.0)
        p, p_rho, p_e = cold, cold_rho, cold_e
    else:
        nu = 1 / eta - 1
        gone = np.exp(-min(alpha * nu * nu, 60.0))
        less = np.exp(-min(beta * nu, 60.0))
        hot = a * density * energy + (b * density * energy / w + A * mu * less) * gone
        hot_rho = a * energy + (b * energy * (3 * w - 2) / (w * w) + A * less / rho0) * gone
        hot_e = a * density + b * density / (w * w) * gone
        if energy >= ecv:
            p, p_rho, p_e = hot, hot_rho, hot_e
        else:
            part = (energy - eiv) / (ecv - eiv)
            cold = max(cold, 0.0)
            p = part * hot + (1 - part) * cold
            p_rho = part * hot_rho + (1 - part) * cold_rho
            p_e = part * hot_e + (1 - part) * cold_e
    p = max(p, 0.0)
    fast = p_rho + p * p_e / (density * density)
    return p, np.sqrt(max(fast, 0.02 * A / rho0))


@nb.njit(fastmath=True, cache=True)
def split(order, at, low, high):
    """Puts half of some particles to one side, along the axis on which they are spread furthest."""
    least = np.array([1e30, 1e30, 1e30])
    most = -least
    for i in range(low, high):
        for k in range(3):
            value = at[order[i], k]
            least[k] = min(least[k], value)
            most[k] = max(most[k], value)
    axis = int(np.argmax(most - least))
    middle = (low + high) // 2
    first, last = low, high - 1
    while first < last:
        pivot = at[order[(first + last) // 2], axis]
        i, j = first, last
        while i <= j:
            while at[order[i], axis] < pivot:
                i += 1
            while at[order[j], axis] > pivot:
                j -= 1
            if i <= j:
                order[i], order[j] = order[j], order[i]
                i += 1
                j -= 1
        if middle <= j:
            last = j
        elif middle >= i:
            first = i
        else:
            break


@nb.njit(fastmath=True, parallel=True, cache=True)
def sorted_tree(at, levels):
    """Sorts particles so that each node of a tree has those next to each other."""
    count = len(at)
    order = np.arange(count)
    ranges = np.zeros((2 ** (levels + 1) - 1, 2), np.int64)
    ranges[0, 1] = count
    for level in range(levels):
        first = 2**level - 1
        for node in nb.prange(first, 2 * first + 1):
            low, high = ranges[node, 0], ranges[node, 1]
            split(order, at, low, high)
            middle = (low + high) // 2
            ranges[2 * node + 1, 0] = low
            ranges[2 * node + 1, 1] = ranges[2 * node + 2, 0] = middle
            ranges[2 * node + 2, 1] = high
    return order, ranges


@nb.njit(fastmath=True, parallel=True, cache=True)
def nodes_of(at, mass, wide, ranges, levels):
    """For each node: its middle, its mass, how far it reaches, the widest particle in it, and how uneven it is."""
    count = len(ranges)
    nodes = np.zeros((count, 11))
    for level in range(levels, -1, -1):
        first = 2**level - 1
        for node in nb.prange(first, 2 * first + 1):
            x = y = z = m = widest = 0.0
            low, high = ranges[node, 0], ranges[node, 1]
            for i in range(low, high):
                m += mass[i]
                x += mass[i] * at[i, 0]
                y += mass[i] * at[i, 1]
                z += mass[i] * at[i, 2]
                widest = max(widest, wide[i])
            x, y, z = x / m, y / m, z / m
            far = xx = yy = zz = xy = xz = yz = 0.0
            if level > 1:
                for i in range(low, high):
                    dx, dy, dz = at[i, 0] - x, at[i, 1] - y, at[i, 2] - z
                    square = dx * dx + dy * dy + dz * dz
                    far = max(far, square)
                    xx += mass[i] * (3 * dx * dx - square)
                    yy += mass[i] * (3 * dy * dy - square)
                    xy += mass[i] * 3 * dx * dy
                    xz += mass[i] * 3 * dx * dz
                    yz += mass[i] * 3 * dy * dz
                far = np.sqrt(far)
            else:
                far = 1e30
            for k, value in enumerate((x, y, z, m, far, widest, xx, yy, xy, xz, yz)):
                nodes[node, k] = value
    return nodes


@nb.njit(fastmath=True, inline="always")
def bell(q):
    """How much a particle counts at some distance, and how fast that falls, but for what depends on its width."""
    if q < 1:
        return 1 - 1.5 * q * q + 0.75 * q * q * q, -3 * q + 2.25 * q * q
    if q < 2:
        return 0.25 * (2 - q) ** 3, -0.75 * (2 - q) ** 2
    return 0.0, 0.0


@nb.njit(fastmath=True, parallel=True, cache=True)
def densities(at, mass, wide, nodes, ranges, levels, rounds):
    """How dense it is at each particle. It is as wide as there is room around it."""
    count = len(at)
    density = np.zeros(count)
    first_leaf = 2**levels - 1
    for i in nb.prange(count):
        stack = np.empty(64, np.int64)
        h = wide[i]
        for _ in range(rounds):
            total = 0.0
            top = 1
            stack[0] = 0
            while top > 0:
                top -= 1
                node = stack[top]
                x, y, z = nodes[node, 0] - at[i, 0], nodes[node, 1] - at[i, 1], nodes[node, 2] - at[i, 2]
                reach = nodes[node, 4] + 2 * h
                if x * x + y * y + z * z > reach * reach:
                    continue
                if node < first_leaf:
                    stack[top] = 2 * node + 1
                    stack[top + 1] = 2 * node + 2
                    top += 2
                    continue
                for j in range(ranges[node, 0], ranges[node, 1]):
                    x, y, z = at[j, 0] - at[i, 0], at[j, 1] - at[i, 1], at[j, 2] - at[i, 2]
                    square = x * x + y * y + z * z
                    if square < 4 * h * h:
                        total += mass[j] * bell(np.sqrt(square) / h)[0]
            density[i] = total / (np.pi * h * h * h)
            goal = NEIGHBOURS * (mass[i] / density[i]) ** (1 / 3)
            # Not so wide that what flies alone is blurred over the whole view.
            h = min(0.6 * h + 0.4 * goal, 0.35)
        wide[i] = h
    return density


@nb.njit(fastmath=True, parallel=True, cache=True)
def forces(at, speed, mass, energy, kind, wide, density, nodes, ranges, levels, stuff, open_at):
    """What pushes and pulls each particle, how fast it is heated, and the longest step it can take."""
    count = len(at)
    first_leaf = 2**levels - 1
    pull = np.zeros((count, 3))
    heat = np.zeros(count)
    shocked = np.zeros(count)
    step = np.zeros(count)
    press, sound = np.empty(count), np.empty(count)
    for i in nb.prange(count):
        press[i], sound[i] = pressure(kind[i], density[i], energy[i], stuff)
    for i in nb.prange(count):
        stack = np.empty(96, np.int64)
        ax = ay = az = warm = shock = 0.0
        hi, xi, yi, zi = wide[i], at[i, 0], at[i, 1], at[i, 2]
        own = press[i] / density[i] ** 2
        quickest = sound[i]
        top = 1
        stack[0] = 0
        while top > 0:
            top -= 1
            node = stack[top]
            x, y, z = nodes[node, 0] - xi, nodes[node, 1] - yi, nodes[node, 2] - zi
            square = x * x + y * y + z * z
            far, widest = nodes[node, 4], nodes[node, 5]
            touch = far + 2 * max(hi, widest)
            if square > touch * touch and far * far < open_at * open_at * square:
                # Far away, all of it pulls as one, with a little more for how it is spread.
                one = 1 / square
                root = np.sqrt(one)
                three = nodes[node, 3] * one * root
                five = one * one * root
                xx, yy, xy, xz, yz = nodes[node, 6], nodes[node, 7], nodes[node, 8], nodes[node, 9], nodes[node, 10]
                zz = -xx - yy
                qx = xx * x + xy * y + xz * z
                qy = xy * x + yy * y + yz * z
                qz = xz * x + yz * y + zz * z
                more = 2.5 * (qx * x + qy * y + qz * z) * five * one
                ax += (three + more) * x - qx * five
                ay += (three + more) * y - qy * five
                az += (three + more) * z - qz * five
                continue
            if node < first_leaf:
                stack[top] = 2 * node + 1
                stack[top + 1] = 2 * node + 2
                top += 2
                continue
            for j in range(ranges[node, 0], ranges[node, 1]):
                if j == i:
                    continue
                x, y, z = at[j, 0] - xi, at[j, 1] - yi, at[j, 2] - zi
                square = x * x + y * y + z * z + 1e-12
                r = np.sqrt(square)
                hj = wide[j]
                h = 0.5 * (hi + hj)
                q = r / h
                # Gravity is that of a ball, softer inside.
                if q < 2:
                    if q < 1:
                        inside = q**3 * (4 / 3 - 1.2 * q * q + 0.5 * q**3)
                    else:
                        inside = q**3 * (8 / 3 - 3 * q + 1.2 * q * q - q**3 / 6) - 1 / 15
                    g = mass[j] * inside / (square * r)
                    slope = bell(q)[1] / (np.pi * h**4)
                    vx, vy, vz = speed[i, 0] - speed[j, 0], speed[i, 1] - speed[j, 1], speed[i, 2] - speed[j, 2]
                    # Positive while they come nearer.
                    near = vx * x + vy * y + vz * z
                    rub = 0.0
                    if near > 0:
                        u = h * near / (square + 0.01 * h * h)
                        rub = (1.5 * 0.5 * (sound[i] + sound[j]) * u + 3.0 * u * u) / (0.5 * (density[i] + density[j]))
                        quickest = max(quickest, 0.5 * (sound[i] + sound[j]) + 2 * u)
                    push = mass[j] * (own + press[j] / density[j] ** 2 + rub) * slope / r
                    g += push
                    warm += mass[j] * (own + 0.5 * rub) * slope / r * -near
                    shock += mass[j] * 0.5 * rub * slope / r * -near
                else:
                    g = mass[j] / (square * r)
                ax += g * x
                ay += g * y
                az += g * z
        pull[i, 0], pull[i, 1], pull[i, 2] = ax, ay, az
        heat[i] = warm
        shocked[i] = shock
        step[i] = min(0.3 * hi / quickest, 0.25 * np.sqrt(hi / np.sqrt(ax * ax + ay * ay + az * az + 1e-9)))
    return pull, heat, shocked, step.min()


class Matter:
    """Particles, and how they move on."""

    def __init__(self, at, speed, mass, energy, kind):
        self.at, self.speed, self.mass, self.energy, self.kind = at, speed, mass, energy, kind
        self.shock = np.zeros(len(at))
        self.wide = np.full(len(at), 0.08)
        self.name = np.arange(len(at))
        self.levels = max(2, int(np.ceil(np.log2(len(at) / LEAF))))
        self.time = 0.0
        self.work(8)

    def work(self, rounds=2):
        order, ranges = sorted_tree(self.at, self.levels)
        for name in ("at", "speed", "mass", "energy", "kind", "wide", "shock", "name"):
            setattr(self, name, getattr(self, name)[order])
        if hasattr(self, "half"):
            self.half, self.half_energy = self.half[order], self.half_energy[order]
        nodes = nodes_of(self.at, self.mass, self.wide, ranges, self.levels)
        self.density = densities(self.at, self.mass, self.wide, nodes, ranges, self.levels, rounds)
        nodes = nodes_of(self.at, self.mass, self.wide, ranges, self.levels)
        self.pull, self.heat, self.shocked, self.longest = forces(self.at, self.speed, self.mass, self.energy, self.kind, self.wide, self.density, nodes, ranges, self.levels, STUFF, 0.55)

    def go(self, most=1e9, drag=0.0):
        step = min(self.longest, most)
        self.half = self.speed + 0.5 * step * self.pull
        self.half_energy = np.maximum(self.energy + 0.5 * step * self.heat, 1e-4)
        self.shock += step * self.shocked
        self.at = self.at + step * self.half
        self.speed = self.half + 0.5 * step * self.pull
        self.energy = np.maximum(self.half_energy + 0.5 * step * self.heat, 1e-4)
        self.work()
        self.speed = (self.half + 0.5 * step * self.pull) * (1 - min(0.9, drag * step))
        self.energy = np.maximum(self.half_energy + 0.5 * step * self.heat, 1e-4)
        self.time += step


def world(mass, each, random):
    """A ball of rock around iron, about as dense as it will be once it has settled."""
    # From the middle out, with the pressure that holds up what is above.
    def shoot(centre):
        radius, inside, press = 1e-3, 0.0, centre
        rows = []
        while press > 0 and radius < 2:
            kind = 1 if inside < CORE * mass else 0
            energy = WARMS[kind] * BEGINS[kind] / ENERGY
            low, high = STUFF[kind][0], 6 * STUFF[kind][0]
            for _ in range(40):
                density = (low + high) / 2
                if pressure(kind, density, energy, STUFF)[0] < press:
                    low = density
                else:
                    high = density
            rows.append((radius, inside, density, kind))
            inside += 4 * np.pi * radius**2 * density * 2e-3
            press -= inside * density / radius**2 * 2e-3
            radius += 2e-3
        return inside, np.array(rows)

    low, high = 1e-4, 1.0
    for _ in range(40):
        centre = (low * high) ** 0.5
        if shoot(centre)[0] < mass:
            low = centre
        else:
            high = centre
    rows = shoot(centre)[1]
    # Shells of particles that are all as heavy.
    at, kinds = [], []
    done = 0.0
    total = rows[-1, 1]
    while done < total - each * 4:
        radius = np.interp(done, rows[:, 1], rows[:, 0])
        density = np.interp(radius, rows[:, 0], rows[:, 2])
        thick = (each / density) ** (1 / 3)
        until = np.interp(radius + thick, rows[:, 0], rows[:, 1], right=total)
        many = max(1, round((until - done) / each))
        middle = np.interp(done + many * each / 2, rows[:, 1], rows[:, 0])
        i = np.arange(many) + 0.5
        height, turn = 1 - 2 * i / many, np.pi * (1 + 5**0.5) * i
        shell = np.stack([np.cos(turn) * np.sqrt(1 - height**2), np.sin(turn) * np.sqrt(1 - height**2), height], -1)
        way, _ = np.linalg.qr(random.normal(size=(3, 3)))
        at.append(shell @ way * middle)
        kinds.append(np.full(many, 1 if done + many * each / 2 < CORE * total else 0))
        done += many * each
    at, kinds = np.concatenate(at), np.concatenate(kinds)
    energy = (WARMS * BEGINS / ENERGY)[kinds]
    return Matter(at, np.zeros_like(at), np.full(len(at), each), energy, kinds), rows[-1, 0]


def settle(matter, hours, name):
    begun = clock.time()
    steps = 0
    while matter.time < hours * HOUR:
        matter.go(drag=1.5 if matter.time < 0.7 * hours * HOUR else 0.4)
        # As cool as it began, however it was squeezed.
        matter.energy = 0.98 * matter.energy + 0.02 * (WARMS * BEGINS / ENERGY)[matter.kind]
        steps += 1
    size = np.quantile(np.linalg.norm(matter.at, axis=1), 0.995)
    print(f"{name}: {len(matter.at):,} particles, {size * 6371:,.0f} km, still moving {np.sqrt((matter.speed**2).sum(1).mean()) * SPEED:.0f} m/s, {steps} steps in {clock.time() - begun:.0f} s", flush=True)
    matter.at -= np.average(matter.at, axis=0, weights=matter.mass)
    matter.speed[:] = 0
    matter.shock[:] = 0
    return size


def middle_of(matter):
    """Where the Earth is, and how fast it goes: the densest part of everything."""
    centre = np.average(matter.at, axis=0, weights=matter.mass * matter.density**2)
    for reach in (1.5, 1.0, 0.8, 0.8, 0.8):
        near = np.linalg.norm(matter.at - centre, axis=1) < reach
        centre = np.average(matter.at[near], axis=0, weights=matter.mass[near])
    return centre, np.average(matter.speed[near], axis=0, weights=matter.mass[near])


def run(count):
    random = np.random.default_rng(4500)
    each = (EARTH + THEIA) / count
    earth, wide = world(EARTH, each, random)
    theia, small = world(THEIA, each, random)
    wide, small = settle(earth, 2.0, "Earth"), settle(theia, 2.0, "Theia")

    # Falling from far away, it is as fast at contact as anything that escapes. Worked back from there.
    total = EARTH + THEIA
    touch = wide + small
    fast = np.sqrt(2 * total / touch)
    spin = ASIDE * touch * fast
    apart = APART
    around = spin / apart
    inward = np.sqrt(2 * total / apart - around**2)
    at = np.concatenate([earth.at, theia.at + [apart, 0, 0]])
    speed = np.concatenate([earth.speed, theia.speed + [-inward, around, 0]])
    share = THEIA / total
    at -= [apart * share, 0, 0]
    speed -= np.array([-inward, around, 0]) * share
    of = np.concatenate([np.zeros(len(earth.at), int), np.ones(len(theia.at), int)])
    both = Matter(at, speed, np.concatenate([earth.mass, theia.mass]), np.concatenate([earth.energy, theia.energy]), np.concatenate([earth.kind, theia.kind]))
    print(f"They touch at {fast * SPEED / 1000:.1f} km/s, {np.degrees(np.arcsin(ASIDE)):.0f} degrees from straight on", flush=True)

    begun = clock.time()
    moments = [LASTS]
    for (first, every), last in zip(KEPT, [*(first for first, _ in KEPT[1:]), LASTS]):
        moments += list(np.arange(first, last - 1e-6, every))
    frames, steps, touched = [], 0, None
    for moment in sorted(moments):
        while both.time < moment * HOUR - 1e-9:
            both.go(most=moment * HOUR - both.time)
            steps += 1
        centre, moving = middle_of(both)
        back = np.argsort(both.name)
        frames.append({
            "time": both.time / HOUR, "at": (both.at - centre)[back].astype(np.float32), "speed": (both.speed - moving)[back].astype(np.float32),
            "energy": both.energy[back].astype(np.float32), "shock": both.shock[back].astype(np.float32), "density": both.density[back].astype(np.float32), "wide": both.wide[back].astype(np.float32),
        })
        if len(frames) % 10 == 1:
            moving = 0.5 * (both.mass * (both.speed**2).sum(1)).sum()
            out = (np.linalg.norm(frames[-1]["at"], axis=1) > 1.3).mean() * total / 0.0123
            print(f"{moment:5.2f} hours, {steps} steps, {clock.time() - begun:.0f} s, {moving:.4f} in motion, {(both.mass * both.energy).sum():.4f} in heat, spin {np.cross(both.at, both.speed)[:, 2].sum() * each:.4f}, {out:.2f} Moons out there", flush=True)
            FOLDER.mkdir(parents=True, exist_ok=True)
            np.savez(FOLDER / "frames.npz", mass=each, of=of, kind=both.kind[back], sizes=[wide, small], **{key: np.array([frame[key] for frame in frames]) for key in frames[0]})
    np.savez(FOLDER / "frames.npz", mass=each, of=of, kind=both.kind[back], sizes=[wide, small], **{key: np.array([frame[key] for frame in frames]) for key in frames[0]})


@nb.njit(parallel=True, fastmath=True)
def held_by(at, wide, each):
    """How much energy it would take to pull everything apart."""
    sums = np.zeros(len(at))
    for i in nb.prange(len(at)):
        for j in range(len(at)):
            if j != i:
                off = at[i] - at[j]
                sums[i] += 1 / np.sqrt(off[0] ** 2 + off[1] ** 2 + off[2] ** 2 + 0.3 * wide[i] * wide[j])
    return -0.5 * each * each * sums.sum()


def check(name="frames"):
    data = np.load(FOLDER / f"{name}.npz")
    each, kind, of = float(data["mass"]), data["kind"], data["of"]
    energies, spins = [], []
    for k in (0, -1):
        at, speed = data["at"][k].astype(float), data["speed"][k].astype(float)
        at, speed = at - at.mean(0), speed - speed.mean(0)
        energies.append(0.5 * each * (speed**2).sum() + each * data["energy"][k].astype(float).sum() + held_by(at, data["wide"][k].astype(float), each))
        spins.append(each * np.cross(at, speed)[:, 2].sum())
    print(f"{len(kind):,} particles for {data['time'][-1]:.1f} hours")
    print(f"Energy went from {energies[0]:.4f} to {energies[1]:.4f}, and spin from {spins[0]:.4f} to {spins[1]:.4f}")

    # What goes round the Earth without touching it, by the way that each piece is on.
    at, speed = data["at"][-1].astype(float), data["speed"][-1].astype(float)
    far = np.linalg.norm(at, axis=1)
    weighs = each * (far < 1.1).sum()
    energy = 0.5 * (speed**2).sum(1) - weighs / far
    turn = np.linalg.norm(np.cross(at, speed), axis=1)
    lowest = turn**2 / weighs / (1 + np.sqrt(np.maximum(0, 1 + 2 * energy * turn**2 / weighs**2)))
    orbits, gone = (energy < 0) & (lowest > 1.05), energy > 0
    moon = 0.0123
    print(f"In orbit: {orbits.sum() * each / moon:.2f} Moons, of which {(kind[orbits] == 1).mean():.0%} is iron and {(of[orbits] == 1).mean():.0%} came from Theia. Gone for good: {gone.sum() * each / moon:.2f} Moons")


# --- For the app ---------------------------------------------------------------

# Columns and rows of what tells the shape of the Earth and of Theia, and how finely they are looked through.
COLUMNS, ROWS, DEEP = 72, 36, 56
# So many times a particle is as wide as there is room for it where it counts as solid ground.
SOLID = 0.042
# Until when Theia is still one piece, in hours after it all begins.
WHOLE = 1.05
# Kelvins at which rock begins to glow, and those from which on it can get no brighter.
GLOWS, DAZZLES = 2100.0, 9000.0
# What one step of the numbers for places stands for.
STEP = 1 / 1200


def directions():
    """Towards the middle of each cell of a map, as seen from inside a ball. The first row is around +z."""
    south, around = np.meshgrid((np.arange(ROWS) + 0.5) * np.pi / ROWS, (np.arange(COLUMNS) + 0.5) * 2 * np.pi / COLUMNS - np.pi, indexing="ij")
    return np.stack([np.sin(south) * np.cos(around), np.sin(south) * np.sin(around), np.cos(south)], -1)


def shape_of(at, mass, wide, heat, centre, farthest):
    """How far the ground is from the middle in each direction, and how hot it is there."""
    ways = directions()
    far = np.linspace(0.12, farthest, DEEP)
    spots = centre + ways[:, :, None] * far[:, None]
    away, near = cKDTree(at).query(spots, k=24, workers=-1)
    q = away / wide[near]
    counts = np.where(q < 1, 1 - 1.5 * q**2 + 0.75 * q**3, np.where(q < 2, 0.25 * np.clip(2 - q, 0, None) ** 3, 0)) / (np.pi * wide[near] ** 3) * mass
    density = counts.sum(-1)
    hot = (counts * heat[near]).sum(-1) / np.maximum(density, 1e-9)
    # The first gap on the way out.
    out = density < SOLID
    first = np.where(out.any(-1), out.argmax(-1), DEEP - 1).clip(1)
    rows, columns = np.indices(first.shape)
    before, after = density[rows, columns, first - 1], density[rows, columns, first]
    part = np.clip((before - SOLID) / np.maximum(before - after, 1e-9), 0, 1)
    size = far[first - 1] + part * (far[1] - far[0])
    surface = hot[rows, columns, (first - 1).clip(0)]
    return smooth(size, 0.8), smooth(surface, 0.8)


def smooth(cells, much):
    return gaussian_filter(cells, much, mode=("nearest", "wrap"))


def clump_of(at, out, each):
    """The largest lump of what goes round, which becomes the Moon."""
    some = np.flatnonzero(out)
    pairs = cKDTree(at[some]).query_pairs(0.16, output_type="ndarray")
    links = coo_matrix((np.ones(len(pairs)), pairs.T), shape=(len(some),) * 2)
    _, group = connected_components(links, directed=False)
    sizes = np.bincount(group)
    print(f"The largest lumps out there, in Moons: {', '.join(f'{size * each / 0.0123:.2f}' for size in np.sort(sizes)[::-1][:5])}")
    return some[group == sizes.argmax()]


def pack(name="frames"):
    data = np.load(FOLDER / f"{name}.npz")
    time, at, energy, of, kind, wide, each = data["time"], data["at"].astype(float), data["energy"], data["of"], data["kind"], data["wide"].astype(float), float(data["mass"])
    count = len(time)
    # How hot it looks, from 0 to 1.
    kelvin = energy * ENERGY / WARMS[kind]
    heat = np.clip((kelvin - GLOWS) / (DAZZLES - GLOWS), 0, 1) ** 0.5

    earth_shapes, earth_heats, theia_shapes, theia_heats, theia_at = [], [], [], [], []
    for k in range(count):
        size, hot = shape_of(at[k], each, wide[k], heat[k], np.zeros(3), 2.2)
        # Theia is not a part of it yet.
        if time[k] < 0.5:
            some = of == 0
            size, hot = shape_of(at[k][some], each, wide[k][some], heat[k][some], np.zeros(3), 2.2)
        earth_shapes.append(size)
        earth_heats.append(hot)
        if time[k] < WHOLE:
            some = of == 1
            middle = np.median(at[k][some], axis=0)
            size, hot = shape_of(at[k][some], each, wide[k][some], heat[k][some], middle, 1.4)
            theia_at.append(middle)
            theia_shapes.append(size)
            theia_heats.append(hot)
    earth_shapes = np.array(earth_shapes)
    # The app has the Earth as large as it is today all the time, so everything is measured by its size at each moment.
    share = np.clip(time / 6, 0, 1)
    sizes = [np.median(earth_shapes[0]), np.median(earth_shapes[-1])]
    print(f"The Earth has a radius of {sizes[0]:.3f} before and {sizes[1]:.3f} after")
    grown = sizes[0] + (sizes[1] - sizes[0]) * share
    earth_shapes = gaussian_filter(earth_shapes / grown[:, None, None], (0.6, 0, 0))
    at = at / grown[:, None, None]
    theia_shapes = np.array(theia_shapes) / grown[: len(theia_shapes), None, None]
    theia_at = np.array(theia_at) / grown[: len(theia_at), None]

    # What is thrown up, or once was, and all of Theia that can be seen.
    ways = directions()
    far = np.linalg.norm(at, axis=2)
    out = np.zeros((count, at.shape[1]), bool)
    for k in range(count):
        unit = at[k] / np.maximum(far[k], 1e-9)[:, None]
        row = (np.arccos(np.clip(unit[:, 2], -1, 1)) / np.pi * ROWS).astype(int).clip(0, ROWS - 1)
        column = ((np.arctan2(unit[:, 1], unit[:, 0]) / (2 * np.pi) + 0.5) * COLUMNS).astype(int) % COLUMNS
        out[k] = far[k] > earth_shapes[k][row, column] * 1.02
    # From just after the two touch.
    chosen = np.flatnonzero(out[time > 0.55].any(0))
    random = np.random.default_rng(16)
    random.shuffle(chosen)
    print(f"{len(chosen):,} of {at.shape[1]:,} particles are seen at some time, {out[-1].sum():,} at the end")

    clump = clump_of(at[-1], out[-1] & (far[-1] > 1.5), each)
    paths = at[:, clump]
    middle = np.median(paths, axis=1)
    spread = np.median(np.linalg.norm(paths - middle[:, None], axis=2), axis=1)
    formed = int(np.argmax((spread < 0.45) & (time > 2)))
    print(f"The lump holds together from {time[formed]:.1f} hours on, and is {np.linalg.norm(middle[-1]):.1f} radii away at the end")

    # Those next to each when it flies out, so that the app can draw more between them.
    release = np.where(out[:, chosen].any(0), out[:, chosen].argmax(0), 0)
    late = np.clip(release + int(np.searchsorted(time, 0.5)), 0, count - 1)
    beside = np.zeros((len(chosen), 3), np.uint16)
    for k in np.unique(late):
        mine = np.flatnonzero(late == k)
        beside[mine] = cKDTree(at[k, chosen]).query(at[k, chosen[mine]], k=4, workers=-1)[1][:, 1:]

    places = np.clip(np.round(at[:, chosen] / STEP), -32767, 32767).astype(np.int32)
    # What is different from going on as before, which packs far better.
    first = np.diff(places, axis=0, prepend=np.zeros_like(places[:1]))
    second = np.diff(first, axis=0, prepend=np.zeros_like(first[:1])).astype(np.int32)
    zigzag = np.where(second < 0, -2 * second - 1, 2 * second).clip(0, 65535).astype(np.uint16)
    assert (np.abs(second) < 32767).all()
    warm = np.round(heat[:, chosen] * 255).astype(np.uint8)
    warmer = np.diff(warm, axis=0, prepend=np.zeros_like(warm[:1]))

    def bytes_of(size, hot):
        return np.stack([np.clip((size - 0.6) / 1.2, 0, 1), np.clip(hot, 0, 1)], -1)

    earth_map = np.round(bytes_of(earth_shapes, np.array(earth_heats)) * 255).astype(np.uint8)
    theia_map = np.round(np.stack([np.clip(theia_shapes / 1.5, 0, 1), np.clip(np.array(theia_heats), 0, 1)], -1) * 255).astype(np.uint8)
    # One particle after the other, low bytes before high ones.
    order = zigzag.transpose(1, 2, 0)
    parts = [earth_map.tobytes(), theia_map.tobytes(), beside.tobytes(), (order & 255).astype(np.uint8).tobytes(), (order >> 8).astype(np.uint8).tobytes(), warmer.T.tobytes()]
    packed = gzip.compress(b"".join(parts), 9, mtime=0)
    (OUT / "impact.bin").write_bytes(packed)
    index = {
        "hours": [round(float(some), 4) for some in time], "columns": COLUMNS, "rows": ROWS, "count": len(chosen), "step": STEP, "whole": len(theia_at),
        "theia": np.round(theia_at, 4).tolist(), "formed": formed, "clump": np.round(middle, 3).tolist(), "spread": np.round(spread, 3).tolist(),
    }
    (OUT / "impact.json").write_text(json.dumps(index, separators=(",", ":"), allow_nan=False))
    print(f"{len(packed) / 1e6:.1f} MB")


if __name__ == "__main__":
    task = sys.argv[1] if len(sys.argv) > 1 else "run"
    if task == "run":
        run(int(sys.argv[2]) if len(sys.argv) > 2 else 45_000)
    elif task == "pack":
        pack(*sys.argv[2:])
    elif task == "check":
        check(*sys.argv[2:])
    else:
        sys.exit(__doc__)
