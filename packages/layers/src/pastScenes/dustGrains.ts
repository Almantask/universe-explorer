import { BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Euler, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, Vector2, Vector3, type IUniform, type Material } from 'three';
import { sculpt } from '../sculpt';
import { inAir, UNEVEN, type AirUniforms } from './air';
import { ASHLAND, QUARTZ } from './ashland';
import { chance, mix, rough, smooth } from './chance';
import { glowsAround, type Glow } from './glow';
import { boulder } from './rocks';

/*
 * What the dust of that day is made of: beads of glass that were drops of molten rock, quartz with the stripes that only such a blow
 * makes, soot, coal in which the cells of the wood can still be seen, and flakes of burnt leaves. Their looks follow what is found in
 * the thin layer that is left of it. That so many lie side by side is made up.
 */

/** What every see-through grain needs to know: where a ray goes in, which way, and how the grain lies. */
const LIES = {
  vertexTop: 'varying vec3 vIn; varying vec3 vInto; varying vec3 vOut; varying mat3 vBack; varying float vOwn;',
  bend: /* glsl */ `
    mat3 lies = mat3(instanceMatrix);
    float grown = length(lies[0]);
    vBack = mat3(lies[0] / grown, lies[1] / length(lies[1]), lies[2] / length(lies[2]));
    vIn = position;
    vOut = normal;
    vInto = ((instanceMatrix * vec4(position, 1.0)).xyz - eyeAt) * vBack;
    vOwn = fract(sin(dot(instanceMatrix[3].xy, vec2(91234.7, 57351.3))) * 437.5);`,
  shared: 'uniform vec3 eyeAt;',
};
const INSIDE = /* glsl */ `
  varying vec3 vIn; varying vec3 vInto; varying vec3 vOut; varying mat3 vBack; varying float vOwn;
  ${glowsAround}
  float hashed(float at) { return fract(sin(at * 91.7) * 4375.5); }
  /** Out of it again, or thrown back at its far side. */
  vec3 leaving(vec3 inside, vec3 faces, float thick) {
    vec3 out_ = refract(inside, -faces, thick);
    return dot(out_, out_) < 0.01 ? reflect(inside, -faces) : out_;
  }
`;

/** Glass, dark and brown like that of a bottle, with bubbles in it. */
function glassLook(air: AirUniforms, glow: Glow): MeshStandardMaterial {
  return inAir(new MeshPhysicalMaterial({ roughness: 0.09, specularIntensity: 1 }), air, {
    ...LIES,
    uniforms: { ...(glow as unknown as Record<string, IUniform>), eyeAt: air.eye },
    fragmentTop: `${INSIDE}${UNEVEN}`,
    colour: 'vec3 tint = diffuseColor.rgb; float dusted = 0.0;',
    normal: /* glsl */ `
      vec3 into = normalize(vInto);
      vec3 skin = normalize(vOut);
      vec4 pits = grainAt(vIn * 0.9 + vOwn);
      vec4 fine = grainAt(vIn * 4.0 + vOwn);
      // Finer dust sticks to it, most of all on top.
      dusted = smoothstep(0.42, 0.75, 0.9 * fine.x + 0.8 * pits.x + 0.5 * (vBack * skin).z);
      vec3 inside = refract(into, normalize(skin + pits.yzw * 0.006), 1.0 / 1.52);
      float across = max(0.05, -2.0 * dot(inside, skin) * length(vIn));
      vec3 exit = vIn + inside * across;
      vec3 way = leaving(inside, normalize(exit), 1.52);
      vec3 seen = roundAbout(vStage, vBack * way);
      // Threads of another colour, where two melts never quite mixed.
      vec3 half_ = vIn + inside * across * 0.45;
      vec4 bent = grainAt(half_ * 0.12 + vOwn);
      float swirl = grainAt(vec3(half_.xy * 0.3 + bent.yz * 0.02, half_.z * 0.9 + bent.x)).x;
      vec3 swallows = tint * mix(0.75, 2.1, smoothstep(-0.15, 0.3, swirl));
      vec3 glass = seen * exp(-swallows * across);
      for (int i = 0; i < 7; i++) {
        float n = float(i) + 9.0 * vOwn;
        vec3 middle = (vec3(hashed(n), hashed(n + 3.3), hashed(n + 7.1)) - 0.5) * 1.15;
        float wide = 0.035 + 0.16 * pow(hashed(n + 1.7), 3.0);
        vec3 gap = middle - vIn;
        float along = dot(gap, inside);
        float off = length(gap - inside * along) / wide;
        if (off > 1.0 || along < 0.0 || along > across) continue;
        // A bubble turns light away at its rim, and lets it through in its middle.
        vec3 face = normalize(-inside * sqrt(1.0 - off * off) - (gap - inside * along) / wide);
        float glint = pow(max(dot(vBack * face, normalize(normalize(glowAt - vStage) - vBack * inside)), 0.0), 40.0);
        glass = mix(glass * 1.12, glass * 0.1, smoothstep(0.55, 0.96, off)) + vec3(1.0, 0.5, 0.2) * glows * 3.0 * glint * exp(-swallows * along);
      }
      vec3 faces = mat3(toStage) * normal;
      vec3 sight = normalize(vStage - eye);
      float bounce = 0.042 + 0.958 * pow(1.0 - max(dot(-sight, faces), 0.0), 5.0);
      totalEmissiveRadiance += (glass * (1.0 - bounce) + roundAbout(vStage, reflect(sight, faces)) * bounce) * (1.0 - dusted);
      diffuseColor.rgb = mix(vec3(0.004), vec3(0.3, 0.28, 0.26) * (1.0 + 0.6 * fine.x), dusted);
      roughnessFactor = mix(0.07, 1.0, dusted);
      normal = uneven(normal, vBack * (fine.yzw * 0.03 * dusted + pits.yzw * 0.004));`,
  });
}

