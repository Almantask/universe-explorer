import type { Site } from '@universe/engine';
import { HIGHEST_ROOF, luckOf, PLINTH, STOREY } from './buildingTiles';
import { SIDE, type Kind, type Material, type Plan, type RoofKnown, type RoofShape } from './buildings';
import { pitchedChance, regionAt, type Look, type Region } from './regions';
import { asPoints, flatRoof, raiseRoof, type Roof, type RoofPlan } from './roofs';

/** What a wall looks like, by the number that the graphics card is told. */
export const FRONT = { blank: 0, house: 1, flats: 2, panels: 3, ribbon: 4, curtain: 5, shed: 6, church: 7, garage: 8, attic: 9, balcony: 10 } as const;
export type Front = keyof typeof FRONT;

/** What an aerial photo tells about a roof: see roofPhotos.ts. */
export interface RoofReading {
  /** How much speaks for a roof that slopes: above 0 for it, below 0 for a flat one. A logarithm of odds. */
  pitched: number;
  /** Which way its ridge runs, in radians anticlockwise from east, if that can be made out. */
  ridge: number | null;
}

/** One side of a building, from a corner to the next. */
export interface Side {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  length: number;
  kind: number;
  /** How many windows there are next to each other, and where this side begins and ends among them. */
  bays: number;
  from: number;
  to: number;
  /** Whether windows go on this side. */
  open: boolean;
}

/** Everything that is needed to draw a building, in metres east and north of its own corner and above the ground at it. */
export interface Design {
  /** Where the walls end. */
  eaves: number;
  /** How far the walls go on around a flat roof. */
  parapet: number;
  overhang: number;
  /** A flat roof is only corners of level triangles, at the height of the eaves. */
  roof: Roof | null;
  flat: [number, number][];
  known: RoofKnown;
  roofLook: { colour: number; material: Material };
  sides: Side[];
  rings: number[][];
  front: Front;
  wall: { colour: number; material: Material };
  /** Windows, doors and the like are framed in this colour. */
  trim: number;
  storey: number;
  floors: number;
  shop: boolean;
  chimneys: readonly (readonly [x: number, y: number, foot: number, top: number])[];
  balconies: boolean;
  /** Small rooms on a flat roof, for a lift or the air. */
  boxes: readonly (readonly [x: number, y: number, dx: number, dy: number, long: number, wide: number, high: number])[];
}

/** Corners this close to a straight line between their neighbours are left out, in metres. */
const STRAIGHT = 0.36;
/** Wider than this, buildings have flat roofs unless something says otherwise. */
const WIDEST = 24;
/** How much it counts what is usual in a region, next to what a photo shows. */
const USUAL = 0.6;

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const between = ([least, most]: readonly [number, number], share: number) => least + (most - least) * share;

