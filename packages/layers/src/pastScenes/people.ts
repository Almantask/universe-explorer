import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3, type Object3D, type SkinnedMesh } from 'three';
import { inAir, UNEVEN, type AirUniforms } from './air';
import { bonesOf } from './body';
import { smooth } from './chance';
import { BUILDS, HANDS, heldIn, limbsOf, onHead, PEOPLE, PERSON_EYE, type Who } from './person';
import { Rig, UPWARDS } from './rig';

/** Where an arm or a leg ends, along the axes of the person: where its wrist or ankle is, how the hand or foot is turned, and to which side the elbow or the knee points. */
export interface Hold {
  at: readonly [number, number, number];
  turn: Quaternion;
  side: readonly [number, number, number];
}
export interface Pose {
  /** How high the hips are, how far they lean back, and how much the back bends ahead, to its left, and turns to its left. */
  hips: number;
  lean: number;
  bend: number;
  sway: number;
  twist: number;
  /** The head: how far it nods, turns to its left and tilts. */
  nod: number;
  turn: number;
  tilt: number;
  arms: readonly [left: Hold, right: Hold];
  legs: readonly [left: Hold, right: Hold];
  /** Where the eyes look beside where the head does, to its left and up, and from 0 to 1 how far they are closed. */
  look: readonly [number, number];
  closed: number;
}

/** A foot that stands flat, turned outwards by so much, or with its toes pointing down. */
export const footTurn = (out: number, down = 0): Quaternion => new Quaternion().setFromAxisAngle(UPWARDS, out).multiply(new Quaternion().setFromAxisAngle(ACROSS, down));
const ACROSS = new Vector3(0, 1, 0);

/** Turns a hand so that its fingers point one way and its palm another. */
export function handTurn(side: 1 | -1, along: readonly [number, number, number], palm: readonly [number, number, number]): Quaternion {
  const axes = (a: Vector3, p: Vector3) => {
    const x = a.normalize();
    const y = p.addScaledVector(x, -p.dot(x)).normalize();
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)));
  };
  const flipped = ([x, y, z]: readonly [number, number, number]) => new Vector3(x, side * y, z);
  return axes(new Vector3(...along), new Vector3(...palm)).multiply(axes(flipped(HANDS.along), flipped(HANDS.palm)).invert());
}

export interface Looks {
  who: Who;
  skin: readonly [number, number, number];
  hair: readonly [number, number, number];
  hide: readonly [number, number, number];
  /** How tall it is, compared with a grown-up of 1.65 metres, and how much larger its head is for its size. */
  size: number;
  head: number;
}


