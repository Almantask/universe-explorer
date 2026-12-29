import { Vector3 } from 'three';
import type { Focus, FrameTree, Navigator } from '@universe/engine';
import { BEND, ease, FASTEST as FASTEST_EASE } from './journey';
import type { History } from './history';
import { spotOf } from './closeUps';
import { awayAt, between, FASTEST, type Ground, levelOf, LIGHT, type Of, paced, sameWay, secondsBetween, shorterWay, type Stage, takenAlong, type View, viewOf } from './shots';
import type { StoryName } from './stories';

/** Seconds that it takes at least to go somewhere else, however near. */
const SHORTEST = 1.2;
/** What the view does by itself may be this much faster than its limits before it counts as a jump. */
const SPARE = 1.1;
/** How fast the view may always go to where it belongs, as a share of its limits, even if that is on its way as well. */
const LEAST = 0.2;
/** How fast the view slows down when it has nearly caught up with the story, as a share of its limits, in a second. */
const BRAKES = 0.8;
/** Seconds that the view takes at most to put what it was heading for in the middle, when somebody takes it on the way. */
const LONGEST = 5;
/** How high above the water the eyes of whoever takes the view in a close-up stay, in units of its frame. */
const EYES = 2.4;

export interface DirectorOptions {
  history: History;
  navigator: Navigator;
  tree: FrameTree;
  /** Something to turn around for a history, whose place and level it may change. */
  focusFor: (story: StoryName) => Focus;
  /** Where things are, for a history at its moment. */
  stageFor: (story: StoryName) => Stage;
  /** Where light comes from on the ancient Earth. */
  shine: (light: Vector3) => void;
  /** Whether somebody has asked for less motion. The view then changes at once, and `fade` is called so that this is not a shock. */
  calm: () => boolean;
  fade: () => void;
}

/**
 * Leads the view through a history: to whatever matters most just then. For a moment of the slider, that is always the
 * same view. If that changes at once, because somebody has dragged the slider, the view goes there no faster than is
 * pleasant. Whoever turns or zooms the view has it until the next step begins.
 */
export class Director {
  /** Something about how it leads has changed. */
  onChange: () => void = () => {};
  private readonly options: DirectorOptions;
  private leads = true;
  /** The step that was shown when somebody took the view, what it was about, how far from that the middle of the view still was, and how many seconds that has to go away and has had so far. */
  private taken: { step: number; of: Of; off: Vector3; seconds: number; gone: number } | null = null;
  private focus: Focus | null = null;
  private view: View | null = null;
  /** Where the view belonged the last time, at which share of the slider, and whether that was of everything from far away. */
  private goal: { view: View; share: number; whole: boolean } | null = null;
  /** How far away the view is to be, as a log distance, when a history that has begun comes in sight. */
  log = 0;
  /** The ground of the close-up that it was near the last time. */
  private ground: Ground | null = null;
  /** On the way to where it belongs: how many seconds it takes, how fast it was going already when it began, how many have gone by, and how fast it goes now, as a share of its limits. */
  private way: { from: View; seconds: number; began: number; gone: number; speed: number } | null = null;

  /** How many times the story had gone somewhere else at once, when the view was led the last time. */
  private jumps = 0;
  /** While the story leads on faster than the view may go: the share that the view is still at, and how fast it goes. */
  private trail: { share: number; speed: number } | null = null;

  constructor(options: DirectorOptions) {
    this.options = options;
  }

  /** Whether the view follows the story. If not, it stays with whoever has it. */
  get following(): boolean {
    return this.leads;
  }

  set following(following: boolean) {
    if (following === this.leads) return;
    if (following) this.release();
    else this.take();
    this.leads = following;
    this.onChange();
  }

  /** Whether the view is where the story has it, and stays there while time stands still. */
  get rests(): boolean {
    return this.view !== null && this.way === null && this.trail === null;
  }

  /** Whether somebody else has the view now. */
  get isTaken(): boolean {
    return this.taken !== null;
  }

  /** Sets off for where a history begins. From when the view is about there, `update` leads it. */
  begin(): void {
    const { history, navigator, focusFor, stageFor } = this.options;
    const { name } = history.story;
    this.focus = focusFor(name);
    this.taken = this.view = this.goal = this.way = this.trail = this.ground = null;
    const stage = stageFor(name);
    // Today's Earth is still in the way of what is near its ground, and where that is may not even be known yet. So it goes to all of it first.
    const first = this.wanted(stage);
    const view = stage.keep > 0 && (first.low || !first.known || first.at.length() > 0) ? this.wanted(stage, history.share, true) : first;
    this.log = view.log;
    this.aim(view);
    navigator.arriveAt(this.focus, { yaw: 0, pitch: view.pitch, logDistance: view.log });
    this.options.shine(view.light);
  }

  end(): void {
    this.focus = this.view = this.goal = this.way = this.trail = this.taken = this.ground = null;
  }

