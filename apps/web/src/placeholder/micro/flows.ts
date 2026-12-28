import { CatmullRomCurve3, Quaternion, Vector3, Vector4 } from 'three';
import { Bodies, beat, OPENING_SLOPE, type Body } from '@universe/layers';
import { seededRandom } from '../clouds';
import { anyTrait, between, fourOf, wallAt, type Crowd } from './crowd';
import { lump, RED_CELL, redCell, rod, tube } from './shapes';

/*
 * What ran along in the pictures on the walls while they were alive or in use: blood in the vessels of a filter, messengers
 * at a synapse, threads that grow, light on silicon. Where everything is follows from the time alone, so what is stopped
 * stands still, and nothing piles up.
 */

type Spot = readonly [number, number];
const [X, UP] = [new Vector3(1, 0, 0), new Vector3(0, 0, 1)];

/** A place in a picture, from its left and from its top as shares of its width, in micrometres from the middle of the opening. */
const inPicture = (wide: number) => ([x, y]: Spot) => new Vector3((x - 0.5) * wide, (0.5 - y) * wide, 0);

/** The way through a picture along some places in it. It is known how long it is, and where one is after some part of it. */
function wayThrough(wide: number, places: readonly Spot[]): { long: number; at(share: number, into: Vector3): Vector3; ahead(share: number, into: Vector3): Vector3 } {
  const curve = new CatmullRomCurve3(places.map(inPicture(wide)), false, 'centripetal');
  return { long: curve.getLength(), at: (share, into) => curve.getPointAt(Math.min(1, Math.max(0, share)), into), ahead: (share, into) => curve.getTangentAt(Math.min(1, Math.max(0, share)), into) };
}

const part = (value: number) => value - Math.floor(value);
const smooth = (share: number) => {
  const own = Math.min(1, Math.max(0, share));
  return own * own * (3 - 2 * own);
};
const asBody = (random: () => number): Body => ({ at: new Vector3(), size: 1, turn: new Vector4(0, 0, 0, 1), trait: anyTrait(random) });
const several = (count: number, random: () => number) => Array.from({ length: count }, () => asBody(random));

interface Flowing {
  thing: Crowd['thing'];
  drawn: Bodies[];
  /** It is seen from so many metres, to so many, and drawn so many micrometres around. */
  from: number;
  until: number;
  soft?: number;
  reach: number;
  /** Puts all of them where they are after so many seconds. The graphics card does it if there is none. */
  put?(time: number, away: number): void;
}

function flowing({ thing, drawn, from, until, soft, reach, put }: Flowing): Crowd {
  let [last, near] = [-1, 0];
  return {
    thing,
    within: 'grain',
    objects: drawn.map(({ mesh }) => mesh),
    update({ shown, metres, light, up, brightness, time }) {
      const there = shown * between(metres, from, until, soft);
      const away = metres * 1e6;
      if (put && there > 0 && (time !== last || Math.abs(away / near - 1) > 0.02)) {
        put(time, away);
        for (const bodies of drawn) bodies.moved();
        [last, near] = [time, away];
      }
      for (const bodies of drawn) bodies.show({ shown: there, light, up, brightness, time, away, reach });
      return there > 0.01;
    },
  };
}

const RED_LOOK = /* glsl */ `
  float out_ = length(own.xy);
  clear = 0.8 - 0.3 * smoothstep(0.2, 0.8, out_);
  gloss = 0.35;
  bump = rough(own * 9.0 + trait.xyz * 40.0, 0.05);
  return mix(vec3(0.62, 0.09, 0.05), vec3(0.42, 0.02, 0.014), smoothstep(0.1, 0.75, out_)) * mix(0.85, 1.15, trait.w);`;
/** Pushed through a vessel that is narrower than itself, a red cell bends like a parachute. */
const PARACHUTE = /* glsl */ `
  float out2 = dot(own.xy, own.xy);
  own.z -= (0.45 + 0.25 * trait.x) * (out2 - 0.4);
  normal.xy += normal.z * 2.0 * (0.45 + 0.25 * trait.x) * own.xy;
  normal = normalize(normal);`;

