import { Matrix4, Quaternion, Vector3, type Points } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { pixelsPerRadian, SUN_IN_GALAXY, type CameraPose, type Frame, type ViewState } from '@universe/engine';
import { VIEWPORT } from '../../engine/test/gpu';
import { STEPS, Stars, SUN_RADIUS, type StarNode, type StarRef } from '../src';
import { testStars } from './support';

let stars: Stars;
beforeAll(async () => {
  stars = await testStars();
}, 30_000);

const fromSun = (star: StarRef) => stars.position(star).distanceTo(SUN_IN_GALAXY);
const nodes = () => (stars as unknown as { byKey: Map<string, StarNode> }).byKey;

function viewFrom(position: Vector3, orientation = new Quaternion()): ViewState {
  const local: CameraPose = { frame: null as unknown as Frame, position, orientation };
  return { pose: local, local, viewport: VIEWPORT, pixelsPerRadian: pixelsPerRadian(VIEWPORT) } as ViewState;
}

function lookingAlong(direction: Vector3): Quaternion {
  return new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(new Vector3(), direction, new Vector3(0, 0, 1)));
}

describe('the star catalogue', () => {
  it('has ten million stars, brightest first, each inside its own cube', () => {
    let count = 0;
    for (const node of nodes().values()) {
      count += node.count;
      expect(node.words!.length, node.key).toBe(node.count * 3);
      const sample = node.count ? [0, node.count >> 1, node.count - 1] : [];
      const magnitudes = sample.map((i) => node.magnitude(i));
      expect(magnitudes, node.key).toEqual([...magnitudes].sort((a, b) => a - b));
      for (const i of sample) expect(node.distanceTo(node.position(i)), node.key).toBe(0);
    }
    expect(count).toBeGreaterThan(9.99e6);
    expect(count).toBeLessThanOrEqual(1e7);
  });

  it('puts well-known stars at their measured distances', () => {
    const known = { Sirius: 2.64, 'Proxima Centauri': 1.3, Procyon: 3.51, Vega: 7.68, Altair: 5.13, Fomalhaut: 7.7, Pollux: 10.36, Arcturus: 11.26, Capella: 13.12, Aldebaran: 20.43 };
    for (const [name, parsecs] of Object.entries(known)) {
      const distance = fromSun(stars.named(name)!);
      expect(Math.abs(distance / parsecs - 1), `${name} at ${distance.toFixed(2)} pc`).toBeLessThan(0.03);
    }
  });

  it('works out sizes and temperatures close to measured ones', () => {
    // Suns, then kelvin. Cool giants are the least certain.
    const known = {
      Sirius: [1.71, 9940],
      Vega: [2.6, 9600],
      Altair: [1.8, 7700],
      Procyon: [2.05, 6550],
      Pollux: [9.06, 4810],
      Arcturus: [25.4, 4290],
      Aldebaran: [45.1, 3900],
      "Barnard's Star": [0.187, 3195],
      'Proxima Centauri': [0.154, 2990],
    };
    for (const [name, [suns, kelvin]] of Object.entries(known)) {
      const facts = stars.facts(stars.named(name)!);
      const ratio = facts.radiusMetres / SUN_RADIUS / suns!;
      expect(Math.abs(Math.log(ratio)), `size of ${name}, ${ratio.toFixed(2)} times the measured one`).toBeLessThan(Math.log(1.4));
      expect(Math.abs(facts.kelvin / kelvin! - 1), `temperature of ${name}`).toBeLessThan(0.13);
    }
  });

  it('names a star by its proper name or else its catalogue number', async () => {
    expect(await stars.nameOf(stars.named('Vega')!)).toBe('Vega');
    const names = await Promise.all([20, 40, 60].map((x) => stars.nameOf(stars.nearest(SUN_IN_GALAXY.clone().add(new Vector3(x, 7, 3))).star!)));
    for (const name of names) expect(name).toMatch(/^(Gaia DR4 \d{10,19}|Hipparcos \d{1,6})$/);
    expect(new Set(names).size).toBe(3);
  });
});

