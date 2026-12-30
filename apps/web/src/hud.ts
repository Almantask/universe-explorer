import { Vector3 } from 'three';
import {
  locate,
  MAX_LOG,
  MEGAPARSEC,
  PARSEC,
  pixelsPerRadian,
  projectToScreen,
  rebase,
  type CameraPose,
  type Frame,
  type LayeredRenderer,
  type Navigator,
  type Site,
} from '@universe/engine';
import { sizeAt, STILL_FROM, TODAY, YEAR } from '@universe/layers';
import { creditsInView, SOURCES, type SourceKey } from './credits';
import { TRUTHS, type Truth, waveName } from './details';
import { NEAREST_LOG, type Thing, opensFrom } from './garden';
import type { Movement } from './movements';
import { ELECTRON_LIMIT, QUARK_LIMIT } from './particles';
import { linkTo } from './infoCard';
import { chapterAt } from './chapters';
import type { History } from './history';
import { figureName, groundName, length, onLanguage, say, skyName, spotName } from './language';
import { ringOpacity, type ScaleRing } from './placeholder/rings';
import { OUR_PLACE } from './placeholder/scene';
import { GALAXY_RADIUS, isCluster, SPIRAL_FROM, type Landmark, type PlaceholderWorld } from './placeholder/world';
import { scaleBar } from './scaleBar';
import { planetSource, reliefSource } from './sources';
import { isPlace, type Place, type Subject } from './subjects';
import type { Step } from './things';
import { usesFingers } from './touch';

export const HINTS = {
  orbit: 'Drag to turn, scroll to zoom, W A S D to fly off. Click anything to see what it is, double-click to go round it.',
  fly: 'Drag to look, W A S D to move, Q and E for down and up, Shift to go faster, H to return.',
  walk: 'Walking. Drag to look, W A S D to move, E to take off, H to return.',
  inside: 'Drag to turn, scroll to zoom. Double-click an atom to go to it. W A S D backs out and walks on.',
  atom: 'Drag to turn, scroll to zoom. Double-click an electron, a proton, a neutron or a quark to go to it. W\u00a0A\u00a0S\u00a0D backs out.',
  history: 'Drag the slider to go through time, or let it run. Hold either edge to go twice as fast. Drag the view to turn it, scroll to zoom. T starts and stops, U leaves only the view, B closes this.',
  ship: 'The orange dot on the radar is where to go, and red dots are in the way. Steer towards the orange one with the stick or A and D until it is in the middle, then raise Speed or hold W. Lightspeed (J) does all of that for you. To go somewhere else, search for it or double-click it. V gets out.',
};

/** The same for fingers, one gesture to a line. */
export const TOUCH_HINTS: typeof HINTS = {
  orbit: 'Drag to turn.\nPinch, or hold + or −, to zoom.\nTap anything to see what it is.\nDouble-tap to go round it.\nFly lets you steer.',
  fly: 'Drag to look around.\nPush the stick to move, or hold + or − to get closer or back away.\nStop when something you like is in the middle, to turn and zoom around it.',
  walk: 'You are walking. Drag to look around.\nPush the stick to walk, or hold − to take off.\nStop when something you like is in the middle, to turn and zoom around it.',
  inside: 'Drag to turn.\nPinch, or hold + or −, to zoom.\nDouble-tap an atom to go to it.\nFly backs out.',
  atom: 'Drag to turn.\nPinch, or hold + or −, to zoom.\nDouble-tap an electron, a proton, a neutron or a quark to go to it.\nFly backs out.',
  history: 'Drag the slider to go through time, or let it run.\nHold either edge to speed up, drag to turn.\nPinch, or hold + or −, to zoom.',
  ship: 'On the radar, orange is where to go, red is in the way.\nSteer until orange is in the middle, then raise Speed.\nLightspeed does all of that for you.\nSearch or double-tap to go elsewhere.',
};

