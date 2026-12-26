import { Vector3 } from 'three';
import { AU, pixelsPerRadian, projectToScreen, type CameraPose, type LayeredRenderer, type Navigator } from '@universe/engine';
import type { Box, Cockpit } from './cockpit';
import { length, onLanguage, say, skyName } from './language';
import type { PlaceholderWorld } from './placeholder/world';
import { blipOf, drawRadar, FLATTENED, frameInset, type Blip } from './radar';
import { attachStick, nameSearch } from './touch';

/** How far the stick has to be pushed to turn as fast as it goes, in pixels. */
const THROW = 34;
/** The Sun shines in from no further away than this, in metres. */
const SUNLIT = 200 * AU;
/** The mark on the window is this wide, in pixels, and is left out once what it marks is clearly larger. */
const MARK = 46;
const MARK_UNTIL = 1.5 * MARK;
/** How far from the edge of the window it stays, for what is out of view. */
const MARGIN = 34;
/** What else is on the radar has to be no further away than this many times its own radius. */
const RADAR_REACH = 1e10;

export interface ShipOptions {
  navigator: Navigator;
  world: PlaceholderWorld;
  renderer: LayeredRenderer;
  /** Called whenever somebody takes the controls. */
  onMove: () => void;
  /** Finds the best way to get to what the view turned around before, as a first course. */
  plot: () => void;
  /** What the page calls the place where the course leads. */
  goal: () => string;
}

export interface Ship {
  /** Gets in, or out again. */
  toggle: () => void;
  /** Goes to the end of the course at once, or stops on the way there. */
  leap: () => void;
  /** Call for every picture, with the seconds since the last one. */
  update: (seconds: number, pose: CameraPose) => void;
}

/**
 * A spaceship to fly in: a stick, a lever for speed, a radar that shows where to go, and a button to go there faster
 * than light. The controls are part of the page. A cockpit in 3D is drawn around them once it has loaded.
 */
