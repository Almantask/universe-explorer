import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform } from 'three';
import { areBonded, type Crystal } from './crystal';

/** Bonds are drawn between so many of the nearest atoms. Further away they could not be seen. */
const BETWEEN = 3500;
const MOST_BONDS = 6000;
const MOST_LINKS = 3000;
/** Rings from one atom to the other, and corners in each of them: from close by, and from further away. */
const [FINE, SIMPLE] = [[7, 9], [5, 6]] as const;
/** Hydrogen that is bound to one atom clings to another within so many nanometres. */
const CLINGS_WITHIN = 0.26;
/** Hardly any molecule of a liquid gets further than so many nanometres from where it started. */
const WANDERS_WITHIN = 1;

/** Atoms as they lie around a place: four numbers for each, and which atom of the block it is. */
export interface Nearby {
  atoms: Float32Array;
  numbers: Float32Array;
  count: number;
  /** How far they reach, and how many there are in a cubic nanometre and how deep. */
  reach: number;
  perArea: number;
}

/**
 * What holds atoms together: the electrons that two neighbours share, drawn as a neck between their balls, and the pull between
 * a hydrogen that has lost its share and the next molecule, drawn as a row of beads. That one comes and goes as they move.
 */
export class Bonds {
  readonly necks: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly shapes: { fine: InstancedBufferGeometry; simple: InstancedBufferGeometry };
  readonly links: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly crystal: Crystal;
  private near: Nearby | null = null;
  /** Each hydrogen near the middle, and what it is bound to, the nearest first: of the furthest there can be too many. */
  private donors: [number, number][] = [];

  constructor(crystal: Crystal, uniforms: Record<string, IUniform>, defines: Record<string, unknown>, shared: { placing: string; lighting: string; depth: string }) {
    this.crystal = crystal;
    const reaches = { value: 1 };
    const [fine, simple] = [neck(...FINE), neck(...SIMPLE)];
    this.necks = pairs(MOST_BONDS, fine.shape, fine.faces, new ShaderMaterial({ defines, uniforms: { ...uniforms, reaches }, ...neckCode(shared), alphaToCoverage: true }));
    // Both have the same list of bonds.
    const other = new InstancedBufferGeometry().copy(this.necks.geometry);
    other.setAttribute('position', new BufferAttribute(simple.shape, 3)).setAttribute('which', this.necks.geometry.getAttribute('which')).setIndex(simple.faces);
    this.shapes = { fine: this.necks.geometry, simple: other };
    this.links = pairs(MOST_LINKS, new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), [0, 1, 2, 0, 2, 3], new ShaderMaterial({ defines, uniforms: { ...uniforms, reaches }, ...linkCode(shared), alphaToCoverage: true }), true);
  }

  /** Whether they are seen from so close by that they need all their corners. */
  set fine(fine: boolean) {
    this.necks.geometry = fine ? this.shapes.fine : this.shapes.simple;
  }

  /** Finds the bonds between the atoms around a place. */
  gather(near: Nearby): void {
    this.near = near;
    const { crystal } = this;
    const { looks } = crystal;
    const { atoms, count } = near;
    const reach = Math.min(near.reach, Math.sqrt(BETWEEN / (Math.PI * near.perArea)));
    this.necks.material.uniforms.reaches!.value = reach;
    const kindOf = (i: number) => atoms[i * 4 + 3]! >> 2;
    const widest = 2.44 * Math.max(...looks.map(({ radius }) => radius));
    const grid = new Cells(Math.min(0.3, widest));
    for (let i = 0; i < count; i++) if (Math.hypot(atoms[i * 4]!, atoms[i * 4 + 1]!, atoms[i * 4 + 2]!) < reach) grid.add(i, atoms);
    let bonds = 0;
    const holds = new Map<number, number>();
    grid.pairs(atoms, (i, j, apart) => {
      const [one, other] = [looks[kindOf(i)]!, looks[kindOf(j)]!];
      if (!areBonded(one, other, apart)) return;
      if (one.element === 'H') holds.set(i, j);
      if (other.element === 'H') holds.set(j, i);
      if (bonds < MOST_BONDS) put(this.necks, bonds++, i, j);
    });
    shown(this.necks, bonds);
    this.shapes.fine.instanceCount = this.shapes.simple.instanceCount = bonds;
    // Only hydrogen at oxygen or nitrogen, which pull its electron away.
    const far = (i: number) => atoms[i * 4]! ** 2 + atoms[i * 4 + 1]! ** 2 + atoms[i * 4 + 2]! ** 2;
    this.donors = [...holds].filter(([, donor]) => ['O', 'N'].includes(looks[kindOf(donor)]!.element)).sort(([one], [other]) => far(one) - far(other));
    this.cling();
  }

  release(): void {
    this.near = null;
    this.donors = [];
    for (const mesh of [this.necks, this.links]) shown(mesh, 0);
  }

  /** Finds out which hydrogens are near enough to another molecule now. Call again when atoms have wandered off. */
  cling(): void {
    const { near, crystal, donors } = this;
    if (!near || donors.length === 0) return void shown(this.links, 0);
    const { looks, motion } = crystal;
    const { atoms, numbers, count } = near;
    const reach = 1.2 * (this.necks.material.uniforms.reaches!.value as number);
    const pulls = looks.map(({ element }) => element === 'O' || element === 'N');
    const moved = atoms.slice(0, count * 4);
    const grid = new Cells(CLINGS_WITHIN + 0.06);
    for (let i = 0; i < count; i++) {
      // Those further away are not needed, and there are many times as many.
      if (atoms[i * 4]! ** 2 + atoms[i * 4 + 1]! ** 2 + atoms[i * 4 + 2]! ** 2 > (reach + WANDERS_WITHIN) ** 2) continue;
      if (motion?.wanders) motion.wander(numbers[i]!, moved, i * 4);
      if (pulls[atoms[i * 4 + 3]! >> 2] && Math.hypot(moved[i * 4]!, moved[i * 4 + 1]!, moved[i * 4 + 2]!) < reach) grid.add(i, moved);
    }
    let links = 0;
    for (const [hydrogen, donor] of donors) {
      grid.around(moved, hydrogen, (other) => {
        if (other === donor || links >= MOST_LINKS) return;
        // Which one it is bound to is needed too, because the three lie nearly in a line.
        put(this.links, links++, hydrogen, other, donor);
      });
    }
    shown(this.links, links);
  }
}