/** Red cells on their way through the vessels of a filter, one behind the other. */
export function filterBlood(depth: number): Crowd {
  const random = seededRandom(91);
  // Where the scan of the whole filter shows the inside of a vessel, and how wide it is there. Cells come up out of the cut, and go down into it again.
  const vessels: [number, Spot[]][] = [
    [2.6, [[0.345, 0.3], [0.348, 0.25], [0.42, 0.226], [0.5, 0.22], [0.585, 0.207]]],
    [2.4, [[0.53, 0.29], [0.47, 0.315], [0.42, 0.35], [0.385, 0.385]]],
    [2.3, [[0.715, 0.26], [0.688, 0.28], [0.67, 0.305], [0.676, 0.345], [0.68, 0.39]]],
    [2, [[0.75, 0.43], [0.735, 0.45], [0.72, 0.475]]],
    [2.1, [[0.512, 0.472], [0.53, 0.5], [0.507, 0.535]]],
    [2.4, [[0.708, 0.515], [0.722, 0.54], [0.73, 0.575]]],
    [2.1, [[0.6, 0.52], [0.588, 0.57], [0.616, 0.625]]],
    [2.5, [[0.682, 0.642], [0.705, 0.665], [0.7, 0.69]]],
    [2.1, [[0.665, 0.725], [0.65, 0.745], [0.634, 0.765]]],
    [1.7, [[0.452, 0.575], [0.49, 0.585], [0.53, 0.575]]],
    [1.8, [[0.458, 0.7], [0.478, 0.71], [0.495, 0.705]]],
  ];
  const whole = vessels.flatMap(([size, places]) => {
    const way = wayThrough(100, places);
    // About three widths apart.
    const count = Math.max(1, Math.round(way.long / 9));
    const shift = random();
    return Array.from({ length: count }, (_, i) => ({ way, size, rest: 0.75 * RED_CELL, phase: (i + 0.3 * random()) / count + shift }));
  });
  // The same in the scan from closer by.
  const close = wayThrough(9, [[0.76, 0.02], [0.71, 0.2], [0.69, 0.36], [0.7, 0.52], [0.72, 0.68]]);
  const narrow = [0, 0.5].map((phase) => ({ way: close, size: 1.62, rest: 1.7, phase }));
  const both = [whole, narrow].map((cells) => ({ cells, bodies: new Bodies({ shape: redCell(28, 7), bodies: several(cells.length, random), look: RED_LOOK, bend: PARACHUTE, haze: 0x6e2a1c, thick: 0.35, depth }) }));
  const [at, ahead] = [new Vector3(), new Vector3()];
  const turn = new Quaternion();
  const crowd = (which: number, pace: number, from: number, until: number) =>
    flowing({
      thing: 'kidney', drawn: [both[which]!.bodies], from, until, reach: 60,
      put(time) {
        const { cells, bodies } = both[which]!;
        cells.forEach(({ way, size, rest, phase }, i) => {
          // Before and after its way it is below the cut.
          const long = way.long + 2 * rest;
          const gone = part((pace * time) / long + phase) * long;
          way.at((gone - rest) / way.long, at);
          way.ahead((gone - rest) / way.long, ahead);
          const below = Math.max(rest - gone, gone - rest - way.long, 0);
          at.z = wallAt(at.x, at.y, depth) + 0.3 * size - 1.7 * size * smooth(below / rest);
          bodies.put(i, at, size, ...(turn.setFromUnitVectors(UP, ahead).toArray() as [number, number, number, number]));
        });
      },
    });
  // 0.8 millimetres in a second, here forty and a hundred times slower.
  const [far, near] = [crowd(0, 20, 5e-3, 2.6e-5), crowd(1, 8, 3.2e-5, 5.5e-6)];
  return { thing: 'kidney', within: 'grain', objects: [...far.objects, ...near.objects], update: (view) => [far.update(view), near.update(view)].some(Boolean) };
}

const plain = (color: string, clear = 0.7) => /* glsl */ `
  clear = ${clear.toFixed(2)};
  gloss = 0.5;
  bump = rough(own * 4.0 + trait.xyz * 30.0, 0.05);
  return ${color} * (0.85 + 0.3 * trait.w);`;