/** Works out what a building looks like: from what the map says, then from its photo, and from what is usual there for the rest. The same plan always gives the same building. */
export function design(plan: Plan, unit: number, site: Site, reading: RoofReading | null = null): Design {
  const region = regionAt(site);
  const luck = (n: number) => luckOf(plan.seed, n);
  const outline = simplify(plan, unit);
  const { rings, kinds } = outline;
  const shape = shapeOf(plan, region, outline, reading, luck);
  const total = plan.height;

  let roof: Roof | null = null;
  let known: RoofKnown = { shape: 'flat', from: shape.from };
  let eaves = plan.eaves || total;
  if (shape.shape !== 'flat') {
    const speeds = speedsFor(shape.shape, rings, kinds, shape.ridge, shape.towards);
    const level = speeds && raiseRoof(rings, { profile: [[0, 0], [1000, 1000]], speeds: [speeds] });
    if (level) {
      const slope = shape.shape === 'pyramidal' || plan.kind === 'church' ? Math.max(0.9, region.slope[1]) : between(region.slope, luck(4)) * (shape.shape === 'skillion' ? 0.35 : 1);
      let rise = plan.roof.height || Math.min(plan.kind === 'church' ? 16 : HIGHEST_ROOF, slope * level.depth);
      const round = shape.shape === 'dome' || shape.shape === 'onion' || shape.shape === 'round';
      if (round && !plan.roof.height) rise = level.depth;
      rise = plan.eaves ? Math.min(rise, Math.max(0.5, total - plan.eaves)) : Math.min(rise, Math.max(total * 0.25, total - 2.1));
      if (rise > 0.2) {
        roof = finish(shape.shape, rings, kinds, speeds, level, rise, luck(5));
        eaves = plan.eaves || total - rise;
        known = { shape: shape.shape, from: shape.from };
      }
    }
  }
  const { kind, floors: counted } = plan;
  const area = outline.area;
  const parapet = roof || area < 60 || plan.piece || kind === 'greenhouse' || total - plan.raised < 3 ? 0 : 0.35 + 0.5 * luck(6);
  if (!roof) eaves = plan.eaves ? Math.min(total, plan.eaves + 0.25) : Math.max(total * 0.8, total - parapet);

  // Whole floors that fill the wall between the ground and the eaves.
  const usual = STOREY[kind];
  const wall = eaves - plan.raised - PLINTH;
  const floors = Math.max(1, counted && !plan.eaves ? Math.min(counted, Math.round(wall / 2.4)) : Math.round(wall / (kind === 'industry' || kind === 'church' || kind === 'shop' ? Math.max(usual, wall / 3) : usual)));
  const storey = Math.min(12, Math.max(2.2, wall / floors));

  const dressed = dress(plan, region, floors, area, (n) => luckOf(plan.family, n));
  const bay = bayOf(dressed.front, storey, luck(7));
  const sides = measure(outline, bay);
  const shop = dressed.front !== 'shed' && dressed.front !== 'church' && dressed.front !== 'garage' && (kind === 'shop' || (kind !== 'house' && kind !== 'school' && floors > 1 && kinds.includes(SIDE.party) && luck(8) < 0.45));
  const flat = roof ? [] : flatRoof(rings.map(asPoints));

  return {
    eaves, parapet, roof, flat, known, rings, sides, ...dressed, storey, floors, shop,
    overhang: roof ? (kind === 'church' || shape.shape === 'mansard' || shape.shape === 'dome' ? 0.15 : 0.25 + 0.3 * luck(9)) : 0,
    chimneys: roof && !plan.piece && ['house', 'flats', 'other'].includes(kind) && luck(10) < region.chimneys ? chimneysOn(roof, eaves, area, luck) : [],
    balconies: (dressed.front === 'flats' || dressed.front === 'panels') && floors >= 3 && plan.raised === 0 && luck(11) < (kinds.includes(SIDE.party) ? 0.2 : 0.65),
    boxes: !roof && area > 220 && floors >= 3 && kind !== 'industry' && kind !== 'greenhouse' ? boxesOn(rings, sides, area, luck) : [],
  };
}

/** How a roof could lie on a building: the way its ridge runs, and the roof itself with a slope of a metre for each metre. */
export interface Trial {
  shape: 'gabled' | 'hipped';
  ridge: number;
  roof: Roof;
}

/** The pitched roofs that a building could have: gables at either pair of ends, or slopes to all sides. */
export function trialsFor(plan: Plan, unit: number): { trials: Trial[]; outline: Outlined } {
  const outline = simplify(plan, unit);
  const { rings, kinds } = outline;
  const { angle } = axisOf(rings[0]!);
  const trials: Trial[] = [];
  for (const [shape, ridge] of [['gabled', angle], ['gabled', angle + Math.PI / 2], ['hipped', angle]] as const) {
    const speeds = speedsFor(shape, rings, kinds, ridge, null);
    const roof = speeds && raiseRoof(rings, { profile: [[0, 0], [1000, 1000]], speeds: [speeds] });
    if (roof) trials.push({ shape, ridge, roof });
  }
  return { trials, outline };
}

