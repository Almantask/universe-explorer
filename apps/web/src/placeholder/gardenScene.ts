import { Color, Matrix2, Vector3, type Group, type Mesh, type ShaderMaterial } from 'three';
import { smoothstep, type CameraPose, type Frame, type LayeredRenderer, type ViewState } from '@universe/engine';
import { alive, Atoms, beat, Grain, lives, pores, Scanned, type Lighting } from '@universe/layers';
import { ATOMS_FROM, loadFile, surfaceAhead, type Garden, type Thing } from '../garden';
import { freeing, hopping, type Energy } from '../energy';
import type { StandName, ThingName } from '../things';
import type { ScaleRing } from './rings';
import { buildAtomScene } from './atomScene';
import { buildCrowds } from './micro';
import { gate, iron, salt, sand, sandpit, table } from './models/crystals';
import { joined, type Build, type StandModel } from './models/helpers';
import { bench, organ } from './models/organs';
import { bed, grass, leaf, petal, tree } from './models/plants';
import { hair } from './models/slide';
import { concrete, frame, glass, path, rock } from './models/stones';
import { barrel, bin, blood, fence, heap, panel, posts, rack, tub, white } from './models/yard';
import { Pictures, type Wanted } from './pictures';

/** The lamp for what is small is like daylight, from one side and from all around. */
const LAMP = new Color(2, 2, 2);
const AROUND = new Color(1.64, 1.64, 1.64);
/** The colours of the elements take over between these distances, in metres: light is too coarse to show anything smaller. */
const COLOUR_ENDS = 1e-6;
const CONVENTION_FROM = 1.5e-7;
/** The atoms around are only made anew once the view has moved this far, in nanometres. */
const GATHER_STEP = 2;
/** Things are drawn from this many metres. */
const DRAWN_FROM = 400;
/** Whoever is this near sees them in any case, even if the view has to wait for the programs. */
const DRAWN_ANYWAY = 60;
/** The opening and what lies right around it, a few millimetres wide, from here. Any further away it is hardly a pixel. */
const GRAIN_FROM = 1.5;
/** The atoms, from here. */
const LATTICE_FROM = 3e-6;
/** Pictures and atoms that come from files are fetched from this many metres. */
const FETCHED_FROM = 3;
/** What was scanned as a whole is drawn from so many metres, and its shape is fetched from there. */
const SCAN_FROM = 25;
/** Milliseconds. */
const RETRY_AFTER = 15_000;

const STANDS: Record<StandName, () => StandModel> = { table, sandpit, gate, path, frame, tree, bed, tub, posts, bin, rack, bench };
const THINGS: Record<ThingName, (thing: Thing) => Build> = { salt, sand, iron, rock, glass, concrete, leaf, grass, petal, hair, blood, white, barrel, fence, heap, panel, brain: organ(0xb98a80), heart: organ(0x9c3a30), lung: organ(0xc97a80), kidney: organ(0xa85a3c), apple: organ(0x7a4526) };

/** Only the green molecules take up energy in a leaf. */
const LIT = {
  hops: { energy: hopping, color: 0xffc94d, part: 'chlorophyll' },
  frees: { energy: freeing, color: 0xffefc4, part: undefined },
};

/** The solar panel stands between two others just like it, this many metres apart. */
const PANELS_APART = 1.24;

/** What stirs on a picture is seen from this many times its width, to that many. */
const STIRS_FROM = 3;
const STIRS_UNTIL = 0.04;
/** The skins with pores that open and close. */
const BREATHES: readonly (string | undefined)[] = ['leaf', 'grass'];
/** From so many metres the camera starts to go along with what is in the middle, if that swings. */
const GOES_ALONG_FROM = 8e-6;
const AT_REST = { strain: new Matrix2(1, 0, 0, 1), whole: 0 };
/** Seconds until everything moves, once it is near enough to be seen. */
const STARTS_IN = 1.2;

/** Whether what is small moves, and for how many seconds it has. */
export interface Flow {
  playing: boolean;
  time: number;
}

