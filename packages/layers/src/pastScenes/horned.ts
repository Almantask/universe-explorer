import { Mesh, SphereGeometry, type BufferGeometry, type DataTexture, type MeshStandardMaterial, type Vector3 } from 'three';
import type { AirUniforms } from './air';
import { bonesOf } from './body';
import { smooth } from './chance';
import { dressLid, eyeLook, hide } from './hide';
import { Rig, type Foothold } from './rig';
import { onHornedHead, triceratops, TRICERATOPS_EYE, TRICERATOPS_LEGS } from './triceratops';

export interface Charging {
  /** Its feet, along its own axes: left hind, left front, right hind, right front. */
  feet: readonly Foothold[];
  gone: number;
  going: number;
  /** How far its body is lowered, tipped forwards, and leans to its left. */
  low: number;
  tip: number;
  lean: number;
  /** How far its chest goes to the left. */
  swing: number;
  /** Its head: lowered, turned and tilted to the left, and pushed ahead. */
  nod: number;
  turn: number;
  tilt: number;
  bite: number;
  blink: number;
  tail: number;
}

/** Triceratops. It walks, turns, and lowers its horns. */
export class Horned {
  readonly rig: Rig;
  private readonly breath = { value: 0 };
  private readonly lids: { lid: Mesh; side: number }[] = [];

  constructor(shapes: readonly BufferGeometry[], sheet: DataTexture, air: AirUniforms) {
    this.rig = new Rig(bonesOf(triceratops));
    const look = hide(sheet, air, { breath: this.breath }, { ribs: { at: [1.4, 0, 1.9], reach: [1.3, 1.1, 1.0] }, neck: { from: 20, to: 21, way: [1, 0, 0] }, scales: 1.25, even: true, dust: 0.75, horn: true });
    for (const shape of shapes) this.rig.wear(shape, look, 7);
    this.addEyes(look, air);
  }

  private addEyes(look: MeshStandardMaterial, air: AirUniforms): void {
    const wet = eyeLook(air, { iris: [0.24, 0.12, 0.04] });
    const ball = new SphereGeometry(TRICERATOPS_EYE.size, 28, 18);
    for (const side of [1, -1]) {
      const eye = new Mesh(ball, wet);
      eye.rotation.set(0, 0.25, side * 1.25, 'ZYX');
      eye.receiveShadow = true;
      const [ahead, left, up] = TRICERATOPS_EYE.at;
      this.rig.fix('head', eye, onHornedHead(ahead, side * left, up));
      const cover = new SphereGeometry(TRICERATOPS_EYE.size * 1.14, 28, 12, 0, 2 * Math.PI, 0, 0.5 * Math.PI).rotateX(Math.PI / 2);
      dressLid(cover, [0.075, 0.062, 0.045]);
      const lid = new Mesh(cover, look);
      this.lids.push({ lid, side });
      eye.add(lid);
    }
  }

  pose(at: Vector3, heading: number, { feet, gone, going, low, tip, lean, swing, nod, turn, tilt, bite, blink, tail }: Charging, breeze: number): void {
    const { rig } = this;
    rig.group.position.copy(at);
    rig.group.rotation.set(0, 0, heading);
    const round = 2 * Math.PI * gone;
    const breathes = Math.sin(breeze * 1.9 + 1);
    this.breath.value = 0.025 * breathes;
    rig.shift('pelvis', 0, 0.04 * going * Math.sin(round), -low + 0.035 * going * Math.cos(2 * round) + 0.006 * breathes);
    rig.turn('pelvis', tip + 0.015 * going * Math.sin(2 * round), -0.3 * swing + 0.03 * going * Math.cos(round), lean - 0.03 * going * Math.sin(round));
    rig.turn('chest', -0.012 * going * Math.sin(2 * round), 0.75 * swing - 0.03 * going * Math.cos(round), 0.35 * lean);
    rig.turn('neck0', 0.3 * nod - 0.4 * tip, 0.36 * turn, 0.2 * tilt);
    rig.turn('neck1', 0.34 * nod - 0.3 * tip + 0.03 * going * Math.cos(2 * round), 0.36 * turn, 0.3 * tilt);
    rig.turn('head', 0.36 * nod - 0.3 * tip + 0.01 * breathes, 0.28 * turn + 0.02 * Math.sin(0.6 * breeze), 0.5 * tilt);
    rig.turn('jaw', bite + 0.015 * (1 + breathes));
    for (let i = 1; i <= 3; i++) {
      const later = 0.6 * i;
      rig.turn(`tail${i}`, 0.02 * Math.sin(0.8 * breeze - later), 0.3 * tail + 0.05 * going * Math.sin(round - later) + 0.05 * i * Math.sin(0.55 * breeze - later), 0);
    }
    TRICERATOPS_LEGS.forEach((leg, i) => rig.stand(leg, feet[i]!, i % 2 ? -1 : 1));
    const flutter = Math.min(1, Math.max(blink, 1 - Math.abs((breeze * 0.2 + 0.3) % 1 - 0.5) / 0.02));
    for (const { lid, side } of this.lids) lid.rotation.set(0, 0.42 * Math.PI * smooth(flutter, 0, 1) - 0.12 * Math.PI, side * 0.1);
  }

  dispose(): void {
    this.rig.dispose();
  }
}

/** Where the ball of each foot is while it rests. */
export const HORNED_FEET = TRICERATOPS_LEGS.map(({ joints }) => joints[3]!) as readonly (readonly [number, number, number])[];