/** Water and small molecules leave the blood through the wall of a vessel. Its proteins cannot. */
export function filtering(depth: number): Crowd {
  const random = seededRandom(92);
  const wide = 1.6;
  const ways = ([
    [[0.95, 0.12], [0.72, 0.2], [0.6, 0.215], [0.52, 0.26], [0.45, 0.325], [0.36, 0.315], [0.3, 0.36], [0.325, 0.5], [0.315, 0.62], [0.25, 0.775], [0.12, 0.79]],
    [[0.97, 0.4], [0.72, 0.36], [0.6, 0.352], [0.52, 0.39], [0.465, 0.437], [0.37, 0.462], [0.32, 0.52], [0.315, 0.63], [0.25, 0.775], [0.12, 0.79]],
    [[0.95, 0.72], [0.7, 0.66], [0.57, 0.64], [0.53, 0.54], [0.47, 0.44], [0.36, 0.45], [0.27, 0.31], [0.25, 0.22], [0.36, 0.09]],
  ] satisfies Spot[][]).map((places) => wayThrough(wide, places));
  const small = Array.from({ length: 84 }, (_, i) => ({ way: ways[i % ways.length]!, phase: random(), side: random() - 0.5, wild: 0.6 + 0.8 * random(), size: 0.0065 + 0.003 * random() }));
  const large = Array.from({ length: 46 }, () => ({ x: 0.7 + 0.28 * Math.sqrt(random()), y: random(), phase: random() * 6.28, size: 0.011 + 0.003 * random() }));
  const common = { haze: 0xe8cdbd, thick: 0.2, depth };
  const [drops, proteins] = [new Bodies({ shape: lump(1, 0.1), bodies: several(small.length, random), look: plain('vec3(0.16, 0.5, 0.75)', 0.9), ...common }), new Bodies({ shape: rod(1.6, 2), bodies: several(large.length, random), look: plain('vec3(0.72, 0.42, 0.08)'), ...common })];
  const [at, ahead] = [new Vector3(), new Vector3()];
  const turn = new Quaternion();
  const place = inPicture(wide);
  return flowing({
    thing: 'kidney', drawn: [drops, proteins], from: 6e-6, until: 6.6e-8, reach: 1.1,
    put(time) {
      small.forEach(({ way, phase, side, wild, size }, i) => {
        // Four thousandths of a millimetre in a second, ten times slower.
        const gone = part((0.4 * wild * time) / way.long + phase);
        way.at(gone, at);
        way.ahead(gone, ahead);
        const off = wide * (0.035 * side * (gone < 0.15 ? 3 : 1) + 0.006 * Math.sin(5.1 * time * wild + 40 * phase) + 0.004 * Math.sin(8.3 * time + 70 * phase));
        at.x -= ahead.y * off;
        at.y += ahead.x * off;
        at.z = wallAt(at.x, at.y, depth) + 0.9 * size;
        drops.put(i, at, size * smooth(12 * Math.min(gone, 1 - gone)), 0, 0, 0, 1);
      });
      large.forEach(({ x, y, phase, size }, i) => {
        // The blood takes them along, and they knock against the wall and stay in.
        const down = part(y + 0.035 * time);
        const wander = 0.03 * Math.sin(1.7 * time + phase) + 0.02 * Math.sin(2.9 * time + 2.3 * phase);
        at.copy(place([Math.max(0.685 + 0.04 * Math.max(0, down - 0.7), x + wander), down]));
        at.z = wallAt(at.x, at.y, depth) + 0.8 * size;
        turn.setFromAxisAngle(UP, phase + 1.3 * Math.sin(0.9 * time + phase));
        proteins.put(i, at, size * smooth(12 * Math.min(down, 1 - down)), turn.x, turn.y, turn.z, turn.w);
      });
    },
  });
}

