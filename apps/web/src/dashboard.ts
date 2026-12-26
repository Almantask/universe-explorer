import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  Vector4,
  type Material,
  type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CockpitLayout, Box } from './cockpit';
import { box, disc, Engraving, FAINT, WHITE, type Panelling, type Surface } from './panelling';
import { FLATTENED } from './radar';

/** How far the dashboard is turned away from whoever looks at it, in radians. */
export const TILT = Math.acos(FLATTENED);
/** How far the stick may stand out above the dashboard. */
export const ROOM = 70;
/** How many pixels of the page one piece of the pattern on the metal covers. */
const PATTERN = 230;
/** Gaps between the controls at least this wide have something in them. */
const WORTH_FILLING = 54;

const glowing = (color: string, strength = 1) => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), toneMapped: false });

/** What everything in the ship is made of. */
export function makeMaterials(panelling: Panelling) {
  const made = (color: string, rough: number, metal: number, grain: number, wear: number, fine = 1, drawn = false, used = 1) => panelling.material({ color, rough, metal, grain, wear, fine, drawn, used });
  const materials = {
    wall: made('#4a525b', 0.7, 0.15, 0.07, 0.45),
    hull: made('#363d45', 0.66, 0.15, 0.07, 0.4, 1, true),
    plate: made('#6d7882', 0.55, 0.15, 0.045, 0.9, 1, true),
    key: made('#4b5560', 0.46, 0, 0.04, 0.55, 1, true),
    main: made('#cf5a0c', 0.42, 0, 0.03, 0.6, 1, true, 0.7),
    pad: made('#2a2d32', 0.78, 0, 0.42, 0, 1.3, true),
    steel: made('#c3c8cd', 0.26, 0.95, 0.03, 0, 2),
    dark: made('#2c3036', 0.42, 0.4, 0.05, 0.4, 1.4),
    rubber: made('#24272b', 0.72, 0, 0.16, 0, 1.6),
    grip: made('#33373d', 0.5, 0, 0.26, 0, 1.6),
    accent: made('#e06a14', 0.38, 0, 0.05, 0.35, 1.5),
    red: made('#c4160d', 0.22, 0, 0.02, 0, 2),
    glass: made('#02060a', 0.2, 0, 0, 0, 1, false, 0.08),
    lamp: glowing('#ffd7a0', 1.2),
    lit: glowing('#7fd4ff', 1.1),
    unlit: glowing('#1c3a4a'),
    green: glowing('#59e39a', 0.9),
    amber: glowing('#ffb24d', 0.95),
  };
  // Or the lamps in it would hide the numbers.
  materials.glass.envMapIntensity = 0.3;
  // How dark it gets beside these is part of the drawing, so there is no need to work out their shadows.
  for (const flat of [materials.hull, materials.plate, materials.pad, materials.glass]) flat.userData.flat = true;
  return materials;
}
export type Materials = ReturnType<typeof makeMaterials>;

/** What moves on a dashboard, and what is drawn on it. */
export interface Dashboard {
  surface: Surface;
  stick: Group | null;
  lever: Lever | null;
}

interface Lever {
  group: Group;
  from: number;
  to: number;
  marks: Mesh[];
}

const UPRIGHT = [Math.PI / 2, 0, 0] as const;