/** What is real in the current view, and what is not. */
export const NOTES = {
  street: ['partly', 'Photos, and where buildings stand, are real. Many heights and roofs are guessed. Windows and the colours of walls are drawn in.'],
  google: ['real', 'Photos by Google, draped over a 3D scan of the ground, buildings and trees. Up close they look melted. Clicks and walls go by our own map.'],
  homestead: ['illustration', 'This homestead is made up, but the meadow is real. Everything with a name opens up, and what is inside was measured, down to the atoms. Double-click one and keep zooming in.'],
  day: ['partly', 'Photos and heights are real. The colours of the sky are worked out from where the Sun is.'],
  night: ['real', 'The real sky, without the light bending in the air near the horizon.'],
  nightStreet: ['partly', 'The sky is real, without the light bending in the air near the horizon. So is where buildings stand. Many heights and roofs are guessed, and windows and their light are drawn in.'],
  near: ['real', 'Planets and stars are real. Auroras and the faces of stars are drawn in.'],
  farPlanets: ['partly', 'These planets and their orbits are real. Nobody has seen their faces, so those are made up, and so is how the orbits are turned.'],
  far: ['partly', 'The stars around the Sun are real. The rest of the Milky Way is an illustration, with its arms where they have been measured.'],
  inGalaxy: ['partly', 'This galaxy is real, and so is its place. Its stars are an illustration.'],
  galaxies: ['real', 'Every dot is a real galaxy. Where it is empty, nobody has mapped them yet.'],
  streaks: ['real', 'Every dot is a real galaxy, and empty wedges are not mapped yet. Clusters look stretched towards us, because the speed of their galaxies blurs the distance.'],
  oldest: ['partly', 'Every dot is a real galaxy or quasar. The glow behind them is the oldest light there is, in false colours.'],
} satisfies Record<string, [Truth, string]>;
/** Metres from the Sun beyond which most distances come from redshift, and beyond which the whole map is in view. */
const STREAKS_FROM = 60 * MEGAPARSEC;
const ALL_FROM = 5000 * MEGAPARSEC;

/** Names appear while the object itself is smaller than this, in pixels across. */
const LABEL_MAX_SIZE = 24;
/** Galaxies are softer, so their names stay until they fill much of the view. */
const GALAXY_LABEL_MAX_SIZE = 220;
/** At most this many galaxies and clusters are named at once. */
const GALAXY_NAMES = 14;
const CLUSTER_NAMES = 6;
/** Galaxies are named while they are at least this wide for their distance, and clusters between these distances, in megaparsecs. */
const GALAXY_NAME_WIDTH = 1 / 1500;
const CLUSTER_NEAR = 6;
const CLUSTER_FAR = 600;
/** The same for groups of a few galaxies. */
const GROUP_NEAR = 0.1;
const GROUP_FAR = 20;
/** And only this far from the thing it circles, so names do not pile up. */
const LABEL_MIN_GAP = 36;
/** When the gas between galaxies cleared, in seconds after the Big Bang. */
const CLEARING = { from: 4e8 * YEAR, to: 1e9 * YEAR };
/** From when on the names of today are shown in the history of the universe: since the Sun is there. */
const NAMES_FROM = 9.2e9 * YEAR;
/** Metres above the ground on Earth. */
const DAYLIGHT_BELOW = 50_000;
/** At most this many stars are named at once, and only ones at least this bright. */
const STAR_NAMES = 16;
const STAR_NAME_MAGNITUDE = 1.7;
/** A constellation is looked at if its middle is this near to that of the view, as a share of the view's shorter side. */
const FIGURE_LOOKED_AT = 0.4;
/** How far away to put the names of constellations, in parsecs. */
const FIGURE_DISTANCE = 1000;
/** The longest that the scale bar gets, in pixels. */
const SCALE_BAR = 110;
/** While roaming, the scale bar is for whatever is nearest, but not for anything nearer than this many metres. */
const SCALE_NEAREST = 10;
/** Closer than this many metres, the name of a thing would be in the way. */
const THING_NAME_FROM = 0.9;
/** Buildings can be made out from below this many metres, and the shape of the ground from below the second. */
const BUILDINGS_BELOW = 20_000;
const HEIGHTS_BELOW = 1_000_000;
/** The Milky Way shows as more than a dot from below this many metres. */
const MILKY_WAY_BELOW = 50 * 2 * GALAXY_RADIUS;
/** The map of a planet can be made out from this many pixels across. */
const MAP_PIXELS = 6;

export interface HudOptions {
  /** Whose data Google's tiles are made of, if they are drawn. */
  makers: () => string;
  navigator: Navigator;
  renderer: LayeredRenderer;
  world: PlaceholderWorld;
  history: History;
  /** What has a name in the history of our galaxy, of the Solar System or of the Earth. */
  pastNames: () => { name: string; frame: Frame; position: Vector3 }[];
  rings: ScaleRing[];
}

/** On-screen readouts, labels and the zoom slider. */
export class Hud {
  private readonly navigator: Navigator;
  private readonly makers: () => string;
  private readonly renderer: LayeredRenderer;
  private readonly world: PlaceholderWorld;
  private readonly history: History;
  private readonly pastNames: HudOptions['pastNames'];
  private readonly rings: { ring: ScaleRing; label: HTMLElement }[];
  private readonly names = new Map<string, HTMLElement>();
  /** Where names have been put in the current picture. */
  private taken: { x: number; y: number; width: number }[] = [];
  /** Names of constellations, and where to show them, in parsecs from the Sun. */
  private figures: { name: string; middle: Vector3 }[] = [];
  private readonly slider = element<HTMLInputElement>('zoom');
  private readonly distance = element('distance');
  private readonly focusName = element('focus-name');
  private readonly place = element('place');
  private readonly hint = element('hint');
  private readonly note = element('note');
  private readonly truth = element('truth');
  private readonly scale = element('scale');
  private readonly scaleText = element('scale-text');
  private readonly credits = element('credits');
  /** The credits shown now. */
  private credited = '';
  /** Goes round whatever the info card is about. */
  private readonly ring = addLabel('', 'picked');
  /** Where that is, and how large it is. */
  private picked: Picked | null = null;
  /** The same if it only has a frame of its own while it is near. */
  private following: Place | null = null;

