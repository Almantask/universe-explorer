import { BufferAttribute, BufferGeometry, Mesh, MeshLambertMaterial, PlaneGeometry, Sphere, Texture, Vector3, type IUniform } from 'three';
import type { BlockArrays } from './buildingShapes';
import type { Tile } from './mercator';

const STOREY = 3.1;

/** What a block looks like, ready to draw. Positions are in the planet frame, around `centre`. */
export interface BlockShape {
  centre: Vector3;
  walls: Mesh;
  /** All roofs, then the roofs over each of the 16 cells, row by row. */
  roofs: BufferGeometry[];
}

export function assembleShape({ centre, reach, roofs, walls }: BlockArrays, wallMaterial: MeshLambertMaterial): BlockShape {
  const sphere = new Sphere(new Vector3(), reach + 50);
  const geometry = (attributes: Record<string, BufferAttribute>, index: Uint32Array | null) => {
    const made = new BufferGeometry();
    for (const [name, attribute] of Object.entries(attributes)) made.setAttribute(name, attribute);
    if (index) made.setIndex(new BufferAttribute(index, 1));
    made.boundingSphere = sphere;
    return made;
  };
  // Shared by all the pieces, so they are stored on the graphics card once.
  const roofAttributes = {
    position: new BufferAttribute(roofs.position, 3),
    normal: new BufferAttribute(roofs.normal, 4, true),
    place: new BufferAttribute(roofs.place, 2),
  };
  const wallAttributes = {
    position: new BufferAttribute(walls.position, 3),
    normal: new BufferAttribute(walls.normal, 4, true),
    color: new BufferAttribute(walls.colour, 4, true),
    wall: new BufferAttribute(walls.wall, 3),
  };
  const shape: BlockShape = {
    centre: new Vector3().fromArray(centre),
    roofs: [null, ...roofs.pieces].map((piece) => geometry(roofAttributes, piece)),
    walls: new Mesh(geometry(wallAttributes, walls.index), wallMaterial),
  };
  fix(shape.walls, shape.centre);
  shape.walls.visible = false;
  return shape;
}

export function disposeShape({ walls, roofs }: BlockShape): void {
  walls.geometry.dispose();
  // Landmarks. They can be sent to the graphics card again when needed.
  for (const child of walls.children) if (child instanceof Mesh) child.geometry.dispose();
  for (const geometry of roofs) geometry.dispose();
}

/** Never drawn: one of each material, so their programs can be prepared in advance. */
export function sampleMeshes(wallMaterial: MeshLambertMaterial, landmarkMaterial: MeshLambertMaterial): Mesh[] {
  const nothing = { position: new Float32Array(9), normal: new Int8Array(12) };
  const { walls, roofs } = assembleShape(
    {
      centre: [0, 0, 0],
      reach: 0,
      roofs: { ...nothing, place: new Float32Array(6), pieces: [] },
      walls: { ...nothing, colour: new Uint8Array(12), wall: new Float32Array(9), index: new Uint32Array(3) },
    },
    wallMaterial,
  );
  const tile = { z: 0, x: 0, y: 0 };
  const roof = new Mesh(roofs[0], createRoofMaterial(new Texture(), tile, tile, tile));
  const ground = new Mesh(new PlaneGeometry(), new MeshLambertMaterial({ map: new Texture() }));
  const landmark = new Mesh(new PlaneGeometry(), landmarkMaterial);
  for (const [name, size] of [['color', 3], ['pattern', 4]] as const) landmark.geometry.setAttribute(name, new BufferAttribute(new Float32Array(4 * size), size));
  for (const mesh of [walls, roof, ground, landmark]) mesh.visible = false;
  return [walls, roof, ground, landmark];
}

/** Place a mesh once and for all. */
export function fix(mesh: Mesh, centre: Vector3): void {
  mesh.position.copy(centre);
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
}

/** Plain walls with drawn-on windows. The windows are an illustration, not data. */
export function createWallMaterial(): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 wall;\nvarying vec3 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = wall;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vWall;
        float between(float x, float low, float high, float soft) {
          return smoothstep(low - soft, low + soft, x) * (1.0 - smoothstep(high - soft, high + soft, x));
        }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          vec2 cell = vec2(vWall.x, vWall.y / ${STOREY.toFixed(2)});
          vec2 soft = max(fwidth(cell), 1e-4);
          vec2 p = fract(cell);
          // Only whole storeys below the eaves.
          float fits = step(0.0, cell.y) * step(floor(cell.y) + 1.0, (vWall.z + 0.35) / ${STOREY.toFixed(2)});
          float frame = between(p.x, 0.24, 0.76, soft.x) * between(p.y, 0.24, 0.84, soft.y) * fits;
          float glass = between(p.x, 0.28, 0.72, soft.x) * between(p.y, 0.275, 0.81, soft.y) * fits;
          glass *= 1.0 - 0.8 * between(p.x, 0.49, 0.51, soft.x);
          // Too small to make out: use the average instead of a shimmer.
          float blur = smoothstep(0.25, 0.7, max(soft.x, soft.y));
          frame = mix(frame, 0.3 * fits, blur);
          glass = mix(glass, 0.24 * fits, blur);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.76, 0.72), frame);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.05, 0.065), glass);
          diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(-0.2, 1.6, vWall.y));
        }`,
      );
  };
  material.customProgramCacheKey = () => 'walls';
  return material;
}

/** A square within a block, as its corner and size in block widths. */
function windowIn(block: Tile, tile: Tile): Vector3 {
  const scale = 2 ** (block.z - tile.z);
  return new Vector3(tile.x * scale - block.x, tile.y * scale - block.y, scale);
}

/** Lays a tile's photo over the part of the roofs that the tile covers. */
export function createRoofMaterial(texture: Texture, tile: Tile, picture: Tile, block: Tile): MeshLambertMaterial {
  const uniforms: Record<string, IUniform<Vector3>> = {
    clipSquare: { value: windowIn(block, tile) },
    photoSquare: { value: windowIn(block, picture) },
  };
  const material = new MeshLambertMaterial({ map: texture });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 place;\nuniform vec3 clipSquare;\nuniform vec3 photoSquare;\nvarying vec2 vClip;')
      .replace('#include <uv_vertex>', 'vMapUv = (place - photoSquare.xy) / photoSquare.z;\nvClip = (place - clipSquare.xy) / clipSquare.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vClip;')
      .replace('#include <map_fragment>', 'if (any(lessThan(vClip, vec2(0.0))) || any(greaterThanEqual(vClip, vec2(1.0)))) discard;\n#include <map_fragment>');
  };
  material.customProgramCacheKey = () => 'roofs';
  return material;
}