export interface Outlined {
  rings: number[][];
  /** What each side is, through all rings: see SIDE. */
  kinds: number[];
  area: number;
}

/** The outline in metres from its first corner, x east and y north, without corners that hardly bend. */
function simplify(plan: Plan, unit: number): Outlined {
  const [x0, y0] = plan.rings[0]!;
  const rings: number[][] = [];
  const kinds: number[] = [];
  let area = 0;
  let first = 0;
  for (const source of plan.rings) {
    const count = source.length / 2;
    let corners = Array.from({ length: count }, (_, i) => ({ x: (source[i * 2]! - x0!) * unit, y: (y0! - source[i * 2 + 1]!) * unit, kind: plan.sides[first + i]! }));
    first += count;
    while (corners.length > 4) {
      let [best, least] = [-1, STRAIGHT];
      corners.forEach((corner, i) => {
        const [a, b] = [corners.at(i - 1)!, corners[(i + 1) % corners.length]!];
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9;
        const off = Math.abs((corner.x - a.x) * (b.y - a.y) - (corner.y - a.y) * (b.x - a.x)) / length;
        const along = ((corner.x - a.x) * (b.x - a.x) + (corner.y - a.y) * (b.y - a.y)) / length;
        // A window more or less next to the neighbour's wall matters less than a clean shape, unless the wall is long.
        const mixed = a.kind !== corner.kind && Math.min(Math.hypot(corner.x - a.x, corner.y - a.y), Math.hypot(b.x - corner.x, b.y - corner.y)) > 2.5;
        if (off < least && along > -STRAIGHT && along < length + STRAIGHT && !mixed) [best, least] = [i, off];
      });
      if (best < 0) break;
      const [corner, a] = [corners[best]!, corners.at(best - 1)!];
      const b = corners[(best + 1) % corners.length]!;
      if (Math.hypot(b.x - corner.x, b.y - corner.y) > Math.hypot(corner.x - a.x, corner.y - a.y)) a.kind = corner.kind;
      corners = corners.filter((_, i) => i !== best);
    }
    rings.push(corners.flatMap(({ x, y }) => [x, y]));
    kinds.push(...corners.map(({ kind }) => kind));
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % corners.length]!;
      area += (a.x * b.y - b.x * a.y) / 2;
    });
  }
  return { rings, kinds, area: Math.abs(area) };
}

/** The direction that most of the walls run in, and how far the building reaches along that and across it. */
export function axisOf(ring: readonly number[]): { angle: number; long: number; wide: number; middle: [number, number] } {
  // Walls at right angles count as the same direction, so angles are taken four times.
  let [cos, sin] = [0, 0];
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [dx, dy] = [ring[i]! - ring[j]!, ring[i + 1]! - ring[j + 1]!];
    const [length, angle] = [Math.hypot(dx, dy), Math.atan2(dy, dx) * 4];
    cos += length * Math.cos(angle);
    sin += length * Math.sin(angle);
  }
  const angle = Math.atan2(sin, cos) / 4;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < ring.length; i += 2) {
    const [u, v] = [ring[i]! * c + ring[i + 1]! * s, ring[i + 1]! * c - ring[i]! * s];
    [u0, u1, v0, v1] = [Math.min(u0, u), Math.max(u1, u), Math.min(v0, v), Math.max(v1, v)];
  }
  const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2];
  const middle: [number, number] = [mu * c - mv * s, mu * s + mv * c];
  return u1 - u0 >= v1 - v0 ? { angle, long: u1 - u0, wide: v1 - v0, middle } : { angle: angle + Math.PI / 2, long: v1 - v0, wide: u1 - u0, middle };
}

interface Choice {
  shape: Exclude<RoofShape, ''>;
  from: RoofKnown['from'];
  /** Which way the ridge runs, in radians anticlockwise from east. */
  ridge: number;
  /** Where a lean-to slopes down to, the same way. */
  towards: number | null;
}

