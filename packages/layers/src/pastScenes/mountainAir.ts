import { Euler, IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry, type IUniform } from 'three';
import { inAir, type AirUniforms } from './air';
import { chance, hills, smooth } from './chance';
import type { MovingGround } from './ground';
import { Puffs, type Puff } from './puffs';
import { FAULTS, lineAt, PEAK } from './rock';

/** Rock that comes down again and again: from where to where, in metres, and how much of it at a moment. */
interface Fall {
  way: Vector3[];
  /** Metres along the way. */
  long: number;
  /** Between which moments. */
  from: number;
  to: number;
  /** Metres wide, how much of it is snow, how many seconds from one to the next, and how fast it goes. */
  wide: number;
  snow: number;
  every: number;
  fast: number;
  own: number;
}

/** What moves in the air above the mountains, and what falls down from them: clouds, dust, rocks, and snow in the wind. */
export class MountainAir {
  readonly meshes: (InstancedMesh | Puffs['mesh'])[];
  private readonly puffs: Puffs;
  private readonly rocks: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  private readonly fair: { x: number; y: number; z: number; parts: Omit<Puff, 'thick' | 'dust'>[]; own: number }[] = [];
  private readonly low: (Omit<Puff, 'dust'> & { own: number })[] = [];
  private readonly falls: Fall[] = [];
  private readonly all: Puff[] = [];
  private readonly ground: MovingGround;

  constructor(ground: MovingGround, air: AirUniforms, uniforms: Record<string, IUniform>, sparing: boolean) {
    this.ground = ground;
    this.puffs = new Puffs(sparing ? 260 : 900, { ...air, ...uniforms });
    const random = chance(58);
    // Heaps of cloud above the land and the sea, flat below.
    for (let i = 0; i < (sparing ? 12 : 30); i++) {
      const [x, y] = [6e3 + 5.4e4 * random() ** 1.2, -3.2e4 + 6.4e4 * random()];
      const wide = 900 + 1500 * random();
      this.fair.push({
        x, y, z: 3700 + 500 * random(), own: random(),
        parts: Array.from({ length: sparing ? 5 : 11 }, (_, k) => {
          const [turn, off] = [6.283 * random(), k === 0 ? 0 : wide * Math.sqrt(random())];
          const size = wide * (0.75 - 0.42 * (off / wide)) * (0.75 + 0.5 * random());
          return { x: off * Math.cos(turn), y: off * Math.sin(turn), z: 0.55 * size, size, flat: 0.8, roll: 0.7 * (random() - 0.5), kind: Math.floor(4 * random()) };
        }),
      });
    }
    // A sea of cloud that fills the valleys once the mountains stand above it.
    for (let tries = 0; tries < 9000 && this.low.length < (sparing ? 110 : 430); tries++) {
      const [x, y] = [-1500 + 4.2e4 * random() ** 1.5, -2.6e4 + 3.6e4 * random()];
      const top = 2750 + 750 * hills(x / 5200, y / 5200) - Math.max(0, x) * 0.006;
      if (ground.highAt(Math.max(0, x) / 1000, y / 1000, 2) > top - 350 || hills(x / 6100 + 7, y / 6100) < 0.34) continue;
      const size = 900 + 1500 * random() ** 1.5;
      this.low.push({ x, y, z: top - 0.3 * size, size, flat: 0.55, roll: 0.5 * (random() - 0.5), kind: Math.floor(4 * random()), thick: 0.85, own: random() });
    }

    // Where faults come to the surface, the cut crumbles.
    const { bend } = lineAt(0);
    FAULTS.forEach(({ at, from, to }, i) => {
      for (let k = 0; k < 4; k++) {
        const y = 1000 * (at + bend) + 260 * k + 120 * random();
        const half = (from + to) / 2;
        const top = ground.highAt(0, y / 1000, half) - 60 * k;
        const drop = 1500 + 900 * random();
        this.add([new Vector3(-150, y, top), new Vector3(-240, y - 90, top - 0.35 * drop), new Vector3(-330, y - 160, top - drop)], { from: from + 0.05 + 0.03 * k, to: to - 0.02, wide: 60 + 60 * random(), snow: 0, every: 7 + 5 * random(), fast: 95, own: random() + i });
      }
    });
    // Slopes that slide, and avalanches. Each goes down the steepest way from where it breaks loose.
    const starts = [[3.4, 0.9, 1.05, 1.6], [2.2, -2.2, 1.1, 1.75], [4.6, -3.4, 1.15, 1.8], [1.2, 0.2, 1.2, 1.7], [6.8, -2.6, 1.25, 1.85], [3, 3.6, 1.2, 1.8], [1.6, -5.5, 1.3, 1.95]] as const;
    for (const [x, y, from, to] of starts) this.add(this.down(x, y, (from + to) / 2, 2600), { from, to, wide: 130, snow: 0, every: 13 + 6 * random(), fast: 70, own: random() });
    for (const [east, north] of [[-0.35, -0.35], [-0.9, 0.05], [0.8, -2.9], [-1.4, -3.3], [0.1, 0.4]] as const) {
      this.add(this.down(PEAK[0] + east, PEAK[1] + north, 2, 2300), { from: 1.62, to: 2.2, wide: 110, snow: 1, every: 17 + 9 * random(), fast: 62, own: random() });
    }

    const rock = new IcosahedronGeometry(1, 2);
    const { position } = rock.attributes;
    for (let i = 0; i < position!.count; i++) {
      const at = new Vector3().fromBufferAttribute(position!, i);
      at.multiplyScalar(0.62 + 0.75 * hills(1.7 * at.x + 5 + at.z, 1.7 * at.y + 9 - 0.7 * at.z));
      position!.setXYZ(i, at.x * 1.15, at.y * 0.8, at.z);
    }
    rock.computeVertexNormals();
    this.rocks = new InstancedMesh(rock, inAir(new MeshStandardMaterial({ color: '#6b625a', roughness: 1, flatShading: true }), air), sparing ? 90 : 260);
    this.rocks.frustumCulled = false;
    this.meshes = [this.rocks, this.puffs.mesh];
  }

