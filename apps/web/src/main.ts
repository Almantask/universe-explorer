import { Quaternion, Vector3 } from 'three';
import {
  createCosmos,
  LayeredRenderer,
  Navigator,
  SUN_IN_GALAXY,
  type CameraPose,
  type Frame,
} from '@universe/engine';
import { Earth, Ephemeris, Galaxies, Stars } from '@universe/layers';
import { attachCredits } from './creditsWindow';
import { Hud } from './hud';
import { InfoCard } from './infoCard';
import { attachInput } from './input';
import { holdsView } from './link';
import { buildPlaceholderScene } from './placeholder/scene';
import { PlaceholderWorld } from './placeholder/world';
import { readPlace, readTime, type Place } from './place';
import { Catalogue } from './search';
import { attachSearch } from './searchBox';
import { Sharing } from './sharing';
import { CITIES, EARTH_SOURCES, GALAXY_SOURCE, STAR_SOURCE } from './sources';
import type { Subject } from './subjects';
import { goTo, loadDesignations, loadHipparcos, loadTowns, STREET_VIEW, travel } from './travel';
import './style.css';

const FOV = Math.PI / 3;
/** The first view is from 1.3 billion light-years away, where the web that the galaxies form shows best. */
const OPENING_LOG = 25.1;
/** Where to stop when sent to a place without a distance: near enough to see the building and its street. */
const ARRIVAL_LOG = Math.log10(STREET_VIEW);

function start(canvas: HTMLCanvasElement): void {
  const pixelRatio = Math.min(window.devicePixelRatio, 2);
  let place = readPlace(location.hash);
  const time = readTime(location.search);
  const ephemeris = new Ephemeris(time);
  const tree = createCosmos(ephemeris.earth());
  const earth = new Earth(EARTH_SOURCES);
  const stars = new Stars(STAR_SOURCE, SUN_IN_GALAXY, pixelRatio);
  const galaxies = new Galaxies(GALAXY_SOURCE, tree.transformPoint(tree.get('galaxy'), tree.get('universe'), SUN_IN_GALAXY), pixelRatio);
  const world = new PlaceholderWorld({ tree, earth, stars, galaxies, ephemeris, pointScale: pixelRatio });
  const renderer = new LayeredRenderer({ canvas, tree, sun: { frame: tree.get('system'), position: new Vector3() } });
  let arrived = false;
  const scene = buildPlaceholderScene({ world, renderer, ephemeris, pointScale: pixelRatio, onChange: () => (arrived = true) });
  stars.onChange = galaxies.onChange = () => (arrived = true);
  // The first view needs these most.
  const galaxiesLoaded = galaxies.load();
  const starsLoaded = stars.load();

  /** The best description of the starting place so far. It sharpens once the ground and buildings there are loaded. */
  let settled = false;
  const homeFocus = () => {
    const { latitude, longitude } = place.site;
    settled = earth.knows(place.site);
    const spot = earth.spotAt(place.site);
    return world.focusOn(spot, place.title ?? (spot.name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`));
  };
  const navigator = new Navigator({ tree, world, home: { focus: homeFocus(), logDistance: OPENING_LOG, yaw: 0.45, pitch: 0.42 } });
  if (place.metres !== null) navigator.jumpTo(Math.log10(place.metres));
  earth.preload(place.site);
  const sharing = new Sharing({ world, navigator, ready: { stars: starsLoaded, galaxies: galaxiesLoaded } }, time);
  const visit = (next: Place) => {
    sharing.interrupt();
    place = next;
    navigator.moveHome(homeFocus(), place.metres === null ? ARRIVAL_LOG : Math.log10(place.metres));
    earth.preload(place.site);
  };
  if (holdsView(location.hash)) void sharing.open(location.hash, false);
  window.addEventListener('hashchange', () => {
    if (holdsView(location.hash)) void sharing.open(location.hash, true);
    else visit(readPlace(location.hash));
  });

  const catalogue = new Catalogue(world.bodies, CITIES);
  const search = travel({
    navigator,
    world,
    visit: (next) => {
      // Put it in the address, so that the Back button works.
      history.pushState(null, '', typeof next === 'string' ? `#${next}` : `#${next.site.latitude},${next.site.longitude},${next.metres}`);
      visit(typeof next === 'string' ? readPlace(next) : next);
    },
  });
  attachSearch({
    find: (text) => catalogue.search(text),
    prepare: async (more) => {
      const countries = new Intl.DisplayNames('en', { type: 'region' });
      const [towns, designations, codes] = [loadTowns(), loadDesignations(), loadHipparcos()];
      const named = starsLoaded.then(() => catalogue.addNames(stars.names));
      const parts = [
        named,
        galaxiesLoaded.then(() => catalogue.addGalaxies(galaxies.famousRows, galaxies.clusters.map(({ name }) => name))),
        Promise.all([galaxiesLoaded, galaxies.loadMore()]).then(([, rows]) => catalogue.addMoreGalaxies(rows)),
        towns.then((list) => catalogue.addTowns(list, (code) => countries.of(code) ?? code)),
        Promise.all([designations, codes, named]).then(([list, places]) => catalogue.addDesignations(list, places, (code) => stars.fromCode(code))),
      ];
      for (const part of await Promise.allSettled(parts.map((part) => part.then(more)))) {
        if (part.status === 'rejected') console.warn('Part of the search did not load', part.reason);
      }
    },
    choose: (result) => {
      sharing.interrupt();
      return search(result);
    },
    after: canvas,
  });

  const hud = new Hud({ navigator, renderer, world, rings: scene.rings, time });
  const card = new InfoCard({
    world,
    go: (somewhere) => {
      sharing.interrupt();
      goTo(navigator, world, somewhere);
    },
    onChange: () => {
      hud.mark(card.subject);
      arrived = true;
    },
    after: canvas,
  });
  attachCredits();
  const pick = (x: number, y: number) => world.pick(navigator.pose, renderer.view, x, y);
  /** What is at a place on the screen: something to go to, or else what lies behind it. */
  const ask = (x: number, y: number): Subject | null => {
    const focus = pick(x, y);
    if (focus) return world.placeOf(focus);
    const path = scene.pathAt(navigator.pose, x, y);
    return path ? { kind: 'path', name: path } : world.backdrop(navigator.pose, renderer.view, x, y);
  };
  /** Says what the view turns around, or stops saying it. */
  const askAboutFocus = () => {
    const subject = world.placeOf(navigator.focus);
    if (card.subject === subject) card.hide();
    else card.show(subject, true);
  };
  document.querySelector('#focus-name')!.addEventListener('click', askAboutFocus);
  document.querySelector('#zoom')!.addEventListener('input', () => sharing.interrupt());

  attachInput({
    canvas,
    navigator,
    pick,
    ask,
    answer: (subject) => {
      if (subject) card.show(subject);
      else card.hide();
    },
    // An open card keeps up with where the view goes.
    onFocus: () => {
      if (card.subject) card.show(world.placeOf(navigator.focus));
    },
    escape: () => card.hide(),
    onMove: () => sharing.interrupt(),
    keys: {
      KeyI: askAboutFocus,
      KeyL: () => void sharing.copy(),
      KeyN: () => (earth.daylight = !earth.daylight),
      KeyC: () => {
        stars.showFigures = !stars.showFigures;
        arrived = true;
      },
    },
  });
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
      if (arrived) card.refresh();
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
    window.universe = { tree, world, earth, stars, galaxies, ephemeris, renderer, navigator, draw, isBusy: () => earth.busy || stars.busy || galaxies.busy || scene.busy };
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
      galaxies: Galaxies;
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