/** Clear quartz, with thin planes through it in several directions, side by side, along which the blow has broken its lattice. */
function quartzLook(air: AirUniforms, glow: Glow): MeshStandardMaterial {
  return inAir(new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.14 }), air, {
    ...LIES,
    uniforms: { ...(glow as unknown as Record<string, IUniform>), eyeAt: air.eye },
    fragmentTop: /* glsl */ `${INSIDE}${UNEVEN}
      /** Thin planes of one direction. Each has its own strength, and they come and go. */
      float planes(vec3 at, vec3 way, float many, float own) {
        float s = dot(at, way) * many;
        float each = floor(s);
        float line = abs(fract(s) - 0.5) * 2.0;
        float soft = fwidth(s) * 2.0;
        float there = smoothstep(-0.12, 0.14, grainAt(at * 0.21 + own).x);
        return smoothstep(0.62 - soft, 0.9, line) * (0.25 + 0.75 * hashed(each + own)) * there * smoothstep(1.2, 0.4, soft);
      }`,
    normal: /* glsl */ `
      vec3 into = normalize(vInto);
      vec3 skin = normalize(vOut);
      vec4 chips = grainAt(vIn * 1.3 + vOwn);
      vec4 fine = grainAt(vIn * 6.0 + vOwn);
      vec3 inside = refract(into, normalize(skin + chips.yzw * 0.01), 1.0 / 1.54);
      float across = clamp(-1.3 * dot(inside, skin), 0.12, 1.1);
      vec3 way = leaving(inside, normalize(vIn + inside * across), 1.54);
      vec3 seen = roundAbout(vStage, vBack * way);
      vec3 stripes = vec3(0.0);
      for (int i = 0; i < 5; i++) {
        vec3 at = vIn + inside * across * (0.04 + 0.2 * float(i));
        float first = planes(at, normalize(vec3(0.42, 0.24, 0.88)), 30.0, 1.7);
        float second = planes(at, normalize(vec3(-0.78, 0.3, 0.55)), 24.0, 4.1);
        float third = planes(at, normalize(vec3(0.3, -0.9, 0.32)), 34.0, 7.9);
        stripes += (first * vec3(1.0, 0.97, 0.9) + 0.85 * second * vec3(0.9, 0.97, 1.0) + 0.55 * third) * exp(-0.75 * float(i));
      }
      // Clouds of tiny bubbles.
      float milky = smoothstep(-0.05, 0.4, grainAt((vIn + inside * 0.2) * 0.5 + vOwn).x);
      vec3 sight = normalize(vStage - eye);
      vec3 faces = mat3(toStage) * normal;
      float bounce = 0.045 + 0.955 * pow(1.0 - max(dot(-sight, faces), 0.0), 5.0);
      vec3 gathered = 0.55 * horizon + vec3(1.0, 0.5, 0.2) * glows * (0.34 + 0.5 * max(dot(normalize(glowAt - vStage), vBack * inside), 0.0));
      vec3 clear = seen * vec3(0.72, 0.72, 0.7) * (1.0 - 0.4 * milky) + gathered * (0.05 + 0.2 * milky) + gathered * stripes * 0.95;
      float dusted = smoothstep(0.7, 0.95, 0.9 * fine.x + 0.7 * chips.x + 0.45 * (vBack * skin).z);
      totalEmissiveRadiance += (clear * (1.0 - bounce) + roundAbout(vStage, reflect(sight, faces)) * bounce) * (1.0 - dusted);
      diffuseColor.rgb = mix(vec3(0.05), vec3(0.3, 0.28, 0.26), dusted);
      roughnessFactor = mix(0.12, 1.0, dusted);
      normal = uneven(normal, vBack * (chips.yzw * 0.012 + fine.yzw * 0.012));`,
  });
}