  constructor({ navigator, renderer, world, history, pastNames, rings, makers }: HudOptions) {
    this.history = history;
    this.pastNames = pastNames;
    this.makers = makers;
    this.navigator = navigator;
    this.renderer = renderer;
    this.world = world;
    this.rings = rings.map((ring) => ({ ring, label: addLabel(ring.label, 'ring') }));
    onLanguage(() => {
      for (const { ring, label } of this.rings) setText(label, length(ring.radiusMetres));
      for (const [name, label] of this.names) setText(label, shownName(name, label.dataset.kind!));
    });

    // Left is far away, right is close: dragging right zooms in.
    this.slider.min = '0';
    this.slider.max = String(MAX_LOG - NEAREST_LOG);
    this.slider.addEventListener('input', () => navigator.zoomTo(MAX_LOG - this.slider.valueAsNumber));
  }

  update(pose: CameraPose): void {
    const { navigator, slider, renderer } = this;
    const log = navigator.logDistance;
    const text = length(10 ** log);
    setText(this.distance, text);
    const focus = this.focusText;
    setText(this.focusName, focus);
    const inside = this.world.garden?.around(pose.frame, pose) ?? null;
    // Things to zoom into say for themselves what there is to see at each step.
    const step = this.stepInto(log, inside !== null);
    const inAtom = this.world.garden?.inside && pose.frame.isWithin(this.world.garden.inside.around);
    setText(this.place, skyName((inside && step?.place) ?? pose.frame.name));
    // While the slider is being dragged the view is catching up with it, not the reverse.
    if (!slider.matches(':active')) slider.value = String(MAX_LOG - log);
    slider.setAttribute('aria-valuetext', say('{0} from {1}', text, focus));

    const height = this.world.heightOverEarth(pose);
    const away = this.world.ringsFrom(pose);
    for (const { ring, label } of this.rings) this.placeRingLabel(ring, label, pose, ring.radiusMetres < 1 ? 10 ** log : away);
    const low = height < DAYLIGHT_BELOW;
    const light = low ? this.world.lightAt(pose) : null;
    const day = light !== null && light.veil > 0.6;
    this.placeNames(pose, day);
    const { figures, group } = this.world.stars;
    const keys = [low && say(this.world.earth.light !== 'sun' ? 'N for the light as it is then.' : `N for ${day ? 'night' : 'day'}.`), !day && group.visible && figures.material.opacity > 0.05 && say('C for constellations.')];
    const touch = usesFingers();
    setText(this.hint, [say((touch ? TOUCH_HINTS : HINTS)[this.history.open ? 'history' : navigator.piloting ? 'ship' : inAtom ? 'atom' : inside ? 'inside' : navigator.mode]), ...(inside || touch || navigator.piloting || this.history.open ? [] : keys)].filter(Boolean).join(' '));
    const site = height < HEIGHTS_BELOW && !renderer.outermost ? locate(this.world.tree.transformPoint(pose.frame, this.world.tree.get('planet'), pose.position)) : null;
    const buildings = site !== null && height < BUILDINGS_BELOW && this.world.earth.hasBuildingsNear(site);
    const { chapters } = this.history.story;
    const told = this.history.shown > 0.5 ? chapters[chapterAt(this.history.age, chapters)]! : null;
    const [truth, note] = told ? [told.truth, told.note] : step ? [step.truth, step.note] : NOTES[this.world.inGarden(pose) ? 'homestead' : low && this.world.earth.replaced ? 'google' : day ? (buildings ? 'street' : 'day') : low ? (buildings ? 'nightStreet' : 'night') : this.surroundings(pose)];
    setText(this.truth, say(TRUTHS[truth]));
    this.truth.dataset.truth = truth;
    const always = { sun: '', day: 'You have chosen that it is always day here.', night: 'You have chosen that it is always night here.' }[this.world.earth.light];
    const more = low ? always : this.world.nightBelow(pose) ? 'It is night here now. Move the clock on to see it by day.' : '';
    const aboard = navigator.piloting ? 'Obstacles and aliens are made up.' : '';
    setText(this.note, [note, step ? this.whyStill(step, 10 ** log) : '', more, aboard].filter(Boolean).map((text) => say(text)).join(' '));
    this.placeScale(pose);
    this.placeRing(pose);
    this.showCredits(pose, day, site, buildings);
  }

