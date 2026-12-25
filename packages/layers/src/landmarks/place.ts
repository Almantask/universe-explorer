import { Mesh, Quaternion, Vector3, type BufferGeometry, type MeshLambertMaterial } from 'three';
import { levelAxes, surfaceNormal, surfacePoint, type Site } from '@universe/engine';
import { BLOCK_LEVEL, type Block, type Building } from '../buildings';
import { fromMap, metresPerMap, tileAt, toMap, type Tile } from '../mercator';
import { BIRSTONAS } from './birstonas';
import { HOMESTEAD } from './homestead';
import type { Landmark } from './landmark';
import { Model } from './model';
import { PLUNGE } from './plunge';
import { VILNIUS } from './vilnius';

/** Real buildings and monuments. */
export const LANDMARKS: readonly Landmark[] = [...VILNIUS, ...BIRSTONAS, ...PLUNGE];
/** Everything that is drawn as a model, with what is made up. */
export const MODELS: readonly Landmark[] = [...LANDMARKS, HOMESTEAD];

/** The middle of a building's outline is this close to where its landmark says, in metres. */
const SAME_BUILDING = 1.5;
/** Walls reach this far below the ground at the middle, so that slopes leave no gap. */
export const FOUNDATION = 3;

/** A landmark on the ground. */
export interface PlacedLandmark {
  landmark: Landmark;
  /** Metres above sea level of the ground it stands on. */
  base: number;
  /** What can be bumped into and landed on. */
  block: Block;
  /** What is drawn, once the block around it is. */
  mesh: Mesh | null;
  /** Where it stands, in the planet frame. */
  spot: Vector3;
  /** All its details and the shade on it, while someone is close enough to see them. */
  near: { geometry: BufferGeometry; material: MeshLambertMaterial } | 'pending' | null;
}

interface Shape {
  solids: Model['solids'];
  /** Metres from the ground to its highest point. */
  height: number;
}

const shapes = new Map<Landmark, Shape>();

/** What there is to bump into, in metres along a landmark's own axes. Each is only worked out once. */
export function shapeOf(landmark: Landmark): Shape {
  let shape = shapes.get(landmark);
  if (!shape) {
    const model = new Model(FOUNDATION, 'solid');
    landmark.build(model);
    shapes.set(landmark, (shape = { solids: model.solids, height: model.height }));
  }
  return shape;
}

const isIn = (tile: Tile, site: Site): boolean => {
  const { x, y } = tileAt(site, BLOCK_LEVEL);
  return tile.x === x && tile.y === y;
};

/** The models that are there: `all` of them, or only what is real. */
export const modelsShown = (all: boolean): readonly Landmark[] => (all ? MODELS : LANDMARKS);

/** Whether a landmark stands in a block, so that there is something there even without buildings. */
export const hasLandmark = (tile: Tile, all: boolean): boolean => modelsShown(all).some(({ site }) => isIn(tile, site));

/** A block with nothing in it. */
export function emptyBlock(tile: Tile): Block {
  const none = new Uint16Array();
  return { tile, metres: metresOf(tile), corners: new Float32Array(), heights: new Float32Array(), triangles: none, edges: none, buildings: [] };
}

function metresOf(tile: Tile): number {
  const cells = 2 ** tile.z;
  return metresPerMap(fromMap(0.5, (tile.y + 0.5) / cells).latitude) / cells;
}

/** A place in metres from a block's north-west corner, x east and y south. */
function within({ tile, metres }: Pick<Block, 'tile' | 'metres'>, site: Site): { x: number; y: number } {
  const { u, v } = toMap(site);
  const cells = 2 ** tile.z;
  return { x: (u * cells - tile.x) * metres, y: (v * cells - tile.y) * metres };
}

/** Whether a point is inside a closed outline. */
function isInside(ring: readonly (readonly [number, number])[], x: number, y: number): boolean {
  let inside = false;
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  });
  return inside;
}

