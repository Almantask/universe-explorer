import { Vector3 } from 'three';
import {
  formatLength,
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
import { creditsInView, type SourceKey } from './credits';
import { TRUTHS, type Truth } from './details';
import { linkTo } from './infoCard';
import { ringOpacity, type ScaleRing } from './placeholder/rings';
import { GALAXY_RADIUS, isCluster, SPIRAL_FROM, type Landmark, type PlaceholderWorld } from './placeholder/world';
import { scaleBar } from './scaleBar';
import { buildingSource, heightSource, planetSource } from './sources';
import { isPlace, type Place, type Subject } from './subjects';

const HINTS = {
  orbit: 'Drag to turn, scroll to zoom, W A S D to fly off. Click anything to see what it is, double-click to go round it.',
  fly: 'Drag to look, W A S D to move, Q and E for down and up, Shift to go faster, H to return.',
  walk: 'Walking. Drag to look, W A S D to move, E to take off, H to return.',
};

/** What is real in the current view, and what is not. */
const NOTES = {
  street: ['partly', 'Photos, heights and buildings are real. Windows, wall colours and daylight are drawn in.'],
  day: ['partly', 'Photos and heights are real. The daylight is drawn in.'],
  night: ['real', 'The real sky, without the light bending in the air near the horizon.'],
  nightStreet: ['partly', 'The sky is real, without the light bending in the air near the horizon. Windows and wall colours are drawn in.'],
  near: ['real', 'Planets and stars are real.'],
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
/** Metres above the ground on Earth. */
const DAYLIGHT_BELOW = 50_000;
/** At most this many stars are named at once, and only ones at least this bright. */
const STAR_NAMES = 16;
const STAR_NAME_MAGNITUDE = 1.7;
/** How far away to put the names of constellations, in parsecs. */
const FIGURE_DISTANCE = 1000;
/** The longest that the scale bar gets, in pixels. */
const SCALE_BAR = 110;
/** While roaming, the scale bar is for whatever is nearest, but not for anything nearer than this many metres. */
const SCALE_NEAREST = 10;
/** Buildings can be made out from below this many metres, and the shape of the ground from below the second. */
const BUILDINGS_BELOW = 20_000;
const HEIGHTS_BELOW = 1_000_000;
/** The Milky Way shows as more than a dot from below this many metres. */
const MILKY_WAY_BELOW = 50 * 2 * GALAXY_RADIUS;
/** The map of a planet can be made out from this many pixels across. */
const MAP_PIXELS = 6;

export interface HudOptions {
  navigator: Navigator;
  renderer: LayeredRenderer;
  world: PlaceholderWorld;
  rings: ScaleRing[];
  /** The moment being shown. */
  time: Date;
}

/** On-screen readouts, labels and the zoom slider. */
export class Hud {
  private readonly navigator: Navigator;
  private readonly renderer: LayeredRenderer;
  private readonly world: PlaceholderWorld;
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

  constructor({ navigator, renderer, world, rings, time }: HudOptions) {
    this.navigator = navigator;
    this.renderer = renderer;
    this.world = world;
    element('time').textContent = `Sky of ${time.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`;
    this.rings = rings.map((ring) => ({ ring, label: addLabel(ring.label, 'ring') }));

    // Left is far away, right is close: dragging right zooms in.
    this.slider.min = '0';
    this.slider.max = String(MAX_LOG);
    this.slider.addEventListener('input', () => navigator.zoomTo(MAX_LOG - this.slider.valueAsNumber));
  }

  update(pose: CameraPose): void {
    const { navigator, slider } = this;
    const log = navigator.logDistance;
    const text = formatLength(10 ** log);
    setText(this.distance, text);
    setText(this.focusName, navigator.focus.name);
    setText(this.place, pose.frame.name);
    // While the slider is being dragged the view is catching up with it, not the reverse.
    if (!slider.matches(':active')) slider.value = String(MAX_LOG - log);
    slider.setAttribute('aria-valuetext', `${text} from ${navigator.focus.name}`);

    const height = this.world.heightOverEarth(pose);
    for (const { ring, label } of this.rings) this.placeRingLabel(ring, label, pose, height);
    const low = height < DAYLIGHT_BELOW;
    const day = low && this.world.earth.daylight;
    this.placeNames(pose, day);
    const { figures, group } = this.world.stars;
    const keys = [low && `N for ${day ? 'night' : 'day'}.`, !day && group.visible && figures.material.opacity > 0.05 && 'C for constellations.'];
    setText(this.hint, [HINTS[navigator.mode], ...keys].filter(Boolean).join(' '));
    const site = height < HEIGHTS_BELOW ? locate(this.world.tree.transformPoint(pose.frame, this.world.tree.get('planet'), pose.position)) : null;
    const buildings = site && height < BUILDINGS_BELOW ? buildingSource(site) : null;
    const [truth, note] = NOTES[day ? (buildings ? 'street' : 'day') : low ? (buildings ? 'nightStreet' : 'night') : this.surroundings(pose)];
    setText(this.truth, TRUTHS[truth]);
    this.truth.dataset.truth = truth;
    setText(this.note, note);
    this.placeScale(pose);
    this.placeRing(pose);
    this.showCredits(pose, day, site, buildings);
  }

  /** Marks something on the screen, or nothing. */
  mark(subject: Subject | null): void {
    this.picked = subject && isPlace(subject) ? sizeUp(this.world, subject) : null;
  }

  private placeRing(pose: CameraPose): void {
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
    const metres = roaming ? Math.max(SCALE_NEAREST, world.clearance(pose)) : 10 ** navigator.logDistance;
    const { pixels, text } = scaleBar(pixelsPerRadian(renderer.view) / metres, SCALE_BAR);
    this.scale.style.inlineSize = `${pixels.toFixed(1)}px`;
    setText(this.scaleText, roaming ? `${text}, seen from ${formatLength(metres)}` : `${text} at ${navigator.focus.name}`);
  }

  /** Names whoever supplied what can be seen now. The rest are a click away. */
  private showCredits(pose: CameraPose, day: boolean, site: Site | null, buildings: SourceKey | null): void {
    const { world, renderer } = this;
    const { terrain } = world.earth;
    const ground: SourceKey[] = terrain.visible ? ([...terrain.pictures] as SourceKey[]) : [];
    if (buildings) ground.push(buildings);
    if (site) ground.push(heightSource(site));
    const scale = pixelsPerRadian(renderer.view);
    if (!day && world.galaxyAround(pose.frame) === world.tree.get('galaxy')) {
      for (const { name, planet, frame, radiusMetres } of world.bodies) {
        if (planet && (2 * radiusMetres * scale) / world.metresTo(pose, frame) > MAP_PIXELS) ground.push(planetSource(name));
      }
    }
    const { group, figures } = world.stars;
    // From further away, our whole galaxy is a dot.
    const near = !day && world.metresTo(pose, world.tree.get('galaxy')) < MILKY_WAY_BELOW;
    const sources = creditsInView({
      ground,
      stars: near && group.visible,
      figures: near && group.visible && figures.visible,
      milkyWay: near && world.spiral.points.material.visible,
      galaxies: !day && world.galaxiesShown(pose) > 0.01,
    });
    const names = sources.map(({ name }) => name).join();
    if (names === this.credited) return;
    this.credited = names;
    this.credits.replaceChildren(...sources.flatMap(({ url, credit }, i) => [i > 0 ? ', ' : '', linkTo(url, credit)]));
  }

  private surroundings(pose: CameraPose): keyof typeof NOTES {
    const { tree } = this.navigator;
    const away = this.world.metresTo(pose, tree.get('system'));
    const galaxy = this.world.galaxyAround(pose.frame);
    if (galaxy === tree.get('galaxy')) return away > SPIRAL_FROM ? 'far' : 'near';
    if (this.world.otherGalaxyShown(pose) > 0.5) return 'inGalaxy';
    return away > ALL_FROM ? 'oldest' : away > STREAKS_FROM ? 'streaks' : 'galaxies';
  }

  /** Sits on the ring, to the right of Earth. */
  private placeRingLabel(ring: ScaleRing, label: HTMLElement, pose: CameraPose, height: number): void {
    const opacity = ringOpacity(ring.radiusMetres, height) * 1.6;
    if (opacity < 0.05) {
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

    for (const mark of daylight ? [] : this.world.landmarks()) {
      const at = projectToScreen(tree, pose, view, mark.frame, centre);
      if (!at || !this.worthNaming(mark, pose, at.distanceMetres, scale)) continue;
      const box = boxOf(mark.name, 'object', at);
      if (mark.galaxy && this.overlaps(box)) continue;
      seen.add(mark.name);
      this.put(this.nameLabel(mark.name, 'object'), at, 1);
      this.taken.push(box);
    }
    if (!daylight) {
      this.placeStarNames(pose, seen);
      this.placeGalaxyNames(pose, seen);
    }
    for (const [name, label] of this.names) if (!seen.has(name)) label.hidden = true;
  }

  private overlaps(box: { x: number; y: number; width: number }): boolean {
    return this.taken.some((other) => Math.abs(other.y - box.y) < 17 && box.x < other.x + other.width && other.x < box.x + box.width);
  }

  private nameLabel(name: string, kind: string): HTMLElement {
    let label = this.names.get(name);
    if (!label) this.names.set(name, (label = addLabel(name, kind)));
    label.className = `label ${kind}`;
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
  if (place.kind === 'milky way') return null;
  const { frame, position } = world.focusOnPlace(place).anchor;
  const onGround = place.kind === 'spot' || place.kind === 'ground';
  const radiusMetres =
    place.kind === 'body' ? place.body.radiusMetres
    : place.kind === 'star' ? world.stars.facts(place.star).radiusMetres
    : place.kind === 'galaxy' ? (place.galaxy.diameter / 2) * PARSEC
    : 0;
  return { frame, position, radiusMetres, up: onGround ? position.clone().normalize() : null };
}

/** Roughly the room a name takes up, with the shift that style.css gives it. */
function boxOf(name: string, kind: string, { x, y }: { x: number; y: number }): { x: number; y: number; width: number } {
  const [right, down] = kind === 'object' ? [10, -30] : kind === 'cluster' ? [8, 6] : [8, -20];
  return { x: x + right, y: y + down, width: name.length * 7 + 8 };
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
