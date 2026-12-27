import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  EARTH_RADIUS,
  levelAxes,
  placeFocus,
  smoothstep,
  surfaceNormal,
  surfacePoint,
  type CameraPose,
  type Focus,
  type Frame,
  type FrameTree,
} from '@universe/engine';
import { HOMESTEAD, HOMESTEAD_SPOTS, type Atom, type Crystal, type Earth, type Spot } from '@universe/layers';
import type { Movement } from './movements';
import { insideOf, PROTON_RADIUS, type AtomModel, type Part } from './particles';
import { ELEMENTS, INSIDE_STEPS, STANDS, stepAt, THINGS, type StandName, type Step, type ThingFacts, type ThingName } from './things';

export { THINGS, type ThingName } from './things';

/** Something to zoom into, where it stands. */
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

/** What is inside the atom that the camera is at. There are too many atoms for all of them to have frames of their own. */
export interface Inside {
  thing: Thing;
  atom: Atom;
  model: AtomModel;
  /** Around the nucleus, in picometres. */
  around: Frame;
  /** The nucleus, in femtometres. */
  nucleus: Frame;
  /** Around the quark or electron that the way in ends at, in attometres. */
  end: Frame;
  /** What that is. */
  part: End;
  /** What the view turns around, in picometres from the nucleus. */
  centre: Vector3;
  /** Which of the waves around the nucleus stands out right now, if any. */
  lit?: number | null;
  /** Where the protons and neutrons are at this moment, and the quarks of the one that is looked into, in femtometres from the middle of the nucleus. */
  now?: { nucleons: readonly Vector3[]; quarks: readonly Vector3[] };
}
type End = Extract<Part, { kind: 'quark' | 'electron' }>;

/** From this many metres away the things are named. */
export const SEEN_FROM = 110;
/** Our own ground is drawn this many metres around, whoever else has a better one. */
const OWN_GROUND = 60;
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
/** The camera can come this near, as log10 of metres: a few times the largest size that a quark could have. */
export const NEAREST_LOG = -17.7;
/** An atom gets frames of its own from this many metres, and keeps them for a while longer. */
const INSIDE_FROM = 5e-9;
const INSIDE_UNTIL = 8e-9;
const MODELS_KEPT = 24;
/** From this many of its own radii an atom is seen from within. */
const WITHIN = 2.5;
/** The view moves from the top of an atom into it between so many times that and that. */
const ON_TOP_FROM = 2.5;
/** This many metres from the nucleus it is no longer a dot, and what it is made of can be told apart. */
const NUCLEUS_FROM = 1.5e-13;

/** An atom is seen as a whole, with nothing of what is around it, from this many times as far as its ball opens. */
const WHOLE = 1.15;
/**
 * From this many metres the ball that stands for an atom has given way to its electrons: far enough to see all of their cloud.
 * Around small atoms that is much larger than the ball. `radius` is that of the ball, in nanometres.
 */
export const opensFrom = (radius: number, { orbitals }: AtomModel): number => Math.max(1.9e-9 * radius, 2.6e-12 * Math.max(...orbitals.map(({ half }) => half)));
/** From this many metres on, a view is no longer of an atom, but of its nucleus, a proton in there and a quark in that, or else an electron. */
const NUCLEUS_SEEN = 1e-12;
const NUCLEON_SEEN = 3.2e-15;
const QUARK_SEEN = 1.2e-16;
const ELECTRON_SEEN = 1e-12;

/** A way to look at the inside of an atom. */
export interface Aim {
  thing: Thing;
  atom: Atom | null;
  part: Part | null;
}

/** The things to zoom into, around a homestead that is made up. They are only there once somebody asks for them. */
export class Garden {
  readonly stands: Stand[];
  readonly things: Thing[];
  readonly frame: Frame;
  /** Whether anybody has asked for them. */
  wanted = false;
  /** Whether the height of the ground there is known. */
  placed = false;
  /** What is inside the atom that the camera is at, if it is near enough to one. */
  inside: Inside | null = null;
  /** What is inside the atoms that were asked about last, the latest at the end. */
  private readonly models = new Map<string, AtomModel>();
  /** The atom that the view turns around. All others move around it. */
  held: { thing: Thing; atom: Atom } | null = null;
  private readonly tree: FrameTree;
  private readonly earth: Earth;
  private readonly planet: Frame;
  /** Called when something that takes a moment to load has arrived. */
  onChange: () => void = () => {};
  private readonly middles = new Map<Crystal, { atom: Atom; complete: boolean }>();
  private waiting = 0;
  private readonly arrivals = new Map<ThingName, Promise<void>>();
  /** Moves the frames. Whoever holds the camera can keep it from moving along. */
  shift: (move: () => void) => void = (move) => move();

