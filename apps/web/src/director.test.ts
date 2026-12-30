import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bodyFocus, createCosmos, FrameTree, Navigator, type Focus, type World } from '@universe/engine';
import { CLOSE_UPS, eyesIn, placeOfSpot, spotOf, type CloseUpName } from './closeUps';
import { Director } from './director';
import { History, LENGTHS, readingSeconds } from './history';
import { secondsBetween, sideOf, viewOf, type Of, type Stage, type View, stepBack, takenAlong } from './shots';
import { groundAt, onOf } from './placeholder/closeUpScenes';
import { SHOTS } from './storyShots';
import { STORIES, STORY_FRAMES, STORY_NAMES, type StoryName } from './stories';

const tree: FrameTree = createCosmos({ origin: new Vector3(1, 0, 0), axes: new Quaternion() });
const world: World = { prepare: () => false, clearance: () => 100, room: () => Infinity, ground: () => null, keepOut: (pose) => pose };
const FRAME = 1 / 60;
/** How much faster than its limits the view may get for a moment: when what it goes to is moving as well. */
const AT_MOST = 1.35;
const GROUND = 6.42e6;
/** Where some of them are, about, because it is a long way down to a close-up. The others may be anywhere. */
const PLACES: Readonly<Record<string, readonly [latitude: number, longitude: number]>> = { 'North America': [38, -60], Chicxulub: [24, -52], India: [8, 72], Antarctica: [-82, 60], Vilnius: [53, 22], Africa: [6, 22] };

/** Places for what the shots are of, somewhere sensible: nothing is loaded here. */
function stageFor(name: StoryName, on: (name: CloseUpName) => number = () => 0.9, drifted = () => 0): Stage {
  const { metresPerUnit } = tree.get(STORY_FRAMES[name]);
  const far = { universe: 2e24, galaxy: 4e20, system: 2e11, earth: GROUND }[name] / metresPerUnit;
  const ground = name === 'earth' ? GROUND / metresPerUnit : 0;
  return {
    where(of: Of) {
      if (of === 'middle') return { at: new Vector3(), up: null };
      const close = spotOf(of);
      const name = close ? CLOSE_UPS[close.name].place : of;
      const [latitude, still] = typeof name === 'string' ? PLACES[name] ?? [((name.length * 37) % 140) - 70, (name.charCodeAt(0) * 53) % 360] : name;
      const longitude = still + (close ? drifted() : 0);
      const up = new Vector3().setFromSphericalCoords(1, ((90 - latitude) * Math.PI) / 180, (longitude * Math.PI) / 180);
      if (close) {
        const middle = up.clone().multiplyScalar(GROUND);
        return { at: new Vector3(...placeOfSpot(close.spot, on(close.name))).applyQuaternion(groundAt(middle)).add(middle), up, low: eyesIn(close.name) };
      }
      const beside = of === 'Theia' || of === 'Moon';
      return { at: up.clone().multiplyScalar(beside ? far * 4 : far), up: ground > 0 && !beside ? up : null };
    },
    level: new Quaternion(),
    metresPerUnit,
    keep: ground * 1.12,
    ground,
  };
}

/** `still` has everything stay where it is, so that only the view moves. */
function setUp(name: StoryName, calm = false, still = false, drifted?: (share: number) => number) {
  const history = new History();
  history.begin(name, false);
  history.shown = 1;
  const frame = tree.get(STORY_FRAMES[name]);
  const focusFor = (): Focus => {
    const axes = new Quaternion();
    return { ...bodyFocus(tree, name, { frame, position: new Vector3() }, 1), horizons: [{ frame, axes, from: -Infinity, to: Infinity }], minLog: -5 };
  };
  const focus = focusFor();
  const navigator = new Navigator({ tree, world, home: { focus, logDistance: 8, yaw: 0, pitch: 0 } });
  let faded = 0;
  const withDrift = (name: StoryName): Stage => {
    const stage = stageFor(name, still ? undefined : (close) => onOf(history, close), drifted && (() => drifted(history.share)));
    const under = () => {
      const { plan } = history.story;
      const i = Math.max(0, plan.findLastIndex(({ from }) => from <= history.share));
      const close = spotOf(plan[i]!.shot.of) ?? (plan[i + 1] && history.share > plan[i]!.until ? spotOf(plan[i + 1]!.shot.of) : null);
      if (!close) return null;
      const [latitude, longitude] = PLACES[CLOSE_UPS[close.name].place]!;
      const at = new Vector3().setFromSphericalCoords(GROUND, ((90 - latitude) * Math.PI) / 180, ((longitude + drifted!(history.share)) * Math.PI) / 180);
      return { name: close.name, at, turned: groundAt(at) };
    };
    return drifted ? { ...stage, under } : stage;
  };
  const director = new Director({ history, navigator, tree, focusFor: () => focus, stageFor: withDrift, shine: () => {}, calm: () => calm, fade: () => faded++ });
  director.begin();
  navigator.nearest = -Infinity;
  /** What the camera really sees. */
  const seen = (): View => {
    const { pose, logDistance } = navigator;
    const facing = tree.rotation(pose.frame, frame).multiply(pose.orientation);
    return { at: focus.anchor.position.clone(), facing, pitch: 0, log: logDistance, light: new Vector3(), known: true, low: 0 };
  };
  const frameBy = (seconds = FRAME) => {
    history.advance(seconds, true);
    director.update(seconds);
    navigator.update(seconds);
  };
  const settle = () => {
    for (let i = 0; i < 3000 && !(director.update(0), director.rests); i++) frameBy();
  };
  settle();
  return { history, navigator, director, focus, seen, frameBy, settle, stage: stageFor(name), here: () => withDrift(name), faded: () => faded };
}
type Setting = ReturnType<typeof setUp>;

