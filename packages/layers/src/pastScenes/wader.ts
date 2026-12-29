import { BufferAttribute, BufferGeometry, ConeGeometry, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, type DataTexture } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inAir, type AirUniforms } from './air';
import { bonesOf } from './body';
import { smooth } from './chance';
import { dressLid, eyeLook, hide } from './hide';
import { Rig, type Foothold } from './rig';
import { FINS, onFlatHead, tiktaalik, tiktaalikTeeth, TIKTAALIK_EYE } from './tiktaalik';

export interface Wading {
  /** Its fins, along its own axes: left front, right front, left hind, right hind. */
  feet: readonly Foothold[];
  /** From 0 to 1, how much it swims rather than walks, and how far its tail has gone in its beat, in turns. */
  swims: number;
  beat: number;
  /** How many strides it has gone, and from 0 to 1, how much it is going. */
  gone: number;
  going: number;
  /** How far its front is lifted, its head too, and to which side it looks. */
  tip: number;
  nod: number;
  turn: number;
  tilt: number;
  bite: number;
  /** How full of air it is. */
  puffs: number;
  /** From 0 to 1, how wet it is. */
  wet: number;
}

/** A fin at the end of an arm: rays with skin between them. It lies ahead of its foot, and gives way at its edge. */
function finShape(long: number, wide: number, side: number): BufferGeometry {
  const [rays, parts] = [26, 7];
  const [places, normals, colours, faces] = [[] as number[], [] as number[], [] as number[], [] as number[]];
  for (const up of [1, -1]) {
    const first = places.length / 3;
    for (let i = 0; i <= parts; i++) {
      for (let k = 0; k <= rays; k++) {
        const [t, across] = [i / parts, (2 * k) / rays - 1];
        // It opens like a fan, wider to the back.
        const turn = across * (0.62 + 0.25 * t) + 0.12 * side;
        const reach = long * (0.12 + 0.88 * t * (1 - 0.3 * across * across));
        const ridge = k % 2 ? 1 : 0;
        const z = 0.0045 * (1 - 0.6 * t) * up + ridge * 0.0028 * (1 - 0.5 * t) - 0.012 * t * t + 0.004 * Math.sin(5 * across + 3 * t);
        places.push(reach * Math.cos(turn) - 0.02, (reach * Math.sin(turn) * wide) / long, z);
        normals.push(0, 0, up);
        const pale = 0.5 + 0.5 * ridge;
        const dark = 1 - 0.3 * t;
        colours.push((0.115 + 0.07 * pale) * dark, (0.082 + 0.052 * pale) * dark, 0.036 + 0.014 * pale);
      }
    }
    for (let i = 0; i < parts; i++) {
      for (let k = 0; k < rays; k++) {
        const a = first + i * (rays + 1) + k;
        const [b, c, d] = [a + 1, a + rays + 1, a + rays + 2];
        if (up > 0) faces.push(a, c, d, a, d, b);
        else faces.push(a, d, c, a, b, d);
      }
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  dressLid(shape, [0.1, 0.07, 0.03]);
  shape.setAttribute('color', new BufferAttribute(new Float32Array(colours), 3));
  return shape;
}

/** Tiktaalik. It swims, props itself up on its fins, and crawls. */
export class Wader {
  readonly rig: Rig;
  private readonly breath = { value: 0 };
  private readonly wet = { value: 1 };
  private readonly lids: { lid: Mesh; side: number }[] = [];
  private readonly fans: { fan: Mesh; hind: boolean }[] = [];

  constructor(shapes: readonly BufferGeometry[], sheet: DataTexture, air: AirUniforms) {
    this.rig = new Rig(bonesOf(tiktaalik));
    const look = hide(sheet, air, { breath: this.breath }, { ribs: { at: [0.5, 0, 0.11], reach: [0.28, 0.22, 0.16] }, neck: { from: 90, to: 91, way: [1, 0, 0] }, scales: 1.9, even: true, dust: 0, fine: 5, wet: this.wet });
    for (const shape of shapes) this.rig.wear(shape, look, 1.9);
    this.addTeeth(air);
    this.addEyes(look, air);
    const rays = inAir(new MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }), air);
    FINS.forEach(({ parts, joints }, i) => {
      const hind = i > 1;
      const fan = new Mesh(finShape(hind ? 0.17 : 0.27, hind ? 0.13 : 0.215, Math.sign(joints[0]![1])), rays);
      fan.castShadow = fan.receiveShadow = true;
      this.rig.fix(parts[2]!, fan, joints[3]!);
      this.fans.push({ fan, hind });
    });
  }

  private addTeeth(air: AirUniforms): void {
    const ivory = inAir(new MeshStandardMaterial({ color: 0x9a8a66, roughness: 0.25 }), air);
    for (const upper of [true, false]) {
      const all = tiktaalikTeeth().filter((tooth) => tooth.upper === upper).map(({ at, long, side }) =>
        new ConeGeometry(0.2 * long, long, 6, 1).translate(0, long / 2, 0).rotateX(Math.PI / 2 + (upper ? Math.PI : 0)).rotateX(side * (upper ? -0.12 : 0.12)).translate(...at));
      const teeth = new Mesh(mergeGeometries(all)!, ivory);
      const bone = upper ? 'head' : 'jaw';
      teeth.geometry.translate(...(this.rig.rest.get(bone)!.clone().negate().toArray() as [number, number, number]));
      teeth.castShadow = true;
      this.rig.bones.get(bone)!.add(teeth);
    }
  }

  private addEyes(look: MeshStandardMaterial, air: AirUniforms): void {
    const wet = eyeLook(air, { iris: [0.55, 0.36, 0.06], slit: 0.7 });
    const ball = new SphereGeometry(TIKTAALIK_EYE.size, 28, 18);
    for (const side of [1, -1]) {
      const eye = new Mesh(ball, wet);
      eye.rotation.set(0, -0.35, side * 1.15, 'ZYX');
      const [ahead, left, up] = TIKTAALIK_EYE.at;
      this.rig.fix('head', eye, onFlatHead(ahead, side * left, up));
      const cover = new SphereGeometry(TIKTAALIK_EYE.size * 1.13, 24, 12, 0, 2 * Math.PI, 0, 0.5 * Math.PI).rotateX(Math.PI / 2);
      dressLid(cover, [0.1, 0.078, 0.036]);
      const lid = new Mesh(cover, look);
      this.lids.push({ lid, side });
      eye.add(lid);
    }
  }

  pose(at: Vector3, heading: number, slope: number, { feet, swims, beat, gone, going, tip, nod, turn, tilt, bite, puffs, wet }: Wading, breeze: number): void {
    const { rig } = this;
    rig.group.position.copy(at);
    rig.group.rotation.set(0, 0, heading);
    const breathes = Math.sin(breeze * 1.7);
    this.breath.value = 0.006 * breathes * (1 - swims) + 0.02 * puffs;
    this.wet.value = wet;
    // It bends from side to side, with its fins on land and by itself in water.
    const [step, wave] = [2 * Math.PI * gone, 2 * Math.PI * beat];
    const bend = (land: number, water: number, later: number) => (1 - swims) * going * land * Math.sin(step - 0.6 * later) + swims * water * Math.sin(wave - later);
    rig.turn('pelvis', -slope - 0.4 * tip, bend(-0.16, 0.05, 0.4), 0.05 * (1 - swims) * going * Math.cos(step));
    rig.turn('chest', -0.55 * tip, bend(0.26, 0.06, 0), 0);
    rig.turn('neck', -0.35 * nod + 0.35 * tip, 0.45 * turn + bend(0.05, -0.05, 0), 0.4 * tilt);
    rig.turn('head', -0.65 * nod + 0.25 * tip + 0.01 * breathes, 0.55 * turn + bend(-0.18, -0.05, 0), 0.6 * tilt);
    rig.turn('jaw', bite + 0.008 * (1 + breathes));
    for (let i = 1; i <= 5; i++) rig.turn(`tail${i}`, i === 1 ? 0.5 * slope + 0.35 * tip : 0.02, bend(0.13 + 0.03 * i, 0.07 + 0.065 * i, 0.4 + 0.75 * i) + 0.02 * i * Math.sin(0.5 * breeze - i) * (1 - going), 0);
    FINS.forEach((fin, i) => rig.stand(fin, feet[i]!, [-0.35, i % 2 ? -1 : 1, 0.45]));
    this.fans.forEach(({ fan, hind }, i) => {
      const { heel, toes } = feet[i]!;
      // It lies flat on the ground while its arm rolls over it, and trails in water.
      fan.rotation.set(0, -Math.max(0, heel) * 0.9 + 0.7 * toes + 0.12 * swims * Math.sin(wave + i), 0);
      fan.scale.setScalar(1 - 0.12 * toes * (hind ? 0.5 : 1));
    });
    const flutter = 1 - Math.abs((breeze * 0.17 + 0.2) % 1 - 0.5) / 0.018;
    for (const { lid, side } of this.lids) lid.rotation.set(0, 0.5 * Math.PI * smooth(flutter, 0, 1) - 0.32 * Math.PI, side * 0.1);
  }

  dispose(): void {
    this.rig.dispose();
  }
}

/** Where the ball of each hand is while it rests. */
export const WADER_FEET = FINS.map(({ joints }) => joints[3]!) as readonly (readonly [number, number, number])[];