/** Builds the dashboard into `parts`. On it, x goes right, y away from whoever sits there, and z up. `far` is how far away the eye is. */
export function buildDashboard(parts: Group, layout: CockpitLayout, far: number, materials: Materials, panelling: Panelling, sharpness: number): Dashboard {
  const { hull, plate, key, main, pad, dark, glass, lamp } = materials;
  const { width, height, dash } = layout;
  const middle = height - (dash + ROOM) / 2;
  /** Where on the dashboard a place on the page is, and how much larger things have to be there. */
  const on = (x: number, y: number) => {
    const [right, up] = [x - width / 2, middle - y];
    const scale = 1 / (1 - (Math.tan(TILT) * up) / far);
    return { x: right * scale, y: up * scale * Math.cos(TILT) - (1 - scale) * far * Math.sin(TILT), scale };
  };
  const under = ({ x, y, width: across, height: down }: Box) => {
    const [top, bottom] = [on(x + across / 2, y), on(x + across / 2, y + down)];
    return { x: (top.x + bottom.x) / 2, y: (top.y + bottom.y) / 2, width: (across * (top.scale + bottom.scale)) / 2, depth: top.y - bottom.y };
  };
  const raised = (place: ReturnType<typeof under>, thick: number, material: Material, round: number, sunk = 2) =>
    add(parts, new RoundedBoxGeometry(place.width, place.depth, thick, 4, Math.min(round, thick / 2.01)), material, [place.x, place.y, thick / 2 - sunk]);

  const edge = on(width / 2, height - dash).y;
  const near = on(width / 2, height).y - 12;
  const reach = width / 2 + 40;
  const art = new Engraving({ left: -reach, near, width: 2 * reach, depth: edge + 22 - near }, sharpness);
  const glowAt = new Vector4(0, 0, -1e4, edge - 5);

  // The hull itself, and a padded roll along its far edge.
  const profile = new Shape([[-900, 0], [edge - 7, 0], [edge - 3, 8], [edge + 14, 8], [edge + 14, -300], [-900, -300]].map(([y, z]) => new Vector2(y, z)));
  const body = new ExtrudeGeometry(profile, { depth: 3 * width, bevelEnabled: false });
  // The profile was drawn from the side.
  body.rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(-1.5 * width, 0, 0);
  add(parts, body, hull);
  const roll = new CylinderGeometry(7.4, 7.4, 3 * width, 28, 1).rotateZ(Math.PI / 2);
  add(parts, roll, pad, [0, edge + 6, 7.4]);
  add(parts, new BoxGeometry(3 * width, 1.8, 1.4), lamp, [0, edge - 5.4, 5.2], [0.5, 0, 0]);
  add(parts, new BoxGeometry(3 * width, 3.6, 1.6), dark, [0, edge - 7.4, 0.6]);
  // Seams and stitches in the padding.
  const every = 64;
  for (let x = -Math.floor(reach / every) * every; x < reach; x += every) {
    art.cut((pen) => (pen.moveTo(x, edge - 4), pen.lineTo(x, edge + 20)), 0.5, 1.6);
    for (const side of [-2.6, 2.6]) for (let y = edge - 2; y < edge + 18; y += 3.2) art.line([x + side, y], [x + side, y + 1.7], 'rgb(150 146 134 / 0.75)', 0.7);
  }

  // Joints between the sheets that the hull is made of.
  const holders = layout.plates.map(under);
  const sheets = holders.flatMap(({ x, width: across }) => [x - across / 2 - 6, x + across / 2 + 6]).filter((x) => Math.abs(x) < reach);
  for (const x of sheets) art.cut((pen) => (pen.moveTo(x, near), pen.lineTo(x, edge - 12)), 0.45, 0.9);

  for (const place of holders) {
    const { x, y, width: across, depth } = place;
    raised(place, 7, plate, 3);
    art.stand(box(x, y, across, depth, 3), 0.35);
    art.cut(box(x, y, across - 5, depth - 5, 3), 0.3, 0.8);
    art.paint(box(x, y, across - 5, depth - 5, 3), 'rgb(12 14 16 / 0.35)', 0.9);
    for (const [right, up] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) art.screw(x + right * (across / 2 - 8.5), y + up * (depth / 2 - 9), 2.5);
  }

  for (const { box: at, main: large } of layout.keys) {
    const place = under(at);
    const { x, y, width: across, depth } = place;
    const housing = { ...place, width: across + 5, depth: depth + 6 };
    if (large) {
      const [outer, inner] = [box(x, y, across + 17, depth + 18, 4), box(x, y, across + 4, depth + 5, 6)];
      art.stripes((pen) => (outer(pen), pen.closePath(), inner(pen)), 6);
      art.cut(outer, 0.4, 0.9);
    }
    raised(housing, 7, dark, 3);
    art.stand(box(x, y, housing.width, housing.depth, 5), 0.6);
    raised(place, 15, large ? main : key, 5.5);
    art.stand(box(x, y, across - 3, depth - 3, 5), 1);
    // A shallow dip for the finger, and paint that has been rubbed thin.
    art.cut(box(x, y, across - 13, depth - 12, 6), 0.06);
    art.cut(box(x, y, across - 13, depth - 12, 6), 0.18, 1.1);
  }

  const screens = layout.screens.map(under);
  for (const place of screens) {
    const { x, y, width: across, depth } = place;
    frameOf(parts, { ...place, width: across + 7, depth: depth + 8 }, 4.4, 8.5, dark);
    add(parts, new BoxGeometry(across + 2, depth + 2, 1), glass, [x, y, 5.6]);
    art.stand(box(x, y, across + 7, depth + 8, 5), 0.55);
  }

  if (layout.radar) {
    const { x, y, width: across } = layout.radar;
    const at = on(x + across / 2, y + layout.radar.height / 2);
    buildRing(parts, at, (across / 2) * at.scale, materials);
    engraveRing(art, at, (across / 2) * at.scale, holders.find((place) => Math.abs(place.x - at.x) < place.width / 2));
    glowAt.set(at.x, at.y, (across / 2) * at.scale + 9, edge - 5);
  }

  // The page writes on these what the stick and the lever are for.
  for (const part of [layout.helm, layout.speed]) {
    if (!part) continue;
    const { x, y, width: across, depth } = under({ x: part.x + part.width * 0.14, y: part.y + part.height - 21, width: part.width * 0.72, height: 18 });
    art.placard(x, y, across, depth);
  }

  const stick = layout.helm ? buildStick(parts, art, on(layout.helm.x + layout.helm.width / 2, layout.helm.y + layout.helm.height * 0.6), layout.helm, materials) : null;
  const lever = layout.speed ? buildLever(parts, art, under(layout.speed), materials) : null;

  // On a wide page there is room between the controls for the rest of what a ship needs.
  const taken = [...holders, ...layout.keys.map((one) => under(one.box)), ...screens].map(({ x, width: across }) => [x - across / 2 - 14, x + across / 2 + 14] as const).sort((a, b) => a[0] - b[0]);
  const across = { near: near + 22, far: edge - 15 };
  let from = -reach + 26;
  let kind = 0;
  for (const [left, right] of [...taken, [reach - 26, reach] as const]) {
    if (left - from > WORTH_FILLING) fill(parts, art, { left: from, right: left, ...across }, kind++, materials);
    from = Math.max(from, right);
  }

  join(parts, lever ? [...lever.marks] : []);
  return { stick, lever, surface: panelling.develop(art, glowAt) };
}

