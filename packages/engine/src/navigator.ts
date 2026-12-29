import { Quaternion, Vector3 } from 'three';
import { chooseFrame, rebase, settle, type CameraPose } from './camera';
import { Flight, type Movement, type World } from './flight';
import type { Frame, FrameTree } from './frames';
import { MAX_LOG, Orbit, smoothstep, type Anchor, type Focus, type Rest } from './orbit';

/** How fast movement keys back away from something too small to walk away from, in decades per second. */
const BACK_OUT_RATE = 7;
/** Seconds taken to turn towards a new focus. */
const TURN_SECONDS = 0.7;

/** How fast a ship turns with its stick pushed all the way, in radians per second, and how quickly it follows the stick. */
const STEER_RATE = 1.1;
const STEER_FOLLOW = 7;
/** Before a leap, seconds to line up with what is straight ahead, and as many more for what is right behind. */
const AIM_SECONDS = 0.5;
const AIM_ROUND_SECONDS = 1.3;
/** Then seconds to gather speed, before the ship is off. */
const CHARGE_SECONDS = 0.9;
/** Seconds that a leap takes, however short, for each factor of ten in distance, and at most. */
const LEAP_SECONDS = 2.4;
const LEAP_DECADE_SECONDS = 0.3;
const LONGEST_LEAP = 7;
/** Seconds before the end in which it slows down. */
const SLOW_SECONDS = 0.8;

/** Where to look at a focus from: angles in radians, and log10 of the distance in metres. */
export interface Angle {
  yaw: number;
  pitch: number;
  logDistance: number;
}

/** A view that can be put back later, on another computer too. */
export type SavedView =
  | ({ mode: 'orbit' } & Angle)
  /** Metres from something near the camera, and the way it faces, both along the root frame's axes. */
  | { mode: 'fly' | 'walk'; offset: Vector3; orientation: Quaternion };

/** How a ship is steered: which way the stick is pushed, from -1 to 1, and how far the lever for speed is, from 0 to 1. */
export interface Helm {
  right: number;
  up: number;
  speed: number;
}

/** How far a leap has got. */
export interface Leap {
  /** From 0 to 1. */
  share: number;
  secondsLeft: number;
  /** From 0 to 1, how much the stars streak past. */
  rush: number;
}

export interface NavigatorOptions {
  tree: FrameTree;
  world: World;
  home: { focus: Focus; logDistance: number; yaw: number; pitch: number };
}

/**
 * The camera. It is always in one of two modes: orbiting a focus, or roaming
 * freely. Movement keys start roaming; choosing a focus or using the zoom
 * slider returns to orbiting. Changing mode never moves the camera.
 *
 * Roaming can also be done in a ship. Whatever would start a journey then only
 * sets the course, and `leap` makes that journey.
 */
export class Navigator {
  readonly tree: FrameTree;
  readonly movement: Movement = { forward: 0, right: 0, up: 0, fast: false };
  readonly helm: Helm = { right: 0, up: 0, speed: 0 };
  private readonly world: World;
  private home: NavigatorOptions['home'];
  private readonly orbit: Orbit;
  private readonly flight: Flight;
  private roaming = false;
  /** On the way out of something too small to fly off from, to start flying once there is room. */
  private takingOff = false;
  private aboard = false;
  /** The nearest that the camera may get to its focus, as a log distance. While there is one, it only goes round that and does not move freely. */
  private closest: number | null = null;
  /** Called before the view goes over to something else. */
  onFocus: () => void = () => {};
  /** How to get to the focus from wherever the ship is. */
  private course: ((focus: Focus) => void) | null = null;
  /** The leap that a ship is making. Until it is off, it stays where it is and turns; `way` holds the log distances at both ends after that. */
  private leaping: { elapsed: number; aim: number; way: { from: number; to: number; seconds: number } | null } | null = null;
  private leapSpeed = 0;
  /** How fast the ship is turning now, as a share of the fastest. */
  private readonly turning = { right: 0, up: 0 };
  private current: CameraPose;
  /**
   * Eases into orbiting: where the view pointed, and how far the camera was from
   * where orbiting would put it. Root axes, metres. `log` is the log distance at the start.
   */
  private turn: { from: Quaternion; shift: Vector3; log: number; elapsed: number } | null = null;

