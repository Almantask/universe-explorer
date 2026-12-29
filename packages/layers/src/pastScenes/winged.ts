import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, type DataTexture } from 'three';
import { inAir, type AirUniforms } from './air';
import { bonesOf, type Limb } from './body';
import { mix, smooth } from './chance';
import { dressLid, eyeLook, hide } from './hide';
import { FLYER_EYE, FLYER_LEGS, onFlyerHead, pterosaur, WINGS } from './pterosaur';
import { Rig } from './rig';

export interface Winging {
  /** From 0 to 1, how far its wings are folded, so that it stands on its hands. */
  folded: number;
  /** Where its wings are in their beat, in turns, and how strong that is. */
  beat: number;
  strong: number;
  /** How far its wings are raised while it glides. */
  raised: number;
  /** Its body: tipped up, and leaning to its left. */
  climb: number;
  bank: number;
  /** Its neck: lifted, and turned to the left, and its head, lowered. */
  lift: number;
  turn: number;
  nod: number;
  bite: number;
  blink: number;
  /** How many strides it has gone while it stands. */
  steps: number;
  walks: number;
}
export const GLIDING: Winging = { folded: 0, beat: 0, strong: 0, raised: 0.12, climb: 0, bank: 0, lift: 0, turn: 0, nod: 0, bite: 0, blink: 0, steps: 0, walks: 0 };
/** How high its shoulders are above the ground while it stands. */
export const STANDS_AT = 2.35;

const [OUT, DEEP] = [28, 9];

/** The skin between its arm, its long finger and its leg. */
class Skin {
  readonly mesh: Mesh;
  private readonly places = new BufferAttribute(new Float32Array(3 * (OUT + 1) * (DEEP + 1)), 3);
  private readonly looks = new BufferAttribute(new Float32Array(3 * (OUT + 1) * (DEEP + 1)), 3);
  private readonly shape = new BufferGeometry();

  constructor(look: MeshStandardMaterial, side: number) {
    const faces: number[] = [];
    for (let i = 0; i < OUT; i++) {
      for (let j = 0; j < DEEP; j++) {
        const at = i * (DEEP + 1) + j;
        const [a, b, c, d] = [at, at + 1, at + DEEP + 1, at + DEEP + 2];
        if (side > 0) faces.push(a, b, c, b, d, c);
        else faces.push(a, c, b, b, c, d);
      }
    }
    this.shape.setAttribute('position', this.places);
    this.shape.setAttribute('normal', new BufferAttribute(new Float32Array(3 * (OUT + 1) * (DEEP + 1)), 3));
    this.shape.setAttribute('spot', this.looks);
    this.shape.setIndex(faces);
    this.mesh = new Mesh(this.shape, look);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }

  /** `line` goes from its shoulder out to the tip of its wing, and `foot` is where it is fixed to its leg. */
  stretch(line: readonly Vector3[], hip: Vector3, foot: Vector3, billow: number, folded: number): void {
    const [shoulder, , wrist] = line as [Vector3, Vector3, Vector3];
    const tip = line.at(-1)!;
    // From its shoulder straight to its wrist, and on along its fingers.
    const points = [shoulder, wrist, ...line.slice(3)];
    const lengths = points.map((point, i) => (i === 0 ? 0 : point.distanceTo(points[i - 1]!)));
    const whole = lengths.reduce((a, b) => a + b, 0);
    const at = (t: number, out: Vector3) => {
      let left = t * whole;
      for (let i = 1; i < points.length; i++) {
        if (left <= lengths[i]! || i === points.length - 1) return out.lerpVectors(points[i - 1]!, points[i]!, Math.min(1, left / lengths[i]!));
        left -= lengths[i]!;
      }
      return out.copy(tip);
    };
    for (let i = 0; i <= OUT; i++) {
      const t = i / OUT;
      at(t, FRONT);
      // The back edge hangs between its leg and the tip, tight and hollow.
      const root = INNER.lerpVectors(hip, foot, 0.75);
      BACK.lerpVectors(root, tip, t);
      const hollow = Math.sin(Math.PI * t) * (0.3 - 0.12 * folded);
      BACK.lerp(at(Math.min(1, t * 1.02), REACH), hollow);
      if (t > 0.9) BACK.lerp(FRONT, smooth(t, 0.9, 1));
      SPAN.copy(BACK).sub(FRONT);
      const chord = SPAN.length();
      for (let j = 0; j <= DEEP; j++) {
        const s = j / DEEP;
        const k = i * (DEEP + 1) + j;
        const over = billow * chord * Math.sin(Math.PI * s ** 0.8) * Math.sin(Math.PI * Math.min(1, 0.12 + t));
        this.places.setXYZ(k, FRONT.x + SPAN.x * s, FRONT.y + SPAN.y * s, FRONT.z + SPAN.z * s + over);
        this.looks.setXYZ(k, t * 5, s * chord, s);
      }
    }
    this.places.needsUpdate = this.looks.needsUpdate = true;
    this.shape.computeVertexNormals();
  }
}
const [FRONT, BACK, SPAN, INNER, REACH] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** How long the bones of a limb are. */
const longs = ({ joints }: Limb) => joints.slice(1).map((joint, i) => Math.hypot(joint[0] - joints[i]![0], joint[1] - joints[i]![1], joint[2] - joints[i]![2]));
const [WING_LONG, LEG_LONG] = [longs(WINGS[0]), longs(FLYER_LEGS[0])];

