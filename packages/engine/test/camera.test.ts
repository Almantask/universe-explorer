import { Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { pixelsFromLine, pixelsPerRadian, type CameraPose } from '../src';
import { VIEWPORT } from './gpu';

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