  /** What the view turns around, or where a ship is going. */
  get focusText(): string {
    const { focus } = this.navigator;
    const { kind } = this.world.placeOf(focus);
    return kind === 'spot' ? groundName(focus.name) : kind === 'ground' ? spotName(focus.name) : skyName(focus.name);
  }

  /** What moves by itself in the view, if anything does. */
  get motion(): Movement | null {
    const { focus, logDistance } = this.navigator;
    const place = this.world.placeOf(focus);
    return place.kind === 'thing' && logDistance < 0 ? this.world.garden!.motionAt({ thing: place.thing, atom: place.atom, part: place.part ?? null }, 10 ** logDistance) : null;
  }

  /** What to say if the view is in something to zoom into, or close to it. */
  private stepInto(log: number, inside: boolean): Step | null {
    if (!inside && log >= 0.9) return null;
    const place = this.world.placeOf(this.navigator.focus);
    if (place.kind !== 'thing') return null;
    return this.world.garden!.stepAt({ thing: place.thing, atom: place.atom, part: place.part ?? null }, 10 ** log);
  }

  /** Why nothing moves at a step, if that is so. What was scanned as a whole only starts to move when the view is close enough. */
  private whyStill({ still, motion }: Step, metres: number): string {
    const place = this.world.placeOf(this.navigator.focus);
    const waits = motion && place.kind === 'thing' && place.thing.life && metres >= STILL_FROM;
    return (waits ? place.thing.steps[0]!.still : still) ?? '';
  }

  /** Marks something on the screen, or nothing. */
  mark(subject: Subject | null): void {
    this.picked = subject && isPlace(subject) ? sizeUp(this.world, subject) : null;
    this.following = subject?.kind === 'exoplanet' ? subject : null;
  }

  private placeRing(pose: CameraPose): void {
    if (this.following) this.picked = sizeUp(this.world, this.following);
    const { picked, renderer, world } = this;
    const at = picked && projectToScreen(world.tree, pose, renderer.view, picked.frame, picked.position);
    const shown = at && (2 * picked.radiusMetres * pixelsPerRadian(renderer.view)) / at.distanceMetres < LABEL_MAX_SIZE && !this.behind(pose, picked);
    this.put(this.ring, shown ? at : null, 1);
  }

  /** Whether something stands in front of it, as far as is easy to tell. */
  private behind(pose: CameraPose, { frame, position, up }: Picked): boolean {
    if (!up) return this.world.blocker(pose, frame)(frame, position);
    return this.world.tree.transformPoint(pose.frame, frame, pose.position).sub(position).dot(up) < 0;
  }

  /** How long a round distance looks, at the focus or else at whatever is nearest. */
  private placeScale(pose: CameraPose): void {
    const { navigator, renderer, world } = this;
    const roaming = navigator.mode !== 'orbit';
    // With the growth of space taken out, a place that looks as far away as it is today was nearer then.
    const { history } = this;
    const nearer = history.shows('universe') > 0.5 && !history.growing ? sizeAt(history.age) : 1;
    const metres = roaming ? Math.max(SCALE_NEAREST, world.clearance(pose)) : 10 ** navigator.logDistance * nearer;
    const { pixels, text } = scaleBar(pixelsPerRadian(renderer.view) / metres, SCALE_BAR);
    this.scale.style.inlineSize = `${pixels.toFixed(1)}px`;
    setText(this.scaleText, history.open ? text : roaming ? say('{0}, seen from {1}', text, length(metres)) : say('{0} at {1}', text, this.focusText));
  }