/** A raised frame round a screen, open in the middle. */
function frameOf(parts: Group, { x, y, width, depth }: { x: number; y: number; width: number; depth: number }, thick: number, high: number, material: Material): void {
  const [w, d] = [width / 2, depth / 2];
  const round = (pen: Shape, by: number, r: number) => {
    const [a, b] = [w - by, d - by];
    pen.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b).lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b);
    return pen;
  };
  const shape = round(new Shape(), 1.2, 5);
  shape.holes.push(round(new Shape(), thick, 3));
  add(parts, new ExtrudeGeometry(shape, { depth: high - 1.4, bevelSize: 1.2, bevelThickness: 1.4, bevelSegments: 3, curveSegments: 5 }), material, [x, y, 0]);
}

/** What the radar sits in: a flange, a ring that can be turned, and a bright edge down to the glass. */
function buildRing(parts: Group, { x, y }: { x: number; y: number }, radius: number, { steel, dark, rubber }: Materials): void {
  const outer: [number, number][] = [[radius + 10, 2], [radius + 10, 5.4], [radius + 9, 6.4], [radius + 6.4, 6.6]];
  add(parts, turned(outer, 72), dark, [x, y, 0]);
  // Knurled, for gloves.
  const ridges = 96;
  const ring = new LatheGeometry([[radius + 6.4, 5], [radius + 6.2, 10], [radius + 5, 11.4], [radius + 2.6, 11.6]].map(([r, z]) => new Vector2(r, z)), 2 * ridges);
  const places = ring.getAttribute('position');
  for (let i = 0; i < places.count; i++) {
    const [a, b] = [places.getX(i), places.getZ(i)];
    const away = Math.hypot(a, b);
    if (away < radius + 5.6) continue;
    const share = 1 - (Math.round((Math.atan2(b, a) / Math.PI) * ridges) % 2 === 0 ? 0 : 0.9 / away);
    places.setXYZ(i, a * share, places.getY(i), b * share);
  }
  ring.computeVertexNormals();
  add(parts, ring.rotateX(Math.PI / 2), rubber, [x, y, 0]);
  add(parts, turned([[radius + 3, 11.4], [radius + 2.2, 12.2], [radius + 1.2, 11.8], [radius + 0.2, 8.4], [radius - 1.5, 5]], 90), steel, [x, y, 0]);
  add(parts, new CylinderGeometry(radius, radius, 2, 60), dark, [x, y, 5], UPRIGHT);
}

