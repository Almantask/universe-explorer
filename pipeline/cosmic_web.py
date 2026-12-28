"""Records how the matter around us gathered into the web that is there today.

Usage: python pipeline/cosmic_web.py begin|run|near|check|pack, after cosmic_web_fetch.py. Each takes minutes.

begin  finds a beginning that gravity turns into what is there today. It guesses, lets gravity work, compares
       with the lumps of matter that CSiBORG has around us today, and corrects the guess. To correct it well, it
       works out how today changes with every single number of the beginning. Where nothing is known, which is
       beyond 740 million light-years and for all that is small, it stays as random as it was.
run    lets gravity work on that beginning, eight times as finely, and writes down where matter is at many moments.
near   does it again for what is within 250 million light-years of us, 64 times as finely.
check  compares the end with the galaxies and clusters that are really there, and the growth with theory.
pack   makes the files for the app.

Everything is in megaparsecs with the growth of space taken out, along the axes of the sky (ICRS), with the
Sun in the middle of a cube that repeats in all directions. Time is counted by how much lumps have grown:
0 at the Big Bang and 1 today.
"""
import csv
import gzip
import json
import shutil
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from functools import partial

import jax
import jax.numpy as jnp
import numpy as np
import optax
from scipy.integrate import quad

from common import DATA, ROOT

FOLDER = DATA / "cosmic-web"
GALAXIES = ROOT / "apps/web/public/galaxies"
PUBLIC = ROOT / "apps/web/public/history"

# The universe that Planck measured (2018), which the distances of the galaxies in the app go by as well.
MATTER, ATOMS, HUBBLE, TILT, LUMPINESS = 0.3111, 0.0490, 0.6766, 0.9665, 0.8102
# Suns in a cubic megaparsec, on average.
DENSITY = 2.775e11 * HUBBLE**2 * MATTER

SIDE = 640.0
# Lumps are known up to this far away, and their masses were worked out with a slightly different speed of expansion.
KNOWN = 154 / HUBBLE
THEIR_HUBBLE = 0.705
# The one of the 101 versions whose clusters are nearest to those of another study.
VERSION = 9652

# Finding the beginning: cells along each side, then for each round how much is smoothed over in megaparsecs, how
# far off the logarithm of the density may be, and how many corrections there are.
ROUNDS = {64: [(20, 0.04, 14), (14, 0.06, 18), (10, 0.10, 30)], 128: [(8, 0.12, 14), (5, 0.18, 40)]}
FIT_STEPS = 6
# How crowded it is counts everything within about so many megaparsecs. With less, the lattice that heavy particles start on would show.
SOFT = 1.6
# Letting it run: heavy particles and cells along each side, light ones to show, moments to write down, and steps in between.
HEAVY, CELLS, SHOWN, KEPT, BETWEEN = 256, 512, 128, 12, 5

# --- How lumps grow ------------------------------------------------------------


def expansion(a):
    return np.sqrt(MATTER / a**3 + 1 - MATTER)


_sizes = np.linspace(1e-4, 1, 4001)
_growth = np.array([2.5 * MATTER * expansion(a) * quad(lambda x: 1 / (x * expansion(x)) ** 3, 1e-8, a)[0] for a in _sizes])
_growth /= _growth[-1]


def size_at(growth):
    """How large the universe is, when lumps have grown so much. 1 is today."""
    return np.interp(growth, _growth, _sizes)


def second(growth):
    """How far the growth is ahead of that in a straight line, and how fast that changes."""
    ahead = lambda d: -3 / 7 * d**2 * (MATTER / size_at(d) ** 3 / expansion(size_at(d)) ** 2) ** (-1 / 143) if d > 0 else 0.0
    small = 1e-3
    return ahead(growth), (ahead(growth + small) - ahead(max(growth - small, 0))) / (small + min(growth, small))


def lumps(k):
    """How strong waves of a length are in today's matter if they had only grown evenly (Eisenstein and Hu 1998). `k` is in waves of one radian a megaparsec."""
    def passed(k):
        w, b = MATTER * HUBBLE**2, ATOMS * HUBBLE**2
        sound = 44.5 * np.log(9.83 / w) / np.sqrt(1 + 10 * b**0.75)
        alpha = 1 - 0.328 * np.log(431 * w) * ATOMS / MATTER + 0.38 * np.log(22.3 * w) * (ATOMS / MATTER) ** 2
        shape = MATTER * HUBBLE * (alpha + (1 - alpha) / (1 + (0.43 * k * sound) ** 4))
        q = k / HUBBLE * (2.7255 / 2.7) ** 2 / shape
        log = np.log(2 * np.e + 1.8 * q)
        return log / (log + (14.2 + 731 / (1 + 62.5 * q)) * q * q)

    plain = lambda k: k**TILT * passed(k) ** 2
    ball = lambda x: 3 * (np.sin(x) - x * np.cos(x)) / x**3
    total = quad(lambda l: np.exp(3 * l) * plain(np.exp(l)) * ball(np.exp(l) * 8 / HUBBLE) ** 2 / (2 * np.pi**2), np.log(1e-4), np.log(20), limit=400)[0]
    return LUMPINESS**2 / total * plain(k)


# --- Gravity -------------------------------------------------------------------


