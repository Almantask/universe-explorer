import { Matrix4, Quaternion, Vector3, type Points } from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { pixelsPerRadian, SUN_IN_GALAXY, type CameraPose, type Frame, type ViewState } from '@universe/engine';
import { VIEWPORT } from '../../engine/test/gpu';
import { seededRandom } from '../../../apps/web/src/placeholder/clouds';
import { clearAway, packedStars, REDDENING, STEPS, Stars, starRadius, SUN_RADIUS, type BrightRow, type StarNode, type StarRef, type StarSource } from '../src';
import { readIds, readSearch, testStars } from './support';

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

/** Draws until everything has been sorted, as the app does over a few frames. Returns how many that took. */
function settle(view: ViewState): number {
  let [frames, limit, sent] = [0, NaN, NaN];
  for (let quiet = 0; quiet < 3 && frames < 1500; frames++) {
    stars.update(view);
    quiet = !stars.busy && stars.faintest === limit && stars.drawnCount === sent ? quiet + 1 : 0;
    [limit, sent] = [stars.faintest, stars.drawnCount];
  }
  return frames;
}

function lookingAlong(direction: Vector3): Quaternion {
  return new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(new Vector3(), direction, new Vector3(0, 0, 1)));
}

describe('the star catalogue', () => {
  it('has ten million stars, brightest first, each inside its own cube', () => {
    let count = 0;
    let added = 0;
    for (const node of nodes().values()) {
      // Faint ones that are only here for their planets.
      if (node.key.startsWith('x')) added += node.count;
      else count += node.count;
      expect(node.words!.length, node.key).toBe(node.count * 3);
      const sample = node.count ? [0, node.count >> 1, node.count - 1] : [];
      const magnitudes = sample.map((i) => node.magnitude(i));
      expect(magnitudes, node.key).toEqual([...magnitudes].sort((a, b) => a - b));
      for (const i of sample) expect(node.distanceTo(node.position(i)), node.key).toBe(0);
    }
    expect(count).toBeGreaterThan(9.99e6);
    expect(count).toBeLessThanOrEqual(1e7);
    expect(added).toBeGreaterThan(1500);
    expect(added).toBeLessThan(5000);
  });

  it('puts well-known stars at their measured distances', () => {
    const known = { Sirius: 2.64, 'Proxima Centauri': 1.3, Procyon: 3.51, Vega: 7.68, Altair: 5.13, Fomalhaut: 7.7, Pollux: 10.36, Arcturus: 11.26, Capella: 13.12, Aldebaran: 20.43 };
    for (const [name, parsecs] of Object.entries(known)) {
      const distance = fromSun(stars.named(name)!);
      expect(Math.abs(distance / parsecs - 1), `${name} at ${distance.toFixed(2)} pc`).toBeLessThan(0.03);
    }
  });

  it('works out sizes and temperatures close to measured ones', () => {
    // Suns, then kelvin: all from telescopes that together saw how wide they are. The seven of the Big Dipper come first.
    const known = {
      Dubhe: [26.9, 4650],
      Merak: [2.81, 9377],
      Phecda: [3.04, 9355],
      Megrez: [2.51, 8630],
      Alioth: [4.14, 9020],
      Alkaid: [2.89, 16_800],
      Alcor: [1.85, 8030],
      Sirius: [1.71, 9940],
      Vega: [2.6, 9600],
      Altair: [1.8, 7700],
      Procyon: [2.05, 6550],
      Pollux: [9.06, 4810],
      Arcturus: [25.4, 4290],
      Aldebaran: [45.1, 3900],
      Antares: [680, 3660],
      Betelgeuse: [764, 3600],
      Rigel: [78.9, 12_100],
      Spica: [7.47, 25_300],
      "Barnard's Star": [0.187, 3195],
      'Proxima Centauri': [0.154, 2990],
    };
    for (const [name, [suns, kelvin]] of Object.entries(known)) {
      const facts = stars.facts(stars.named(name)!);
      const ratio = facts.radiusMetres / SUN_RADIUS / suns!;
      expect(Math.abs(Math.log(ratio)), `size of ${name}, ${ratio.toFixed(2)} times the measured one`).toBeLessThan(Math.log(1.27));
      expect(Math.abs(facts.kelvin / kelvin! - 1), `temperature of ${name}, ${facts.kelvin.toFixed(0)}`).toBeLessThan(0.08);
    }
  });

  it('would get the sizes of measured stars right without knowing them, so it can be trusted with the others', () => {
    const { bright } = stars as unknown as { bright: Map<number, BrightRow> };
    const off = [...bright.keys()].map((code) => stars.facts(stars.fromCode(code)!)).filter(({ sizeMeasured }) => sizeMeasured)
      .map(({ absoluteMagnitude, kelvin, radiusMetres, traits }) => Math.log(starRadius(absoluteMagnitude - 2.5 * Math.log10(traits.pair?.[4] ?? 1), kelvin) / radiusMetres));
    const share = (within: number) => off.filter((ratio) => Math.abs(ratio) < Math.log(within)).length / off.length;
    console.info(`Sizes of ${off.length} stars: ${(100 * share(1.1)).toFixed(0)}% within a tenth, ${(100 * share(1.25)).toFixed(0)}% within a quarter`);
    expect(off.length).toBeGreaterThan(230);
    expect(share(1.1)).toBeGreaterThan(0.7);
    expect(share(1.25)).toBeGreaterThan(0.95);
    expect(Math.abs(off.sort((a, b) => a - b)[off.length >> 1]!)).toBeLessThan(0.04);
  });

  it('knows how the seven stars of the Big Dipper differ', () => {
    const seven = ['Dubhe', 'Merak', 'Phecda', 'Megrez', 'Alioth', 'Mizar', 'Alkaid'];
    const facts = seven.map((name) => stars.facts(stars.named(name)!));
    expect(facts.every(({ sizeMeasured, spectrum }) => sizeMeasured && spectrum)).toBe(true);
    // Dubhe is the only orange one, and by far the largest. Alkaid is the hottest.
    expect(facts.map(({ kelvin }) => kelvin).sort((a, b) => a - b)).toEqual([facts[0]!.kelvin, ...facts.slice(1, 6).map(({ kelvin }) => kelvin).sort((a, b) => a - b), facts[6]!.kelvin]);
    expect(facts[0]!.radiusMetres / SUN_RADIUS).toBeCloseTo(26, 0);
    // Phecda turns faster than the lines in its light tell, because we look down on one of its poles.
    const { kmPerSecond, tilt } = facts[2]!;
    expect(kmPerSecond! / Math.sin(tilt!)).toBeGreaterThan(350);
    // They, and the other stars of the Great Bear, get their names on the sky.
    const named = stars.namedIn('Ursa Major').map(({ name }) => name);
    expect(named).toEqual(expect.arrayContaining(seven));
    expect(named.slice(0, 3).sort()).toEqual(['Alioth', 'Alkaid', 'Dubhe']);
  });

  it('knows what sets a thousand stars apart', () => {
    const { bright } = stars as unknown as { bright: Map<number, BrightRow> };
    const facts = [...bright.keys()].map((code) => stars.facts(stars.fromCode(code)!));
    const traits = (name: string) => stars.facts(stars.named(name)!).traits;
    expect(facts.filter((star) => Object.keys(star.traits).length > 0).length).toBeGreaterThan(1000);
    expect(traits('Mizar').pair).toEqual([20.54, 53.6, 2.4, 9000, 0.5, 60]);
    expect(traits('Alioth')).toEqual({ patches: 1, turns: 5.09 });
    expect(traits('Polaris').swells![0]).toBeCloseTo(3.97, 2);
    expect(traits('Pleione')).toEqual({ disc: 1 });
    // These wobbles turned out not to be there.
    for (const name of ['Titawin', 'Rigil Kentaurus', 'Chara', 'Deneb']) expect(traits(name).pair, name).toBeUndefined();
    const pairs = facts.filter((star) => star.traits.pair);
    const touching = pairs.filter(({ radiusMetres, traits: { pair } }) => pair![1] < radiusMetres / SUN_RADIUS + pair![2]);
    console.info(`${pairs.length} stars with a companion, ${touching.length} of them drawn farther apart than measured`);
    expect(pairs.length).toBeGreaterThan(450);
    expect(touching.length).toBeLessThan(0.02 * pairs.length);
  });

  it('sees through the dust: red clump giants, which are all alike, get the same colour near and far', () => {
    const middle = (from: number, to: number, hidden: number) => {
      const colors: number[] = [];
      const at = new Vector3();
      for (const node of nodes().values()) {
        for (let i = 0; i < node.count; i += 3) {
          const dust = node.dust(i);
          const [absolute, color] = [node.magnitude(i) - dust, node.color(i) - REDDENING * dust];
          if (dust < hidden || Math.abs(absolute - 0.6) > 0.35 || Math.abs(color - 1.17) > 0.35) continue;
          const parsecs = node.position(i, at).length();
          if (parsecs > from && parsecs < to) colors.push(color);
        }
      }
      return { count: colors.length, color: colors.sort((a, b) => a - b)[colors.length >> 1]! };
    };
    const [near, far, dusty] = [middle(0, 150, 0), middle(500, 1200, 0), middle(500, 1200, 1.5)];
    console.info(`Red clump giants: ${[near, far, dusty].map(({ count, color }) => `${color.toFixed(2)} for ${count}`).join(', ')}`);
    expect(dusty.count).toBeGreaterThan(1000);
    expect(far.color).toBeCloseTo(near.color, 1);
    expect(dusty.color).toBeCloseTo(near.color, 1);
  });

  it('leaves every star as it is seen from the Earth', () => {
    const { dust, absoluteMagnitude, seenFromSun } = stars.facts(stars.named('Antares')!);
    expect(dust).toBeGreaterThan(0.3);
    expect(seenFromSun).toBeCloseTo(1.06, 1);
    expect(absoluteMagnitude).toBeLessThan(-5.2);
    // All of the dust is in the way at the Sun, none right at the star.
    expect(clearAway(170, 170)).toBe(0);
    expect(clearAway(1e-6, 170)).toBeCloseTo(1, 6);
  });

  it('names a star by its proper name or else its catalogue number', async () => {
    expect(await stars.nameOf(stars.named('Vega')!)).toBe('Vega');
    const names = await Promise.all([20, 40, 60].map((x) => stars.nameOf(stars.nearest(SUN_IN_GALAXY.clone().add(new Vector3(x, 7, 3))).star!)));
    for (const name of names) expect(name).toMatch(/^(Gaia DR4 \d{10,19}|Hipparcos \d{1,6})$/);
    expect(new Set(names).size).toBe(3);
  });

  it('gives the number of a star in the catalogue it came from', async () => {
    const proxima = stars.named('Proxima Centauri')!;
    expect(await stars.numberOf(proxima)).toEqual({ catalogue: 'Gaia', number: 5853498713190525696n });
    expect(await stars.numberOf(stars.named('Sirius')!)).toEqual({ catalogue: 'Hipparcos', number: 32349n });
    expect(stars.fromSun(proxima).length()).toBeCloseTo(1.3, 2);
    // d3-celestial has names that the IAU does not.
    expect([stars.isOfficial('Vega'), stars.isOfficial('HIP 1')]).toEqual([true, false]);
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

  it('finds the constellation with a line under the pointer, while they show', () => {
    const [alnitak, alnilam] = ['Alnitak', 'Alnilam'].map((name) => stars.fromSun(stars.named(name)!).normalize());
    const view = viewFrom(SUN_IN_GALAXY.clone(), lookingAlong(alnitak!.clone().add(alnilam!)));
    stars.update(view);
    const under = (x: number, y: number) => stars.pickFigure(view.local, VIEWPORT, VIEWPORT.width / 2 + x, VIEWPORT.height / 2 + y, 6);
    expect(under(0, 0)).toBe('Orion');
    // The belt slopes, so at least one of these is well away from it.
    expect([under(12, 12), under(12, -12)]).toContain(null);
    stars.showFigures = false;
    stars.update(view);
    expect(under(0, 0)).toBeNull();
    stars.showFigures = true;
  });

  /** How bright a star looks from a place, with the dust that is in the way there. */
  const seenFrom = (node: StarNode, i: number, eye: Vector3, at = new Vector3()) => {
    const fromSun = node.position(i, at).length();
    const parsecs = at.distanceTo(eye);
    return node.magnitude(i) - clearAway(parsecs, fromSun) * node.dust(i) + 5 * Math.log10(parsecs / 10);
  };

  it('sends only visible stars to be drawn near the Sun, and misses none', () => {
    const visible = (eye: Vector3) => {
      const at = new Vector3();
      let count = 0;
      for (const node of nodes().values()) {
        for (let i = 0; i < node.count; i++) {
          // Nowhere near here does dust dim a star by more than two magnitudes.
          if (node.magnitude(i) - (eye.length() ? 2 : 0) > 8.6 - 5 * Math.log10(node.distanceTo(eye) / 10 || 1e-9)) break;
          if (seenFrom(node, i, eye, at) < 8.6) count++;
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
        settle({ ...view, viewport: { width: 2000, height: 2000, fovY: Math.PI / 2 }, pixelsPerRadian: 1000 });
        sent = Math.max(sent, stars.drawnCount);
        const { tiles } = stars as unknown as { tiles: Map<StarNode, { points: Points }> };
        for (const [node, { points }] of tiles) {
          if (!points.visible) continue;
          const { index, drawRange } = points.geometry;
          for (let n = 0; n < (index?.count ?? drawRange.count); n++) {
            const i = index?.getX(n) ?? n;
            if (seenFrom(node, i, eye) < 8.6) shown.add(`${node.key}-${i}`);
          }
        }
      }
      return { shown: shown.size, sent };
    };
    // At the Sun, and further and further away.
    const results = [0, 0.03, 1, 20].map((parsecs) => new Vector3(parsecs, 0, 0)).map((eye) => ({ visible: visible(eye), ...drawn(eye) }));
    console.info(results.map(({ shown, sent }) => `${shown} stars visible, up to ${sent} sent`).join('; '));
    for (const { visible: expected, shown, sent } of results) {
      expect(shown).toBe(expected);
      // Hardly any are sent for nothing.
      expect(sent).toBeLessThan(1.6 * expected);
    }
  });

  it('never draws more stars than the graphics card can take', () => {
    const settled: number[] = [];
    for (const parsecs of [0, 10, 300, 1000, 3000, 1e4, 5e4]) {
      for (const direction of [new Vector3(1, 0, 0), new Vector3(0, 0, 1)]) {
        const view = viewFrom(SUN_IN_GALAXY.clone().addScaledVector(direction, parsecs), lookingAlong(direction.clone().negate()));
        const frames = settle(view);
        expect(frames, `${parsecs} pc away`).toBeLessThan(300);
        settled.push(frames);
        expect(stars.drawnCount, `${parsecs} pc away`).toBeGreaterThan(1000);
        expect(stars.drawnCount, `${parsecs} pc away`).toBeLessThanOrEqual(600_000);
      }
    }
    console.info(`Frames until everything is sorted: ${settled.join(' ')}`);
  });
});

describe('finding a star by number', () => {
  it('finds any Gaia star by looking at few tiles', async () => {
    const random = seededRandom(5);
    const source = (stars as unknown as { source: StarSource }).source;
    const every = [...nodes().values()].filter((node) => node.count > 0);
    const costs: number[] = [];
    for (let i = 0; i < 100; i++) {
      // Every tile is as likely as any other, so the farthest and the emptiest are tried too.
      const node = every[Math.floor(random() * every.length)]!;
      const index = Math.floor(random() * node.count);
      if (node.fromHipparcos(index)) continue;
      const number = new DataView(await source.ids(node.key)).getBigInt64(index * 8, true);
      let bytes = 0;
      const read = vi.spyOn(source, 'ids').mockImplementation(async (key) => {
        const ids = readIds(key);
        bytes += ids.byteLength;
        return ids;
      });
      expect(await stars.withGaiaNumber(number), `Gaia ${number}`).toEqual({ key: node.key, index });
      read.mockRestore();
      costs.push(bytes / 1e6);
    }
    costs.sort((a, b) => a - b);
    console.info(`${costs.length} stars found; megabytes read: middle ${costs[costs.length >> 1]!.toFixed(1)}, most ${costs.at(-1)!.toFixed(1)}`);
    expect(costs.at(-1)).toBeLessThan(12);
  }, 30_000);

  it('says so when there is no such star', async () => {
    expect(await stars.withGaiaNumber(4295806721n)).toBeNull();
    expect(await stars.withGaiaNumber(6917528997577384320n)).toBeNull();
  });

  it('knows where the Hipparcos stars are', () => {
    const codes = new Uint32Array(readSearch('hipparcos.bin'));
    const star = (hip: number) => stars.fromCode(codes[hip]!);
    for (const [hip, name] of [[32349, 'Sirius'], [91262, 'Vega'], [71683, 'Rigil Kentaurus'], [70890, 'Proxima Centauri'], [27989, 'Betelgeuse'], [11767, 'Polaris']] as const) {
      expect(stars.properName(star(hip)!), `Hipparcos ${hip}`).toBe(name);
    }
    // Tau Ceti and 61 Cygni have no official names.
    expect(fromSun(star(8102)!)).toBeCloseTo(3.65, 1);
    expect(fromSun(star(104214)!)).toBeCloseTo(3.5, 1);
    expect(star(0)).toBeNull();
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

describe('the fainter stars', () => {
  /** Three tiles of made-up stars right around the Sun, the way pipeline/stars_all.py packs them. */
  const index = { epoch: 2027, corner: [-32000, -32000, -32000] as [number, number, number], size: 96000, nodes: { d: [0, 65, 9], d0: [40, 65, 9], d07: [25, 25, 10] } };
  const words = Uint32Array.from({ length: 65 * 3 }, (_, i) => {
    const [star, part] = [Math.floor(i / 3), i % 3];
    // Magnitudes rise within a tile.
    const extra = part === 0 ? (21 + (star % 40) / 20) * 64 : part === 1 ? 700 : 0;
    return ((Math.floor(extra) << 21) | (1_000_000 + 1000 * star + part)) >>> 0;
  });
  const ids = BigInt64Array.from({ length: 65 }, (_, i) => 5853498713190520000n + BigInt(i));
  const asked: string[] = [];
  const serve = async (url: string, options: RequestInit = {}) => {
    const name = url.replace('/far/', '');
    if (name === 'index.json') return new Response(JSON.stringify(index), { headers: { 'content-type': 'application/json' } });
    const range = (options.headers as Record<string, string>).Range!;
    asked.push(`${name} ${range}`);
    const [first, last] = /(\d+)-(\d+)/.exec(range)!.slice(1).map(Number);
    return new Response((name === 'stars.bin' ? words : ids).buffer.slice(first!, last! + 1), { status: 206 });
  };
  afterEach(() => vi.unstubAllGlobals());

  it('are read a piece at a time, each from its own place in the file', async () => {
    vi.stubGlobal('fetch', serve);
    asked.length = 0;
    const deep = (await packedStars('/far/'))!;
    expect(new Uint32Array(await deep.tile('d07', AbortSignal.timeout(1000)))).toEqual(words.slice(40 * 3));
    expect(new BigInt64Array(await deep.ids('d0'))).toEqual(ids.slice(0, 40));
    expect(asked).toEqual(['stars.bin bytes=480-779', 'ids.bin bytes=0-319']);
  });

  it('are left alone if a server would send everything, or has nothing', async () => {
    vi.stubGlobal('fetch', async (url: string) => (url.endsWith('json') ? serve(url) : new Response('all of it')));
    await expect((await packedStars('/far/'))!.tile('d0', AbortSignal.timeout(1000))).rejects.toThrow('200 instead of a part');
    vi.stubGlobal('fetch', async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }));
    expect(await packedStars('/far/')).toBeNull();
  });

  it('join the others, and can be found by number', async () => {
    vi.stubGlobal('fetch', serve);
    const more = new Stars({ ...(stars as unknown as { source: StarSource }).source, deep: () => packedStars('/far/') }, SUN_IN_GALAXY);
    await more.load();
    const before = more.total;
    await more.deepen();
    expect(more.total).toBe(before + 65);
    // Its number says where on the sky it is, but these are made up, so search as if every tile lay that way.
    const every = [...(more as unknown as { byKey: Map<string, StarNode> }).byKey.values()].filter(({ key, count }) => key.startsWith('d') && count > 0);
    vi.spyOn(more, 'along').mockReturnValue(every);
    const star = (await more.withGaiaNumber(ids[52]!))!;
    expect(star).toEqual({ key: 'd07', index: 12 });
    expect(await more.ready(star)).toBe(true);
    expect(await more.nameOf(star)).toBe(`Gaia DR4 ${ids[52]}`);
    const { absoluteMagnitude, dust } = more.facts(star);
    expect(absoluteMagnitude + dust).toBeCloseTo(9.6, 1);
  });

  it('make room for each other, and a star stays known after its tile is gone', async () => {
    const few = await testStars();
    few.mostTiles = 1100;
    const inside = few as unknown as { loaded: Map<StarNode, number>; tiles: Map<StarNode, unknown>; evict(most?: number): void; clock: number };
    const sirius = few.named('Sirius')!;
    const [place, facts] = [few.position(sirius), few.facts(sirius)];
    few.update(viewFrom(SUN_IN_GALAXY.clone(), lookingAlong(few.fromSun(sirius))));
    const inUse = [...inside.loaded].filter(([, used]) => used === inside.clock).length;
    // As if hundreds more had been visited since.
    for (let i = 0; i < 600; i++) inside.loaded.set({ key: `d${i}`, words: new Uint32Array(3) } as unknown as StarNode, 0);
    inside.evict();
    expect(inside.loaded.size).toBeLessThanOrEqual(1100);
    expect([...inside.loaded].filter(([, used]) => used === inside.clock)).toHaveLength(inUse);
    for (const node of (few as unknown as { byKey: Map<string, StarNode> }).byKey.values()) node.words = null;
    expect(few.position(sirius)).toEqual(place);
    expect(few.facts(sirius)).toEqual(facts);
    expect(few.catalogueOf(sirius)).toBe('Hipparcos');
  });
});