  constructor({ tree, world, home }: NavigatorOptions) {
    this.tree = tree;
    this.world = world;
    this.home = home;
    this.orbit = new Orbit(tree, home.focus);
    this.orbit.yaw = home.yaw;
    this.orbit.pitch = home.pitch;
    this.orbit.jumpTo(home.logDistance);
    this.current = this.orbit.pose();
    this.flight = new Flight(tree, world, this.current);
  }

  get pose(): CameraPose {
    return this.current;
  }

  /** How frames stood before time was sped up, for as long as the view holds still against that. */
  set rest(rest: ((frame: Frame, log: number) => Rest | null) | null) {
    this.orbit.rest = rest;
  }

  /** While it is a number, the camera goes round its focus, no nearer to it than this log distance. Null sets it free again. */
  get nearest(): number | null {
    return this.closest;
  }

  set nearest(log: number | null) {
    this.closest = log;
    if (log === null) return;
    this.disembark();
    this.takingOff = false;
    if (this.roaming) this.focusOn(this.focus);
    this.head(this.orbit.goal);
  }

  /** Has the zoom head for a log distance, or as near to it as is allowed. */
  private head(log: number): void {
    this.orbit.zoomTo(Math.max(this.closest ?? -Infinity, log));
  }

  /** The log distance that the zoom is heading for. */
  get goal(): number {
    return this.roaming ? this.logDistance : this.orbit.goal;
  }

  get mode(): 'orbit' | 'fly' | 'walk' {
    if (!this.roaming) return 'orbit';
    return this.flight.walking ? 'walk' : 'fly';
  }

  get focus(): Focus {
    return this.orbit.focus;
  }

  /** Whether the camera is in a ship. */
  get piloting(): boolean {
    return this.aboard;
  }

  /** Which way the camera flies along its own axes, as a share of full speed. It does not while it goes round something. */
  get pace(): Vector3 {
    return this.roaming ? this.flight.pace : new Vector3();
  }

  /** Metres per second that the camera moves freely, or that a leap brings its ship nearer. */
  get speed(): number {
    return this.roaming ? this.flight.speed : this.leapSpeed;
  }

  /** The leap that is going on, if any. */
  get leapNow(): Leap | null {
    if (!this.leaping) return null;
    const { elapsed, aim, way } = this.leaping;
    const start = aim + CHARGE_SECONDS;
    const seconds = way?.seconds ?? leapSeconds(this.logDistance, this.focus.minLog);
    const secondsLeft = Math.max(0, start + seconds - elapsed);
    return { share: way ? smoothstep((elapsed - start) / seconds) : 0, secondsLeft, rush: smoothstep((elapsed - aim) / CHARGE_SECONDS) * smoothstep(secondsLeft / SLOW_SECONDS) };
  }

  /** log10 of the distance to the focus, in metres. */
  get logDistance(): number {
    if (!this.roaming) return this.orbit.logDistance;
    const { anchor } = this.focus;
    const at = this.tree.transformPoint(anchor.frame, this.current.frame, anchor.position);
    const metres = at.distanceTo(this.current.position) * this.current.frame.metresPerUnit;
    return Math.min(MAX_LOG, Math.max(this.focus.minLog, Math.log10(metres)));
  }

  /** Scroll or pinch: around the focus when orbiting, along the line of sight when roaming. */
  zoomBy(decades: number): void {
    if (this.leaping) return;
    this.takingOff = false;
    if (this.roaming) this.flight.dolly(decades);
    else this.head(this.orbit.goal + decades);
  }

  /** Zoom to a distance from the focus, picking it up again if roaming. */
  zoomTo(logDistance: number): void {
    this.takingOff = false;
    if (this.roaming) this.focusOn(this.focus);
    this.head(logDistance);
  }

  /** Go straight to a distance from the focus. */
  jumpTo(logDistance: number): void {
    if (this.roaming) this.focusOn(this.focus);
    this.turn = null;
    this.orbit.jumpTo(logDistance);
    this.update(0);
  }

  /** Put the camera exactly there at once. Whoever leads the view sees to it that it goes smoothly, and calls this for every picture. */
  lead(focus: Focus, { yaw, pitch, logDistance }: Angle): void {
    if (focus !== this.focus) this.onFocus();
    this.roaming = this.takingOff = false;
    this.turn = null;
    this.orbit.focus = focus;
    this.orbit.yaw = yaw;
    this.orbit.pitch = pitch;
    this.orbit.jumpTo(logDistance);
  }

  /** Drag, in radians: swings around the focus, or turns the view when roaming. */
  turnBy(yaw: number, pitch: number): void {
    if (this.leaping) return;
    if (this.roaming) this.flight.lookBy(yaw, pitch);
    else this.orbit.turnBy(-yaw, pitch);
  }