/** Finds neighbours without comparing each with all the others. */
class Cells {
  private readonly size: number;
  private readonly cells = new Map<number, number[]>();

  constructor(size: number) {
    this.size = size;
  }

  private key(x: number, y: number, z: number): number {
    return x + 512 + 1024 * (y + 512 + 1024 * (z + 512));
  }

  private of(at: Float32Array, i: number): [number, number, number] {
    return [Math.floor(at[i * 4]! / this.size), Math.floor(at[i * 4 + 1]! / this.size), Math.floor(at[i * 4 + 2]! / this.size)];
  }

  add(i: number, at: Float32Array): void {
    const key = this.key(...this.of(at, i));
    const cell = this.cells.get(key);
    if (cell) cell.push(i);
    else this.cells.set(key, [i]);
  }

  around(at: Float32Array, i: number, visit: (other: number, apart: number) => void): void {
    const [x, y, z] = this.of(at, i);
    for (let a = x - 1; a <= x + 1; a++) for (let b = y - 1; b <= y + 1; b++) for (let c = z - 1; c <= z + 1; c++) {
      for (const j of this.cells.get(this.key(a, b, c)) ?? []) {
        if (j === i) continue;
        const apart = Math.hypot(at[i * 4]! - at[j * 4]!, at[i * 4 + 1]! - at[j * 4 + 1]!, at[i * 4 + 2]! - at[j * 4 + 2]!);
        if (apart < this.size) visit(j, apart);
      }
    }
  }

  pairs(at: Float32Array, visit: (i: number, j: number, apart: number) => void): void {
    for (const cell of this.cells.values()) for (const i of cell) this.around(at, i, (j, apart) => j > i && visit(i, j, apart));
  }
}

function pairs(most: number, shape: Float32Array, faces: number[], material: ShaderMaterial, three = false): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(shape, 3));
  geometry.setIndex(faces);
  // Which atoms of the list they join.
  const which = new InstancedBufferAttribute(new Float32Array(most * (three ? 3 : 2)), three ? 3 : 2);
  which.setUsage(DynamicDrawUsage);
  geometry.setAttribute('which', which);
  geometry.instanceCount = 0;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

