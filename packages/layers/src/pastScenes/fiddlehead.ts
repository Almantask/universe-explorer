import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Vector3, type DataTexture } from 'three';
import { inAir, UNEVEN, type AirUniforms } from './air';
import { ASHLAND, FERN } from './ashland';
import { mix, smooth } from './chance';
import { strip } from './leaves';

/** Where along its stem each ring of corners is, how many corners a ring has, and how many leaflets grow on each side. */
const [RINGS, SIDES, LEAFLETS, PARTS] = [72, 9, 17, 7];

export interface Frond {
  /** Metres when it has grown, which way it leans, and how much later it comes than the first. */
  long: number;
  round: number;
  later: number;
}
const FRONDS: readonly Frond[] = [{ long: 0.17, round: 1.6, later: 0 }, { long: 0.135, round: 4.7, later: 0.14 }, { long: 0.11, round: 0.1, later: 0.26 }, { long: 0.075, round: 3.2, later: 0.38 }];

/** The young shoots of a fern. They come up rolled in like snails, and unroll while they grow. */
export class Fiddleheads {
  readonly group = new Group();
  private readonly all: { frond: Frond; stem: BufferGeometry; leaves: BufferGeometry; foot: Vector3 }[];
  private grown = -1;

  constructor(sheet: DataTexture, air: AirUniforms) {
    const skin = inAir(new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, specularIntensity: 0.6 }), air, {
      vertexTop: 'varying vec2 vRound;',
      bend: 'vRound = uv;',
      fragmentTop: `varying vec2 vRound;${UNEVEN}`,
      colour: /* glsl */ `
        vec4 lines = grainAt(vec3(vRound.x * 2.0, vRound.y * 0.6, 0.3));
        vec4 fine = grainAt(vStage * 160.0);
        // Brown scales, thin as paper, that kept it warm.
        float scales = smoothstep(0.02, 0.3, fine.x + 0.2 * lines.x - 0.1);
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + 0.5 * lines.x), vec3(0.2, 0.11, 0.05) * (1.0 + 0.8 * fine.x), 0.6 * scales);`,
      normal: 'normal = uneven(normal, fine.yzw * 0.05);',
      through: 0.35,
    });
    const { u, v } = strip('fern');
    const green = inAir(new MeshStandardMaterial({ map: sheet, vertexColors: true, side: DoubleSide, roughness: 0.6, alphaTest: 0.42, alphaToCoverage: true }), air, { through: 0.95 });
    this.all = FRONDS.map((frond) => {
      const [stem, leaves] = [new BufferGeometry(), new BufferGeometry()];
      const spots = new Float32Array(2 * (RINGS + 1) * (SIDES + 1));
      const faces: number[] = [];
      for (let i = 0; i <= RINGS; i++) {
        for (let k = 0; k <= SIDES; k++) {
          const at = i * (SIDES + 1) + k;
          spots.set([k / SIDES, (12 * i) / RINGS], 2 * at);
          if (i < RINGS && k < SIDES) faces.push(at, at + 1, at + SIDES + 2, at, at + SIDES + 2, at + SIDES + 1);
        }
      }
      for (const name of ['position', 'normal', 'color']) stem.setAttribute(name, new BufferAttribute(new Float32Array(1.5 * spots.length), 3));
      stem.setAttribute('uv', new BufferAttribute(spots, 2));
      stem.setIndex(faces);
      const corners = 2 * LEAFLETS * (PARTS + 1) * 3;
      const [flat, sides] = [new Float32Array(2 * corners), [] as number[]];
      for (let leaf = 0, at = 0; leaf < 2 * LEAFLETS; leaf++) {
        for (let i = 0; i <= PARTS; i++) {
          for (let k = 0; k < 3; k++, at++) {
            flat.set([mix(u[0], u[1], i / PARTS), mix(v[0], v[1], k / 2)], 2 * at);
            if (i < PARTS && k < 2) sides.push(at, at + 3, at + 4, at, at + 4, at + 1);
          }
        }
      }
      for (const name of ['position', 'normal', 'color']) leaves.setAttribute(name, new BufferAttribute(new Float32Array(3 * corners), 3));
      leaves.setAttribute('uv', new BufferAttribute(flat, 2));
      leaves.setIndex(sides);
      const parts = [new Mesh(stem, skin), new Mesh(leaves, green)];
      for (const mesh of parts) {
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
      }
      this.group.add(...parts);
      const [x, y] = [FERN[0] + 0.006 * Math.cos(frond.round), FERN[1] + 0.006 * Math.sin(frond.round)];
      return { frond, stem, leaves, foot: new Vector3(x, y, ASHLAND.high(x, y) - 0.004) };
    });
  }

  /** `grown` goes from 0, when nothing is there yet, to 1. */
  grow(grown: number): void {
    this.group.visible = grown > 0;
    if (grown === this.grown || grown === 0) return;
    this.grown = grown;
    for (const { frond, stem, leaves, foot } of this.all) shape(frond, stem, leaves, foot, Math.min(1, Math.max(0, (grown - frond.later) / (1 - 0.55 * frond.later))));
  }
}