/** The scale round the radar, and the small lamps in the corners that it leaves. */
function engraveRing(art: Engraving, { x, y }: { x: number; y: number }, radius: number, holder?: { x: number; y: number; width: number; depth: number }): void {
  art.stand(disc(x, y, radius + 10), 0.8);
  const inside = (right: number, up: number) => !holder || (Math.abs(right - holder.x) < holder.width / 2 - 4 && Math.abs(up - holder.y) < holder.depth / 2 - 4);
  for (let degrees = 0; degrees < 360; degrees += 5) {
    const turn = (degrees * Math.PI) / 180;
    const [across, up] = [Math.sin(turn), Math.cos(turn)];
    const long = degrees % 30 === 0;
    const [from, to] = [radius + 12, radius + (long ? 16.5 : 14)];
    if (!inside(x + across * to, y + up * to)) continue;
    art.line([x + across * from, y + up * from], [x + across * to, y + up * to], long ? WHITE : FAINT, long ? 0.9 : 0.6);
  }
}

/** The stick: a metal base, a boot of rubber, and a grip shaped for a hand. */
function buildStick(parts: Group, art: Engraving, at: { x: number; y: number }, { width, height }: Box, { dark, steel, rubber, grip, accent, red }: Materials): Group {
  const size = Math.min(width / 118, height / 116);
  const base = new Group();
  base.position.set(at.x, at.y, 5);
  base.scale.setScalar(size);
  parts.add(base);
  add(base, turned([[47, -2], [47, 2.2], [45.6, 3.4], [40, 3.6], [38.4, 2.4]], 72), dark);
  add(base, turned([[40.6, 3], [40, 4.6], [38.6, 5], [37.2, 4.4], [36.8, 2]], 72), steel);
  // Folds that get smaller towards the top.
  const folds: [number, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const [out, up] = [36.5 - 4.3 * i, 1 + 3.9 * i];
    folds.push([out, up], [out - 0.6, up + 2.2], [out - 3.4, up + 2.9], [out - 5, up + 2.4]);
  }
  add(base, turned(folds, 56), rubber);
  for (let i = 0; i < 6; i++) {
    const turn = ((i + 0.5) * Math.PI) / 3;
    const [x, y] = [43 * Math.cos(turn), 43 * Math.sin(turn)];
    add(base, new CylinderGeometry(1.7, 1.9, 1.4, 6), steel, [x, y, 3.8], [Math.PI / 2, turn, 0]);
  }
  art.stand(disc(at.x, at.y, 47 * size), 0.7);
  // Which way is which.
  for (const i of [0, 1, 3]) {
    const turn = (i * Math.PI) / 2;
    const [across, up] = [Math.sin(turn), Math.cos(turn)];
    const place = (out: number, side: number): [number, number] => [at.x + size * (across * out + up * side), at.y + size * (up * out - across * side)];
    art.paint((pen) => (pen.moveTo(...place(55, 0)), pen.lineTo(...place(50, 3.4)), pen.lineTo(...place(50, -3.4)), pen.closePath()), WHITE);
  }

  const stick = new Group();
  stick.position.z = 14;
  base.add(stick);
  add(stick, new CylinderGeometry(4.6, 5.4, 24, 18), steel, [0, 0, 12], UPRIGHT);
  add(stick, turned([[8.6, 20], [9.4, 21], [9.4, 25], [8.4, 26.4]], 24), accent);
  // Ledge for the hand, waist, belly for the fingers, neck, and a head that leans over a little.
  const rings = [
    [25, 0, 9.5, 9.5], [27, -0.6, 14.5, 13.4], [29.5, -1, 16, 14.8], [32, -0.8, 14.6, 13.4], [36, 0, 11.4, 11.4], [44, 0.8, 11.6, 12.6],
    [53, 1.2, 12.6, 13.4], [61, 0.8, 12, 12.4], [67, 0, 11.4, 11.2], [73, -0.8, 13, 12.2], [80, -1.4, 14.6, 13], [86, -1.4, 14.2, 12.4], [90.5, -0.8, 11.2, 9.6], [92.6, -0.4, 6, 5], [93, -0.4, 0.1, 0.1],
  ] as const;
  add(stick, loft(rings.map(([z, y, across, deep]) => ({ z, y, across, deep }))), grip);
  // Grooves for the fingers, a seam, and what the thumb finds.
  for (let i = 0; i < 3; i++) add(stick, new TorusGeometry(12.1 + 0.25 * i, 0.8, 6, 40), rubber, [0, 0.9, 43 + 7 * i], [0.05, 0, 0]);
  add(stick, new CylinderGeometry(6.4, 7.4, 3, 28), dark, [-2.6, -8.2, 90.2], [1.05, 0, 0]);
  add(stick, new SphereGeometry(5.2, 24, 14), red, [-2.6, -8.4, 91]);
  add(stick, new RoundedBoxGeometry(11, 3, 15, 3, 1.4), dark, [2.4, -13.2, 74], [0.12, 0, 0]);
  for (const up of [-3.4, 0, 3.4]) add(stick, new RoundedBoxGeometry(7.6, 2, 1.5, 2, 0.7), steel, [2.4, -14.8, 74 + up], [0.12, 0, 0]);
  add(stick, new RoundedBoxGeometry(5.4, 5, 9, 3, 2), accent, [0, 13, 74], [-0.25, 0, 0]);
  join(base, [stick]);
  join(stick, []);
  return stick;
}