/** Something that light does not get into: crumbs, coal and soot. */
function crumbLook(air: AirUniforms, { rough: roughness, bumpy, spread }: { rough: number; bumpy: number; spread: number }): MeshStandardMaterial {
  return inAir(new MeshStandardMaterial({ vertexColors: true, roughness }), air, {
    vertexTop: 'varying vec3 vIn; varying mat3 vBack;',
    bend: 'vIn = position; vBack = mat3(normalize(instanceMatrix[0].xyz), normalize(instanceMatrix[1].xyz), normalize(instanceMatrix[2].xyz));',
    fragmentTop: `varying vec3 vIn; varying mat3 vBack;${UNEVEN}`,
    colour: /* glsl */ `
      vec4 lumps = grainAt(vIn * 0.5);
      vec4 fine = grainAt(vIn * 2.3);
      diffuseColor.rgb *= 1.0 + ${spread.toFixed(2)} * (0.6 * lumps.x + 0.5 * fine.x);`,
    normal: `normal = uneven(normal, vBack * (lumps.yzw * 0.03 + fine.yzw * 0.03) * ${bumpy.toFixed(2)});`,
  });
}

/** Thin ash that was a leaf: curled up, torn, and with its veins left. */
function flakeLook(air: AirUniforms): MeshStandardMaterial {
  return inAir(new MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: DoubleSide, alphaTest: 0.5, alphaToCoverage: true }), air, {
    vertexTop: 'varying vec2 vFlat; varying float vOwn;',
    bend: 'vFlat = uv * 2.0 - 1.0; vOwn = fract(sin(dot(instanceMatrix[3].xy, vec2(9123.7, 5735.3))) * 437.5);',
    fragmentTop: `varying vec2 vFlat; varying float vOwn;${UNEVEN}`,
    colour: /* glsl */ `
      vec4 broad = grainAt(vec3(vFlat * 0.16, vOwn));
      vec4 torn = grainAt(vec3(vFlat * 0.5, vOwn + 0.3));
      vec4 fine = grainAt(vec3(vFlat * 2.4, vOwn));
      // One vein along its middle, others to each side, and a net between them.
      float side = abs(vFlat.y + 0.05 * sin(3.0 * vFlat.x));
      float each = fract((vFlat.x + 0.62 * side) * 4.2);
      float veins = max(smoothstep(0.05, 0.015, side), smoothstep(0.075, 0.02, abs(each - 0.5)) * smoothstep(1.0, 0.1, side));
      float net = smoothstep(0.1, 0.02, abs(grainAt(vec3(vFlat * 1.35, vOwn + 0.6)).x)) * 0.6;
      veins = max(veins, net);
      float edge = length(vFlat * vec2(1.0, 1.0 + 0.4 * vFlat.x)) + 0.75 * torn.x + 0.4 * broad.x + 0.12 * fine.x;
      diffuseColor.a = smoothstep(0.88, 0.82, edge) * (1.0 - (1.0 - veins) * smoothstep(0.22, 0.34, torn.x + 0.5 * fine.x));
      vec3 grey = mix(vec3(0.24, 0.225, 0.21), vec3(0.46, 0.44, 0.42), clamp(0.5 + broad.x + 0.6 * fine.x, 0.0, 1.0));
      diffuseColor.rgb = mix(grey, vec3(0.05, 0.045, 0.042), 0.75 * smoothstep(0.0, 0.45, broad.x + 0.4 * torn.x)) * (1.0 + 0.35 * veins);`,
    through: 0.45,
    tinge: [1.2, 1, 0.8],
  });
}