const [P, T, N, B, OUT, AT] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [YOUNG, OLD, TINT] = [new Color(0.3, 0.38, 0.07), new Color(0.09, 0.15, 0.03), new Color()];

function shape({ long, round }: Frond, stem: BufferGeometry, leaves: BufferGeometry, foot: Vector3, grown: number): void {
  const reach = long * (0.12 + 0.88 * smooth(grown, 0, 0.95));
  // Up to here it has unrolled.
  const until = mix(0.08, 1.04, smooth(grown, 0.12, 1));
  const [cx, sy] = [Math.cos(round), Math.sin(round)];
  B.set(-sy, cx, 0);
  const [places, normals, colours] = ['position', 'normal', 'color'].map((name) => stem.getAttribute(name) as BufferAttribute) as [BufferAttribute, BufferAttribute, BufferAttribute];
  const line: { at: Vector3; along: Vector3; face: Vector3; t: number }[] = [];
  P.copy(foot);
  let lean = 0.12;
  const step = 1 / RINGS;
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS;
    // What is still rolled in winds ever tighter, like the shell of a snail.
    const rolled = smooth(t, until - 0.05, until + 0.05);
    const bends = rolled / (0.165 * (1 - t) + 0.012) + 1.1 * t * grown * (1 - rolled);
    T.set(cx * Math.sin(lean), sy * Math.sin(lean), Math.cos(lean));
    N.crossVectors(B, T);
    line.push({ at: P.clone(), along: T.clone(), face: N.clone(), t });
    const thick = reach * (0.026 * (1 - 0.72 * t) + 0.012 * rolled * (1 - t) ** 0.5) * (0.6 + 0.4 * smooth(grown, 0, 0.3)) + 0.0002;
    TINT.copy(OLD).lerp(YOUNG, smooth(t, 0.1, 0.9));
    for (let k = 0; k <= SIDES; k++) {
      const turn = (6.28318 * k) / SIDES;
      OUT.copy(B).multiplyScalar(Math.cos(turn)).addScaledVector(N, Math.sin(turn));
      const at = i * (SIDES + 1) + k;
      places.setXYZ(at, P.x + thick * OUT.x, P.y + thick * OUT.y, P.z + thick * OUT.z);
      normals.setXYZ(at, OUT.x, OUT.y, OUT.z);
      colours.setXYZ(at, TINT.r, TINT.g, TINT.b);
    }
    P.addScaledVector(T, reach * step);
    lean += bends * step;
  }
  for (const one of [places, normals, colours]) one.needsUpdate = true;

  const [spots, facing, tints] = ['position', 'normal', 'color'].map((name) => leaves.getAttribute(name) as BufferAttribute) as [BufferAttribute, BufferAttribute, BufferAttribute];
  let n = 0;
  for (const side of [1, -1]) {
    for (let leaf = 0; leaf < LEAFLETS; leaf++) {
      const t = 0.2 + 0.78 * ((leaf + (side > 0 ? 0 : 0.5)) / LEAFLETS);
      const { at, along, face } = line[Math.round(t * RINGS)]!;
      // A leaflet opens once the stem below it has unrolled.
      const open = smooth(until - t, -0.02, 0.24);
      const size = reach * 0.46 * Math.sin(Math.PI * (0.16 + 0.8 * ((t - 0.2) / 0.78) ** 0.85)) * mix(0.12, 1, open);
      const wide = 0.215 * size + 0.0009;
      AT.copy(at);
      const ahead = mix(1.25, 0.42, open);
      const shade = mix(1.35, 1, open);
      for (let i = 0; i <= PARTS; i++) {
        const p = i / PARTS;
        // Closed, its tip is rolled in too.
        const roll = (1 - open) * 2.6 * p - 0.5 * open * p + 0.3 * open;
        OUT.copy(B).multiplyScalar(side * Math.cos(ahead)).addScaledVector(along, Math.sin(ahead)).multiplyScalar(Math.cos(roll)).addScaledVector(face, -Math.sin(roll));
        T.copy(B).multiplyScalar(-side * Math.sin(ahead)).addScaledVector(along, Math.cos(ahead));
        N.crossVectors(OUT, T).multiplyScalar(side);
        for (let k = -1; k <= 1; k++, n++) {
          const fold = Math.abs(k) * 0.22 * wide;
          spots.setXYZ(n, AT.x + 0.5 * k * wide * T.x + fold * N.x, AT.y + 0.5 * k * wide * T.y + fold * N.y, AT.z + 0.5 * k * wide * T.z + fold * N.z);
          facing.setXYZ(n, N.x - 0.4 * k * T.x, N.y - 0.4 * k * T.y, N.z - 0.4 * k * T.z);
          tints.setXYZ(n, 2.1 * shade, 1.75 * shade, 1.3 * shade);
        }
        AT.addScaledVector(OUT, size / PARTS);
      }
    }
  }
  for (const one of [spots, facing, tints]) one.needsUpdate = true;
}