/** Goes on from a point for so far, some way. */
const on = (from: Vector3, long: number, x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).normalize().multiplyScalar(long).add(from);

/** A giant flying reptile. It glides, beats its wings, and stands on its hands with its wings folded. */
export class Winged {
  readonly rig: Rig;
  private readonly breath = { value: 0 };
  private readonly skins: readonly Skin[];
  private readonly lids: Mesh[] = [];

  constructor(shapes: readonly BufferGeometry[], sheet: DataTexture, air: AirUniforms) {
    this.rig = new Rig(bonesOf(pterosaur));
    const look = hide(sheet, air, { breath: this.breath }, { ribs: { at: [-0.1, 0, -0.05], reach: [0.5, 0.35, 0.35] }, neck: { from: 20, to: 21, way: [1, 0, 0] }, scales: 0.22, even: true, dust: 0, fuzz: true });
    for (const shape of shapes) this.rig.wear(shape, look, 7);
    const skin = inAir(new MeshStandardMaterial({ side: DoubleSide, roughness: 0.62 }), air, {
      vertexTop: 'attribute vec3 spot; varying vec3 vSpot;',
      bend: 'vSpot = spot;',
      fragmentTop: 'varying vec3 vSpot;',
      colour: /* glsl */ `
        // Fibres that keep it stiff run outwards and back, with veins between them.
        vec4 blotch = grainAt(vec3(vSpot.xy * 0.42, 0.7));
        float fibre = grainAt(vec3(vSpot.x * 9.0 + vSpot.y * 2.2, vSpot.y * 0.5, 2.1)).x;
        float vein = abs(grainAt(vec3(vSpot.x * 0.9 + vSpot.y * 0.35, vSpot.y * 0.8, 5.3)).x);
        vec3 inner = mix(vec3(0.3, 0.215, 0.15), vec3(0.17, 0.095, 0.062), 0.5 + blotch.x);
        diffuseColor.rgb = mix(inner, vec3(0.052, 0.045, 0.045), smoothstep(2.4, 4.6, vSpot.x + 0.7 * blotch.x)) * (1.0 + 0.3 * fibre);
        diffuseColor.rgb *= 1.0 - 0.42 * smoothstep(0.045, 0.0, vein) * smoothstep(4.0, 1.0, vSpot.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.045, 0.04), 0.7 * smoothstep(0.965, 1.0, vSpot.z));`,
      through: 0.75,
    });
    this.skins = [new Skin(skin, 1), new Skin(skin, -1)];
    for (const { mesh } of this.skins) this.rig.group.add(mesh);
    this.addEyes(look, air);
  }

  private addEyes(look: MeshStandardMaterial, air: AirUniforms): void {
    const wet = eyeLook(air, { iris: [0.55, 0.4, 0.09], slit: 0.95 });
    const ball = new SphereGeometry(FLYER_EYE.size, 24, 16);
    for (const side of [1, -1]) {
      const eye = new Mesh(ball, wet);
      eye.rotation.set(0, 0.1, side * 1.3, 'ZYX');
      this.rig.fix('head', eye, onFlyerHead(FLYER_EYE.at[0], side * FLYER_EYE.at[1], FLYER_EYE.at[2]));
      const cover = new SphereGeometry(FLYER_EYE.size * 1.14, 24, 10, 0, 2 * Math.PI, 0, 0.5 * Math.PI).rotateX(Math.PI / 2);
      dressLid(cover, [0.03, 0.026, 0.026]);
      const lid = new Mesh(cover, look);
      this.lids.push(lid);
      eye.add(lid);
    }
  }