describe('finding stars', () => {
  it('knows the nearest star to the Sun, and agrees with a plain search elsewhere', () => {
    const { star, distance } = stars.nearest(SUN_IN_GALAXY);
    expect(stars.properName(star!)).toBe('Proxima Centauri');
    expect(distance).toBeCloseTo(1.3, 2);

    const at = new Vector3();
    for (const offset of [new Vector3(12, -30, 5), new Vector3(300, 200, -40), new Vector3(-3000, 2500, 700)]) {
      const eye = SUN_IN_GALAXY.clone().add(offset);
      let nearest = Infinity;
      for (const node of nodes().values()) {
        if (node.distanceTo(offset) > nearest) continue;
        for (let i = 0; i < node.count; i++) nearest = Math.min(nearest, node.position(i, at).distanceTo(offset));
      }
      expect(stars.nearest(eye).starDistance / nearest).toBeCloseTo(1, 6);
    }
  });

  it('picks the bright star under the pointer, not a fainter one beside it', () => {
    for (const name of ['Sirius', 'Rigel', 'Antares']) {
      const direction = stars.position(stars.named(name)!).sub(SUN_IN_GALAXY);
      const view = viewFrom(SUN_IN_GALAXY.clone(), lookingAlong(direction));
      stars.update(view);
      const picked = stars.pick(view.local, VIEWPORT, VIEWPORT.width / 2 + 3, VIEWPORT.height / 2 - 2, 14);
      expect(stars.properName(picked!)).toBe(name);
    }
  });

  it('sends only visible stars to be drawn near the Sun, and misses none', () => {
    const visible = (eye: Vector3) => {
      const at = new Vector3();
      let count = 0;
      for (const node of nodes().values()) {
        for (let i = 0; i < node.count; i++) {
          if (node.magnitude(i) > 8.6 - 5 * Math.log10(node.distanceTo(eye) / 10 || 1e-9)) break;
          if (node.magnitude(i) + 5 * Math.log10(node.position(i, at).distanceTo(eye) / 10) < 8.6) count++;
        }
      }
      return count;
    };
    /** Stars handed over, all round, that the shader would show. */
    const drawn = (eye: Vector3) => {
      const shown = new Set<string>();
      let sent = 0;
      for (const direction of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0.01, 0, 1], [0.01, 0, -1]] as const) {
        const view = viewFrom(SUN_IN_GALAXY.clone().add(eye), lookingAlong(new Vector3(...direction)));
        // Wide enough for six views to cover the whole sky.
        stars.update({ ...view, viewport: { width: 2000, height: 2000, fovY: Math.PI / 2 }, pixelsPerRadian: 1000 });
        sent = Math.max(sent, stars.drawnCount);
        const { tiles } = stars as unknown as { tiles: Map<StarNode, { points: Points }> };
        for (const [node, { points }] of tiles) {
          if (!points.visible) continue;
          const { index, drawRange } = points.geometry;
          for (let n = 0; n < (index?.count ?? drawRange.count); n++) {
            const i = index?.getX(n) ?? n;
            if (node.magnitude(i) + 5 * Math.log10(node.position(i).distanceTo(eye) / 10) < 8.6) shown.add(`${node.key}-${i}`);
          }
        }
      }
      return { shown: shown.size, sent };
    };
    // At the Sun, at the edge of its region, and just outside, where every star is sent.
    const [at, edge, outside] = [0, 0.019, 0.021].map((parsecs) => new Vector3(parsecs, 0, 0));
    const results = [at!, edge!, outside!].map((eye) => ({ visible: visible(eye), ...drawn(eye) }));
    console.info(results.map(({ shown, sent }) => `${shown} stars visible, up to ${sent} sent`).join('; '));
    for (const { visible: expected, shown } of results) expect(shown).toBe(expected);
    expect(results[0]!.sent).toBeLessThan(results[2]!.sent / 3);
  });

  it('never draws more stars than the graphics card can take', () => {
    for (const parsecs of [0, 10, 300, 1000, 3000, 1e4, 5e4]) {
      for (const direction of [new Vector3(1, 0, 0), new Vector3(0, 0, 1)]) {
        const view = viewFrom(SUN_IN_GALAXY.clone().addScaledVector(direction, parsecs), lookingAlong(direction.clone().negate()));
        stars.update(view);
        expect(stars.drawnCount, `${parsecs} pc away`).toBeGreaterThan(1000);
        expect(stars.drawnCount, `${parsecs} pc away`).toBeLessThanOrEqual(600_000);
      }
    }
  });
});

it('keeps a star steady while flying right up to it', () => {
  const f = Math.fround;
  const scale = pixelsPerRadian(VIEWPORT);
  const star = stars.named('Vega')!;
  const node = nodes().get(star.key)!;
  const target = stars.position(star).sub(SUN_IN_GALAXY);
  const step = node.size / STEPS;
  const place = [0, 1, 2].map((i) => node.words![star.index * 3 + i]! & (STEPS - 1));
  for (const parsecs of [100, 1, 1e-2, 1e-4, 1e-6]) {
    let last: { x: number; y: number } | null = null;
    for (let turn = 0; turn < 20; turn++) {
      const eye = target.clone().add(new Vector3(parsecs, turn * parsecs * 1e-3, 0));
      const orientation = lookingAlong(new Vector3(-1, 0.1, 0.05));
      const exact = target.clone().sub(eye).applyQuaternion(orientation.clone().conjugate());
      // The same sums as the shader, each rounded to 32 bits.
      const steps = eye.clone().sub(node.corner).divideScalar(step);
      const away = place.map((whole, i) => {
        const at = steps.getComponent(i);
        const part = f(0.5 - f(at - Math.floor(at)));
        return f(f(f(whole - f(Math.floor(at))) + part) * f(step));
      });
      const turned = new Matrix4().makeRotationFromQuaternion(orientation.clone().conjugate()).elements.map(f);
      const [x, y, z] = [0, 1, 2].map((row) => f(f(f(turned[row]! * away[0]!) + f(turned[row + 4]! * away[1]!)) + f(turned[row + 8]! * away[2]!)));
      const error = { x: (x! / -z! - exact.x / -exact.z) * scale, y: (y! / -z! - exact.y / -exact.z) * scale };
      expect(Math.hypot(error.x, error.y), `${parsecs} pc away`).toBeLessThan(0.1);
      if (last) expect(Math.hypot(error.x - last.x, error.y - last.y)).toBeLessThan(0.1);
      last = error;
    }
  }
});

it('carries on without stars when their files are missing', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const missing = async () => Promise.reject(new Error('404'));
  const none = new Stars({ index: missing, names: missing, tile: missing, ids: missing }, SUN_IN_GALAXY);
  await none.load();
  expect(none.busy).toBe(false);
  none.update(viewFrom(SUN_IN_GALAXY.clone()));
  expect(none.nearest(SUN_IN_GALAXY)).toEqual({ star: null, distance: Infinity, starDistance: Infinity });
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
});