  /** Names whoever supplied what can be seen now. The rest are a click away. */
  private showCredits(pose: CameraPose, day: boolean, site: Site | null, buildings: boolean): void {
    const { world, renderer } = this;
    const { terrain, replaced } = world.earth;
    const ground: SourceKey[] = replaced ? ['google'] : terrain.visible ? ([...terrain.pictures] as SourceKey[]) : [];
    if (buildings && !replaced) ground.push('overture');
    if (site && !replaced) ground.push('terrainTiles');
    const scale = pixelsPerRadian(renderer.view);
    if (!day && world.galaxyAround(pose.frame) === world.tree.get('galaxy')) {
      for (const { name, planet, frame, radiusMetres } of world.bodies) {
        if (planet && (2 * radiusMetres * scale) / world.metresTo(pose, frame) > MAP_PIXELS) {
          const heights = reliefSource(name);
          ground.push(planetSource(name), ...(heights ? [heights] : []));
        }
      }
    }
    const inside = world.garden?.around(pose.frame, pose);
    if (world.farPlanets.length > 0 && pose.frame.isWithin(world.star!.frame)) ground.unshift('exoplanets');
    const step = inside && this.stepInto(this.navigator.logDistance, true);
    // Whoever measured how it moves comes after those who made the picture.
    const measured = step ? [...step.sources, ...(step.motion?.sources ?? [])] : [];
    ground.unshift(...measured);
    if (step && renderer.outermost) ground.length = measured.length;
    const { group, figures } = world.stars;
    // From further away, our whole galaxy is a dot.
    const near = !day && world.metresTo(pose, world.tree.get('galaxy')) < MILKY_WAY_BELOW;
    const past = this.history.shows('universe') > 0.5;
    const sources = creditsInView({
      ground,
      stars: near && group.visible,
      figures: near && group.visible && figures.visible,
      milkyWay: near && world.spiral.points.material.visible,
      galaxies: !day && world.galaxiesShown(pose) > 0.01 && !(past && this.history.moment.fog > 0.99),
      galaxyPast: this.history.shows('galaxy') > 0.5,
      solarPast: this.history.shows('system') > 0.5,
      earthPast: this.history.shows('earth') > 0.5 ? this.history.earthKnown : null,
      matter: past && this.history.moment.fog < 0.99,
      clearing: past && CLEARING.from < this.history.age && this.history.age < CLEARING.to,
      flares: past && CLEARING.to < this.history.age && this.history.age < TODAY * 0.95,
      fog: past && this.history.moment.fog > 0,
    });
    // Whoever made what Google shows here, which has to stand next to its own name.
    const makers = replaced && ground.includes('google') ? this.makers() : '';
    const names = sources.map(({ name }) => name).join() + makers;
    if (names === this.credited) return;
    this.credited = names;
    // Google wants its name beside its pictures at all times, so then it also shows on a small screen.
    document.body.classList.toggle('google', ground.includes('google'));
    this.credits.replaceChildren(...sources.flatMap(({ url, credit }, i) => [i > 0 ? ', ' : '', linkTo(url, credit), credit === SOURCES.google.credit && makers ? ` (${say('Map data: {0}', makers)})` : '']));
  }

  private surroundings(pose: CameraPose): keyof typeof NOTES {
    const { tree } = this.navigator;
    const away = this.world.metresTo(pose, tree.get('system'));
    const galaxy = this.world.galaxyAround(pose.frame);
    if (this.world.farPlanets.length > 0 && pose.frame.isWithin(this.world.star!.frame)) return 'farPlanets';
    if (galaxy === tree.get('galaxy')) return away > SPIRAL_FROM ? 'far' : 'near';
    if (this.world.otherGalaxyShown(pose) > 0.5) return 'inGalaxy';
    return away > ALL_FROM ? 'oldest' : away > STREAKS_FROM ? 'streaks' : 'galaxies';
  }

  /** Sits on the ring, to the right of Earth. */
  private placeRingLabel(ring: ScaleRing, label: HTMLElement, pose: CameraPose, height: number): void {
    const opacity = ringOpacity(ring.radiusMetres, height) * 1.6;
    if (opacity < 0.05 || ring.hidden || this.history.shown > 0.5) {
      label.hidden = true;
      return;
    }
    const camera = rebase(this.navigator.tree, pose, ring.frame);
    const right = new Vector3(1, 0, 0).applyQuaternion(camera.orientation).applyQuaternion(ring.tilt.clone().conjugate());
    right.setZ(0).normalize().applyQuaternion(ring.tilt);
    const point = right.multiplyScalar(ring.radiusMetres / ring.frame.metresPerUnit).add(ring.centre);
    this.put(label, projectToScreen(this.navigator.tree, pose, this.renderer.view, ring.frame, point), opacity);
  }

  /** The daytime sky hides the stars and planets, so their names go too. */
  private placeNames(pose: CameraPose, daylight: boolean): void {
    const { tree } = this.navigator;
    const { view } = this.renderer;
    const scale = pixelsPerRadian(view);
    const centre = new Vector3();
    const seen = new Set<string>();
    this.taken = [];
    const { history } = this;
    // Nothing had formed yet that has a name today, except that there is a place where we will be.
    if (history.shown > 0.5 && history.story.name !== 'universe') {
      for (const { name, frame, position } of this.pastNames()) {
        const at = projectToScreen(tree, pose, view, frame, position);
        if (!at) continue;
        const box = boxOf(name, 'object', at);
        if (this.overlaps(box)) continue;
        seen.add(name);
        this.put(this.nameLabel(name, 'object'), at, 1);
        this.taken.push(box);
      }
      for (const [name, label] of this.names) if (!seen.has(name)) label.hidden = true;
      return;
    }
    if (history.shown > 0.5 && history.age < NAMES_FROM) {
      if (history.moment.fog < 0.5) {
        const at = projectToScreen(tree, pose, view, tree.get('system'), centre);
        seen.add(OUR_PLACE);
        this.put(this.nameLabel(OUR_PLACE, 'object'), at, 1);
      }
      for (const [name, label] of this.names) if (!seen.has(name)) label.hidden = true;
      return;
    }

    for (const mark of this.world.landmarks()) {
      if (daylight && !this.world.showsByDay(mark.name)) continue;
      const at = projectToScreen(tree, pose, view, mark.frame, centre);
      if (!at || !this.worthNaming(mark, pose, at.distanceMetres, scale)) continue;
      const box = boxOf(mark.name, 'object', at);
      if ((mark.galaxy || mark.crowded) && this.overlaps(box)) continue;
      seen.add(mark.name);
      this.put(this.nameLabel(mark.name, 'object'), at, 1);
      this.taken.push(box);
    }
    this.placeThings(pose, seen);
    if (!daylight) {
      this.placeStarNames(pose, seen);
      this.placeGalaxyNames(pose, seen);
    }
    for (const [name, label] of this.names) if (!seen.has(name)) label.hidden = true;
  }

