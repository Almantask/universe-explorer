import { Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, Vector4, type BufferGeometry } from 'three';
import { Bodies, wanderCode, type Body } from '@universe/layers';
import type { ThingName } from '../../things';
import { seededRandom } from '../clouds';
import { anyTurn, between, bodyAt, packed, type Crowd, type CrowdView } from './crowd';
import { lump, moleculeShape, REACH, tube, type Molecule } from './shapes';

interface Kind {
  shape: BufferGeometry;
  simple: { shape: BufferGeometry; from: number };
  /** Nanometres from its middle to its furthest side. */
  size: number;
  most: number;
  /** Nanometres between the middles of two, and how many layers of them are seen. */
  apart: number;
  layers: number;
  look: string;
  wander: { far: number; turn: number; pace: number };
  turn?: (at: Vector3, random: () => number) => ReturnType<typeof anyTurn>;
}

interface Options {
  thing: ThingName;
  kinds: Kind[];
  /** Nanometres from the middle to where the crowd ends. */
  reach: number;
  haze: number;
  thick?: number;
  /** Metres. */
  from: number;
  seed: number;
}

/** From here on, only the atoms are left, in metres. */
const GONE = 3e-9;

/** Molecules side by side as they lie in a cell, in their measured shapes. They bump into each other all the time. Around the middle, their atoms take over. */
function moleculeCrowd({ thing, kinds, reach, haze, thick = 0.7, from, seed }: Options, threads?: (bodies: Body[]) => { mesh: Mesh; show: (view: CrowdView, shown: number, hole: Vector4) => void }): Crowd {
  const random = seededRandom(seed);
  const placed = kinds.map((kind) => packed({ most: kind.most, reach, apart: kind.apart, above: 0.15 * kind.apart, below: kind.layers * kind.apart, depth: Infinity, random })
    .map((at): Body => bodyAt(at, kind.size, random, kind.turn?.(at, random))));
  const crowds = kinds.map(({ shape, simple, look, wander }, i) => new Bodies({ shape, simple, bodies: placed[i]!, look, wander, haze, thick, depth: 1e9 }));
  const thread = threads?.(placed[0]!);
  const hole = new Vector4();
  return {
    thing,
    within: 'lattice',
    objects: [...crowds.map(({ mesh }) => mesh), ...(thread ? [thread.mesh] : [])],
    update(view) {
      const { shown, metres, light, up, brightness, time, atoms } = view;
      const there = shown * between(metres, from, GONE, 0.35);
      // The atoms start out faint, in the middle of the crowd.
      hole.set(atoms.at.x, atoms.at.y, atoms.at.z, atoms.shown > 0.25 ? atoms.reach * Math.min(1, 1.7 * (atoms.shown - 0.25)) : 0);
      // From close by, those that are far away are lost in all that lies in between.
      const away = metres * 1e9;
      const seen = Math.min(reach, 3 * away);
      for (const crowd of crowds) crowd.show({ shown: there, light, up, brightness, time, away, reach: seen, hole: { at: atoms.at, reach: hole.w } });
      thread?.show(view, there, hole);
      return there > 0.01;
    },
  };
}

const size = (name: Molecule) => REACH[name];

/** Haemoglobin in a red cell: 330 grams in a litre, so that there is hardly any room left. */
export const haemoglobin = () => moleculeCrowd({
  thing: 'blood', reach: 118, haze: 0x2a0503, thick: 0.75, from: 1.5e-6, seed: 71,
  kinds: [{
    shape: moleculeShape('haemoglobin', 4), simple: { shape: moleculeShape('haemoglobin', 1), from: 210 }, size: size('haemoglobin'), most: 1500, apart: 6.1, layers: 1.7,
    wander: { far: 0.42, turn: 2.6, pace: 1.1 },
    look: /* glsl */ `
      clear = 0.5;
      gloss = 0.34;
      bump = rough(own * 7.0 + trait.xyz * 30.0, 0.32) + rough(own * 15.0, 0.12);
      vec3 color = mix(vec3(0.62, 0.05, 0.035), vec3(0.46, 0.02, 0.03), trait.x);
      // The four rings that hold iron lie in pockets.
      return mix(color, vec3(0.32, 0.0, 0.03), smoothstep(0.1, 0.4, mark));`,
  }],
});

