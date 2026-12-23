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
}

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
  return {
    x: viewport.width / 2 + (view.x / -view.z) * scale,
    y: viewport.height / 2 - (view.y / -view.z) * scale,
    distanceMetres,
  };
}
