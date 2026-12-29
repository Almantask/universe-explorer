import { ConeGeometry, Mesh, MeshStandardMaterial, SphereGeometry, type BufferGeometry, type DataTexture, type Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inAir, type AirUniforms } from './air';
import { bonesOf } from './body';
import { smooth } from './chance';
import { dressLid, eyeLook, hide } from './hide';
import { Rig, type Foothold } from './rig';
import { trex, trexTeeth, TREX_EYE, TREX_HINGE, TREX_LEGS, onHead } from './trex';

export interface Hunting {
  /** Its feet, along its own axes, left and right. */
  feet: readonly [Foothold, Foothold];
  /** How many strides it has gone, and from 0 to 1, how much it is going. */
  gone: number;
  going: number;
  /** How far its hips are lowered, and how far its body is tipped forwards and leans to its left. */
  low: number;
  tip: number;
  lean: number;
  /** Its neck: lifted, stretched ahead, and turned to the left, with the head going on with that. */
  lift: number;
  stretch: number;
  turn: number;
  nod: number;
  look: number;
  tilt: number;
  bite: number;
  blink: number;
  /** Where its tail swings to. */
  tail: number;
}

/** A cone as a tooth, a horn or a claw, that bends: along x, from its foot at 0 to its tip. */
export function curvedCone(long: number, thick: number, bends: number, sides = 7, parts = 5): BufferGeometry {
  const shape = new ConeGeometry(thick, long, sides, parts, false).rotateZ(-Math.PI / 2).translate(long / 2, 0, 0);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setZ(i, at.getZ(i) + bends * (at.getX(i) / long) ** 2);
  shape.computeVertexNormals();
  return shape;
}

/** Tyrannosaurus. It walks and strikes, breathes and blinks. */
export class Hunter {
  readonly rig: Rig;
  private readonly breath = { value: 0 };
  private readonly lids: { lid: Mesh; side: number }[] = [];

  constructor(shapes: readonly BufferGeometry[], sheet: DataTexture, air: AirUniforms) {
    this.rig = new Rig(bonesOf(trex));
    const look = hide(sheet, air, { breath: this.breath }, { ribs: { at: [1.3, 0, 2.9], reach: [1.5, 1.0, 1.0] }, neck: { from: 7.9, to: 9.3, way: [0.7, 0, 0.71] }, scales: 0.55, even: true, dust: 0.45 });
    for (const shape of shapes) this.rig.wear(shape, look, 9);
    this.addTeeth(air);
    this.addEyes(look, air);
  }

