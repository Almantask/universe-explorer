import { Matrix4, Vector3 } from 'three';
import { frameToView, pixelsPerRadian, rebase, type CameraPose, type Frame, type FrameTree, type Viewport } from '../src';

export const VIEWPORT: Viewport = { width: 1920, height: 1080, fovY: Math.PI / 3 };

export interface Pixel {
  x: number;
  y: number;
}

/**
 * Reproduces what the graphics card computes: matrices multiplied in 64-bit,
 * then the result, the vertex and every intermediate sum rounded to 32-bit.
 */
export function gpuProject(
  tree: FrameTree,
  pose: CameraPose,
  frame: Frame,
  owner: Frame,
  tileCentre: Vector3,
  vertex: Vector3,
): Pixel | null {
  const local = rebase(tree, pose, frame);
  const modelView = frameToView(local, frame.metresPerUnit / owner.metresPerUnit).multiply(
    new Matrix4().makeTranslation(tileCentre.x, tileCentre.y, tileCentre.z),
  );
  return multiply32(modelView, vertex);
}

/** The mistake this engine avoids: rotate in 32-bit with coordinates measured from the planet's centre. */
export function naiveProject(tree: FrameTree, pose: CameraPose, frame: Frame, point: Vector3): Pixel | null {
  return multiply32(frameToView(rebase(tree, pose, frame), 1), point);
}

/** The exact answer, in 64-bit throughout. */
export function exactProject(tree: FrameTree, pose: CameraPose, frame: Frame, tileCentre: Vector3, vertex: Vector3): Pixel | null {
  const camera = rebase(tree, pose, frame);
  const rounded = new Vector3(Math.fround(vertex.x), Math.fround(vertex.y), Math.fround(vertex.z));
  const view = tileCentre.clone().sub(camera.position).add(rounded).applyQuaternion(camera.orientation.conjugate());
  return toPixel(view.x, view.y, view.z);
}

function multiply32(matrix: Matrix4, v: Vector3): Pixel | null {
  const f = Math.fround;
  const m = matrix.elements.map(f);
  const [x, y, z] = [f(v.x), f(v.y), f(v.z)];
  const row = (i: number) => f(f(f(f(m[i]! * x) + f(m[i + 4]! * y)) + f(m[i + 8]! * z)) + m[i + 12]!);
  return toPixel(row(0), row(1), row(2));
}

function toPixel(x: number, y: number, z: number): Pixel | null {
  if (z >= 0) return null;
  const scale = pixelsPerRadian(VIEWPORT);
  return { x: VIEWPORT.width / 2 + (x / -z) * scale, y: VIEWPORT.height / 2 - (y / -z) * scale };
}

export function onScreen(p: Pixel | null): p is Pixel {
  return p !== null && p.x >= 0 && p.x <= VIEWPORT.width && p.y >= 0 && p.y <= VIEWPORT.height;
}

export function pixelGap(a: Pixel, b: Pixel): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
