import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshBasicMaterial,
  Points,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { formatLength, pixelsPerRadian, smoothstep, type CameraPose, type LayeredRenderer } from '@universe/engine';
import { cutAt, opensFrom, type Garden, type Inside } from '../garden';
import { Nucleons } from '../nucleons';
import type { Orbital } from '../orbitals';
import { ELECTRON_LIMIT, PROTON_RADIUS, QUARK_LIMIT, type AtomModel } from '../particles';
import { Quarks } from '../quarks';
import { seededRandom } from './clouds';
import { CloudVolume, MOST_ORBITALS, type Standing } from './cloudVolume';
import { GluonField } from './gluonField';
import { ringOpacity, unitCircle, type ScaleRing } from './rings';

/** Everything here is a picture of something that has no colour and that nobody can see. */
const PROTON = 0xe2574c;
const NEUTRON = 0x7f95b8;
const UP_QUARK = 0xffc34d;
const DOWN_QUARK = 0x4fd6c4;
const PION = 0xf3dcff;
const POSITRON = 0xff9d7a;
/** From the innermost shell to the outermost. */
const SHELLS = [0xffffff, 0x8fc4ff, 0x4d86ff];
const ELECTRON = 0xa8d4ff;
/** The crests and the troughs of an electron wave. */
const CREST = 0xffab5c;
const TROUGH = 0x4fd8ff;
/** Seconds that all of them can be seen alike, and that each of them stands out after that. */
const ALL_ALIKE = 3.2;
const STANDS_OUT = 3;
/** Electron waves swing this many times faster in truth. The seconds that a swing takes are Planck's constant over the energy. */
const WAVES_SLOWER = 1e16;
const PLANCK = 4.1357e-15;
/** What swings in less than so many seconds is only a blur, and what takes twice as long can be followed. */
const TOO_FAST = 0.3;
/** Pixels across. */
const ELECTRON_DOT = 3;
const PARTICLE_DOT = 30;
/** Protons and neutrons have no edge. They are drawn as far as so many times the radius that was measured. */
const FADES_UNTIL = 1.8;
/** What a proton and a neutron swap is a little smaller than they are. */
const PION_RADIUS = 0.45;
/** Pairs that come and go in empty space: so many at each step of zoom, which is so many times as small as the one before. */
const PAIRS = 7;
const PAIR_STEPS = 5;
const PAIR_STEP = 3;
/** Seconds from one time that a pair forms to the next, and that a dot of an electron is there again. */
const PAIR_LASTS = 1.7;
const LOOK_LASTS = 3.2;
/** Metres. */
const LARGEST_RING = 1e-11;
const SMALLEST_RING = 1e-18;

export interface AtomScene {
  /** A circle at every round distance from the middle of the view. */
  rings: ScaleRing[];
  /** Everything it draws, to make the programs for it in advance. */
  all: Group;
  /** Whether anything in the last view moves by itself. */
  readonly moves: boolean;
  /**
   * Call before drawing. `light` is where the light comes from, in camera axes, and `time` for how many seconds things
   * have been moving. Returns whether nothing outside the atom can be seen.
   */
  update(pose: CameraPose, light: Vector3, time: number): boolean;
  /** Prepares what `all` cannot, because it is drawn before the view. */
  prepare(): Promise<unknown>;
  /** Colours the ball that the atom is from the outside. */
  paint(color: Color): void;
}

/** From 0 at one distance to 1 at another, evenly in steps of zoom. */
const between = (metres: number, from: number, to: number) => smoothstep(Math.log(metres / from) / Math.log(to / from));