  /** Says which things at the homestead open up. */
  private placeThings(pose: CameraPose, seen: Set<string>): void {
    const { world, renderer } = this;
    const { garden } = world;
    if (!garden || !world.inGarden(pose)) return;
    if (garden.around(pose.frame)) return this.placeParts(pose, seen);
    const top = ({ at, spot, height }: Thing) => at.clone().add(new Vector3(spot.x, spot.y, height));
    const boxes: { x: number; y: number; width: number }[] = [];
    // The lowest first, so that names which have to make room keep their order.
    const named = garden.things
      .map((thing) => ({ thing, at: projectToScreen(world.tree, pose, renderer.view, garden.frame, top(thing)) }))
      .sort((a, b) => (b.at?.y ?? 0) - (a.at?.y ?? 0));
    for (const { thing, at } of named) {
      if (!at || at.distanceMetres < THING_NAME_FROM || !world.canSee(pose, garden.frame, top(thing))) continue;
      seen.add(thing.label);
      // Names that would run into each other go on top of each other.
      const width = say(thing.label).length * 7 + 34;
      const box = { x: at.x - width / 2, y: at.y, width };
      while (boxes.some((other) => Math.abs(other.y - box.y) < 24 && box.x < other.x + other.width && other.x < box.x + box.width)) box.y -= 4;
      boxes.push(box);
      this.put(this.nameLabel(thing.label, 'thing'), { x: at.x, y: box.y }, 1);
    }
  }

  /** Names what is inside an atom, as far as it can be told apart from here. */
  private placeParts(pose: CameraPose, seen: Set<string>): void {
    const { world, renderer } = this;
    const { inside } = world.garden!;
    if (!inside || !pose.frame.isWithin(inside.around)) return;
    const { model, part, nucleus, around, end, now } = inside;
    const metres = 10 ** this.navigator.logDistance;
    const show = (name: string, frame: Frame, position: Vector3, opacity: number, gap = 0, whole = false) => {
      const at = projectToScreen(world.tree, pose, renderer.view, frame, position);
      if (!at || opacity < 0.05 || !this.onScreen(at)) return;
      const width = shownName(name, 'part').length * 7 + 8;
      // Something as large as a cloud can have its name a little further to the side.
      if (whole) at.x = Math.max(4, Math.min(at.x, renderer.view.width - width - 12));
      const box = { x: at.x + 8, y: at.y - 20 - gap, width };
      if (this.overlaps(box)) return;
      this.taken.push(box);
      // Two quarks can have the same name, and each needs a label of its own.
      const key = seen.has(name) ? `${name} ` : name;
      seen.add(key);
      this.put(this.nameLabel(key, 'part'), { x: at.x, y: at.y - gap }, opacity);
    };
    const between = (low: number, high: number) => Math.min(1, Math.max(0, Math.log10(metres / low) * 4), Math.max(0, Math.log10(high / metres) * 4));
    const middle = new Vector3();
    // The way ends at one of these, which is as small as things get.
    const [last, limit] = part.kind === 'electron' ? ['Electron', ELECTRON_LIMIT] : [model.quarks[part.kind === 'quark' ? part.index : 0]!.up ? 'Up quark' : 'Down quark', QUARK_LIMIT];
    if (part.kind === 'electron') show(last, around, model.electrons[part.index]!.at, metres < 1e-10 ? 1 : 0);
    const opens = opensFrom(inside.thing.crystal.radiusOf(inside.atom), model);
    show('Nucleus', nucleus, middle, between(3e-14, 0.9 * opens));
    const orbital = model.orbitals[inside.lit ?? -1];
    if (orbital && part.kind !== 'electron') {
      // Out where it is thickest: at the end that is higher up on the screen, or towards the neighbour.
      const up = new Vector3(0, 1, 0).applyQuaternion(pose.orientation).applyQuaternion(world.tree.rotation(pose.frame, around));
      const { kind, axis, half } = orbital;
      const way = axis ? axis.clone().multiplyScalar(kind === 'bond' || kind === 'lone pair' || axis.dot(up) > 0 ? 1 : -1) : up;
      show(waveName(orbital), around, way.multiplyScalar(1.1 * half), between(1e-12, 1.6 * opens), 0, true);
    }
    if (part.kind === 'quark') {
      const open = model.nucleonOf(part)!;
      show(last, end, middle, between(1e-19, 5e-15));
      for (let i = 3 * open; i < 3 * open + 3; i++) if (i !== part.index) show(model.quarks[i]!.up ? 'Up quark' : 'Down quark', nucleus, now?.quarks[i - 3 * open] ?? model.quarks[i]!.at, between(2e-16, 5e-15));
      show(model.nucleons[open]!.proton ? 'Proton' : 'Neutron', nucleus, (now?.nucleons[open] ?? model.nucleons[open]!.at).clone().add(new Vector3(0, 0, 0.84)), between(1.5e-15, 1.2e-14));
    }
    const over = new Vector3(0, 1, 0).applyQuaternion(pose.orientation).applyQuaternion(world.tree.rotation(pose.frame, end));
    show(say('No larger than {0}', length(2 * limit)), end, over.multiplyScalar(limit * 1e18), between(1e-19, 1.5e-17));
  }