/** The lever for speed, in a slot with a scale of lamps beside it. */
function buildLever(parts: Group, art: Engraving, place: { x: number; y: number; width: number; depth: number }, { steel, dark, rubber, accent, unlit }: Materials): Lever {
  const size = Math.min(1, place.width / 92);
  const length = place.depth - 34;
  const [from, to] = [place.y - length / 2 + 26, place.y + length / 2 - 2];
  const x = place.x - 7 * size;
  const [long, center] = [to - from + 26, (from + to) / 2];
  frameOf(parts, { x, y: center, width: 24 * size, depth: long }, 4 * size, 10, dark);
  add(parts, new BoxGeometry(18 * size, long - 4, 2), rubber, [x, center, 5]);
  // Brushes that close behind the arm.
  for (let y = from - 8; y < to + 9; y += 1.7) for (const side of [-1, 1]) add(parts, new BoxGeometry(6 * size, 0.8, 0.8), rubber, [x + side * 3.6 * size, y, 8], [0, side * 0.25, 0.1 * Math.sin(9 * y)]);
  art.stand(box(x, center, 24 * size, long, 5), 0.7);

  const steps = 8;
  const at = (i: number) => from + ((to - from) * i) / steps;
  const beside = x + 25 * size;
  add(parts, new RoundedBoxGeometry(13 * size, to - from + 12, 3, 3, 1.4), dark, [beside, center, 5.6]);
  art.stand(box(beside, center, 13 * size, to - from + 12, 2), 0.5);
  const marks = Array.from({ length: steps + 1 }, (_, i) => add(parts, new BoxGeometry(8.6 * size, 3.2, 1), unlit, [beside, at(i), 7.2]));
  const left = x - 14.5 * size;
  for (let i = 0; i <= 2 * steps; i++) {
    const [y, whole] = [at(i / 2), i % 4 === 0];
    art.line([left, y], [left - (whole ? 5 : 2.8) * size, y], whole ? WHITE : FAINT, whole ? 0.9 : 0.6);
    if (whole) art.label(String((i / 4) * 25), left - 6.4 * size, y, 5.6 * size, { align: 'right' });
  }

  const group = new Group();
  group.position.set(x, from, 5);
  parts.add(group);
  add(group, new RoundedBoxGeometry(5.4 * size, 9 * size, 38, 3, 1.6), steel, [0, 0, 17]);
  const lying = [0, 0, Math.PI / 2] as const;
  add(group, new CapsuleGeometry(8.2 * size, 22 * size, 10, 28), accent, [0, 0, 40], lying);
  for (let i = -2; i <= 2; i++) add(group, new TorusGeometry(8.2 * size, 1.05 * size, 8, 30), rubber, [3.9 * i * size, 0, 40], [0, Math.PI / 2, 0]);
  for (const side of [-1, 1]) add(group, new CylinderGeometry(8.7 * size, 8.7 * size, 1.6 * size, 28), dark, [side * 11.6 * size, 0, 40], lying);
  join(group, []);
  return { group, from, to, marks };
}

interface Room {
  left: number;
  right: number;
  near: number;
  far: number;
}