function shapeOf(plan: Plan, region: Region, { rings, kinds, area }: Outlined, reading: RoofReading | null, luck: (n: number) => number): Choice {
  const { angle, long, wide } = axisOf(rings[0]!);
  const { roof, kind, floors } = plan;
  const party = partyAngle(rings[0]!, kinds);
  let ridge = angle;
  if (roof.across !== null) ridge = roof.across ? angle + Math.PI / 2 : angle;
  else if (reading?.ridge != null) ridge = reading.ridge;
  else if (party !== null) {
    // Houses in a row have their ridges along the street, but narrow old ones in the Low Countries turn their gables to it.
    const narrow = region.name === 'lowlands' && wide < 8 && plan.height > 9 && long > wide * 1.2;
    ridge = narrow ? party : party + Math.PI / 2;
  } else if (long < wide * 1.35 && luck(12) < 0.3) ridge = angle + Math.PI / 2;
  const towards = roof.towards === null ? null : radians(90 - roof.towards);
  const choice = (shape: Choice['shape'], from: Choice['from']): Choice => ({ shape, from, ridge, towards });

  if (plan.piece) return choice('flat', roof.shape === 'flat' ? 'map' : 'guess');
  if (roof.shape) return choice(roof.shape, 'map');
  // Whatever stands on something else, or is very high, is flat.
  if (plan.raised > 0 || plan.height > 45) return choice('flat', 'guess');
  // The steep lower part of a mansard hardly shows from above, so photos take it for a flat roof. In France, tall old houses that stand wall to wall have one.
  if (region.name === 'france' && (kind === 'flats' || kind === 'other' || kind === 'office') && kinds.includes(SIDE.party) && plan.height > 13 && plan.height < 28 && area < 2500) return choice('mansard', 'guess');
  const usual = pitchedChance(region, kind, floors || Math.round(plan.height / STOREY[kind]), area);
  let from: Choice['from'] = 'guess';
  if (reading && wide < WIDEST * 1.5) {
    // What is usual counts too, as photos can mislead.
    const share = Math.min(0.97, Math.max(0.03, usual));
    if (reading.pitched + USUAL * Math.log(share / (1 - share)) <= 0) return choice('flat', 'photo');
    from = 'photo';
  } else if (wide > WIDEST || luck(13) >= usual) return choice('flat', 'guess');
  if (kind === 'greenhouse' || kind === 'church' || kind === 'farm') return choice('gabled', from);
  if (kind === 'garage' && luck(14) < 0.4) return choice('skillion', from);
  if (region.name === 'france' && kind !== 'house' && plan.height > 13) return choice('mansard', from);
  const compact = long < wide * 1.25 && party === null;
  return choice(luck(14) < region.hipped * (compact ? 1.5 : 1) ? (compact && long < 12 ? 'pyramidal' : 'hipped') : luck(15) < 0.07 ? 'half_hipped' : 'gabled', from);
}

/** Which way the walls run that are shared with the buildings next door, or null if there are none. */
function partyAngle(ring: readonly number[], kinds: readonly number[]): number | null {
  let [cos, sin, sum] = [0, 0, 0];
  for (let i = 0; i < ring.length; i += 2) {
    if (kinds[i / 2] !== SIDE.party) continue;
    const [dx, dy] = [ring[(i + 2) % ring.length]! - ring[i]!, ring[(i + 3) % ring.length]! - ring[i + 1]!];
    const length = Math.hypot(dx, dy);
    if (length < 3) continue;
    cos += length * Math.cos(2 * Math.atan2(dy, dx));
    sin += length * Math.sin(2 * Math.atan2(dy, dx));
    sum += length;
  }
  // On a corner, walls that are shared run both ways and say nothing.
  return sum === 0 || Math.hypot(cos, sin) < 0.4 * sum ? null : Math.atan2(sin, cos) / 2;
}