  private add(way: Vector3[], fall: Omit<Fall, 'way' | 'long'>): void {
    const long = way.slice(1).reduce((sum, at, i) => sum + at.distanceTo(way[i]!), 0);
    if (long > 100) this.falls.push({ way, long, ...fall });
  }

  /** The way down from a place, in kilometres, as far as it goes. */
  private down(x: number, y: number, moment: number, most: number): Vector3[] {
    const way: Vector3[] = [];
    const step = 0.09;
    for (let long = 0; long < most; long += 1000 * step) {
      const high = this.ground.highAt(x, y, moment);
      way.push(new Vector3(1000 * x, 1000 * y, high));
      const [dx, dy] = [this.ground.highAt(x + 0.05, y, moment) - this.ground.highAt(x - 0.05, y, moment), this.ground.highAt(x, y + 0.05, moment) - this.ground.highAt(x, y - 0.05, moment)];
      const steep = Math.hypot(dx, dy);
      if (steep < 12) break;
      x = Math.max(0.02, x - (step * dx) / steep);
      y -= (step * dy) / steep;
    }
    return way;
  }

  update(moment: number, breeze: number, eye: Vector3): void {
    const { all, fair, low, puffs } = this;
    all.length = 0;
    const early = 1 - smooth(moment, 1.05, 1.4);
    if (early > 0) {
      for (const { x, y, z, parts, own } of fair) {
        // They drift along, swell and shrink.
        const at = 6e3 + ((x - 6e3 + 14 * breeze) % 5.4e4);
        const there = early * smooth(at, 6e3, 1e4) * smooth(6e4 - at, 0, 5e3) * (0.75 + 0.25 * Math.sin(0.05 * breeze + 6.283 * own));
        for (const part of parts) all.push({ ...part, x: at + part.x, y: y + part.y, z: z + part.z, thick: 0.9 * there, dust: 0 });
      }
    }
    const late = smooth(moment, 1.35, 1.9);
    if (late > 0) {
      for (const { own, thick, ...puff } of low) {
        const sway = 0.03 * breeze + 6.283 * own;
        all.push({ ...puff, x: puff.x + 90 * Math.sin(sway), z: puff.z - 700 * (1 - late) + 35 * Math.sin(1.7 * sway), thick: thick * smooth(late, 0.7 * own, 0.7 * own + 0.3), dust: 0 });
      }
      this.banner(moment, breeze);
    }
    this.fall(moment, breeze);
    puffs.show(all, eye);
  }

