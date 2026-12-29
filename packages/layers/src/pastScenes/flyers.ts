import { CatmullRomCurve3, DoubleSide, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry } from 'three';
import { inAir, type AirUniforms } from './air';
import { chance } from './chance';
import { Shape } from './plants';

/** A flying reptile with a long tail, after Rhamphorhynchus, about 1.2 m from tip to tip. It flies along x. */
function flyer(): BufferGeometry {
  const shape = new Shape();
  const up = new Vector3(0, 0, 1);
  const colour = (count: number, paint: (i: number) => readonly [number, number, number]) => {
    const from = shape.gives.length - count;
    for (let i = 0; i < count; i++) shape.colours.splice(3 * (from + i), 3, ...paint(i));
  };
  // Body, neck, head and beak in one, and the thin tail with a little sail at its end.
  const spine = [[-0.62, 0.001, 0], [-0.4, 0.006, 0], [-0.16, 0.014, 0], [-0.1, 0.034, 0], [0, 0.046, 0.004], [0.09, 0.036, 0.012], [0.15, 0.024, 0.026], [0.2, 0.03, 0.036], [0.235, 0.024, 0.036], [0.29, 0.011, 0.028], [0.36, 0.002, 0.018]] as const;
  const round = 9;
  spine.forEach(([x, thick, z], i) => {
    for (let k = 0; k <= round; k++) {
      const turn = (2 * Math.PI * k) / round;
      const normal = new Vector3(0, Math.cos(turn), Math.sin(turn));
      shape.corner(new Vector3(x, 0, z).addScaledVector(normal, thick), normal, 0, 0, 1, 0);
      if (i > 0 && k > 0) {
        const last = shape.gives.length - 1;
        const [a, b, c, d] = [last - round - 2, last - round - 1, last - 1, last];
        shape.faces.push(a, d, b, a, c, d);
      }
    }
    // Dark above, pale below, and a reddish beak.
    colour(round + 1, (k) => {
      const high = Math.sin((2 * Math.PI * k) / round);
      return x > 0.27 ? [0.36, 0.14, 0.06] : high > 0.1 ? [0.075, 0.06, 0.05] : [0.4, 0.34, 0.27];
    });
  });
  const sail = [[-0.52, 0], [-0.6, 0.05], [-0.68, 0], [-0.6, -0.05]].map(([x, z]) => shape.corner(new Vector3(x, 0, z), new Vector3(0, 1, 0), 0, 0, 1, 0));
  colour(4, () => [0.3, 0.1, 0.05]);
  shape.faces.push(sail[0]!, sail[1]!, sail[2]!, sail[0]!, sail[2]!, sail[3]!);

  // Skin between an endlessly long finger and the flank. `gives` is how far out along the wing a place is, for its beat.
  const [out, deep] = [12, 4];
  for (const side of [1, -1]) {
    const first = shape.gives.length;
    for (let i = 0; i <= out; i++) {
      const t = i / out;
      const front = 0.075 + 0.075 * Math.sin(Math.min(1, t / 0.42) * Math.PI * 0.5) - 0.34 * Math.max(0, t - 0.42) ** 1.5;
      const back = -0.105 + 0.075 * Math.sin(Math.PI * Math.min(1, t * 1.05)) - 0.05 * t;
      const chord = Math.max(0.004, (front - back) * (1 - t ** 5));
      for (let j = 0; j <= deep; j++) {
        const s = j / deep;
        const place = new Vector3(front - chord * s, side * (0.02 + 0.6 * t), 0.02 + 0.03 * Math.sin(Math.PI * s) * (1 - t) * Math.sin(Math.PI * Math.min(1, 1.6 * t)));
        shape.corner(place, up, t, s, 1, side * t);
        if (i > 0 && j > 0) {
          const at = first + i * (deep + 1) + j;
          shape.faces.push(at - deep - 2, at - deep - 1, at, at - deep - 2, at, at - 1);
        }
      }
    }
    colour((out + 1) * (deep + 1), (n) => (n % (deep + 1) === 0 ? [0.07, 0.052, 0.045] : [0.19, 0.115, 0.075]));
  }
  return shape.geometry();
}

export interface Flight {
  /** Where it passes at the beginning, in between and at the end. */
  way: readonly (readonly [number, number, number])[];
  /** When it sets out and when it arrives, as shares of the step. */
  from: number;
  to: number;
}

/** Small flyers that go by. Where they are follows from the history, and how they beat their wings from the breeze. */
export class Flyers {
  readonly group = new Group();
  private readonly all: { mesh: Mesh; beat: { value: number }; curve: CatmullRomCurve3; flight: Flight; own: number; aside: Vector3 }[] = [];

  constructor(flights: readonly (Flight & { count: number; spread: number })[], air: AirUniforms) {
    const shape = flyer();
    const random = chance(31);
    for (const { count, spread, ...flight } of flights) {
      for (let i = 0; i < count; i++) {
        const beat = { value: 0 };
        const look = inAir(new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.7 }), air, {
          uniforms: { beat },
          vertexTop: 'attribute float gives; uniform float beat;',
          // The tip follows the shoulder, and the wing twists.
          bend: /* glsl */ `
            float far = abs(gives);
            float angle = 0.62 * sin(beat - 1.15 * far) + 0.12;
            float hand = 0.38 * sin(beat - 1.9) * max(0.0, far - 0.42);
            if (far > 0.0) {
              float along = abs(position.y) - 0.02;
              transformed.y = sign(gives) * (0.02 + along * cos(angle + hand));
              transformed.z += along * sin(angle + hand);
              transformed.x += 0.05 * far * cos(beat);
            } else transformed.z -= 0.022 * sin(beat);`,
          through: 0.3,
        });
        const mesh = new Mesh(shape, look);
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        mesh.scale.setScalar(0.85 + 0.35 * random());
        this.group.add(mesh);
        this.all.push({ mesh, beat, flight, own: random(), aside: new Vector3(random() - 0.5, random() - 0.5, 0.6 * (random() - 0.5)).multiplyScalar(2 * spread), curve: new CatmullRomCurve3(flight.way.map((at) => new Vector3(...at)), false, 'centripetal') });
      }
    }
  }

  update(on: number, breeze: number): void {
    for (const { mesh, beat, curve, flight, own, aside } of this.all) {
      const share = (on - flight.from) / (flight.to - flight.from) - 0.12 * own;
      mesh.visible = share > 0 && share < 1;
      if (!mesh.visible) continue;
      // They glide now and then.
      beat.value = 9.5 * breeze + 6.283 * own;
      curve.getPointAt(share, mesh.position);
      const ahead = curve.getTangentAt(share, AHEAD).normalize();
      const later = curve.getTangentAt(Math.min(1, share + 0.02), LATER).normalize();
      const turning = later.cross(ahead).z;
      mesh.position.add(aside).addScaledVector(UP, 0.3 * Math.sin(0.9 * breeze + 9 * own));
      LEFT.crossVectors(UP, ahead).normalize();
      TOP.crossVectors(ahead, LEFT);
      mesh.matrix.makeBasis(ahead, LEFT, TOP);
      // They lean into a turn.
      mesh.quaternion.setFromRotationMatrix(mesh.matrix).multiply(LEAN.setFromAxisAngle(X, Math.max(-0.9, Math.min(0.9, 9 * turning))));
    }
  }
}
const [AHEAD, LATER, LEFT, TOP, UP, X] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(0, 0, 1), new Vector3(1, 0, 0)];
const LEAN = new Quaternion();
