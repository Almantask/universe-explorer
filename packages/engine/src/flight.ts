import { Quaternion, Vector3 } from 'three';
import { settle, type CameraPose } from './camera';
import type { FrameTree } from './frames';
import { smoothstep, type Focus } from './orbit';

/** What the camera can find out about, and must respect in, the space around it. */
export interface World {
  /**
   * Bring nearby things into being and drop distant ones. `focus` is what the
   * camera turns around, if anything. Returns true if the frames changed,
   * or that has moved.
   */
  prepare(pose: CameraPose, focus: Focus | null): boolean;
  /** Metres to the surface of the nearest object. */
  clearance(pose: CameraPose): number;
  /** The nearest solid ground, or null in open space. */
  ground(pose: CameraPose): Ground | null;
  /** Move the camera out of anything solid. Returns the pose unchanged if it is clear. */
  keepOut(pose: CameraPose): CameraPose;
}

export interface Ground {
  /** Straight up, in the pose's frame. */
  up: Vector3;
  /** Metres between the camera and the surface. */
  altitude: number;
  /** Radius of the planet, in metres. */
  radius: number;
  /** Eye height when standing here, or null if this cannot be stood on. */
  eyeHeight: number | null;
}

/** Each from -1 to 1. */
export interface Movement {
  forward: number;
  right: number;
  up: number;
  fast: boolean;
}

/** Distance covered per second, as a multiple of the distance to the nearest object. */
const FLY_RATE = 1.2;
const WALK_SPEED = 4;
const FAST = 4;
/** Never cover more than this share of the free space in one step, so nothing is flown through. */
const MAX_STEP = 0.5;
/** Farthest the camera may go from the middle of the universe, in metres. */
const EDGE = 1.5e27;
const MAX_TILT = 1.54;
/** Walking off anything higher than this, in metres, is flying. */
const MAX_DROP = 2.5;
/** Being pushed clear of a wall may add this much to a step, as a share of it. More than that means there is no room. */
const MAX_DETOUR = 1.5;
/** After landing, the view rises to just below the horizon, unless the user turns it. */
const WALKING_TILT = -0.06;

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);

/** Free movement in any direction, at a speed that suits the surroundings. */
export class Flight {
  private readonly tree: FrameTree;
  private readonly world: World;
  /** Movement keys, eased so starts and stops are gentle. */
  private readonly eased = new Vector3();
  pose: CameraPose;
  walking = false;
  /** Whether touching the ground starts walking. A ship hovers over it instead. */
  lands = true;
  private lookingUp = false;

  constructor(tree: FrameTree, world: World, pose: CameraPose) {
    this.tree = tree;
    this.world = world;
    this.pose = pose;
  }

  /** Take over from another way of moving. */
  begin(pose: CameraPose): void {
    this.pose = pose;
    this.eased.set(0, 0, 0);
    this.walking = false;
    this.lookingUp = false;
  }

  get moving(): boolean {
    return this.eased.lengthSq() > 1e-6;
  }

  /** Which way it moves along the camera's axes, as a share of full speed. */
  get pace(): Vector3 {
    return new Vector3(this.eased.x, this.eased.y, -this.eased.z);
  }

  /** Turn the view. Positive yaw turns left, positive pitch looks up. */
  lookBy(yaw: number, pitch: number): void {
    this.lookingUp = false;
    const { orientation } = this.pose;
    const ground = this.world.ground(this.pose);
    const level = ground ? groundInfluence(ground) : 0;
    const axis = new Vector3(0, 1, 0).applyQuaternion(orientation);
    if (ground) axis.lerp(ground.up, level).normalize();
    orientation.premultiply(new Quaternion().setFromAxisAngle(axis, yaw));

    let tilt = pitch;
    if (ground && level > 0.5) {
      const current = Math.asin(clamp(forwardOf(orientation).dot(ground.up), -1, 1));
      tilt = clamp(current + pitch, -MAX_TILT, MAX_TILT) - current;
    }
    orientation.multiply(new Quaternion().setFromAxisAngle(X, tilt)).normalize();
  }

  /** Move along the line of sight by a share of the free space ahead, as scrolling does. */
  dolly(decades: number): void {
    const free = this.world.clearance(this.pose);
    const metres = decades < 0 ? free * (1 - 10 ** decades) : -free * (10 ** Math.min(decades, 0.3) - 1);
    this.walking = false;
    this.travel(forwardOf(this.pose.orientation).multiplyScalar(metres));
  }

  update(seconds: number, movement: Movement): CameraPose {
    // The frame the camera was in may be gone, or a better one may have appeared.
    this.pose = settle(this.tree, this.pose);
    const wanted = new Vector3(movement.right, movement.up, movement.forward).clampLength(0, 1);
    this.eased.lerp(wanted, 1 - Math.exp(-10 * seconds));
    if (wanted.lengthSq() === 0 && this.eased.lengthSq() < 1e-6) this.eased.set(0, 0, 0);

    const { orientation } = this.pose;
    const ground = this.world.ground(this.pose);
    if (movement.up > 0) this.walking = false;

    if (this.eased.lengthSq() > 0) {
      const boost = movement.fast ? FAST : 1;
      const direction = this.direction(orientation, ground, movement.up > 0);
      let speed = WALK_SPEED * boost;
      if (this.walking && ground) {
        // Walk where you are facing, along the ground, even while looking up or down.
        const strength = direction.length();
        direction.projectOnPlane(ground.up);
        if (direction.lengthSq() > 0) direction.setLength(strength);
      } else {
        const free = this.world.clearance(this.pose);
        speed = Math.max(speed, Math.min(free * FLY_RATE * boost, (free * MAX_STEP) / Math.max(seconds, 1e-3)));
      }
      this.travel(direction.multiplyScalar(speed * seconds));
    }
    this.level(seconds);
    if (this.lookingUp) this.raiseView(seconds);
    return this.pose;
  }