  private overlaps(box: { x: number; y: number; width: number }): boolean {
    return this.taken.some((other) => Math.abs(other.y - box.y) < 17 && box.x < other.x + other.width && other.x < box.x + box.width);
  }

  private nameLabel(name: string, kind: string): HTMLElement {
    let label = this.names.get(name);
    if (!label) this.names.set(name, (label = addLabel('', kind)));
    if (label.dataset.kind !== kind) {
      label.className = `label ${kind}`;
      label.dataset.kind = kind;
      setText(label, shownName(name, kind));
    }
    return label;
  }

  /** The brightest stars, wherever they are seen from, and near the Sun also the constellations. */
  private placeStarNames(pose: CameraPose, seen: Set<string>): void {
    const { stars, tree } = this.world;
    const galaxy = tree.get('galaxy');
    if (!pose.frame.isWithin(galaxy)) return;
    const { view } = this.renderer;
    const at = tree.transformPoint(pose.frame, galaxy, pose.position);
    const blocked = this.world.blocker(pose);
    const show = (name: string, kind: string, position: Vector3, opacity: number) => {
      const on = projectToScreen(tree, pose, view, galaxy, position);
      if (!on || !this.onScreen(on) || seen.has(name) || blocked(galaxy, position)) return;
      seen.add(name);
      this.put(this.nameLabel(name, kind), on, opacity);
    };
    for (const { name, position } of stars.brightestNamed(at, STAR_NAMES, STAR_NAME_MAGNITUDE)) show(name, 'star', position, 0.95);

    const { figures } = stars;
    if (!figures.visible) return;
    if (this.figures.length === 0) {
      this.figures = Object.keys(stars.names.figures).map((name) => ({ name, middle: stars.directionOf(name)!.multiplyScalar(FIGURE_DISTANCE) }));
    }
    for (const { name, middle } of this.figures) show(name, 'figure', middle.clone().add(figures.position), figures.material.opacity * 3);

    // The constellation that one looks at has the names of its stars too.
    const { width, height } = view;
    let central: { name: string; away: number } | null = null;
    for (const { name, middle } of this.figures) {
      const on = projectToScreen(tree, pose, view, galaxy, middle.clone().add(figures.position));
      const away = on ? Math.hypot(on.x - width / 2, on.y - height / 2) : Infinity;
      if (away < Math.min(width, height) * FIGURE_LOOKED_AT && away < (central?.away ?? Infinity)) central = { name, away };
    }
    if (!central) return;
    for (const { name, position } of stars.namedIn(central.name)) {
      const on = seen.has(name) ? null : projectToScreen(tree, pose, view, galaxy, position);
      if (!on) continue;
      const box = boxOf(name, 'star', on);
      if (this.overlaps(box)) continue;
      this.taken.push(box);
      show(name, 'star', position, Math.min(0.75, figures.material.opacity * 3));
    }
  }