/** Bubbles full of messengers empty themselves into the gap between two nerve cells. */
export function synapse(depth: number): Crowd {
  const random = seededRandom(93);
  const wide = 0.66;
  // The middle of the gap, as the scan shows it, and three places along it where a bubble waits.
  const gap = wayThrough(wide, [[0.6, 0.16], [0.612, 0.27], [0.612, 0.36], [0.585, 0.43], [0.525, 0.495], [0.44, 0.55], [0.35, 0.585], [0.26, 0.585]]);
  const sites = ([[0.44, [0.69, 0.38]], [0.6, [0.6, 0.53]], [0.82, [0.38, 0.665]]] as [number, Spot][]).map(([share, from], i) => ({ share, from: inPicture(wide)(from), begins: 1 + 4 * i }));
  const DOTS = 46;
  const dots = sites.flatMap((site) => Array.from({ length: DOTS }, () => {
    // How far one gets by chance, as a share of the usual.
    const far = Math.sqrt(-2 * Math.log(1 - 0.98 * random())) * Math.cos(2 * Math.PI * random());
    return { site, far, across: random() - 0.5, late: 0.5 * random(), stays: -Math.log(1 - 0.95 * random()) };
  }));
  const common = { haze: 0xb98f86, thick: 0.25, depth };
  const bubbles = new Bodies({
    shape: lump(4, 0), bodies: several(sites.length, random), ...common,
    look: /* glsl */ `
      clear = 0.9;
      gloss = 0.5;
      bump = rough(own * 7.0 + trait.xyz * 20.0, 0.08);
      return mix(vec3(0.75, 0.5, 0.2), vec3(0.92, 0.72, 0.4), uneven(own * 5.0));`,
  });
  const messengers = new Bodies({ shape: lump(1, 0.1), bodies: several(dots.length, random), look: 'clear = 0.9; gloss = 0.4; return vec3(1.5, 0.95, 0.12);', ...common });
  const [at, ahead] = [new Vector3(), new Vector3()];
  /** From the gap towards the cell that sends. */
  const outward = (share: number) => {
    gap.at(share, at);
    gap.ahead(share, ahead);
    return new Vector3(-ahead.y, ahead.x, 0);
  };
  /** Seconds since a bubble began to open, over and over. */
  const since = (time: number, begins: number) => (time < begins ? time - begins : part((time - begins) / 12) * 12);
  return flowing({
    thing: 'brain', drawn: [bubbles, messengers], from: 5.6e-6, until: 6.6e-8, reach: 0.6,
    put(time) {
      sites.forEach(({ share, from, begins }, i) => {
        const now = since(time, begins);
        // It opens and flattens into the skin of the cell, and long after that another one takes its place.
        const [open, back] = [smooth(now / 1.2), smooth((now - 7) / 3)];
        const docked = outward(share).multiplyScalar(0.026).add(at);
        const waits = now < 0 ? 1 : now < 7 ? 0 : back;
        docked.addScaledVector(from.clone().sub(docked), now < 0 ? 0 : now < 7 ? 0 : 1 - back);
        const shake = 0.0012 * (1 - open);
        docked.x += shake * Math.sin(7 * time + 3 * i);
        docked.y += shake * Math.sin(6.1 * time + i);
        docked.addScaledVector(outward(share), now >= 0 && now < 7 ? -0.011 * open : 0);
        const size = 0.0185 * (now >= 0 && now < 7 ? 1 - open : Math.max(waits, 1e-3));
        docked.z = wallAt(docked.x, docked.y, depth) + 0.35 * size;
        bubbles.put(i, docked, Math.max(size, 1e-6), 0, 0, 0, 1);
      });
      dots.forEach(({ site, far, across, late, stays }, i) => {
        const now = since(time, site.begins) - late - 0.25;
        // They spread a third of a square micrometre in a thousandth of a second, five thousand times slower here, and are gone after about six seconds.
        const spread = Math.sqrt((2 * 0.33 * Math.max(now, 0)) / 5);
        const share = site.share + (far * spread) / gap.long;
        const there = now > 0 && now < 6 * stays && now < 9 && share > 0.02 && share < 0.98 ? 1 : 0;
        const over = smooth(now / 0.6);
        at.addScaledVector(outward(share), 0.011 * (1 - over) + over * (0.008 * across + 0.002 * Math.sin(9 * time + 50 * across)));
        at.z = wallAt(at.x, at.y, depth) + 0.003;
        messengers.put(i, at, 0.0034 * there * smooth(4 * now) + 1e-6, 0, 0, 0, 1);
      });
    },
  });
}

