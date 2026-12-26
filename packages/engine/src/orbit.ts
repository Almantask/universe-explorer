import { Matrix4, Quaternion, Vector3 } from 'three';
import { chooseFrame, type CameraPose } from './camera';
import type { Frame, FrameTree } from './frames';

/** A point fixed in a frame. */
export interface Anchor {
  frame: Frame;
  position: Vector3;
}

/**
 * Which way counts as "level" over a range of distances. Between stops the
 * horizon turns smoothly from one to the next: local ground when near a house,
 * the plane of the Solar System further out, then the plane of the galaxy.
 */
export interface HorizonStop {
  /** What it holds still against. It may turn, as planets do. */
  frame: Frame;
  /** Rotates level axes (z up) into that frame. Without it, the frame's own axes are level. */
  axes?: Quaternion;
  /** Range of log10(distance in metres) over which this horizon applies fully. */
  from: number;
  to: number;
}

/**
 * Keeps the camera in front of a point set into a wall, such as a door. Up
 * close the turn is limited to `halfWidth` radians either side of straight on;
 * further away it is free. Distances are log10 of metres.
 */
export interface FrontOptions {
  halfWidth: number;
  fullBelow: number;
  freeAbove: number;
}

/** Something to turn and zoom around. */
export interface Focus {
  name: string;
  anchor: Anchor;
  /** In order of increasing distance. */
  horizons: HorizonStop[];
  /** Closest approach, as log10 of metres. */
  minLog: number;
  /** The focus is on the ground, so the camera must stay above the horizon when close. */
  aboveGround?: boolean;
  front?: FrontOptions;
  /** The lowest pitch from which nothing nearby is in the way, for a yaw and a log distance. */
  lowestPitch?: (yaw: number, log: number) => number;
  /** The same for the highest. */
  highestPitch?: (yaw: number, log: number) => number;
  /** From below this log distance on there is no ground any more, so it can be seen from all sides. */
  freeBelow?: number;
  /** Too small to walk away from. Movement keys first back away to this log distance. */
  roamFrom?: number;
}

export const MAX_LOG = 27;
const MIN_PITCH_ABOVE_GROUND = 0.06;
const MAX_PITCH = Math.PI / 2 - 0.02;
/** Limits go within so many decades. */
const FREE_WITHIN = 0.5;
/** How quickly the view catches up with the requested zoom, per second. */
const FOLLOW_RATE = 9;

/** Where a frame was and how it was turned at some moment, within its parent. */
export interface Rest {
  origin: Vector3;
  turn: Quaternion;
}

/** The path of a planet is in view from this much further away than it is wide, in decades, and the view has settled on it after so many more. */
const PATH_IN_VIEW = 0.2;
const PATH_WITHIN = 0.6;

/**
 * Turns and zooms around a focus. Distance is stored as a logarithm, so one
 * input step changes it by the same percentage at every scale.
 */
export class Orbit {
  private readonly tree: FrameTree;
  /**
   * How a frame stood before time was sped up. The view holds still against that, or a planet would swing the
   * camera around with every day that goes by. Null where only the present counts.
   */
  rest: ((frame: Frame, log: number) => Rest | null) | null = null;
  private log = MAX_LOG;
  private goalLog = MAX_LOG;
  private frame: Frame;
  focus: Focus;
  yaw = 0;
  pitch = 0.5;

  constructor(tree: FrameTree, focus: Focus) {
    this.tree = tree;
    this.focus = focus;
    this.frame = tree.root;
  }

  /** log10 of the distance to the focus, in metres. */
  get logDistance(): number {
    return this.log;
  }

  /** The same for where the zoom is heading. */
  get goal(): number {
    return this.goalLog;
  }

  get distanceMetres(): number {
    return 10 ** this.log;
  }

  /** The angles in use, after keeping clear of walls and the ground. */
  get angles(): { yaw: number; pitch: number } {
    return { yaw: this.limitedYaw(), pitch: this.limitedPitch(this.pitch) };
  }

  /** Zoom by a number of decades; negative moves closer. */
  zoomBy(decades: number): void {
    this.zoomTo(this.goalLog + decades);
  }