  constructor(tree: FrameTree, earth: Earth) {
    this.tree = tree;
    this.earth = earth;
    this.planet = tree.get('planet');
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
      orientationInParent: levelAxes(surfaceNormal(HOMESTEAD.site)),
    });
    this.stands = STANDS.map((name) => ({ name, at: new Vector3(...HOMESTEAD_SPOTS[name]) }));
    this.things = THINGS.map((facts) => {
      const { name, places, outward, stand, beside, close = 1 } = facts;
      // Towards the front of the garden is -y.
      const lean = { up: 0, slanted: SLANT, front: Math.PI / 2 }[outward];
      const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeRotationX(lean));
      const common = { farMetres: 1e11, touchesParent: true };
      const { at } = this.stands.find((one) => one.name === stand)!;
      // On some stands things are close together. On the way to one of them, the camera must not end up at another.
      const near = stand === 'table' ? 0.19 : stand === 'bench' || stand === 'bin' ? 0.24 : 0.4;
      const object = beside ? tree.get(beside) : tree.add({ ...common, id: name, name: places[0], parent: 'garden', metresPerUnit: 1e-3, originInParent: at.clone().add(facts.spot), orientationInParent: turn, contentRadiusMetres: 0.13, enterMetres: near, exitMetres: 1.5 * near, nearMetres: 2e-4 });
      // Other grains lie on both sides of its border and can hide each other, so they share a layer.
      const grain = tree.add({ ...common, sharesParentLayer: true, id: `${name}-grain`, name: places[1], parent: object.id, metresPerUnit: 1e-6, contentRadiusMetres: 3e-3 * close, enterMetres: 3.5e-3 * close, exitMetres: 5e-3 * close, nearMetres: 1e-7 });
      if (beside) grain.place(facts.spot.clone().sub(THINGS.find((one) => one.name === beside)!.spot).multiplyScalar(1000), new Quaternion());
      const lattice = tree.add({ ...common, id: `${name}-atoms`, name: places[2], parent: grain.id, metresPerUnit: 1e-9, contentRadiusMetres: 1e-6, enterMetres: 2e-6, exitMetres: 3e-6, nearMetres: 5e-12 });
      return { ...facts, at, object, grain, lattice };
    });
    this.settle();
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
    const arrival = loadFile(crystal.data.file!).then((file) => crystal.fill(file));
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

  /** Puts the homestead there, with everything in it. */
  open(): void {
    if (this.wanted) return;
    this.wanted = true;
    this.earth.showMadeUp();
    this.earth.preload(HOMESTEAD.site);
    this.settle();
  }

  /** Call when more of the ground has loaded. */
  settle(): void {
    if (this.placed) return;
    const origin = surfacePoint(HOMESTEAD.site, this.earth.baseOf(HOMESTEAD));
    this.placed = this.earth.knows(HOMESTEAD.site);
    if (this.frame.originInParent.distanceTo(origin) > 1e-3) this.shift(() => this.frame.place(origin, this.frame.orientationInParent));
  }

  /** Whether the ground at a place, in the planet frame, belongs to the homestead. */
  covers(position: Vector3): boolean {
    return this.wanted && this.frame.originInParent.distanceTo(position) < OWN_GROUND;
  }

  // --- Inside an atom ------------------------------------------------------

  /** The atom in the middle of an opening. */
  middleOf({ crystal }: Pick<Thing, 'crystal'>): Atom {
    let known = this.middles.get(crystal);
    // Its place gets more exact once all atoms are there.
    if (known?.complete !== crystal.complete) this.middles.set(crystal, (known = { atom: crystal.atom([0, 0, 0], 0)!, complete: crystal.complete }));
    return known!.atom;
  }

  /**
   * Keeps the frames inside the atom that the view turns around up to date, and the place that it turns
   * around: near the middle of a proton that moves over to one of its quarks. Returns whether the camera has to be
   * placed again, because frames came or went or that place has moved.
   */
  enter(focus: Focus, { thing, atom, part }: Aim, pose: CameraPose): boolean {
    const { tree } = this;
    const at = atom ?? this.middleOf(thing);
    this.held = { thing, atom: at };
    const metres = tree.transformPoint(focus.anchor.frame, pose.frame, focus.anchor.position).distanceTo(pose.position) * pose.frame.metresPerUnit;
    const seen = this.seen({ thing, atom, part }, metres);
    focus.name = nameOf(thing, seen.atom, seen.part);
    const known = this.inside;
    const model = this.modelOf(thing, at);
    // Its neighbours can be known only a moment later, and then its electrons lie otherwise.
    const same = known !== null && known.thing === thing && known.model === model && known.atom.index === at.index && known.atom.block.every((step, i) => step === at.block[i]);
    const left = known !== null && (!same || metres > INSIDE_UNTIL) && this.leave();
    const centre = this.centreOf({ thing, atom: at, part }, metres);
    if (!this.inside) {
      if (metres > INSIDE_FROM) {
        return turnAround(focus, thing.lattice, at.position.clone().addScaledVector(centre, 1e-3), metres) || left;
      }
      const radius = thing.crystal.radiusOf(at);
      const reach = Math.max(WITHIN * radius * 1e-9, WHOLE * opensFrom(radius, model));
      const element = ELEMENTS[at.element]!;
      const around = tree.add({ id: 'atom', name: `Inside ${withArticle(element)} atom`, parent: thing.lattice.id, metresPerUnit: 1e-12, originInParent: at.position, contentRadiusMetres: 4e-10, enterMetres: reach, exitMetres: 1.4 * reach, nearMetres: 2e-15, farMetres: 1e-7 });
      const nucleus = tree.add({ id: 'nucleus', name: `At the nucleus`, parent: around.id, metresPerUnit: 1e-15, contentRadiusMetres: 1e-14, enterMetres: 1e-13, exitMetres: 1.5e-13, nearMetres: 1e-17, farMetres: 1e-9 });
      this.inside = { thing, atom: at, model, around, nucleus, centre, ...this.endAt(model, part, around, nucleus) };
    } else if (!sameEnd(this.inside.part, endOf(model, part))) {
      tree.remove(this.inside.end);
      this.inside = { ...this.inside, ...this.endAt(model, part, this.inside.around, this.inside.nucleus) };
    } else {
      this.inside.centre = centre;
      return turnAround(focus, this.inside.around, centre, metres);
    }
    this.inside.centre = centre;
    focus.anchor = { frame: this.inside.around, position: centre };
    return true;
  }

  /**
   * What a view into something turns around from this many metres away, in picometres from the middle of an atom: the top of
   * its ball, as long as the camera has to stay clear of the balls around, and closer by what is in it.
   */
  private centreOf({ thing, atom, part }: Aim & { atom: Atom }, metres: number): Vector3 {
    const radius = thing.crystal.radiusOf(atom);
    const lift = smoothstep(Math.log((metres * 1e9) / (WITHIN * radius)) / Math.log(ON_TOP_FROM));
    return this.modelOf(thing, atom).centre(part, metres).add(new Vector3(0, 0, 1000 * radius * lift));
  }

  /** What is inside an atom. Which way its electrons go depends on its neighbours. */
  modelOf(thing: Thing, { block, index, element }: Atom): AtomModel {
    const key = [thing.name, thing.crystal.complete, ...block, index].join();
    const model = this.models.get(key) ?? insideOf(element, thing.crystal.bondsOf({ block, index }).map((way) => way.multiplyScalar(1000)));
    this.models.delete(key);
    this.models.set(key, model);
    // To find the neighbours of an atom takes long, and several things are near at the same time.
    if (this.models.size > MODELS_KEPT) this.models.delete(this.models.keys().next().value!);
    return model;
  }

  /** What the view turns around inside an atom, in one of the frames there. */
  centreIn(frame: Frame): Vector3 {
    return this.tree.transformPoint(this.inside!.around, frame, this.inside!.centre);
  }

  /** What a view into something is of, from this many metres away: a thing, its middle atom, the nucleus of that, a proton in there, or a quark. */
  seen({ thing, atom, part }: Aim, metres: number): Aim {
    // From out here no atom has opened yet, whichever it is.
    if (part?.kind === 'electron' || metres > INSIDE_FROM) return { thing, atom, part };
    const at = atom ?? this.middleOf(thing);
    const steps: Part['kind'][] = ['nucleus', 'nucleon', 'quark'];
    const model = this.modelOf(thing, at);
    if (metres > WHOLE * opensFrom(thing.crystal.radiusOf(at), model)) return { thing, atom, part };
    const reached = metres > NUCLEUS_SEEN ? -1 : metres > NUCLEON_SEEN ? 0 : metres > QUARK_SEEN ? 1 : 2;
    const known = part ? steps.indexOf(part.kind) : -1;
    if (reached <= known) return { thing, atom: at, part };
    const deeper: Part = reached === 0 ? { kind: 'nucleus' } : reached === 1 ? { kind: 'nucleon', index: model.nucleonOf(part)! } : { kind: 'quark', index: model.quarkOf(part)! };
    return { thing, atom: at, part: deeper };
  }

  /** What there is to say about that view. */
  stepAt(aim: Aim, metres: number): Step {
    const { thing, atom, part } = this.seen(aim, metres);
    const at = atom ?? this.middleOf(thing);
    if (metres > INSIDE_FROM || metres > WHOLE * opensFrom(thing.crystal.radiusOf(at), this.modelOf(thing, at))) return stepAt(thing, Math.log10(metres));
    if (part?.kind === 'electron') return INSIDE_STEPS[metres > ELECTRON_SEEN ? 'atom' : 'electron'];
    return INSIDE_STEPS[part ? insideOf(at.element).kindOf(part) : 'atom'];
  }

  /** What moves in that view by itself, if anything does. */
  motionAt(aim: Aim, metres: number): Movement | null {
    const step = this.stepAt(aim, metres);
    // The nucleus of hydrogen is a single proton, so there is only the cloud around it, or what is inside.
    if (step === INSIDE_STEPS.nucleus && insideOf((aim.atom ?? this.middleOf(aim.thing)).element).nucleons.length === 1) return INSIDE_STEPS[metres > 1e-13 ? 'atom' : 'proton'].motion!;
    return step.motion ?? null;
  }

  private endAt(model: AtomModel, aim: Part | null, around: Frame, nucleus: Frame): Pick<Inside, 'end' | 'part'> {
    const part = endOf(model, aim);
    const [at, parent, room, name] =
      part.kind === 'electron' ? ([model.electrons[part.index]!.at, around, 1e-13, 'At an electron'] as const)
      : ([model.quarks[part.index]!.at, nucleus, 1.2e-16, `Inside a ${model.nucleons[model.nucleonOf(part)!]!.proton ? 'proton' : 'neutron'}`] as const);
    return { part, end: this.tree.add({ id: 'smallest', name, parent: parent.id, metresPerUnit: 1e-18, originInParent: at, contentRadiusMetres: room, enterMetres: room, exitMetres: 1.5 * room, nearMetres: 5e-20, farMetres: 1e-9 }) };
  }

  /** Forgets what is inside the last atom. Returns whether there was one. */
  leave(): boolean {
    if (!this.inside) return false;
    this.tree.remove(this.inside.around);
    this.inside = null;
    return true;
  }

  /**
   * What a line of sight hits inside the atom that the camera is in, or null. Some of it is only
   * a dot, which counts as hit within so many radians.
   */
  partHit(pose: CameraPose, direction: Vector3, near: number): Part | null {
    const { inside, tree } = this;
    if (!inside || !pose.frame.isWithin(inside.around)) return null;
    const { thing, atom, model, part, nucleus, now } = inside;
    const camera = tree.transformPoint(pose.frame, nucleus, pose.position);
    const ray = direction.clone().applyQuaternion(tree.rotation(pose.frame, nucleus)).normalize();
    const nearest = (places: readonly { at: Vector3 }[], scale: number, from = 0, to = places.length): number | null => {
      let best = null;
      let least = near;
      for (let i = from; i < to; i++) {
        const angle = places[i]!.at.clone().multiplyScalar(scale).sub(camera).angleTo(ray);
        if (angle < least) [best, least] = [i, angle];
      }
      return best;
    };
    const metres = camera.length() * 1e-15;
    // Large balls are still closed when the camera gets there. Until they open, one can only point at the whole atom.
    if (metres > WHOLE * opensFrom(thing.crystal.radiusOf(atom), model)) return null;
    if (metres > NUCLEUS_FROM) {
      if (part.kind === 'electron' && nearest(model.electrons, 1000, part.index, part.index + 1) !== null) return part;
      if (camera.clone().negate().angleTo(ray) < near) return { kind: 'nucleus' };
      const electron = nearest(model.electrons, 1000);
      return electron === null ? null : { kind: 'electron', index: electron };
    }
    const open = model.nucleonOf(part) ?? 0;
    const places = now?.nucleons ?? model.nucleons.map(({ at }) => at);
    const away = camera.distanceTo(places[open]!);
    if (away < 3.5) {
      const three = now?.quarks.map((at) => ({ at })) ?? model.quarks.slice(3 * open, 3 * open + 3);
      const quark = nearest(three, 1);
      if (quark !== null) return { kind: 'quark', index: 3 * open + quark };
    }
    // Those in front of the one that is looked into are cut away.
    const cut = cutAt(away, model.nucleusRadius);
    let found: { index: number; along: number } | null = null;
    places.forEach((at, index) => {
      const to = at.clone().sub(camera);
      const along = to.dot(ray);
      const gap2 = to.lengthSq() - along * along;
      if (along <= 0 || gap2 > PROTON_RADIUS ** 2) return;
      const hit = along - Math.sqrt(PROTON_RADIUS ** 2 - gap2);
      if ((index !== open && to.length() - PROTON_RADIUS < cut) || (found && hit >= found.along)) return;
      found = { index, along: hit };
    });
    if (found) return { kind: 'nucleon', index: (found as { index: number }).index };
    // Between two of them is still the nucleus.
    return metres * 1e15 > model.nucleusRadius && camera.clone().cross(ray).length() < model.nucleusRadius ? { kind: 'nucleus' } : null;
  }

  // --- For the camera ------------------------------------------------------

  /** Something to turn and zoom around: the middle of an opening, one of its atoms, or something inside an atom. */
  focusOn(thing: Thing, atom: Atom | null = null, part: Part | null = null): Focus {
    this.open();
    const { lattice, crystal, outward, spot } = thing;
    const at = atom ?? this.middleOf(thing);
    const position = at.position.clone().addScaledVector(this.centreOf({ thing, atom: at, part }, 1), 1e-3);
    const focus: Focus = {
      ...placeFocus(this.tree, nameOf(thing, atom, part), { frame: lattice, position }, this.tree.rotation(this.frame, lattice), EARTH_RADIUS),
      minLog: NEAREST_LOG,
      roamFrom: 0.4,
      freeBelow: Math.log10(crystal.radiusOf(at) * 1e-9),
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

  /** From which pitch the buildings and trees around are not in the way. */
  private skylineOf(thing: Thing): (yaw: number, log: number) => number {
    let known: Spot['lowestPitch'] | null = null;
    return (yaw, log) => {
      if (!known && this.placed) {
        known = this.earth.outlook(this.tree.transformPoint(this.frame, this.planet, thing.at.clone().add(thing.spot)), this.frame.orientationInParent);
      }
      return known?.(yaw, log) ?? 0;
    };
  }

  /** Metres to the nearest thing. */
  clearance(pose: CameraPose): number {
    const at = this.locate(pose);
    return Math.min(...this.things.map(({ at: place, spot }) => at.distanceTo(place.clone().add(spot)) - 0.8));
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
    return new Vector3(0.45, -0.5, 0.75).normalize();
  }
}

const withArticle = (noun: string) => `${/^[aeiou]/.test(noun) ? 'an' : 'a'} ${noun}`;

/** How it reads in a sentence. */
export function nameOf(thing: Thing, atom: Atom | null, part: Part | null): string {
  if (!atom) return thing.title;
  const whole = `${withArticle(ELEMENTS[atom.element]!)} atom`;
  if (!part) return whole;
  const model = insideOf(atom.element);
  if (part.kind === 'nucleus') return `the nucleus of ${whole}`;
  if (part.kind === 'quark') return model.quarks[part.index]!.up ? 'an up quark' : 'a down quark';
  return withArticle(model.kindOf(part));
}

/** Where the way into something ends: at an electron, or else at a quark. */
function endOf(model: AtomModel, part: Part | null): End {
  return part?.kind === 'electron' ? part : { kind: 'quark', index: model.quarkOf(part)! };
}
const sameEnd = (a: End, b: End) => a.kind === b.kind && a.index === b.index;

/** Has a view turn around something else. Returns whether that can be seen from so many metres away. */
function turnAround(focus: Focus, frame: Frame, position: Vector3, metres: number): boolean {
  const { anchor } = focus;
  const moved = anchor.frame !== frame || anchor.position.distanceTo(position) * frame.metresPerUnit > 1e-4 * metres;
  focus.anchor = { frame, position };
  return moved;
}

/**
 * Protons and neutrons nearer to the camera than this are left out, so that one can see the one that the view
 * turns around. All in femtometres, from `away` from that one, in a nucleus of this radius.
 */
export function cutAt(away: number, radius: number): number {
  return 0.78 * away * smoothstep((3.2 * radius - away) / (1.8 * radius));
}

export async function loadFile(file: string): Promise<ArrayBuffer> {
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
