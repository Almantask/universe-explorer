import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';
import { OPENING_SLOPE, type Crystal } from './crystal';
import { motionCode } from './motion';

/** About this many atoms exist at once: those nearest to what is being looked at. */
const MOST_ATOMS = 48_000;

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

  constructor(crystal: Crystal) {
    this.crystal = crystal;
    // Two or three layers of atoms cover the opening.
    const perArea = crystal.density * crystal.depth;
    this.reach = Math.min(25, Math.sqrt((0.8 * MOST_ATOMS) / (Math.PI * perArea)));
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
      out[count * 4 + 3] = this.crystal.kinds[index]!;
      this.numbers.array[count] = index;
      count++;
    });
    for (const part of [this.offsets, this.numbers]) {
      part.clearUpdateRanges();
      part.addUpdateRange(0, count * part.itemSize);
      part.needsUpdate = true;
    }
    this.mesh.geometry.instanceCount = count;
  }

  /** Leaves out the atom at a place, for another picture of it, or none. */
  without(place: Vector3 | null): void {
    const { left } = this.mesh.material.uniforms;
    if (place) left!.value.subVectors(place, this.centre);
    else left!.value.set(1e9, 0, 0);
  }

  /** `shown` is how clearly to show them, from 0 to 1, and `light` where it comes from, in camera axes. */
  set(shown: number, light: Vector3): void {
    this.mesh.visible = shown > 0.01;
    if (this.mesh.visible) this.crystal.motion?.prepare(this.centre);
    this.mesh.material.uniforms.shown!.value = shown;
    this.mesh.material.uniforms.light!.value.copy(light);
    this.mesh.material.uniforms.centre!.value.copy(this.centre);
  }
}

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
      ...motion?.uniforms,
    },
    vertexShader: /* glsl */ `
      attribute vec4 atom;
      uniform vec3 left;
      uniform float radii[KINDS];
      uniform vec3 colors[KINDS];
      varying vec3 vRay;
      varying vec3 vCentre;
      varying float vRadius;
      varying vec3 vColor;
      varying float vAway;
      varying float vNear;
      varying float vOpen;
      varying vec3 vOut;
      uniform vec3 centre;
      uniform float deep;
      #ifdef MOVING
        attribute float number;
        ${motionCode}
      #endif
      void main() {
        int kind = int(atom.w + 0.5);
        vec3 at = atom.xyz;
        #ifdef MOVING
          at += wayOf(int(number + 0.5), kind, at);
        #endif
        vRadius = radii[kind];
        vColor = colors[kind];
        vAway = length(atom.xyz);
        // The further below the surface, the more of the light others take. What faces out of the opening gets the most.
        vec2 from = centre.xy + at.xy;
        #ifdef SQUARE
          float out_ = max(abs(from.x), abs(from.y));
          vec2 slope = abs(from.x) > abs(from.y) ? vec2(sign(from.x), 0.0) : vec2(0.0, sign(from.y));
        #else
          float out_ = length(from);
          vec2 slope = from / max(out_, 1e-6);
        #endif
        vOpen = 1.0 - clamp((${OPENING_SLOPE.toFixed(6)} * out_ - centre.z - at.z) / deep, 0.0, 1.0);
        vOut = normalize(mat3(modelViewMatrix) * vec3(-${OPENING_SLOPE.toFixed(6)} * slope, 1.0));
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
      void main() {
        vec3 ray = normalize(vRay);
        float along = dot(ray, vCentre);
        float gap = length(vCentre - ray * along);
        float edge = clamp((vRadius - gap) / max(fwidth(gap), 1e-9) + 0.5, 0.0, 1.0);
        edge *= shown * vNear * (1.0 - smoothstep(0.75, 1.0, vAway / reach));
        if (edge < 0.05) discard;
        vec3 at = ray * (along - sqrt(max(vRadius * vRadius - gap * gap, 0.0)));
        vec3 normal = (at - vCentre) / vRadius;
        // How much of the open side can be seen from here: less further down, and hardly any from the side of a ball that lies on others.
        float open = mix(0.34, 1.0, vOpen * vOpen) * mix(0.42, 1.0, smoothstep(-0.7, 0.7, dot(normal, vOut)));
        float lit = 0.36 * open + 0.78 * max(dot(normal, light), 0.0) * mix(0.55, 1.0, open);
        vec3 middle = normalize(light - ray);
        float facing = clamp(dot(normal, -ray), 0.0, 1.0);
        float shine = 0.34 * pow(max(dot(normal, middle), 0.0), 70.0) + 0.06 * pow(max(dot(normal, middle), 0.0), 8.0) + 0.1 * pow(1.0 - facing, 4.0);
        vec3 seen = vColor * lit + shine * open;
        // What is further away than the middle fades a little, so that one can judge how far it is.
        seen *= 1.0 - 0.45 * smoothstep(0.35, 1.0, vAway / reach);
        gl_FragColor = vec4(seen, edge);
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
