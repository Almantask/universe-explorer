import { Quaternion, Vector3 } from 'three';
import {
  createCosmos,
  LayeredRenderer,
  Navigator,
  SUN_IN_GALAXY,
  surfaceNormal,
  type CameraPose,
  type Focus,
  type Frame,
} from '@universe/engine';
import { Earth, EarthPast, Ephemeris, Exoplanets, Galaxies, Relief, RequestQueue, Stars, type CosmicWeb } from '@universe/layers';
import { Clock } from './clock';
import { attachCredits } from './creditsWindow';
import { FactPanel } from './factPanel';
import { attachGoogle } from './google';
import { spotOf } from './closeUps';
import { Director } from './director';
import { History } from './history';
import { HistoryPanel } from './historyPanel';
import type { Of, Stage } from './shots';
import { STORY_FRAMES, type StoryName } from './stories';
import { Hud } from './hud';
import { InfoCard } from './infoCard';
import { attachInput } from './input';
import { language, onLanguage } from './language';
import { attachLanguage } from './languageSwitch';
import { holdsView } from './link';
import { Garden } from './garden';
import { buildGardenScene, type GardenScene } from './placeholder/gardenScene';
import { buildPlaceholderScene } from './placeholder/scene';
import { MotionPanel } from './motionPanel';
import type { Movement } from './movements';
import { PlaceholderWorld } from './placeholder/world';
import { MICROSCOPE, readAge, readPlace, readTime, writeAge, type Place } from './place';
import { Catalogue } from './search';
import { attachSearch } from './searchBox';
import { TimePanel } from './timePanel';
import { Sharing } from './sharing';
import { SpaceMotion } from './spaceMotion';
import { attachShip, type Ship } from './ship';
import { CITIES, EARTH_SOURCES, GALAXY_SOURCE, readExoplanets, RELIEF_SOURCES, STAR_SOURCE } from './sources';
import type { Place as Somewhere, Subject } from './subjects';
import { Pace } from './pace';
import { attachTouch, isPhone } from './touch';
import { goTo, loadDesignations, loadHipparcos, loadPlanetPlaces, loadTowns, STREET_VIEW, travel } from './travel';
import './style.css';

/** Log10 of the metres from which quarks have names. */
const NAMES_DRIFT_BELOW = -14;
const FOV = Math.PI / 3;
/** The first view is from 1.3 billion light-years away, where the web that the galaxies form shows best. */
const OPENING_LOG = 25.1;
/** A history of our galaxy or of the Solar System comes up once the view is this near to where it is seen from, in powers of ten. */
const STORY_ARRIVES = 0.3;
/** How far from the middle of the ancient Earth the view stays, in radii of it. */
const LOWEST = 1.12;
/** Where to stop when sent to a place without a distance: near enough to see the building and its street. */
const ARRIVAL_LOG = Math.log10(STREET_VIEW);
/** Where to look for something to turn around after flying, as shares of the screen from its middle. Below it first, because there the ground is. */
const AHEAD = [[0, 0], [0, 0.1], [0, 0.2], [0, 0.3], [0, -0.1], [-0.15, 0], [0.15, 0], [0, 0.4]] as const;

