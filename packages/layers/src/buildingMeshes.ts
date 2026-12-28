import { BufferAttribute, BufferGeometry, Mesh, MeshLambertMaterial, PlaneGeometry, Sphere, Texture, Vector3, type IUniform } from 'three';
import { surfaceNormal } from '@universe/engine';
import type { BlockArrays, Corners } from './buildingShapes';
import { createFrontMaterial } from './fronts';
import { fromMap, tileMetres, type Tile } from './mercator';
import { createRoofMaterial } from './roofing';

/** What a block looks like, ready to draw. Positions are in the planet frame, around `centre`. */
export interface BlockShape {
  centre: Vector3;
  walls: Mesh;
  /** How much of the walls to draw from afar. */
  main: number;
  /** All roofs, then the roofs over each of the 16 cells, row by row. */
  roofs: BufferGeometry[];
}

export function assembleShape({ centre, reach, roofs, walls }: BlockArrays, wallMaterial: MeshLambertMaterial): BlockShape {
  const sphere = new Sphere(new Vector3(), reach + 1);
  const geometry = (attributes: Record<string, BufferAttribute>, index: Corners) => {
    const made = new BufferGeometry();
    for (const [name, attribute] of Object.entries(attributes)) made.setAttribute(name, attribute);
    made.setIndex(new BufferAttribute(index, 1));
    made.boundingSphere = sphere;
    return made;
  };
  // Shared by all the pieces, so they are stored on the graphics card once.
  const roofAttributes = {
    position: new BufferAttribute(roofs.position, 3),
    normal: new BufferAttribute(roofs.normal, 4, true),
    place: new BufferAttribute(roofs.place, 2),
    tint: new BufferAttribute(roofs.colour, 4),
  };
  const wallAttributes = {
    position: new BufferAttribute(walls.position, 3),
    normal: new BufferAttribute(walls.normal, 4, true),
    color: new BufferAttribute(walls.colour, 4, true),
    wall: new BufferAttribute(walls.wall, 4),
    style: new BufferAttribute(walls.style, 4),
  };
  const shape: BlockShape = {
    centre: new Vector3().fromArray(centre),
    main: walls.main,
    roofs: [roofs.index, ...roofs.pieces].map((piece) => geometry(roofAttributes, piece)),
    walls: new Mesh(geometry(wallAttributes, walls.index), wallMaterial),
  };
  fix(shape.walls, shape.centre);
  shape.walls.visible = false;
  return shape;
}

export function disposeShape({ walls, roofs }: BlockShape): void {
  walls.geometry.dispose();
  // The homestead. It can be sent to the graphics card again when needed.
  for (const child of walls.children) if (child instanceof Mesh) child.geometry.dispose();
  for (const geometry of roofs) geometry.dispose();
}

/** Never drawn: one of each material, so their programs can be prepared in advance. */
export function sampleMeshes(wallMaterial: MeshLambertMaterial, homesteadMaterial: MeshLambertMaterial): Mesh[] {
  const nothing = { position: new Float32Array(9), normal: new Int8Array(12), colour: new Uint8Array(12) };
  const { walls, roofs } = assembleShape(
    {
      centre: [0, 0, 0],
      reach: 0,
      roofs: { ...nothing, place: new Float32Array(6), index: new Uint16Array(3), pieces: [] },
      walls: { ...nothing, wall: new Int16Array(12), style: new Uint8Array(12), index: new Uint16Array(3), main: 3 },
      solid: { rise: new Float32Array(3), ranges: new Uint32Array(0), tops: new Float32Array(0) },
      known: [],
    },
    wallMaterial,
  );
  const tile = { z: 0, x: 0, y: 0 };
  const roof = new Mesh(roofs[0], roofMaterial(new Texture(), tile, tile, tile));
  const ground = new Mesh(new PlaneGeometry(), new MeshLambertMaterial({ map: new Texture() }));
  const homestead = new Mesh(new PlaneGeometry(), homesteadMaterial);
  for (const name of ['color', 'pattern']) homestead.geometry.setAttribute(name, new BufferAttribute(new Float32Array(12), 3));
  for (const mesh of [walls, roof, ground, homestead]) mesh.visible = false;
  return [walls, roof, ground, homestead];
}

/** Place a mesh once and for all. */
export function fix(mesh: Mesh, centre: Vector3): void {
  mesh.position.copy(centre);
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
}

export const createWallMaterial = (evening: IUniform<number>): MeshLambertMaterial => createFrontMaterial(evening);

/** A square within a block, as its corner and size in block widths. */
function windowIn(block: Tile, tile: Tile): Vector3 {
  const scale = 2 ** (block.z - tile.z);
  return new Vector3(tile.x * scale - block.x, tile.y * scale - block.y, scale);
}

/** Lays a tile's photo over the part of the roofs that the tile covers. */
export function roofMaterial(texture: Texture, tile: Tile, picture: Tile, block: Tile): MeshLambertMaterial {
  const cells = 2 ** block.z;
  const up = surfaceNormal(fromMap((block.x + 0.5) / cells, (block.y + 0.5) / cells));
  const east = new Vector3(-up.y, up.x, 0).normalize();
  const width = (texture.image as { width?: number } | undefined)?.width || 256;
  return createRoofMaterial(texture, {
    clip: windowIn(block, tile),
    photo: windowIn(block, picture),
    axes: { east, north: new Vector3().crossVectors(up, east), up },
    metres: tileMetres(block),
    pixel: tileMetres(picture) / width,
  });
}
