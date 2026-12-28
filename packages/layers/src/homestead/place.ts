import { Mesh, Quaternion, Vector3, type BufferGeometry, type MeshLambertMaterial } from 'three';
import { levelAxes, surfaceNormal, surfacePoint, type Site } from '@universe/engine';
import { BLOCK_LEVEL, emptyBlock, type Block } from '../buildings';
import { metresPerMap, tileAt, toMap, type Tile } from '../mercator';
import { buildHomestead, HOMESTEAD } from './homestead';
import type { HomesteadMaterial } from './material';
import { Model, type Point3 } from './model';

/** Walls reach this far below the ground at the middle, so that slopes leave no gap. */
export const FOUNDATION = 3;

/** The homestead on the ground. */
export interface PlacedHomestead {
  /** Metres above sea level of the ground it stands on. */
  base: number;
  /** What can be bumped into and landed on. */
  block: Block;
  /** What is drawn, once the block around it is. */
  mesh: Mesh | null;
  /** Where it stands, in the planet frame. */
  spot: Vector3;
  /** All its details and the shade on it, while someone is close enough to see them. */
  near: { geometry: BufferGeometry; material: HomesteadMaterial; towards: Point3; shading: boolean } | 'pending' | null;
}

type GroundAt = (u: number, v: number) => number;

let solids: Model['solids'] | null = null;

/** What there is to bump into, in metres east and north of its middle. It is only worked out once. */
function solidsOf(): Model['solids'] {
  if (!solids) {
    const model = new Model(FOUNDATION, 'solid');
    buildHomestead(model);
    solids = model.solids;
  }
  return solids;
}

/** Whether it stands in a block, so that there is something there even without buildings. */
export function standsIn(tile: Tile): boolean {
  const { x, y } = tileAt(HOMESTEAD.site, BLOCK_LEVEL);
  return tile.x === x && tile.y === y;
}

/** Whether a place is on its plot, or up to `reach` metres from the middle of it. */
export function isOnPlot({ latitude, longitude }: Site, reach: number): boolean {
  const [middle, at] = [toMap(HOMESTEAD.site), toMap({ latitude, longitude })];
  return Math.hypot(at.u - middle.u, at.v - middle.v) * metresPerMap(latitude) < reach;
}

/** Metres above sea level of the level that it is built on, and of the lowest ground under it. */
function levelOf(groundAt: GroundAt): { base: number; foot: number } {
  const { u, v } = toMap(HOMESTEAD.site);
  const scale = metresPerMap(HOMESTEAD.site.latitude);
  const ground = solidsOf().flatMap(({ ring }) => ring.map(([x, y]) => groundAt(u + x / scale, v - y / scale)));
  return { base: ground.reduce((sum, height) => sum + height, 0) / ground.length + HOMESTEAD.raised, foot: Math.min(...ground) };
}

/** The level that it is built on, whether or not it has been drawn. */
export const homesteadBase = (groundAt: GroundAt): number => levelOf(groundAt).base;

/** Puts it on the ground. */
export function placeHomestead(tile: Tile, groundAt: GroundAt): PlacedHomestead {
  const block = emptyBlock(tile);
  const { metres } = block;
  const cells = 2 ** tile.z;
  const { u, v } = toMap(HOMESTEAD.site);
  const [middleX, middleY] = [(u * cells - tile.x) * metres, (v * cells - tile.y) * metres];
  const { base, foot } = levelOf(groundAt);

  const place: number[] = [];
  const rise: number[] = [];
  for (const { ring, roof } of solidsOf()) {
    const first = rise.length;
    for (const [x, y, z] of roof.flat()) {
      place.push((middleX + x) / metres, (middleY - y) / metres);
      rise.push(z);
    }
    const outline = Float32Array.from(ring.flatMap(([x, y]) => [middleX + x, middleY - y]));
    const [xs, ys] = [outline.filter((_, i) => i % 2 === 0), outline.filter((_, i) => i % 2 === 1)];
    block.buildings.push({
      block,
      owned: true,
      raised: 0,
      name: HOMESTEAD.name,
      base,
      foot,
      top: base + Math.max(...rise.slice(first)),
      roof: [first, rise.length],
      rings: [outline],
      bounds: { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) },
    });
  }
  block.roofs = { place: new Float32Array(place), rise: new Float32Array(rise), index: Uint16Array.from(rise, (_, i) => i) };
  return { base, block, mesh: null, spot: surfacePoint(HOMESTEAD.site, base), near: null };
}

/** A direction in the planet frame as east, north and up of it. */
export const seenFromHomestead = (direction: Vector3): Point3 => direction.clone().applyQuaternion(new Quaternion().copy(levelAxes(surfaceNormal(HOMESTEAD.site))).conjugate()).toArray();

/** Draws it as part of something whose middle is `centre`, in the planet frame. */
export function homesteadMesh(placed: PlacedHomestead, centre: Vector3, geometry: BufferGeometry, material: MeshLambertMaterial): Mesh {
  const mesh = (placed.mesh = new Mesh(geometry, material));
  mesh.position.copy(placed.spot).sub(centre);
  mesh.quaternion.copy(levelAxes(surfaceNormal(HOMESTEAD.site)));
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  mesh.name = 'homestead';
  return mesh;
}

/** Metres above sea level of the top of a tree, if there is one here. */
export function crownAt({ base }: PlacedHomestead, u: number, v: number): number | null {
  const middle = toMap(HOMESTEAD.site);
  const scale = metresPerMap(HOMESTEAD.site.latitude);
  const [x, y] = [(u - middle.u) * scale, (middle.v - v) * scale];
  const tops = HOMESTEAD.crowns.filter(({ x0, y0, x1, y1 }) => x > x0 && x < x1 && y > y0 && y < y1).map(({ top }) => base + top);
  return tops.length ? Math.max(...tops) : null;
}