/** Machines that spin cellulose run along the skin of a cell, each with the thread behind it that it has just made. */
export function spinners(depth: number): Crowd {
  const random = seededRandom(94);
  const skin = wayThrough(2.7892, [[0.468, 0.02], [0.49, 0.15], [0.523, 0.28], [0.548, 0.4], [0.558, 0.5], [0.572, 0.62], [0.588, 0.75], [0.597, 0.95]]);
  const all = Array.from({ length: 16 }, (_, i) => ({ phase: (i + 0.6 * random()) / 16, back: i % 2 === 1, deep: 0.05 * random(), pace: 0.85 + 0.3 * random() }));
  const common = { haze: 0x3c5a22, thick: 0.3, depth };
  const machines = new Bodies({ shape: lump(3, 0.22), bodies: several(all.length, random), look: plain('vec3(0.95, 0.5, 0.1)', 0.6), ...common });
  const threads = new Bodies({ shape: rod(45, 3), bodies: several(all.length, random), look: 'clear = 0.6; gloss = 0.5; return vec3(0.95, 0.93, 0.66);', ...common });
  const [at, ahead] = [new Vector3(), new Vector3()];
  const turn = new Quaternion();
  const LONG = 45 * 0.0034;
  return flowing({
    thing: 'grass', drawn: [machines, threads], from: 2.6e-6, until: 2.1e-7, reach: 1.7,
    put(time) {
      all.forEach(({ phase, back, deep, pace }, i) => {
        // 330 nanometres in a minute, twenty times faster.
        const gone = part((0.11 * pace * time) / skin.long + phase);
        const share = back ? 1 - gone : gone;
        const there = smooth(14 * Math.min(gone, 1 - gone));
        const put = (bodies: Bodies, behind: number, size: number) => {
          const where = share - ((back ? -1 : 1) * behind) / skin.long;
          skin.at(where, at);
          skin.ahead(where, ahead);
          at.x -= deep;
          at.z = wallAt(at.x, at.y, depth) + 0.008 + 0.2 * deep;
          turn.setFromUnitVectors(X, ahead);
          bodies.put(i, at, Math.max(size * there, 1e-6), turn.x, turn.y, turn.z, turn.w);
        };
        put(machines, 0, 0.0125);
        put(threads, LONG + 0.008, 0.0034);
      });
    },
  });
}

/** For the shape of what lies on the walls of an opening along all of its length. */
const ON_THE_WALL = /* glsl */ `
      vec3 there = place.xyz + turned(turn, own) * place.w;
      own.z += (min(${OPENING_SLOPE.toFixed(6)} * length(there.xy), depth) - place.z) / place.w;`;

interface Thread {
  /** Where it begins and which way it sets out, in a picture. Then it bends by so much to its left. */
  from: Spot;
  to: Spot;
  bends: number;
  begins: number;
}

/** Threads that get longer at their tip. The graphics card lays them on the walls. */
function growing(wide: number, threads: readonly Thread[], look: { thick: number; pace: number; lasts: number; color: string; haze: number; depth: number }): Bodies {
  const place = inPicture(wide);
  const bodies = threads.map(({ from, to, bends, begins }): Body => {
    const [start, end] = [place(from), place(to)];
    const way = end.sub(start);
    const long = way.length();
    return { at: start, size: look.thick, turn: fourOf(new Quaternion().setFromUnitVectors(X, way.normalize())), trait: new Vector4(bends, begins, long / look.thick, long / look.pace) };
  });
  return new Bodies({
    shape: tube(9, 44), bodies, haze: look.haze, thick: 0.25, depth: look.depth,
    bend: /* glsl */ `
      float now = time - trait.y;
      float round_ = floor(now / ${look.lasts.toFixed(1)});
      now -= max(round_, 0.0) * ${look.lasts.toFixed(1)};
      // It grows at its tip, waits, and gets thin and starts anew.
      float grown = clamp(now / trait.w, 0.0, 1.0);
      float alive = smoothstep(0.0, 0.2, now) * (1.0 - smoothstep(${(look.lasts - 0.6).toFixed(1)}, ${look.lasts.toFixed(1)}, now));
      float along = own.x * grown;
      // Its tip is round.
      float left = min(0.5 * (grown - along) * trait.z, 1.0);
      own = vec3(along * trait.z, own.yz * sqrt(left * (2.0 - left)) * alive);
      own.y += (4.0 * trait.x * along * (1.0 - along) + 0.012 * sin(17.0 * along + 9.0 * trait.x)) * trait.z;
      ${ON_THE_WALL}
      own.z += 0.7 * alive;`,
    look: look.color,
  });
}

