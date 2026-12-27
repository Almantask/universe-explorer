import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three';
import { Bonds } from './bonds';
import { OPENING_SLOPE, type Crystal } from './crystal';
import { motionCode } from './motion';

/** About this many atoms exist at once: those nearest to what is being looked at. */
const MOST_ATOMS = 48_000;
/** So many places can be lit up at the same time. */
const GLOWS = 4;
/** Bonds are drawn from this many nanometres away. */
const BONDS_FROM = 16;

/** A place among the atoms where there is more energy than elsewhere. */
export interface Glow {
  /** Nanometres from the middle of the opening. */
  at: Vector3;
  strength: number;
  /** It is strongest so many nanometres away from there, and half as strong this much further in or out. */
  ring: number;
  width: number;
}

/**
 * The atoms around one place in a crystal, each drawn as a perfectly round ball however near
 * it is. A grain of salt has about a billion billion atoms, so only the nearest ones exist.
 */
export class Atoms {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** How far the atoms reach from the middle, in nanometres. */
  readonly reach: number;
  private readonly crystal: Crystal;
  private readonly offsets: InstancedBufferAttribute;
  /** Which atom of the block each is. */
  private readonly numbers: InstancedBufferAttribute;
  /** The place they were last made around. */
  private readonly centre = new Vector3(Infinity, 0, 0);
  /** Whether that was with all atoms. */
  private complete = false;
  private readonly bonds: Bonds;
  /** How far apart the layers of atoms are packed. */
  private readonly perArea: number;
  private picture = -1;

  constructor(crystal: Crystal) {
    this.crystal = crystal;
    // Two or three layers of atoms cover the opening.
    this.perArea = crystal.density * crystal.depth;
    this.reach = Math.min(25, Math.sqrt((0.8 * MOST_ATOMS) / (Math.PI * this.perArea)));
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.offsets = new InstancedBufferAttribute(new Float32Array(MOST_ATOMS * 4), 4);
    this.offsets.setUsage(DynamicDrawUsage);
    geometry.setAttribute('atom', this.offsets);
    this.numbers = new InstancedBufferAttribute(new Float32Array(MOST_ATOMS), 1);
    this.numbers.setUsage(DynamicDrawUsage);
    geometry.setAttribute('number', this.numbers);
    geometry.instanceCount = 0;
    this.mesh = new Mesh(geometry, atomMaterial(crystal, this.reach));
    this.mesh.frustumCulled = false;
    const { uniforms, defines } = this.mesh.material;
    this.bonds = new Bonds(crystal, uniforms, defines, { placing: placing(crystal), lighting, depth: '#include <logdepthbuf_pars_vertex>' });
    // They lie around the same place, and are only there together with the atoms.
    this.mesh.add(this.bonds.necks, this.bonds.links);
  }

  get count(): number {
    return this.mesh.geometry.instanceCount;
  }

  /** Makes the atoms around a place in the opening, in nanometres from its middle. */
  gather(centre: Vector3): void {
    if (centre.distanceTo(this.centre) < 0.01 && this.complete === this.crystal.complete) return;
    this.centre.copy(centre);
    this.complete = this.crystal.complete;
    // Stored as distances from here, so that they stay exact far from the middle of the opening.
    this.mesh.position.copy(centre);
    const out = this.offsets.array;
    let count = 0;
    this.crystal.forEachNear(centre, this.reach, (_i, _j, _k, index, x, y, z) => {
      if (count >= MOST_ATOMS) return;
      out[count * 4] = x - centre.x;
      out[count * 4 + 1] = y - centre.y;
      out[count * 4 + 2] = z - centre.z;
      // In front of the point which kind it is, times four, and how loosely it is held.
      out[count * 4 + 3] = 4 * this.crystal.kinds[index]! + Math.min(3.9, this.crystal.loose?.[index] ?? 1);
      this.numbers.array[count] = index;
      count++;
    });
    for (const part of [this.offsets, this.numbers]) {
      part.clearUpdateRanges();
      part.addUpdateRange(0, count * part.itemSize);
      part.needsUpdate = true;
    }
    this.mesh.geometry.instanceCount = count;
    this.bonds.gather({ atoms: out as Float32Array, numbers: this.numbers.array as Float32Array, count, reach: this.reach, perArea: this.perArea });
  }

  /** Leaves out the atom at a place, for another picture of it, or none. */
  without(place: Vector3 | null): void {
    const { left } = this.mesh.material.uniforms;
    if (place) left!.value.subVectors(place, this.centre);
    else left!.value.set(1e9, 0, 0);
  }

  /** Lights up the atoms around some places, if they belong to a part that `kinds` lists. */
  glow(places: readonly Glow[], color: number, kinds?: readonly boolean[]): void {
    const { glows, glowing, glowColor } = this.mesh.material.uniforms;
    for (let i = 0; i < GLOWS; i++) {
      const place = places[i];
      const at = place ? place.at.clone().sub(this.centre) : new Vector3();
      (glows!.value[2 * i] as Vector4).set(at.x, at.y, at.z, place?.strength ?? 0);
      (glows!.value[2 * i + 1] as Vector4).set(place?.ring ?? 0, place?.width ?? 1, 0, 0);
    }
    glowColor!.value.set(color);
    if (kinds) glowing!.value = kinds.map(Number);
  }

