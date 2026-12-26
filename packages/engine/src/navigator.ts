import { Quaternion, Vector3 } from 'three';
import { chooseFrame, rebase, settle, type CameraPose } from './camera';
import { Flight, type Movement, type World } from './flight';
import type { Frame, FrameTree } from './frames';
import { MAX_LOG, Orbit, smoothstep, type Anchor, type Focus } from './orbit';

/** How fast movement keys back away from something too small to walk away from, in decades per second. */
const BACK_OUT_RATE = 7;
/** Seconds taken to turn towards a new focus. */
const TURN_SECONDS = 0.7;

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

export interface NavigatorOptions {
  tree: FrameTree;
  world: World;
  home: { focus: Focus; logDistance: number; yaw: number; pitch: number };
}

/**
 * The camera. It is always in one of two modes: orbiting a focus, or roaming
 * freely. Movement keys start roaming; choosing a focus or using the zoom
 * slider returns to orbiting. Changing mode never moves the camera.
 */
export class Navigator {
  readonly tree: FrameTree;
  readonly movement: Movement = { forward: 0, right: 0, up: 0, fast: false };
  private readonly world: World;
  private home: NavigatorOptions['home'];
  private readonly orbit: Orbit;
  private readonly flight: Flight;
  private roaming = false;
  /** On the way out of something too small to fly off from, to start flying once there is room. */
  private takingOff = false;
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

  get mode(): 'orbit' | 'fly' | 'walk' {
    if (!this.roaming) return 'orbit';
    return this.flight.walking ? 'walk' : 'fly';
  }

  get focus(): Focus {
    return this.orbit.focus;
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
    this.takingOff = false;
    if (this.roaming) this.flight.dolly(decades);
    else this.orbit.zoomBy(decades);
  }

  /** Zoom to a distance from the focus, picking it up again if roaming. */
  zoomTo(logDistance: number): void {
    this.takingOff = false;
    if (this.roaming) this.focusOn(this.focus);
    this.orbit.zoomTo(logDistance);
  }

  /** Go straight to a distance from the focus. */
  jumpTo(logDistance: number): void {
    if (this.roaming) this.focusOn(this.focus);
    this.turn = null;
    this.orbit.jumpTo(logDistance);
    this.update(0);
  }

  /** Drag, in radians: swings around the focus, or turns the view when roaming. */
  turnBy(yaw: number, pitch: number): void {
    if (this.roaming) this.flight.lookBy(yaw, pitch);
    else this.orbit.turnBy(-yaw, pitch);
  }

  focusOn(focus: Focus): void {
    this.orbit.attach(this.current, focus);
    this.easeIn();
  }

  /**
   * Travel to something, stopping at a distance from it. `side` says from which side to
   * see it, along the root frame's axes. Without it the camera flies straight there.
   */
  travelTo(focus: Focus, logDistance: number, side?: Vector3): void {
    this.orbit.attach(this.current, focus);
    if (side) this.orbit.lookFrom(side, logDistance);
    this.easeIn();
    this.orbit.zoomTo(logDistance);
  }

  /** Starts moving, once there is room to: from inside a grain of salt, that means backing out of it first. */
  private leave(seconds: number): void {
    const { roamFrom } = this.focus;
    if (this.roaming || roamFrom === undefined || this.orbit.logDistance > roamFrom - 0.01) this.roam();
    else this.orbit.zoomTo(Math.min(roamFrom, this.orbit.logDistance + Math.max(0.6, BACK_OUT_RATE * seconds)));
  }

  /** Let go of the focus and move freely. Something very small is backed out of instead. */
  roam(): void {
    if (this.roaming) return;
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
    this.orbit.attach(this.current, focus);
    this.orbit.yaw = yaw;
    this.orbit.pitch = pitch;
    this.easeIn();
    this.orbit.zoomTo(logDistance);
  }

  /** What it takes to come back to this view. A roaming camera is measured from `near`, which should be whatever it is beside. */
  save(near: Anchor): SavedView {
    const { mode, tree, current } = this;
    if (mode === 'orbit') return { mode, ...this.orbit.angles, logDistance: this.orbit.logDistance };
    const toRoot = tree.rotation(current.frame, tree.root);
    const offset = current.position.clone().sub(tree.transformPoint(near.frame, current.frame, near.position));
    return { mode, offset: offset.multiplyScalar(current.frame.metresPerUnit).applyQuaternion(toRoot), orientation: toRoot.multiply(current.orientation) };
  }

  /** Put a saved view back at once. `near` is what a roaming camera was measured from. */
  restore(view: SavedView, focus: Focus, near: Focus = focus): void {
    const { tree, world } = this;
    this.turn = null;
    this.takingOff = false;
    this.orbit.attach(this.current, focus);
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
    if (forward || right || up) this.leave(seconds);
    else if (this.takingOff) this.takeOff();
    this.step(seconds);
    // New surroundings can mean a better frame, so place the camera again.
    if (this.world.prepare(this.current, this.roaming ? null : this.focus)) this.step(0);
    return this.current;
  }

  private step(seconds: number): void {
    if (this.roaming) {
      this.current = this.flight.update(seconds, this.movement);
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
    }
    this.current = this.world.keepOut(pose);
  }

  /** The current view as the given frame sees it. */
  poseIn(frame: CameraPose['frame']): CameraPose {
    if (this.roaming || this.turn) return rebase(this.tree, this.current, frame);
    return this.orbit.poseIn(frame);
  }
}