  /** Somebody turns or zooms the view, so it is theirs. */
  take(): void {
    const { history, stageFor, navigator } = this.options;
    if (!this.view || this.taken) return;
    const { plan } = history.story;
    const next = plan.findIndex(({ until }) => history.share < until);
    const of = this.whole ? 'middle' : plan[next]!.shot.of;
    const { where, metresPerUnit } = stageFor(history.story.name);
    const place = where(of);
    const off = place ? this.view.at.clone().sub(place.at) : new Vector3();
    const by = (BEND * off.length() * metresPerUnit) / 10 ** this.view.log / FASTEST.by;
    this.taken = { step: history.step, of, off, seconds: Math.min(LONGEST, Math.max(SHORTEST, FASTEST_EASE * by)), gone: 0 };
    navigator.nearest = Math.min(this.view.log, history.story.nearest);
    this.way = this.trail = null;
    this.onChange();
  }

  /** Goes to where the view belongs at once, without the way there. */
  arrive(): void {
    this.release();
    const { history, stageFor } = this.options;
    this.view = this.wanted(stageFor(history.story.name));
    this.goal = { view: this.view, share: history.share, whole: this.whole };
    this.way = this.trail = null;
  }

  /** Gives the view back to the story. */
  release(): void {
    if (!this.taken) return;
    this.taken = null;
    // It sets off from wherever the view is now.
    this.view = null;
    this.onChange();
  }

  /** Call it before every picture. Returns whether the view is on its way somewhere. */
  update(seconds: number): boolean {
    const { history, navigator, stageFor, shine, calm, fade } = this.options;
    const { focus } = this;
    if (!focus || !history.open || history.shown === 0 || navigator.focus !== focus) return false;
    if (this.taken && this.leads && history.step !== this.taken.step) this.release();
    const stage = stageFor(history.story.name);
    this.drift(stage);
    if (this.taken) {
      this.stayWith(stage, this.taken, seconds);
      return false;
    }
    const goal = this.wanted(stage);
    const moved = this.view ? this.moved(goal, stage) : Infinity;
    const jumps = moved > SPARE * seconds + 1e-6;
    // Where time runs, the story may just go faster than the view may for a moment.
    const follows = this.view !== null && !this.way && this.goal?.whole === this.whole && moved < Infinity && this.jumps === history.jumps;
    this.jumps = history.jumps;
    if (follows && jumps && history.direction !== 0 && !calm()) this.trail ??= { share: this.goal!.share, speed: 1 };
    // It goes on round the way that it has begun, even if the other one has become shorter.
    if (jumps && !(follows && this.trail)) this.setOff(goal, stage);
    else if (this.way) sameWay(goal.facing, this.goal!.view.facing);
    this.goal = { view: goal, share: history.share, whole: this.whole };
    const { way } = this;
    if (way) {
      // It may have become longer since it began. And if where it leads is on its way as well, both together are to be no faster than one of them may be.
      const { seconds: size, at } = paced(way.from, goal, stage);
      const speed = (size * speedOnWay(Math.min(1, way.gone / way.seconds), way.began)) / way.seconds;
      way.speed = Math.min(speed, seconds > 0 && moved < Infinity ? Math.max(LEAST, 1 - moved / seconds) : 1);
      way.gone += speed > 0 ? (seconds * way.speed) / speed : seconds;
      const share = Math.min(1, way.gone / way.seconds);
      const jump = calm() && size > 0.05;
      if (jump) fade();
      this.view = share >= 1 || jump ? goal : between(way.from, goal, at(onWay(share, way.began)), stage);
      if (share >= 1 || jump) this.way = null;
    } else this.view = this.trail ? this.follow(this.trail, goal, stage, seconds, moved) : goal;
    const view = this.view!;
    this.aim(view);
    navigator.nearest = view.log;
    navigator.lead(focus, { yaw: 0, pitch: view.pitch, logDistance: view.log });
    shine(view.light);
    return this.way !== null || this.trail !== null;
  }

  /** The view of a moment a little before the one that is shown, on the same way, and as fast as it may go. In the end it is there gently. */
  private follow(trail: NonNullable<Director['trail']>, goal: View, stage: Stage, seconds: number, moved: number): View {
    const { share } = this.options.history;
    const from = this.wanted(stage, trail.share);
    const behind = secondsBetween(from, goal, stage);
    trail.speed = Math.min(1, moved / Math.max(1e-6, seconds) + Math.sqrt(2 * BRAKES * Math.max(0, behind - moved)));
    const goes = trail.speed * seconds;
    if (behind <= goes + 1e-6) {
      this.trail = null;
      return goal;
    }
    let [low, high] = [0, 1];
    for (let i = 0; i < 14; i++) {
      const middle = (low + high) / 2;
      if (secondsBetween(from, this.wanted(stage, mixed(trail.share, share, middle)), stage) > goes) high = middle;
      else low = middle;
    }
    trail.share = mixed(trail.share, share, low);
    return this.wanted(stage, trail.share);
  }

  /** Has the view, and where it set off from, stay above the same ground. Land drifts by a kilometre in a second, so what is near would be left behind at once. */
  private drift(stage: Stage): void {
    const { ground: before, way } = this;
    const now = stage.under?.() ?? null;
    this.ground = now;
    if (!before || !now || before.name !== now.name) return;
    if (this.view?.low) this.view = takenAlong(this.view, before, now);
    if (way?.from.low) way.from = takenAlong(way.from, before, now);
  }