  /** The colour of an atom with what `glow` adds to it, as on the graphics card. */
  colorOf(index: number, at: Vector3): Color {
    const { glows, glowing, glowColor } = this.mesh.material.uniforms;
    const kind = this.crystal.kinds[index]!;
    const from = at.clone().sub(this.centre);
    let more = 0;
    for (let i = 0; i < GLOWS; i++) {
      const [place, wave] = [glows!.value[2 * i] as Vector4, glows!.value[2 * i + 1] as Vector4];
      const off = (Math.hypot(from.x - place.x, from.y - place.y, from.z - place.z) - wave.x) / wave.y;
      more += place.w * Math.exp(-0.7 * off * off);
    }
    more *= glowing!.value[kind];
    return new Color(this.crystal.looks[kind]!.color).lerp(glowColor!.value, Math.min(0.8 * more, 0.8)).multiplyScalar(1 + 0.75 * more);
  }

  /** `shown` is how clearly to show them, from 0 to 1, `light` where it comes from, in camera axes, and `away` how many nanometres away they are. */
  set(shown: number, light: Vector3, away = 0): void {
    this.mesh.visible = shown > 0.01;
    const { motion } = this.crystal;
    if (this.mesh.visible) motion?.prepare(this.centre);
    this.bonds.necks.visible = this.bonds.links.visible = away < BONDS_FROM;
    // In a liquid, molecules let go of each other and hold on to others.
    if (this.mesh.visible && away < BONDS_FROM && motion?.wanders && motion.picture !== this.picture) {
      this.picture = motion.picture;
      this.bonds.cling();
    }
    this.mesh.material.uniforms.shown!.value = shown;
    this.mesh.material.uniforms.light!.value.copy(light);
    this.mesh.material.uniforms.centre!.value.copy(this.centre);
  }
}

/** For a vertex shader: where an atom is now, how bright it is, and how much of the open side can be seen from there. */
const placing = ({ motion }: Crystal) => /* glsl */ `
  uniform float radii[KINDS];
  uniform vec3 colors[KINDS];
  uniform float glowing[KINDS];
  uniform vec4 glows[${2 * GLOWS}];
  uniform vec3 glowColor;
  uniform vec3 centre;
  uniform float deep;
  ${motion ? motionCode : ''}
  int kindOf(vec4 atom) {
    return int(atom.w * 0.25);
  }
  vec3 placeOf(vec4 atom, float number) {
    #ifdef MOVING
      int kind = kindOf(atom);
      return atom.xyz + wayOf(int(number + 0.5), kind, atom.xyz, atom.w - 4.0 * float(kind));
    #else
      return atom.xyz;
    #endif
  }
  vec3 litUp(vec3 at, int kind) {
    float more = 0.0;
    for (int i = 0; i < ${GLOWS}; i++) {
      float off = (distance(at, glows[2 * i].xyz) - glows[2 * i + 1].x) / glows[2 * i + 1].y;
      more += glows[2 * i].w * exp(-0.7 * off * off);
    }
    more *= glowing[kind];
    return mix(colors[kind], glowColor, min(0.8 * more, 0.8)) * (1.0 + 0.75 * more);
  }
  void outOfTheOpening(vec3 at, out float open, out vec3 way) {
    // The further below the surface, the more of the light others take. What faces out of the opening gets the most.
    vec2 from = centre.xy + at.xy;
    #ifdef SQUARE
      float out_ = max(abs(from.x), abs(from.y));
      vec2 slope = abs(from.x) > abs(from.y) ? vec2(sign(from.x), 0.0) : vec2(0.0, sign(from.y));
    #else
      float out_ = length(from);
      vec2 slope = from / max(out_, 1e-6);
    #endif
    open = 1.0 - clamp((${OPENING_SLOPE.toFixed(6)} * out_ - centre.z - at.z) / deep, 0.0, 1.0);
    way = normalize(mat3(modelViewMatrix) * vec3(-${OPENING_SLOPE.toFixed(6)} * slope, 1.0));
  }`;