/** Skin with pores that shines a little, and lets some of the light in: red comes out again beside where it went in. */
function skinLook(air: AirUniforms, tone: readonly [number, number, number]): MeshStandardMaterial {
  return inAir(new MeshPhysicalMaterial({ vertexColors: true, color: new Color(...tone), roughness: 0.6, specularIntensity: 0.75 }), air, {
    vertexTop: 'varying vec3 vRest;',
    bend: 'vRest = position;',
    fragmentTop: `varying vec3 vRest;${UNEVEN}`,
    colour: /* glsl */ `
      float close = exp(-length(vStage - eye) / 1.6);
      vec4 broad = grainAt(vRest * 0.9);
      vec4 pores = grainAt(vRest * 9.0) * close;
      vec4 fine = grainAt(vRest * 31.0) * close;
      diffuseColor.rgb *= 1.0 + 0.2 * broad.x + 0.14 * pores.x + 0.14 * fine.x;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.1, 0.96, 0.92), clamp(0.5 + broad.x, 0.0, 1.0));`,
    rough: 'roughnessFactor = clamp(roughnessFactor + 0.22 * pores.x + 0.1 * broad.x, 0.2, 1.0);',
    normal: 'normal = uneven(normal, pores.yzw * 0.0055 + fine.yzw * 0.01);',
    flesh: true,
  });
}
/** Hair in tight curls: dark, and a little lighter where it ends. */
function hairLook(air: AirUniforms, colour: readonly [number, number, number]): MeshStandardMaterial {
  return inAir(new MeshStandardMaterial({ color: new Color(...colour), roughness: 0.8 }), air, {
    vertexTop: 'varying vec3 vRest;',
    bend: 'vRest = position;',
    fragmentTop: `varying vec3 vRest;${UNEVEN}`,
    colour: /* glsl */ `
      vec4 curls = grainAt(vRest * 5.5);
      vec4 coils = grainAt(vRest * 21.0);
      float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0);
      diffuseColor.rgb *= clamp(0.8 + 0.6 * curls.x + 0.7 * coils.x, 0.3, 1.7) * (1.0 + 0.7 * rim);`,
    normal: 'normal = uneven(normal, curls.yzw * 0.03 + coils.yzw * 0.045 * exp(-length(vStage - eye) / 3.0));',
  });
}
/** Hide, scraped soft on one side, with fur left at its edges. */
function hideLook(air: AirUniforms, colour: readonly [number, number, number]): MeshStandardMaterial {
  return inAir(new MeshStandardMaterial({ vertexColors: true, color: new Color(...colour), roughness: 0.95 }), air, {
    vertexTop: 'varying vec3 vRest;',
    bend: 'vRest = position;',
    fragmentTop: `varying vec3 vRest;${UNEVEN}`,
    colour: /* glsl */ `
      vec4 broad = grainAt(vRest * 0.55);
      vec4 creases = grainAt(vRest * vec3(1.7, 1.7, 0.9));
      vec4 fibres = grainAt(vRest * vec3(12.0, 12.0, 2.6));
      vec4 nap = grainAt(vRest * 24.0);
      diffuseColor.rgb *= clamp(1.0 + 0.3 * broad.x + 0.4 * creases.x + 0.4 * fibres.x + 0.3 * nap.x, 0.25, 1.9);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.55, 0.5), 0.35 * smoothstep(0.0, 0.8, broad.x));`,
    normal: 'normal = uneven(normal, creases.yzw * 0.022 + fibres.yzw * 0.012 + nap.yzw * 0.012);',
  });
}
/** An eye, looking along x: white, a dark brown iris, and a wet shine. */
export function personEye(air: AirUniforms, fire: { value: Vector3 }): MeshStandardMaterial {
  return inAir(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.05 }), air, {
    vertexTop: 'varying vec3 vEye;',
    bend: 'vEye = position; transformed.x += 0.0011 * smoothstep(0.0065, 0.0, length(position.yz)) * step(0.0, position.x);',
    uniforms: { fire },
    fragmentTop: 'varying vec3 vEye; uniform vec3 fire;',
    colour: /* glsl */ `
      vec3 ball = normalize(vEye);
      float off = ball.x > 0.0 ? length(ball.yz) : 2.0;
      float rays = grainAt(vec3(atan(ball.z, ball.y) * 1.9, off * 2.0, 0.3)).x + 0.7 * grainAt(vec3(atan(ball.z, ball.y) * 6.0, off * 1.0, 4.3)).x;
      vec3 iris = mix(vec3(0.05, 0.021, 0.008), vec3(0.014, 0.007, 0.004), smoothstep(0.34, 0.54, off) - 0.7 * rays);
      vec3 white = vec3(0.78, 0.71, 0.64) * (1.0 - 0.4 * smoothstep(0.6, 1.0, abs(ball.y)));
      diffuseColor.rgb = mix(mix(vec3(0.002), iris, smoothstep(0.2, 0.24, off)), white, smoothstep(0.47, 0.54, off));
      // The fire shows in it, as in a small round mirror.
      vec3 back = reflect(normalize(vStage - eye), normalize(mat3(toStage) * normalize(vNormal)));
      vec3 gap = fire - vStage;
      float along = dot(gap, back);
      vec3 miss = back * along - gap;
      float high = clamp(miss.z / 0.8, 0.0, 1.0);
      float lick = 0.03 * sin(13.0 * miss.z - 7.0 * breeze) * high;
      float flame = smoothstep(0.2, 0.05, length(vec2(length(miss.xy + lick) * (1.0 + 1.4 * high), miss.z - 0.8 * high))) * step(0.0, along) * smoothstep(0.02, -0.06, sunWay.z);
      totalEmissiveRadiance += vec3(1.0, 0.5, 0.16) * 1.5 * flame;`,
  });
}