export interface GardenScene {
  /** Circles to judge sizes by, inside an atom. */
  rings: ScaleRing[];
  /** What one can stop and start. */
  flow: Flow;
  /** Whether anything in the last view moves by itself, or would if it was not stopped. */
  readonly moves: boolean;
  /** Whether the last view was one of something small, from right in front of it. */
  readonly small: boolean;
  /** Lets time go by. Returns whether anything that is in view moves. */
  advance(seconds: number): boolean;
  /** Call before drawing. `aim` is the thing that the view turns around, if it is one. */
  update(pose: CameraPose, aim: Thing | null): void;
}

/** What one thing is made of on the screen. */
interface Look {
  thing: Thing;
  object: Group;
  skins: ShaderMaterial[];
  grain: Grain;
  /** All of it, if it was scanned as a whole. */
  scanned: Scanned | null;
  /** What lies right beside it. */
  close: Mesh[];
  pictures: Wanted[];
  atoms: Atoms;
  gathered: Vector3;
  /** Whether its atoms are known to move, and not only where they are. */
  moves: boolean;
  /** Where light has left its energy. */
  energy: Energy | null;
  /** For how many seconds all of it has been moving, if it did so while it was alive. */
  lived: number;
}

/** The rays through the corners of the view and through the middles of its sides, in the axes of a frame. */
function bordersOf(renderer: LayeredRenderer, pose: CameraPose, frame: Frame): Vector3[] {
  const { width, height, fovY } = renderer.view;
  const up = Math.tan(fovY / 2);
  const turn = renderer.treeRotation(pose.frame, frame).multiply(pose.orientation);
  return [-1, 0, 1].flatMap((x) => [-1, 0, 1].filter((y) => x !== 0 || y !== 0).map((y) => new Vector3((x * up * width) / height, y * up, -1).applyQuaternion(turn)));
}