  focusOn(focus: Focus): void {
    this.set(focus, (to) => {
      this.attach(to);
      this.easeIn();
      this.head(this.orbit.goal);
    });
  }

  /** Turns around something else from now on, from wherever the camera is. */
  private attach(focus: Focus): void {
    this.onFocus();
    this.orbit.attach(this.current, focus);
  }

  /** Makes a journey now, or in a ship, makes it the course. */
  private set(focus: Focus, course: (focus: Focus) => void): void {
    if (!this.aboard) return course(focus);
    if (this.leaping) this.roam();
    this.orbit.focus = focus;
    this.course = course;
  }

  /**
   * Travel to something, stopping at a distance from it. `side` says from which side to
   * see it, along the root frame's axes. Without it the camera flies straight there.
   */
  travelTo(focus: Focus, logDistance: number, side?: Vector3): void {
    this.set(focus, (to) => {
      this.attach(to);
      if (side) this.orbit.lookFrom(side, logDistance);
      this.easeIn();
      this.orbit.zoomTo(logDistance);
    });
  }

  /** Travel straight to something, but never to further away from it than now. */
  approach(focus: Focus, logDistance: number): void {
    this.set(focus, (to) => {
      this.attach(to);
      this.easeIn();
      this.orbit.zoomTo(Math.min(this.orbit.logDistance, logDistance));
    });
  }

  /** Get into a ship and move freely in it, with whatever the camera turned around as the course. Something very small is backed out of first. */
  board(): void {
    if (this.aboard || this.closest !== null) return;
    this.aboard = true;
    this.flight.lands = false;
    this.flight.walking = false;
    Object.assign(this.helm, { right: 0, up: 0, speed: 0 });
    Object.assign(this.turning, { right: 0, up: 0 });
    this.focusOn(this.focus);
    this.takeOff();
  }

  /** Get out again, and move freely from there. */
  disembark(): void {
    if (!this.aboard) return;
    if (this.leaping) this.roam();
    this.aboard = false;
    this.flight.lands = true;
    this.course = null;
  }

  /** Follow the course of the ship all the way, in seconds. `roam` stops on the way. */
  leap(): void {
    if (!this.roaming || !this.course || this.leaping) return;
    this.helm.speed = 0;
    this.leapSpeed = 0;
    this.leaping = { elapsed: 0, aim: AIM_SECONDS + (AIM_ROUND_SECONDS * this.offCourse(this.current)) / Math.PI, way: null };
  }

