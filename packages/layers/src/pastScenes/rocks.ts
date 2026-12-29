import { BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import { egg, joined, sculpt, without } from '../sculpt';
import { inAir, UNEVEN, type AirUniforms } from './air';
import { chance, rough, smooth } from './chance';
import { LEDGE, WALL, wallHigh } from './hearth';

/** Limestone: pale, in layers, with cracks, dark stains where water runs, and lichen. */
export const LIMESTONE = /* glsl */ `
  vec3 limestone(vec3 at, vec4 broad, vec4 lumps, vec4 crumbs, vec4 sand) {
    vec4 layers = grainAt(vec3(at.xy * 0.09, at.z * 0.62 + 0.05 * broad.x));
    vec3 stone = mix(vec3(0.27, 0.195, 0.125), vec3(0.47, 0.375, 0.265), clamp(0.5 + 0.75 * layers.x + 0.3 * lumps.x, 0.0, 1.0));
    stone = mix(stone, vec3(0.39, 0.215, 0.11), 0.6 * smoothstep(0.05, 0.6, broad.x + 0.4 * layers.x));
    stone *= 1.0 + 0.4 * crumbs.x + 0.32 * sand.x;
    stone *= mix(1.0, 0.5, smoothstep(0.12, 0.5, lumps.x - 0.3 * layers.x));
    return mix(stone, vec3(0.3, 0.29, 0.2) * (1.0 + 0.6 * sand.x), 0.55 * smoothstep(0.3, 0.55, grainAt(at * 0.7 + 0.4).x));
  }
`;
export const stoneLook = (air: AirUniforms): MeshStandardMaterial =>
  inAir(new MeshStandardMaterial({ roughness: 0.95 }), air, {
    fragmentTop: `${UNEVEN}${LIMESTONE}`,
    colour: /* glsl */ `
      float away = length(vStage - eye);
      vec4 broad = grainAt(vStage * 0.05 + 0.2);
      vec4 lumps = grainAt(vStage * 0.31);
      vec4 crumbs = grainAt(vStage * 1.7) * exp(-away / 40.0);
      vec4 sand = grainAt(vStage * 8.0) * exp(-away / 7.0);
      diffuseColor.rgb = limestone(vStage, broad, lumps, crumbs, sand);
      #ifdef USE_INSTANCING_COLOR
        diffuseColor.rgb *= vColor;
      #endif
      // Dust lies at its foot.
      diffuseColor.rgb *= 0.72 + 0.28 * smoothstep(0.0, 0.5, vStage.z - ${LEDGE.toFixed(1)} + 0.3 * lumps.x);`,
    normal: 'normal = uneven(normal, lumps.yzw * 0.018 + crumbs.yzw * 0.03 + sand.yzw * 0.024);',
  });

/** A stone with edges, about one metre across: what is left between a few planes, worn a little round. */
export function boulder(seed: number, flat: number, cell: number, edges = 15, worn = 0.12): BufferGeometry {
  const random = chance(seed);
  const planes = Array.from({ length: edges }, () => {
    const [turn, up] = [6.283 * random(), 2 * random() - 1];
    const off = Math.sqrt(1 - up * up);
    return [off * Math.cos(turn), off * Math.sin(turn), up, 0.36 + 0.13 * random()] as const;
  });
  const form = (x: number, y: number, z: number) => {
    const high = z / flat;
    // No side of it is ever open.
    let far = Math.hypot(x, y, high) - 0.55;
    for (const [a, b, c, d] of planes) far = -joined(-far, -(a * x + b * y + c * high - d), worn);
    return (far + 0.05 * (rough(x * 5 + 3, y * 5 + 3 * high, 3) - 0.5)) * Math.min(1, flat);
  };
  const { places, normals, faces } = sculpt(form, () => [1, 1, 1], [-0.62, -0.62, -0.62 * flat], [0.62, 0.62, 0.62 * flat], cell);
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(places, 3));
  shape.setAttribute('normal', new BufferAttribute(normals, 3));
  shape.setIndex(new BufferAttribute(faces, 1));
  return shape;
}

/**
 * A stone that somebody has worked on: all around its edge, blows have taken off flakes, and each has left a shallow hollow. It is so
 * long, wide and thick, and pointed at its upper end if it is to be.
 */