/** Draws the table, the sandpit and everything else that opens up, and what is inside. Their shapes are made up, their atoms are not. */
export function buildGardenScene(garden: Garden, renderer: LayeredRenderer, sky: Lighting): GardenScene {
  const root = renderer.rootOf(garden.frame);
  const stands = garden.stands.map(({ name, at }) => {
    const { model: parts, skins = [] } = STANDS[name]();
    const model = joined(parts);
    if (name === 'rack') {
      const parts = [...model.children];
      for (const side of [-1, 1]) {
        for (const part of parts) {
          const other = part.clone();
          other.position.x += side * PANELS_APART;
          model.add(other);
        }
      }
    }
    root.add(model);
    return { at, model, skins };
  });
  const looks = garden.things.map((thing): Look => {
    const build = THINGS[thing.name](thing);
    const object = joined(build.object);
    const { crystal, depth, skin, pictures, stirs, acts, life, laid, wet, ripples, filling, cut, beyondLight } = thing;
    const grain = new Grain({ ...build.grain(thing), crystal, depth, skin, pictures: pictures.map(({ width }) => width), stirs, acts, life, laid, wet, ripples, filling, cut, beyondLight });
    const atoms = new Atoms(crystal);
    const scanned = thing.scan ? new Scanned(thing.scan, pictures[0]!.width, depth, life) : null;
    if (scanned) object.add(scanned.object);
    renderer.rootOf(thing.object).add(object);
    renderer.rootOf(thing.grain).add(grain.mesh, ...build.close);
    renderer.rootOf(thing.lattice).add(atoms.mesh);
    const pictured = pictures.map(({ file, width }, index): Wanted => ({
      file,
      width: width * 1e-6,
      from: index === 0 && (scanned || build.arrived) ? FETCHED_FROM : 0,
      show(picture) {
        grain.setPicture(index, picture);
        if (index > 0) return;
        scanned?.setPicture(picture);
        build.arrived?.(picture);
      },
    }));
    // The cut has to be there when all of the rest is.
    if (scanned) pictured.push({ file: thing.scan!.cut.file, width: 0, from: SCAN_FROM, show: (picture) => scanned.setCut(picture) });
    return { thing, object, skins: [...(build.skins ?? []), ...(scanned?.skins ?? [])], grain, scanned, close: build.close, pictures: pictured, atoms, gathered: new Vector3(Infinity, 0, 0), moves: !thing.film, energy: thing.light ? LIT[thing.light].energy(crystal) : null, lived: 0 };
  });

  const crowds = buildCrowds((name) => garden.get(name)!.depth);
  for (const { thing, within, objects } of crowds) renderer.rootOf(garden.get(thing)![within]).add(...objects);
  const atomScene = buildAtomScene(garden, renderer);

  const album = new Pictures(renderer.gl);
  const wanted = new Set<string>();
  /** Waits for what was asked for. What fails is tried again after a while. */
  const expect = (what: string, { title }: Thing, parts: Promise<unknown>[]) => {
    garden.waitFor(Promise.all(parts)).catch((reason) => {
      window.setTimeout(() => wanted.delete(what), RETRY_AFTER);
      console.warn(`Part of ${title} did not load`, reason);
    });
  };
  /** Fetches the whole of what was scanned, once. */
  const fetchWhole = ({ thing, scanned }: Look) => {
    const what = `${thing.name} as a whole`;
    if (!scanned || wanted.has(what)) return;
    wanted.add(what);
    expect(what, thing, [loadFile(thing.scan!.shape).then((file) => scanned.setShape(file))]);
  };
  /** Fetches what is needed to go into something, once. */
  const fetchFor = (look: Look) => {
    const { thing, gathered } = look;
    if (wanted.has(thing.name)) return;
    wanted.add(thing.name);
    const complete = garden.complete(thing).then(() => gathered.set(Infinity, 0, 0));
    const parts: Promise<unknown>[] = [...thing.pictures.map(({ file }) => album.fetch(file)), complete];
    if (thing.film && !look.moves) {
      parts.push(Promise.all([loadFile(thing.film), complete]).then(([film]) => {
        thing.crystal.motion!.fill(film, thing.crystal.kinds.length);
        look.moves = true;
      }));
    }
    if (thing.swings) parts.push(loadFile(thing.swings).then((table) => thing.crystal.motion!.swing(new Int8Array(table))));
    expect(thing.name, thing, parts);
  };

  /** Pictures that could not be had are asked for again after a while. */
  const missing = new Set<Wanted>();
  const see = (look: Look, metres: number) => {
    for (const one of look.pictures) {
      if (missing.has(one)) continue;
      const arrival = album.see(one, metres);
      if (!arrival) continue;
      garden.waitFor(arrival).catch((reason) => {
        missing.add(one);
        window.setTimeout(() => missing.delete(one), RETRY_AFTER);
        console.warn(`A picture of ${look.thing.title} did not load`, reason);
      });
    }
  };

  /** The same light as on the buildings. A lamp that never changes comes along for what is small. */
  const lighting = (frame: Frame) => {
    renderer.onBeforeRender(frame, ({ pose, sun, around }: ViewState) => {
      sun.position.copy(lightFor(pose));
      sun.intensity = around.intensity = 1;
      sun.color.copy(sky.direct).lerp(LAMP, lamp);
      around.color.copy(sky.around).lerp(AROUND, lamp);
    });
  };
  const flow: Flow = { playing: true, time: 0 };
  /** Seconds since the last view, and whether anything in it moves. */
  let passed = 0;
  let moving = false;
  let lamp = 0;
  let views = 0;
  let ready = false;
  /** Makes the programs for the graphics card before they are needed, one thing after the other: all at once, the view would stand still. */
  const prepare = async () => {
    root.add(atomScene.all);
    await garden.waitFor(renderer.precompile(garden.frame).finally(() => (ready = true)));
    root.remove(atomScene.all);
    await atomScene.prepare();
    for (const frame of new Set(garden.things.flatMap(({ object, grain, lattice }) => [object, grain, lattice]))) await renderer.precompile(frame);
  };
  const seenFrom = (pose: CameraPose, way: Vector3) => way.applyQuaternion(renderer.treeRotation(garden.frame, pose.frame)).applyQuaternion(pose.orientation.clone().conjugate()).normalize();
  const lightFor = (pose: CameraPose) => {
    const { towards } = sky;
    const from = towards.clone().applyQuaternion(renderer.treeRotation(garden.planet, garden.frame));
    return seenFrom(pose, from.lerp(garden.light, Math.max(lamp, 1 - smoothstep(from.z / 0.15))).normalize());
  };
  for (const frame of new Set([garden.frame, ...garden.things.flatMap(({ object, grain }) => [object, grain])])) lighting(frame);

  return {
    rings: atomScene.rings,
    flow,
    get moves() {
      return moving;
    },
    get small() {
      return renderer.near !== null;
    },
    advance(seconds) {
      if (!moving || !flow.playing) return false;
      flow.time += seconds;
      passed += seconds;
      return true;
    },
    update(pose, aim) {
      renderer.outermost = renderer.near = null;
      const seconds = passed;
      passed = 0;
      moving = false;
      const at = garden.locate(pose);
      // That needs something to have been drawn before. Without anybody asking for the things, it would only slow down everything else.
      if (garden.wanted && ++views === 2) {
        garden.waitFor(prepare()).catch((reason) => console.warn('The garden could not be prepared', reason));
      }
      const near = garden.wanted && garden.placed && at.length() < DRAWN_FROM;
      root.visible = near && (ready || at.length() < DRAWN_ANYWAY);
      if (!near) return;
      const light = lightFor(pose);
      const up = seenFrom(pose, new Vector3(0, 0, 1));
      const nearest = Math.min(...garden.things.map(({ at: place, spot }) => at.distanceTo(place.clone().add(spot))));
      lamp = 0.08 + 0.92 * smoothstep((0.8 - nearest) / 0.6);
      const { r, g, b } = sky.onGround;
      const brightness = lamp + (1 - lamp) * (0.2126 * r + 0.7152 * g + 0.0722 * b);
      const opened = pores(flow.time);
      const lightUp = (skins: ShaderMaterial[]) => {
        for (const { uniforms } of skins) {
          uniforms.pores!.value = opened;
          uniforms.light!.value.copy(light);
          uniforms.up!.value.copy(up);
          uniforms.brightness!.value = brightness;
        }
      };
      for (const { at: place, model, skins } of stands) {
        model.position.copy(place);
        lightUp(skins);
      }
      for (const look of looks) {
        const { thing, object, skins, grain, scanned, atoms } = look;
        const camera = renderer.positionIn(thing.lattice, pose);
        const metres = camera.length() * 1e-9;
        // All of it first, and then what is inside.
        if (scanned && metres < SCAN_FROM) fetchWhole(look);
        if (metres < FETCHED_FROM) fetchFor(look);
        see(look, metres);
        const drawnFrom = scanned ? SCAN_FROM : 4;
        // Where all of something is a scan, the opening needs one too. Until then there is none.
        const opens = metres < GRAIN_FROM && (!scanned || scanned.complete);
        scanned?.makeRoom(opens);
        // From further away, the grains of a sandpit are a pattern.
        if (!thing.beside) renderer.rootOf(thing.object).visible = object.children.length > 0 && metres < (thing.name === 'sand' ? 0.1 : drawnFrom);
        renderer.rootOf(thing.grain).visible = opens;
        renderer.rootOf(thing.lattice).visible = metres < LATTICE_FROM;
        if (metres > LATTICE_FROM && atoms.count > 0) {
          atoms.release();
          look.gathered.set(Infinity, 0, 0);
        }
        if (pose.frame.isWithin(thing.object)) renderer.near = thing.object;
        if (metres < drawnFrom) lightUp(skins);
        // Nothing moves that is not explained and cannot be stopped. Of several on a bench, only one is explained.
        const explained = aim === thing && garden.motionAt({ thing, atom: null, part: null }, metres) !== null;
        const { life } = thing;
        // Whoever comes near finds it at rest, as it was scanned.
        const living = life !== undefined && aim === thing && lives(life, metres);
        look.lived = living ? look.lived + (explained ? seconds : 0) : 0;
        const now = life ? alive(life, look.lived, metres) : AT_REST;
        scanned?.live(now);
        if (living && explained && scanned?.complete) moving = true;
        if (!opens) continue;
        const size = thing.depth * 1e-6;
        const open = smoothstep((Math.log10(30 * size) - Math.log10(metres)) / Math.log10(5));
        // The widest picture is there by the time that it fills half of the view.
        const widest = (thing.pictures[0]?.width ?? 0) * 1e-6;
        const pictured = scanned || thing.vivid ? 1 : widest > 0 ? Math.max(open, smoothstep((Math.log10(6 * widest) - Math.log10(metres)) / Math.log10(3))) : 0;
        const convention = smoothstep((Math.log10(COLOUR_ENDS) - Math.log10(metres)) / Math.log10(COLOUR_ENDS / CONVENTION_FROM));
        let shown = 0;
        let away = Infinity;
        if (metres < LATTICE_FROM) {
          const ray = new Vector3(0, 0, -1).applyQuaternion(pose.orientation).applyQuaternion(renderer.treeRotation(pose.frame, thing.lattice));
          const ahead = surfaceAhead(thing.crystal, camera, ray);
          away = ahead ? ahead.distanceTo(camera) * 1e-9 : Infinity;
          shown = smoothstep((Math.log10(ATOMS_FROM) - Math.log10(away)) / 0.35);
          if (ahead && shown > 0 && ahead.distanceTo(look.gathered) > GATHER_STEP) {
            atoms.gather(ahead);
            look.gathered.copy(ahead);
          }
        }
        // A picture is seen until the next one fills the view, or until it is only a blur.
        const seen = (i: number) => metres > (thing.pictures[i + 1] ? 0.3 * thing.pictures[i + 1]!.width : STIRS_UNTIL * thing.pictures[i]!.width) * 1e-6;
        const stirs = (i: number) => metres < STIRS_FROM * thing.pictures[i]!.width * 1e-6 && seen(i);
        if (explained && (thing.stirs?.some((stir, i) => stir && stirs(i)) || thing.acts?.some((act, i) => act && seen(i)))) moving = true;
        if (explained && BREATHES.includes(thing.skin) && metres > thing.pictures[0]!.width * 1e-6) moving = true;
        const view = { shown: pictured, metres, light, up, brightness, time: flow.time, seconds, atoms: { at: look.gathered, reach: atoms.reach, shown } };
        for (const crowd of crowds) if (crowd.thing === thing.name && crowd.update(view) && explained) moving = true;
        const { motion } = thing.crystal;
        if (motion) {
          const trembles = explained && shown > 0 && look.moves;
          if (trembles) moving = true;
          // From further away nobody sees them, and they are back in their places.
          motion.strength = trembles ? Math.min(1, motion.strength + seconds / STARTS_IN) : 0;
          motion.time = flow.time;
          const held = garden.held?.thing === thing ? garden.held.atom : garden.middleOf(thing);
          motion.follow(held.index, thing.crystal.kinds[held.index]!, held.position, seconds);
          if (look.energy && shown > 0) {
            const { color, part } = LIT[thing.light!];
            atoms.glow(trembles ? look.energy(seconds, look.gathered) : [], color, part ? thing.crystal.looks.map((one) => one.part === part) : undefined);
          }
        }
        atoms.set(shown, light, away * 1e9);
        atoms.move(renderer.gl);
        atoms.without(garden.inside?.thing === thing ? garden.inside.atom.position : null);
        grain.update({ open, pictured, convention, atoms: shown, centre: look.gathered, reach: atoms.reach, light, up, brightness, time: flow.time, strain: now.strain, pulse: beat(flow.time), along: smoothstep(Math.log(GOES_ALONG_FROM / metres)), pores: opened, focus: metres * 1e6 });
        // What cannot be seen does not have to be drawn: that is the whole city, from about half a millimetre on.
        const fills = pose.frame.isWithin(thing.grain) && grain.fills(camera.multiplyScalar(1e-3), bordersOf(renderer, pose, thing.grain));
        if (fills) renderer.outermost = thing.grain;
        for (const mesh of look.close) mesh.visible = !fills;
      }
      if (garden.inside && atomScene.moves) moving = true;
      if (atomScene.update(pose, light, flow.time)) renderer.outermost = garden.inside!.around;
      const { inside } = garden;
      const lit = inside && looks.find(({ thing, energy }) => energy && thing === inside.thing);
      if (lit) atomScene.paint(lit.atoms.colorOf(inside.atom.index, inside.atom.position));
    },
  };
}