function put({ geometry }: Mesh<InstancedBufferGeometry>, n: number, ...atoms: number[]): void {
  const { array, itemSize } = geometry.getAttribute('which');
  for (let i = 0; i < itemSize; i++) array[n * itemSize + i] = atoms[i]!;
}

function shown({ geometry }: Mesh<InstancedBufferGeometry>, count: number): void {
  const which = geometry.getAttribute('which') as InstancedBufferAttribute;
  which.clearUpdateRanges();
  which.addUpdateRange(0, count * which.itemSize);
  which.needsUpdate = true;
  geometry.instanceCount = count;
}

/** A tube of rings: how far along it is, and which way around. */
function neck(rings: number, corners: number): { shape: Float32Array; faces: number[] } {
  const shape = [];
  const faces = [];
  for (let ring = 0; ring < rings; ring++) {
    for (let corner = 0; corner < corners; corner++) {
      const turn = (2 * Math.PI * (corner + 0.5 * (ring % 2))) / corners;
      shape.push(ring / (rings - 1), Math.cos(turn), Math.sin(turn));
      if (ring === 0) continue;
      const [a, b] = [(ring - 1) * corners, ring * corners];
      const next = (corner + 1) % corners;
      if (ring % 2) faces.push(a + corner, a + next, b + corner, a + next, b + next, b + corner);
      else faces.push(a + corner, b + next, b + corner, a + corner, a + next, b + next);
    }
  }
  return { shape: new Float32Array(shape), faces };
}

type Code = { vertexShader: string; fragmentShader: string };

/** Between two balls that share electrons their clouds run into each other: a surface that touches both of them smoothly. */
const neckCode = ({ placing, lighting, depth }: { placing: string; lighting: string; depth: string }): Code => ({
  vertexShader: /* glsl */ `
    attribute vec2 which;
    uniform float reaches;
    varying vec3 vNormal;
    varying vec3 vAt;
    varying vec3 vColor;
    varying float vAway;
    varying float vNear;
    varying float vOpen;
    varying vec3 vOut;
    ${depth}
    ${placing}
    void main() {
      ivec2 both = ivec2(which + 0.5);
      vec4 one = atomAt(both.x), other = atomAt(both.y);
      float litOne, litOther;
      vec3 a = placeOf(both.x, one, litOne);
      vec3 b = placeOf(both.y, other, litOther);
      float ra = radii[kindOf(one)];
      float rb = radii[kindOf(other)];
      vec3 along = b - a;
      float apart = length(along);
      along /= apart;
      // How wide it is where it leaves each ball. The smaller of the two is all but swallowed by the larger.
      float slim = min(ra, rb);
      float alike = slim / max(ra, rb);
      float small = slim * mix(0.96, 0.74, alike);
      float large = min(0.74 * max(ra, rb), 1.5 * slim);
      float wa = ra <= rb ? small : large;
      float wb = ra <= rb ? large : small;
      float xa = sqrt(ra * ra - wa * wa);
      float xb = apart - sqrt(rb * rb - wb * wb);
      float long_ = max(xb - xa, 0.0);
      // It leaves both balls along their surface.
      vec2 from = vec2(xa, wa), to = vec2(xb, wb);
      vec2 leaves = long_ * 1.1 * vec2(wa, -xa) / ra;
      vec2 comes = long_ * 1.1 * vec2(wb, apart - xb) / rb;
      float t = position.x, u = 1.0 - t;
      vec2 on = (1.0 + 2.0 * t) * u * u * from + t * u * u * leaves + t * t * (3.0 - 2.0 * t) * to - t * t * u * comes;
      vec2 way = 6.0 * t * u * (to - from) + u * (1.0 - 3.0 * t) * leaves + t * (3.0 * t - 2.0) * comes;
      vec3 side = normalize(cross(along, abs(along.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
      vec3 around = side * position.y + cross(along, side) * position.z;
      vec3 at = a + along * on.x + around * on.y * 0.995;
      vAway = length(mix(one.xyz, other.xyz, t));
      vNormal = mat3(modelViewMatrix) * normalize(around * max(way.x, 1e-6) - along * way.y);
      vColor = mix(litUp(kindOf(one), litOne), litUp(kindOf(other), litOther), smoothstep(0.3, 0.7, t));
      outOfTheOpening(at, vOpen, vOut);
      vAt = (modelViewMatrix * vec4(at, 1.0)).xyz;
      vNear = smoothstep(1.0, 1.25, min(length((modelViewMatrix * vec4(a, 1.0)).xyz) / ra, length((modelViewMatrix * vec4(b, 1.0)).xyz) / rb));
      gl_Position = projectionMatrix * vec4(vAt, 1.0);
      #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
        #include <logdepthbuf_vertex>
      #endif
      vNear *= 1.0 - smoothstep(0.8, 1.0, vAway / reaches);
      if (vNear <= 0.0 || long_ <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float reach;
    uniform float shown;
    uniform vec3 light;
    varying vec3 vNormal;
    varying vec3 vAt;
    varying vec3 vColor;
    varying float vAway;
    varying float vNear;
    varying float vOpen;
    varying vec3 vOut;
    ${lighting}
    #include <common>
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      float there = shown * vNear * (1.0 - smoothstep(0.75, 1.0, vAway / reach));
      if (there < 0.05) discard;
      gl_FragColor = vec4(seenAt(vColor, normalize(vNormal), normalize(vAt), light, vOpen, vOut, vAway / reach), there);
    }`,
});

