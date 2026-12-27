import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Curve,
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
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { formatLength, pixelsPerRadian, smoothstep, type CameraPose, type LayeredRenderer } from '@universe/engine';
import { cutAt, opensFrom, type Garden, type Inside } from '../garden';
import type { Orbital } from '../orbitals';
import { ELECTRON_LIMIT, PROTON_RADIUS, QUARK_LIMIT, type AtomModel } from '../particles';
import { seededRandom } from './clouds';
import { CloudVolume, MOST_ORBITALS, type Standing } from './cloudVolume';
import { ringOpacity, unitCircle, type ScaleRing } from './rings';

/** Everything here is a picture of something that has no colour and that nobody can see. */
const PROTON = 0xe2574c;
const NEUTRON = 0x7f95b8;
const UP_QUARK = 0xffc34d;
const DOWN_QUARK = 0x4fd6c4;
const GLUON = 0xcdbcf0;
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
/** Pairs of quarks that come and go in a proton. */
const PAIRS = 16;
/** How far particles in a nucleus, and quarks in one of them, jostle along each axis, in femtometres. */
const JOSTLE = 0.13;
const QUARK_JOSTLE = 0.045;
/** Seconds from one time that a pair forms to the next, and that a dot of an electron is there again. */
const PAIR_LASTS = 2.6;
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

  const others = balls(64);
  const open = balls(1);
  open.renderOrder = 1;
  // Inside a proton, there is only a glow of its colour around.
  const haze = new Mesh(new SphereGeometry(PROTON_RADIUS, 48, 32), new MeshBasicMaterial({ side: BackSide, transparent: true, depthWrite: false }));
  const quarks = dots(PARTICLE_DOT, 1);
  const pairs = dots(9, 0.7);
  const springs = new Mesh(new BufferGeometry(), springMaterial());
  quarks.material.depthTest = false;
  for (const [i, part] of [springs, pairs, quarks].entries()) part.renderOrder = 2 + i;
  nucleus.add(others, haze, open, springs, pairs, quarks);

  const limit = balls(1);
  const point = dots(PARTICLE_DOT, 1);
  point.renderOrder = 2;
  end.add(limit, point);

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
  let shining = { turn: 0, last: 0 };
  let shown: Inside | null = null;
  let moves = false;
  /** Where everything that moves belongs. */
  let nucleons: { index: number; at: Vector3 }[] = [];
  let trio: { at: Vector3; dot: number }[] = [];
  let held = 0;
  const [wayOf, way, middleOfOpen] = [new Vector3(), new Vector3(), new Vector3()];

  /** Moves what is in the nucleus. The view goes along with what it turns around, so that stays in place. */
  const jostle = (time: number, near: boolean) => {
    const strength = Math.min(1, time);
    if (!near) {
      const places = others.geometry.getAttribute('ball');
      nucleons.forEach(({ index, at }, i) => {
        sway(index, 1.3 * time, way).multiplyScalar(JOSTLE * strength).add(at);
        places.setXYZ(i, way.x, way.y, way.z);
      });
      places.needsUpdate = true;
      return;
    }
    sway(100 + held, 1.9 * time, wayOf);
    const places = quarks.geometry.getAttribute('position');
    trio.forEach(({ at, dot }, i) => {
      const moved = springs.material.uniforms.moved!.value[i] as Vector3;
      sway(100 + i, 1.9 * time, moved).sub(wayOf).multiplyScalar(QUARK_JOSTLE * strength);
      if (dot >= 0) places.setXYZ(dot, at.x + moved.x, at.y + moved.y, at.z + moved.z);
    });
    places.needsUpdate = true;
    springs.material.uniforms.time!.value = time;
    // Pairs come and go, each time somewhere else.
    const [spots, tints] = [pairs.geometry.getAttribute('position'), pairs.geometry.getAttribute('tint')];
    for (let i = 0; i < PAIRS; i++) {
      const age = time / PAIR_LASTS + i * 0.381966;
      const random = seededRandom(977 * i + Math.floor(age) * 31 + held);
      const share = age % 1;
      const at = way.copy(somewhere(random)).multiplyScalar(0.72 * PROTON_RADIUS * Math.cbrt(random())).add(middleOfOpen);
      const apart = somewhere(random).multiplyScalar(0.03 + 0.05 * Math.sin(Math.PI * share));
      const glow = smoothstep(share / 0.2) * smoothstep((1 - share) / 0.35);
      for (const side of [0, 1]) {
        spots.setXYZ(2 * i + side, at.x + (side - 0.5) * apart.x, at.y + (side - 0.5) * apart.y, at.z + (side - 0.5) * apart.z);
        const { r, g, b } = PAIR_COLORS[i % 2]!;
        tints.setXYZ(2 * i + side, r * glow, g * glow, b * glow);
      }
    }
    spots.needsUpdate = tints.needsUpdate = true;
  };

  /** Has the waves around the nucleus stand out one after the other, those that can be made out from here, and lets them swing. */
  const swing = ({ model, part }: Inside, metres: number, time: number): number | null => {
    const passed = Math.min(0.5, Math.max(0, time - shining.last));
    shining.last = time;
    const some = model.orbitals.flatMap(({ half }, i) => (half * 1e-12 > 0.07 * metres && half * 1e-12 < 1.6 * metres ? [i] : []));
    if (some.length > 1) shining.turn += passed;
    const at = shining.turn % (ALL_ALIKE + STANDS_OUT * some.length);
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
      shining = { turn: 0, last: 0 };
    }

    const first = model.nucleonOf(part) ?? 0;
    const look = (index: number) => ({ at: model.nucleons[index]!.at, radius: PROTON_RADIUS, color: model.nucleons[index]!.proton ? PROTON : NEUTRON });
    setBalls(others, model.nucleons.map((_, i) => look(i)).filter((_, i) => i !== first));
    nucleons = model.nucleons.map(({ at }, index) => ({ index, at })).filter(({ index }) => index !== first);
    setBalls(open, [look(first)]);
    haze.position.copy(model.nucleons[first]!.at);
    haze.material.color.set(look(first).color).multiplyScalar(0.045);
    const three = model.quarks.slice(3 * first, 3 * first + 3);
    const rest = three.filter((_, i) => part.kind !== 'quark' || 3 * first + i !== part.index);
    trio = three.map((quark) => ({ at: quark.at, dot: rest.indexOf(quark) }));
    held = part.kind === 'quark' ? part.index - 3 * first : 0;
    for (const moved of springs.material.uniforms.moved!.value as Vector3[]) moved.set(0, 0, 0);
    setDots(quarks, rest.map(({ at }) => at), rest.map(({ up }) => (up ? UP_QUARK : DOWN_QUARK)));
    const middle = middleOfOpen.copy(model.nucleons[first]!.at);
    const random = seededRandom(31 + first);
    const some = Array.from({ length: PAIRS }, () => {
      const at = middle.clone().add(somewhere(random).multiplyScalar(0.72 * PROTON_RADIUS * Math.cbrt(random())));
      return [at, at.clone().add(somewhere(random).multiplyScalar(0.05))];
    }).flat();
    setDots(pairs, some, some.map((_, i) => (Math.floor(i / 2) % 2 ? UP_QUARK : DOWN_QUARK)));
    springs.geometry.dispose();
    springs.geometry = mergeGeometries(three.map(({ at }, i) => spring(at, three[(i + 1) % 3]!.at, i)));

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
      const camera = renderer.positionIn(around, pose);
      const metres = camera.distanceTo(centre) * 1e-12;
      const opens = opensFrom(thing.crystal.radiusOf(inside.atom), model);
      const perRadian = pixelsPerRadian(renderer.view);
      const ratio = renderer.gl.getPixelRatio();
      for (const { material } of [cloud, spark, beside, quarks, pairs, point]) material.uniforms.ratio!.value = ratio;
      for (const { material } of [shell, others, open, limit, springs]) material.uniforms.light!.value.copy(light);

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
      inside.lit = seen ? swing(inside, metres, time) : null;
      // Close to the nucleus nothing is left of it but a mist.
      const misty = (1 - between(metres, 1.1 * opens, 1.6 * opens)) * between(metres, 1e-12, 6e-12);
      volume.mesh.visible = misty > 0.01;
      const standing = waves.value.map(({ x, y }, orbital): Standing => ({ orbital, share: x, swing: y })).filter(({ share }) => share > 0);
      if (volume.mesh.visible) volume.set(model, camera, misty, standing.sort((one, other) => other.share - one.share).slice(0, 2));
      if (seen) moves = true;
      const fromNucleus = camera.length() * 1e-12;
      const wide = ((model.nucleusRadius * 1e-15) / fromNucleus) * perRadian;
      spark.material.uniforms.opacity!.value = (1 - smoothstep((wide - 3) / 8)) * (1 - between(metres, 0.95 * opens, 1.35 * opens)) * (electron ? between(metres, 1e-14, 1e-12) : 1);

      const from = renderer.positionIn(inside.nucleus, pose);
      const away = from.distanceTo(model.nucleons[model.nucleonOf(part) ?? 0]!.at);
      const cut = cutAt(away, model.nucleusRadius);
      const glass = 1 - smoothstep((away - 4) / 8);
      nucleus.visible = !electron || fromNucleus < 1e-12;
      paintBall(others, { opacity: 1, glass: 0, cut });
      haze.material.opacity = 1 - smoothstep((away - 0.75) / 1.3);
      haze.visible = haze.material.opacity > 0;
      paintBall(open, { opacity: between(metres, 1e-16, 6e-16), glass });
      const near = between(metres, 1.3e-16, 5e-16);
      springs.material.uniforms.opacity!.value = glass * near;
      springs.visible = glass * near > 0.01;
      const nucleusSeen = nucleus.visible && wide > 2;
      if (nucleusSeen && away > 1.2) jostle(time, false);
      if (nucleusSeen && springs.visible) jostle(time, true);
      if (nucleusSeen && (metres > 4e-15 || springs.visible)) moves = true;
      quarks.material.uniforms.opacity!.value = glass * (part.kind === 'quark' ? 0.25 + 0.75 * between(metres, 3e-17, 3e-16) : 1);
      pairs.material.uniforms.opacity!.value = 0.55 * glass * near;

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