  /** `at` is where its shoulders are, or, while it stands, where the ground below them is. */
  pose(at: Vector3, heading: number, { folded, beat, strong, raised, climb, bank, lift, turn, nod, bite, blink, steps, walks }: Winging, breeze: number): void {
    const { rig } = this;
    rig.group.position.copy(at);
    rig.group.rotation.set(0, 0, heading);
    const round = 2 * Math.PI * beat;
    const breathes = Math.sin(1.7 * breeze);
    this.breath.value = 0.012 * breathes;
    rig.shift('body', 0, 0, (STANDS_AT + 0.05 * walks * Math.cos(4 * Math.PI * steps)) * folded - 0.16 * strong * Math.sin(round) * (1 - folded));
    // It stands with its shoulders far above its hips.
    rig.turn('body', -climb - 0.62 * folded, 0, bank);
    const body = rig.placeOf('body', HELD);
    const rest = rig.rest.get('body')!;
    const place = (x: number, y: number, z: number) => new Vector3(x - rest.x, y - rest.y, z - rest.z).applyMatrix4(body);

    WINGS.forEach((wing, w) => {
      const side = w === 0 ? 1 : -1;
      const shoulder = place(...(wing.joints[0] as [number, number, number]));
      // Along the body, spread out: each part of the wing comes a little later than the one before.
      const spread = [shoulder];
      const angles = [0, 0.18, 0.42, 0.75, 1, 1.15, 1.25].map((later, i) => raised * (1 - strong) * (1 - 0.12 * i) + strong * (0.62 * Math.sin(round - later) + 0.1 - (i > 2 ? 0.12 : 0)));
      // On its way up, it draws its wings in.
      const drawn = strong * 0.32 * smooth(Math.cos(round - 0.3), -0.1, 0.9);
      wing.joints.slice(1).forEach((joint, i) => {
        const from = wing.joints[i]!;
        const [dx, dy] = [joint[0] - from[0], Math.abs(joint[1]) - Math.abs(from[1])];
        const swept = drawn * (i === 0 ? -0.7 : i === 1 ? 0.9 : i === 2 ? -0.5 : -0.9);
        const [ax, ay] = [dx * Math.cos(swept) + dy * Math.sin(swept), dy * Math.cos(swept) - dx * Math.sin(swept)];
        const way = new Vector3(ax, side * ay * Math.cos(angles[i]!), Math.abs(ay) * Math.sin(angles[i]!)).transformDirection(body);
        spread.push(on(spread[i]!, WING_LONG[i]!, way.x, way.y, way.z));
      });
      // On its hands, with its long fingers folded up and back.
      const phase = steps + (side > 0 ? 0 : 0.5);
      const swing = walks * 0.42 * Math.sin(2 * Math.PI * phase);
      const up = walks * 0.22 * Math.max(0, Math.cos(2 * Math.PI * phase));
      const hand = new Vector3(shoulder.x + 0.28 + swing, side * 0.62, 0.05 + up);
      const wrist = hand.clone().add(new Vector3(-0.14, side * 0.03, 1).normalize().multiplyScalar(WING_LONG[2]!));
      const [upper, lower] = [WING_LONG[0]!, WING_LONG[1]!];
      const way = wrist.clone().sub(shoulder);
      const long = Math.min(0.998 * (upper + lower), way.length());
      way.normalize();
      const along = (upper * upper - lower * lower + long * long) / (2 * long);
      const aside = new Vector3(-0.85, side * 0.5, 0.15);
      aside.addScaledVector(way, -aside.dot(way)).normalize();
      const elbow = shoulder.clone().addScaledVector(way, along).addScaledVector(aside, Math.sqrt(Math.max(0, upper * upper - along * along)));
      const stood = [shoulder, elbow, shoulder.clone().addScaledVector(way, long)];
      stood.push(on(stood[2]!, WING_LONG[2]!, hand.x - stood[2]!.x, hand.y - stood[2]!.y, hand.z - stood[2]!.z));
      stood.push(on(stood[3]!, WING_LONG[3]!, -0.42, side * 0.16, 0.95));
      stood.push(on(stood[4]!, WING_LONG[4]!, -0.55, side * 0.06, 0.85));
      stood.push(on(stood[5]!, WING_LONG[5]!, -0.7, side * -0.02, 0.7));
      stood.push(on(stood[6]!, WING_LONG[6]!, -0.75, side * -0.05, 0.6));
      const line = [shoulder];
      for (let i = 1; i < spread.length; i++) {
        // The hand folds in first, and then the fingers.
        const share = smooth(folded, 0, 1);
        const a = spread[i]!.clone().sub(spread[i - 1]!);
        const b = stood[i]!.clone().sub(stood[i - 1]!);
        a.lerp(b, share);
        if (a.lengthSq() < 1e-6) a.copy(b);
        line.push(on(line[i - 1]!, WING_LONG[i - 1]!, a.x, a.y, a.z));
      }
      rig.reach(wing, line);

      const leg = FLYER_LEGS[w]!;
      const hip = place(...(leg.joints[0] as [number, number, number]));
      // Behind it while it flies, and below it while it stands.
      const trail = leg.joints.map((joint) => place(...(joint as [number, number, number])));
      const late = steps + (side > 0 ? 0.72 : 0.22);
      const reach = walks * 0.4 * Math.sin(2 * Math.PI * late);
      const sole = new Vector3(hip.x - 0.12 + reach, side * 0.24, 0.03 + walks * 0.18 * Math.max(0, Math.cos(2 * Math.PI * late)));
      const ankle = sole.clone().add(new Vector3(-0.14, 0, 0.14));
      const go = ankle.clone().sub(hip);
      const far = Math.min(0.998 * (LEG_LONG[0]! + LEG_LONG[1]!), go.length());
      go.normalize();
      const share = (LEG_LONG[0]! ** 2 - LEG_LONG[1]! ** 2 + far * far) / (2 * far);
      const knees = new Vector3(1, side * 0.3, 0);
      knees.addScaledVector(go, -knees.dot(go)).normalize();
      const knee = hip.clone().addScaledVector(go, share).addScaledVector(knees, Math.sqrt(Math.max(0, LEG_LONG[0]! ** 2 - share * share)));
      const down = [hip, knee, hip.clone().addScaledVector(go, far)];
      down.push(on(down[2]!, LEG_LONG[2]!, 0.7, 0, -0.7));
      down.push(on(down[3]!, LEG_LONG[3]!, 1, 0, -0.05));
      const legs = [hip];
      for (let i = 1; i < down.length; i++) {
        const a = trail[i]!.clone().sub(trail[i - 1]!).lerp(down[i]!.clone().sub(down[i - 1]!), smooth(folded, 0.1, 0.9));
        legs.push(on(legs[i - 1]!, LEG_LONG[i - 1]!, a.x, a.y, a.z + 1e-4));
      }
      rig.reach(leg, legs);
      this.skins[w]!.stretch(line, hip, legs[2]!, mix(0.045 + 0.075 * strong * Math.sin(round - 0.9), 0.02, folded), folded);
    });

    // While it flies its long neck is held straight, and it is raised like that of a giraffe while it stands.
    const raise = lift + 0.62 * folded;
    for (let i = 0; i < 4; i++) rig.turn(`neck${i}`, (-raise * [0.62, 0.3, 0.12, -0.05][i]!) + 0.1 * climb + 0.02 * strong * Math.sin(round - 0.6 - 0.3 * i) + 0.008 * Math.sin(0.9 * breeze - 0.5 * i), 0.25 * turn, 0);
    rig.turn('head', nod + 0.86 * raise + climb * 0.6 + 0.56 * folded - 0.03 * strong * Math.sin(round - 1.8), 0.4 * turn, -0.6 * bank);
    rig.turn('jaw', bite);
    const flutter = Math.min(1, Math.max(blink, 1 - Math.abs((breeze * 0.23 + 0.1) % 1 - 0.5) / 0.02));
    for (const lid of this.lids) lid.rotation.set(0, 0.42 * Math.PI * smooth(flutter, 0, 1) - 0.18 * Math.PI, 0);
  }

  dispose(): void {
    this.rig.dispose();
  }
}
const HELD = new Matrix4();