const plain = (places: Float32Array<ArrayBuffer>, normals: Float32Array<ArrayBuffer>, faces: Uint32Array<ArrayBuffer>, colours?: Float32Array<ArrayBuffer>): BufferGeometry => {
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(places, 3));
  shape.setAttribute('normal', new BufferAttribute(normals, 3));
  shape.setAttribute('color', new BufferAttribute(colours ?? new Float32Array(places.length).fill(1), 3));
  shape.setIndex(new BufferAttribute(faces, 1));
  return shape;
};

/** A drop that set while it flew: with a tail, or with two heads. */
function drop(two: boolean, sides: number): BufferGeometry {
  const line = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const along = Math.cos(Math.PI * (1 - t));
    const round = Math.sqrt(Math.max(0, 1 - along * along));
    if (two) {
      const high = 1.55 * along;
      const head = Math.sqrt(Math.max(0, 0.56 ** 2 - (Math.abs(high) - 0.99) ** 2));
      return new Vector2(Math.max(0.0001, i === 0 || i === 40 ? 0 : Math.max(Math.abs(high) > 0.99 ? 0 : 0.2 + 0.34 * smooth(Math.abs(high), 0.15, 0.95), head)), high);
    }
    return new Vector2(Math.max(0.0001, 0.8 * round * (1 - 0.45 * smooth(along, 0, 1)) * (along > 0 ? (1 - along) ** 0.22 : 1)), along * (along > 0 ? 1.7 : 0.85) - 0.2);
  });
  return new LatheGeometry(line, sides).rotateX(Math.PI / 2);
}

/** Soot: tiny balls that stuck together wherever they met. */
function clump(seed: number, balls: number, detail: number): BufferGeometry {
  const random = chance(seed);
  const ball = new IcosahedronGeometry(1, detail);
  const from = ball.getAttribute('position');
  const all: { at: Vector3; size: number }[] = [{ at: new Vector3(), size: 0.17 }];
  while (all.length < balls) {
    // Rather onto one of the last, so that arms grow.
    const on = all[Math.floor(all.length * random() ** 0.6)]!;
    const size = 0.1 + 0.08 * random();
    const way = new Vector3(random() - 0.5, random() - 0.5, 0.8 * (random() - 0.5)).normalize();
    const at = on.at.clone().addScaledVector(way, 0.82 * (on.size + size));
    if (at.length() > 0.95 || all.some((other) => other.at.distanceTo(at) < 0.6 * (other.size + size))) continue;
    all.push({ at, size });
  }
  const count = from.count;
  const [places, normals, colours, faces] = [new Float32Array(3 * count * balls), new Float32Array(3 * count * balls), new Float32Array(3 * count * balls), new Uint32Array(count * balls)];
  all.forEach(({ at, size }, k) => {
    const dark = 0.35 + 0.65 * smooth(at.length(), 0.1, 0.8);
    for (let i = 0; i < count; i++) {
      const n = 3 * (k * count + i);
      places.set([at.x + size * from.getX(i), at.y + size * from.getY(i), at.z + size * from.getZ(i)], n);
      normals.set([from.getX(i), from.getY(i), from.getZ(i)], n);
      colours.set([dark, dark, dark], n);
      faces[k * count + i] = k * count + i;
    }
  });
  ball.dispose();
  return plain(places, normals, faces, colours);
}

/** A splinter of coal, whose broken ends show the cells that water once went up through. */
function coal(cell: number): BufferGeometry {
  const each = 0.098;
  const form = (x: number, y: number, z: number): number => {
    const box = Math.max(Math.abs(x) - 0.62 - 0.1 * (rough(5 * y + 3, 5 * z + 8, 3) - 0.5) - 0.12 * (y + 0.6 * z), Math.abs(y + 0.05 * Math.sin(4 * x)) - 0.4 - 0.05 * rough(3 * x, 4 * z, 2), Math.abs(z + 0.04 * x) - 0.3 - 0.06 * rough(3 * x + 5, 4 * y, 2));
    // Cells in rows, like bricks.
    const row = Math.round(z / (0.87 * each));
    const across = y / each + (row % 2 ? 0.5 : 0);
    const [off, up] = [(across - Math.round(across)) * each, z - row * 0.87 * each];
    const wide = 0.036 + 0.007 * Math.sin(12.3 * row + 7.7 * Math.round(across));
    return Math.max(box, wide - Math.max(Math.hypot(off, up), 0.93 * Math.max(Math.abs(up), Math.abs(off) * 0.87 + Math.abs(up) * 0.5)));
  };
  const { places, normals, colours, faces } = sculpt(form, (x, y, z) => {
    // Its ends are clean, and it is dark inside of the cells.
    const deep = smooth(0.62 + 0.12 * (y + 0.6 * z) - Math.abs(x), 0.0, 0.16);
    const outside = Math.max(Math.abs(y) - 0.4, Math.abs(z) - 0.3) > -0.05 ? 1 : 0;
    const shade = mix(1, 0.16, deep * (1 - outside));
    return [shade, shade, shade];
  }, [-0.8, -0.52, -0.44], [0.8, 0.52, 0.44], cell);
  return plain(places, normals, faces, colours);
}