/** Ribosomes in a bacterium that grows fast, and between them the smaller proteins that keep it alive. */
export const ribosomes = () => moleculeCrowd({
  thing: 'heap', reach: 420, haze: 0x3a3b22, thick: 0.8, from: 2.6e-6, seed: 72,
  kinds: [
    {
      shape: moleculeShape('ribosome', 5), simple: { shape: moleculeShape('ribosome', 2), from: 330 }, size: size('ribosome'), most: 480, apart: 29, layers: 1.6,
      wander: { far: 0.36, turn: 1.1, pace: 0.7 },
      look: /* glsl */ `
        clear = 0.3;
        gloss = 0.26;
        bump = rough(own * 11.0 + trait.xyz * 30.0, 0.9) + rough(own * 26.0, 0.35);
        // Threads of RNA folded up, and proteins on them.
        vec3 color = mix(vec3(0.2, 0.36, 0.42), vec3(0.62, 0.52, 0.3), smoothstep(0.35, 0.65, mark + 0.25 * (uneven(own * 8.0 + 3.0) - 0.5)));
        return color * mix(0.85, 1.12, trait.y);`,
    },
    {
      shape: lump(1, 0.32), simple: { shape: lump(0, 0.1), from: 160 }, size: 3.4, most: 2200, apart: 11, layers: 3.2,
      wander: { far: 1.6, turn: 3.2, pace: 1.0 },
      look: /* glsl */ `
        clear = 0.45;
        gloss = 0.2;
        vec3 color = trait.x < 0.33 ? vec3(0.5, 0.47, 0.3) : trait.x < 0.66 ? vec3(0.36, 0.44, 0.26) : vec3(0.55, 0.38, 0.27);
        return color * 0.85;`,
    },
  ],
});

/** Beads of protein with DNA around them, on a string, as they lie in the nucleus of a white blood cell. */
export const chromatin = () => moleculeCrowd({
  thing: 'white', reach: 175, haze: 0x120d2a, thick: 0.7, from: 1.6e-6, seed: 73,
  kinds: [
    {
      shape: moleculeShape('nucleosome', 5), simple: { shape: moleculeShape('nucleosome', 2), from: 260 }, size: size('nucleosome'), most: 820, apart: 11.4, layers: 1.9,
      wander: { far: 0.34, turn: 0.9, pace: 0.7 },
      look: /* glsl */ `
        clear = 0.4;
        gloss = 0.32;
        // DNA lies around it almost twice, and its own thread is a screw.
        float dna = smoothstep(0.3, 0.55, mark);
        bump = rough(own * 9.0 + trait.xyz * 30.0, 0.4);
        float grooves = 0.5 + 0.5 * sin(26.0 * atan(own.y, own.x) + 9.0 * own.z);
        vec3 color = mix(vec3(0.52, 0.4, 0.62), vec3(0.88, 0.62, 0.2) * (0.72 + 0.28 * grooves), dna);
        return color * mix(0.85, 1.1, trait.y);`,
    },
    {
      shape: lump(1, 0.3), simple: { shape: lump(0, 0.1), from: 130 }, size: 2.6, most: 900, apart: 9, layers: 3,
      wander: { far: 2.2, turn: 3.0, pace: 1.1 },
      look: /* glsl */ `
        clear = 0.5;
        gloss = 0.2;
        return trait.x < 0.5 ? vec3(0.2, 0.36, 0.42) : vec3(0.4, 0.3, 0.5);`,
    },
  ],
}, (beads) => dnaBetween(beads, 24, 0x120d2a));

/** DNA is this thick, in nanometres. */
const DNA = 1.0;