  zoomTo(logDistance: number): void {
    this.goalLog = Math.min(MAX_LOG, Math.max(this.focus.minLog, logDistance));
  }

  /** Go there at once, with no easing. */
  jumpTo(logDistance: number): void {
    this.zoomTo(logDistance);
    this.log = this.goalLog;
  }

  turnBy(yaw: number, pitch: number): void {
    this.yaw = wrapAngle(this.yaw + yaw);
    this.pitch = this.limitedPitch(this.limitedPitch(this.pitch) + pitch);
  }

  /** Start orbiting a new focus from wherever the camera is now. */
  attach(pose: CameraPose, focus: Focus): void {
    this.focus = focus;
    this.frame = pose.frame;
    const { tree } = this;
    const metresNow = pose.position.distanceTo(tree.transformPoint(focus.anchor.frame, pose.frame, focus.anchor.position)) * pose.frame.metresPerUnit;
    this.log = Math.log10(Math.max(metresNow, 1e-20));
    const offset = pose.position.clone().sub(this.anchorIn(pose.frame));
    const metres = Math.max(offset.length() * pose.frame.metresPerUnit, 10 ** focus.minLog);
    this.log = this.goalLog = Math.min(MAX_LOG, Math.log10(metres));
    this.lookFrom(offset.applyQuaternion(tree.rotation(pose.frame, tree.root)), this.log);
  }

