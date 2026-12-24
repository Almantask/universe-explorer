import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  EARTH_RADIUS,
  levelAxes,
  locate,
  placeFocus,
  smoothstep,
  surfaceNormal,
  surfacePoint,
  type CameraPose,
  type Focus,
  type Frame,
  type FrameTree,
  type Site,
} from '@universe/engine';
import type { Atom, Crystal, Earth, PlacedSpot, Spot } from '@universe/layers';
import { ELEMENTS, STANDS, THINGS, type StandName, type ThingFacts, type ThingName } from './things';

export { THINGS, type ThingName } from './things';

/** Something to zoom into, where it stands now. */
export interface Thing extends ThingFacts {
  /** Where its stand is on the ground, in the garden's frame. The same for all things on it. */
  at: Vector3;
  /** Around the grain, in millimetres. Two things a few millimetres apart have it in common. */
  object: Frame;
  /** The grain, in micrometres. */
  grain: Frame;
  /** Between the atoms, in nanometres. */
  lattice: Frame;
}

/** What things stand or lie on. */
export interface Stand {
  name: StandName;
  at: Vector3;
}

/** From this many metres away the things are named. */
export const SEEN_FROM = 150;
/** Room needed around a stand, and between two, in metres. Where there is not enough of it, less has to do. */
const ROOM: [number, number][] = [[1.7, 3.6], [1.1, 3.6], [0.7, 2.8]];
/** How far a person has to stay from a box, in metres. */
const ELBOW = 0.35;
/** Eyes are this high while walking. The view has to rise to it before it can walk off. */
const EYE_HEIGHT = 1.72;
/** Eyes pass well above a table, but a person does not. So everything keeps them out up to this height, in metres. */
const NOBODY_BELOW = EYE_HEIGHT + 0.5;
/** The atoms are balls from below this many metres, and can be gone to and clicked. */
export const ATOMS_FROM = 60e-9;
/** From the middle of an opening one can go this far in nanometres. */
const FARTHEST_ATOM = 900;
/** How far a slanted thing leans towards the front, in radians. */
export const SLANT = (35 * Math.PI) / 180;
/** The camera can come this near, as log10 of metres: about the size of an atom. */
export const NEAREST_LOG = -10;

export class Garden {
  readonly stands: Stand[];
  readonly things: Thing[];
  readonly frame: Frame;
  /** Whether it has found a place yet. */
  placed = false;
  private readonly tree: FrameTree;
  private readonly earth: Earth;
  private readonly planet: Frame;
  /** The place it stands in front of. */
  private home: Pick<Spot, 'position' | 'axes'>;
  /** Somebody came here with a link to one of the things, which stays where the link says. */
  fixed: Thing | null = null;
  /** Called when something that takes a moment to load has arrived. */
  onChange: () => void = () => {};
  private waiting = 0;
  private readonly arrivals = new Map<ThingName, Promise<void>>();
  /** Moves the frames. Whoever holds the camera can keep it from moving along. */
  shift: (move: () => void) => void = (move) => move();