export function knapped(seed: number, [long, wide, thick]: readonly [number, number, number], cell: number, pointed = false): BufferGeometry {
  const random = chance(seed);
  const scars = Array.from({ length: pointed ? 26 : 24 }, (_, i) => {
    const turn = 2.4 * i + 0.5 * random();
    const side = i % 2 ? 1 : -1;
    // The hollow of a large ball that only just touches the stone.
    const size = wide * (0.55 + 0.6 * random());
    const off = 0.72 + 0.34 * random();
    const up = long * Math.sin(turn) * off;
    const narrow = pointed ? Math.sqrt(Math.max(0.05, 1 - Math.max(0, up / long))) : 1;
    const deep = thick * (0.08 + 0.4 * random());
    return [wide * Math.cos(turn) * off * narrow, side * (size + deep), up, size] as const;
  });
  const form = (x: number, y: number, z: number) => {
    const narrow = pointed ? Math.max(0.03, z > 0 ? 1 - (z / long) ** 1.6 : 1) : 1;
    let far = egg(x / Math.max(0.12, narrow), y / Math.max(0.35, narrow), z, wide, thick, long) * Math.max(0.35, narrow);
    for (const [a, b, c, r] of scars) far = without(far, Math.hypot(x - a, y - b, z - c) - r, 0.0006);
    return far;
  };
  const { places, normals, faces } = sculpt(form, () => [1, 1, 1], [-1.15 * wide, -1.25 * thick, -1.1 * long], [1.15 * wide, 1.25 * thick, 1.1 * long], cell);
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(places, 3));
  shape.setAttribute('normal', new BufferAttribute(normals, 3));
  shape.setIndex(new BufferAttribute(faces, 1));
  return shape;
}

/** The wall behind the fire: layers of rock, of which the hard ones stand out, and that leans over a little at its top. */
export function rockWall(air: AirUniforms, { along, up }: { along: number; up: number }): Mesh {
  const rows = up + 8;
  const places = new Float32Array(3 * (along + 1) * (rows + 1));
  const [from, to] = [WALL.from - 0.16, WALL.to + 0.16];
  for (let j = 0, i = 0; j <= rows; j++) {
    for (let k = 0; k <= along; k++, i++) {
      const turn = from + ((to - from) * k) / along;
      const high = wallHigh(turn);
      const t = Math.min(1, j / up);
      // The last rows go back over its top.
      const back = Math.max(0, j - up) / 8;
      const s = turn * WALL.off;
      const z = high * t;
      const level = z * 1.7 + 1.5 * rough(z * 0.8 + 3, 1.1, 2) + 0.7 * rough(s * 0.5, 3.3, 2) + 0.45 * rough(s * 1.9, z * 2.1 + 4, 3);
      const step = Math.floor(level);
      const hard = smooth(rough(step * 7.7 + 0.5, 1.5 + 0.35 * s, 2), 0.32, 0.7);
      const into = smooth(level - step, 0.0, 0.16) * smooth(level - step, 1, 0.8);
      const bulge = 0.5 * (rough(s * 0.45 + 8, z * 0.4, 3) - 0.5) + 0.3 * (rough(s * 1.7, z * 1.3 + 5, 4) - 0.5) + 0.09 * (rough(s * 7, z * 6 + 2, 2) - 0.5);
      const crack = 0.13 * smooth(Math.abs(rough(s * 0.62 + 0.12 * Math.sin(3 * z) + 2, 0.3 * z + 9, 2) - 0.5), 0.02, 0.004);
      const lean = 0.5 * smooth(t, 0.3, 0.95) * smooth(high, 1, 3);
      const off = WALL.off + 0.1 + bulge - 0.26 * hard * into * smooth(high, 0.2, 1.5) - lean + crack + (back > 0 ? 0.35 * back + 1.1 * back * back + lean * back : 0);
      places.set([off * Math.cos(turn), off * Math.sin(turn), LEDGE - 0.12 + (high + 0.14) * t + 0.1 * Math.sin(Math.PI * back) - 0.12 * back], 3 * i);
    }
  }
  const faces: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let k = 0; k < along; k++) {
      const [a, b, c, d] = [j * (along + 1) + k, j * (along + 1) + k + 1, (j + 1) * (along + 1) + k, (j + 1) * (along + 1) + k + 1];
      faces.push(a, c, b, b, c, d);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(places, 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  const mesh = new Mesh(shape, stoneLook(air));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
