import { BufferAttribute, BufferGeometry, Mesh, Quaternion, Vector3, type MeshLambertMaterial } from 'three';
import { levelAxes, surfaceNormal, surfacePoint, type Site } from '@universe/engine';
import { BLOCK_LEVEL, type Block, type Building } from '../buildings';
import { fromMap, metresPerMap, tileAt, toMap, type Tile } from '../mercator';
import { BIRSTONAS } from './birstonas';
import type { Landmark } from './landmark';
import { Model } from './model';
import { PLUNGE } from './plunge';

export const LANDMARKS: readonly Landmark[] = [...BIRSTONAS, ...PLUNGE];

/** The middle of a building's outline is this close to where its landmark says, in metres. */
const SAME_BUILDING = 1.5;
/** Walls reach this far below the ground at the middle, so that slopes leave no gap. */
const FOUNDATION = 3;

/** A landmark on the ground. */
export interface PlacedLandmark {
  landmark: Landmark;
  /** Metres above sea level of the ground it stands on. */
  base: number;
  /** What can be bumped into and landed on. */
  block: Block;
  /** What is drawn, once the block around it is. */
  mesh: Mesh | null;
}

interface Shape {
  geometry: BufferGeometry;
  solids: Model['solids'];
  /** Metres from the ground to its highest point. */
  height: number;
}

const shapes = new Map<Landmark, Shape>();

/** What a landmark looks like, in metres along its own axes. Each is only worked out once. */
export function shapeOf(landmark: Landmark): Shape {
  let shape = shapes.get(landmark);
  if (!shape) {
    const model = new Model(FOUNDATION);
    landmark.build(model);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(model.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(Int8Array.from(model.normal, (value) => Math.round(value * 127)), 3, true));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(model.colour), 3));
    geometry.setAttribute('pattern', new BufferAttribute(new Float32Array(model.pattern), 3));
    geometry.computeBoundingSphere();
    let height = 0;
    for (let i = 2; i < model.position.length; i += 3) height = Math.max(height, model.position[i]!);
    shapes.set(landmark, (shape = { geometry, solids: model.solids, height }));
  }
  return shape;
}

const isIn = (tile: Tile, site: Site): boolean => {
  const { x, y } = tileAt(site, BLOCK_LEVEL);
  return tile.x === x && tile.y === y;
};

/** Whether a landmark stands in a block, so that there is something there even without buildings. */
export const hasLandmark = (tile: Tile): boolean => LANDMARKS.some(({ site }) => isIn(tile, site));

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

const REPLACED = LANDMARKS.flatMap(({ replaces }) => replaces ?? []);

/** Takes out the plain buildings that landmarks stand in for. Those on a boundary are in several blocks, and go from each of them. */
export function clearForLandmarks(block: Block): void {
  const spots = REPLACED.map((site) => within(block, site)).filter(({ x, y }) => Math.max(Math.abs(x), Math.abs(y)) < 2 * block.metres);
  if (spots.length === 0) return;
  const stays = ({ bounds }: Building) => {
    const [x, y] = [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2];
    return !spots.some((spot) => Math.hypot(spot.x - x, spot.y - y) < SAME_BUILDING);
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
export function placeLandmarks(tile: Tile, groundAt: (u: number, v: number) => number): PlacedLandmark[] {
  return LANDMARKS.filter(({ site }) => isIn(tile, site)).map((landmark) => place(landmark, tile, groundAt));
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

  const ground = solids.flatMap(({ ring }) => ring.map(([x, y]) => at(x, y))).map((p) => groundAt((tile.x + p.x / metres) / cells, (tile.y + p.y / metres) / cells));
  const base = ground.reduce((sum, height) => sum + height, 0) / ground.length;
  const foot = Math.min(...ground);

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
  return { landmark, base, block, mesh: null };
}

/** Draws a landmark as part of something whose middle is `centre`, in the planet frame. */
export function landmarkMesh(placed: PlacedLandmark, centre: Vector3, material: MeshLambertMaterial): Mesh {
  const { landmark, base } = placed;
  const mesh = (placed.mesh = new Mesh(shapeOf(landmark).geometry, material));
  const up = surfaceNormal(landmark.site);
  mesh.position.copy(surfacePoint(landmark.site, base)).sub(centre);
  mesh.quaternion.copy(levelAxes(up)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (landmark.axis * Math.PI) / 180));
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  mesh.name = landmark.id;
  return mesh;
}

/** Where to look at a landmark first: a place on its outer wall, as metres east and north of its middle, and the direction from the middle. */
export function frontOf(landmark: Landmark): { east: number; north: number; facing: { east: number; south: number } } {
  const { solids } = shapeOf(landmark);
  const front = (landmark.front * Math.PI) / 180;
  const [dx, dy] = [Math.cos(front), Math.sin(front)];
  let reach = 0;
  for (const { ring } of solids) {
    ring.forEach(([ax, ay], i) => {
      const [bx, by] = ring[(i + 1) % ring.length]!;
      // How far along the ray it meets this side.
      const across = (bx - ax) * dy - (by - ay) * dx;
      if (Math.abs(across) < 1e-9) return;
      const t = ((bx - ax) * ay - (by - ay) * ax) / across;
      const s = (dx * ay - dy * ax) / across;
      if (s >= 0 && s <= 1) reach = Math.max(reach, t);
    });
  }
  const angle = front + (landmark.axis * Math.PI) / 180;
  const [east, north] = [Math.cos(angle), Math.sin(angle)];
  return { east: east * reach, north: north * reach, facing: { east, south: -north } };
}