def waves(cells, side=SIDE):
    k = 2 * np.pi / side * cells * np.fft.fftfreq(cells)
    half = 2 * np.pi / side * cells * np.fft.rfftfreq(cells)
    return [jnp.asarray(part, jnp.float32) for part in (k[:, None, None], k[None, :, None], half[None, None, :])]


def squared(k):
    """Never zero, so that one can divide by it."""
    return sum(part * part for part in k).at[0, 0, 0].set(1)


def corners(at, cells, side=SIDE):
    """The eight cells around each particle, and its share in each."""
    steps = at / side * cells - 0.5
    whole = jnp.floor(steps)
    rest = steps - whole
    whole = whole.astype(jnp.int32)
    for corner in range(8):
        side = jnp.array([corner >> axis & 1 for axis in range(3)])
        cell = (whole + side) % cells
        yield (cell[:, 0] * cells + cell[:, 1]) * cells + cell[:, 2], jnp.prod(jnp.where(side == 1, rest, 1 - rest), axis=1)


def density(at, cells, weight=None):
    """Matter in each cell. The average is 1, unless particles have a weight."""
    count = jnp.zeros(cells**3, jnp.float32)
    for cell, share in corners(at, cells):
        count = count.at[cell].add(share if weight is None else share * weight)
    return count.reshape(cells, cells, cells) * (cells**3 / at.shape[0] if weight is None else 1)


def pulls(heavy, cells, *others):
    """The way in which gravity pulls the heavy particles, and light ones too."""
    k = waves(cells)
    field = jnp.fft.rfftn(density(heavy, cells) - 1) / squared(k)
    found = [[] for _ in range(1 + len(others))]
    for part in k:
        along = jnp.fft.irfftn(1j * part * field, s=(cells,) * 3).ravel()
        for kind, at in enumerate((heavy, *others)):
            found[kind].append(sum(along[cell] * share for cell, share in corners(at, cells)))
    return [jnp.stack(parts, -1) for parts in found]


def schedule(steps):
    """For each step how long it is, its middle, and how much of the speed is kept. Few steps then grow lumps as fast as many would (List and Hahn 2024)."""
    rows = []
    ends = np.linspace(0, 1, steps + 1)
    for start, end in zip(ends[:-1], ends[1:]):
        middle = (start + end) / 2
        (ahead, before), (_, after) = second(start), second(end)
        pull = (ahead + before * (end - start) / 2) / middle - middle
        rows.append((end - start, middle, (after - pull) / (before - pull)))
    return jnp.asarray(np.array(rows, np.float32))


def step(state, row, cells):
    """`state` has places and speeds: first of what is heavy, then of what is light."""
    length, middle, kept = row
    state = [(at + speed * length / 2, speed) for at, speed in state]
    pulled = pulls(state[0][0], cells, *(at for at, _ in state[1:]))
    state = [(at, kept * speed + (1 - kept) * pull / middle) for (at, speed), pull in zip(state, pulled)]
    return [(at + speed * length / 2, speed) for at, speed in state]


def lattice(count):
    line = (jnp.arange(count) + 0.5) * SIDE / count
    return jnp.stack(jnp.meshgrid(line, line, line, indexing="ij"), -1).reshape(-1, 3).astype(jnp.float32)


def strengths(cells):
    """What to multiply white noise with, wave by wave, to get matter as lumpy as it is."""
    k = np.sqrt(np.array(squared(waves(cells))))
    strength = np.sqrt(lumps(k) / (SIDE / cells) ** 3).astype(np.float32)
    strength[0, 0, 0] = 0
    return jnp.asarray(strength)


def ways(noise, strength):
    """Where each place on the lattice sets out to, from white noise."""
    cells = noise.shape[0]
    k = waves(cells)
    field = jnp.fft.rfftn(noise) * strength / squared(k)
    return jnp.stack([jnp.fft.irfftn(1j * part * field, s=noise.shape).ravel() for part in k], -1)


def smooth(field, width):
    # Not `squared`, which would take the average away.
    k = sum(part * part for part in waves(field.shape[0]))
    return jnp.fft.irfftn(jnp.fft.rfftn(field) * jnp.exp(-k * width**2 / 2), s=field.shape)


# --- Finding the beginning -----------------------------------------------------


def known_lumps(version=VERSION):
    """Places of the lumps, measured from the Sun, and their masses in Suns."""
    table = np.loadtxt(FOLDER / f"FOF_catalogues/FOF_catalogue_{version}.dat")
    return table[:, :3] / HUBBLE, table[:, 3] / THEIR_HUBBLE


def finer(noise, cells, seed):
    """The same noise on a finer grid, with new noise for what is too small for the coarser one."""
    coarse = noise.shape[0]
    fresh = np.fft.rfftn(np.random.default_rng(seed).standard_normal((cells,) * 3, dtype=np.float32))
    old = np.fft.rfftn(np.asarray(noise)) * (cells / coarse) ** 1.5
    half = coarse // 2
    # Without the shortest waves of the coarser one, which have no direction.
    low = np.r_[0:half, cells - half + 1:cells]
    source = np.r_[0:half, half + 1:coarse]
    fresh[np.ix_(low, low, np.arange(half))] = old[np.ix_(source, source, np.arange(half))]
    return np.fft.irfftn(fresh, s=(cells,) * 3, axes=(0, 1, 2)).astype(np.float32)