/** The DNA that leads from one bead to the next. Both of its ends go along with their beads. */
function dnaBetween(beads: Body[], longest: number, haze: number): { mesh: Mesh; show: (view: CrowdView, shown: number, hole: Vector4) => void } {
  const random = seededRandom(74);
  // From each bead to the nearest that is not on the string yet.
  const left = new Set(beads.map((_, i) => i));
  const pairs: [Body, Body][] = [];
  let at = 0;
  left.delete(at);
  while (left.size > 0) {
    let best = -1;
    let least = Infinity;
    for (const i of left) {
      const far = beads[i]!.at.distanceToSquared(beads[at]!.at);
      if (far < least) [best, least] = [i, far];
    }
    if (Math.sqrt(least) < longest) pairs.push([beads[at]!, beads[best]!]);
    left.delete(best);
    at = best;
  }
  const shape = tube(7, 14);
  const geometry = new InstancedBufferGeometry();
  geometry.index = shape.index;
  for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute);
  const attribute = (name: string, width: number, values: (pair: [Body, Body]) => number[]) => geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(pairs.flatMap(values)), width));
  attribute('start', 4, ([one]) => [...one.at.toArray(), one.size]);
  attribute('end', 4, ([, other]) => [...other.at.toArray(), other.size]);
  attribute('startTrait', 4, ([one]) => one.trait.toArray());
  attribute('endTrait', 4, ([, other]) => other.trait.toArray());
  attribute('swing', 3, () => new Vector3(random() - 0.5, random() - 0.5, random() - 0.3).multiplyScalar(13).toArray());
  geometry.instanceCount = pairs.length;
  const material = new ShaderMaterial({
    uniforms: { shown: { value: 0 }, time: { value: 0 }, light: { value: new Vector3() }, brightness: { value: 1 }, away: { value: 1 }, hole: { value: new Vector4() }, haze: { value: new Color(haze) } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 start;
      attribute vec4 end;
      attribute vec4 startTrait;
      attribute vec4 endTrait;
      attribute vec3 swing;
      uniform float shown;
      uniform float time;
      uniform float away;
      uniform vec4 hole;
      varying vec3 vNormal;
      varying vec3 vSeen;
      varying float vAlong;
      varying float vAround;
      varying float vFade;
      ${wanderCode}
      void main() {
        // As the beads wander.
        vec3 one = start.xyz + start.w * 0.34 * wandered(startTrait, time * 0.7);
        vec3 other = end.xyz + end.w * 0.34 * wandered(endTrait, time * 0.7);
        vec3 bent = 0.5 * (one + other) + swing + 2.5 * wandered(endTrait.wzyx, time * 0.9);
        float t = position.x;
        vec3 middle = mix(mix(one, bent, t), mix(bent, other, t), t);
        vec3 along = normalize(mix(bent - one, other - bent, t) + 1e-4);
        vec3 side = normalize(cross(along, abs(along.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)));
        vec3 way = side * position.y + cross(along, side) * position.z;
        vec4 seen = modelViewMatrix * vec4(middle + ${DNA.toFixed(1)} * way, 1.0);
        float unit = length(modelViewMatrix[0].xyz);
        vSeen = seen.xyz / unit;
        vNormal = mat3(modelViewMatrix) * way / unit;
        vAlong = t * distance(one, other) * 1.2;
        vAround = atan(position.z, position.y);
        gl_Position = projectionMatrix * seen;
        #include <logdepthbuf_vertex>
        float near = length(vSeen);
        vFade = shown * smoothstep(0.32, 0.5, near / away) * (hole.w > 0.0 ? smoothstep(0.78, 0.96, distance(middle, hole.xyz) / hole.w) : 1.0);
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 light;
      uniform vec3 haze;
      uniform float brightness;
      uniform float away;
      varying vec3 vNormal;
      varying vec3 vSeen;
      varying float vAlong;
      varying float vAround;
      varying float vFade;
      void main() {
        #include <logdepthbuf_fragment>
        if (vFade < 0.02) discard;
        vec3 normal = normalize(vNormal);
        vec3 back = normalize(-vSeen);
        // Two strands around each other, once every 3.4 nanometres, with a wide and a narrow groove between them.
        float turn = vAround + vAlong * 1.848;
        float fine = 1.0 - smoothstep(0.4, 1.2, fwidth(vAlong * 1.848));
        float groove = max(cos(turn), cos(turn + 2.4)) * fine;
        vec3 color = vec3(0.88, 0.62, 0.2) * (0.72 + 0.3 * groove);
        vec3 seen = color * (0.34 + 0.8 * clamp((dot(normal, light) + 0.2) / 1.2, 0.0, 1.0));
        seen += 0.25 * pow(max(dot(normal, normalize(back + light)), 0.0), 60.0);
        seen = mix(seen, haze, 1.0 - exp(-0.7 * max(length(vSeen) / away - 0.75, 0.0)));
        gl_FragColor = vec4(seen * brightness, vFade);
      }`,
    alphaToCoverage: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    show({ light, brightness, time, metres }, shown, hole) {
      mesh.visible = shown > 0.01;
      const { uniforms } = material;
      uniforms.shown!.value = shown;
      uniforms.time!.value = time;
      uniforms.light!.value.copy(light);
      uniforms.brightness!.value = brightness;
      uniforms.away!.value = metres * 1e9;
      uniforms.hole!.value.copy(hole);
    },
  };
}