/** A sheet that has curled up in the heat. */
export function curl(seed: number, parts: number): BufferGeometry {
  const random = chance(seed);
  const [bend, twist, wave] = [1.3 + 1.2 * random(), 0.8 * (random() - 0.5), 0.12 + 0.1 * random()];
  const [places, spots, faces]: [number[], number[], number[]] = [[], [], []];
  for (let j = 0; j <= parts; j++) {
    for (let i = 0; i <= parts; i++) {
      const [u, v] = [(2 * i) / parts - 1, (2 * j) / parts - 1];
      const turn = bend * v + twist * u;
      const off = 1 / bend;
      places.push(u, off * Math.sin(turn), off * (1 - Math.cos(turn)) + wave * Math.sin(3.1 * u + 2 * v) * (0.3 + 0.7 * Math.abs(u)) + 0.16 * u * u);
      spots.push((u + 1) / 2, (v + 1) / 2);
      if (i === parts || j === parts) continue;
      const at = j * (parts + 1) + i;
      faces.push(at, at + 1, at + parts + 2, at, at + parts + 2, at + parts + 1);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  shape.setAttribute('uv', new BufferAttribute(new Float32Array(spots), 2));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}

/** A seed: pointed at one end, with an edge around it. */
export function seed(): BufferGeometry {
  const shape = new SphereGeometry(1, 36, 24);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const narrow = 1 - 0.45 * smooth(x, 0, 1);
    at.setXYZ(i, x * 1.0, 0.62 * y * narrow * (1 + 0.1 * smooth(Math.abs(z), 0.2, 0)), 0.46 * z * narrow);
  }
  shape.computeVertexNormals();
  return shape;
}

/** A crumb of dust, of no shape in particular. */
function crumb(seed: number, detail: number): BufferGeometry {
  const shape = new IcosahedronGeometry(1, detail);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const off = 0.55 + 0.6 * rough(1.6 * x + seed, 1.6 * y + 2.1 * z, 2);
    at.setXYZ(i, off * x, off * y, 0.8 * off * z);
  }
  shape.computeVertexNormals();
  shape.setAttribute('color', new BufferAttribute(new Float32Array(3 * at.count).fill(1), 3));
  return shape;
}

