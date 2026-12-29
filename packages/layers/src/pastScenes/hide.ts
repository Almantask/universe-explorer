import { BufferAttribute, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, UnsignedByteType, type BufferGeometry, type IUniform } from 'three';
import { inAir, type AirUniforms } from './air';
import { chance } from './chance';

/** Scales side by side, which go on over the edges: how steep they are, how high, and a number that each has for itself. */
export function scaleSheet(size: number, across = 26): DataTexture {
  const random = chance(77);
  const seeds = Array.from({ length: across * across }, () => [0.12 + 0.76 * random(), 0.12 + 0.76 * random(), random(), 0.82 + 0.36 * random()] as const);
  const [high, own] = [new Float32Array(size * size), new Float32Array(size * size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [u, v] = [((x + 0.5) / size) * across, ((y + 0.5) / size) * across];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      let [first, second, mine] = [9, 9, 0];
      for (let b = j - 1; b <= j + 1; b++) {
        for (let a = i - 1; a <= i + 1; a++) {
          const seed = seeds[((b + across) % across) * across + ((a + across) % across)]!;
          const far = Math.hypot(a + seed[0] - u, b + seed[1] - v) * seed[3];
          if (far < first) [second, first, mine] = [first, far, seed[2]];
          else if (far < second) second = far;
        }
      }
      // A low dome with a furrow around it.
      const edge = Math.min(1, (second - first) / 0.42);
      high[y * size + x] = Math.sqrt(edge * (2 - edge)) * (0.75 + 0.25 * mine);
      own[y * size + x] = mine;
    }
  }
  const data = new Uint8Array(4 * size * size);
  const at = (x: number, y: number) => high[((y + size) % size) * size + ((x + size) % size)]!;
  // How much higher it gets over one scale.
  const steep = size / across / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const slopes = [at(x + 1, y) - at(x - 1, y), at(x, y + 1) - at(x, y - 1)].map((slope) => 127.5 + 127.5 * Math.max(-1, Math.min(1, (slope * steep) / 5)));
      data.set([slopes[0]!, slopes[1]!, 255 * at(x, y), 255 * own[y * size + x]!], 4 * (y * size + x));
    }
  }
  const sheet = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  Object.assign(sheet, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return sheet;
}

export interface HideOptions {
  /** Where its ribs are, how far they reach, and which way the folds of its neck run, by how far along the body they are. */
  ribs?: { at: readonly [number, number, number]; reach: readonly [number, number, number] };
  neck?: { from: number; to: number; way: readonly [number, number, number] };
  /** How large its scales are beside those of a long-necked dinosaur. */
  scales?: number;
  /** Whether those on its head are as large as the others. */
  even?: boolean;
  /** Whether it has horns and a beak, where the last number of its skin says so. */
  horn?: boolean;
  /** Whether short fur covers it, but for where the last number of its skin says that it is bald. */
  fuzz?: boolean;
  /** How much dust is on it. */
  dust?: number;
  /** How many times as fine all of it is, for a smaller animal. */
  fine?: number;
  /** From 0 to 1, how wet it is. */
  wet?: IUniform<number>;
}
const vec3 = (all: readonly number[]) => `vec3(${all.map((one) => one.toFixed(3)).join(', ')})`;