/** How fast each side moves inwards as the roof rises: not at all where there is a gable. */
function speedsFor(shape: Choice['shape'], rings: number[][], kinds: readonly number[], ridge: number, towards: number | null): number[] | null {
  const speeds: number[] = kinds.map(() => 1);
  const gables = ['gabled', 'half_hipped', 'gambrel', 'saltbox', 'round'].includes(shape);
  const [rx, ry] = [Math.cos(ridge), Math.sin(ridge)];
  let first = 0;
  for (const [r, ring] of rings.entries()) {
    const count = ring.length / 2;
    const sides = Array.from({ length: count }, (_, i) => {
      const [dx, dy] = [ring[((i + 1) % count) * 2]! - ring[i * 2]!, ring[((i + 1) % count) * 2 + 1]! - ring[i * 2 + 1]!];
      const length = Math.hypot(dx, dy) || 1e-9;
      return { dx: dx / length, dy: dy / length, length };
    });
    const at = (i: number) => sides[(i + count) % count]!;
    const set = (i: number, speed: number) => (speeds[first + ((i + count) % count)] = speed);
    const get = (i: number) => speeds[first + ((i + count) % count)]!;
    const crosses = (i: number) => Math.abs(at(i).dx * rx + at(i).dy * ry) < 0.4;
    if (shape === 'skillion') {
      // Only the side that it slopes down to moves: the one that faces there, or one of the long ones.
      const faces = (i: number) => (towards === null ? (crosses(i) ? 0 : 1) * at(i).length : at(i).dy * Math.cos(towards) - at(i).dx * Math.sin(towards));
      const low = sides.reduce((best, _, i) => (faces(i) > faces(best) ? i : best), 0);
      sides.forEach((_, i) => set(i, r === 0 && i === low ? 1 : 0));
    } else {
      sides.forEach((_, i) => {
        if (kinds[first + i] !== SIDE.open && crosses(i)) set(i, 0);
      });
      if (gables && r === 0) {
        const turn = (i: number) => at(i - 1).dx * at(i).dy - at(i).dx * at(i - 1).dy;
        const ends = sides
          .map((side, i) => ({ i, good: (Math.min(at(i - 1).length, at(i + 1).length) / side.length) * (crosses(i) ? 4 : 1), length: side.length }))
          .filter(({ i, good, length }) => turn(i) > 0.7 && turn(i + 1) > 0.7 && at(i - 1).dx * at(i + 1).dx + at(i - 1).dy * at(i + 1).dy < -0.85 && length < 20 && good > 1.05)
          .sort((a, b) => b.good - a.good);
        for (const { i } of ends) if (get(i - 1) > 0 && get(i + 1) > 0) set(i, 0);
      }
    }
    // Two sides in one line can only move together.
    for (let round = 0; round < 2; round++) {
      sides.forEach((side, i) => {
        const next = at(i + 1);
        if (Math.abs(side.dx * next.dy - next.dx * side.dy) < 0.06 && side.dx * next.dx + side.dy * next.dy > 0 && get(i) !== get(i + 1)) {
          set(i, 0);
          set(i + 1, 0);
        }
      });
    }
    first += count;
  }
  return speeds.some((speed) => speed > 0) ? speeds : null;
}