/** Threads of mould grow through an apple, and bacteria on it spin cellulose. */
export function mould(depth: number): Crowd {
  const drawn = growing(41.80791, [
    { from: [0.615, 0.54], to: [0.71, 0.03], bends: -0.06, begins: 0.2 },
    { from: [0.36, 0.56], to: [0.06, 0.38], bends: 0.09, begins: 1.4 },
    { from: [0.56, 0.68], to: [0.67, 0.97], bends: 0.08, begins: 2.6 },
    { from: [0.31, 0.68], to: [0.05, 0.74], bends: -0.07, begins: 3.5 },
    { from: [0.36, 0.53], to: [0.27, 0.08], bends: 0.05, begins: 4.6 },
  ], {
    thick: 0.62, pace: 2.1, lasts: 16, haze: 0x3a1e0c, depth,
    color: 'clear = 0.5; gloss = 0.25; bump = rough(own * 1.3 + trait.xyz * 30.0, 0.08); return vec3(0.78, 0.7, 0.5);',
  });
  return flowing({ thing: 'apple', drawn: [drawn], from: 1e-4, until: 1.25e-5, soft: 0.2, reach: 60 });
}

export function ribbons(depth: number): Crowd {
  const drawn = growing(4.4, [
    { from: [0.3, 0.34], to: [0.72, 0.52], bends: -0.05, begins: 0.2 },
    { from: [0.33, 0.52], to: [0.62, 0.8], bends: 0.06, begins: 1.2 },
    { from: [0.42, 0.36], to: [0.9, 0.44], bends: -0.09, begins: 2.4 },
    { from: [0.12, 0.45], to: [0.4, 0.75], bends: 0.05, begins: 3.3 },
    { from: [0.56, 0.55], to: [0.92, 0.66], bends: -0.05, begins: 4.4 },
  ], {
    thick: 0.018, pace: 0.33, lasts: 12, haze: 0x6b4215, depth,
    color: 'clear = 0.7; gloss = 0.4; return vec3(1.0, 0.92, 0.72);',
  });
  return flowing({ thing: 'apple', drawn: [drawn], from: 1.25e-5, until: 2.6e-6, soft: 0.2, reach: 4 });
}