export function attachShip({ navigator, world, renderer, onMove, plot, goal }: ShipOptions): Ship {
  const get = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const [body, canvas, radar, waypoint, helm, throttle, status] = [document.body, get<HTMLCanvasElement>('cockpit'), get<HTMLCanvasElement>('radar'), get('waypoint'), get('helm'), get('throttle'), get('course')];
  const speed = get<HTMLInputElement>('speed');
  const controls = navigator.helm;
  let cockpit: Cockpit | null = null;
  let loading = false;
  /** Whether the ship has to be built again, because the page looks different. */
  let moved = true;
  let shown = { aboard: false, leaping: false };
  /** What the ship was last told to go to. */
  let heading: unknown = null;
  let radarShown = '';

  attachStick(helm, THROW, (right, down) => {
    if (navigator.leapNow) return;
    if (right || down) onMove();
    [controls.right, controls.up] = [right, -down];
    helm.style.setProperty('--right', String(right));
    helm.style.setProperty('--down', String(down));
  });

  // Dragged anywhere along its length, which not every browser allows for sliders of its own. Keys still work on the real one.
  const slide = ({ clientY }: PointerEvent) => {
    const { top, height } = throttle.getBoundingClientRect();
    const [first, last] = [top + 14, top + height - 34];
    speed.valueAsNumber = 1 - (clientY - first) / (last - first);
    speed.dispatchEvent(new Event('input'));
  };
  throttle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    throttle.setPointerCapture(event.pointerId);
    speed.focus({ preventScroll: true });
    slide(event);
  });
  throttle.addEventListener('pointermove', (event) => {
    if (throttle.hasPointerCapture(event.pointerId)) slide(event);
  });
  speed.addEventListener('input', () => {
    if (navigator.leapNow) return;
    onMove();
    controls.speed = speed.valueAsNumber;
  });

  const toggle = () => {
    onMove();
    if (navigator.piloting) return navigator.disembark();
    navigator.board();
    plot();
  };
  const leap = () => {
    if (!navigator.piloting) return;
    onMove();
    if (navigator.leapNow) navigator.roam();
    else navigator.leap();
  };
  get('ship').addEventListener('click', toggle);
  get('leap').addEventListener('click', leap);
  onLanguage(() => (moved = true));
  // The page itself also changes when the bars of a phone's browser come and go.
  const resized = new ResizeObserver(() => (moved = true));
  for (const part of [get('panel'), canvas]) resized.observe(part);

  /** Only whoever gets in has to download the cockpit. The controls work without it too. */
  const load = async () => {
    if (loading) return;
    loading = true;
    try {
      const made = new (await import('./cockpit')).Cockpit(canvas);
      cockpit = made;
      moved = true;
    } catch (error) {
      console.warn('The cockpit could not be drawn', error);
    }
  };

  const boxOf = (part: HTMLElement): Box | null => {
    const { x, y, width, height } = part.getBoundingClientRect();
    return width > 0 && height > 0 ? { x, y, width, height } : null;
  };
  const build = () => {
    const window = boxOf(renderer.gl.domElement)!;
    const all = (kind: string) =>
      [...get('panel').querySelectorAll<HTMLElement>(kind)].flatMap((part) => {
        const box = boxOf(part);
        return box ? [{ box, main: part.id === 'leap' }] : [];
      });
    cockpit!.build({
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      canopy: window.y,
      dash: boxOf(get('panel'))!.height,
      helm: boxOf(helm),
      speed: boxOf(throttle),
      radar: boxOf(radar),
      plates: all('.plate').map(({ box }) => box),
      keys: all('.key'),
    });
    body.classList.add('modelled');
  };

  /** Where something is along the camera's axes, in metres. */
  const towards = (pose: CameraPose, { frame, position }: { frame: CameraPose['frame']; position: Vector3 }) =>
    world.tree.transformPoint(frame, pose.frame, position).sub(pose.position).applyQuaternion(pose.orientation.clone().conjugate()).multiplyScalar(pose.frame.metresPerUnit);
  const middle = new Vector3();

  const showRadar = (pose: CameraPose) => {
    const course = blipOf(towards(pose, navigator.focus.anchor));
    const others: (Blip & { color: string })[] = [];
    for (const { frame, radiusMetres } of world.landmarks()) {
      const at = towards(pose, { frame, position: middle });
      const metres = at.length();
      if (metres > radiusMetres * RADAR_REACH || metres < radiusMetres) continue;
      const color = world.bodies.find((body) => body.frame === frame)?.color ?? 0x9fb8d0;
      others.push({ ...blipOf(at), color: `#${color.toString(16).padStart(6, '0')}` });
    }
    const key = [course, ...others].map(({ x, y }) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ') + radar.clientWidth;
    if (key === radarShown) return;
    radarShown = key;
    drawRadar(radar, { course, others });
  };

  /** Puts a mark round where to go, or at the edge of the window on the side where it is. */
  const showWaypoint = (pose: CameraPose) => {
    const { focus } = navigator;
    const { view } = renderer;
    const { x: right, y: up } = towards(pose, focus.anchor);
    const at = projectToScreen(world.tree, pose, view, focus.anchor.frame, focus.anchor.position);
    const [halfWidth, halfHeight] = [view.width / 2, view.height / 2];
    const frameAt = (y: number) => frameInset(view.width, y / view.height);
    const inside = at !== null && Math.abs(at.x - halfWidth) < halfWidth - frameAt(at.y) - MARGIN / 2 && Math.abs(at.y - halfHeight) < halfHeight - MARGIN / 2;
    waypoint.classList.toggle('aside', !inside);
    waypoint.hidden = navigator.leapNow !== null || (inside && (2 * 10 ** focus.minLog * pixelsPerRadian(view)) / at.distanceMetres > MARK_UNTIL);
    if (waypoint.hidden) return;
    let place = at;
    if (!inside) {
      const share = 1 / Math.max(Math.abs(right) / (halfWidth - MARGIN), Math.abs(up) / (halfHeight - MARGIN), 1e-300);
      const y = halfHeight - up * share;
      // In front of the frame, which would hide it.
      const reach = halfWidth - frameAt(y) - MARGIN;
      place = { x: halfWidth + Math.min(reach, Math.max(-reach, right * share)), y, distanceMetres: 0 };
    }
    waypoint.style.translate = `${(place!.x - MARK / 2).toFixed(1)}px ${(place!.y - MARK / 2).toFixed(1)}px`;
    waypoint.style.setProperty('--turn', `${Math.atan2(right, up).toFixed(3)}rad`);
  };

  const showRoute = () => {
    const { leapNow } = navigator;
    if (!leapNow) return;
    setText(get('route-left'), say('{0} s left', Math.ceil(leapNow.secondsLeft)));
    setText(get('route-distance'), length(10 ** navigator.logDistance));
    get('route').style.setProperty('--share', leapNow.share.toFixed(3));
  };

  /** Also when a link, or the way back to the start, has ended the flight. */
  const follow = () => {
    const now = { aboard: navigator.piloting, leaping: navigator.leapNow !== null };
    if (now.aboard !== shown.aboard) {
      body.classList.toggle('ship', now.aboard);
      nameSearch();
      canvas.hidden = !now.aboard;
      moved = true;
      heading = navigator.focus;
      if (now.aboard) void load();
      else [status.textContent, waypoint.hidden] = ['', true];
    }
    if (now.leaping !== shown.leaping) {
      body.classList.toggle('leaping', now.leaping);
      moved = true;
      if (now.leaping) {
        const [from, to] = [skyName(world.beside(navigator.pose.frame).name), goal()];
        setText(get('route-to'), say('To {0}', to));
        setText(get('route-from'), from === to ? '' : from);
        setText(get('route-end'), to);
      } else if (now.aboard) setText(status, say('You have stopped.'));
    }
    shown = now;
    if (now.aboard && heading !== navigator.focus) {
      heading = navigator.focus;
      setText(status, say('Course: {0}', goal()));
    }
  };

  const update = (seconds: number, pose: CameraPose) => {
    follow();
    if (!navigator.piloting) return;
    // A leap also puts the lever back.
    if (speed.valueAsNumber !== controls.speed) speed.valueAsNumber = controls.speed;
    throttle.style.setProperty('--speed', String(controls.speed));
    showRadar(pose);
    showWaypoint(pose);
    showRoute();
    if (!cockpit) return;
    if (moved) {
      moved = false;
      build();
    }
    const sun = towards(pose, { frame: world.lightOf(pose.frame), position: middle });
    const { share = 0, rush = 0 } = navigator.leapNow ?? {};
    cockpit.update({ ...controls, rush, share, sun: sun.length() < SUNLIT ? sun.normalize() : null, seconds });
  };
  // The disc is as wide as the page makes it, and as high as it looks from the seat.
  radar.style.aspectRatio = `1 / ${FLATTENED}`;
  return { toggle, leap, update };
}

function setText(target: HTMLElement, text: string): void {
  if (target.textContent !== text) target.textContent = text;
}