/** The most that the view did in a picture, of the most that it may. */
function worst({ seen, frameBy, stage }: Setting, seconds: number, step = FRAME): number {
  let [before, most] = [seen(), 0];
  for (let i = 0; i < seconds / step; i++) {
    frameBy(step);
    const now = seen();
    most = Math.max(most, secondsBetween(before, now, stage) / step);
    before = now;
  }
  return most;
}

describe('What the view shows', () => {
  it('is set for every step of every history, and for nothing else', () => {
    for (const name of STORY_NAMES) expect(Object.keys(SHOTS[name]).sort()).toEqual(STORIES[name].chapters.map(({ title }) => title).sort());
  });

  it('is one after another, each for some time', () => {
    for (const { name, plan } of Object.values(STORIES)) {
      plan.forEach(({ from, until }, i) => {
        expect(until, `${name} ${i}`).toBeGreaterThan(from);
        if (i > 0) expect(from, `${name} ${i}`).toBeGreaterThan(plan[i - 1]!.until);
      });
    }
  });

  it('stays above ground that drifts away with its plate, however much it has to hurry', () => {
    // North America goes by one and a half kilometres in a second there.
    const set = setUp('earth', false, false, (share) => 700 * share);
    const { history, seen, frameBy, here } = set;
    const { chapters, shareOf } = history.story;
    for (const title of ['Giants', 'The last great hunter', 'Under the dust', 'People like us']) {
      const n = chapters.findIndex((one) => one.title === title);
      const [from, to] = [shareOf(chapters[n]!.from), shareOf(chapters[n + 1]!.from)];
      history.share = from + 0.02 * (to - from);
      set.settle();
      history.run(1);
      let before = { view: seen(), under: here().under!()! };
      while (history.share < from + 0.8 * (to - from)) {
        frameBy();
        const now = { view: seen(), under: here().under!()! };
        const most = secondsBetween(takenAlong(before.view, before.under, now.under), now.view, here()) / FRAME;
        expect(most, `${title} ${((history.share - from) / (to - from)).toFixed(3)}`).toBeLessThan(AT_MOST);
        before = now;
      }
      history.run(0);
    }
  });

  it('never sets off, stops or turns with a jerk while one reads along, even where the story goes faster than the view may', () => {
    const { history, seen, frameBy, settle, stage, director } = setUp('earth', false, true);
    settle();
    history.run(1);
    let [before, speed, late] = [seen(), 0, 0];
    for (let i = 0; history.direction !== 0; i++) {
      frameBy();
      const now = seen();
      const next = secondsBetween(before, now, stage) / FRAME;
      if (!director.rests) late++;
      // As a share of the most that it may, so that it takes some pictures to get going, or to stop.
      expect(Math.abs(next - speed), `${history.share.toFixed(4)}`).toBeLessThan(0.12);
      [before, speed] = [now, next];
    }
    expect(late).toBeGreaterThan(60);
    expect(late * FRAME).toBeLessThan(90);
  });

  it('is first of all of the Earth, wherever its history is opened: today, there is still ground in the way of what is near', () => {
    const { chapters, shareOf } = STORIES.earth;
    for (const title of ['A rock from space', 'Under the dust', 'A ball of molten rock']) {
      const { history, director, focus, settle } = setUp('earth');
      history.share = shareOf(chapters.find((one) => one.title === title)!.from) + 0.002;
      director.begin();
      expect(focus.anchor.position.length(), title).toBe(0);
      expect(10 ** director.log, title).toBeGreaterThan(1.12 * GROUND);
      settle();
      expect(director.rests).toBe(true);
    }
  });

  it('is there when a step begins, or before that', () => {
    for (const name of STORY_NAMES) {
      const { chapters, plan, shareOf } = STORIES[name];
      const stage = stageFor(name);
      for (const { from, title } of chapters) {
        const first = SHOTS[name][title]![0]!;
        const stay = plan.find(({ shot }) => shot === first)!;
        expect(stay.from, title).toBeLessThanOrEqual(shareOf(from) + 1e-9);
        const { at } = viewOf(plan, stay.from, stage);
        // In a close-up, the view may have to look a little higher, so that its eyes are above the plants.
        const { at: middle, low } = stage.where(first.of)!;
        expect(at.distanceTo(middle), title).toBeLessThan(low ? 1 : 1e-6);
      }
    }
  });

  it('is never from inside the ground', () => {
    const stage = stageFor('earth');
    for (let share = 0; share <= 1; share += 0.0005) {
      const view = viewOf(STORIES.earth.plan, share, stage);
      const eye = view.at.clone().addScaledVector(sideOf(view), 10 ** view.log / stage.metresPerUnit);
      // In a close-up, the eyes of whoever looks are a little above the plants, and ever higher the farther away they are.
      expect(eye.length(), `${share}`).toBeGreaterThan(view.low ? stage.ground + 0.99 * view.low + 0.079 * Math.max(0, 10 ** view.log - 20) : stage.keep * (1 - 1e-9));
    }
  });
});