  /** Wind from the west tears snow off the highest ridge. */
  private banner(moment: number, breeze: number): void {
    const strong = smooth(moment, 1.72, 1.95);
    if (strong === 0) return;
    const [x, y] = [1000 * PEAK[0], 1000 * PEAK[1]];
    const top = this.ground.highAt(PEAK[0], PEAK[1], moment);
    const many = 34;
    for (let i = 0; i < many; i++) {
      const own = hills(3.7 * i, 0.5);
      const gone = (i / many + breeze / 46) % 1;
      const far = 2300 * gone;
      this.all.push({
        x: x + far + 40, y: y + 0.34 * far + 130 * (own - 0.5) * (0.4 + gone) * 2, z: top - 20 + 150 * gone * (1.6 - gone) + 60 * Math.sin(9 * gone + 6 * own) * gone,
        size: 90 + 420 * gone, flat: 0.42, roll: 0.25 + 0.3 * (own - 0.5), kind: i % 4,
        thick: 0.5 * strong * smooth(gone, 0, 0.05) * (1 - gone) ** 1.3, dust: 0,
      });
    }
  }

  private fall(moment: number, breeze: number): void {
    const { falls, rocks, all } = this;
    let shown = 0;
    const most = rocks.instanceMatrix.count;
    for (const { way, long, from, to, wide, snow, every, fast, own } of falls) {
      const strong = smooth(moment, from, from + 0.08) * (1 - smooth(moment, to - 0.08, to));
      if (strong === 0) continue;
      // The front gathers speed, and what it has stirred up hangs in the air for longer.
      const last = long / fast;
      const since = (breeze + own * every * 7) % Math.max(every, last + 5);
      const front = Math.min(1, (since / last) ** 1.25);
      const at = (share: number) => {
        const place = Math.min(way.length - 1.001, share * (way.length - 1));
        return AT.lerpVectors(way[Math.floor(place)]!, way[Math.floor(place) + 1]!, place - Math.floor(place));
      };
      const clouds = 13;
      for (let i = 0; i < clouds; i++) {
        const share = (i + 0.5) / clouds;
        const age = since - last * share ** 0.8;
        if (age < 0) continue;
        const { x, y, z } = at(share);
        const size = wide * (0.5 + 0.9 * share) * (0.7 + 0.42 * Math.sqrt(age)) * (snow ? 1.35 : 1);
        const wild = hills(i * 2.7, own * 9) - 0.5;
        all.push({ x: x - 0.25 * size, y: y + wild * wide, z: z + 0.45 * size, size, flat: 0.85, roll: 6 * wild + 0.08 * age, kind: (i + Math.floor(own * 9)) % 4, thick: strong * (snow ? 0.85 : 0.62) * smooth(age, 0, 0.7) * (1 - smooth(age, 2.5, 8.5)) * (1 - 0.35 * share), dust: 1 - snow });
      }
      if (snow || front >= 1) continue;
      for (let i = 0; i < 14 && shown < most; i++, shown++) {
        const [a, b, c] = [hills(i * 3.1, own * 5 + 0.5), hills(i * 5.3 + 9, own * 3), hills(i * 7.7, own * 11 + 3)];
        const share = Math.min(1, Math.max(0, front * (0.62 + 0.38 * b) - 0.03 * a));
        const { x, y, z } = at(share);
        // Each leaps from ledge to ledge.
        const leap = Math.abs(Math.sin(share * long * (0.008 + 0.006 * c) + 6 * a));
        const size = (4 + 17 * c ** 3) * strong * smooth(1 - front, 0, 0.1);
        PLACE.set(x - 12 - 26 * leap, y + (a - 0.5) * wide * 1.6, z + 5 + 34 * leap * b);
        SPIN.setFromEuler(TURNS.set(3 * since * a + i, 4 * since * b, 5 * since * c));
        rocks.setMatrixAt(shown, MATRIX.compose(PLACE, SPIN, SIZE.setScalar(size)));
      }
    }
    rocks.count = shown;
    rocks.visible = shown > 0;
    rocks.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.puffs.dispose();
    this.rocks.dispose();
  }
}

const [AT, PLACE, SIZE] = [new Vector3(), new Vector3(), new Vector3()];
const [MATRIX, SPIN, TURNS] = [new Matrix4(), new Quaternion(), new Euler()];

