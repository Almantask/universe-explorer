import { Data3DTexture, InstancedMesh, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { airUniforms } from '../src/pastScenes/air';
import { animalAt, ASHLAND, BANK, BURROW, dustAt, EMBER, fernShoot, gloomAt, growsAt, inTheAsh, LANDS, PICKS, QUARTZ, SEED, smallFace, treads } from '../src/pastScenes/ashland';
import { BODIES } from '../src/pastScenes/beasts';
import { dustGrains } from '../src/pastScenes/dustGrains';
import { Survivor } from '../src/pastScenes/small';

const MOMENTS = Array.from({ length: 501 }, (_, i) => i / 500);
const color = () => new Vector3() as never;
const air = airUniforms(new Data3DTexture(), { sun: [0, 0, 1], sunlight: color(), zenith: color(), horizon: color(), below: color(), haze: 0, hazeHigh: 1, clouds: 0, exposure: 1 } as never);
const glow = { glowAt: { value: new Vector3(...EMBER) }, glows: { value: 1 } };
const animal = new Survivor([], air, glow, 4);

/** Where the nose of the animal is, and where its paws would hold something. */
function animalNow(on: number) {
  const now = animalAt(on);
  animal.pose(new Vector3(now.x, now.y, treads(now.x, now.y)), 0, { ...now, blink: 0, gone: 0, going: 0, tail: 0 }, 1.7);
  return { nose: animal.nose(new Vector3()), paws: animal.held(new Vector3()) };
}

describe('The small one that gets through', () => {
  it('is one of the bodies that are made', () => {
    expect(Object.keys(BODIES)).toContain('survivor');
  });

  it('looks out of its burrow when the view gets there, and is what the view is of', () => {
    for (const share of [0.26, 0.29, 0.36, 0.38, 0.41]) {
      const { nose } = animalNow(dustAt(share));
      const [x, y, z] = smallFace(share);
      expect(nose.distanceTo(new Vector3(x, y, z)), String(share)).toBeLessThan(0.075);
      // It is out of the hole, and not in the rock beside it.
      expect(nose.x, String(share)).toBeGreaterThan(BURROW.to[0]);
    }
  });

  it('gets a flake of ash on its nose, and picks up the seed where that lies', () => {
    const before = animalNow(LANDS).nose.x;
    expect(before - animalNow(LANDS + 0.008).nose.x).toBeGreaterThan(0.01);
    const { nose } = animalNow(PICKS - 0.005);
    expect(Math.hypot(nose.x - SEED[0], nose.y - SEED[1])).toBeLessThan(0.03);
    expect(nose.z - ASHLAND.high(nose.x, nose.y)).toBeLessThan(0.03);
    // Then it sits, with its paws at its mouth.
    expect(animalAt(PICKS + 0.03).sits).toBe(1);
  });

  it('never jumps', () => {
    for (let i = 1; i < MOMENTS.length; i++) expect(Math.abs(animalAt(MOMENTS[i]!).x - animalAt(MOMENTS[i - 1]!).x), String(MOMENTS[i])).toBeLessThan(0.05);
  });
});

describe('The land under the dust', () => {
  it('is over a little before its step, so that the view can leave', () => {
    expect(dustAt(0)).toBe(0);
    expect(dustAt(0.9)).toBe(1);
    expect(growsAt(1)).toBe(1);
    expect(growsAt(0.7)).toBe(0);
  });

  it('is level where the view goes down to the grains, and has no steps', () => {
    expect(Math.abs(ASHLAND.high(0, 0))).toBeLessThan(0.0005);
    for (let i = 0; i < 400; i++) {
      const [x, y] = [0.004 * Math.cos(i) * (i / 400), 0.004 * Math.sin(i) * (i / 400)];
      expect(Math.abs(ASHLAND.high(x, y) - ASHLAND.high(x + 0.00002, y)), `${x} ${y}`).toBeLessThan(0.00003);
    }
    for (const spot of [inTheAsh, QUARTZ.at, fernShoot(0.5)]) expect(spot[2]).toBeGreaterThan(ASHLAND.high(spot[0], spot[1]) - 1e-4);
    expect(BANK.to[0]).toBeLessThan(fernShoot(0)[0]);
  });

  it('is lit by one thing at a time, so that shadows never turn round while anything throws them', () => {
    for (const on of MOMENTS) {
      const { fires, embers, sun } = gloomAt(on);
      expect(sun * fires, String(on)).toBe(0);
      expect(sun * embers, String(on)).toBe(0);
    }
  });

  it('has grains that lie on the ground, with none where the view comes along', () => {
    for (const sparing of [false, true]) {
      const group = dustGrains(air, glow, sparing);
      let many = 0;
      const [matrix, at] = [new Matrix4(), new Vector3()];
      for (const mesh of group.children as InstancedMesh[]) {
        expect(mesh.userData.until).toBeGreaterThan(0);
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          at.setFromMatrixPosition(matrix);
          const size = matrix.getMaxScaleOnAxis();
          expect(Math.abs(at.z - ASHLAND.high(at.x, at.y))).toBeLessThan(0.8 * size + 1e-6);
          // The eyes are a millimetre south of the quartz.
          if (size > 0.00006 && size < 0.005) expect(Math.hypot(at.x, at.y + 0.0012), `${at.x} ${at.y} ${size}`).toBeGreaterThan(0.6 * size);
          many++;
        }
      }
      expect(many).toBeGreaterThan(sparing ? 1500 : 4000);
    }
  }, 60_000);
});
