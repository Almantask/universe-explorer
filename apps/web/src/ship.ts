import { Euler, Quaternion, Vector3 } from 'three';
import { AU, pixelsPerRadian, projectToScreen, type CameraPose, type LayeredRenderer, type Navigator } from '@universe/engine';
import type { Box, Cockpit } from './cockpit';
import { hazardAt, Hazards, paceAmong, placeOfVisit, type HazardKind, type Hit } from './hazards';
import { length, onLanguage, pace, say, skyName } from './language';
import type { PlaceholderWorld } from './placeholder/world';
import { blipOf, drawRadar, FLATTENED, frameInset, type RadarPicture } from './radar';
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
/** Seconds that the ship shakes after the hardest hit, how far the view swings, in radians, and the dashboard, in pixels. */
const SHAKE_SECONDS = 1.1;
const SWING = 0.045;
const JOLT = 9;
const JOLTS = ['--jolt-right', '--jolt-down'] as const;
/** How long a phone hums then, in milliseconds. */
const HUM = 160;
/** Seconds between two readings of the speed. */
const SPEED_SECONDS = 0.2;
const OBSTACLE = '#ff6b57';
const ALIENS = '#7dffa8';
const HITS: Record<HazardKind, string> = {
  meteor: 'A meteor hit the ship.',
  asteroid: 'An asteroid hit the ship.',
  ice: 'A block of ice hit the ship.',
  satellite: 'Space junk hit the ship.',
  comet: 'A comet hit the ship.',
};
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
  /** What the search box calls it, which is the name that somebody chose there, if they did. */
  destination: () => string;
}

export interface Ship {
  /** Gets in, or out again. */
  toggle: () => void;
  /** Goes to the end of the course at once, or stops on the way there. */
  leap: () => void;
  /** Call for every picture, with the seconds since the last one. Returns how to look at it all, which is not quite as given while the ship shakes. */
  update: (seconds: number, pose: CameraPose) => CameraPose;
  readonly hazards: Hazards;
}

/**
 * A spaceship to fly in: a stick, a lever for speed, a radar that shows where to go, and a button to go there faster
 * than light. The controls are part of the page. A cockpit in 3D is drawn around them once it has loaded.
 */
