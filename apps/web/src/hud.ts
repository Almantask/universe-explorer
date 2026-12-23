import { Vector3 } from 'three';
import {
  formatLength,
  MAX_LOG,
  pixelsPerRadian,
  projectToScreen,
  rebase,
  type CameraPose,
  type LayeredRenderer,
  type Navigator,
} from '@universe/engine';
import type { StarNames } from '@universe/layers';
import { ringOpacity, type ScaleRing } from './placeholder/rings';
import type { Landmark, PlaceholderWorld } from './placeholder/world';

const HINTS = {
  orbit: 'Drag to turn, scroll to zoom. W A S D to fly off, double-click anything to focus on it.',
  fly: 'Drag to look, W A S D to move, Q and E for down and up, Shift to go faster, H to return.',
  walk: 'Walking. Drag to look, W A S D to move, E to take off, H to return.',
};

/** What is real in the current view, and what is not. */
const NOTES = {
  day: 'Windows and wall colours are drawn in.',
  night: 'The real sky, without the light bending in the air near the horizon.',
  near: 'Planets and stars are real.',
  far: 'The stars around the Sun are real. The spiral shape and all other galaxies are placeholders.',
};
/** Metres from the Sun beyond which the picture of the Milky Way shows. */
const SPIRAL_FROM = 2e19;

/** Names appear while the object itself is smaller than this, in pixels across. */
const LABEL_MAX_SIZE = 24;
/** And only this far from the thing it circles, so names do not pile up. */
const LABEL_MIN_GAP = 36;
/** Metres above the ground on Earth. */
const DAYLIGHT_BELOW = 50_000;
/** At most this many stars are named at once, and only ones at least this bright. */
const STAR_NAMES = 16;
const STAR_NAME_MAGNITUDE = 1.7;
/** How far away to put the names of constellations, in parsecs. */
const FIGURE_DISTANCE = 1000;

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
  /** Names of constellations, and where to show them, in parsecs from the Sun. */
  private figures: { name: string; middle: Vector3 }[] = [];
  private readonly slider = element<HTMLInputElement>('zoom');
  private readonly distance = element('distance');
  private readonly focusName = element('focus-name');
  private readonly place = element('place');
  private readonly hint = element('hint');
  private readonly note = element('note');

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
    this.distance.textContent = text;
    this.focusName.textContent = navigator.focus.name;
    this.place.textContent = pose.frame.name;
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
    const far = this.world.metresTo(pose, navigator.tree.get('system')) > SPIRAL_FROM;
    setText(this.note, day ? NOTES.day : low ? NOTES.night : far ? NOTES.far : NOTES.near);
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

    for (const mark of daylight ? [] : this.world.landmarks()) {
      const at = projectToScreen(tree, pose, view, mark.frame, centre);
      if (!at || !this.worthNaming(mark, pose, at.distanceMetres, scale)) continue;
      seen.add(mark.name);
      this.put(this.nameLabel(mark.name, 'object'), at, 1);
    }
    if (!daylight) this.placeStarNames(pose, seen);
    for (const [name, label] of this.names) if (!seen.has(name)) label.hidden = true;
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
    if (this.figures.length === 0) this.figures = middles(stars.names);
    for (const { name, middle } of this.figures) show(name, 'figure', middle.clone().add(figures.position), figures.material.opacity * 3);
  }

  private worthNaming(mark: Landmark, pose: CameraPose, metres: number, scale: number): boolean {
    if ((2 * mark.radiusMetres * scale) / metres > LABEL_MAX_SIZE) return false;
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

/** The middle of each constellation as seen from the Sun, in parsecs from it. */
function middles({ stars, figures }: StarNames): { name: string; middle: Vector3 }[] {
  return Object.entries(figures).map(([name, lines]) => {
    const middle = new Vector3();
    for (const star of new Set(lines.flat())) {
      const [, , x, y, z] = stars[star]!;
      middle.add(new Vector3(x, y, z).normalize());
    }
    return { name, middle: middle.setLength(FIGURE_DISTANCE) };
  });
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