function start(canvas: HTMLCanvasElement): void {
  attachLanguage();
  // Four samples a pixel make up for some of the sharpness that phones do without.
  const pixelRatio = Math.min(window.devicePixelRatio, isPhone() ? 1.5 : 2);
  let place = readPlace(location.hash);
  const chosen = readTime(location.search);
  const clock = new Clock(chosen ?? new Date(), chosen !== null);
  const ephemeris = new Ephemeris(clock.date);
  const tree = createCosmos(ephemeris.earth());
  const earth = new Earth(EARTH_SOURCES);
  const stars = new Stars(STAR_SOURCE, SUN_IN_GALAXY, pixelRatio);
  if (isPhone()) stars.goEasy();
  const galaxies = new Galaxies(GALAXY_SOURCE, tree.transformPoint(tree.get('galaxy'), tree.get('universe'), SUN_IN_GALAXY), pixelRatio);
  const queue = new RequestQueue();
  const reliefs = Object.fromEntries(Object.entries(RELIEF_SOURCES).map(([name, source]) => [name, new Relief({ name, source, queue })]));
  const exoplanets = new Exoplanets(readExoplanets);
  const world = new PlaceholderWorld({ tree, earth, stars, galaxies, ephemeris, reliefs, exoplanets, pointScale: pixelRatio });
  const renderer = new LayeredRenderer({ canvas, tree, sun: (frame) => ({ frame: world.lightOf(frame), position: new Vector3() }) });
  let arrived = false;
  /** Not `history`, which is what browsers call the pages from before. */
  const past = new History();
  const scene = buildPlaceholderScene({ world, renderer, ephemeris, queue, pointScale: pixelRatio, history: past, sparing: isPhone(), onChange: () => (arrived = true) });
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
  const garden = (world.garden = new Garden(tree, earth));
  if (place.microscope) garden.open();
  const gardenScene = buildGardenScene(garden, renderer, earth.lighting);
  const navigator = new Navigator({ tree, world, home: { focus: homeFocus(), logDistance: OPENING_LOG, yaw: 0.45, pitch: 0.42 } });
  garden.shift = (move) => navigator.stayIn(tree.get('planet'), move);
  if (place.metres !== null) navigator.jumpTo(Math.log10(place.metres));
  earth.preload(place.site);
  const sharing = new Sharing({ world, navigator, ready: { stars: starsLoaded, galaxies: galaxiesLoaded } }, () => `time=${clock.date.toISOString()}${past.open ? `&${writeAge({ story: past.story.name, age: past.age, growing: past.growing })}` : ''}`);
  const visit = (next: Place) => {
    sharing.interrupt();
    stopHistory();
    place = next;
    if (place.microscope) garden.open();
    navigator.moveHome(homeFocus(), place.metres === null ? ARRIVAL_LOG : Math.log10(place.metres));
    earth.preload(place.site);
  };
  const asked = holdsView(location.hash) ? sharing.open(location.hash, false) : Promise.resolve(true);
  window.addEventListener('hashchange', () => {
    stopHistory();
    if (holdsView(location.hash)) void sharing.open(location.hash, true);
    else visit(readPlace(location.hash));
  });

  let catalogue = new Catalogue(world.bodies, CITIES);
  /** All that it has been told so far, to tell it again in another language. */
  const told: ((catalogue: Catalogue) => void)[] = [];
  const tell = (part: (catalogue: Catalogue) => void) => {
    told.push(part);
    part(catalogue);
  };
  onLanguage(() => {
    catalogue = new Catalogue(world.bodies, CITIES);
    for (const part of told) part(catalogue);
    arrived = true;
  });
  const lead = (next: Place | string) => {
    // Put it in the address, so that the Back button works.
    history.pushState(null, '', typeof next === 'string' ? `#${next}` : `#${next.site.latitude},${next.site.longitude},${next.metres}`);
    visit(typeof next === 'string' ? readPlace(next) : next);
  };
  const search = travel({ navigator, world, visit: lead });
  /** What the search called the place that it led to last. */
  let searched: { focus: Focus; name: string } | null = null;
  onLanguage(() => (searched = null));
  attachSearch({
    find: (text) => catalogue.search(text),
    prepare: async (more) => {
      const [towns, designations, codes] = [loadTowns(), loadDesignations(), loadHipparcos()];
      const named = starsLoaded.then(() => tell((to) => to.addNames(stars.names)));
      const parts = [
        named,
        galaxiesLoaded.then(() => tell((to) => to.addGalaxies(galaxies.famousRows, galaxies.clusters.map(({ name }) => name)))),
        Promise.all([galaxiesLoaded, galaxies.loadMore()]).then(([, rows]) => tell((to) => to.addMoreGalaxies(rows))),
        towns.then((list) =>
          tell((to) => {
            const countries = new Intl.DisplayNames(language(), { type: 'region' });
            to.addTowns(list, (code) => countries.of(code) ?? code);
          }),
        ),
        loadPlanetPlaces().then((list) => tell((to) => to.addPlanetPlaces(list))),
        exoplanets.load().then(() => tell((to) => to.addExoplanets(exoplanets.systems))),
        Promise.all([designations, codes, named]).then(([list, places]) => tell((to) => to.addDesignations(list, places, (code) => stars.fromCode(code)))),
      ];
      for (const part of await Promise.allSettled(parts.map((part) => part.then(more)))) {
        if (part.status === 'rejected') console.warn('Part of the search did not load', part.reason);
      }
    },
    choose: (result) => {
      sharing.interrupt();
      stopHistory();
      return search(result);
    },
    // A ship is still on its way there, so the box goes on saying where to.
    keep: ({ name }) => {
      if (!navigator.piloting) return '';
      searched = { focus: navigator.focus, name };
      return name;
    },
    after: canvas,
  });

  // The homestead stands on our own ground.
  earth.keepsOwn = (position) => garden.covers(position);
  const google = attachGoogle(earth);
  const hud = new Hud({ navigator, renderer, world, history: past, pastNames: () => scene.pastNames(), rings: [...scene.rings, ...gardenScene.rings], makers: () => google.credits });
  const time = new TimePanel(clock, earth);
  const card = new InfoCard({
    world,
    go: (somewhere) => {
      sharing.interrupt();
      stopHistory();
      goTo(navigator, world, somewhere);
      // Out of the way of the window, to see where that is.
      if (navigator.piloting) card.hide();
    },
    onChange: () => {
      hud.mark(card.subject);
      arrived = true;
    },
    after: canvas,
  });
  attachCredits();
  /** Whether the past is shown, where nothing has a name yet and galaxies are not where they are today. */
  const longAgo = () => past.shown > 0 && past.share < 1;
  const pick = (x: number, y: number) => (longAgo() ? null : world.pick(navigator.pose, renderer.view, x, y));
  /** What to tell about after a click: whatever is there or nearest to it, but only one thing in particular. */
  const ask = (x: number, y: number): Subject | null => {
    if (longAgo()) return null;
    const path = pick(x, y) ? null : scene.pathAt(navigator.pose, x, y);
    return path ?? world.closest(navigator.pose, renderer.view, x, y);
  };
  /** Says what the view turns around, or stops saying it. */
  const askAboutFocus = () => {
    const subject = world.seenFrom(navigator.focus, navigator.logDistance);
    if (card.subject === subject) card.hide();
    else card.show(subject, true);
  };
  document.querySelector('#focus-name')!.addEventListener('click', askAboutFocus);
  document.querySelector('#zoom')!.addEventListener('input', () => takeView());

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** Where things of a history are. Half of it only depends on which one it is. */
  const stageFor = (name: StoryName): Stage => {
    const frame = tree.get(STORY_FRAMES[name]);
    const ground = name === 'earth' ? EarthPast.RADIUS : 0;
    // Among galaxies, the plane of our own is what is level, as it is everywhere else on the page.
    const level = name === 'universe' ? tree.rotation(tree.get('galaxy'), frame) : new Quaternion();
    const middle = () => (name === 'universe' ? world.sunInUniverse() : new Vector3());
    const where = (of: Of) => {
      if (typeof of !== 'string') {
        const up = surfaceNormal({ latitude: of[0], longitude: of[1] });
        return { at: up.clone().multiplyScalar(ground), up };
      }
      if (of === 'middle') return { at: middle(), up: null };
      if (spotOf(of)) return scene.closeUps.where(of);
      const at = scene.whereInPast(of);
      return at && { at, up: ground > 0 && Math.abs(at.length() / ground - 1) < 1e-6 ? at.clone().normalize() : null };
    };
    return { where, level, metresPerUnit: frame.metresPerUnit, keep: ground * LOWEST, ground, aspect: canvas.clientWidth / Math.max(1, canvas.clientHeight), under: () => (name === 'earth' ? scene.closeUps.under() : null) };
  };
  const director = new Director({
    history: past,
    navigator,
    tree,
    stageFor,
    focusFor: (name) => {
      const body = (called: string): Somewhere => ({ kind: 'body', body: world.bodies.find((body) => body.name === called)! });
      const place: Somewhere = name === 'earth' ? body('Earth') : name === 'system' ? body('Sun') : { kind: 'milky way' };
      return world.focusOnScene(place, tree.get(STORY_FRAMES[name]));
    },
    shine: (light) => scene.lightPast(light),
    calm: () => calm.matches,
    fade: () => canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' }),
  });
  const historyPanel = new HistoryPanel(past, director, canvas);
  const takeView = () => {
    sharing.interrupt();
    director.take();
  };
  /** Goes back to the beginning of the universe, of our galaxy, of the Solar System or of the Earth, or to a moment of their history. */
  const startHistory = (name: StoryName = past.story.name, age?: number, plays = !calm.matches) => {
    sharing.interrupt();
    card.hide();
    navigator.disembark();
    // It ends with everything where it is now, not where it has gone since by itself.
    if (space.rewind()) scene.setTurn();
    if (clock.running) clock.run(0);
    navigator.nearest = null;
    past.begin(name, plays, age);
    historyPanel.failed = false;
    if (name === 'universe') void scene.web.load().then(() => (historyPanel.failed = scene.web.failed));
    if (name === 'earth') {
      void scene.loadEarthPast().then((failed) => {
        // By the time it is known, another one may be open.
        if (past.story.name === name) historyPanel.failed = failed;
      });
    }
    director.begin();
    // Nobody flies off into the past.
    navigator.nearest = -Infinity;
  };
  /** Whether the view is where a history can be seen from. */
  const arrivedAtStory = () => past.open && (past.shown > 0 || Math.abs(navigator.logDistance - director.log) < STORY_ARRIVES);
  historyPanel.onOpen = (name) => startHistory(name);
  historyPanel.onClose = () => stopHistory();
  historyPanel.onChange = () => (arrived = true);
  const then = readAge(location.search);
  if (then) {
    void asked.then((still) => {
      if (!still) return;
      past.growing = then.growing;
      startHistory(then.story, then.age, false);
    });
  }

  const showFigures = () => {
    stars.showFigures = !stars.showFigures;
    arrived = true;
  };
  /** The other of day and night than there is now, or if somebody has chosen that before, what there really is again. */
  const showNight = () => (earth.light = earth.light !== 'sun' ? 'sun' : world.lightAt(navigator.pose).veil > 0.5 ? 'night' : 'day');
  /** An open card keeps up with where the view goes. */
  const follow = () => {
    if (card.subject) card.show(world.placeOf(navigator.focus));
  };
  const stopHistory = () => {
    if (!past.open) return;
    past.end();
    director.end();
    navigator.nearest = null;
    // It goes on from here, but level again, and around what is there today.
    const { kind } = world.placeOf(navigator.focus);
    if (navigator.focus.anchor.frame && (kind === 'body' || kind === 'milky way')) navigator.focusOn(world.focusOnPlace(world.placeOf(navigator.focus)));
  };
  const home = () => {
    sharing.interrupt();
    stopHistory();
    navigator.disembark();
    navigator.goHome();
  };
  const plot = (focus: Focus) => goTo(navigator, world, world.placeOf(focus));
  const ship = attachShip({ navigator, world, renderer, onMove: () => sharing.interrupt(), plot: () => plot(navigator.focus), goal: () => hud.focusText, destination: () => (searched?.focus === navigator.focus ? searched.name : hud.focusText) });
  const space = new SpaceMotion({ navigator, world, clock, flow: gardenScene.flow, canvas });
  const motion = new MotionPanel(space);
  const facts = new FactPanel({ world, navigator, clock, movement: () => space.movement });
  /** A link shows what the view turns around where that is now. */
  const copy = () => {
    space.settle();
    void sharing.copy();
  };
  const updateTouch = attachTouch({
    navigator,
    onMove: takeView,
    land: () => {
      const { width, height } = renderer.view;
      let ahead: Focus | null = null;
      for (const [x, y] of AHEAD) if ((ahead = pick(width * (0.5 + x), height * (0.5 + y)))) break;
      navigator.focusOn(ahead ?? navigator.focus);
      follow();
    },
    places: {
      universe: () => {
        sharing.interrupt();
        stopHistory();
        navigator.travelTo(world.focusOnPlace({ kind: 'milky way' }), OPENING_LOG);
      },
      earth: () => {
        sharing.interrupt();
        stopHistory();
        goTo(navigator, world, { kind: 'body', body: world.bodies.find(({ name }) => name === 'Earth')! });
      },
      molecules: () => lead(MICROSCOPE),
    },
  });
  attachInput({
    canvas,
    navigator,
    pick,
    ask,
    answer: (subject) => {
      if (subject) card.show(subject);
      else card.hide();
    },
    goRound: (focus) => {
      if (navigator.piloting) plot(focus);
      else navigator.focusOn(focus);
      follow();
    },
    home,
    escape: () => card.hide() || historyPanel.closePaces() || historyPanel.fold(false),
    onMove: takeView,
    holding: () => historyPanel.boosting,
    keys: {
      KeyI: askAboutFocus,
      KeyT: () => (past.open ? past.toggle() : clock.toggle()),
      KeyB: () => (past.open ? stopHistory() : startHistory()),
      KeyU: historyPanel.toggleFold,
      KeyL: copy,
      KeyN: showNight,
      KeyC: showFigures,
      KeyF: facts.toggle,
      KeyM: motion.toggle,
      KeyV: ship.toggle,
      KeyJ: ship.leap,
    },
  });
  let resized = true;
  let prepared = false;
  garden.onChange = () => (arrived = true);
  earth.onChange = () => {
    arrived = true;
    if (!settled && earth.knows(place.site)) navigator.refineHome(homeFocus());
    garden.settle();
  };
  new ResizeObserver(() => (resized = true)).observe(canvas);
  /** The shares of the view's height that are covered by all that tells a history, and by only what there is to read. */
  let covered = { all: 0, told: 0 };
  const teller = document.querySelector('#history')!;
  const toRead = document.querySelector('#history-told')!;
  const measure = new ResizeObserver(() => {
    /** `above` is what there is along the top, on a phone. */
    const share = (part: Element, above: number) => {
      const { top, height } = part.getBoundingClientRect();
      return height > 0 ? Math.min(0.6, Math.max(0, 1 - (top + above) / innerHeight)) : 0;
    };
    covered = { all: share(teller, innerWidth < 760 ? 60 : 0), told: share(toRead, 0) };
    arrived = true;
  });
  measure.observe(teller);
  measure.observe(toRead);

  const pace = new Pace(pixelRatio);
  // Tests compare views with each other, on computers without a graphics card.
  pace.sharp = import.meta.env.MODE === 'e2e';
  /** `same` says that nothing has changed since the last view but where the camera is, and what is small and moves by itself. */
  const draw = (pose: CameraPose, same = false) => {
    scene.update(pose);
    const place = world.placeOf(navigator.focus);
    gardenScene.update(pose, place.kind === 'thing' ? place.thing : null);
    // After that, as it says as well what is to be drawn at all.
    scene.closeUps.update(pose);
    earth.terrain.sparing = gardenScene.small;
    const share = pace.share(gardenScene.small || scene.closeUps.fills);
    if (share !== renderer.share) {
      renderer.share = share;
      stars.pointScale = galaxies.pointScale = renderer.drawnRatio;
    }
    renderer.render(pose, same);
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

  /** Seconds since the last view. */
  let since = 0;
  /** Seconds since things in space last moved on. */
  let waited = 0;
  /** What to say about something small that moves in the view. */
  let small: Movement | null = null;
  let last = performance.now();
  let lit: number | null = null;
  const tick = (now: number) => {
    // The first view can belong to a moment before this began.
    const seconds = Math.min(0.1, Math.max(0, now - last) / 1000);
    last = now;
    // The time since the last frame, if that one was drawn, is about what it took.
    if (since === 0) pace.drew(seconds, gardenScene.small || scene.closeUps.fills);
    since += seconds;
    waited += seconds;
    // Now, unless that would be too soon by more than it would be too late the next time.
    const due = since + 0.5 * seconds > pace.every;
    // A history has a time of its own, and ends with things where they are now.
    const { aged, turned } = due && !past.open ? space.advance(waited) : { aged: 0, turned: false };
    if (due) waited = 0;
    if (aged > 0) scene.advance(aged);
    if (turned) scene.setTurn();
    if (scene.circling !== space.circling) {
      scene.circling = space.circling;
      arrived = true;
    }
    if (clock.advance(seconds)) {
      ephemeris.date = clock.date;
      world.setTime(ephemeris);
      scene.setTime();
      arrived = true;
    }
    if (past.advance(seconds, arrivedAtStory())) {
      historyPanel.show();
      arrived = true;
    }
    scene.closeUps.carry();
    if (director.update(seconds)) arrived = true;
    // The middle of the view moves up, out of the way of what covers the lower part of it.
    const lift = past.shown > 0 ? 0.5 * (past.direction !== 0 && covered.told > 0 ? covered.told : covered.all) * canvas.clientHeight : 0;
    if (renderer.lift !== lift) {
      const gap = lift - renderer.lift;
      renderer.lift = calm.matches || Math.abs(gap) < 0.25 ? lift : renderer.lift + gap * (1 - Math.exp(-6 * seconds));
      arrived = true;
    }
    updateTouch(seconds);
    const pose = ship.update(seconds, navigator.update(seconds));
    facts.update(seconds, pose);
    if (resized) renderer.resize(canvas.clientWidth, canvas.clientHeight, pixelRatio, FOV);
    const breathes = scene.closeUps.advance(seconds, calm.matches || import.meta.env.MODE === 'e2e');
    const flows = ((gardenScene.advance(seconds) || breathes) && due) || aged > 0 || turned;
    const elsewhere = resized || arrived || aged > 0 || turned;
    const other = changed(pose) || resized || arrived;
    if (other || flows) {
      since = 0;
      if (arrived) card.refresh();
      arrived = false;
      draw(pose, !elsewhere);
      // Another wave around a nucleus stands out now, and that one gets a name.
      const standing = world.garden?.inside?.lit ?? null;
      // The names of quarks go along with them.
      const drifting = navigator.logDistance < NAMES_DRIFT_BELOW && world.garden?.inside?.now !== undefined;
      if (other || drifting || standing !== lit) {
        lit = standing;
        hud.update(pose);
        time.look(world.siteOf(navigator.focus, pose, navigator.mode === 'orbit'));
        small = gardenScene.moves ? hud.motion : null;
      }
      if (!prepared) {
        prepared = true;
        void scene.prepare();
      }
    }
    motion.show(past.open ? null : (small ?? space.movement));
    resized = false;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  if (import.meta.env.MODE !== 'production') {
    window.universe = { tree, clock, world, earth, stars, galaxies, ephemeris, renderer, navigator, ship, facts, space, garden: gardenScene, history: past, director, web: scene.web, pace, draw, isBusy: () => (scene.closeUps.fills ? scene.closeUps.busy : earth.busy || stars.busy || galaxies.busy || scene.busy || garden.busy) };
  }
}

declare global {
  interface Window {
    /** Absent from production builds: lets the browser tests drive the engine directly. */
    universe?: {
      tree: ReturnType<typeof createCosmos>;
      clock: Clock;
      world: PlaceholderWorld;
      earth: Earth;
      stars: Stars;
      galaxies: Galaxies;
      ephemeris: Ephemeris;
      renderer: LayeredRenderer;
      navigator: Navigator;
      ship: Ship;
      facts: FactPanel;
      space: SpaceMotion;
      garden: GardenScene;
      history: History;
      director: Director;
      web: CosmicWeb;
      pace: Pace;
      draw: (pose: CameraPose, same?: boolean) => void;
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
