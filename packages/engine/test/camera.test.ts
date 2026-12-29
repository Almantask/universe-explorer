import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { aimCamera, createCosmos, pixelsFromLine, pixelsPerRadian, projectToScreen, type CameraPose } from '../src';
import { VIEWPORT } from './gpu';
import { daylightAt } from './places';

it('measures how far a place on the screen is from a line in space', () => {
  const camera = { frame: null, position: new Vector3(1, 2, 3), orientation: new Quaternion() } as unknown as CameraPose;
  // Given in front of the camera, which looks along -z.
  const at = (x: number, y: number, z: number) => new Vector3(x, y, z).add(camera.position);
  const gap = (from: Vector3, to: Vector3, x: number, y: number) => pixelsFromLine(camera, VIEWPORT, from, to, x, y);
  const [middleX, middleY] = [VIEWPORT.width / 2, VIEWPORT.height / 2];

  expect(gap(at(-1, 0, -5), at(1, 0, -5), middleX, middleY)).toBeCloseTo(0, 9);
  expect(gap(at(-1, 0, -5), at(1, 0, -5), middleX + 30, middleY - 12)).toBeCloseTo(12, 9);
  // Past its end, the distance is to that end.
  const end = middleX + pixelsPerRadian(VIEWPORT) / 5;
  expect(gap(at(-1, 0, -5), at(1, 0, -5), end + 30, middleY + 40)).toBeCloseTo(50, 9);
  // One end behind the camera: only the part in front counts, which runs off to the right.
  expect(gap(at(1, 0, 5), at(1, 0, -5), end + 500, middleY)).toBeLessThan(1);
  expect(gap(at(1, 0, 5), at(1, 0, -5), middleX, middleY)).toBeCloseTo(end - middleX, 6);
  expect(gap(at(-1, 0, 5), at(1, 0, 5), middleX, middleY)).toBe(Infinity);
});

it('puts names and clicks where the picture is, also when its middle is lifted', () => {
  const tree = createCosmos(daylightAt({ latitude: 0, longitude: 0 }));
  const frame = tree.get('planet');
  const pose: CameraPose = { frame, position: new Vector3(2, 0, 1), orientation: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.3) };
  const at = new Vector3(0.7, -0.4, -5).applyQuaternion(pose.orientation).add(pose.position);
  const flat = projectToScreen(tree, pose, VIEWPORT, frame, at)!;
  for (const lift of [0, 137]) {
    const viewport = { ...VIEWPORT, lift };
    const { x, y } = projectToScreen(tree, pose, viewport, frame, at)!;
    expect(x).toBe(flat.x);
    expect(flat.y - y).toBe(lift);
    expect(pixelsFromLine(pose, viewport, at, at, x, y)).toBeCloseTo(0, 6);
    // What the graphics card makes of it.
    const camera = new PerspectiveCamera((viewport.fovY * 180) / Math.PI, viewport.width / viewport.height, 0.1, 100);
    aimCamera(camera, viewport);
    const drawn = new Vector3(0.7, -0.4, -5).applyMatrix4(camera.projectionMatrix);
    expect(((drawn.x + 1) / 2) * viewport.width).toBeCloseTo(x, 6);
    expect(((1 - drawn.y) / 2) * viewport.height).toBeCloseTo(y, 6);
  }
});