const SWITCHES = ['PWR A', 'PWR B', 'O₂', 'N₂', 'PUMP 1', 'PUMP 2', 'RCS', 'GYRO', 'HTR', 'FAN', 'COMM', 'NAV'];
const DIALS = ['O₂', 'V', '°C', 'kPa'];

/** Fills a gap between the controls with a panel of its own: switches, dials or vents. */
function fill(parts: Group, art: Engraving, { left, right, near, far }: Room, kind: number, { plate, steel, dark, glass, green, amber, unlit }: Materials): void {
  const [x, y, width, depth] = [(left + right) / 2, (near + far) / 2, right - left, far - near];
  add(parts, new RoundedBoxGeometry(width, depth, 7, 4, 3), plate, [x, y, 1.5]);
  art.stand(box(x, y, width, depth, 3), 0.35);
  art.cut(box(x, y, width - 5, depth - 5, 3), 0.3, 0.8);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) art.screw(x + a * (width / 2 - 8.5), y + b * (depth / 2 - 9), 2.5);
  const columns = Math.max(1, Math.floor((width - 22) / 30));
  const column = (i: number) => x + (i - (columns - 1) / 2) * 30;
  const upper = far - depth * 0.3;
  if (kind % 2 === 0) {
    // Two rows of switches, with a lamp above each.
    const rows = depth > 110 ? 2 : 1;
    for (let row = 0; row < rows; row++) {
      for (let i = 0; i < columns; i++) {
        const [across, up] = [column(i), rows === 1 ? y : row === 0 ? upper : near + depth * 0.26];
        const number = i + row * columns;
        const on = (number * 7 + kind) % 5 !== 0;
        art.label(SWITCHES[(number + 3 * kind) % SWITCHES.length]!, across, up - 13, 5);
        art.stand(disc(across, up, 5.6), 0.5);
        add(parts, new CylinderGeometry(5.2, 5.6, 2.4, 6), steel, [across, up, 6], UPRIGHT);
        add(parts, new CylinderGeometry(3.6, 3.6, 2, 18), dark, [across, up, 7.8], UPRIGHT);
        add(parts, new CapsuleGeometry(1.9, 10, 6, 12), steel, [across, up + (on ? 3 : -3), 13], [Math.PI / 2 + (on ? -0.5 : 0.5), 0, 0]);
        art.stand(disc(across, up + 14, 3.2), 0.4);
        add(parts, new SphereGeometry(2.2, 12, 8), on ? (number % 4 === 1 ? amber : green) : unlit, [across, up + 14, 5.4]);
      }
    }
    return;
  }
  // Round dials above, and a vent below them.
  const radius = Math.min(17, depth * 0.17);
  const dials = Math.max(1, Math.floor((width - 16) / (2 * radius + 12)));
  for (let i = 0; i < dials; i++) {
    const across = x + (i - (dials - 1) / 2) * (2 * radius + 10);
    add(parts, turned([[radius + 3, 4], [radius + 2.6, 8], [radius + 1, 8.8], [radius - 0.6, 7.6], [radius - 1, 5]], 40), dark, [across, upper, 0]);
    add(parts, new CylinderGeometry(radius, radius, 0.6, 32), glass, [across, upper, 5.4], UPRIGHT);
    art.stand(disc(across, upper, radius + 3), 0.5);
    const from = -2.3;
    for (let mark = 0; mark <= 8; mark++) {
      const turn = from + (4.6 * mark) / 8;
      add(parts, new BoxGeometry(0.8, mark % 4 === 0 ? 4 : 2.4, 0.3), mark > 6 ? amber : steel, [across + Math.sin(turn) * (radius - 3.4), upper + Math.cos(turn) * (radius - 3.4), 6], [0, 0, -turn]);
    }
    const shown = from + 4.6 * (0.35 + 0.3 * ((i * 0.37 + kind * 0.21) % 1));
    add(parts, new BoxGeometry(0.9, radius - 4, 0.4), amber, [across + (Math.sin(shown) * (radius - 5)) / 2, upper + (Math.cos(shown) * (radius - 5)) / 2, 6.4], [0, 0, -shown]);
    add(parts, new CylinderGeometry(1.8, 1.8, 1.2, 14), dark, [across, upper, 6.6], UPRIGHT);
    art.label(DIALS[(i + kind) % DIALS.length]!, across, upper - radius - 7, 5.4);
  }
  const lower = near + depth * 0.24;
  for (let row = -2; row <= 2; row++) {
    const [across, up] = [width - 34, lower + row * 6];
    art.cut(box(x, up, across, 3, 1.5), 0.75);
    art.paint(box(x, up, across, 2.6, 1.3), 'rgb(4 5 6 / 0.92)');
  }
}