  /** Swing round to one side of the focus: `side` points from it to the camera, along the root frame's axes, at a log distance. */
  lookFrom(side: Vector3, log: number): void {
    const offset = side.clone().applyQuaternion(this.horizon(log).conjugate()).normalize();
    this.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, Math.asin(Math.min(1, Math.max(-1, offset.z)))));
    this.yaw = Math.atan2(offset.x, -offset.y);
  }

  update(seconds: number): CameraPose {
    const gap = this.goalLog - this.log;
    this.log = Math.abs(gap) < 1e-5 ? this.goalLog : this.log + gap * (1 - Math.exp(-FOLLOW_RATE * seconds));
    return this.pose();
  }

  /**
   * The current view, in the frame it belongs in. Each frame tried gets a
   * freshly computed pose rather than a converted one: after a long jump the
   * old frame's coordinates can be too coarse, by tens of kilometres, to place
   * the camera.
   */
  pose(): CameraPose {
    let pose = this.poseIn(this.frame);
    for (;;) {
      const frame = chooseFrame(this.tree, pose);
      if (frame === pose.frame) break;
      pose = this.poseIn(frame);
    }
    this.frame = pose.frame;
    return pose;
  }

  /**
   * The current view computed directly in the given frame. The offset from the
   * focus keeps full relative precision at any distance, so this does not
   * depend on which frames the camera passed through to get here.
   */
  poseIn(frame: Frame): CameraPose {
    const { tree } = this;
    const { yaw, pitch } = this.angles;
    const cos = Math.cos(pitch);
    const offset = new Vector3(cos * Math.sin(yaw), -cos * Math.cos(yaw), Math.sin(pitch));
    const up = new Vector3(0, 0, 1);

    const toFrame = tree.rotation(tree.root, frame).multiply(this.horizon(this.log));
    offset.applyQuaternion(toFrame);
    up.applyQuaternion(toFrame);

    const orientation = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(offset, new Vector3(), up));
    const position = this.anchorIn(frame).addScaledVector(offset, this.distanceMetres / frame.metresPerUnit);
    return { frame, position, orientation };
  }

  /** What the view turns around, in a frame. */
  private anchorIn(frame: Frame): Vector3 {
    const { tree } = this;
    const { anchor } = this.focus;
    const held = this.holding(anchor.frame);
    if (!held) return tree.transformPoint(anchor.frame, frame, anchor.position);
    const { outer, middle, turn } = held;
    const at = anchor.position.clone().multiplyScalar(anchor.frame.metresPerUnit / outer.metresPerUnit).applyQuaternion(turn);
    return tree.transformPoint(outer, frame, at.add(middle));
  }

  /** Where the view takes a frame to be and how it takes it to be turned, seen from the outermost frame around it that has moved. Null if none has. */
  private holding(frame: Frame): { outer: Frame; middle: Vector3; turn: Quaternion } | null {
    const { rest } = this;
    if (!rest) return null;
    const chain: { frame: Frame; before: Rest | null }[] = [];
    for (let f = frame; f.parent; f = f.parent) chain.unshift({ frame: f, before: rest(f, this.log) });
    const moved = chain.slice(chain.findIndex(({ before }) => before));
    if (!moved[0]?.before) return null;
    const outer = moved[0].frame.parent!;
    const middle = new Vector3();
    const now = new Quaternion();
    const turn = new Quaternion();
    for (const { frame: f, before } of moved) {
      const scale = f.parent!.metresPerUnit / outer.metresPerUnit;
      const away = f.originInParent.clone().applyQuaternion(now).multiplyScalar(scale);
      const was = (before?.origin ?? f.originInParent).clone().applyQuaternion(turn).multiplyScalar(scale);
      // The view goes along with a planet until its whole path is in view. From then on the planet moves along that.
      const wide = Math.log10(was.length() * outer.metresPerUnit) + PATH_IN_VIEW;
      middle.add(away.lerp(was, smoothstep((this.log - wide) / PATH_WITHIN)));
      now.multiply(f.orientationInParent);
      turn.multiply(before?.turn ?? f.orientationInParent);
    }
    return { outer, middle, turn };
  }

  private limitedPitch(pitch: number): number {
    const highest = Math.min(MAX_PITCH, this.focus.highestPitch?.(this.limitedYaw(), this.log) ?? MAX_PITCH);
    const lowest = this.lowestPitch();
    const free = this.freedom;
    return Math.min(highest + (MAX_PITCH - highest) * free, Math.max(lowest + (-MAX_PITCH - lowest) * free, pitch));
  }

  /** From 0 to 1, how far everything that limits the view has been left behind, on the way into something very small. */
  private get freedom(): number {
    const { freeBelow } = this.focus;
    return freeBelow === undefined ? 0 : smoothstep((freeBelow - this.log) / FREE_WITHIN);
  }

  private lowestPitch(): number {
    const { aboveGround, horizons } = this.focus;
    if (!aboveGround) return -MAX_PITCH;
    const held = horizons[0]!.to;
    const freedom = smoothstep((this.log - held) / (horizons[1]!.from - held));
    const lowest = MIN_PITCH_ABOVE_GROUND + (-MAX_PITCH - MIN_PITCH_ABOVE_GROUND) * freedom;
    return Math.min(MAX_PITCH, Math.max(lowest, this.focus.lowestPitch?.(this.limitedYaw(), this.log) ?? lowest));
  }

  private limitedYaw(): number {
    const { front } = this.focus;
    if (!front) return this.yaw;
    const freedom = Math.max(this.freedom, smoothstep((this.log - front.fullBelow) / (front.freeAbove - front.fullBelow)));
    const limited = Math.min(front.halfWidth, Math.max(-front.halfWidth, this.yaw));
    return limited + (this.yaw - limited) * freedom;
  }

  private horizon(log: number): Quaternion {
    let previous = this.focus.horizons[0]!;
    for (const next of this.focus.horizons) {
      if (log <= next.from) {
        if (next === previous) break;
        const t = (log - previous.to) / (next.from - previous.to);
        return this.axesOf(previous).slerp(this.axesOf(next), smoothstep(t));
      }
      previous = next;
      if (log <= next.to) break;
    }
    return this.axesOf(previous);
  }

  /** Turns level axes into the root frame's, as things stand now. */
  private axesOf({ frame, axes }: HorizonStop): Quaternion {
    const held = this.holding(frame);
    const turn = held ? this.tree.rotation(held.outer, this.tree.root).multiply(held.turn) : this.tree.rotation(frame, this.tree.root);
    return axes ? turn.multiply(axes) : turn;
  }
}

/** Into the range -pi to pi. */
function wrapAngle(angle: number): number {
  return angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));
}

export function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}
