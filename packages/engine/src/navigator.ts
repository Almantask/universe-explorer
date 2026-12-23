import { Quaternion, Vector3 } from 'three';
import { rebase, settle, type CameraPose } from './camera';
import { Flight, type Movement, type World } from './flight';
import type { FrameTree } from './frames';
import { MAX_LOG, Orbit, smoothstep, type Focus } from './orbit';

/** Seconds taken to turn towards a new focus. */
const TURN_SECONDS = 0.7;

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
  private current: CameraPose;
  /**
   * Eases into orbiting: where the view pointed, and how far the camera was from
   * where orbiting would put it. Root axes, metres.
   */
  private turn: { from: Quaternion; shift: Vector3; elapsed: number } | null = null;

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
    if (this.roaming) this.flight.dolly(decades);
    else this.orbit.zoomBy(decades);
  }

  /** Zoom to a distance from the focus, picking it up again if roaming. */
  zoomTo(logDistance: number): void {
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

  /** Let go of the focus and move freely. */
  roam(): void {
    if (this.roaming) return;
    this.flight.begin({ ...this.current, position: this.current.position.clone(), orientation: this.current.orientation.clone() });
    this.turn = null;
    this.roaming = true;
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
    const { focus, yaw, pitch } = this.home;
    this.orbit.attach(this.current, focus);
    this.orbit.yaw = yaw;
    this.orbit.pitch = pitch;
    this.easeIn();
    this.orbit.zoomTo(logDistance);
  }

  /** Switch to orbiting without a visible jump. */
  private easeIn(): void {
    const { tree, current } = this;
    const toRoot = tree.rotation(current.frame, tree.root);
    const shift = current.position.clone().sub(this.orbit.poseIn(current.frame).position);
    this.turn = {
      from: toRoot.clone().multiply(current.orientation),
      shift: shift.multiplyScalar(current.frame.metresPerUnit).applyQuaternion(toRoot),
      elapsed: 0,
    };
    this.roaming = false;
  }

  update(seconds: number): CameraPose {
    const { forward, right, up } = this.movement;
    if (forward || right || up) this.roam();
    this.step(seconds);
    // New surroundings can mean a better frame, so place the camera again.
    if (this.world.prepare(this.current)) this.step(0);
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
      pose.position.addScaledVector(
        this.turn.shift.clone().applyQuaternion(fromRoot),
        (1 - share) / pose.frame.metresPerUnit,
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