def begin():
    places, masses = known_lumps()
    prior = noise = None
    for cells, rounds in ROUNDS.items():
        if noise is None:
            prior = noise = np.random.default_rng(7).standard_normal((cells,) * 3, dtype=np.float32)
        else:
            prior, noise = finer(prior, cells, 8), finer(noise, cells, 8)
        noise = find(cells, rounds, jnp.asarray(noise), jnp.asarray(prior), places, masses)
        np.save(FOLDER / f"beginning-{cells}.npy", np.asarray(noise))


def find(cells, rounds, noise, prior, places, masses):
    cell = SIDE / cells
    start, strength, rows = lattice(cells), strengths(cells), schedule(FIT_STEPS)

    @jax.jit
    def today(noise):
        one = jax.checkpoint(partial(step, cells=cells))
        state, _ = jax.lax.scan(lambda state, row: (one(state, row), None), [(start, ways(noise, strength))], rows)
        return density(state[0][0] % SIDE, cells)

    line = (np.arange(cells) + 0.5) * cell - SIDE / 2
    away = np.sqrt(line[:, None, None] ** 2 + line[None, :, None] ** 2 + line[None, None, :] ** 2)
    # Small lumps count for more than their mass, because they stand for matter that is in none (Hamaus et al. 2010).
    weight = jnp.asarray((masses + 3 * masses.min()) / 1e13, jnp.float32)
    crowd = density(jnp.asarray(places + SIDE / 2, jnp.float32), cells, weight)
    inside = jnp.asarray(away < KNOWN - 1, jnp.float32)
    typical = today(jnp.asarray(np.random.default_rng(99).standard_normal((cells,) * 3, dtype=np.float32)))

    def wanted(width):
        """The lumps say where it is emptier or more crowded than elsewhere, and theory how much matter there is in the emptiest and most crowded places."""
        field = np.asarray(smooth(crowd, width) / jnp.maximum(smooth(inside, width), 0.05))
        on = away < KNOWN - 1.5 * width
        amounts = np.sort(np.log(np.maximum(np.asarray(smooth(typical, width)), 1e-3)).ravel())
        order = field[on].argsort().argsort()
        goal = np.zeros_like(field)
        goal[on] = np.interp((order + 0.5) / len(order), (np.arange(len(amounts)) + 0.5) / len(amounts), amounts)
        return jnp.asarray(goal, jnp.float32), jnp.asarray(on)

    def gap(noise, goal, on, width):
        return jnp.where(on, jnp.log(jnp.maximum(smooth(today(noise), width), 1e-3)) - goal, 0)

    def cost(noise, goal, on, width, error):
        # Places closer together than is smoothed over do not count as separate ones.
        share = cell**3 / ((4 * np.pi) ** 1.5 * width**3)
        return 0.5 * share * jnp.sum(gap(noise, goal, on, width) ** 2) / error**2 + 0.5 * jnp.sum((noise - prior) ** 2)

    search = optax.scale_by_zoom_linesearch(max_linesearch_steps=8, initial_guess_strategy="one")
    method = optax.lbfgs(memory_size=12, linesearch=search)

    @jax.jit
    def correct(noise, state, goal, on, width, error):
        given = {"goal": goal, "on": on, "width": width, "error": error}
        value, slope = optax.value_and_grad_from_state(cost)(noise, state=state, **given)
        change, state = method.update(slope, state, noise, value=value, grad=slope, value_fn=cost, **given)
        return optax.apply_updates(noise, change), state, value

    started = time.time()
    for width, error, turns in rounds:
        goal, on = wanted(width)
        state = method.init(noise)
        for turn in range(1, turns + 1):
            noise, state, value = correct(noise, state, goal, on, width, error)
            if turn % 10 == 0 or turn == turns:
                off, aim = np.asarray(gap(noise, goal, on, width))[on], np.asarray(goal)[on]
                print(f"{cells} cells, smoothed over {width} Mpc, turn {turn}: cost {float(value):.0f}, off by {off.std():.3f} of {aim.std():.3f}, "
                      f"correlation {np.corrcoef(off + aim, aim)[0, 1]:.3f}, {time.time() - started:.0f} s", flush=True)
    return noise


# --- Letting it run ------------------------------------------------------------