/** A row of beads from a hydrogen to the molecule that it clings to, as clear as the pull is strong. */
const linkCode = ({ placing, depth }: { placing: string; depth: string }): Code => ({
  vertexShader: /* glsl */ `
    attribute vec3 which;
    uniform float reaches;
    varying vec2 vPlace;
    varying float vStrong;
    varying float vLong;
    ${depth}
    ${placing}
    void main() {
      ivec3 all_ = ivec3(which + 0.5);
      vec4 one = atomAt(all_.x), other = atomAt(all_.y);
      float lit;
      vec3 a = placeOf(all_.x, one, lit);
      vec3 b = placeOf(all_.y, other, lit);
      vec3 c = placeOf(all_.z, atomAt(all_.z), lit);
      vec3 along = b - a;
      float apart = length(along);
      along /= apart;
      // It takes a short way, and one that goes straight on from the bond on the other side.
      float straight = dot(along, normalize(a - c));
      vStrong = (1.0 - smoothstep(0.2, 0.255, apart)) * smoothstep(0.72, 0.9, straight) * (1.0 - smoothstep(0.7, 0.95, length(one.xyz) / reaches));
      float from = 1.05 * radii[kindOf(one)], to = apart - 1.02 * radii[kindOf(other)];
      vLong = max(to - from, 0.0);
      vec3 start = (modelViewMatrix * vec4(a + along * from, 1.0)).xyz;
      vec3 end = (modelViewMatrix * vec4(a + along * to, 1.0)).xyz;
      vec3 at = mix(start, end, position.x);
      float wide = 0.0105 * length(modelViewMatrix[0].xyz);
      at += normalize(cross(end - start, at)) * position.y * wide;
      vPlace = vec2(position.x * vLong, position.y * 0.0105);
      gl_Position = projectionMatrix * vec4(at, 1.0);
      #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
        #include <logdepthbuf_vertex>
      #endif
      if (vStrong < 0.04 || length(at) < 0.06 * length(modelViewMatrix[0].xyz)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float shown;
    varying vec2 vPlace;
    varying float vStrong;
    varying float vLong;
    #include <common>
    #include <logdepthbuf_pars_fragment>
    void main() {
      #include <logdepthbuf_fragment>
      float beads = max(1.0, floor(vLong / 0.024 + 0.5));
      float step_ = vLong / beads;
      vec2 from = vec2(mod(vPlace.x, step_) - 0.5 * step_, vPlace.y);
      float bead = 0.0075 * sqrt(vStrong);
      float edge = clamp((bead - length(from)) / max(fwidth(vPlace.y), 1e-9) + 0.5, 0.0, 1.0) * shown;
      if (edge < 0.05) discard;
      gl_FragColor = vec4(mix(vec3(0.35, 0.72, 0.95), vec3(0.8, 0.96, 1.0), vStrong), edge);
    }`,
});