/** Draws what is inside the atom that the camera is at. */
export function buildAtomScene(garden: Garden, renderer: LayeredRenderer): AtomScene {
  // What belongs to the atom, its nucleus, and the quark or electron at the end, each in units of its own.
  const [atom, nucleus, end] = [new Group(), new Group(), new Group()];
  const veil = new Mesh(new SphereGeometry(1, 24, 12), new MeshBasicMaterial({ color: 0x02040a, side: BackSide, transparent: true, depthTest: false, depthWrite: false }));
  veil.renderOrder = -2;
  const shell = balls(1);
  shell.renderOrder = -1;
  const waves = { value: Array.from({ length: MOST_ORBITALS }, () => new Vector2()) };
  const cloud = electronDots(waves);
  const volume = new CloudVolume({ shells: SHELLS, crest: CREST, trough: TROUGH });
  volume.mesh.renderOrder = -1;
  const spark = dots(26, 1);
  setDots(spark, [new Vector3()], [0xffd9c2]);
  // The nuclei of the atoms that it shares electrons with.
  const beside = dots(14, 0.55);
  atom.add(veil, volume.mesh, shell, cloud, beside, spark);

  const others = balls(64, true);
  const open = balls(1, true);
  open.renderOrder = 1;
  // Inside a proton, there is only a glow of its colour around.
  const haze = new Mesh(new SphereGeometry(FADES_UNTIL * PROTON_RADIUS, 48, 32), new MeshBasicMaterial({ side: BackSide, transparent: true, depthWrite: false }));
  const quarks = dots(PARTICLE_DOT, 1);
  const field = new GluonField();
  quarks.material.depthTest = false;
  for (const [i, part] of [field.mesh, quarks].entries()) part.renderOrder = 2 + i;
  nucleus.add(others, haze, open, field.mesh, quarks);

  const limit = balls(1);
  const point = dots(PARTICLE_DOT, 1);
  point.renderOrder = 4;
  const pairs = dots(10, 0.8);
  pairs.renderOrder = 3;
  pairs.material.depthTest = false;
  setDots(pairs, Array.from({ length: 2 * PAIRS * PAIR_STEPS }, () => new Vector3()), Array.from({ length: 2 * PAIRS * PAIR_STEPS }, () => 0));
  end.add(limit, pairs, point);

  const circle = unitCircle();
  const rings: ScaleRing[] = [];
  const lines = new Map<ScaleRing, LineLoop>();
  for (let radiusMetres = LARGEST_RING; radiusMetres > 0.5 * SMALLEST_RING; radiusMetres /= 10) {
    const material = new LineBasicMaterial({ color: 0x7fb4d8, transparent: true, depthWrite: false });
    const ring: ScaleRing = { frame: garden.frame, centre: new Vector3(), tilt: new Quaternion(), radiusMetres, label: formatLength(radiusMetres), material, hidden: true };
    const line = new LineLoop(circle, material);
    line.frustumCulled = false;
    rings.push(ring);
    lines.set(ring, line);
  }
  const all = new Group();
  all.add(atom, nucleus, end, ...lines.values());

  let known: AtomModel | null = null;
  let [swarm, opened]: [AtomModel | null, number] = [null, 0];
  let turn = 0;
  let shown: Inside | null = null;
  let moves = false;
  /** How everything in the nucleus moves, and since when. */
  let nucleons: Nucleons | null = null;
  let three: Quarks | null = null;
  let last = 0;
  /** The quark that the way ends at, of those three. It has moved this far from where it is drawn when nothing moves. */
  let held = 0;
  const [moved, shift, eye] = [new Vector3(), new Vector3(), new Vector3()];

  /**
   * Lets everything in the nucleus go on. The view goes along with what it turns around: with the proton from the outside,
   * and with the quark from close by.
   */
  const rush = ({ model, part, centre, now }: Inside, passed: number, from: { nucleus: boolean; proton: boolean }) => {
    if (from.nucleus) nucleons!.advance(passed);
    if (from.proton) three!.advance(passed);
    const first = model.nucleonOf(part) ?? 0;
    const middle = model.nucleons[first]!.at;
    const quark = model.quarks[3 * first + held]!.at;
    moved.copy(three!.at[held]!).add(middle).sub(quark);
    // How far the view has gone over from the middle of the proton to the quark.
    const way = quark.clone().sub(middle);
    const over = part.kind === 'electron' ? 0 : Math.min(1, Math.max(0, centre.clone().multiplyScalar(1000).sub(middle).dot(way) / way.lengthSq()));
    shift.copy(moved).multiplyScalar(-over);
    nucleus.position.copy(shift);
    point.position.copy(moved).multiplyScalar((1 - over) * 1000);
    nucleons!.at.forEach((at, i) => now!.nucleons[i]!.copy(at).add(shift));
    three!.at.forEach((at, i) => now!.quarks[i]!.copy(at).add(middle).add(shift));
  };

  /**
   * Draws the protons and neutrons, those that are farther away first, because one can see through their edges. The one that
   * is looked into is left out once it has opened.
   */
  const drawNucleons = ({ model, part }: Inside, from: Vector3, opened: boolean) => {
    const first = model.nucleonOf(part) ?? 0;
    const { at, changing, pions } = nucleons!;
    const all = at.flatMap((place, i) => {
      if (i === first && opened) return [];
      const [own, other] = model.nucleons[i]!.proton ? [PROTON, NEUTRON] : [NEUTRON, PROTON];
      return [{ at: place, radius: PROTON_RADIUS, color: changing[i]! > 0 ? new Color(own).lerp(new Color(other), changing[i]!) : own, away: 0 }];
    });
    for (const { from: one, to, share } of pions) all.push({ at: at[one]!.clone().lerp(at[to]!, share), radius: PION_RADIUS * Math.sin(Math.PI * Math.min(1, share + 0.1)) ** 0.5, color: PION, away: 0 });
    for (const one of all) one.away = one.at.distanceToSquared(from);
    setBalls(others, all.sort((one, other) => other.away - one.away));
  };

  /**
   * Pairs that form out of nothing and vanish again, around a quark or an electron. They are there at every step of zoom, and
   * the closer one looks the more of them there are. So those of a step come into view only from about as close as they are small.
   */
  const flicker = ({ part }: Inside, metres: number, time: number, opacity: number) => {
    const [spots, tints] = [pairs.geometry.getAttribute('position'), pairs.geometry.getAttribute('tint')];
    const electron = part.kind === 'electron';
    const level = Math.log(metres) / Math.log(PAIR_STEP);
    const lowest = Math.round(level) - Math.floor(PAIR_STEPS / 2);
    for (let n = 0; n < PAIR_STEPS; n++) {
      const step = lowest + n;
      // Always in the same slot, so that a pair stays the same while the view comes closer.
      const slot = ((step % PAIR_STEPS) + PAIR_STEPS) % PAIR_STEPS;
      const seen = smoothstep((1.9 - Math.abs(level - step)) / 0.8) * opacity;
      for (let i = 0; i < PAIRS; i++) {
        const age = time / PAIR_LASTS + i * 0.381966 + step * 0.27;
        const random = seededRandom(977 * i + 131 * (step + 200) + Math.floor(age) * 31);
        const share = age - Math.floor(age);
        const far = PAIR_STEP ** step * 1e18 * (0.25 + 0.75 * random());
        const way = somewhere(random);
        const apart = (electron ? way : somewhere(random)).clone().multiplyScalar(far * 0.32 * Math.sin(Math.PI * share));
        const glow = seen * smoothstep(share / 0.2) * smoothstep((1 - share) / 0.3);
        const colors = electron ? VIRTUAL.electron : i % 2 ? VIRTUAL.up : VIRTUAL.down;
        for (const side of [0, 1]) {
          const at = 2 * (slot * PAIRS + i) + side;
          spots.setXYZ(at, way.x * far + (side - 0.5) * apart.x, way.y * far + (side - 0.5) * apart.y, way.z * far + (side - 0.5) * apart.z);
          // The positron is the one on the inside, because the electron pulls at it.
          const { r, g, b } = colors[side]!;
          tints.setXYZ(at, r * glow, g * glow, b * glow);
        }
      }
    }
    spots.needsUpdate = tints.needsUpdate = true;
  };

  /** Has the waves around the nucleus stand out one after the other, those that can be made out from here, and lets them swing. */
  const swing = ({ model, part }: Inside, metres: number, time: number, passed: number): number | null => {
    const some = model.orbitals.flatMap(({ half }, i) => (half * 1e-12 > 0.07 * metres && half * 1e-12 < 1.6 * metres ? [i] : []));
    if (some.length > 1) turn += passed;
    const at = turn % (ALL_ALIKE + STANDS_OUT * some.length);
    // One that somebody has picked keeps standing out.
    const now = part.kind === 'electron' ? model.electrons[part.index]!.orbital : some.length > 1 && at > ALL_ALIKE ? some[Math.floor((at - ALL_ALIKE) / STANDS_OUT)]! : null;
    waves.value.forEach((wave, i) => {
      const orbital = model.orbitals[i];
      if (!orbital) return;
      wave.x += Math.sign((i === now ? 1 : 0) - wave.x) * Math.min(Math.abs((i === now ? 1 : 0) - wave.x), time === 0 ? 1 : passed / 0.5);
      wave.y = swingOf(orbital, time);
    });
    return now;
  };

  /** Moves everything to the frames of another atom, or of another part of the same. */
  const show = (inside: Inside | null) => {
    if (shown === inside) return;
    const gone = shown ? [shown.around, shown.nucleus, shown.end].filter((frame) => !inside || ![inside.around, inside.nucleus, inside.end].includes(frame)) : [];
    for (const frame of gone) renderer.release(frame);
    shown = inside;
    for (const ring of rings) ring.hidden = !inside;
    if (!inside) return void all.add(atom, nucleus, end, ...lines.values());
    renderer.rootOf(inside.around).add(atom);
    renderer.rootOf(inside.nucleus).add(nucleus);
    renderer.rootOf(inside.end).add(end);

    const { model, thing, part } = inside;
    const radius = thing.crystal.radiusOf(inside.atom) * 1000;
    setBalls(shell, [{ at: new Vector3(), radius, color: thing.crystal.looks[thing.crystal.kinds[inside.atom.index]!]!.color }]);
    veil.scale.setScalar(8 * radius);
    if (known !== model) {
      known = model;
      setElectrons(cloud, model);
      setDots(beside, model.bonds as Vector3[], model.bonds.map(() => 0xffd9c2));
      for (const wave of waves.value) wave.set(0, 0);
      turn = 0;
    }

    const first = model.nucleonOf(part) ?? 0;
    const middle = model.nucleons[first]!.at;
    const trio = model.quarks.slice(3 * first, 3 * first + 3);
    const random = seededRandom(31 + first);
    // The same atom goes on as it was, so that one can go from one part of it to another.
    if (swarm !== model) nucleons = new Nucleons(model.nucleons, first, random);
    else nucleons!.hold(first);
    if (swarm !== model || opened !== first) three = new Quarks(trio.map(({ at }) => at.clone().sub(middle)), random);
    [swarm, opened] = [model, first];
    inside.now = { nucleons: model.nucleons.map(({ at }) => at.clone()), quarks: trio.map(({ at }) => at.clone()) };
    const own = model.nucleons[first]!.proton ? PROTON : NEUTRON;
    setBalls(open, [{ at: middle, radius: PROTON_RADIUS, color: own }]);
    haze.position.copy(middle);
    haze.material.color.set(own).multiplyScalar(0.045);
    held = part.kind === 'quark' ? part.index - 3 * first : 0;
    // The one that the way ends at is drawn there.
    setDots(quarks, trio.map(({ at }) => at), trio.map(({ up }, i) => (part.kind === 'quark' && i === held ? 0 : up ? UP_QUARK : DOWN_QUARK)));

    const electron = part.kind === 'electron';
    const color = electron ? ELECTRON : model.quarks[part.index]!.up ? UP_QUARK : DOWN_QUARK;
    setDots(point, [new Vector3()], [color]);
    setBalls(limit, [{ at: new Vector3(), radius: (electron ? ELECTRON_LIMIT : QUARK_LIMIT) * 1e18, color }]);
    // Each ring lies in the innermost frame that has room for it.
    for (const ring of rings) {
      ring.frame = ring.radiusMetres < inside.end.spec.exitMetres ? inside.end : !electron && ring.radiusMetres < inside.nucleus.spec.exitMetres ? inside.nucleus : inside.around;
      const line = lines.get(ring)!;
      renderer.rootOf(ring.frame).add(line);
      line.scale.setScalar(ring.radiusMetres / ring.frame.metresPerUnit);
    }
  };

  return {
    rings,
    all,
    get moves() {
      return moves;
    },
    prepare: () => Promise.all([volume.prepare(renderer), field.prepare(renderer)]),
    paint({ r, g, b }) {
      const tint = shell.geometry.getAttribute('tint');
      tint.setXYZ(0, r, g, b);
      tint.needsUpdate = true;
    },
    update(pose, light, time) {
      show(garden.inside);
      const { inside } = garden;
      moves = false;
      if (!inside) return false;
      const { around, model, part, thing, centre } = inside;
      const passed = Math.min(0.5, Math.max(0, time - last));
      last = time;
      const camera = renderer.positionIn(around, pose);
      const metres = camera.distanceTo(centre) * 1e-12;
      const opens = opensFrom(thing.crystal.radiusOf(inside.atom), model);
      const perRadian = pixelsPerRadian(renderer.view);
      const ratio = renderer.gl.getPixelRatio();
      const turned = renderer.treeRotation(pose.frame, around).multiply(pose.orientation);
      for (const { material } of [cloud, spark, beside, quarks, pairs, point]) material.uniforms.ratio!.value = ratio;
      for (const { material } of [shell, others, open, limit]) material.uniforms.light!.value.copy(light);

      // The ball gives way to what it stands for.
      const solid = between(metres, opens, 1.5 * opens);
      shell.visible = solid > 0;
      paintBall(shell, { opacity: solid, glass: 0 });
      const dark = 1 - between(metres, 0.95 * opens, 1.4 * opens);
      veil.visible = dark > 0;
      veil.material.opacity = dark;
      const electron = part.kind === 'electron';
      // Close to the nucleus, or to one electron, the others are like stars in the sky.
      const faint = 0.2 + 0.8 * between(metres, 1e-13, 1e-11);
      cloud.material.uniforms.opacity!.value = (1 - between(metres, 1.1 * opens, 1.6 * opens)) * faint * between(metres, electron ? 1e-17 : 3e-15, electron ? 1e-15 : 3e-14);
      cloud.material.uniforms.time!.value = time / LOOK_LASTS;
      cloud.material.uniforms.fleeting!.value = Math.min(1, time);
      beside.material.uniforms.opacity!.value = (1 - between(metres, 0.95 * opens, 1.35 * opens)) * faint;
      const seen = cloud.material.uniforms.opacity!.value > 0.02;
      inside.lit = seen ? swing(inside, metres, time, passed) : null;
      // Close to the nucleus nothing is left of it but a mist.
      // Close to one electron, the mist all around would outshine it.
      const misty = (1 - between(metres, 1.1 * opens, 1.6 * opens)) * between(metres, 1e-12, 6e-12) * (electron ? 0.2 + 0.8 * between(metres, 2e-11, 1.6e-10) : 1);
      volume.mesh.visible = misty > 0.01;
      const standing = waves.value.map(({ x, y }, orbital): Standing => ({ orbital, share: x, swing: y })).filter(({ share }) => share > 0);
      if (volume.mesh.visible) volume.set(renderer, model, camera, turned, misty, standing.sort((one, other) => other.share - one.share).slice(0, 2));
      if (seen) moves = true;
      const fromNucleus = camera.length() * 1e-12;
      const wide = ((model.nucleusRadius * 1e-15) / fromNucleus) * perRadian;
      spark.material.uniforms.opacity!.value = (1 - smoothstep((wide - 3) / 8)) * (1 - between(metres, 0.95 * opens, 1.35 * opens)) * (electron ? between(metres, 1e-14, 1e-12) : 1);

      const from = renderer.positionIn(inside.nucleus, pose);
      const middle = model.nucleons[model.nucleonOf(part) ?? 0]!.at;
      const near = from.distanceTo(middle);
      nucleus.visible = (!electron || fromNucleus < 1e-12) && wide > 2;
      const within = near < 12 && !electron;
      rush(inside, passed, { nucleus: nucleus.visible && near > 1.2, proton: nucleus.visible && within });
      eye.copy(from).sub(shift);
      const away = eye.distanceTo(middle);
      const cut = cutAt(away, model.nucleusRadius);
      const glass = 1 - smoothstep((away - 4) / 8);
      if (nucleus.visible) drawNucleons(inside, eye, glass > 0);
      open.visible = glass > 0;
      paintBall(others, { opacity: 1, glass: 0, cut, dim: 1 - 0.72 * glass });
      haze.material.opacity = 1 - smoothstep((away - 1.1) / 1.3);
      haze.visible = haze.material.opacity > 0;
      paintBall(open, { opacity: 1, glass });
      const strings = electron ? 0 : glass * between(metres, 2e-17, 1.2e-15);
      field.mesh.visible = strings > 0.01;
      if (field.mesh.visible) field.set(renderer, three!, eye.sub(middle), turned, strings, time);
      const places = quarks.geometry.getAttribute('position');
      three!.at.forEach((at, i) => places.setXYZ(i, at.x + middle.x, at.y + middle.y, at.z + middle.z));
      places.needsUpdate = true;
      quarks.material.uniforms.opacity!.value = electron ? 0 : glass * (part.kind === 'quark' ? 0.25 + 0.75 * between(metres, 3e-17, 3e-16) : 1);
      const virtual = electron ? 1 - between(metres, 3e-13, 3e-12) : 1 - between(metres, 6e-16, 2.4e-15);
      pairs.visible = virtual > 0.01;
      if (pairs.visible) flicker(inside, metres, time, virtual);
      if (nucleus.visible || pairs.visible) moves = true;

      point.material.uniforms.opacity!.value = electron ? 1 - between(metres, 2e-11, 1.5e-10) : glass;
      paintBall(limit, { opacity: 1 - between(metres, 3e-17, 3e-16), glass: 1 });
      limit.visible = metres < 3e-16;

      const level = renderer.treeRotation(garden.frame, around);
      for (const ring of rings) {
        const { material } = ring;
        const line = lines.get(ring)!;
        ring.centre.copy(garden.centreIn(ring.frame));
        // All frames in an atom have the same axes.
        ring.tilt.copy(level);
        line.position.copy(ring.centre);
        line.quaternion.copy(level);
        material.opacity = ringOpacity(ring.radiusMetres, metres) * 0.75;
        line.visible = material.opacity > 0;
      }
      return dark === 1 && pose.frame.isWithin(around);
    },
  };
}