  /** The turn that brings the focus straight ahead, along the axes of the pose's frame. */
  private turnToFocus({ frame, position, orientation }: CameraPose): Quaternion {
    const { anchor } = this.focus;
    const to = this.tree.transformPoint(anchor.frame, frame, anchor.position).sub(position);
    if (to.lengthSq() === 0) return new Quaternion();
    return new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1).applyQuaternion(orientation), to.normalize());
  }

  /** How far from straight ahead the focus is, in radians. */
  private offCourse(pose: CameraPose): number {
    return new Quaternion().angleTo(this.turnToFocus(pose));
  }

  /** Starts moving, once there is room to: from inside a grain of salt, that means backing out of it first. */
  private leave(seconds: number): void {
    const { roamFrom } = this.focus;
    if (this.roaming || roamFrom === undefined || this.orbit.logDistance > roamFrom - 0.01) this.roam();
    else this.orbit.zoomTo(Math.min(roamFrom, this.orbit.logDistance + Math.max(0.6, BACK_OUT_RATE * seconds)));
  }

  /** Let go of the focus and move freely. Something very small is backed out of instead. */
  roam(): void {
    this.leaping = null;
    if (this.roaming || this.closest !== null) return;
    const { roamFrom } = this.focus;
    if (roamFrom !== undefined && this.orbit.logDistance < roamFrom - 0.01) {
      this.orbit.zoomTo(roamFrom);
      return;
    }
    this.flight.begin({ ...this.current, position: this.current.position.clone(), orientation: this.current.orientation.clone() });
    this.turn = null;
    this.roaming = true;
  }

  /** The same, but from something very small it goes on to move freely once it has backed out. Any other way of moving calls that off. */
  takeOff(): void {
    this.roam();
    this.takingOff = !this.roaming;
  }

  /** Replace the starting place with a better version of it, following along if it is the current focus. */
  refineHome(focus: Focus): void {
    const following = this.orbit.focus === this.home.focus;
    this.home = { ...this.home, focus };
    if (!following) return;
    // Keep the angles, which are relative to the place itself, so the view still arrives in front.
    this.orbit.focus = focus;
    if (!this.roaming) this.easeIn();
  }

  /** Make another place the starting place, and go there. */
  moveHome(focus: Focus, logDistance: number): void {
    this.home = { ...this.home, focus };
    this.goHome(logDistance);
  }

  /** Go to the starting place, arriving at the same angle wherever the journey began. */
  goHome(logDistance = this.home.logDistance): void {
    this.arriveAt(this.home.focus, { ...this.home, logDistance });
  }

  /** Travel to something, arriving at the same angle wherever the journey began. */
  arriveAt(focus: Focus, { yaw, pitch, logDistance }: Angle): void {
    this.set(focus, (to) => {
      this.attach(to);
      this.orbit.yaw = yaw;
      this.orbit.pitch = pitch;
      this.easeIn();
      this.orbit.zoomTo(logDistance);
    });
  }

  /** What it takes to come back to this view. A roaming camera is measured from `near`, which should be whatever it is beside. */
  save(near: Anchor): SavedView {
    const { mode, tree, current } = this;
    if (mode === 'orbit') return { mode, ...this.orbit.angles, logDistance: this.orbit.logDistance };
    const toRoot = tree.rotation(current.frame, tree.root);
    const offset = current.position.clone().sub(tree.transformPoint(near.frame, current.frame, near.position));
    return { mode, offset: offset.multiplyScalar(current.frame.metresPerUnit).applyQuaternion(toRoot), orientation: toRoot.multiply(current.orientation) };
  }

  /** Put a saved view back at once, outside of any ship. `near` is what a roaming camera was measured from. */
  restore(view: SavedView, focus: Focus, near: Focus = focus): void {
    const { tree, world } = this;
    this.disembark();
    this.turn = null;
    this.takingOff = false;
    this.attach(focus);
    if (view.mode === 'orbit') {
      this.roaming = false;
      this.orbit.yaw = view.yaw;
      this.orbit.pitch = view.pitch;
      this.orbit.jumpTo(view.logDistance);
      this.update(0);
      return;
    }
    const { anchor } = near;
    const poseIn = (frame: Frame): CameraPose => {
      const fromRoot = tree.rotation(tree.root, frame);
      const offset = view.offset.clone().applyQuaternion(fromRoot).divideScalar(frame.metresPerUnit);
      return { frame, position: tree.transformPoint(anchor.frame, frame, anchor.position).add(offset), orientation: fromRoot.multiply(view.orientation).normalize() };
    };
    let pose = poseIn(anchor.frame);
    // Being there can bring a better frame into being, such as a star's own, which places the camera more exactly.
    for (let tries = 0; tries < 4; tries++) {
      pose = poseIn(chooseFrame(tree, pose));
      if (!world.prepare(pose, near)) break;
    }
    this.flight.begin(pose);
    this.flight.walking = view.mode === 'walk';
    this.roaming = true;
    this.current = pose;
  }

  /** Move frames around without taking along a camera that is in one of them. `frame` is one that stays. */
  stayIn(frame: Frame, move: () => void): void {
    const pose = rebase(this.tree, this.current, frame);
    move();
    this.current = settle(this.tree, pose);
    if (this.roaming) this.flight.pose = this.current;
  }

  /** Changes what the view holds still against. The camera goes over to that smoothly, with the same angles and zoom. */
  regrip(change: () => void): void {
    change();
    if (!this.roaming) this.easeIn();
  }

  /** Switch to orbiting without a visible jump. */
  private easeIn(): void {
    const { tree, current } = this;
    const toRoot = tree.rotation(current.frame, tree.root);
    const shift = current.position.clone().sub(this.orbit.poseIn(current.frame).position);
    this.turn = {
      from: toRoot.clone().multiply(current.orientation),
      shift: shift.multiplyScalar(current.frame.metresPerUnit).applyQuaternion(toRoot),
      log: this.orbit.logDistance,
      elapsed: 0,
    };
    this.roaming = false;
    this.takingOff = false;
  }

  update(seconds: number): CameraPose {
    const { forward, right, up } = this.movement;
    this.flight.target = this.focus.anchor;
    if (this.leaping) this.followCourse(seconds, this.leaping);
    else if (this.closest !== null) this.takingOff = false;
    else if (forward || right || up) this.leave(seconds);
    else if (this.takingOff) this.takeOff();
    this.step(seconds);
    // New surroundings can mean a better frame, so place the camera again.
    if (this.world.prepare(this.current, this.roaming ? null : this.focus)) this.step(0);
    return this.current;
  }

  /** Lines up with the focus, gathers speed, goes there, and is free to move again. */
  private followCourse(seconds: number, leaping: NonNullable<Navigator['leaping']>): void {
    const { elapsed: before, aim } = leaping;
    const start = aim + CHARGE_SECONDS;
    const now = (leaping.elapsed += seconds);
    if (now < start) {
      // The share of what is left to turn, so that it adds up to a smooth turn.
      const left = 1 - smoothstep(before / aim);
      const share = left > 0 ? 1 - (1 - smoothstep(now / aim)) / left : 1;
      const { orientation } = this.flight.pose;
      orientation.premultiply(new Quaternion().slerp(this.turnToFocus(this.flight.pose), share)).normalize();
      return;
    }
    if (!leaping.way) {
      const { focus } = this;
      this.course!(focus);
      const from = this.orbit.logDistance;
      // No nearer to something very small than a ship can leave it from.
      const to = Math.max(this.orbit.goal, focus.roamFrom ?? -Infinity);
      leaping.way = { from, to, seconds: leapSeconds(from, to) };
    }
    const { from, to, seconds: whole } = leaping.way;
    const metres = 10 ** this.orbit.logDistance;
    this.orbit.jumpTo(from + (to - from) * smoothstep((now - start) / whole));
    if (seconds > 0) this.leapSpeed = Math.abs(10 ** this.orbit.logDistance - metres) / seconds;
    if (now >= start + whole && !this.turn) this.roam();
  }

  /** Turns the ship with its stick, or with the keys to go sideways, and moves it as its lever says. */
  private sail(seconds: number): CameraPose {
    const { helm, movement, turning, flight, leaping } = this;
    const follow = 1 - Math.exp(-STEER_FOLLOW * seconds);
    const wanted = leaping ? { right: 0, up: 0 } : { right: limited(helm.right + movement.right), up: limited(helm.up) };
    turning.right += (wanted.right - turning.right) * follow;
    turning.up += (wanted.up - turning.up) * follow;
    if (Math.hypot(turning.right, turning.up) > 1e-4) flight.lookBy(-turning.right * STEER_RATE * seconds, turning.up * STEER_RATE * seconds);
    const forward = leaping ? 0 : limited(helm.speed + movement.forward);
    return flight.update(seconds, { forward, right: 0, up: leaping ? 0 : movement.up, fast: movement.fast });
  }

  private step(seconds: number): void {
    if (this.roaming) {
      this.current = this.aboard ? this.sail(seconds) : this.flight.update(seconds, this.movement);
      return;
    }
    let pose = this.orbit.update(seconds);
    if (this.turn) {
      this.turn.elapsed += seconds;
      const share = smoothstep(this.turn.elapsed / TURN_SECONDS);
      const fromRoot = this.tree.rotation(this.tree.root, pose.frame);
      // Shrinks along with the distance left: on the way in from a star, a hundredth of the way is still far off.
      const left = Math.min(1, 10 ** (this.orbit.logDistance - this.turn.log));
      pose.position.addScaledVector(
        this.turn.shift.clone().applyQuaternion(fromRoot),
        ((1 - share) * left) / pose.frame.metresPerUnit,
      );
      pose.orientation.copy(fromRoot.multiply(this.turn.from).slerp(pose.orientation, share));
      pose = settle(this.tree, pose);
      if (share >= 1) this.turn = null;
      // A leaping ship keeps heading for where it goes.
      if (this.leaping) pose.orientation.premultiply(this.turnToFocus(pose)).normalize();
    }
    this.current = this.world.keepOut(pose);
  }

  /** The current view as the given frame sees it. */
  poseIn(frame: CameraPose['frame']): CameraPose {
    if (this.roaming || this.turn) return rebase(this.tree, this.current, frame);
    return this.orbit.poseIn(frame);
  }
}

/** How long it takes to go from one log distance to another. */
function leapSeconds(from: number, to: number): number {
  return Math.min(LONGEST_LEAP, LEAP_SECONDS + LEAP_DECADE_SECONDS * Math.abs(from - to));
}

function limited(value: number): number {
  return Math.min(1, Math.max(-1, value));
}
