import { Quaternion, Vector3 } from 'three';
import {
  createCosmos,
  houseFocus,
  LayeredRenderer,
  MAX_LOG,
  Navigator,
  type CameraPose,
  type Frame,
} from '@universe/engine';
import { Hud } from './hud';
import { attachInput } from './input';
import { buildPlaceholderScene } from './placeholder/scene';
import { PlaceholderWorld } from './placeholder/world';
import './style.css';

const FOV = Math.PI / 3;
/** Greenwich, until Phase 1 brings a real city. */
const SITE = { latitude: 51.4779, longitude: -0.0015 };

function start(canvas: HTMLCanvasElement): void {
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  const tree = createCosmos(SITE);
  const world = new PlaceholderWorld(tree, pixelRatio);
  const renderer = new LayeredRenderer({ canvas, tree, sun: { frame: tree.get('system'), position: new Vector3() } });
  const scene = buildPlaceholderScene(world, renderer, pixelRatio);
  const navigator = new Navigator({
    tree,
    world,
    home: { focus: houseFocus(tree), logDistance: MAX_LOG, yaw: 0.45, pitch: 0.42 },
  });
  attachInput(canvas, navigator, (x, y) => world.pick(navigator.pose, renderer.view, x, y));
  const hud = new Hud(navigator, renderer, world, scene.rings);

  let resized = true;
  new ResizeObserver(() => (resized = true)).observe(canvas);

  const draw = (pose: CameraPose) => {
    scene.update(pose);
    renderer.render(pose);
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
    if (changed(pose) || resized) {
      draw(pose);
      hud.update(pose);
    }
    resized = false;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  if (import.meta.env.MODE !== 'production') window.universe = { tree, world, renderer, navigator, draw };
}

declare global {
  interface Window {
    /** Absent from production builds: lets the browser tests drive the engine directly. */
    universe?: {
      tree: ReturnType<typeof createCosmos>;
      world: PlaceholderWorld;
      renderer: LayeredRenderer;
      navigator: Navigator;
      draw: (pose: CameraPose) => void;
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