  constructor(tree: FrameTree, earth: Earth, home: Pick<Spot, 'position' | 'axes'>) {
    this.tree = tree;
    this.earth = earth;
    this.planet = tree.get('planet');
    this.home = home;
    this.frame = tree.add({
      id: 'garden',
      name: 'Earth',
      parent: 'planet',
      metresPerUnit: 1,
      contentRadiusMetres: 60,
      enterMetres: 80,
      exitMetres: 120,
      nearMetres: 0.05,
      farMetres: 1e11,
      sharesParentLayer: true,
    });
    this.stands = STANDS.map((name, i) => ({ name, at: new Vector3((i - (STANDS.length - 1) / 2) * 4, -8, 0) }));
    this.things = THINGS.map((facts) => {
      const { name, places, outward, stand, beside, close = 1 } = facts;
      // Towards the front of the garden is -y.
      const lean = { up: 0, slanted: SLANT, front: Math.PI / 2 }[outward];
      const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeRotationX(lean));
      const common = { farMetres: 1e11, touchesParent: true };
      // On the table things are close together. On the way to one of them, the camera must not end up at another.
      const near = stand === 'table' ? 0.19 : 0.4;
      const object = beside ? tree.get(beside) : tree.add({ ...common, id: name, name: places[0], parent: 'garden', metresPerUnit: 1e-3, orientationInParent: turn, contentRadiusMetres: 0.13, enterMetres: near, exitMetres: 1.5 * near, nearMetres: 2e-4 });
      // Other grains lie on both sides of its border and can hide each other, so they share a layer.
      const grain = tree.add({ ...common, sharesParentLayer: true, id: `${name}-grain`, name: places[1], parent: object.id, metresPerUnit: 1e-6, contentRadiusMetres: 3e-3 * close, enterMetres: 3.5e-3 * close, exitMetres: 5e-3 * close, nearMetres: 1e-7 });
      if (beside) grain.place(facts.spot.clone().sub(THINGS.find((one) => one.name === beside)!.spot).multiplyScalar(1000), new Quaternion());
      const lattice = tree.add({ ...common, id: `${name}-atoms`, name: places[2], parent: grain.id, metresPerUnit: 1e-9, contentRadiusMetres: 1e-6, enterMetres: 2e-6, exitMetres: 3e-6, nearMetres: 5e-12 });
      return { ...facts, at: this.stands.find((one) => one.name === stand)!.at, object, grain, lattice };
    });
    this.arrange();
  }

  get(name: string): Thing | undefined {
    return this.things.find((thing) => thing.name === name);
  }

  // --- What is fetched only once somebody comes near -----------------------

  /** Whether something is still on its way. */
  get busy(): boolean {
    return this.waiting > 0;
  }

  async waitFor<T>(arrival: Promise<T>): Promise<T> {
    this.waiting++;
    try {
      return await arrival;
    } finally {
      this.waiting--;
      this.onChange();
    }
  }

  /** Fetches the atoms of a thing, if there are too many to have been here from the start. */
  complete({ name, crystal }: Pick<Thing, 'name' | 'crystal'>): Promise<void> {
    if (crystal.complete) return Promise.resolve();
    const known = this.arrivals.get(name);
    if (known) return known;
    const arrival = loadAtoms(crystal.data.file!).then((file) => crystal.fill(file));
    this.arrivals.set(name, arrival);
    arrival.catch(() => this.arrivals.delete(name));
    return arrival;
  }

  /** The thing that a frame belongs to. Where it could be one of two, it is the one that the camera points at. */
  around(frame: Frame, pose?: CameraPose, direction = new Vector3(0, 0, -1).applyQuaternion(pose?.orientation ?? new Quaternion())): Thing | null {
    const inside = this.things.find(({ grain }) => frame.isWithin(grain));
    if (inside) return inside;
    const one = this.things.find(({ object }) => frame.isWithin(object));
    return one && pose ? this.aimedAt(one, pose, direction) : (one ?? null);
  }

  /** Of a thing and those a few millimetres beside it, the one whose opening is nearest to a line of sight. */
  aimedAt(thing: Thing, pose: CameraPose, direction: Vector3): Thing {
    const all = this.things.filter(({ object }) => object === thing.object);
    if (all.length === 1) return thing;
    const ray = direction.clone().applyQuaternion(this.tree.rotation(pose.frame, thing.object)).normalize();
    const camera = this.tree.transformPoint(pose.frame, thing.object, pose.position);
    const gap = ({ grain }: Thing) => grain.originInParent.clone().sub(camera).cross(ray).length();
    return all.reduce((best, one) => (gap(one) < gap(best) ? one : best));
  }

  // --- Where it stands -----------------------------------------------------

  /** Stand in front of another place, or a better known version of the same one. */
  moveTo(home: Pick<Spot, 'position' | 'axes'>): void {
    this.home = home;
    this.fixed = null;
    this.placed = false;
    this.arrange();
  }

  /** Put one thing exactly where a link says. The others stand around it. */
  bring(name: ThingName, placed: PlacedSpot): Thing {
    const thing = this.get(name)!;
    const { axes, position } = this.earth.spotFrom(placed);
    this.home = { axes, position };
    this.fixed = thing;
    this.placed = false;
    thing.at.set(0, 0, 0);
    this.arrange();
    return thing;
  }

  /** Where a thing is, in a way that outlives this visit. */
  placeOf(thing: Thing): PlacedSpot {
    const position = this.tree.transformPoint(this.frame, this.planet, thing.at.clone());
    return this.earth.placeSpot({ position, axes: this.frame.orientationInParent, onWall: true });
  }

  /** Call when more of the ground or the buildings has loaded. Returns whether anything moved. */
  settle(): boolean {
    const { latitude, longitude } = locate(this.home.position);
    if (!this.placed && this.earth.knows({ latitude, longitude })) {
      this.choosePlaces();
      this.placed = true;
      this.arrange();
      return true;
    }
    return this.arrange();
  }

  /** Puts everything on the ground, as far as that is known. */
  private arrange(): boolean {
    const site = locate(this.home.position);
    const origin = surfacePoint(site, this.earth.groundAt(site));
    let moved = this.frame.originInParent.distanceTo(origin) > 1e-3;
    this.shift(() => {
      this.frame.place(origin, this.home.axes);
      for (const { at } of this.stands) {
        const z = this.groundBelow(at.x, at.y);
        if (Math.abs(z - at.z) > 1e-3) moved = true;
        at.z = z;
      }
      for (const { at, spot, object, beside } of this.things) if (!beside) object.place(at.clone().add(spot), object.orientationInParent);
    });
    return moved;
  }

  private siteOf(x: number, y: number): Site {
    return locate(new Vector3(x, y, 0).applyQuaternion(this.frame.orientationInParent).add(this.frame.originInParent));
  }

  private groundBelow(x: number, y: number): number {
    const site = this.siteOf(x, y);
    const point = surfacePoint(site, this.earth.groundAt(site));
    return point.sub(this.frame.originInParent).applyQuaternion(this.frame.orientationInParent.clone().conjugate()).z;
  }

  /** Finds level ground without buildings, preferably near, and in front of the door. */
  private choosePlaces(): void {
    const chosen: Stand[] = this.stands.filter(({ at }) => at === this.fixed?.at);
    const candidates: { x: number; y: number; cost: number }[] = [];
    // Not right in front of the door, where they would be in the way.
    for (let away = 5; away <= 45; away += 1.5) {
      for (let angle = -160; angle <= 180; angle += 12) {
        const turn = (angle * Math.PI) / 180;
        candidates.push({ x: away * Math.sin(turn), y: -away * Math.cos(turn), cost: away + Math.abs(angle) / 9 + (Math.abs(angle) < 25 ? 6 : 0) });
      }
    }
    candidates.sort((a, b) => a.cost - b.cost);
    for (const [room, between] of ROOM) {
      for (const { x, y } of candidates) {
        const next = this.stands.find((stand) => !chosen.includes(stand));
        if (!next) return;
        if (chosen.some(({ at }) => Math.hypot(at.x - x, at.y - y) < between)) continue;
        if (this.earth.roomAt(this.siteOf(x, y), room + 0.1) < room) continue;
        const height = this.groundBelow(x, y);
        if (Math.abs(height) > 4 || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => Math.abs(this.groundBelow(x + dx!, y + dy!) - height) > 0.35)) continue;
        next.at.set(x, y, height);
        chosen.push(next);
      }
    }
    // Nowhere left. Better far away than on top of something else.
    for (const [i, stand] of this.stands.filter((one) => !chosen.includes(one)).entries()) stand.at.set((i - 1) * 4, -49, 0);
  }

  // --- For the camera ------------------------------------------------------

  /** Something to turn and zoom around: the middle of an opening, or one of its atoms. */
  focusOn(thing: Thing, atom: Atom | null = null): Focus {
    const { lattice, crystal, outward, spot } = thing;
    const at = atom ?? crystal.atom([0, 0, 0], 0)!;
    // On top of the ball, because the camera cannot go into it.
    const position = at.position.clone().add(new Vector3(0, 0, crystal.radiusOf(at)));
    const name = atom ? `${/^[aeiou]/.test(ELEMENTS[atom.element]!) ? 'an' : 'a'} ${ELEMENTS[atom.element]!} atom` : thing.title;
    const focus: Focus = {
      ...placeFocus(this.tree, name, { frame: lattice, position }, this.tree.rotation(this.frame, lattice), EARTH_RADIUS),
      minLog: NEAREST_LOG,
      roamFrom: 0.4,
    };
    // High enough to walk off from by the time there is room for it.
    const rise = (log: number) => Math.asin(Math.min(0.95, Math.max(0, EYE_HEIGHT * smoothstep((log + 0.3) / 0.6) - spot.z) / 10 ** log));
    const skyline = this.skylineOf(thing);
    if (outward !== 'front') {
      // Above the walls of the opening, and further out above the grains around.
      const lean = outward === 'slanted' ? SLANT : 0;
      // On a slant the view is askew, and one of its corners would look out over the edge.
      const above = (log: number) => (lean ? 0.75 : 0.5) - (lean ? 0.55 : 0.3) * smoothstep((log + 2.2) / 0.8);
      // How much that is above level ground depends on the side it is seen from.
      const slope = (yaw: number) => Math.sin(lean) * Math.cos(yaw);
      const lowest = (yaw: number, log: number) => Math.asin(Math.min(1, Math.sin(above(log)) / Math.hypot(Math.cos(lean), slope(yaw)))) - Math.atan2(slope(yaw), Math.cos(lean));
      focus.lowestPitch = (yaw, log) => Math.max(lean ? lowest(yaw, log) : above(log), log > -0.5 ? rise(log) : 0, log > 0.5 ? skyline(yaw, log) : 0);
    } else {
      focus.lowestPitch = (yaw, log) => Math.max(0, log > -0.5 ? rise(log) : 0, log > 0.5 ? skyline(yaw, log) : 0);
      focus.highestPitch = (_yaw, log) => 0.75 + 0.8 * smoothstep(log + 0.8);
      focus.front = { halfWidth: 0.75, fullBelow: -0.6, freeAbove: 0.5 };
    }
    return focus;
  }

  /** From which pitch the buildings around are not in the way. */
  private skylineOf(thing: Thing): (yaw: number, log: number) => number {
    let known: Spot['lowestPitch'] | null = null;
    return (yaw, log) => {
      if (!known && this.placed) {
        const position = this.tree.transformPoint(this.frame, this.planet, thing.at.clone().add(thing.spot));
        known = this.earth.spotFrom({ ...this.earth.placeSpot({ position, axes: this.frame.orientationInParent, onWall: true }) }).lowestPitch;
      }
      return known?.(yaw, log) ?? 0;
    };
  }

  /** Metres to the nearest thing. */
  clearance(pose: CameraPose): number {
    const at = this.locate(pose);
    return Math.min(...this.things.map(({ at: place, spot }) => at.distanceTo(place.clone().add(spot)) - 0.8));
  }

  /** Metres from a place on the ground to the nearest stand. */
  apart(position: Vector3): number {
    const at = this.tree.transformPoint(this.planet, this.frame, position);
    return Math.min(...this.stands.map((stand) => stand.at.distanceTo(at)));
  }

  /** Out of the boxes that the things stand in. In metres, in the garden's frame. */
  wayOut(pose: CameraPose): Vector3 | null {
    const at = this.locate(pose);
    for (const { at: place, box } of this.things) {
      if (!box) continue;
      const from = at.clone().sub(place).sub(box.middle);
      const room = [box.half.x + ELBOW - Math.abs(from.x), box.half.y + ELBOW - Math.abs(from.y), (from.z > 0 ? Math.max(box.half.z + ELBOW, NOBODY_BELOW - box.middle.z) : box.half.z + ELBOW) - Math.abs(from.z)] as const;
      if (Math.min(...room) <= 0) continue;
      // Sideways or over the top, whichever is less far.
      const least = Math.min(room[0], room[1], from.z > 0 ? room[2] : Infinity);
      if (least === room[0]) return new Vector3(Math.sign(from.x) * room[0], 0, 0);
      if (least === room[1]) return new Vector3(0, Math.sign(from.y) * room[1], 0);
      return new Vector3(0, 0, room[2]);
    }
    return null;
  }

  /** The camera in the garden's frame. */
  locate(pose: CameraPose): Vector3 {
    return this.tree.transformPoint(pose.frame, this.frame, pose.position);
  }

  /** The atom that a line of sight hits, if atoms can be seen. */
  atomHit(thing: Thing, pose: CameraPose, direction: Vector3): Atom | null {
    const camera = this.tree.transformPoint(pose.frame, thing.lattice, pose.position);
    const ray = direction.clone().applyQuaternion(this.tree.rotation(pose.frame, thing.lattice)).normalize();
    const seen = surfaceAhead(thing.crystal, camera, ray);
    if (!seen || seen.distanceTo(camera) * 1e-9 > ATOMS_FROM) return null;
    const atom = thing.crystal.hit(camera, ray, seen, Math.max(1.5, 3 * thing.crystal.depth));
    return atom && atom.position.length() < FARTHEST_ATOM ? atom : null;
  }

  /** Metres along a line of sight to a thing, or Infinity. */
  reach(thing: Thing, pose: CameraPose, direction: Vector3): number {
    const from = this.locate(pose).sub(thing.at);
    const ray = direction.clone().applyQuaternion(this.tree.rotation(pose.frame, this.frame));
    const { half, middle } = thing.grab ?? thing.box ?? { half: new Vector3(0.8, 0.8, 0.12), middle: new Vector3(0, 0, 0.12) };
    let [near, far] = [0, Infinity];
    for (const axis of ['x', 'y', 'z'] as const) {
      const a = (middle[axis] - half[axis] - from[axis]) / ray[axis];
      const b = (middle[axis] + half[axis] - from[axis]) / ray[axis];
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
    return near <= far ? near : Infinity;
  }

  /** Where the light comes from by day, in the garden's axes: the same direction as for the buildings. */
  get light(): Vector3 {
    const up = surfaceNormal(locate(this.frame.originInParent));
    const level = levelAxes(up);
    return new Vector3(0.45, -0.5, 0.75).normalize().applyQuaternion(level).applyQuaternion(this.frame.orientationInParent.clone().conjugate());
  }
}

async function loadAtoms(file: string): Promise<ArrayBuffer> {
  const response = await fetch(`${import.meta.env.BASE_URL}things/${file}`);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return response.arrayBuffer();
}

/** Where a line of sight meets the surface of an opening, in nanometres. */
export function surfaceAhead(crystal: Crystal, camera: Vector3, ray: Vector3): Vector3 | null {
  const gap = (t: number) => camera.z + ray.z * t - crystal.surface(camera.x + ray.x * t, camera.y + ray.y * t);
  let [near, far] = [0, Math.max(1, gap(0))];
  if (gap(0) <= 0) return camera.clone();
  while (gap(far) > 0) if ((far *= 2) > 1e9) return null;
  for (let i = 0; i < 50; i++) {
    const middle = (near + far) / 2;
    if (gap(middle) > 0) near = middle;
    else far = middle;
  }
  return camera.clone().addScaledVector(ray, near);
}