/** The roof in its final shape, once it is known how far its sides come before they meet. `level` is a plain one that rises a metre for each metre inwards. */
function finish(shape: Choice['shape'], rings: number[][], kinds: readonly number[], speeds: number[], level: Roof, rise: number, luck: number): Roof {
  const { depth } = level;
  const all = speeds.map((speed, i) => (kinds[i] === SIDE.open ? 1 : speed));
  const plans: Partial<Record<RoofShape, () => RoofPlan>> = {
    half_hipped: () => ({ profile: [[0, 0], [depth * 0.55, rise * 0.55], [100, (rise * 100) / depth]], speeds: [speeds, all] }),
    gambrel: () => ({ profile: [[0, 0], [depth * 0.35, rise * 0.65], [depth * 1.01, rise]], speeds: [speeds] }),
    mansard: () => ({ profile: [[0, 0], [Math.min(1.4, depth * 0.35), rise * 0.72], [Math.min(depth * 1.01, 6 + 3 * luck), rise]], speeds: [speeds] }),
    round: () => ({ profile: arc(depth, rise), speeds: [speeds] }),
    dome: () => ({ profile: arc(depth, rise), speeds: [speeds] }),
    onion: () => ({ profile: [[0, 0], [depth * 0.2, rise * 0.4], [depth * 0.6, rise * 0.62], [depth * 0.85, rise * 0.76], [depth * 1.01, rise]], speeds: [speeds] }),
  };
  const special = plans[shape];
  const made = special && raiseRoof(rings, special());
  if (made) return made;
  const scale = rise / depth;
  const lift = (corners: number[]) => corners.map((value, i) => (i % 3 === 2 ? value * scale : value));
  return { ...level, slopes: lift(level.slopes), gables: level.gables.map(({ side, corners }) => ({ side, corners: lift(corners) })), peak: [level.peak[0], level.peak[1], rise] };
}

/** A quarter of a circle, in a few straight steps. */
const arc = (depth: number, rise: number): [number, number][] => [0, 1, 2, 3, 4, 5].map((i) => {
  const angle = (i / 5) * (Math.PI / 2);
  return [depth * 1.01 * (1 - Math.cos(angle)), rise * Math.sin(angle)];
});

const SHEETS: readonly Look[] = [[0xb9bec2, 'metal', 3], [0xd7d8d5, 'metal', 3], [0x8fa0ad, 'metal'], [0xa7a294, 'metal', 2], [0x7d8a80, 'metal'], [0xc4bfb4, 'concrete', 2]];
const OFFICES: readonly Look[] = [[0x6d8291, 'glass', 3], [0x54646c, 'glass', 2], [0xc9c6be, 'concrete', 3], [0xa79f92, 'stone', 2], [0x8d8f90, 'metal', 2], [0x7a5a4a, 'brick']];
const CHURCHES: readonly Look[] = [[0xece7da, 'plaster', 4], [0xe3cd98, 'plaster', 2], [0x9a5542, 'brick', 3], [0xbcb19a, 'stone', 3]];
const BARNS: readonly Look[] = [[0x8a6f56, 'boards', 3], [0xb7b4ab, 'metal', 2], [0x9c5a44, 'brick', 2], [0xcdc7b8, 'brick', 2]];
const FLAT_ROOFS: readonly Look[] = [[0x8b8984, 'gravel', 3], [0x9c9a94, 'gravel', 3], [0x6f6e6b, 'gravel', 2], [0xb5b2aa, 'gravel', 2]];
const TRIMS = [0xeeebe2, 0xeeebe2, 0xe3dfd4, 0x6b5444, 0x54585a, 0x8a7a66];

function pick(looks: readonly Look[], luck: number): Look {
  const whole = looks.reduce((sum, [, , share = 1]) => sum + share, 0);
  let left = luck * whole;
  return looks.find(([, , share = 1]) => (left -= share) < 0) ?? looks[0]!;
}

/** A little lighter or darker than it is written down, as no two walls are the same. */
function shade(colour: number, by: number): number {
  const part = (shift: number) => Math.min(255, Math.max(0, Math.round(((colour >> shift) & 255) * by))) << shift;
  return part(16) | part(8) | part(0);
}