def spread(count=SHOWN):
    """Places for the particles to show, so many along each side: even, but without the pattern of a lattice. They push each other apart until they are."""
    random = np.random.default_rng(5)
    at = lattice(count) + jnp.asarray(random.uniform(-0.5, 0.5, (count**3, 3)) * SIDE / count, jnp.float32)
    push = jax.jit(lambda at: (at - 0.6 * pulls(at, 2 * count)[0]) % SIDE)
    for _ in range(25):
        at = push(at)
    counts = np.asarray(density(at, count // 4))
    print(f"Spread out: cubes of 4 particles along each side hold the same to within {counts.std():.2%}", flush=True)
    return at


def run():
    noise = jnp.asarray(finer(np.load(FOLDER / "beginning-128.npy"), HEAVY, 9))
    heavy, light = lattice(HEAVY), spread()
    way = ways(noise, strengths(HEAVY))
    # Light ones set out the way that the lattice does where they are.
    theirs = jnp.stack([sum(way[cell, axis] * share for cell, share in corners(light, HEAVY)) for axis in range(3)], -1)
    state = [(heavy, way), (light, theirs)]
    rows = schedule((KEPT - 1) * BETWEEN)
    one = jax.jit(partial(step, cells=CELLS))
    kept = [np.asarray(light)]
    crowded = [np.ones(len(light), np.float32)]
    tested = []
    amounts = [(0.0, None)]
    started = time.time()
    for number, row in enumerate(rows, 1):
        state = one(state, row)
        grown = number / len(rows)
        kept_now = number % BETWEEN == 0
        (kept if kept_now else tested).append(np.asarray(state[1][0]) if kept_now else (grown, np.asarray(state[1][0][::61])))
        if kept_now:
            amounts.append((grown, spectrum(state[0][0])))
            crowded.append(np.asarray(crowd_at(state[1][0], smooth(density(state[0][0] % SIDE, CELLS), SOFT))))
        if number % 5 == 0:
            print(f"Step {number} of {len(rows)}, {time.time() - started:.0f} s", flush=True)
    np.save(FOLDER / "kept.npy", np.stack(kept))
    np.save(FOLDER / "crowded.npy", np.stack(crowded))
    np.savez(FOLDER / "tested.npz", grown=[grown for grown, _ in tested], at=np.stack([at for _, at in tested]))
    np.savez(FOLDER / "amounts.npz", grown=[grown for grown, _ in amounts[1:]], amounts=np.stack([amount for _, amount in amounts[1:]]))
    np.save(FOLDER / "today.npy", np.asarray(density(state[0][0] % SIDE, CELLS)))


def crowd_at(at, field):
    """How dense it is around each particle. The average is 1."""
    flat = field.ravel()
    return sum(flat[cell] * share for cell, share in corners(at % SIDE, len(field)))


def spectrum(at, cells=128):
    """How strong waves of six lengths are, from the longest."""
    field = jnp.abs(jnp.fft.rfftn(density(at % SIDE, cells))) ** 2 * (SIDE / cells**2) ** 3
    k = np.sqrt(np.asarray(squared(waves(cells))))
    k[0, 0, 0] = 0
    twice = np.full(k.shape, 2.0)
    twice[:, :, 0] = 1
    edges = 2 * np.pi / SIDE * np.array([0.5, 2.5, 4.5, 6.5, 9.5, 13.5, 20.5])
    found = np.asarray(field)
    return np.array([np.average(found[ring], weights=twice[ring]) for low, high in zip(edges[:-1], edges[1:]) for ring in [(k > low) & (k <= high)]])


# --- Near us, more finely ------------------------------------------------------

# A cube around the Sun with smaller particles, and a finer grid for how those pull on each other. Farther out,
# large ones do, because only their pull from afar counts.
NEAR_SIDE, NEAR_HEAVY, NEAR_CELLS, FAR_HEAVY = 240.0, 256, 512, 128
# Pulls from farther than about this many megaparsecs come from the grid over everything, and all others from the fine one.
SPLIT = 1.7
# The ones to show: so many along each side of a cube of so many megaparsecs. Kept are those that ever come this near to the Sun.
NEAR_SHOWN, NEAR_SPREAD, NEAR_REACH = 176, 220.0, 78.0
NEAR_SOFT = 0.8
NEAR_CORNER = (SIDE - NEAR_SIDE) / 2


def near_start(noise):
    """Large particles far away, small ones near us and light ones to show, each with the way it sets out."""
    cells = len(noise)
    k = waves(cells)
    # The same waves as in the run of everything, on a grid twice as fine, so that reading off in between loses little.
    field = np.asarray(jnp.fft.rfftn(jnp.asarray(noise)) * strengths(cells) / squared(k))
    wide = np.zeros((CELLS, CELLS, CELLS // 2 + 1), np.complex64)
    half = cells // 2
    low, source = np.r_[0:half, CELLS - half + 1:CELLS], np.r_[0:half, half + 1:cells]
    wide[np.ix_(low, low, np.arange(half))] = field[np.ix_(source, source, np.arange(half))] * (CELLS / cells) ** 3
    # And those too short for it, which are made up, in the cube near us only.
    limit = np.pi * cells / SIDE
    near_k = [np.asarray(part) for part in waves(NEAR_HEAVY, NEAR_SIDE)]
    longest = np.maximum(np.maximum(np.abs(near_k[0]), np.abs(near_k[1])), np.abs(near_k[2]))
    size = np.sqrt(sum(part * part for part in near_k))
    size[0, 0, 0] = 1
    strength = np.where(longest >= limit, np.sqrt(lumps(size) / (NEAR_SIDE / NEAR_HEAVY) ** 3), 0).astype(np.float32)
    short = np.fft.rfftn(np.random.default_rng(10).standard_normal((NEAR_HEAVY,) * 3, dtype=np.float32)).astype(np.complex64) * strength / size**2

    far = np.asarray(lattice(FAR_HEAVY))
    far = far[np.any(np.abs(far - SIDE / 2) > NEAR_SIDE / 2, axis=1)]
    small = np.asarray(lattice(NEAR_HEAVY)) * NEAR_SIDE / SIDE + NEAR_CORNER
    light = np.asarray(spread(NEAR_SHOWN)) * NEAR_SPREAD / SIDE + (SIDE - NEAR_SPREAD) / 2
    found = [np.zeros_like(at) for at in (far, small, light)]
    for axis in range(3):
        along = jnp.fft.irfftn(1j * waves(CELLS)[axis] * jnp.asarray(wide), s=(CELLS,) * 3).ravel()
        nearby = jnp.fft.irfftn(1j * jnp.asarray(near_k[axis]) * jnp.asarray(short, jnp.complex64), s=(NEAR_HEAVY,) * 3).ravel()
        for kind, at in enumerate((far, small, light)):
            found[kind][:, axis] = sum(along[cell] * share for cell, share in corners(jnp.asarray(at), CELLS))
            if kind > 0:
                found[kind][:, axis] += np.asarray(sum(nearby[cell] * share for cell, share in corners(jnp.asarray(at - NEAR_CORNER), NEAR_HEAVY, NEAR_SIDE)))
    return [(jnp.asarray(at, jnp.float32), jnp.asarray(way, jnp.float32)) for at, way in zip((far, small, light), found)]


# How much matter each particle adds to a cell of the grid over everything.
FAR_MASS = (CELLS / FAR_HEAVY) ** 3
NEAR_MASS = (CELLS * NEAR_SIDE / NEAR_HEAVY / SIDE) ** 3
FINER = (SIDE / CELLS * NEAR_CELLS / NEAR_SIDE) ** 3


def in_near(at):
    here = at - NEAR_CORNER
    return here, jnp.all((here > 0) & (here < NEAR_SIDE), axis=1)


def near_density(far, small):
    total = jnp.zeros((NEAR_CELLS,) * 3, jnp.float32)
    for at, mass in ((far % SIDE, FAR_MASS), (small, NEAR_MASS)):
        here, inside = in_near(at)
        for cell, share in corners(here, NEAR_CELLS, NEAR_SIDE):
            total = total.ravel().at[cell].add(share * inside * mass * FINER).reshape(total.shape)
    return total


def near_pulls(far, small, light):
    kinds = (far, small, light)
    found = [[0, 0, 0] for _ in kinds]
    total = density(far, CELLS, FAR_MASS) + density(small, CELLS, NEAR_MASS)
    k = waves(CELLS)
    whole = jnp.fft.rfftn(total - 1) / squared(k)
    # Those far away only have this grid, so they get all of its pull.
    for group, field in ((kinds[:1], whole), (kinds[1:], whole * jnp.exp(-squared(k) * SPLIT**2))):
        for axis, part in enumerate(k):
            along = jnp.fft.irfftn(1j * part * field, s=(CELLS,) * 3).ravel()
            for at in group:
                found[[at is kind for kind in kinds].index(True)][axis] = sum(along[cell] * share for cell, share in corners(at, CELLS))
    k = waves(NEAR_CELLS, NEAR_SIDE)
    field = jnp.fft.rfftn(near_density(far, small) - 1) / squared(k) * -jnp.expm1(-squared(k) * SPLIT**2)
    for axis, part in enumerate(k):
        along = jnp.fft.irfftn(1j * part * field, s=(NEAR_CELLS,) * 3).ravel()
        for kind, at in enumerate(kinds[1:], 1):
            here, inside = in_near(at)
            found[kind][axis] += inside * sum(along[cell] * share for cell, share in corners(here, NEAR_CELLS, NEAR_SIDE))
    return [jnp.stack(parts, -1) for parts in found]


@jax.jit
def near_step(state, row):
    length, middle, held = row
    state = [(at + speed * length / 2, speed) for at, speed in state]
    pulled = near_pulls(*(at for at, _ in state))
    state = [(at, held * speed + (1 - held) * pull / middle) for (at, speed), pull in zip(state, pulled)]
    return [(at + speed * length / 2, speed) for at, speed in state]


def near():
    state = near_start(finer(np.load(FOLDER / "beginning-128.npy"), HEAVY, 9))
    rows = schedule((KEPT - 1) * BETWEEN)
    kept, crowded = [np.asarray(state[2][0])], [np.ones(len(state[2][0]), np.float32)]
    started = time.time()

    @jax.jit
    def crowds(far, small, light):
        k = waves(NEAR_CELLS, NEAR_SIDE)
        field = jnp.fft.irfftn(jnp.fft.rfftn(near_density(far, small)) * jnp.exp(-sum(part * part for part in k) * NEAR_SOFT**2 / 2), s=(NEAR_CELLS,) * 3).ravel()
        return sum(field[cell] * share for cell, share in corners(light - NEAR_CORNER, NEAR_CELLS, NEAR_SIDE))

    for number, row in enumerate(rows, 1):
        state = near_step(state, row)
        if number % BETWEEN == 0:
            kept.append(np.asarray(state[2][0]))
            crowded.append(np.asarray(crowds(*(at for at, _ in state))))
        if number % 5 == 0 or number == 1:
            print(f"Step {number} of {len(rows)}, {time.time() - started:.0f} s", flush=True)
    kept, crowded = np.stack(kept), np.stack(crowded)
    ever = np.linalg.norm(kept - SIDE / 2, axis=2).min(axis=0) < NEAR_REACH
    print(f"{ever.sum():,} of {len(ever):,} ever come within {NEAR_REACH:.0f} Mpc")
    np.save(FOLDER / "near_kept.npy", kept[:, ever])
    np.save(FOLDER / "near_crowded.npy", crowded[:, ever])
    np.save(FOLDER / "near_today.npy", np.asarray(near_density(state[0][0], state[1][0])))


# --- Checking ------------------------------------------------------------------


def clusters():
    """Where the clusters are, from the Sun, by another study. Its distances are brought to the same speed of expansion."""
    with (FOLDER / "clusters.csv").open(encoding="utf-8") as file:
        return {row["Cluster name"]: (np.array([float(row[f"Coords_eq_{axis} (Mpc) Q50"]) for axis in "xyz"]) - 500) * 0.681 / HUBBLE for row in csv.DictReader(file)}


def near_galaxies(reach):
    """The app's own near galaxies, from its tiles."""
    index = json.loads((GALAXIES / "index.json").read_text(encoding="utf-8"))
    found = []
    for key, (count, *_) in index["nodes"].items():
        corner, size = np.array(index["corner"], float), index["size"]
        for digit in map(int, key[1:]):
            size /= 2
            corner = corner + size * np.array([digit & 1, digit >> 1 & 1, digit >> 2 & 1])
        if not count or np.linalg.norm(np.maximum(np.maximum(corner, -corner - size), 0)) > reach:
            continue
        words = np.fromfile(GALAXIES / f"{key}.bin", "<u4").reshape(-1, 3)
        at = corner + ((words & 2**21 - 1) + 0.5) * size / 2**21
        found.append(at[(words[:, 2] >> 21 & 7 == 0) & (np.linalg.norm(at, axis=1) < reach)])
    return np.concatenate(found)


def heavy_lumps(field, least=1e14):
    """Middles and masses of lumps: from each peak outwards, as far as it is 200 times as dense as on average."""
    from scipy.ndimage import maximum_filter
    cell = SIDE / len(field)
    peaks = np.argwhere((field == maximum_filter(field, 5, mode="wrap")) & (field > 60))
    offsets = np.stack(np.meshgrid(*[np.arange(-4, 5)] * 3, indexing="ij"), -1).reshape(-1, 3)
    away = np.linalg.norm(offsets, axis=1) * cell
    order = np.argsort(away)
    around = field[tuple(((peaks[:, None] + offsets[order]) % len(field)).transpose(2, 0, 1))]
    inside = np.cumsum(around, 1) * cell**3
    volume = np.arange(1, len(order) + 1) * cell**3
    dense = inside / volume > 200
    last = np.where(dense.any(1), dense.shape[1] - 1 - dense[:, ::-1].argmax(1), 0)
    mass = inside[np.arange(len(peaks)), last] * DENSITY
    keep = mass > least
    return (peaks[keep] + 0.5) * cell - SIDE / 2, mass[keep]


def check():
    from scipy.ndimage import gaussian_filter, map_coordinates
    today = np.load(FOLDER / "today.npy")
    good = True

    def report(name, right, text):
        nonlocal good
        good &= bool(right)
        print(f"{'ok ' if right else 'BAD'} {name}: {text}")

    at, mass = heavy_lumps(today)
    print(f"{len(at)} lumps of over 10^14 Suns, one in a ball of {(3 / (4 * np.pi) * SIDE**3 / len(at)) ** (1 / 3):.0f} Mpc on average")
    off = {name: np.linalg.norm(at - place, axis=1).min() for name, place in clusters().items()}
    three = {name: gap for name, gap in off.items() if name.split()[0] in ("Virgo", "Coma", "Perseus")}
    report("Virgo, Coma and Perseus within 8 Mpc", max(three.values()) < 8, ", ".join(f"{name} {gap:.1f}" for name, gap in three.items()))
    print("    all of them: " + ", ".join(f"{name} {gap:.1f}" for name, gap in off.items()))

    galaxies = near_galaxies(200)
    galaxies = galaxies[np.linalg.norm(galaxies, axis=1) > 15]
    blurred = np.asarray(smooth(jnp.asarray(today), 5))
    there = lambda at: blurred[tuple(np.floor((at + SIDE / 2) / SIDE * CELLS).astype(int).T)].mean()
    random = np.random.default_rng(0)
    turned = [there(galaxies @ np.linalg.qr(random.standard_normal((3, 3)))[0]) for _ in range(40)]
    report("matter where the galaxies are", there(galaxies) > np.mean(turned) + 5 * np.std(turned), f"{there(galaxies):.2f} times the average at {len(galaxies):,} of them, and {np.mean(turned):.2f} ± {np.std(turned):.2f} if they are turned at random")

    amounts = np.load(FOLDER / "amounts.npz")
    # The longest waves still grow evenly. Shorter ones do so at first.
    first = amounts["amounts"][0] / amounts["grown"][0] ** 2
    for moment in (2, 4, 6, 8, 10):
        ratio = np.sqrt(amounts["amounts"][moment][:2].mean() / amounts["grown"][moment] ** 2 / first[:2].mean())
        report(f"growth until {amounts['grown'][moment]:.2f}", abs(ratio - 1) < 0.05, f"{ratio:.3f} of what theory says")

    kept, tested = np.load(FOLDER / "kept.npy", mmap_mode="r"), np.load(FOLDER / "tested.npz")
    some = np.array(kept[:, ::61])
    errors = np.concatenate([np.linalg.norm(curve(some, grown) - at, axis=1) for grown, at in zip(tested["grown"], tested["at"])])
    report("between the moments", np.percentile(errors, 99) < 0.5, f"99 of 100 within {np.percentile(errors, 99):.2f} Mpc, half within {np.median(errors):.3f}")
    # The finer run near us has to lead to the same, except for what is too small for the first one.
    line = np.arange(-84, 84.1, 2) + SIDE / 2
    at = np.stack(np.meshgrid(line, line, line, indexing="ij"))
    here = np.linalg.norm(at - SIDE / 2, axis=0) < 80
    logs = [np.log(np.maximum(map_coordinates(gaussian_filter(field, 5 / cell), (at - corner) / cell - 0.5, order=1)[here], 1e-3))
            for field, corner, cell in ((np.load(FOLDER / "near_today.npy"), NEAR_CORNER, NEAR_SIDE / NEAR_CELLS), (today[144:368, 144:368, 144:368], 144 * SIDE / CELLS, SIDE / CELLS))]
    same = np.corrcoef(*logs)[0, 1]
    report("the finer run near us", same > 0.95, f"correlation of {same:.3f} with the run of everything, smoothed over 5 Mpc")

    moved = np.linalg.norm(some[-1] - some[0], axis=1)
    print(f"Matter moved {np.sqrt((moved**2).mean()):.1f} Mpc")
    if not good:
        sys.exit("Not good enough")


def curve(kept, grown):
    """Where things are between the moments that were kept, as the app works it out: a curve through four of them."""
    last = len(kept) - 1
    before = min(int(grown * last), last - 1)
    share = grown * last - before
    one, two, three, four = (kept[min(max(before + i, 0), last)] for i in (-1, 0, 1, 2))
    # At both ends there is no further moment, so it goes on as it did.
    one = 2 * two - three if before == 0 else one
    four = 2 * three - two if before == last - 1 else four
    return 0.5 * (2 * two + (three - one) * share + (2 * one - 5 * two + 4 * three - four) * share**2 + (3 * two - one - 3 * three + four) * share**3)


# --- Files for the app ---------------------------------------------------------

# Places are kept to within this many megaparsecs, and how crowded it is in so many steps for each doubling.
STEP, DOUBLING = 0.1, 4
# The cube is cut into so many blocks along each side, to draw only those in view.
BLOCKS = 4


# How far matter has moved is kept for places so many to a side, in steps of so many megaparsecs.
PLACES, MOVE = 64, 0.4


def moves(kept):
    """How far what is at a place today was from there at each moment but the last, for the galaxies to go along. x, y and z of all places, one moment after another."""
    today = jnp.asarray(kept[-1])
    spread = lambda values: smooth(density(today % SIDE, PLACES, values), 5.0)
    there = spread(jnp.ones(len(today), jnp.float32))
    found = []
    for moment in range(len(kept) - 1):
        way = jnp.asarray(kept[moment]) - today
        found.append(np.stack([np.asarray(spread(way[:, axis]) / jnp.maximum(there, 1e-3)) for axis in range(3)]))
    steps = np.round(np.stack(found) / MOVE)
    print(f"What is in one place today has moved {np.sqrt((found[0]**2).sum(0).mean()):.1f} Mpc, at most {np.abs(found[0]).max():.0f} along one side")
    return np.clip(steps, -127, 127).astype(np.int8)


def in_blocks():
    """The order of the particles. All of one block come together, and in each a fair sample of 1 in 64 comes first, then those that make it 1 in 8, then the others."""
    number = np.arange(SHOWN**3)
    at = np.stack(np.unravel_index(number, (SHOWN,) * 3), -1)
    wide = SHOWN // BLOCKS
    block = np.ravel_multi_index((at // wide).T, (BLOCKS,) * 3)
    # Not every other one along each side, which would show as a pattern: a different one of each eight, and of each eight of those.
    random = np.random.default_rng(3)
    small, large = np.ravel_multi_index((at // 2).T, (SHOWN // 2,) * 3), np.ravel_multi_index((at // 4).T, (SHOWN // 4,) * 3)
    draw = random.random(len(number))
    first = np.zeros(len(number), int) + 2
    order = np.lexsort((draw, small))
    chosen = order[::8]
    first[chosen] = 1
    first[chosen[np.lexsort((draw[chosen], large[chosen]))[::8]]] = 0
    return np.lexsort((number, first, block)).reshape(BLOCKS**3, -1)


# The finer run is kept more finely too. It takes over from the other one between these distances from the Sun.
NEAR_STEP, TAKES_OVER = 0.05, (60, 74)
# When the gas between galaxies cleared, in the middle and as sizes of the universe that a byte can tell.
CLEARED, CLEARED_FROM, CLEARED_TO = 1 / 8.7, 1 / 12, 1 / 6


def near_order():
    """The finer particles: first a fair sample of one in eight, and how many those are."""
    first = np.load(FOLDER / "near_kept.npy", mmap_mode="r")[0]
    wide = 2 * NEAR_SPREAD / NEAR_SHOWN
    cube = np.ravel_multi_index(np.floor((first - NEAR_CORNER) / wide).astype(int).T, (int(NEAR_SIDE / wide) + 2,) * 3)
    draw = np.random.default_rng(4).random(len(first))
    chosen = np.lexsort((draw, cube))[::8]
    chosen = chosen[: len(chosen) // 8 * 8]
    return np.concatenate([chosen, np.setdiff1d(np.arange(len(first)), chosen)]), len(chosen)


def clearing():
    """How large the universe was when the gas in each place cleared: earlier where there was more matter (Battaglia et al. 2013), and half of it by the time that Planck measured."""
    noise = np.load(FOLDER / "beginning-128.npy")
    k = np.sqrt(np.asarray(squared(waves(len(noise)))))
    follows = 0.593 / (1 + k / (0.185 * HUBBLE)) ** 0.564
    ahead = np.fft.irfftn(np.fft.rfftn(noise) * np.asarray(strengths(len(noise))) * follows, s=noise.shape, axes=(0, 1, 2)) * np.interp(CLEARED, _sizes, _growth)
    ahead = ahead.reshape(PLACES, 2, PLACES, 2, PLACES, 2).mean((1, 3, 5))
    sizes = CLEARED / (1 + ahead)
    early, late = np.percentile(sizes, [1, 99])
    print(f"Gas cleared when the universe was {early:.3f} to {late:.3f} of its size today, redshift {1 / early - 1:.1f} to {1 / late - 1:.1f}")
    return np.clip(np.round((sizes - CLEARED_FROM) / (CLEARED_TO - CLEARED_FROM) * 255), 0, 255).astype(np.uint8)


def packed(values):
    """Numbers of 16 bits, as all low bytes and then all high ones, which can be squeezed better."""
    small = values.astype("<i2")
    assert np.array_equal(small, values)
    return small.reshape(-1).view(np.uint8).reshape(-1, 2).T.tobytes()


def pack():
    """Two files for each moment, squeezed with gzip: `few` with every eighth particle, for phones and for what is far away, and `rest`.
    And the same again for the finer run, as `near-few` and `near-rest`.

    Each goes through the blocks. It has x of all its particles, then y, then z, as 16-bit numbers, and then a byte for each with
    how crowded it is there. The first moment has places, in steps of STEP from the corner of the cube. The second has how far
    each has moved since. All later ones have how far each is from where it would be, had it gone on as it did between the two
    moments before. The bytes are how much they have changed since the moment before.
    """
    whole, close = ([np.load(FOLDER / f"{before}{name}.npy", mmap_mode="r") for name in ("kept", "crowded")] for before in ("", "near_"))
    order = in_blocks()
    few = order.shape[1] // 8
    near, near_few = near_order()
    fresh = PUBLIC.with_name("history-new")
    shutil.rmtree(fresh, ignore_errors=True)
    fresh.mkdir(parents=True)
    files = []
    for name, (kept, crowded), step, part in (("few", whole, STEP, order[:, :few].ravel()), ("rest", whole, STEP, order[:, few:].ravel()),
                                              ("near-few", close, NEAR_STEP, near[:near_few]), ("near-rest", close, NEAR_STEP, near[near_few:])):
        before = older = None
        crowd_before = 0
        for moment in range(len(kept)):
            now = np.round(np.asarray(kept[moment])[part] / step).astype(np.int32)
            crowd = np.clip(np.round(DOUBLING * np.log2(np.maximum(np.asarray(crowded[moment])[part], 1e-3))), -20, 60).astype(int)
            guess = 0 if before is None else before if older is None else 2 * before - older
            content = packed((now - guess).T) + (crowd - crowd_before).astype(np.int8).tobytes()
            files.append((fresh / f"{name}-{moment}.bin", content))
            older, before, crowd_before = before, now, crowd
    moved = moves(whole[0])
    # Each as what has changed since the moment before.
    changed = np.concatenate([moved[:1], np.diff(moved.astype(np.int16), axis=0).astype(np.int8)])
    files.append((fresh / "moves.bin", changed.tobytes()))
    files.append((fresh / "cleared.bin", clearing().tobytes()))
    with ThreadPoolExecutor() as pool:
        sizes = dict(zip([path.name for path, _ in files], pool.map(lambda file: file[0].write_bytes(gzip.compress(file[1], 7, mtime=0)) / 1e6, files)))
    index = {"side": SIDE, "step": STEP, "doubling": DOUBLING, "moments": len(whole[0]), "blocks": BLOCKS, "few": few, "all": order.shape[1], "places": PLACES, "move": MOVE,
             "cleared": [CLEARED_FROM, CLEARED_TO], "near": {"step": NEAR_STEP, "few": near_few, "all": len(near), "each": (NEAR_SPREAD / NEAR_SHOWN) ** 3, "from": TAKES_OVER[0], "to": TAKES_OVER[1]}}
    (fresh / "index.json").write_text(json.dumps(index) + "\n", encoding="utf-8", newline="\n")
    shutil.rmtree(PUBLIC, ignore_errors=True)
    fresh.rename(PUBLIC)
    print(f"{sum(sizes.values()):.1f} MB: " + ", ".join(f"{name} {size:.1f}" for name, size in sizes.items()))


if __name__ == "__main__":
    {"begin": begin, "run": run, "near": near, "check": check, "pack": pack}[sys.argv[1]]()