/** The threads of a muscle: thick ones that hold still, and thin ones that they pull along with each beat. */
export function filaments(depth: number): Crowd {
  const random = seededRandom(95);
  // The way the stripes of the scan run.
  const [along, across] = [new Vector3(Math.cos(-0.87), Math.sin(-0.87), 0), new Vector3(Math.sin(0.87), Math.cos(0.87), 0)];
  const turn = fourOf(new Quaternion().setFromUnitVectors(X, along));
  const ROWS = 13;
  const row = (count: number, apart: number, middle: number, thick: number, long: number): Body[] =>
    Array.from({ length: count }, (_, i) => ({ at: across.clone().multiplyScalar((i - (count - 1) / 2) * apart).addScaledVector(along, middle), size: thick, turn, trait: new Vector4(long / thick, random(), random(), random()) }));
  const lie = (high: number) => /* glsl */ `
    own.x = (own.x - 0.5) * trait.x;
    ${ON_THE_WALL}
    own.z += ${high.toFixed(1)};`;
  const common = { haze: 0x4a1712, thick: 0.35, depth };
  // 1.6 micrometres of myosin, with heads every 14.3 nanometres, and 1 micrometre of actin, two strings of beads that cross every 36.
  const myosin = new Bodies({
    shape: tube(10, 90), bodies: row(2 * ROWS + 1, 0.044, 0.5, 0.0075, 1.6), bend: lie(0.6), ...common,
    look: /* glsl */ `
      clear = 0.4;
      gloss = 0.3;
      float at = own.x * 7.5;
      float turn_ = atan(normal.z, normal.y);
      float heads = smoothstep(0.35, 0.9, cos(at / 14.3 * 6.2832) * 0.5 + 0.5) * smoothstep(-0.2, 0.7, cos(3.0 * turn_ + at / 43.0 * 6.2832));
      bump = rough(vec3(at * 0.25, normal.yz * 3.0), 0.15);
      return mix(vec3(0.3, 0.02, 0.03), vec3(0.8, 0.12, 0.1), heads);`,
  });
  // The way in leads to where the thick ones begin, a little beside the wall that holds the thin ones.
  const thin = row(2 * ROWS, 0.044, 0.05, 0.0042, 1);
  const actin = new Bodies({
    shape: tube(8, 60), bodies: thin, bend: lie(1.8), ...common,
    look: /* glsl */ `
      clear = 0.6;
      gloss = 0.4;
      float at = own.x * 4.2;
      float beads = 0.5 + 0.5 * cos(at / 5.5 * 6.2832);
      float strings = 0.5 + 0.5 * cos(2.0 * atan(normal.z, normal.y) + at / 36.0 * 6.2832);
      float fine = 1.0 - smoothstep(0.25, 0.7, fwidth(at / 5.5));
      return mix(vec3(0.42, 0.45, 0.52), vec3(0.86, 0.86, 0.9), strings * mix(0.6, beads, fine) + 0.15);`,
  });
  const at = new Vector3();
  const { x, y, z, w } = turn;
  return flowing({
    thing: 'heart', drawn: [myosin, actin], from: 1e-6, until: 6.8e-8, soft: 0.15, reach: 3,
    put(time) {
      // A stripe gets shorter by 0.2 micrometres, half of it on each side, ten times slower.
      const slid = 0.1 * beat(time / 10);
      thin.forEach(({ at: rest, size }, i) => actin.put(i, at.copy(rest).addScaledVector(along, slid), size, x, y, z, w));
    },
  });
}

/** How steep the sides of a pyramid on a solar cell are, and where the light comes from. */
const [STEEP, SUN] = [(54.7 * Math.PI) / 180, new Vector3(0.45, 0.02, 0.9).normalize()];

/** Light falls on the pyramids of a solar cell. A third of it bounces off, and most of that hits another one. */
export function sunlight(depth: number): Crowd {
  const random = seededRandom(96);
  const rays = Array.from({ length: 72 }, (_, i) => {
    const turn = random() * 2 * Math.PI;
    const far = 50 * Math.sqrt(random());
    // The opening has no pyramids.
    const flat = far < depth / OPENING_SLOPE;
    const first = new Vector3(Math.cos(turn) * far, Math.sin(turn) * far, 0);
    first.z = wallAt(first.x, first.y, depth) + 1.5;
    // One of the four sides, which face the way that the pyramids stand.
    const side = Math.floor(random() * 4) * (Math.PI / 2);
    const faces = flat ? UP.clone() : new Vector3(Math.cos(side) * Math.sin(STEEP), Math.sin(side) * Math.sin(STEEP), Math.cos(STEEP));
    if (faces.dot(SUN) < 0) faces.set(-faces.x, -faces.y, faces.z);
    const thrown = SUN.clone().negate().reflect(faces);
    // Two of three go in where they land, and two of three of the rest at the next pyramid.
    return { first, thrown, bounces: i % 3 !== 0 ? 0 : flat ? 'lost' : i % 9 !== 0 ? 1 : 2, phase: random(), pace: 0.9 + 0.2 * random() };
  });
  const drawn = new Bodies({ shape: rod(5, 3), bodies: several(rays.length, random), look: 'clear = 1.0; gloss = 0.0; return vec3(3.2, 2.7, 1.5);', haze: 0x101c40, thick: 0, depth });
  const [at, way] = [new Vector3(), new Vector3()];
  const turn = new Quaternion();
  const [FALLS, HOP, LASTS] = [70, 6, 190];
  return flowing({
    thing: 'panel', drawn: [drawn], from: 3.9e-4, until: 2.2e-5, reach: 75,
    put(time) {
      rays.forEach(({ first, thrown, bounces, phase, pace }, i) => {
        // 300,000 kilometres in a second, four trillion times slower.
        const gone = part((75 * pace * time) / LASTS + phase) * LASTS - FALLS;
        way.copy(SUN).negate();
        let there = smooth((gone + FALLS) / 12);
        if (gone < 0 || bounces === 0) {
          at.copy(first).addScaledVector(way, gone);
          if (gone > 0) there *= 1 - smooth(gone / 3);
        } else {
          at.copy(first).addScaledVector(thrown, gone);
          way.copy(thrown);
          if (bounces === 1) there *= 1 - smooth((gone - HOP) / 3);
          else {
            // Off the next pyramid it leaves for the sky.
            if (bounces === 2 && gone > HOP) {
              way.set(thrown.x, thrown.y, 1.6).normalize();
              at.copy(first).addScaledVector(thrown, HOP).addScaledVector(way, gone - HOP);
            }
            there *= 1 - smooth((gone - 45) / 20);
          }
        }
        turn.setFromUnitVectors(X, way);
        drawn.put(i, at, Math.max(0.34 * there, 1e-6), turn.x, turn.y, turn.z, turn.w);
      });
    },
  });
}