/** What the walls and the roof are made of, and what kind of windows there are. */
function dress(plan: Plan, region: Region, floors: number, area: number, luck: (n: number) => number): Pick<Design, 'front' | 'wall' | 'trim' | 'roofLook'> {
  const { kind } = plan;
  const looks: Partial<Record<Kind, readonly Look[]>> = { industry: SHEETS, office: floors > 3 ? OFFICES : region.flats, church: CHURCHES, farm: BARNS, house: region.house, garage: luck(16) < 0.3 ? SHEETS : region.house, greenhouse: [[0xb9cdc8, 'glass']] };
  const [usual, made] = pick(looks[kind] ?? region.flats, luck(2));
  const colour = plan.wall.colour ?? (plan.wall.material === 'brick' && made !== 'brick' ? 0x96563f : shade(usual, 0.92 + 0.16 * luck(3)));
  const material = plan.wall.material || (plan.wall.colour === null ? made : made === 'glass' ? 'plaster' : made);

  let front: Front = 'flats';
  if (kind === 'house') front = 'house';
  else if (kind === 'garage') front = 'garage';
  else if (kind === 'industry' || kind === 'farm') front = 'shed';
  else if (kind === 'shop') front = floors > 1 ? 'flats' : 'blank';
  else if (kind === 'church') front = 'church';
  else if (kind === 'greenhouse' || material === 'glass') front = 'curtain';
  else if (kind === 'office') front = luck(17) < 0.45 ? 'ribbon' : 'flats';
  else if (kind === 'school') front = luck(17) < 0.4 ? 'ribbon' : 'flats';
  else if (kind === 'flats' && material === 'concrete' && floors >= 4 && luck(17) < region.panels + 0.2) front = 'panels';
  else if (area < 130 && floors <= 2) front = 'house';

  const { roof } = plan;
  const pitched = pick(region.roofs, luck(18));
  const flat = pick(FLAT_ROOFS, luck(18));
  const sheet = kind === 'industry' || kind === 'greenhouse';
  const [roofColour, roofMade] = roof.shape === 'flat' || sheet ? flat : pitched;
  const roofMaterial = roof.material || (kind === 'greenhouse' ? 'glass' : roofMade);
  return {
    front,
    wall: { colour, material },
    trim: TRIMS[Math.floor(luck(19) * TRIMS.length)]!,
    roofLook: { colour: roof.colour ?? (kind === 'greenhouse' ? 0x9fb8b4 : roofColour), material: roofMaterial },
  };
}

/** Flat roofs that nobody described are covered with gravel or felt. */
export const flatLook = (plan: Plan): Design['roofLook'] => {
  const [colour, material] = pick(FLAT_ROOFS, luckOf(plan.family, 18));
  return { colour: plan.roof.colour ?? colour, material: plan.roof.material || material };
};

/** Metres from the middle of a window to that of the next. */
function bayOf(front: Front, storey: number, luck: number): number {
  switch (front) {
    case 'curtain':
      return 1.5 + 0.5 * luck;
    case 'ribbon':
      return 3 + luck;
    case 'panels':
      return 3 + 0.4 * Math.round(luck * 2);
    case 'church':
      return 3.4 + luck;
    case 'shed':
      return 4.5 + 1.5 * luck;
    case 'garage':
      return 3;
    default:
      return Math.max(1.9, Math.min(3.6, 2.2 + 1.2 * luck + (storey > 3.3 ? 0.2 : 0)));
  }
}