export function attachShip({ navigator, world, renderer, onMove, plot, goal, destination }: ShipOptions): Ship {
  const get = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;
  const [body, canvas, radar, waypoint, helm, throttle, status] = [document.body, get<HTMLCanvasElement>('cockpit'), get<HTMLCanvasElement>('radar'), get('waypoint'), get('helm'), get('throttle'), get('course')];
  const speed = get<HTMLInputElement>('speed');
  const search = get<HTMLInputElement>('search-box');
  const controls = navigator.helm;
  let cockpit: Cockpit | null = null;
  let loading = false;
  /** Whether the ship has to be built again, because the page looks different. */
  let moved = true;
  /** Seconds since the speed was last shown. */
  let sinceSpeed = Infinity;
  let shown = { aboard: false, leaping: false };
  /** What the ship was last told to go to. */
  let heading: unknown = null;
  let radarShown = '';
  const hazards = new Hazards();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** The way the camera faced for the last picture, along the root frame's axes, or null right after boarding. */
  let faced: Quaternion | null = null;
  /** From 1 to 0 while the ship shakes, and how long it has been doing that. */
  let shaking = 0;
  let shaken = 0;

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

  /** The search box says where the ship is going, unless somebody is typing in it. */
  const showDestination = () => {
    if (navigator.piloting && document.activeElement !== search) search.value = destination();
  };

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
  onLanguage(() => {
    moved = true;
    if (search.value) showDestination();
  });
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
    // Measured at rest, even if the ship is shaking just now.
    for (const name of JOLTS) body.style.removeProperty(name);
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
      screens: ['readout', 'route'].flatMap((name) => boxOf(get(name)) ?? []),
      keys: all('.key'),
    });
    body.classList.add('modelled');
  };

  /** Where something is along the camera's axes, in metres. */
  const towards = (pose: CameraPose, { frame, position }: { frame: CameraPose['frame']; position: Vector3 }) =>
    world.tree.transformPoint(frame, pose.frame, position).sub(pose.position).applyQuaternion(pose.orientation.clone().conjugate()).multiplyScalar(pose.frame.metresPerUnit);
  const middle = new Vector3();

  /** Moves on what comes past the ship. Returns what has just hit it, if anything. */
  const pass = (seconds: number, pose: CameraPose): Hit | null => {
    const facing = world.tree.rotation(pose.frame, world.tree.root).multiply(pose.orientation);
    const turn = faced ? facing.clone().conjugate().multiply(faced).normalize() : new Quaternion();
    faced = facing;
    const { leapNow } = navigator;
    // Nothing is in the way of a leap. What was there is gone once the stars streak past.
    if (leapNow && leapNow.rush > 0.9) hazards.clear();
    // Without a cockpit there would be nothing to see of it, and nothing comes before it can be shown.
    const there = leapNow || !cockpit ? null : hazardAt(world, pose);
    const ready = cockpit?.prepare(there === 'clear' ? null : there) ?? false;
    hazards.welcome = cockpit?.expecting ?? false;
    const { hit, visited } = hazards.update(seconds, ready || there === 'clear' ? there : null, cockpit ? paceAmong(navigator.pace) : new Vector3(), turn);
    if (visited) setText(status, say('Aliens are passing by.'));
    if (!hit) return null;
    setText(status, say(HITS[hit.kind]));
    if (!calm.matches) {
      [shaking, shaken] = [Math.max(shaking, hit.force), 0];
      // Only allowed once somebody has touched the page.
      if (window.navigator.userActivation?.hasBeenActive) window.navigator.vibrate?.(HUM * hit.force);
    }
    return hit;
  };

  /** Shakes the dashboard, and returns the pose shaken the same way. */
  const shake = (seconds: number, pose: CameraPose): CameraPose => {
    if (shaking === 0) return pose;
    shaken += seconds;
    shaking = Math.max(0, shaking - seconds / SHAKE_SECONDS);
    const strength = shaking * shaking;
    // Waves that do not repeat together, so that it feels rough.
    const [right, up, roll] = [47, 59, 41].map((speed, i) => strength * (0.65 * Math.sin(speed * shaken + 2 * i + 1) + 0.35 * Math.sin(1.7 * speed * shaken + i))) as [number, number, number];
    JOLTS.forEach((name, i) => {
      if (shaking > 0) body.style.setProperty(name, `${(JOLT * [right, -up][i]!).toFixed(1)}px`);
      else body.style.removeProperty(name);
    });
    const orientation = pose.orientation.clone().multiply(new Quaternion().setFromEuler(new Euler(SWING * 0.6 * up, SWING * 0.6 * right, SWING * roll)));
    return { ...pose, orientation };
  };

  /** The planet or moon that takes up most of the sky, which throws light back on what is near. */
  const largest = (pose: CameraPose) => {
    let found: { name: string; way: Vector3; size: number; colour: number } | null = null;
    const star = world.lightOf(pose.frame);
    for (const { name, frame, radiusMetres, color } of world.bodiesNear(pose.frame)) {
      if (frame === star) continue;
      const at = towards(pose, { frame, position: middle });
      const size = Math.min(1, radiusMetres / at.length());
      if (size > (found?.size ?? 0.01)) found = { name, way: at.normalize(), size, colour: color };
    }
    return found;
  };

  const showRadar = (pose: CameraPose) => {
    const course = blipOf(towards(pose, navigator.focus.anchor));
    const others: RadarPicture['others'] = [];
    for (const { frame, radiusMetres } of world.landmarks()) {
      const at = towards(pose, { frame, position: middle });
      const metres = at.length();
      if (metres > radiusMetres * RADAR_REACH || metres < radiusMetres) continue;
      const color = world.bodies.find((body) => body.frame === frame)?.color ?? 0x9fb8d0;
      others.push({ ...blipOf(at), color: `#${color.toString(16).padStart(6, '0')}` });
    }
    for (const { position } of hazards.inTheWay(paceAmong(navigator.pace))) others.push({ ...blipOf(position), color: OBSTACLE, size: 3 });
    if (hazards.visit) {
      const { x, y } = placeOfVisit(hazards.visit);
      others.push({ ...blipOf(new Vector3(0.4 * x, 0.4 * y, -1)), color: ALIENS, size: 3.5 });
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

  /** Now and then, because nobody can read a number that changes all the time. */
  const showSpeed = (seconds: number) => {
    sinceSpeed += seconds;
    if (sinceSpeed < SPEED_SECONDS) return;
    sinceSpeed = 0;
    setText(get(navigator.leapNow ? 'route-pace' : 'pace-now'), pace(navigator.speed));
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
      // All of that is only for those aboard. Outside, everything is as it really is, at once.
      hazards.clear();
      cockpit?.mend();
      faced = null;
      shaking = 0;
      for (const name of JOLTS) body.style.removeProperty(name);
      if (now.aboard) void load();
      else [status.textContent, search.value, waypoint.hidden] = ['', '', true];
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
    if (now.aboard !== shown.aboard || now.leaping !== shown.leaping) sinceSpeed = Infinity;
    shown = now;
    if (now.aboard && heading !== navigator.focus) {
      heading = navigator.focus;
      setText(status, say('Course: {0}', goal()));
      showDestination();
    }
  };

  const update = (seconds: number, steady: CameraPose): CameraPose => {
    follow();
    if (!navigator.piloting) return steady;
    const hit = pass(seconds, steady);
    const pose = shake(seconds, steady);
    // A leap also puts the lever back.
    if (speed.valueAsNumber !== controls.speed) speed.valueAsNumber = controls.speed;
    throttle.style.setProperty('--speed', String(controls.speed));
    showRadar(pose);
    showWaypoint(pose);
    showRoute();
    showSpeed(seconds);
    if (!cockpit) return pose;
    if (moved) {
      moved = false;
      build();
    }
    const light = towards(pose, { frame: world.lightOf(pose.frame), position: middle });
    const sun = light.length() < SUNLIT ? light.normalize() : null;
    const { share = 0, rush = 0 } = navigator.leapNow ?? {};
    const planet = largest(pose);
    const outside = { things: hazards.things, visit: hazards.visit, sun, planet, fovY: renderer.view.fovY };
    cockpit.update({ ...controls, rush, share, sun, seconds, outside, passing: hazards.moving, hit });
    return pose;
  };
  // The disc is as wide as the page makes it, and as high as it looks from the seat.
  radar.style.aspectRatio = `1 / ${FLATTENED}`;
  return { toggle, leap, update, hazards };
}

function setText(target: HTMLElement, text: string): void {
  if (target.textContent !== text) target.textContent = text;
}