const VIRTUAL = {
  up: [UP_QUARK, UP_QUARK].map((color, i) => new Color(color).multiplyScalar(i ? 1 : 0.6)),
  down: [DOWN_QUARK, DOWN_QUARK].map((color, i) => new Color(color).multiplyScalar(i ? 1 : 0.6)),
  electron: [POSITRON, ELECTRON].map((color) => new Color(color)),
};

const somewhere = (random: () => number) => new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();

// --- Dots, which are as many pixels wide from any distance -----------------------

type Dots = Points<BufferGeometry, ShaderMaterial>;

function dots(size: number, strength: number): Dots {
  const material = new ShaderMaterial({
    uniforms: { size: { value: size }, ratio: { value: 1 }, opacity: { value: 1 }, strength: { value: strength }, time: { value: 0 }, fleeting: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 tint;
      uniform float time;
      uniform float fleeting;
      uniform float size;
      uniform float ratio;
      varying vec3 vTint;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        // Each dot only shows for a while, and then again later. Never many of them at the same time.
        float age = fract(time + fract(sin(float(gl_VertexID) * 12.9898) * 43758.5453));
        vTint = tint * mix(1.0, 1.7 * smoothstep(0.0, 0.16, age) * (1.0 - smoothstep(0.3, 0.62, age)), fleeting);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * ratio;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float opacity;
      uniform float strength;
      varying vec3 vTint;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float away = 2.0 * length(gl_PointCoord - 0.5);
        if (away > 1.0 || opacity < 0.004) discard;
        // A bright middle with a glow around it.
        float glow = pow(1.0 - away, 2.5) + (1.0 - smoothstep(0.3, 0.42, away));
        gl_FragColor = vec4(vTint * min(glow, 1.0) * strength * opacity, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const made = new Points(new BufferGeometry(), material);
  made.frustumCulled = false;
  return made;
}

/** How much a wave is up or down at a moment. Those that swing too fast to follow are neither. */
function swingOf({ volts }: Orbital, time: number): number {
  const lasts = (PLANCK / volts) * WAVES_SLOWER;
  return smoothstep((lasts - TOO_FAST) / TOO_FAST) * Math.cos((2 * Math.PI * time) / lasts);
}

/** Places where electrons can be found. Each knows its wave, which can stand out, and whether there is a crest or a trough of it. */
function electronDots(waves: { value: Vector2[] }): Dots {
  const material = new ShaderMaterial({
    uniforms: { ratio: { value: 1 }, opacity: { value: 1 }, time: { value: 0 }, fleeting: { value: 0 }, waves, crest: { value: new Color(CREST) }, trough: { value: new Color(TROUGH) } },
    vertexShader: /* glsl */ `
      attribute vec3 tint;
      attribute vec2 wave;
      uniform vec2 waves[${MOST_ORBITALS}];
      uniform vec3 crest;
      uniform vec3 trough;
      uniform float time;
      uniform float fleeting;
      uniform float ratio;
      varying vec3 vTint;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        int own = int(wave.x + 0.5);
        float all = 0.0;
        for (int i = 0; i < ${MOST_ORBITALS}; i++) all += waves[i].x;
        float stands = waves[own].x;
        float up = waves[own].y * wave.y;
        vec3 color = mix(tint, up > 0.0 ? crest : trough, abs(up) * (0.35 + 0.65 * stands));
        vTint = color * mix(1.0, mix(0.15, 1.5, stands), min(all, 1.0));
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * at;
        // Each dot only shows for a while, and then again later. Never many of them at the same time.
        float age = fract(time + fract(sin(float(gl_VertexID) * 12.9898) * 43758.5453));
        vTint *= mix(1.0, 1.7 * smoothstep(0.0, 0.16, age) * (1.0 - smoothstep(0.3, 0.62, age)), fleeting);
        gl_PointSize = ${ELECTRON_DOT.toFixed(1)} * ratio;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float opacity;
      varying vec3 vTint;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float away = 2.0 * length(gl_PointCoord - 0.5);
        if (away > 1.0 || opacity < 0.004) discard;
        // A bright middle with a glow around it.
        gl_FragColor = vec4(vTint * 0.7 * min(pow(1.0 - away, 2.5) + (1.0 - smoothstep(0.3, 0.42, away)), 1.0) * opacity, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const made = new Points(new BufferGeometry(), material);
  made.frustumCulled = false;
  return made;
}

function setElectrons(target: Dots, { electrons }: AtomModel): void {
  target.geometry.dispose();
  setDots(target, electrons.map(({ at }) => at), electrons.map(({ shell }) => SHELLS[shell]!));
  target.geometry.setAttribute('wave', new BufferAttribute(new Float32Array(electrons.flatMap(({ orbital, sign }) => [orbital, sign])), 2));
}

function setDots(target: Dots, places: readonly Vector3[], colors: readonly number[]): void {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places.flatMap(({ x, y, z }) => [x, y, z])), 3));
  geometry.setAttribute('tint', new BufferAttribute(new Float32Array(colors.flatMap((color) => new Color(color).toArray())), 3));
  target.geometry = geometry;
}

// --- Balls, which are perfectly round however near they are ----------------------

type Balls = Mesh<InstancedBufferGeometry, ShaderMaterial>;

function balls(most: number, soft = false): Balls {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('ball', new InstancedBufferAttribute(new Float32Array(most * 4), 4));
  geometry.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(most * 3), 3));
  geometry.instanceCount = 0;
  const made = new Mesh(geometry, ballMaterial(soft));
  made.frustumCulled = false;
  return made;
}

const tinted = new Color();

function setBalls(target: Balls, all: { at: Vector3; radius: number; color: number | Color }[]): void {
  const [ball, tint] = [target.geometry.getAttribute('ball'), target.geometry.getAttribute('tint')];
  all.forEach(({ at, radius, color }, i) => {
    ball.setXYZW(i, at.x, at.y, at.z, radius);
    const { r, g, b } = tinted.set(color);
    tint.setXYZ(i, r, g, b);
  });
  ball.needsUpdate = tint.needsUpdate = true;
  target.geometry.instanceCount = all.length;
}

/** Those nearer to the camera than `cut` are left out. */
function paintBall({ material }: Balls, { opacity, glass, cut = 0, dim = 1 }: { opacity: number; glass: number; cut?: number; dim?: number }): void {
  const { uniforms } = material;
  uniforms.opacity!.value = opacity;
  uniforms.glass!.value = glass;
  uniforms.cut!.value = cut;
  uniforms.dim!.value = dim;
  // Something that can be seen through must not hide what is behind it.
  material.depthWrite = opacity === 1 && glass === 0 && !('SOFT' in material.defines);
}

/** One that is soft gets thinner towards the outside as a proton does, where the charge falls to a third within each 0.27 femtometres. */
function ballMaterial(soft: boolean): ShaderMaterial {
  return new ShaderMaterial({
    defines: soft ? { SOFT: '' } : {},
    uniforms: { light: { value: new Vector3(0, 0, 1) }, opacity: { value: 1 }, glass: { value: 0 }, cut: { value: 0 }, dim: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 ball;
      attribute vec3 tint;
      uniform float cut;
      varying vec3 vRay;
      varying vec3 vCentre;
      varying float vRadius;
      varying float vKept;
      varying vec3 vTint;
      void main() {
        vTint = tint;
        // From the outside, the frame it is in can have other units than what is being drawn.
        float scale = length(modelViewMatrix[0].xyz);
        vRadius = ball.w * scale;
        vCentre = (modelViewMatrix * vec4(ball.xyz, 1.0)).xyz;
        float away = length(vCentre);
        vKept = cut > 0.0 ? smoothstep(0.86, 1.06, (away / scale - ball.w) / cut) : 1.0;
        vec3 ahead = vCentre / away;
        vec3 side = normalize(cross(ahead, abs(ahead.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
        vec3 over = cross(side, ahead);
        // From within, it is all around.
        #ifdef SOFT
          float reach = 1.8 * vRadius;
        #else
          float reach = vRadius;
        #endif
        bool within = away < 1.02 * reach;
        float wide = within ? 0.0 : 1.05 * reach * away / sqrt(away * away - reach * reach);
        vRay = vCentre + (side * position.x + over * position.y) * wide;
        gl_Position = projectionMatrix * vec4(vRay, 1.0);
        if (within || vKept <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
      uniform float logDepthBufFC;
      #endif
      uniform vec3 light;
      uniform float opacity;
      uniform float glass;
      uniform float dim;
      uniform mat4 projectionMatrix;
      varying vec3 vRay;
      varying vec3 vCentre;
      varying float vRadius;
      varying float vKept;
      varying vec3 vTint;
      void main() {
        vec3 ray = normalize(vRay);
        float along = dot(ray, vCentre);
        float gap = length(vCentre - ray * along);
        #ifdef SOFT
          // How much of it lies along the line of sight, for something that gets thinner evenly all the way out.
          float out_ = 3.4641 * gap / vRadius;
          float edge = (1.0 - exp(-5.0 * exp(-out_) * sqrt(1.0 + 1.5708 * out_))) * (1.0 - smoothstep(1.3, 1.75, gap / vRadius));
        #else
          float edge = clamp((vRadius - gap) / max(fwidth(gap), 1e-9) + 0.5, 0.0, 1.0);
        #endif
        if (edge * opacity * vKept < 0.01) discard;
        vec3 at = ray * (along - sqrt(max(vRadius * vRadius - gap * gap, 0.0)));
        vec3 normal = (at - vCentre) / vRadius;
        float lit = 0.42 + 0.58 * max(dot(normal, light), 0.0);
        float shine = pow(max(dot(reflect(-light, normal), -ray), 0.0), 40.0);
        // Glass is clear in the middle, and shows at its rim.
        float rim = pow(1.0 - max(dot(normal, -ray), 0.0), 2.2);
        vec3 color = mix(vTint * lit + 0.18 * shine, vTint * (0.55 + 0.6 * rim) + 0.35 * shine, glass);
        float clear = mix(1.0, 0.07 + 0.75 * rim + 0.4 * shine, glass);
        #ifdef SOFT
          // Brightest in the middle, where most of it is.
          vec3 round_ = normalize(ray * along - vCentre + ray * -vRadius * sqrt(max(1.6 - gap * gap / (vRadius * vRadius), 0.02)));
          color = vTint * (0.35 + 0.5 * (0.5 + 0.5 * dot(round_, light)) + 0.75 * exp(-out_));
          clear = mix(1.0, 0.16, glass);
        #endif
        gl_FragColor = vec4(color * dim, edge * opacity * vKept * clear);
        vec4 clip = projectionMatrix * vec4(at, 1.0);
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_FragDepth = clip.z / clip.w;
        #elif defined(USE_LOGARITHMIC_DEPTH_BUFFER)
          gl_FragDepth = log2(1.0 + clip.w) * logDepthBufFC * 0.5;
        #else
          gl_FragDepth = clip.z / clip.w * 0.5 + 0.5;
        #endif
      }`,
    transparent: true,
  });
}