  /** Landing usually means looking down at the ground: bring the street into view instead. */
  private raiseView(seconds: number): void {
    const ground = this.walking ? this.world.ground(this.pose) : null;
    const { orientation } = this.pose;
    const gap = ground ? WALKING_TILT - Math.asin(clamp(forwardOf(orientation).dot(ground.up), -1, 1)) : 0;
    if (gap < 0.005) this.lookingUp = false;
    else orientation.multiply(new Quaternion().setFromAxisAngle(X, gap * (1 - Math.exp(-3 * seconds)))).normalize();
  }

  /** Which way the keys point, in the current frame. */
  private direction(orientation: Quaternion, ground: Ground | null, rising: boolean): Vector3 {
    const ahead = new Vector3(this.eased.x, 0, -this.eased.z).applyQuaternion(orientation);
    const up = new Vector3(0, 1, 0).applyQuaternion(orientation);
    if (ground) {
      // Near a planet, up means away from the ground, wherever the camera points.
      const influence = groundInfluence(ground);
      up.lerp(ground.up, influence).normalize();
      // Going up wins over flying into the ground, so taking off works while looking down.
      if (rising && influence > 0.5 && ahead.dot(ground.up) < 0) ahead.projectOnPlane(ground.up);
    }
    return ahead.addScaledVector(up, this.eased.y);
  }

  /** Move by a vector in metres along the current frame's axes. */
  private travel(metres: Vector3): void {
    const before = this.world.ground(this.pose);
    const { pose } = this;
    const position = pose.position.clone().addScaledVector(metres, 1 / pose.frame.metresPerUnit);
    const limit = EDGE / pose.frame.metresPerUnit;
    if (!pose.frame.parent && position.length() > limit) position.setLength(limit);
    let next: CameraPose = { ...pose, position, orientation: pose.orientation.clone() };
    const clear = this.world.keepOut(next);
    // Too tight to squeeze through: stop, instead of hopping to the nearest open space.
    // Someone already inside something, such as a building that has just loaded, still gets out.
    if (clear !== next && this.metresBetween(pose, clear) > metres.length() * MAX_DETOUR) {
      // Standing still can already be a rounding error below eye height, so allow a centimetre.
      if (this.metresBetween(pose, this.world.keepOut(pose)) < 0.01) return;
    }
    next = this.stand(clear);

    // Going round a planet turns "up", so turn the view with it and the horizon stays put.
    const after = this.world.ground(next);
    if (before && after) {
      const turn = new Quaternion().setFromUnitVectors(before.up, after.up);
      next.orientation.premultiply(new Quaternion().slerp(turn, groundInfluence(after))).normalize();
    }
    this.pose = settle(this.tree, next);
  }

  private metresBetween(a: CameraPose, b: CameraPose): number {
    return this.tree.transformPoint(b.frame, a.frame, b.position).distanceTo(a.position) * a.frame.metresPerUnit;
  }

  /** Touching the ground starts walking; walking keeps the eyes at a steady height. */
  private stand(pose: CameraPose): CameraPose {
    const ground = this.world.ground(pose);
    if (!ground || ground.eyeHeight === null || !this.lands) {
      this.walking = false;
      return pose;
    }
    if (!this.walking && ground.altitude <= ground.eyeHeight * 1.001) this.walking = this.lookingUp = true;
    if (!this.walking) return pose;
    const drop = ground.altitude - ground.eyeHeight;
    if (drop > MAX_DROP) {
      this.walking = false;
      return pose;
    }
    return { ...pose, position: pose.position.clone().addScaledVector(ground.up, -drop / pose.frame.metresPerUnit) };
  }

  /** Bring the horizon level when near a planet. */
  private level(seconds: number): void {
    const ground = this.world.ground(this.pose);
    if (!ground) return;
    const { orientation } = this.pose;
    const up = ground.up.clone().applyQuaternion(orientation.clone().conjugate());
    // Looking straight up or down, there is no horizon to level.
    if (Math.hypot(up.x, up.y) < 0.02) return;
    const roll = Math.atan2(up.x, up.y);
    if (Math.abs(roll) < 1e-6) return;
    const share = groundInfluence(ground) * (1 - Math.exp(-4 * seconds));
    orientation.multiply(new Quaternion().setFromAxisAngle(Z, -roll * share)).normalize();
  }
}

/** How much a planet decides which way is up: fully when close, not at all from afar. */
function groundInfluence({ altitude, radius }: Ground): number {
  return 1 - smoothstep((altitude / radius - 0.3) / 2.7);
}

function forwardOf(orientation: Quaternion): Vector3 {
  return new Vector3(0, 0, -1).applyQuaternion(orientation);
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}
