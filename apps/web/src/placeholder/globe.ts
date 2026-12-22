import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial, Sphere, SphereGeometry, Vector3 } from 'three';
import type { ViewState } from '@universe/engine';

const GRID = 16;
/** Coarser levels are never drawn, so each colour patch covers whole chunks. */
const MIN_LEVEL = 3;
const MAX_LEVEL = 13;
/** Split a chunk when its flat facets miss the true curve by more than this on screen. */
const MAX_ERROR_PIXELS = 0.35;
const CACHE_LIMIT = 1500;
/** Below this size on screen, one plain ball is enough. */
const BALL_PIXELS = 40;
const BALL = new SphereGeometry(1, 48, 32);

const FACES: [Vector3, Vector3, Vector3][] = [
  [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)],
  [new Vector3(-1, 0, 0), new Vector3(0, -1, 0), new Vector3(0, 0, 1)],
  [new Vector3(0, 1, 0), new Vector3(-1, 0, 0), new Vector3(0, 0, 1)],
  [new Vector3(0, -1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)],
  [new Vector3(0, 0, 1), new Vector3(0, 1, 0), new Vector3(-1, 0, 0)],
  [new Vector3(0, 0, -1), new Vector3(0, 1, 0), new Vector3(1, 0, 0)],
];

interface Chunk {
  mesh: Mesh;
  lastUsed: number;
}

/**
 * A smooth sphere split into tiles that get finer near the camera. Each tile
 * keeps a 64-bit centre and stores its vertices relative to it, which is the
 * same layout real terrain tiles use.
 */
export class PlaceholderGlobe {
  readonly group = new Group();
  private readonly radius: number;
  private readonly chunks = new Map<string, Chunk>();
  private readonly index = gridIndex();
  private readonly materials: MeshLambertMaterial[];
  private readonly ball: Mesh;
  private frameNumber = 0;

  constructor(radius: number, color: number) {
    this.radius = radius;
    this.materials = [-0.03, 0.03].map((shift) => new MeshLambertMaterial({ color: new Color(color).offsetHSL(0, 0, shift) }));
    this.ball = new Mesh(BALL, new MeshLambertMaterial({ color }));
    this.ball.scale.setScalar(radius);
    this.group.add(this.ball);
  }

  update({ local, pixelsPerRadian }: ViewState): void {
    this.frameNumber++;
    const camera = local.position;
    this.ball.visible = (this.radius / camera.length()) * pixelsPerRadian < BALL_PIXELS;
    if (this.ball.visible) {
      for (const chunk of this.chunks.values()) chunk.mesh.visible = false;
      return;
    }
    const height = Math.max(camera.length() - this.radius, 0.1);
    const horizon = Math.acos(this.radius / (this.radius + height));
    const up = camera.clone().normalize();
    const centre = new Vector3();

    const visit = (face: number, level: number, x: number, y: number): void => {
      const cells = 2 ** level;
      cubeToSphere(face, ((x + 0.5) / cells) * 2 - 1, ((y + 0.5) / cells) * 2 - 1, centre);
      const angularRadius = 1.25 / cells;
      if (angleBetween(up, centre) > horizon + angularRadius) return;

      const facet = (Math.PI / 2 / cells / GRID) * this.radius;
      const error = facet ** 2 / (8 * this.radius);
      const distance = Math.max(camera.distanceTo(centre.multiplyScalar(this.radius)) - angularRadius * this.radius, height);
      const split = level < MIN_LEVEL || (level < MAX_LEVEL && (error / distance) * pixelsPerRadian > MAX_ERROR_PIXELS);
      if (!split) {
        this.show(face, level, x, y);
        return;
      }
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) visit(face, level + 1, x * 2 + dx, y * 2 + dy);
    };
    for (let face = 0; face < 6; face++) visit(face, 0, 0, 0);

    for (const chunk of this.chunks.values()) chunk.mesh.visible = chunk.lastUsed === this.frameNumber;
    this.evict();
  }

  private show(face: number, level: number, x: number, y: number): void {
    const key = `${face}/${level}/${x}/${y}`;
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = { mesh: this.build(face, level, x, y), lastUsed: 0 };
      this.chunks.set(key, chunk);
      this.group.add(chunk.mesh);
    }
    chunk.lastUsed = this.frameNumber;
  }

  private build(face: number, level: number, x: number, y: number): Mesh {
    const cells = 2 ** level;
    const centre = cubeToSphere(face, ((x + 0.5) / cells) * 2 - 1, ((y + 0.5) / cells) * 2 - 1).multiplyScalar(this.radius);
    const count = (GRID + 1) ** 2;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const direction = new Vector3();
    let reach = 0;
    for (let j = 0, i = 0; j <= GRID; j++) {
      for (let k = 0; k <= GRID; k++, i += 3) {
        cubeToSphere(face, ((x + k / GRID) / cells) * 2 - 1, ((y + j / GRID) / cells) * 2 - 1, direction);
        direction.toArray(normals, i);
        // Subtract in 64-bit, then store the small remainder in 32-bit.
        direction.multiplyScalar(this.radius).sub(centre).toArray(positions, i);
        reach = Math.max(reach, direction.length());
      }
    }
    const geometry = new BufferGeometry();
    geometry.setIndex(this.index);
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    geometry.boundingSphere = new Sphere(new Vector3(), reach);

    const patch = 2 ** (level - MIN_LEVEL);
    const shade = (Math.floor(x / patch) + Math.floor(y / patch) + face) % 2;
    const mesh = new Mesh(geometry, this.materials[shade]);
    mesh.position.copy(centre);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  private evict(): void {
    if (this.chunks.size <= CACHE_LIMIT) return;
    const unused = [...this.chunks].filter(([, c]) => c.lastUsed !== this.frameNumber);
    unused.sort(([, a], [, b]) => a.lastUsed - b.lastUsed);
    for (const [key, chunk] of unused.slice(0, this.chunks.size - CACHE_LIMIT)) {
      this.group.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      this.chunks.delete(key);
    }
  }
}

/** Direction for a point on a cube face, spaced so tiles are close to equal in size. */
export function cubeToSphere(face: number, u: number, v: number, out = new Vector3()): Vector3 {
  const [normal, right, up] = FACES[face]!;
  return out
    .copy(normal)
    .addScaledVector(right, Math.tan((u * Math.PI) / 4))
    .addScaledVector(up, Math.tan((v * Math.PI) / 4))
    .normalize();
}

/** Accurate for tiny angles, unlike the arccosine of a dot product. */
function angleBetween(a: Vector3, b: Vector3): number {
  return 2 * Math.asin(Math.min(1, a.distanceTo(b) / 2));
}

function gridIndex(): BufferAttribute {
  const indices: number[] = [];
  const row = GRID + 1;
  for (let j = 0; j < GRID; j++) {
    for (let k = 0; k < GRID; k++) {
      const a = j * row + k;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  return new BufferAttribute(new Uint16Array(indices), 1);
}
