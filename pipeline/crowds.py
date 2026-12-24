"""Fills a space with rigid bodies that do not overlap, such as cells in blood or proteins in a cell."""

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation


def balls(mask, voxel, smallest, cover=0.97, most=60):
    """A shape as overlapping balls, around the middle of its mass: their places and radii, in the unit of `voxel`."""
    depth = ndimage.distance_transform_edt(np.pad(mask, 1)) * voxel
    middle = np.array(ndimage.center_of_mass(mask)) + 1
    left = np.pad(mask, 1).copy()
    grid = np.indices(left.shape).transpose(1, 2, 3, 0)
    whole = left.sum()
    found = []
    while len(found) < most and left.sum() > (1 - cover) * whole:
        at = np.unravel_index(np.argmax(np.where(left, depth, 0)), left.shape)
        radius = depth[at]
        if radius < smallest:
            break
        found.append([*((np.array(at) - middle) * voxel), radius])
        left &= ((grid - at) ** 2).sum(-1) * voxel**2 > (radius * 0.95) ** 2
    found = np.array(found)
    return found[:, :3], found[:, 3]


def crowd(shapes, kinds, space, seed, held=(), rounds=260, say=True):
    """
    Pushes bodies apart until hardly any overlap. `shapes` are balls as above, `kinds` says which one each
    body is, and the space repeats. The bodies in `held` are (place, turn) for the first ones, which do not move.
    Returns places and turns.
    """
    random = np.random.default_rng(seed)
    space = np.asarray(space, float)
    count = len(kinds)
    at = random.uniform(0, 1, (count, 3)) * space
    turns = Rotation.random(count, random_state=seed)
    fixed = np.zeros(count, bool)
    quaternions = turns.as_quat()
    for i, (place, turn) in enumerate(held):
        at[i], quaternions[i], fixed[i] = np.asarray(place) % space, turn.as_quat(), True
    owner = np.concatenate([np.full(len(shapes[kind][1]), i) for i, kind in enumerate(kinds)])
    local = np.concatenate([shapes[kind][0] for kind in kinds])
    radius = np.concatenate([shapes[kind][1] for kind in kinds])
    reach = np.array([np.linalg.norm(shapes[kind][0], axis=1).max() + shapes[kind][1].min() for kind in kinds])
    for step in range(rounds):
        # They start small and grow, so that they find room.
        grown = min(1.0, 0.55 + 0.6 * step / rounds)
        turned = Rotation.from_quat(quaternions[owner]).apply(local)
        ball = (at[owner] + turned * grown) % space
        pairs = cKDTree(ball, boxsize=space).query_pairs(2 * radius.max() * grown, output_type="ndarray")
        pairs = pairs[owner[pairs[:, 0]] != owner[pairs[:, 1]]]
        a, b = pairs.T
        gap = ball[a] - ball[b]
        gap -= space * np.round(gap / space)
        far = np.linalg.norm(gap, axis=1)
        over = (radius[a] + radius[b]) * grown - far
        near = over > 0
        a, b, gap, far, over = a[near], b[near], gap[near], np.maximum(far[near], 1e-9), over[near]
        push = gap / far[:, None] * over[:, None]
        move, twist, hits = np.zeros((count, 3)), np.zeros((count, 3)), np.zeros(count)
        for one, sign in ((a, 1), (b, -1)):
            np.add.at(move, owner[one], sign * push)
            np.add.at(twist, owner[one], np.cross(turned[one] * grown, sign * push))
            np.add.at(hits, owner[one], 1)
        soft = 1.0 / np.maximum(hits, 1)[:, None] ** 0.7
        free = ~fixed[:, None]
        at = (at + free * move * soft) % space
        swing = free * twist * soft / (reach[:, None] ** 2) * 2.0
        quaternions = (Rotation.from_rotvec(swing) * Rotation.from_quat(quaternions)).as_quat()
        if say and step % 40 == 39:
            print(f"  round {step + 1}: grown to {grown:.2f}, overlap at most {over.max() if len(over) else 0:.3f}, {np.mean(over) if len(over) else 0:.4f} on average, {len(over)} places", flush=True)
    return at, Rotation.from_quat(quaternions)