/** Counts out the windows along each front. Short sides that bend only a little, as on a round tower, share one row of them. */
function measure({ rings, kinds }: Outlined, bay: number): Side[] {
  const found: Side[] = [];
  let first = 0;
  for (const ring of rings) {
    const count = ring.length / 2;
    const sides = Array.from({ length: count }, (_, i): Side => {
      const [ax, ay, bx, by] = [ring[i * 2]!, ring[i * 2 + 1]!, ring[((i + 1) % count) * 2]!, ring[((i + 1) % count) * 2 + 1]!];
      const kind = kinds[first + i]!;
      return { ax, ay, bx, by, length: Math.hypot(bx - ax, by - ay), kind, bays: 0, from: 0, to: 0, open: kind === SIDE.open };
    });
    const goesOn = (i: number) => {
      const [a, b] = [sides[(i + count - 1) % count]!, sides[i % count]!];
      const cos = ((a.bx - a.ax) * (b.bx - b.ax) + (a.by - a.ay) * (b.by - b.ay)) / (a.length * b.length || 1);
      return a.kind === b.kind && (cos > 0.985 || (cos > 0.86 && Math.min(a.length, b.length) < 3.2));
    };
    let start = 0;
    while (start < count && goesOn(start)) start++;
    if (start === count) start = 0;
    for (let i = start; i < start + count; ) {
      let j = i + 1;
      while (j < start + count && goesOn(j)) j++;
      const front = Array.from({ length: j - i }, (_, k) => sides[(i + k) % count]!);
      const length = front.reduce((sum, side) => sum + side.length, 0);
      const bays = Math.max(1, Math.round(length / bay));
      let along = 0;
      for (const side of front) {
        side.bays = bays;
        side.from = (along / length) * bays;
        side.to = ((along += side.length) / length) * bays;
        // Too narrow for a window.
        if (length < 1.7) side.open = false;
      }
      i = j;
    }
    found.push(...sides);
    first += count;
  }
  return found;
}

/** How high a roof is over a place, in metres above the eaves, or null beside it. */
export function heightOn({ slopes }: Roof, x: number, y: number): number | null {
  for (let i = 0; i < slopes.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => slopes[i + n]!) as [number, number, number, number, number, number, number, number, number];
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-6) continue;
    const s = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
    const t = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
    if (s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6) return az + s * (bz - az) + t * (cz - az);
  }
  return null;
}

function chimneysOn(roof: Roof, eaves: number, area: number, luck: (n: number) => number): Design['chimneys'] {
  const found: [number, number, number, number][] = [];
  const [px, py, top] = roof.peak;
  const count = area > 350 ? 3 : luck(20) < 0.25 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const [turn, away] = [luck(21 + i) * 2 * Math.PI, 0.6 + luck(24 + i) * Math.min(6, Math.sqrt(area) * 0.35)];
    const [x, y] = [px + Math.cos(turn) * away, py + Math.sin(turn) * away];
    const high = heightOn(roof, x, y);
    if (high !== null && high > top * 0.35) found.push([x, y, eaves + high - 0.8, eaves + Math.max(high + 0.9, top + 0.45)]);
  }
  return found;
}

function boxesOn(rings: number[][], sides: Side[], area: number, luck: (n: number) => number): Design['boxes'] {
  const { angle, long, wide, middle } = axisOf(rings[0]!);
  if (wide < 9) return [];
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const found: Design['boxes'][number][] = [];
  const count = Math.min(5, Math.max(1, Math.round(long / 24)));
  for (let i = 0; i < count; i++) {
    const along = ((i + 0.35 + 0.3 * luck(30 + i)) / count - 0.5) * long;
    const off = (luck(35 + i) - 0.5) * wide * 0.25;
    const [x, y] = [middle[0] + dx * along - dy * off, middle[1] + dy * along + dx * off];
    const [half, side] = [1.6 + 1.4 * luck(40 + i), 1.3 + 0.9 * luck(45 + i)];
    if (area > 90 && sides.every((one) => distanceTo(one, x, y) > Math.hypot(half, side) + 0.8) && isInside(rings, x, y)) found.push([x, y, dx, dy, half, side, 1.9 + 1.2 * luck(50 + i)]);
  }
  return found;
}

function distanceTo({ ax, ay, bx, by, length }: Side, x: number, y: number): number {
  const share = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (length * length || 1)));
  return Math.hypot(ax + (bx - ax) * share - x, ay + (by - ay) * share - y);
}

function isInside(rings: number[][], x: number, y: number): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const [ay, by] = [ring[j + 1]!, ring[i + 1]!];
      if (ay > y !== by > y && x < ((ring[i]! - ring[j]!) * (y - ay)) / (by - ay) + ring[j]!) inside = !inside;
    }
  }
  return inside;
}