/** The skin of a large animal: scales, folds where it bends, and dust. It breathes with its ribs. */
export function hide(sheet: DataTexture, air: AirUniforms, own: { breath: IUniform<number> }, { ribs = { at: [0.7, 0, 4.35], reach: [2.3, 1.7, 1.5] }, neck = { from: 11, to: 15, way: [0.45, 0, 0.89] }, scales = 1, even = false, horn = false, fuzz = false, dust = 1, fine = 1, wet }: HideOptions = {}): MeshStandardMaterial {
  const size = (at: number) => (at / scales).toFixed(4);
  return inAir(new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), air, {
    uniforms: { scaleSheet: { value: sheet }, ...own, ...(wet ? { wet } : {}) },
    vertexTop: /* glsl */ `
      attribute vec4 skin;
      uniform float breath;
      varying vec4 vSkin;
      varying vec3 vRest;
      varying vec3 vRestNormal;
      varying mat3 vTurn;`,
    bend: /* glsl */ `
      vSkin = skin;
      vRest = position${fine === 1 ? '' : ` * ${fine.toFixed(2)}`};
      vRestNormal = normal;
      #ifdef USE_SKINNING
        vTurn = normalMatrix * mat3(skinMatrix);
      #else
        vTurn = normalMatrix;
      #endif
      vec3 ribs = (position - ${vec3(ribs.at)}) / ${vec3(ribs.reach)};
      transformed += normal * breath * exp(-dot(ribs, ribs)) * step(0.0, 0.2 + abs(normal.y) - normal.z);`,
    fragmentTop: /* glsl */ `
      uniform sampler2D scaleSheet;
      ${wet ? 'uniform float wet;' : ''}
      varying vec4 vSkin;
      varying vec3 vRest;
      varying vec3 vRestNormal;
      varying mat3 vTurn;
      vec3 bumps;
      /** Lays the sheet onto the skin from three sides. Adds how steep it is to \`bumps\`, and gives how high it is and the number of a scale. */
      vec2 scalesAt(float size, float much, vec3 side) {
        vec4 a = texture2D(scaleSheet, vRest.yz * size);
        vec4 b = texture2D(scaleSheet, vRest.xz * size + 0.37);
        vec4 c = texture2D(scaleSheet, vRest.xy * size + 0.71);
        vec2 sa = a.xy * 2.0 - 1.0, sb = b.xy * 2.0 - 1.0, sc = c.xy * 2.0 - 1.0;
        bumps += much * (side.x * vec3(0.0, sa) + side.y * vec3(sb.x, 0.0, sb.y) + side.z * vec3(sc, 0.0));
        return side.x * a.zw + side.y * b.zw + side.z * c.zw;
      }`,
    colour: /* glsl */ `
      bumps = vec3(0.0);
      vec3 side = pow(abs(normalize(vRestNormal)), vec3(5.0));
      side /= side.x + side.y + side.z;
      vec2 small = scalesAt(${even ? size(1.3) : `mix(${size(1.05)}, ${size(2.3)}, vSkin.w)`}, 0.62, side);
      vec2 large = scalesAt(${size(0.27)}, 0.32 * (1.0 - vSkin.w), side);
      // Folds run around the neck and the tail, and across the knees.
      float around = vRest.y * 0.9 + vRest.z * 0.12;
      vec4 wide = grainAt(vec3(vSkin.x * 1.25, around * 0.32, 3.1));
      vec4 fine = grainAt(vec3(vSkin.x * 4.4, around * 0.9, 7.7));
      vec4 knee = grainAt(vec3(vRest.xy * 0.55, vRest.z * 2.1));
      vec4 kneeFine = grainAt(vec3(vRest.xy * 1.4, vRest.z * 6.3));
      vec4 lumps = grainAt(vRest * 0.31);
      vec3 along = normalize(mix(vec3(1.0, 0.0, 0.0), ${vec3(neck.way)}, smoothstep(${neck.from.toFixed(2)}, ${neck.to.toFixed(2)}, vSkin.x)));
      bumps += along * vSkin.y * (wide.y * 0.055 + fine.y * 0.03);
      bumps += vec3(0.0, 0.0, 1.0) * vSkin.z * (knee.w * 0.05 + kneeFine.w * 0.03);
      bumps += lumps.yzw * 0.016 * (1.0 - vSkin.w);
      ${horn ? 'bumps = mix(bumps, 0.25 * lumps.yzw * 0.016 + 0.012 * grainAt(vRest * vec3(1.4, 9.0, 9.0)).yzw, vSkin.w); small = mix(small, vec2(0.85, 0.5), vSkin.w);' : ''}
      ${fuzz ? `
        // Hairs lie along the body, in tufts.
        float hairy = 1.0 - vSkin.w;
        vec4 tufts = grainAt(vRest * vec3(1.6, 5.0, 5.0));
        vec4 hairs = grainAt(vRest * vec3(5.0, 26.0, 26.0) + tufts.x);
        bumps = mix(bumps, tufts.yzw * vec3(0.4, 1.0, 1.0) * 0.035 + hairs.yzw * vec3(0.2, 1.0, 1.0) * 0.045, hairy);
        small = mix(small, vec2(0.7 + 0.9 * hairs.x + 0.5 * tufts.x, 0.5), hairy);` : ''}
      float furrow = vSkin.y * (max(0.0, -wide.x) + 0.8 * max(0.0, -fine.x)) + vSkin.z * (max(0.0, -knee.x) + 0.8 * max(0.0, -kneeFine.x));
      diffuseColor.rgb *= (0.62 + 0.4 * small.x) * (0.82 + 0.34 * small.y) * (0.9 + 0.18 * large.y) * (1.0 - 0.45 * min(1.0, furrow));
      // Dust stays where it settles: on top, and between the scales.
      float dust = smoothstep(-0.1, 0.5, lumps.x) * (0.35 + 0.65 * smoothstep(0.0, 0.9, normalize(vRestNormal).z)) * (1.0 - 0.5 * small.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.2, 0.125) * (0.3 + 1.4 * dot(vColor.rgb, vec3(0.6))), ${(0.4 * dust).toFixed(3)} * dust);
      ${wet ? 'diffuseColor.rgb *= 1.0 - 0.35 * wet;' : ''}`,
    rough: `roughnessFactor = mix(0.94, 0.6, small.x * (1.0 - 0.7 * dust));${wet ? ' roughnessFactor = mix(roughnessFactor, 0.16 + 0.2 * (1.0 - small.x), wet);' : ''}`,
    normal: /* glsl */ `
      vec3 rest = normalize(vRestNormal);
      normal = normalize(vTurn * normalize(rest - (bumps - rest * dot(bumps, rest)))) * (gl_FrontFacing ? 1.0 : -1.0);`,
  });
}