const PAIR_COLORS = [DOWN_QUARK, UP_QUARK].map((color) => new Color(color));

/** Goes back and forth in all directions, about as far as 1 along each axis, never in quite the same way. */
function sway(which: number, time: number, out: Vector3): Vector3 {
  const wave = (n: number) => Math.sin(time * (1 + 0.37 * Math.sin(which * 2.1 + n)) + which * 2.4 + n * 1.9) + 0.75 * Math.sin(time * (1.9 + 0.43 * Math.cos(which * 1.3 + 2 * n)) + which * 4.7 + n * 0.8);
  return out.set(wave(0), wave(1), wave(2)).multiplyScalar(1.13);
}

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

function balls(most: number): Balls {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('ball', new InstancedBufferAttribute(new Float32Array(most * 4), 4));
  geometry.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(most * 3), 3));
  geometry.instanceCount = 0;
  const made = new Mesh(geometry, ballMaterial());
  made.frustumCulled = false;
  return made;
}

function setBalls(target: Balls, all: { at: Vector3; radius: number; color: number }[]): void {
  const [ball, tint] = [target.geometry.getAttribute('ball'), target.geometry.getAttribute('tint')];
  all.forEach(({ at, radius, color }, i) => {
    ball.setXYZW(i, at.x, at.y, at.z, radius);
    const { r, g, b } = new Color(color);
    tint.setXYZ(i, r, g, b);
  });
  ball.needsUpdate = tint.needsUpdate = true;
  target.geometry.instanceCount = all.length;
}