/**
 * Takes out the plain buildings that landmarks stand in for: those they name, and every other whose middle is inside a landmark,
 * as big buildings are often drawn in parts. Those on a boundary are in several blocks, and go from each of them.
 */
export function clearForLandmarks(block: Block): void {
  const near = LANDMARKS.map((landmark) => ({ landmark, ...within(block, landmark.site) })).filter(({ x, y }) => Math.max(Math.abs(x), Math.abs(y)) < 2 * block.metres);
  if (near.length === 0) return;
  const spots = near.flatMap(({ landmark }) => landmark.replaces ?? []).map((site) => within(block, site));
  const stays = ({ bounds }: Building) => {
    const [x, y] = [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2];
    if (spots.some((spot) => Math.hypot(spot.x - x, spot.y - y) < SAME_BUILDING)) return false;
    return !near.some(({ landmark, ...at }) => {
      const turn = (landmark.axis * Math.PI) / 180;
      const [east, north] = [x - at.x, at.y - y];
      const [along, across] = [east * Math.cos(turn) + north * Math.sin(turn), north * Math.cos(turn) - east * Math.sin(turn)];
      return shapeOf(landmark).solids.some(({ ring }) => isInside(ring, along, across));
    });
  };
  const left = block.buildings.filter(stays);
  if (left.length === block.buildings.length) return;

  const triangles: number[] = [];
  const edges: number[] = [];
  for (const building of left) {
    const [t, e] = [triangles.length / 3, edges.length / 2];
    for (let i = building.triangles[0] * 3; i < building.triangles[1] * 3; i++) triangles.push(block.triangles[i]!);
    for (let i = building.edges[0] * 2; i < building.edges[1] * 2; i++) edges.push(block.edges[i]!);
    building.triangles = [t, triangles.length / 3];
    building.edges = [e, edges.length / 2];
  }
  block.buildings = left;
  block.triangles = new Uint16Array(triangles);
  block.edges = new Uint16Array(edges);
}

/** The landmarks that stand in a block, on the ground given by `groundAt`. */
export function placeLandmarks(tile: Tile, all: boolean, groundAt: (u: number, v: number) => number): PlacedLandmark[] {
  return modelsShown(all).filter(({ site }) => isIn(tile, site)).map((landmark) => place(landmark, tile, groundAt));
}

/** Metres above sea level of the level that a landmark is built on, and of the lowest ground under it. `heightAt` gives the ground at a place along its axes. */
function levelOf({ raised = 0 }: Landmark, solids: Model['solids'], heightAt: (x: number, y: number) => number): { base: number; foot: number } {
  const ground = solids.flatMap(({ ring }) => ring.map(([x, y]) => heightAt(x, y)));
  return { base: ground.reduce((sum, height) => sum + height, 0) / ground.length + raised, foot: Math.min(...ground) };
}