  /** The best known galaxies that look large from here, and the clusters around. */
  private placeGalaxyNames(pose: CameraPose, seen: Set<string>): void {
    const { world, navigator } = this;
    const { galaxies, tree } = world;
    const shown = world.galaxiesShown(pose);
    if (shown < 0.4) return;
    const universe = tree.root;
    const at = tree.transformPoint(pose.frame, universe, pose.position);
    const visited = world.otherGalaxy?.galaxy.id;
    const show = (name: string, kind: string, position: Vector3): boolean => {
      if (seen.has(name)) return false;
      const on = projectToScreen(navigator.tree, pose, this.renderer.view, universe, position);
      if (!on || !this.onScreen(on)) return false;
      // Names that would run into each other are left out.
      const box = boxOf(name, kind, on);
      if (this.overlaps(box)) return false;
      this.taken.push(box);
      seen.add(name);
      this.put(this.nameLabel(name, kind), on, shown);
      return true;
    };
    const place = (marks: { name: string; kind: string; position: Vector3; order: number }[], most: number) => {
      let count = 0;
      for (const { name, kind, position } of marks.sort((a, b) => b.order - a.order)) if (count < most && show(name, kind, position)) count++;
    };
    place(
      galaxies.clusters
        .map(({ name, position }) => ({ name, kind: 'cluster', position, order: -position.distanceTo(at) }))
        .filter(({ name, order }) => (isCluster(name) ? -order > CLUSTER_NEAR && -order < CLUSTER_FAR : -order > GROUP_NEAR && -order < GROUP_FAR)),
      CLUSTER_NAMES,
    );
    place(
      galaxies.famous
        .filter(({ galaxy }) => galaxy.id !== visited)
        .map(({ name, galaxy }) => ({ name, kind: 'galaxy', position: galaxy.position, order: (galaxy.diameter * 1e-6) / galaxy.position.distanceTo(at) }))
        .filter(({ order }) => order > GALAXY_NAME_WIDTH),
      GALAXY_NAMES,
    );
  }

  private worthNaming(mark: Landmark, pose: CameraPose, metres: number, scale: number): boolean {
    if ((2 * mark.radiusMetres * scale) / metres > (mark.galaxy ? GALAXY_LABEL_MAX_SIZE : LABEL_MAX_SIZE)) return false;
    // Too far away to be of interest: a planet from another star, or a star from across the galaxy.
    if (metres > mark.radiusMetres * 1e10) return false;
    if (mark.around) {
      const { tree } = this.navigator;
      const orbit = tree.transformPoint(mark.frame, mark.around, new Vector3()).length() * mark.around.metresPerUnit;
      if ((orbit * scale) / metres < LABEL_MIN_GAP) return false;
    }
    return !this.world.hidden(pose, mark.frame);
  }

  private onScreen({ x, y }: { x: number; y: number }): boolean {
    const { width, height } = this.renderer.view;
    return x > 0 && x < width && y > 0 && y < height;
  }

  private put(label: HTMLElement, at: { x: number; y: number } | null, opacity: number): void {
    const visible = at !== null && this.onScreen(at);
    label.hidden = !visible;
    if (!visible) return;
    label.style.opacity = String(Math.min(1, opacity));
    label.style.translate = `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px`;
  }
}

/** Something to draw a ring round. `up` is set if it lies on the ground, which hides it from below. */
interface Picked {
  frame: Frame;
  position: Vector3;
  radiusMetres: number;
  up: Vector3 | null;
}

function sizeUp(world: PlaceholderWorld, place: Place): Picked | null {
  // Too large to go round: the ring would only be in the way.
  if (place.kind === 'milky way' || place.kind === 'thing') return null;
  const { frame, position } = world.focusOnPlace(place).anchor;
  const onGround = place.kind === 'spot' || place.kind === 'ground';
  const radiusMetres =
    place.kind === 'body' ? place.body.radiusMetres
    : place.kind === 'exoplanet' ? place.planet.radiusMetres
    : place.kind === 'star' ? world.stars.facts(place.star).radiusMetres
    : place.kind === 'galaxy' ? (place.galaxy.diameter / 2) * PARSEC
    : 0;
  return { frame, position, radiusMetres, up: onGround ? position.clone().normalize() : null };
}

/** What a label says in the current language. */
function shownName(name: string, kind: string): string {
  return kind === 'figure' ? figureName(name) : skyName(name.trimEnd());
}

/** Roughly the room a name takes up, with the shift that style.css gives it. */
function boxOf(name: string, kind: string, { x, y }: { x: number; y: number }): { x: number; y: number; width: number } {
  const width = shownName(name, kind).length * 7 + 8;
  const [right, down] = kind === 'object' ? [10, -30] : kind === 'cluster' ? [8, 6] : [8, -20];
  return { x: x + right, y: y + down, width };
}

/** Avoids re-announcing text that has not changed. */
function setText(target: HTMLElement, text: string): void {
  if (target.textContent !== text) target.textContent = text;
}

function addLabel(text: string, kind: string): HTMLElement {
  const label = document.createElement('span');
  label.className = `label ${kind}`;
  label.textContent = text;
  label.hidden = true;
  element('labels').append(label);
  return label;
}

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}