/**
 * A lid that lies on the ball of an eye, with a dark edge of lashes. The gap between the two has the shape of an almond. `above` is 1
 * for the upper one. It can be closed, and moved up and down.
 */
function lidShape(size: number, above: number, side: number): BufferGeometry {
  const [across, up] = [30, 12];
  const REACH = 1.24;
  const shape = new BufferGeometry();
  const [open, closed, moved, colours, faces] = [[], [], [], [], []] as number[][];
  const edge = (turn: number, shut: number, by: number): number => {
    const t = turn / REACH;
    // Its corners: the inner one a little lower.
    const corner = 0.05 * t * side - 0.035;
    const wide = Math.max(0, 1 - Math.abs(t) ** 2.3);
    const lies = above > 0 ? 0.36 + 0.09 * -t * side : -0.44;
    return corner + (lies * (1 - shut) - 0.27 * shut + 0.5 * by) * wide;
  };
  for (let j = 0; j <= up; j++) {
    for (let i = 0; i <= across; i++) {
      const turn = REACH * 1.12 * ((2 * i) / across - 1);
      const t = Math.max(0, j - 2) / (up - 2);
      const place = (shut: number, by: number, into: number[]) => {
        const from = edge(Math.max(-REACH, Math.min(REACH, turn)), shut, by);
        const lift = from + above * (1.5 - above * from) * t;
        // The first rows are its edge, which is about a millimetre thick.
        const far = size * (j === 0 ? 0.99 : j === 1 ? 1.075 : 1.105 + 0.02 * Math.sin(Math.PI * Math.min(1, 2.2 * t)));
        into.push(far * Math.cos(lift) * Math.cos(turn), far * Math.cos(lift) * Math.sin(turn), far * Math.sin(lift));
      };
      place(0, 0, open!);
      place(1, 0, closed!);
      place(0, 1, moved!);
      const dark = j === 0 ? 0.5 : j === 1 ? (above > 0 ? 0.16 : 0.5) : 0.8 + 0.1 * t;
      colours!.push(dark, dark * 0.92, dark * 0.9);
      if (i < across && j < up) {
        const k = j * (across + 1) + i;
        const [a, b, c, d] = [k, k + 1, k + across + 1, k + across + 2];
        if (above > 0) faces!.push(a, b, d, a, d, c);
        else faces!.push(a, d, b, a, c, d);
      }
    }
  }
  shape.setAttribute('position', new Float32BufferAttribute(open!, 3));
  shape.setAttribute('color', new Float32BufferAttribute(colours!, 3));
  shape.setIndex(faces!);
  shape.computeVertexNormals();
  shape.morphAttributes.position = [closed!, moved!].map((places) => new Float32BufferAttribute(places.map((value, i) => value - open![i]!), 3));
  shape.morphTargetsRelative = true;
  return shape;
}

/** One of them, with a skeleton, that can sit, stand and use both hands. */
export class Person {
  readonly rig: Rig;
  readonly looks: Looks;
  private readonly limbs;
  private readonly parts: SkinnedMesh[];
  private readonly eyes: { ball: Mesh; lids: Mesh[] }[] = [];

  /** `shapes` are the pieces of its body, with its hair and its hides as the last two. */
  constructor(shapes: readonly BufferGeometry[], looks: Looks, air: AirUniforms, fire = { value: new Vector3(0, 0, -1e4) }) {
    this.looks = looks;
    this.rig = new Rig(bonesOf(PEOPLE[looks.who]));
    this.limbs = limbsOf(BUILDS[looks.who]);
    const skin = skinLook(air, looks.skin);
    const [hair, hide] = [hairLook(air, looks.hair), hideLook(air, looks.hide)];
    this.parts = shapes.map((shape, i) => this.rig.wear(shape, i === shapes.length - 1 ? hide : i === shapes.length - 2 ? hair : skin, 1.6));
    this.rig.bones.get('head')!.scale.setScalar(looks.head);
    this.rig.group.scale.setScalar(looks.size);
    const eye = personEye(air, fire);
    const { at: [f, s, u], size } = PERSON_EYE;
    for (const side of [1, -1]) {
      const ball = new Mesh(new SphereGeometry(size, 36, 24).rotateZ(Math.PI / 2), eye);
      this.rig.fix('head', ball, onHead(f, side * s, u));
      const lids = [1, -1].map((above) => {
        const lid = new Mesh(lidShape(size, above, side), skin);
        lid.morphTargetInfluences = [0, 0];
        this.rig.fix('head', lid, onHead(f, side * s, u));
        return lid;
      });
      this.eyes.push({ ball, lids });
    }
  }