  /** Whether everything is seen from far away: at a quick pace there is no time to go anywhere, and only who reads along has the time to go down to a close-up. */
  private get whole(): boolean {
    const { history } = this.options;
    if (history.growing) return true;
    if (history.direction === 0 || history.length === 0) return false;
    const { plan } = history.story;
    const i = Math.max(0, plan.findLastIndex(({ from }) => from <= history.share));
    return history.quick || [plan[i - 1], plan[i], plan[i + 1]].some((stay) => stay && spotOf(stay.shot.of));
  }

  /** The fewest seconds in which the view may go from where it belonged before to where it does now. What moves by itself, such as the Moon, does not count. */
  private moved(goal: View, stage: Stage): number {
    const { view, share, whole } = this.goal!;
    if (view.known !== goal.known) return Infinity;
    return secondsBetween(share === this.options.history.share && whole === this.whole ? view : this.wanted(stage, share, whole), goal, stage);
  }

  /** The view that belongs to a moment, with everything where it is now. */
  private wanted(stage: Stage, share = this.options.history.share, all = this.whole): View {
    const { story } = this.options.history;
    if (!all) return viewOf(story.plan, share, stage);
    const whole = { shot: { ...story.whole, log: awayAt(story.away, share) }, from: 0, until: Infinity };
    return viewOf([whole], share, stage);
  }

  /** Goes on to where the view belongs now, from wherever it is and as fast as it is going. */
  private setOff(goal: View, stage: Stage): void {
    const speed = this.way?.speed ?? this.trail?.speed ?? 0;
    this.trail = null;
    const from = (this.view ??= this.found(stage));
    shorterWay(goal, from, stage);
    const size = paced(from, goal, stage).seconds;
    const seconds = Math.max(SHORTEST, FASTEST_EASE * size);
    this.way = { from, seconds, began: size > 0 ? Math.min(FASTEST_EASE, (speed * seconds) / size) : 0, gone: 0, speed };
  }

  /** The view as it is, whoever has made it so. */
  private found({ metresPerUnit }: Stage): View {
    const { navigator, tree } = this.options;
    const { frame } = this.focus!.anchor;
    const { pose, logDistance } = navigator;
    const facing = tree.rotation(pose.frame, frame).multiply(pose.orientation);
    const eye = tree.transformPoint(pose.frame, frame, pose.position);
    const side = new Vector3(0, 0, 1).applyQuaternion(facing);
    // Along the way that is up in the history, unless the view has gone far from that.
    const level = new Vector3(0, 0, 1).applyQuaternion(this.focus!.horizons[0]!.axes!);
    const pitch = Math.asin(Math.min(1, Math.max(-1, side.dot(level))));
    return { at: eye.addScaledVector(side, -(10 ** logDistance) / metresPerUnit), facing, pitch, log: logDistance, light: this.goal?.view.light ?? new Vector3(...LIGHT), known: true, low: this.goal?.view.low ?? 0 };
  }

  /** Whoever has the view keeps what it is about in the middle, even if that moves. */
  private stayWith(stage: Stage, taken: NonNullable<Director['taken']>, seconds: number): void {
    const place = stage.where(taken.of);
    if (!place) return;
    taken.gone += seconds;
    this.focus!.anchor.position.copy(place.at).addScaledVector(taken.off, 1 - ease(taken.gone / taken.seconds));
    const ground = place.up ? place.at.length() * stage.metresPerUnit : 0;
    // From the side of the ground that the sky is on. In a close-up, one can also look up at what is high above it.
    if (place.low) {
      const high = place.at.length() - stage.ground - EYES;
      this.focus!.lowestPitch = (_, log) => -Math.asin(Math.min(1, Math.max(0, high * stage.metresPerUnit) / 10 ** log));
    } else this.focus!.lowestPitch = ground > 0 ? (_, log) => 0.06 - Math.asin(Math.min(1, 10 ** log / (2 * ground))) : () => -Math.PI / 2;
  }

  /** Puts what the camera turns around where a view is, and turns what is level along. */
  private aim(view: View): void {
    const { anchor, horizons } = this.focus!;
    anchor.position.copy(view.at);
    const level = levelOf(view);
    for (const { axes } of horizons) axes!.copy(level);
    this.focus!.lowestPitch = () => -Math.PI / 2;
  }
}

const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;

/** How far along a way one is, from 0 to 1, for a share of the time that it takes. It ends gently, and begins as fast as `began` says. */
export const onWay = (t: number, began: number): number => began * t + (10 - 6 * began) * t ** 3 + (8 * began - 15) * t ** 4 + (6 - 3 * began) * t ** 5;
export const speedOnWay = (t: number, began: number): number => began + 3 * (10 - 6 * began) * t ** 2 + 4 * (8 * began - 15) * t ** 3 + 5 * (6 - 3 * began) * t ** 4;
