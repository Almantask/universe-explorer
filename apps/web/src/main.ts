import { Quaternion, Vector3 } from 'three';
import {
  createCosmos,
  LayeredRenderer,
  MAX_LOG,
  Navigator,
  SUN_IN_GALAXY,
  type CameraPose,
  type Frame,
} from '@universe/engine';
import { Earth, Ephemeris, Stars } from '@universe/layers';
import { Hud } from './hud';
import { attachInput } from './input';
import { buildPlaceholderScene } from './placeholder/scene';
import { PlaceholderWorld } from './placeholder/world';
import { readPlace, readTime } from './place';
import { EARTH_SOURCES, STAR_SOURCE } from './sources';
import './style.css';

const FOV = Math.PI / 3;
/** Where to stop when sent to a place without a distance: near enough to see the building and its street. */
const ARRIVAL_LOG = Math.log10(120);

function start(canvas: HTMLCanvasElement): void {
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  let place = readPlace(location.hash);
  const time = readTime(location.search);
  const ephemeris = new Ephemeris(time);
  const tree = createCosmos(ephemeris.earth());
  const earth = new Earth(EARTH_SOURCES);
  const stars = new Stars(STAR_SOURCE, SUN_IN_GALAXY, pixelRatio);
  const world = new PlaceholderWorld({ tree, earth, stars, ephemeris, pointScale: pixelRatio });
  const renderer = new LayeredRenderer({ canvas, tree, sun: { frame: tree.get('system'), position: new Vector3() } });
  let arrived = false;
  const scene = buildPlaceholderScene({ world, renderer, ephemeris, pointScale: pixelRatio, onChange: () => (arrived = true) });
  stars.onChange = () => (arrived = true);
  void stars.load();

  /** The best description of the starting place so far. It sharpens once the ground and buildings there are loaded. */
  let settled = false;
  const homeFocus = () => {
    const { latitude, longitude } = place.site;
    settled = earth.knows(place.site);
    const spot = earth.spotAt(place.site);
    return world.focusOn(spot, place.title ?? (spot.name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`));
  };
  const navigator = new Navigator({ tree, world, home: { focus: homeFocus(), logDistance: MAX_LOG, yaw: 0.45, pitch: 0.42 } });
  if (place.metres !== null) navigator.jumpTo(Math.log10(place.metres));
  earth.preload(place.site);
  window.addEventListener('hashchange', () => {
    place = readPlace(location.hash);
    navigator.moveHome(homeFocus(), place.metres === null ? ARRIVAL_LOG : Math.log10(place.metres));
    earth.preload(place.site);
  });

  attachInput({
    canvas,
    navigator,
    pick: (x, y) => world.pick(navigator.pose, renderer.view, x, y),
    keys: {
      KeyN: () => (earth.daylight = !earth.daylight),
      KeyC: () => {
        stars.showFigures = !stars.showFigures;
        arrived = true;
      },
    },
  });
  const hud = new Hud({ navigator, renderer, world, rings: scene.rings, time });

  let resized = true;
  let prepared = false;
  earth.onChange = () => {
    arrived = true;
    if (!settled && earth.knows(place.site)) navigator.refineHome(homeFocus());
  };
  new ResizeObserver(() => (resized = true)).observe(canvas);

  const draw = (pose: CameraPose) => {
    scene.update(pose);
    renderer.render(pose);
    scene.flush();
  };

  // Draw only when something changed, so an idle page costs nothing.
  const drawn = { frame: null as Frame | null, position: new Vector3(), orientation: new Quaternion(), mode: '', focus: '' };
  const changed = (pose: CameraPose) => {
    const same =
      drawn.frame === pose.frame &&
      drawn.position.equals(pose.position) &&
      drawn.orientation.equals(pose.orientation) &&
      drawn.mode === navigator.mode &&
      drawn.focus === navigator.focus.name;
    if (same) return false;
    drawn.frame = pose.frame;
    drawn.position.copy(pose.position);
    drawn.orientation.copy(pose.orientation);
    drawn.mode = navigator.mode;
    drawn.focus = navigator.focus.name;
    return true;
  };

  let last = performance.now();
  const tick = (now: number) => {
    const pose = navigator.update(Math.min(0.1, (now - last) / 1000));
    last = now;
    if (resized) renderer.resize(canvas.clientWidth, canvas.clientHeight, pixelRatio, FOV);
    if (changed(pose) || resized || arrived) {
      arrived = false;
      draw(pose);
      hud.update(pose);
      if (!prepared) {
        prepared = true;
        void scene.prepare();
      }
    }
    resized = false;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  if (import.meta.env.MODE !== 'production') {
    window.universe = { tree, world, earth, stars, ephemeris, renderer, navigator, draw, isBusy: () => earth.busy || stars.busy || scene.busy };
  }
}

declare global {
  interface Window {
    /** Absent from production builds: lets the browser tests drive the engine directly. */
    universe?: {
      tree: ReturnType<typeof createCosmos>;
      world: PlaceholderWorld;
      earth: Earth;
      stars: Stars;
      ephemeris: Ephemeris;
      renderer: LayeredRenderer;
      navigator: Navigator;
      draw: (pose: CameraPose) => void;
      /** Whether anything is still loading. */
      isBusy: () => boolean;
    };
  }
}

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
try {
  start(canvas);
} catch (error) {
  console.error(error);
  document.querySelector<HTMLElement>('#failure')!.hidden = false;
}
