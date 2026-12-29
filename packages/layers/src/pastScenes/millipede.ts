import { CapsuleGeometry, Color, Group, InstancedMesh, LatheGeometry, MeshStandardMaterial, Object3D, Vector2, Vector3 } from 'three';
import { inAir, type AirUniforms } from './air';

const [PARTS, PITCH, WIDE] = [30, 0.0056, 0.0098];
const LEGS = 2 * 2 * PARTS;
/** One ring: a short, round piece of armour whose back edge stands out over the next. */
const RING = new LatheGeometry([[0, -0.52], [0.4, -0.52], [0.485, -0.47], [0.5, -0.36], [0.47, -0.1], [0.462, 0.2], [0.44, 0.42], [0.36, 0.52], [0, 0.55]].map(([x, y]) => new Vector2(x, y)), 22).rotateZ(-Math.PI / 2);

/** A millipede as long as a finger and a half. Its kin were on land long before anything with a backbone. */
export class Millipede {
  readonly group = new Group();
  private readonly rings: InstancedMesh;
  private readonly legs: InstancedMesh;
  private readonly feelers: InstancedMesh;

  constructor(air: AirUniforms) {
    const shell = inAir(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.34 }), air);
    this.rings = new InstancedMesh(RING, shell, PARTS);
    this.legs = new InstancedMesh(new CapsuleGeometry(0.08, 0.84, 2, 5).translate(0, -0.5, 0).rotateX(Math.PI / 2), inAir(new MeshStandardMaterial({ color: 0xb0641f, roughness: 0.4 }), air), LEGS);
    this.feelers = new InstancedMesh(this.legs.geometry, this.legs.material, 2);
    for (let i = 0; i < PARTS; i++) this.rings.setColorAt(i, new Color(0.03, 0.016, 0.011).multiplyScalar(0.75 + 0.5 * ((i * 0.618) % 1)));
    for (const mesh of [this.rings, this.legs, this.feelers]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  /** `at` tells where it is so many metres along its way, with the way up there. */
  pose(gone: number, at: (along: number, out: { place: Vector3; up: Vector3 }) => void): void {
    for (let i = 0; i < PARTS; i++) {
      const s = gone - i * PITCH;
      at(s, HERE);
      at(s + 0.002, THERE);
      const along = THERE.place.clone().sub(HERE.place).normalize();
      const side = new Vector3().crossVectors(HERE.up, along).normalize();
      const up = new Vector3().crossVectors(along, side);
      const thin = Math.min(1, 0.78 + 0.08 * i, 0.4 + 0.16 * (PARTS - i));
      ONE.matrix.makeBasis(along.clone().multiplyScalar(PITCH * 1.12), side.clone().multiplyScalar(WIDE * thin), up.clone().multiplyScalar(WIDE * 0.92 * thin)).setPosition(HERE.place.clone().addScaledVector(up, 0.0068));
      this.rings.setMatrixAt(i, ONE.matrix);
      for (let k = 0; k < 4; k++) {
        const left = k % 2 ? 1 : -1;
        // Waves run along its legs.
        const wave = 2 * Math.PI * (gone / 0.022 + 0.16 * i + (k > 1 ? 0.08 : 0));
        const lift = Math.max(0, Math.sin(wave));
        const foot = HERE.place.clone().addScaledVector(side, left * (0.0122 + 0.001 * lift)).addScaledVector(along, 0.0028 * Math.cos(wave) + (k > 1 ? PITCH / 2 : 0)).addScaledVector(up, 0.002 * lift);
        const hip = HERE.place.clone().addScaledVector(side, left * 0.0035).addScaledVector(along, k > 1 ? PITCH / 2 : 0).addScaledVector(up, 0.0052);
        leg(foot, hip, 0.0068);
        this.legs.setMatrixAt(4 * i + k, ONE.matrix);
      }
      if (i > 0) continue;
      for (const left of [0, 1]) {
        const turn = (left ? 1 : -1) * 0.6;
        const from = HERE.place.clone().addScaledVector(along, 0.004).addScaledVector(up, 0.008);
        const to = from.clone().addScaledVector(along, 0.008).addScaledVector(side, turn * 0.011).addScaledVector(up, -0.003 + 0.002 * Math.sin(gone * 700 + left * 2));
        leg(to, from, 0.006);
        this.feelers.setMatrixAt(left, ONE.matrix);
      }
    }
    for (const mesh of [this.rings, this.legs, this.feelers]) mesh.instanceMatrix.needsUpdate = true;
  }
}

function leg(foot: Vector3, hip: Vector3, wide: number): void {
  ONE.position.copy(hip);
  ONE.up.set(0.3, 0.2, 1);
  ONE.lookAt(foot);
  ONE.scale.set(wide, wide, hip.distanceTo(foot));
  ONE.updateMatrix();
}
const ONE = new Object3D();
const [HERE, THERE] = [{ place: new Vector3(), up: new Vector3() }, { place: new Vector3(), up: new Vector3() }];