/** The level that a landmark is built on, whether or not it has been drawn. */
export function baseOf(landmark: Landmark, groundAt: (u: number, v: number) => number): number {
  const { u, v } = toMap(landmark.site);
  const scale = metresPerMap(landmark.site.latitude);
  const turn = (landmark.axis * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return levelOf(landmark, shapeOf(landmark).solids, (x, y) => groundAt(u + (x * cos - y * sin) / scale, v - (x * sin + y * cos) / scale)).base;
}

function place(landmark: Landmark, tile: Tile, groundAt: (u: number, v: number) => number): PlacedLandmark {
  const { solids } = shapeOf(landmark);
  const block = emptyBlock(tile);
  const { metres } = block;
  const cells = 2 ** tile.z;
  const origin = within(block, landmark.site);
  const turn = (landmark.axis * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  /** From the landmark's own axes to metres within the block. */
  const at = (x: number, y: number) => ({ x: origin.x + x * cos - y * sin, y: origin.y - x * sin - y * cos });

  const { base, foot } = levelOf(landmark, solids, (x, y) => {
    const p = at(x, y);
    return groundAt((tile.x + p.x / metres) / cells, (tile.y + p.y / metres) / cells);
  });

  const corners: number[] = [];
  const heights: number[] = [];
  const triangles: number[] = [];
  for (const { ring, roof } of solids) {
    const [firstCorner, firstTriangle] = [heights.length, triangles.length / 3];
    let top = 0;
    for (const face of roof) {
      for (const [x, y, z] of face) {
        const p = at(x, y);
        triangles.push(heights.length);
        corners.push(p.x / metres, p.y / metres);
        heights.push(z);
        top = Math.max(top, z);
      }
    }
    const outline = Float32Array.from(ring.flatMap(([x, y]) => {
      const p = at(x, y);
      return [p.x, p.y];
    }));
    const [xs, ys] = [outline.filter((_, i) => i % 2 === 0), outline.filter((_, i) => i % 2 === 1)];
    block.buildings.push({
      block,
      owned: true,
      estimated: !landmark.height,
      year: 0,
      raised: 0,
      name: landmark.name,
      landmark,
      base,
      foot,
      top: base + top,
      corners: [firstCorner, heights.length],
      triangles: [firstTriangle, triangles.length / 3],
      edges: [0, 0],
      rings: [outline],
      bounds: { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) },
    });
  }
  block.corners = new Float32Array(corners);
  block.heights = new Float32Array(heights);
  block.triangles = new Uint16Array(triangles);
  return { landmark, base, block, mesh: null, spot: surfacePoint(landmark.site, base), near: null };
}

/** Draws a landmark as part of something whose middle is `centre`, in the planet frame. */
export function landmarkMesh(placed: PlacedLandmark, centre: Vector3, geometry: BufferGeometry, material: MeshLambertMaterial): Mesh {
  const { landmark, spot } = placed;
  const mesh = (placed.mesh = new Mesh(geometry, material));
  const up = surfaceNormal(landmark.site);
  mesh.position.copy(spot).sub(centre);
  mesh.quaternion.copy(levelAxes(up)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (landmark.axis * Math.PI) / 180));
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  mesh.name = landmark.id;
  return mesh;
}

/** Where to look at a landmark first: a place on its outer wall, as metres east and north of its middle, and the direction from the middle. */
export function frontOf(landmark: Landmark): { east: number; north: number; facing: { east: number; south: number } } {
  const front = (landmark.front * Math.PI) / 180;
  const [dx, dy] = [Math.cos(front), Math.sin(front)];
  // The middle can lie in a gap, such as between a church and its bell tower. Then the wall is a little to one side.
  let [side, reach] = [0, wallAhead(landmark, 0, dx, dy)];
  for (let step = 1; reach === null && step <= 80; step++) {
    side = (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 0.5;
    reach = wallAhead(landmark, side, dx, dy);
  }
  reach ??= 0;
  const [x, y] = [dx * reach - dy * side, dy * reach + dx * side];
  const turn = (landmark.axis * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return { east: x * cos - y * sin, north: x * sin + y * cos, facing: { east: dx * cos - dy * sin, south: -(dx * sin + dy * cos) } };
}

/** How far ahead the last wall is, seen from `side` metres to the left of the middle. It can be behind that too, as in a niche. In a courtyard, the first wall ahead. */
function wallAhead(landmark: Landmark, side: number, dx: number, dy: number): number | null {
  let [last, first]: [number | null, number | null] = [null, null];
  for (const { ring } of shapeOf(landmark).solids) {
    ring.forEach(([cx, cy], i) => {
      const [ex, ey] = ring[(i + 1) % ring.length]!;
      const [ax, ay, bx, by] = [cx + dy * side, cy - dx * side, ex + dy * side, ey - dx * side];
      // How far along the ray it meets this side.
      const across = (bx - ax) * dy - (by - ay) * dx;
      if (Math.abs(across) < 1e-9) return;
      const t = ((bx - ax) * ay - (by - ay) * ax) / across;
      const s = (dx * ay - dy * ax) / across;
      if (s < 0 || s > 1) return;
      last = Math.max(last ?? t, t);
      if (t > 0) first = Math.min(first ?? t, t);
    });
  }
  return landmark.court ? first : last;
}