/** Electrons that light has set free in silicon, and the gaps they leave, wander off by chance. */
export function carriers(depth: number): Crowd {
  const random = seededRandom(97);
  const [PAIRS, LASTS] = [44, 7];
  const pairs = Array.from({ length: PAIRS }, () => {
    const [turn, far] = [random() * 2 * Math.PI, 0.35 * 10 ** (1.45 * random())];
    return { at: new Vector3(Math.cos(turn) * far, Math.sin(turn) * far, 0), phase: random(), ways: Array.from({ length: 2 }, () => Array.from({ length: 12 }, () => random() * 2 * Math.PI)) };
  });
  const glow = (color: string) => `clear = 1.0; gloss = 0.6; return ${color};`;
  const common = { haze: 0x2a2f3a, thick: 0.15, depth };
  const drawn = ['vec3(0.25, 0.85, 2.4)', 'vec3(2.3, 0.5, 0.05)'].map((color) => new Bodies({ shape: lump(2, 0), bodies: several(PAIRS, random), look: glow(color), ...common }));
  const flash = new Bodies({ shape: lump(2, 0), bodies: several(PAIRS, random), look: 'clear = 1.0; return vec3(4.0, 3.6, 2.4);', ...common });
  const at = new Vector3();
  /** The way of something that is knocked about: many swings, and the longer they take the further they go. */
  const strays = (ways: number[], now: number, shift: number) => ways.slice(shift, shift + 6).reduce((sum, phase, i) => sum + (Math.sin((1.1 + 1.25 * i) * now + phase) - Math.sin(phase)) / (1 + 0.8 * i), 0);
  return flowing({
    thing: 'panel', drawn: [...drawn, flash], from: 2.1e-5, until: 4.8e-7, reach: 14,
    put(time, away) {
      // Never larger than a small dot.
      const size = Math.min(0.11, 0.0085 * away);
      pairs.forEach(({ at: from, phase, ways }, i) => {
        const now = part(time / LASTS + phase) * LASTS;
        const there = smooth(now / 0.25) * (1 - smooth((now - LASTS + 0.8) / 0.8));
        drawn.forEach((bodies, kind) => {
          // Electrons spread 36 square centimetres in a second, and gaps 12.
          const far = 0.75 * (kind === 0 ? 1 : Math.sqrt(1 / 3));
          at.set(from.x + far * strays(ways[kind]!, now, 0), from.y + far * strays(ways[kind]!, now, 6), 0);
          at.z = wallAt(at.x, at.y, depth) + 1.2 * size;
          bodies.put(i, at, Math.max(size * there, 1e-6), 0, 0, 0, 1);
        });
        at.copy(from);
        at.z = wallAt(at.x, at.y, depth) + 1.2 * size;
        flash.put(i, at, Math.max(2.4 * size * smooth(now / 0.08) * (1 - smooth((now - 0.1) / 0.35)), 1e-6), 0, 0, 0, 1);
      });
    },
  });
}