  private addTeeth(air: AirUniforms): void {
    const ivory = inAir(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.32 }), air, {
      vertexTop: 'varying float vTip;',
      bend: 'vTip = uv.y;',
      fragmentTop: 'varying float vTip;',
      colour: 'diffuseColor.rgb = mix(vec3(0.27, 0.17, 0.085), vec3(0.62, 0.52, 0.37), smoothstep(0.05, 0.6, vTip)) * (0.4 + 0.6 * smoothstep(0.0, 0.3, vTip));',
    });
    for (const upper of [true, false]) {
      const all = trexTeeth().filter((tooth) => tooth.upper === upper).map(({ at, long, lean, side }) =>
        curvedCone(long + 0.03, 0.2 * long + 0.006, -0.12 * long).scale(1, 0.8, 1).rotateY(upper ? Math.PI / 2 + lean : -Math.PI / 2 + lean).rotateX(side * (upper ? -0.06 : 0.1)).translate(at[0], at[1], at[2] + (upper ? 0.02 : -0.02)));
      const teeth = new Mesh(mergeGeometries(all)!, ivory);
      teeth.castShadow = teeth.receiveShadow = true;
      const bone = upper ? 'head' : 'jaw';
      teeth.geometry.translate(...(this.rig.rest.get(bone)!.clone().negate().toArray() as [number, number, number]));
      this.rig.bones.get(bone)!.add(teeth);
    }
  }

  private addEyes(look: MeshStandardMaterial, air: AirUniforms): void {
    const wet = eyeLook(air, { iris: [0.62, 0.3, 0.05], slit: 0.5 });
    const ball = new SphereGeometry(TREX_EYE.size, 32, 20);
    for (const side of [1, -1]) {
      const eye = new Mesh(ball, wet);
      // They look ahead more than those of most dinosaurs.
      eye.rotation.set(0, 0.1, side * 0.95, 'ZYX');
      eye.receiveShadow = true;
      this.rig.fix('head', eye, onHead(TREX_EYE.at[0], side * TREX_EYE.at[1], TREX_EYE.at[2]));
      const cover = new SphereGeometry(TREX_EYE.size * 1.13, 32, 12, 0, 2 * Math.PI, 0, 0.5 * Math.PI).rotateX(Math.PI / 2);
      dressLid(cover, [0.055, 0.03, 0.022]);
      const lid = new Mesh(cover, look);
      this.lids.push({ lid, side });
      eye.add(lid);
    }
  }

  pose(at: Vector3, heading: number, { feet, gone, going, low, tip, lean, lift, stretch, turn, nod, look, tilt, bite, blink, tail }: Hunting, breeze: number): void {
    const { rig } = this;
    rig.group.position.copy(at);
    rig.group.rotation.set(0, 0, heading);
    const round = 2 * Math.PI * gone;
    const breathes = Math.sin(breeze * 1.5);
    this.breath.value = 0.03 * breathes;
    // Its hips go over the foot that stands.
    rig.shift('pelvis', 0, 0.07 * going * Math.sin(round), -low + going * 0.055 * Math.cos(2 * round) + 0.008 * breathes);
    rig.turn('pelvis', tip - 0.02 * going * Math.cos(2 * round), 0.07 * going * Math.cos(round), lean - 0.035 * going * Math.sin(round));
    rig.turn('chest', 0.3 * tip - 0.008 * breathes, 0.18 * turn - 0.09 * going * Math.cos(round), 0.3 * lean);
    // The neck is an S that it straightens when it strikes, and the head stays as level as it can.
    const down = tip * 1.3;
    rig.turn('neck0', 0.24 * stretch - 0.34 * lift - 0.3 * down, 0.3 * turn - 0.02 * going * Math.cos(round), 0);
    rig.turn('neck1', 0.06 * stretch - 0.33 * lift - 0.35 * down, 0.28 * turn + 0.01 * Math.sin(0.5 * breeze), 0);
    rig.turn('neck2', -0.16 * stretch - 0.25 * lift - 0.3 * down, 0.24 * turn, 0.3 * tilt);
    rig.turn('head', -nod - 0.14 * stretch + 0.6 * lift + 0.02 * going * Math.cos(2 * round) + 0.012 * breathes, look, 0.7 * tilt);
    rig.turn('jaw', bite + 0.02 * (1 + breathes));
    for (let i = 1; i <= 5; i++) {
      const later = 0.5 * i;
      rig.turn(`tail${i}`, -0.35 * tip * (i === 1 ? 1 : 0.35) + 0.012 * i * Math.sin(0.7 * breeze - later) - 0.012 * going * Math.cos(2 * round - later), 0.2 * tail - 0.07 * turn + 0.055 * going * Math.cos(round - later) + 0.014 * i * Math.sin(0.45 * breeze - later), 0);
    }
    for (const [name, side] of [['leftArm', 1], ['rightArm', -1]] as const) {
      rig.turn(`${name}Upper`, 0.35 * Math.min(1, bite) + 0.05 * Math.sin(0.8 * breeze + side) + 0.06 * going * Math.cos(2 * round), 0, 0);
      rig.turn(`${name}Lower`, -0.3 * Math.min(1, bite), 0, 0);
    }
    TREX_LEGS.forEach((leg, i) => rig.stand(leg, feet[i]!, 1));
    const flutter = Math.min(1, Math.max(blink, 1 - Math.abs((breeze * 0.17) % 1 - 0.5) / 0.018));
    for (const { lid, side } of this.lids) lid.rotation.set(0, 0.42 * Math.PI * smooth(flutter, 0, 1) - 0.13 * Math.PI, side * 0.25);
  }

  dispose(): void {
    this.rig.dispose();
  }
}

/** Where the ball of each foot is while it rests. */
export const HUNTER_FEET = TREX_LEGS.map(({ joints }) => joints[3]!) as readonly (readonly [number, number, number])[];
export const HUNTER_HINGE = TREX_HINGE;