  /**
   * Puts something into a hand: so far `along` the fingers, to the `thumb` and out of the `palm`. Its z points to the thumb, as with a
   * spear in a fist, and its x along the fingers.
   */
  hold(side: 1 | -1, thing: Object3D, [along, thumb, palm]: readonly [number, number, number]): void {
    const [x, z] = [HANDS.along, HANDS.thumb].map(([a, b, c]) => new Vector3(a, side * b, c)) as [Vector3, Vector3];
    thing.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z));
    this.rig.fix(side > 0 ? 'leftArmHand' : 'rightArmHand', thing, heldIn(side, along, thumb, palm));
  }

  /** Turns something that it holds so that it points to a place on the stage, for a stick that lies loosely in the hand. */
  aim(thing: Object3D, at: Vector3): void {
    const { group } = this.rig;
    group.updateMatrixWorld(true);
    TURNED.copy(group.matrixWorld).invert().multiply(thing.parent!.matrixWorld);
    // Everything in the axes of the person first.
    AIM.copy(at).sub(group.position).applyAxisAngle(UPWARDS, -group.rotation.z).divideScalar(this.looks.size);
    AIM.sub(FROM.copy(thing.position).applyMatrix4(TURNED)).normalize();
    HAND.setFromRotationMatrix(TURNED).invert();
    thing.quaternion.copy(HAND).multiply(new Quaternion().setFromUnitVectors(UPWARDS, AIM));
  }

  /** `breeze` is for what goes on by itself: breath, and a blink now and then. */
  pose(place: Vector3, heading: number, { hips, lean, bend, sway, twist, nod, turn, tilt, arms, legs, look, closed }: Pose, breeze: number, own = 0): void {
    const { rig, limbs } = this;
    rig.group.position.copy(place);
    rig.group.rotation.set(0, 0, heading);
    const breath = 0.012 * Math.sin(1.5 * breeze + 2 * own);
    rig.shift('pelvis', 0, 0, hips - rig.rest.get('pelvis')!.z);
    rig.turn('pelvis', -lean, 0, 0);
    rig.turn('belly', 0.5 * bend, 0.35 * twist, 0.5 * sway);
    rig.turn('chest', 0.5 * bend - breath, 0.65 * twist, 0.5 * sway);
    rig.turn('neck', 0.4 * nod + 0.5 * breath, 0.4 * turn, 0.4 * tilt);
    rig.turn('head', 0.6 * nod + 0.5 * breath, 0.6 * turn, 0.6 * tilt);
    // Whoever sits takes up less room, and then fewer of the fire's shadows need them.
    for (const { boundingSphere } of this.parts) {
      boundingSphere!.center.set(0.12, 0, hips + 0.05);
      boundingSphere!.radius = hips > 0.7 ? 0.98 : 0.78;
    }
    rig.group.updateMatrixWorld(true);
    ([[limbs.leftArm, arms[0]], [limbs.rightArm, arms[1]], [limbs.leftLeg, legs[0]], [limbs.rightLeg, legs[1]]] as const).forEach(([limb, { at, turn: turned, side }]) => rig.bend(limb, AT.set(...at), turned, SIDE.set(...side)));
    const blink = Math.max(closed, smooth(1 - Math.abs(((breeze * 0.21 + 0.37 * own) % 1) - 0.5) / 0.012, 0, 1));
    for (const { ball, lids } of this.eyes) {
      ball.rotation.set(0, -look[1], look[0], 'ZYX');
      // The upper lid does most of it, and goes along when the eye looks up or down.
      lids.forEach((lid, i) => {
        lid.morphTargetInfluences![0] = blink;
        lid.morphTargetInfluences![1] = (i === 0 ? 1 : 0.45) * look[1] * (1 - blink);
      });
    }
  }

  dispose(): void {
    this.rig.dispose();
  }
}
const [AT, SIDE, AIM, FROM] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [TURNED, HAND] = [new Matrix4(), new Quaternion()];