/** A shape turned on a lathe, from how far out and how high it is, standing upright. */
function turned(points: readonly [number, number][], segments: number): BufferGeometry {
  return new LatheGeometry(points.map(([out, up]) => new Vector2(out, up)), segments).rotateX(Math.PI / 2);
}

/** A smooth body through rings that are not quite round, one above the other. */
function loft(rings: readonly { z: number; y: number; across: number; deep: number }[], levels = 44, segments = 32): BufferGeometry {
  const middle = new CatmullRomCurve3(rings.map(({ z, y }) => new Vector3(0, y, z)), false, 'catmullrom', 0.5);
  const size = new CatmullRomCurve3(rings.map(({ across, deep }) => new Vector3(across, deep, 0)), false, 'catmullrom', 0.5);
  const places: number[] = [];
  const corners: number[] = [];
  for (let level = 0; level <= levels; level++) {
    const [{ y, z }, { x: across, y: deep }] = [middle.getPoint(level / levels), size.getPoint(level / levels)];
    for (let i = 0; i < segments; i++) {
      const turn = (2 * Math.PI * i) / segments;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      // Between a circle and a box, as a grip is.
      const out = (Math.abs(cos) ** 2.5 + Math.abs(sin) ** 2.5) ** (-1 / 2.5);
      places.push(across * out * cos, y + deep * out * sin, z);
      if (level === levels) continue;
      const [a, b] = [level * segments + i, level * segments + ((i + 1) % segments)];
      corners.push(a, b, a + segments, b, b + segments, a + segments);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  geometry.setIndex(corners);
  geometry.computeVertexNormals();
  return geometry;
}

/** Joins everything that never moves by itself into one mesh for each material, which is much less to draw. */
export function join(parent: Object3D, apart: readonly Object3D[]): void {
  const all = new Map<Material, BufferGeometry[]>();
  for (const part of [...parent.children]) {
    if (!(part instanceof Mesh) || apart.includes(part)) continue;
    part.updateMatrix();
    const from = part.geometry as BufferGeometry;
    const geometry = from.index ? from.toNonIndexed() : from.clone();
    from.dispose();
    all.set(part.material as Material, [...(all.get(part.material as Material) ?? []), geometry.applyMatrix4(part.matrix)]);
    parent.remove(part);
  }
  for (const [material, parts] of all) add(parent, mergeGeometries(parts), material, undefined, undefined, false);
}

/** Lays the pattern on every side of a part, without stretching it: each triangle takes it from the side that it faces most. */
function lay(given: BufferGeometry): BufferGeometry {
  const geometry = given.index ? given.toNonIndexed() : given;
  const places = geometry.getAttribute('position');
  const uv = new Float32Array(2 * places.count);
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const [facing, side] = [new Vector3(), new Vector3()];
  for (let i = 0; i < places.count; i += 3) {
    corners.forEach((corner, j) => corner.fromBufferAttribute(places, i + j));
    facing.subVectors(corners[1], corners[0]).cross(side.subVectors(corners[2], corners[0]));
    const [a, b, c] = [Math.abs(facing.x), Math.abs(facing.y), Math.abs(facing.z)];
    corners.forEach(({ x, y, z }, j) => uv.set(c >= a && c >= b ? [x / PATTERN, y / PATTERN] : a >= b ? [y / PATTERN, z / PATTERN] : [x / PATTERN, z / PATTERN], 2 * (i + j)));
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
  return geometry;
}

export function add(parent: Object3D, geometry: BufferGeometry, material: Material, [x, y, z]: readonly [number, number, number] = [0, 0, 0], [a, b, c]: readonly [number, number, number] = [0, 0, 0], fresh = true): Mesh {
  const mesh = new Mesh(fresh ? lay(geometry) : geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(a, b, c);
  mesh.receiveShadow = !(material instanceof MeshBasicMaterial);
  mesh.castShadow = mesh.receiveShadow && !material.userData.flat;
  parent.add(mesh);
  return mesh;
}