/** Those nearer to the camera than `cut` are left out. */
function paintBall({ material }: Balls, { opacity, glass, cut = 0 }: { opacity: number; glass: number; cut?: number }): void {
  const { uniforms } = material;
  uniforms.opacity!.value = opacity;
  uniforms.glass!.value = glass;
  uniforms.cut!.value = cut;
  // Something that can be seen through must not hide what is behind it.
  material.depthWrite = opacity === 1 && glass === 0;
}

function ballMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { light: { value: new Vector3(0, 0, 1) }, opacity: { value: 1 }, glass: { value: 0 }, cut: { value: 0 } },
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
        bool within = away < 1.02 * vRadius;
        float wide = within ? 0.0 : 1.05 * vRadius * away / sqrt(away * away - vRadius * vRadius);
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
        float edge = clamp((vRadius - gap) / max(fwidth(gap), 1e-9) + 0.5, 0.0, 1.0);
        if (edge * opacity * vKept < 0.01) discard;
        vec3 at = ray * (along - sqrt(max(vRadius * vRadius - gap * gap, 0.0)));
        vec3 normal = (at - vCentre) / vRadius;
        float lit = 0.42 + 0.58 * max(dot(normal, light), 0.0);
        float shine = pow(max(dot(reflect(-light, normal), -ray), 0.0), 40.0);
        // Glass is clear in the middle, and shows at its rim.
        float rim = pow(1.0 - max(dot(normal, -ray), 0.0), 2.2);
        vec3 color = mix(vTint * lit + 0.18 * shine, vTint * (0.55 + 0.6 * rim) + 0.35 * shine, glass);
        float clear = mix(1.0, 0.07 + 0.75 * rim + 0.4 * shine, glass);
        gl_FragColor = vec4(color, edge * opacity * vKept * clear);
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

function springMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { light: { value: new Vector3(0, 0, 1) }, opacity: { value: 1 }, color: { value: new Color(GLUON) }, time: { value: 0 }, moved: { value: [new Vector3(), new Vector3(), new Vector3()] } },
    vertexShader: /* glsl */ `
      attribute float link;
      uniform float time;
      uniform vec3 moved[3];
      varying vec3 vNormal;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vNormal = mat3(modelViewMatrix) * normal;
        // Its ends go along with the quarks, and waves run along it in between.
        int from = int(link + 0.5);
        vec3 at = position + mix(moved[from], moved[(from + 1) % 3], uv.x);
        float free = sin(3.14159 * uv.x) * min(time, 1.0);
        at += 0.024 * free * vec3(sin(11.0 * uv.x - 5.2 * time + 2.0 * link), sin(9.0 * uv.x + 4.3 * time + link), sin(13.0 * uv.x - 3.7 * time + 4.0 * link));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 light;
      uniform vec3 color;
      uniform float opacity;
      varying vec3 vNormal;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(color * (0.35 + 0.65 * max(dot(normalize(vNormal), light), 0.0)), opacity);
      }`,
    transparent: true,
  });
}

/** A coil between two quarks, which is how gluons are usually drawn. In femtometres. The quark that it starts from has a number. */
function spring(from: Vector3, to: Vector3, link: number): BufferGeometry {
  const [turns, wide, thick] = [10, 0.04, 0.0055];
  const along = to.clone().sub(from);
  const side = new Vector3().crossVectors(along, Math.abs(along.z) < 0.9 * along.length() ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0)).normalize();
  const over = new Vector3().crossVectors(along, side).normalize();
  class Coil extends Curve<Vector3> {
    override getPoint(t: number, out = new Vector3()): Vector3 {
      const angle = 2 * Math.PI * turns * t;
      // Straight and thin where it starts and ends.
      const reach = wide * smoothstep(Math.min(t, 1 - t) / 0.12);
      return out.copy(from).addScaledVector(along, t).addScaledVector(side, reach * Math.cos(angle)).addScaledVector(over, reach * Math.sin(angle));
    }
  }
  const tube = new TubeGeometry(new Coil(), 400, thick, 10);
  tube.setAttribute('link', new BufferAttribute(new Float32Array(tube.getAttribute('position').count).fill(link), 1));
  return tube;
}
