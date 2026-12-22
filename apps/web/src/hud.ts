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
import { ringOpacity, type ScaleRing } from './placeholder/rings';
import type { Landmark, PlaceholderWorld } from './placeholder/world';

const HINTS = {
  orbit: 'Drag to turn, scroll to zoom. W A S D to fly off, double-click anything to focus on it.',
  fly: 'Drag to look, W A S D to move, Q and E for down and up, Shift to go faster. H returns to the start.',
  walk: 'Walking. Drag to look, W A S D to move, E to take off. H returns to the start.',
};

/** Names appear while the object itself is smaller than this, in pixels across. */
const LABEL_MAX_SIZE = 24;
/** And only this far from the thing it circles, so names do not pile up. */
const LABEL_MIN_GAP = 36;

/** On-screen readouts, labels and the zoom slider. */
export class Hud {
  private readonly navigator: Navigator;
  private readonly renderer: LayeredRenderer;
  private readonly world: PlaceholderWorld;
  private readonly rings: { ring: ScaleRing; label: HTMLElement }[];
  private readonly names = new Map<string, HTMLElement>();
  private readonly slider = element<HTMLInputElement>('zoom');
  private readonly distance = element('distance');
  private readonly focusName = element('focus-name');
  private readonly place = element('place');
  private readonly hint = element('hint');

  constructor(navigator: Navigator, renderer: LayeredRenderer, world: PlaceholderWorld, rings: ScaleRing[]) {
    this.navigator = navigator;
    this.renderer = renderer;
    this.world = world;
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
    setText(this.hint, HINTS[navigator.mode]);
    // While the slider is being dragged the view is catching up with it, not the reverse.
    if (!slider.matches(':active')) slider.value = String(MAX_LOG - log);
    slider.setAttribute('aria-valuetext', `${text} from ${navigator.focus.name}`);

    const home = this.world.metresTo(pose, navigator.tree.get('ground'));
    for (const { ring, label } of this.rings) this.placeRingLabel(ring, label, pose, home);
    this.placeNames(pose);
  }

  /** Sits on the ring, to the right of the house. */
  private placeRingLabel(ring: ScaleRing, label: HTMLElement, pose: CameraPose, home: number): void {
    const opacity = ringOpacity(ring.radiusMetres, home) * 1.6;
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

  private placeNames(pose: CameraPose): void {
    const { tree } = this.navigator;
    const { view } = this.renderer;
    const scale = pixelsPerRadian(view);
    const centre = new Vector3();
    const seen = new Set<string>();

    for (const mark of this.world.landmarks()) {
      const at = projectToScreen(tree, pose, view, mark.frame, centre);
      if (!at || !this.worthNaming(mark, pose, at.distanceMetres, scale)) continue;
      seen.add(mark.name);
      let label = this.names.get(mark.name);
      if (!label) this.names.set(mark.name, (label = addLabel(mark.name, 'object')));
      this.put(label, at, 1);
    }
    for (const [name, label] of this.names) if (!seen.has(name)) label.hidden = true;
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

  private put(label: HTMLElement, at: { x: number; y: number } | null, opacity: number): void {
    const { width, height } = this.renderer.view;
    const visible = at !== null && at.x > 0 && at.x < width && at.y > 0 && at.y < height;
    label.hidden = !visible;
    if (!visible) return;
    label.style.opacity = String(Math.min(1, opacity));
    label.style.translate = `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px`;
  }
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