/** For a fragment shader: how a spot on an atom or a bond looks. `ray` goes there from the eye, and `far` is from 0 to 1. */
const lighting = /* glsl */ `
  vec3 seenAt(vec3 color, vec3 normal, vec3 ray, vec3 light, float within, vec3 way, float far) {
    // How much of the open side can be seen from here: less further down, and hardly any from the side of a ball that lies on others.
    float open = mix(0.3, 1.0, within * within) * mix(0.4, 1.0, smoothstep(-0.7, 0.7, dot(normal, way)));
    float facing = clamp(dot(normal, -ray), 0.0, 1.0);
    // A cloud and not a solid thing: light goes a little way in, and its rim is thinner and brighter.
    float lit = 0.34 * open + 0.8 * max(0.88 * dot(normal, light) + 0.12, 0.0) * mix(0.5, 1.0, open);
    vec3 middle = normalize(light - ray);
    float shine = 0.12 * pow(max(dot(normal, middle), 0.0), 38.0) + 0.05 * pow(max(dot(normal, middle), 0.0), 6.0);
    float rim = pow(1.0 - facing, 3.0);
    vec3 seen = color * lit + (shine + 0.26 * rim * (0.4 + 0.6 * color)) * open;
    // What is further away than the middle fades a little, so that one can judge how far it is.
    return seen * (1.0 - 0.45 * smoothstep(0.35, 1.0, far));
  }`;

function atomMaterial(crystal: Crystal, reach: number): ShaderMaterial {
  const { looks, motion } = crystal;
  return new ShaderMaterial({
    defines: { KINDS: looks.length, ...(crystal.square && { SQUARE: 1 }), ...(motion && { MOVING: 1 }) },
    uniforms: {
      radii: { value: looks.map(({ radius }) => radius) },
      colors: { value: looks.map(({ color }) => new Color(color)) },
      reach: { value: reach },
      shown: { value: 1 },
      light: { value: new Vector3(0, 0, 1) },
      left: { value: new Vector3(1e9, 0, 0) },
      centre: { value: new Vector3() },
      deep: { value: crystal.depth },
      glows: { value: Array.from({ length: 2 * GLOWS }, (_, i) => new Vector4(0, i % 2, 0, 0)) },
      glowing: { value: looks.map(() => 1) },
      glowColor: { value: new Color() },
      ...motion?.uniforms,
    },
    vertexShader: /* glsl */ `
      attribute vec4 atom;
      attribute float number;
      uniform vec3 left;
      varying vec3 vRay;
      varying vec3 vCentre;
      varying float vRadius;
      varying vec3 vColor;
      varying float vAway;
      varying float vNear;
      varying float vOpen;
      varying vec3 vOut;
      ${placing(crystal)}
      void main() {
        int kind = kindOf(atom);
        vec3 at = placeOf(atom, number);
        vRadius = radii[kind];
        vColor = litUp(at, kind);
        vAway = length(atom.xyz);
        outOfTheOpening(at, vOpen, vOut);
        vCentre = (modelViewMatrix * vec4(at, 1.0)).xyz;
        // A square that faces the camera and just covers the ball, which looks wider from close by.
        float away = length(vCentre);
        vec3 ahead = vCentre / away;
        vec3 side = normalize(cross(ahead, abs(ahead.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
        vec3 over = cross(side, ahead);
        float wide = 1.05 * vRadius * away / sqrt(max(away * away - vRadius * vRadius, 1e-4 * away * away));
        vRay = vCentre + (side * position.x + over * position.y) * wide;
        gl_Position = projectionMatrix * vec4(vRay, 1.0);
        // On the way into one atom, the camera can pass through its neighbours. They fade before that.
        vNear = smoothstep(1.0, 1.25, away / vRadius);
        if (distance(atom.xyz, left) < 0.002 || vNear <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float reach;
      uniform float shown;
      uniform vec3 light;
      uniform mat4 projectionMatrix;
      varying vec3 vRay;
      varying vec3 vCentre;
      varying float vRadius;
      varying vec3 vColor;
      varying float vAway;
      varying float vNear;
      varying float vOpen;
      varying vec3 vOut;
      ${lighting}
      void main() {
        vec3 ray = normalize(vRay);
        float along = dot(ray, vCentre);
        float gap = length(vCentre - ray * along);
        float edge = clamp((vRadius - gap) / max(fwidth(gap), 1e-9) + 0.5, 0.0, 1.0);
        edge *= shown * vNear * (1.0 - smoothstep(0.75, 1.0, vAway / reach));
        if (edge < 0.05) discard;
        vec3 at = ray * (along - sqrt(max(vRadius * vRadius - gap * gap, 0.0)));
        vec3 normal = (at - vCentre) / vRadius;
        gl_FragColor = vec4(seenAt(vColor, normal, ray, light, vOpen, vOut, vAway / reach), edge);
        vec4 clip = projectionMatrix * vec4(at, 1.0);
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_FragDepth = clip.z / clip.w;
        #elif defined(USE_LOGARITHMIC_DEPTH_BUFFER)
          gl_FragDepth = log2(1.0 + clip.w) * logDepthBufFC * 0.5;
        #else
          gl_FragDepth = clip.z / clip.w * 0.5 + 0.5;
        #endif
      }`.replace('uniform float reach;', '#ifdef USE_LOGARITHMIC_DEPTH_BUFFER\n      uniform float logDepthBufFC;\n      #endif\n      uniform float reach;'),
    alphaToCoverage: true,
  });
}