describe.each(STORY_NAMES)('The view of the history of the %s', (name) => {
  it('is exactly where the plan has it, from both sides', () => {
    const setting = setUp(name);
    const { history, seen, settle, stage } = setting;
    for (const [there, by] of [[0.31, 0.9], [0.31, 0], [0.62, 1], [0.62, 0.2]] as const) {
      history.share = by;
      settle();
      history.share = there;
      settle();
      const [is, wanted] = [seen(), viewOf(STORIES[name].plan, there, stage)];
      expect(is.log).toBe(wanted.log);
      expect(is.at.toArray()).toEqual(wanted.at.toArray());
      expect(is.facing.angleTo(wanted.facing)).toBeLessThan(1e-6);
    }
  });

  it('never rushes, at any pace and in both directions', () => {
    for (const length of LENGTHS) {
      for (const way of [1, -1] as const) {
        const setting = setUp(name, false, true);
        const { history, settle } = setting;
        history.length = length;
        if (way < 0) history.share = 1;
        settle();
        history.run(way);
        // In larger steps, because it is a long time.
        expect(worst(setting, 1100, 1 / 10), `${length} ${way}`).toBeLessThan(AT_MOST);
        expect(history.direction).toBe(0);
      }
    }
  });

  it('goes no faster than is pleasant when somebody jumps about, not even on the way', () => {
    const setting = setUp(name, false, true);
    const { history } = setting;
    for (const [share, wait] of [[0.5, 0.4], [0.1, 0.3], [0.9, 1.1], [0.88, 0.2], [0.33, 9]] as const) {
      history.share = share;
      expect(worst(setting, wait), String(share)).toBeLessThan(AT_MOST);
    }
    expect(setting.director.rests).toBe(true);
  });

  it('stays far away at a quick pace', () => {
    for (const length of [90, 30]) {
      const setting = setUp(name);
      const { history, navigator, frameBy, director } = setting;
      const lowest = Math.min(...STORIES[name].away.map(([, log]) => log));
      history.length = length;
      history.run(1);
      let nearest = Infinity;
      for (let i = 0; i < 4 / FRAME; i++) frameBy();
      for (let i = 0; i < (length - 4) / FRAME; i++) {
        frameBy();
        if (history.direction !== 0) nearest = Math.min(nearest, navigator.logDistance);
      }
      expect(nearest, String(length)).toBeGreaterThan(lowest - 0.01);
      setting.settle();
      expect(director.rests).toBe(true);
    }
  });

  it('stays smooth when boosted to twice the pace', () => {
    const setting = setUp(name, false, true);
    const { history, settle } = setting;
    history.length = 0;
    history.boost = 2;
    settle();
    history.run(1);
    expect(worst(setting, 600, 1 / 10)).toBeLessThan(AT_MOST);
    expect(history.direction).toBe(0);
  });
});