interface Lying {
  at: readonly [number, number, number];
  size: number;
  turned: Quaternion;
  tint: Color;
}
function lying(shape: BufferGeometry, look: Material, all: readonly Lying[]): InstancedMesh {
  const mesh = new InstancedMesh(shape, look, all.length);
  const [place, size] = [new Vector3(), new Vector3()];
  all.forEach(({ at, size: wide, turned, tint }, i) => {
    mesh.setMatrixAt(i, new Matrix4().compose(place.set(...at), turned, size.setScalar(wide)));
    mesh.setColorAt(i, tint);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** The first few, which are looked at from close by, and all others. */
const parted = (all: readonly Lying[], first: number): (readonly Lying[])[] => {
  const near = [...all].sort((a, b) => Math.hypot(a.at[0], a.at[1]) - Math.hypot(b.at[0], b.at[1]));
  return [near.slice(0, first), near.slice(first)];
};

/** The ones that the view goes past: what, where, and how large, in thousandths of a metre. */
const HEROES = [
  ['bead', -1.55, 1.0, 1.2], ['tear', 1.75, 1.75, 0.95], ['twin', 0.35, 3.5, 0.72], ['bead', -3.4, 3.7, 1.35], ['bead', 3.5, 0.55, 0.62], ['bead', -0.55, 0.55, 0.3], ['bead', 4.9, 3.9, 1.0], ['bead', -2.9, 0.1, 0.42], ['tear', -5.6, 1.4, 0.7],
  ['coal', 2.9, 6.4, 3.4], ['coal', -6.6, 6.2, 3.0], ['flake', -0.9, 11, 6.5], ['flake', 9.5, 5.5, 5.5],
] as const;

/** All of it, around the middle of the stage. */
export function dustGrains(air: AirUniforms, glow: Glow, sparing: boolean): Group {
  const group = new Group();
  const random = chance(66);
  const any = () => new Quaternion().setFromEuler(new Euler(6.283 * random(), 6.283 * random(), 6.283 * random()));
  const flat = (much = 0.35) => new Quaternion().setFromEuler(new Euler(much * (random() - 0.5), much * (random() - 0.5), 6.283 * random()));
  const amber = () => new Color(0.35 + 0.35 * random(), 0.85 + 0.6 * random(), 2.0 + 1.6 * random()).multiplyScalar(0.55 + 0.75 * random());
  const all = { bead: [] as Lying[], tear: [] as Lying[], twin: [] as Lying[], quartz: [] as Lying[], coal: [] as Lying[], flake: [] as Lying[], soot: [] as Lying[], crumb: [] as Lying[], grit: [] as Lying[] };
  const taken: { x: number; y: number; wide: number }[] = [{ x: QUARTZ.at[0], y: QUARTZ.at[1], wide: 0.6 * QUARTZ.size }];
  /** Whether nothing else is there, and it is not where the view comes along. */
  const free = (x: number, y: number, wide: number, much = 0.8) =>
    !(Math.abs(x - 0.0001) < 0.0009 + 0.25 * Math.max(0, -y) + wide && y < 0.0001 + wide && y > -0.02 && wide > 0.00003 + 0.05 * Math.max(0, -y)) && !taken.some((other) => Math.hypot(other.x - x, other.y - y) < much * (other.wide + wide));
  const put = (kind: keyof typeof all, x: number, y: number, size: number, up: number, turned: Quaternion, tint: Color) => {
    all[kind].push({ at: [x, y, ASHLAND.high(x, y) + up * size], size, turned, tint });
    taken.push({ x, y, wide: kind === 'flake' ? 0.3 * size : 0.9 * size });
  };
  const grey = () => {
    const pick = random();
    return pick < 0.5 ? new Color(0.36, 0.34, 0.32).multiplyScalar(0.5 + 0.7 * random()) : pick < 0.75 ? new Color(0.04, 0.036, 0.034) : pick < 0.9 ? new Color(0.27, 0.18, 0.11).multiplyScalar(0.6 + 0.7 * random()) : new Color(0.5, 0.47, 0.42);
  };
  const quartz: Lying = { at: [QUARTZ.at[0], QUARTZ.at[1], ASHLAND.high(QUARTZ.at[0], QUARTZ.at[1]) + 0.4 * QUARTZ.size], size: QUARTZ.size, turned: new Quaternion().setFromEuler(new Euler(0.35, -0.2, 0.5)), tint: new Color(1, 1, 1) };
  all.quartz.push(quartz);
  for (const [kind, x, y, wide] of HEROES) {
    const size = (wide / 1000) * (kind === 'coal' ? 0.75 : 0.5);
    const lies = kind === 'coal' ? new Quaternion().setFromEuler(new Euler(0.25, -0.12, kind === 'coal' && x > 0 ? 2.2 : 0.6)) : kind === 'flake' ? flat(0.5) : kind === 'bead' ? any() : new Quaternion().setFromEuler(new Euler(1.45, 0.25, 6.283 * random()));
    put(kind, x / 1000, y / 1000, size, kind === 'coal' ? 0.34 : kind === 'flake' ? 0.02 : 0.72, lies, kind === 'bead' || kind === 'tear' || kind === 'twin' ? amber() : new Color(1, 1, 1));
  }
  /** As many on each ring as on the next that is twice as wide, so that there is always something as large as what one looks at. */
  const scatter = (many: number, from: number, to: number, each: (x: number, y: number, off: number) => void) => {
    for (let i = 0; i < many; i++) {
      const off = from * (to / from) ** random();
      const turn = 6.283 * random();
      each(off * Math.cos(turn), off * Math.sin(turn), off);
    }
  };
  const much = sparing ? 0.4 : 1;
  scatter(170 * much, 0.0015, 0.12, (x, y, off) => {
    const size = Math.max(0.0001, 0.011 * off) * (0.7 + 1.1 * random());
    if (size < 0.00085 && free(x, y, size)) put(random() < 0.8 ? 'bead' : random() < 0.6 ? 'tear' : 'twin', x, y, size, 0.7, any(), amber());
  });
  scatter(70 * much, 0.0007, 0.03, (x, y, off) => {
    const size = Math.max(0.00012, 0.012 * off) * (0.8 + 0.9 * random());
    if (size < 0.0006 && free(x, y, 0.5 * size)) put('quartz', x, y, size, 0.36, any(), new Color(1, 1, 1));
  });
  scatter(130 * much, 0.0006, 0.02, (x, y, off) => {
    const size = Math.max(0.00004, 0.02 * off) * (0.6 + 0.9 * random());
    if (size < 0.00025 && free(x, y, 0.7 * size)) put('soot', x, y, size, 0.62, any(), new Color(0.02, 0.02, 0.022));
  });
  scatter(260 * much, 0.012, 1.7, (x, y, off) => {
    const size = Math.max(0.0008, 0.016 * off) * (0.7 + 0.9 * random());
    if (size < 0.012 && free(x, y, 0.2 * size)) put('flake', x, y, size, 0.05, flat(0.7), new Color(1, 1, 1).multiplyScalar(0.7 + 0.5 * random()));
  });
  // The smallest go everywhere, and nothing makes way for them.
  scatter(4200 * much, 0.00015, 0.03, (x, y, off) => {
    const size = Math.max(0.000008, 0.021 * off) * (0.35 + 1.3 * random() ** 2);
    if (size < 0.0003 && free(x, y, size, 0.75)) all.crumb.push({ at: [x, y, ASHLAND.high(x, y) + 0.3 * size], size, turned: any(), tint: grey() });
  });
  scatter(1000 * much, 0.02, 2.2, (x, y, off) => {
    const size = 0.0075 * off * (0.25 + 1.2 * random() ** 2.5);
    if (size < 0.012) all.grit.push({ at: [x, y, ASHLAND.high(x, y) + 0.2 * size], size, turned: any(), tint: random() < 0.6 ? new Color(0.035, 0.032, 0.03) : grey() });
  });
  const [glass, stone, dull] = [glassLook(air, glow), crumbLook(air, { rough: 0.95, bumpy: 1, spread: 0.7 }), crumbLook(air, { rough: 0.7, bumpy: 0.5, spread: 0.5 })];
  const clear = quartzLook(air, glow);
  const burnt = crumbLook(air, { rough: 0.55, bumpy: 0.25, spread: 0.6 });
  for (const one of all.coal) one.tint = new Color(0.075, 0.07, 0.068);
  /** Up to how many metres away they are large enough to be seen. */
  const until = (metres: number, ...some: InstancedMesh[]) => {
    for (const mesh of some) mesh.userData.until = metres;
    group.add(...some);
  };
  until(3, lying(curl(7, sparing ? 7 : 10), flakeLook(air), all.flake), ...parted(all.grit, 120).map((some, i) => lying(crumb(8, i ? 0 : 1), stone, some)));
  until(0.5,
    ...parted(all.bead, 9).map((some, i) => lying(new SphereGeometry(1, ...(i || sparing ? ([14, 10] as const) : ([48, 30] as const))), glass, some)), lying(drop(false, sparing ? 14 : 26), glass, all.tear), lying(drop(true, sparing ? 14 : 26), glass, all.twin),
    ...parted(all.quartz, 1).map((some, i) => lying(boulder(29, 0.72, i || sparing ? 0.1 : 0.028, 12, 0.02), clear, some)),
  );
  // The shadow of a splinter with all of its cells is that of a box.
  const splinters = lying(coal(sparing ? 0.034 : 0.026), burnt, all.coal);
  splinters.castShadow = false;
  until(0.5, splinters, lying(new BoxGeometry(1.24, 0.8, 0.6), new MeshBasicMaterial({ colorWrite: false, depthWrite: false }), all.coal));
  until(0.16, ...parted(all.soot, 24).map((some, i) => lying(clump(4, sparing ? 26 : 46, i || sparing ? 0 : 1), dull, some)));
  until(0.2, ...parted(all.crumb, sparing ? 160 : 500).map((some, i) => lying(crumb(3, i ? 0 : 1), stone, some)));
  return group;
}