/** An eye, looking along x: an iris that catches the light, and a wet shine. `iris` is its colour, and `slit` how narrow its pupil is. */
export function eyeLook(air: AirUniforms, { iris = [0.3, 0.15, 0.045], slit = 0.82 }: { iris?: readonly [number, number, number]; slit?: number } = {}): MeshStandardMaterial {
  return inAir(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.06 }), air, {
    vertexTop: 'varying vec3 vEye;',
    bend: 'vEye = position;',
    fragmentTop: 'varying vec3 vEye;',
    colour: /* glsl */ `
      vec3 ball = normalize(vEye);
      float off = length(ball.yz);
      float rays = grainAt(vec3(atan(ball.z, ball.y) * 2.2, off * 1.5, 0.3)).x + 0.6 * grainAt(vec3(atan(ball.z, ball.y) * 7.0, off * 2.0, 4.3)).x;
      float pupil = smoothstep(0.0, 0.07, length(ball.yz * vec2(${Math.max(1, 0.82 / slit).toFixed(2)}, ${Math.min(0.82, 0.62 + 0.24 * slit).toFixed(2)})) - 0.36);
      vec3 iris = mix(${vec3(iris)}, ${vec3(iris.map((part) => part * 0.25))}, smoothstep(0.38, 0.76, off) - 0.6 * rays);
      diffuseColor.rgb = mix(vec3(0.004), iris, pupil) * smoothstep(0.86, 0.66, off) + vec3(0.012) * smoothstep(0.66, 0.86, off);`,
  });
}

/** A lid has the skin of the rest, but no bones. */
export function dressLid(shape: BufferGeometry, colour: readonly [number, number, number]): void {
  const count = shape.getAttribute('position').count;
  const [colours, skin, bones, weights] = [new Float32Array(3 * count), new Float32Array(4 * count), new Uint8Array(4 * count), new Float32Array(4 * count)];
  for (let i = 0; i < count; i++) {
    colours.set(colour, 3 * i);
    skin.set([18, 0.4, 0, 1], 4 * i);
    weights[4 * i] = 1;
  }
  shape.setAttribute('color', new BufferAttribute(colours, 3));
  shape.setAttribute('skin', new BufferAttribute(skin, 4));
  shape.setAttribute('skinIndex', new BufferAttribute(bones, 4));
  shape.setAttribute('skinWeight', new BufferAttribute(weights, 4));
}