it('does not whirl when it goes half round the globe, neither by itself nor when somebody jumps there', () => {
  const { chapters, shareOf } = STORIES.earth;
  const n = chapters.findIndex(({ title }) => title === 'Under the dust');
  const [from, until] = [shareOf(chapters[n]!.from), shareOf(chapters[n + 1]!.from)];
  // From North America to India, up from one close-up and down to another.
  const setting = setUp('earth', false, true);
  const { history, settle, director, navigator } = setting;
  history.share = from + 0.84 * (until - from);
  settle();
  history.run(1);
  expect(worst(setting, 20)).toBeLessThan(AT_MOST);
  history.run(0);
  settle();
  const there = navigator.logDistance;
  history.share = from + 0.8 * (until - from);
  expect(worst(setting, 25)).toBeLessThan(AT_MOST);
  expect(director.rests).toBe(true);
  expect(navigator.logDistance).toBeLessThan(there);
});

describe('Whoever turns the view', () => {
  const shareIn = (step: number, on: number) => {
    const { chapters, shareOf } = STORIES.earth;
    const [from, until] = [shareOf(chapters[step]!.from), shareOf(chapters[step + 1]!.from)];
    return from + (until - from) * on;
  };

  it('has it at once, until the next step begins', () => {
    const { history, navigator, director, frameBy, settle, seen } = setUp('earth');
    history.share = shareIn(12, 0.2);
    settle();
    const before = seen();
    director.take();
    navigator.turnBy(0.4, 0);
    frameBy();
    expect(director.isTaken).toBe(true);
    expect(seen().facing.angleTo(before.facing)).toBeGreaterThan(0.001);
    history.share = shareIn(12, 0.6);
    for (let i = 0; i < 100; i++) frameBy();
    expect(director.isTaken).toBe(true);
    history.share = shareIn(13, 0.1);
    frameBy();
    expect(director.isTaken).toBe(false);
    // It sets off from there, and not from where it would have been.
    expect(director.rests).toBe(false);
    settle();
    expect(director.rests).toBe(true);
  });

  it('keeps it for good if it is not to follow, until it is again', () => {
    const { history, director, frameBy, settle, seen, stage } = setUp('earth');
    history.share = shareIn(12, 0.2);
    settle();
    director.following = false;
    for (const step of [13, 15, 20]) {
      history.share = shareIn(step, 0.3);
      for (let i = 0; i < 60; i++) frameBy();
      expect(director.isTaken).toBe(true);
    }
    director.following = true;
    settle();
    expect(seen().log).toBe(viewOf(STORIES.earth.plan, history.share, stage).log);
  });

  it('takes it on the way without a jolt', () => {
    const setting = setUp('earth');
    const { history, director } = setting;
    history.share = shareIn(19, 0.2);
    expect(worst(setting, 1.2)).toBeGreaterThan(0.1);
    expect(director.rests).toBe(false);
    director.take();
    expect(worst(setting, 3)).toBeLessThan(AT_MOST);
  });
});

it('changes at once, behind a fade, for whoever wants less motion', () => {
  const { history, director, frameBy, faded, navigator, stage } = setUp('earth', true);
  const before = faded();
  history.share = 0.7;
  frameBy();
  expect(director.rests).toBe(true);
  expect(faded()).toBe(before + 1);
  expect(navigator.logDistance).toBe(viewOf(STORIES.earth.plan, 0.7, stage).log);
});

it('leaves time to read all of it', () => {
  for (const name of STORY_NAMES) {
    const history = new History();
    history.begin(name, false);
    history.shown = 1;
    history.run(1);
    const spent = STORIES[name].chapters.map(() => 0);
    let all = 0;
    for (; history.direction !== 0; all += 0.05) {
      spent[history.step]! += 0.05;
      history.advance(0.05, true);
    }
    STORIES[name].chapters.forEach((chapter, i) => {
      const { text, why } = readingSeconds(chapter);
      expect(spent[i]!, chapter.title).toBeGreaterThan((text + why) * 0.98);
      // That is some 200 words a minute, and time to look.
      expect((chapter.text + chapter.why).split(' ').length / ((text + why) / 60), chapter.title).toBeLessThan(200);
    });
    expect(all / 60, name).toBeLessThan(17);
  }
});

it('steps back from close-ups on a phone, but not from landscapes', () => {
  expect(stepBack(-0.6, 16 / 9)).toBe(0);
  expect(stepBack(-0.6, 1.25)).toBe(0);
  // About twice as far on a phone that is held upright.
  expect(10 ** stepBack(-0.6, 390 / 844)).toBeCloseTo(1.9, 1);
  expect(stepBack(4.3, 390 / 844)).toBe(0);
  // Nearer is still nearer.
  const logs = Array.from({ length: 60 }, (_, i) => -2 + 0.1 * i).map((log) => log + stepBack(log, 0.46));
  expect(logs).toEqual([...logs].sort((a, b) => a - b));
});
