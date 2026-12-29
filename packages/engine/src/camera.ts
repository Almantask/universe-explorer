import { Quaternion, Vector3 } from 'three';
import type { Frame, FrameTree } from './frames';

/** Where the camera is and which way it faces, in exactly one frame. */
export interface CameraPose {
  frame: Frame;
  /** In the frame's units. */
  position: Vector3;
  /** Rotates camera axes (x right, y up, looking along -z) into the frame's axes. */
  orientation: Quaternion;
}

export interface Viewport {
  width: number;
  height: number;
  /** Vertical field of view, in radians. */
  fovY: number;
  /** By how many pixels the middle of the view is above that of the screen, because something covers the lower part of it. */
  lift?: number;
}

/** Where on the screen the view looks straight ahead, in pixels from the top left. */
export const middleOf = ({ width, height, lift = 0 }: Viewport): { x: number; y: number } => ({ x: width / 2, y: height / 2 - lift });

export function pixelsPerRadian(viewport: Viewport): number {
  return viewport.height / 2 / Math.tan(viewport.fovY / 2);
}

/** The same view expressed in another frame. */
export function rebase(tree: FrameTree, pose: CameraPose, to: Frame): CameraPose {
  return {
    frame: to,
    position: tree.transformPoint(pose.frame, to, pose.position),
    orientation: tree.rotation(pose.frame, to).multiply(pose.orientation).normalize(),
  };
}

/**
 * The frame the camera should be in. Entering is tested at a shorter distance
 * than leaving, so a camera resting on a boundary never flickers between two.
 */
export function chooseFrame(tree: FrameTree, pose: CameraPose): Frame {
  let frame = pose.frame;
  const local = new Vector3();
  const distance = (to: Frame) =>
    tree.transformPoint(pose.frame, to, pose.position, local).length() * to.metresPerUnit;

  while (frame.parent && (frame.removed || distance(frame) > frame.spec.exitMetres)) frame = frame.parent;
  for (;;) {
    const child = frame.children.find((c) => distance(c) < c.spec.enterMetres);
    if (!child) return frame;
    frame = child;
  }
}

/** Move the camera into the frame it should be in, if that has changed. */
export function settle(tree: FrameTree, pose: CameraPose): CameraPose {
  const frame = chooseFrame(tree, pose);
  return frame === pose.frame ? pose : rebase(tree, pose, frame);
}

/** Pixels between a place on the screen and a straight line between two points, in the camera's frame. Infinity if the line is behind the camera. */
export function pixelsFromLine(camera: CameraPose, viewport: Viewport, from: Vector3, to: Vector3, x: number, y: number): number {
  const toView = camera.orientation.clone().conjugate();
  const [a, b] = [from, to].map((point) => point.clone().sub(camera.position).applyQuaternion(toView)) as [Vector3, Vector3];
  if (a.z >= 0 && b.z >= 0) return Infinity;
  // Leave out the part behind the camera.
  const front = -1e-6 * Math.max(a.length(), b.length());
  if (a.z > front) a.lerp(b, (a.z - front) / (a.z - b.z));
  if (b.z > front) b.lerp(a, (b.z - front) / (b.z - a.z));
  const scale = pixelsPerRadian(viewport);
  const middle = middleOf(viewport);
  const [ax, ay, bx, by] = [a, b].flatMap((point) => [(point.x / -point.z) * scale + middle.x - x, middle.y - (point.y / -point.z) * scale - y]) as [number, number, number, number];
  const [dx, dy] = [bx - ax, by - ay];
  const length = dx * dx + dy * dy;
  const share = length > 0 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length)) : 0;
  return Math.hypot(ax + share * dx, ay + share * dy);
}

/**
 * Where a point lands on screen, in pixels from the top left, or null when it
 * is behind the camera.
 */
export function projectToScreen(
  tree: FrameTree,
  pose: CameraPose,
  viewport: Viewport,
  frame: Frame,
  point: Vector3,
): { x: number; y: number; distanceMetres: number } | null {
  const camera = rebase(tree, pose, frame);
  const view = point.clone().sub(camera.position);
  const distanceMetres = view.length() * frame.metresPerUnit;
  view.applyQuaternion(camera.orientation.conjugate());
  if (view.z >= 0) return null;
  const scale = pixelsPerRadian(viewport);
  const middle = middleOf(viewport);
  return {
    x: middle.x + (view.x / -view.z) * scale,
    y: middle.y - (view.y / -view.z) * scale,
    distanceMetres,
  };
}
