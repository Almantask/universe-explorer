import { Color, DoubleSide, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry } from 'three';
import { inAir, UNEVEN, type AirUniforms, type Painted } from './air';
import { chance, mix, rough, smooth } from './chance';
import { Model, tinted, type Own, type Point, type Tint } from './forms';

/*
 * What grew on the floor of the sea half a billion years ago: sponges of many kinds, reefs of cups that only lived
 * then, animals on stalks, and seaweed. In metres, with their feet at 0 and growing up along z.
 */

/** What the wall of something looks like: smooth, a net, a wall with ribs and pores, or one of thin crossed needles. */
const [SMOOTH, NET, PORES, NEEDLES] = [0, 1, 2, 3];
const TURN = 2 * Math.PI;

type Making = (model: Model, random: () => number, fine: number) => void;
const made = (seed: number, make: Making) => (fine: number): BufferGeometry => {
  const model = new Model();
  make(model, chance(seed), fine);
  return model.geometry();
};
/** How many pieces something is made of. The plainest ones, for far away, have half as many as is ever needed close by. */
const count = (much: number, fine: number, least: number) => Math.max(fine < 0.2 ? Math.max(1, Math.ceil(least / 2)) : fine < 0.4 ? Math.ceil(least * 0.7) : least, Math.round(much * fine));

/** One cup of the reef: a wall within a wall, with ribs between them. */
function cup(model: Model, fine: number, { at, lean, round, high, wide, ribs, colour }: { at: Point; lean: number; round: number; high: number; wide: number; ribs: number; colour: Tint }): void {
  const [dx, dy] = [Math.cos(round), Math.sin(round)];
  const pale: Tint = tinted(colour, [0.9, 0.78, 0.6], 0.35);
  const wall = (out: number) => (u: number, v: number): Point => {
    const turn = TURN * v;
    const wavy = 1 + 0.07 * Math.sin(3 * turn + 5 * u + round) * u + 0.035 * Math.sin(5 * turn - 3 * u);
    const rib = 1 + 0.035 * Math.cos(ribs * turn);
    const lines = 1 + 0.02 * Math.sin(u * 31 + 2 * Math.sin(turn));
    const r = wide * (0.1 + 0.9 * u ** 0.72) * wavy * rib * lines * out;
    const bent = lean * high * u * u;
    return [at[0] + dx * bent + r * Math.cos(turn), at[1] + dy * bent + r * Math.sin(turn), at[2] + high * (u - 0.03) + 0.06 * high * Math.sin(2 * turn + round) * u ** 3];
  };
  const [outer, inner] = [wall(1), wall(0.7)];
  const sides = count(ribs * 4, fine, 11);
  const rows = count(16, fine, 4);
  model.sheet({ parts: [rows, sides], round: true, at: outer, colour: (u) => tinted(tinted([0.3, 0.24, 0.18], colour, smooth(u, 0, 0.3)), pale, smooth(u, 0.8, 1)), own: (u) => [PORES, u, 0.4 + 0.6 * smooth(u, 0, 0.35), 0], spots: [high * 60, ribs] });
  model.sheet({
    parts: [fine < 0.5 ? 1 : 2, sides], round: true, colour: pale, own: [SMOOTH, 1, 1, 0],
    at: (u, v) => {
      const [a, b] = [outer(1, v), inner(1, v)];
      return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u) + 0.05 * wide * Math.sin(Math.PI * u) + (Math.cos(ribs * TURN * v) > 0 ? 0.025 * wide * Math.sin(Math.PI * u) : 0)];
    },
  });
  model.sheet({ parts: [count(8, fine, 2), sides], round: true, inside: true, at: (u, v) => inner(1 - 0.75 * u, v), colour: (u) => tinted(pale, tinted(colour, [0.05, 0.03, 0.03], 0.85), smooth(u, 0, 0.7)), own: (u) => [PORES, 1 - u, 1 - 0.8 * u, 0], spots: [high * 45, ribs] });
}

/** Some cups that have grown out of each other. */
const cups = (seed: number, many: number, colour: Tint) =>
  made(seed, (model, random, fine) => {
    for (let i = 0; i < (fine < 0.2 ? Math.min(3, many) : many); i++) {
      const round = (TURN * (i + 0.6 * random())) / many;
      const off = many === 1 ? 0 : 0.055 + 0.03 * random();
      const size = 0.65 + 0.6 * random();
      cup(model, fine, { at: [off * Math.cos(round), off * Math.sin(round), 0], lean: many === 1 ? 0.15 : 0.45 + 0.3 * random(), round, high: 0.15 * size, wide: 0.052 * size, ribs: 16 + Math.floor(6 * random()), colour: tinted(colour, [1, 0.95, 0.85], 0.25 * random()) });
    }
  });

/** Tall thin vases, that stand together and are open at the top. */
const vases = (seed: number, many: number, high: number, wide: number, colour: Tint) =>
  made(seed, (model, random, fine) => {
    for (let i = 0; i < many; i++) {
      const round = (TURN * (i + 0.5 * random())) / many;
      const [long, off, lean] = [high * (0.55 + 0.6 * random()), wide * (many === 1 ? 0 : 0.9 + 0.7 * random()), 0.12 + 0.2 * random()];
      const [dx, dy] = [Math.cos(round), Math.sin(round)];
      const at = (out: number) => (u: number, v: number): Point => {
        const turn = TURN * v;
        const r = wide * (0.35 + 0.65 * Math.sin(Math.PI * (0.12 + 0.62 * u))) * (1 + 0.04 * Math.sin(u * 22 + 3 * Math.sin(turn))) * (0.8 + 0.4 * (long / high)) * out * (1 + 0.12 * smooth(u, 0.9, 1));
        const bent = off + lean * long * u * u;
        return [dx * bent + r * Math.cos(turn), dy * bent + r * Math.sin(turn), long * (u - 0.02) + (u > 0.97 ? 0.012 * Math.sin(9 * turn) * long : 0)];
      };
      const [sides, rows] = [count(18, fine, 7), count(18, fine, 5)];
      const gives = (u: number) => 0.05 * long * u * u;
      model.sheet({ parts: [rows, sides], round: true, at: at(1), colour: (u) => tinted(tinted(colour, [0.3, 0.22, 0.14], 0.6), tinted(colour, [1, 1, 0.9], 0.3 * u), smooth(u, 0, 0.35)), own: (u) => [NEEDLES, u, 0.45 + 0.55 * u, gives(u)], spots: [long * 90, 14] });
      model.sheet({ parts: [count(6, fine, 2), sides], round: true, inside: true, at: (u, v) => at(0.86)(1 - 0.5 * u, v), colour: (u) => tinted(colour, [0.04, 0.03, 0.02], 0.35 + 0.6 * u), own: (u) => [SMOOTH, 1 - u, 0.8 - 0.6 * u, gives(1 - 0.5 * u)] });
      model.sheet({ parts: [1, sides], round: true, at: (u, v) => { const [a, b] = [at(1)(1, v), at(0.86)(1, v)]; return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)]; }, colour: tinted(colour, [1, 1, 0.92], 0.5), own: [SMOOTH, 1, 1, gives(1)] });
    }
  });

/** Fingers that branch, with a wall like a net, or with long needles all over. */
const fingers = (seed: number, high: number, thick: number, colour: Tint, needles: boolean) =>
  made(seed, (model, random, fine) => {
    const grow = (from: Point, round: number, steep: number, long: number, wide: number, left: number) => {
      const line: { at: Point; thick: number }[] = [];
      let [x, y, z, way] = [...from, steep];
      const pieces = 5;
      for (let i = 0; i <= pieces; i++) {
        const t = i / pieces;
        line.push({ at: [x, y, z], thick: i === pieces ? 0 : wide * (0.82 + 0.3 * Math.sin(Math.PI * t) + 0.12 * random()) });
        way += 0.35 * (Math.PI / 2 - way) * 0.6;
        [x, y, z] = [x + (long / pieces) * Math.cos(round) * Math.cos(way), y + (long / pieces) * Math.sin(round) * Math.cos(way), z + (long / pieces) * Math.sin(way)];
      }
      const [low, up] = [from[2] / high, z / high];
      model.tube(line, { parts: count(14, fine, 5), sides: count(12, fine, 5), colour: (u) => tinted(tinted(colour, [0.18, 0.1, 0.06], 0.55), tinted(colour, [1, 0.95, 0.85], 0.35), mix(low, up, u)), own: (u) => [needles ? SMOOTH : NET, u, 0.4 + 0.6 * mix(low, up, u), 0.045 * high * mix(low, up, u) ** 2], spots: [long * 110, 9] });
      if (needles && fine > 0.2) {
        for (let k = 0; k < count(26, fine, 7); k++) {
          const t = 0.08 + 0.9 * random();
          const i = Math.min(pieces - 1, Math.floor(t * pieces));
          const at = line[i]!.at.map((part, axis) => mix(part, line[i + 1]!.at[axis]!, t * pieces - i)) as unknown as Point;
          const [turn, up2, reach] = [TURN * random(), 0.3 + 0.6 * random(), wide * (2.6 + 1.6 * random())];
          const tip: Point = [at[0] + reach * Math.cos(turn) * Math.cos(up2), at[1] + reach * Math.sin(turn) * Math.cos(up2), at[2] + reach * Math.sin(up2)];
          model.tube([{ at, thick: 0.09 * wide }, { at: tip, thick: 0 }], { parts: 1, sides: 3, colour: [0.95, 0.9, 0.75], own: [SMOOTH, 1, 1, 0.045 * high * (at[2] / high) ** 2] });
        }
      }
      if (left === 0) return;
      const branches = left > 1 ? 3 : 2;
      for (let b = 0; b < branches; b++) {
        const t = 0.35 + (0.55 * (b + random())) / branches;
        const i = Math.min(pieces - 1, Math.floor(t * pieces));
        grow(line[i]!.at, round + (b % 2 ? 1 : -1) * (0.7 + 0.9 * random()), Math.max(0.35, steep - 0.75), long * (0.55 + 0.25 * random()), wide * 0.86, left - 1);
      }
    };
    const stems = needles ? 2 : 3;
    for (let i = 0; i < stems; i++) grow([0, 0, -0.01], (TURN * (i + 0.6 * random())) / stems, 1.15, high * (0.7 + 0.2 * random()), thick * (fine < 0.2 ? 1.5 : 1), fine < 0.2 ? 1 : 2);
  });

/** A flat shield that lies on the mud, on long needles like a pincushion that someone has sat on. */
const shield = made(41, (model, random, fine) => {
  model.sheet({ parts: [count(6, fine, 3), count(28, fine, 10)], round: true, at: (u, v) => { const r = 0.05 * u; return [r * Math.cos(-TURN * v), r * Math.sin(-TURN * v), 0.022 * (1 - u * u) + 0.004]; }, colour: (u) => tinted([0.85, 0.72, 0.35], [0.5, 0.36, 0.15], u), own: (u) => [NEEDLES, u, 1, 0], spots: [5, 22] });
  const many = count(44, fine, 14);
  for (let i = 0; i < many; i++) {
    const turn = (TURN * (i + 0.6 * random())) / many;
    const long = 0.07 + 0.055 * random();
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    model.tube([{ at: [0.022 * c, 0.022 * s, 0.018], thick: 0.0011 }, { at: [(0.022 + long * 0.6) * c, (0.022 + long * 0.6) * s, 0.012], thick: 0.0009 }, { at: [(0.022 + long) * c, (0.022 + long) * s, 0.003], thick: 0 }], { parts: 2, sides: 3, colour: [0.95, 0.86, 0.6], own: [SMOOTH, 1, 1, 0] });
  }
});

/** Something like a cactus: a soft bag, with small stars of thorns all over. */
const thorny = made(43, (model, random, fine) => {
  const [high, wide] = [0.13, 0.034];
  const at = (u: number, turn: number, out = 0): Point => {
    const r = wide * Math.sin(Math.PI * (0.1 + 0.82 * u)) ** 0.75 * (1 + 0.06 * Math.sin(5 * turn)) + out;
    return [r * Math.cos(turn) + 0.02 * u * u, r * Math.sin(turn), high * u - 0.004 + out * (u - 0.5)];
  };
  model.sheet({ parts: [count(16, fine, 6), count(24, fine, 8)], round: true, at: (u, v) => at(u, TURN * v), colour: (u) => tinted([0.42, 0.22, 0.2], [0.86, 0.55, 0.42], u), own: (u) => [SMOOTH, u, 0.45 + 0.55 * u, 0.004 * u], spots: [20, 20] });
  const many = fine < 0.2 ? 0 : count(90, fine, 22);
  for (let i = 0; i < many; i++) {
    const [u, turn] = [(i + 0.5) / many, i * 2.39996];
    const foot = new Vector3(...at(u, turn));
    const out = new Vector3(Math.cos(turn), Math.sin(turn), u - 0.4).normalize();
    const side = new Vector3(-Math.sin(turn), Math.cos(turn), 0);
    const other = new Vector3().crossVectors(out, side);
    const rays = fine > 0.6 ? 5 : 3;
    for (let k = 0; k < rays; k++) {
      const spin = (TURN * k) / rays + random();
      const tip = foot.clone().addScaledVector(out, 0.0055).addScaledVector(side, 0.0095 * Math.cos(spin)).addScaledVector(other, 0.0095 * Math.sin(spin));
      model.tube([{ at: foot.toArray() as unknown as Point, thick: 0.0011 }, { at: tip.toArray() as unknown as Point, thick: 0 }], { parts: 1, sides: 3, colour: [0.98, 0.92, 0.8], own: [SMOOTH, 1, 1, 0.004 * u] });
    }
  }
});

/** An early cousin of the starfish: a cup of small plates on a stalk, with arms that wind like corkscrews. */
const stalked = made(47, (model, random, fine) => {
  const high = 0.075;
  model.tube([{ at: [0, 0, -0.004], thick: 0.006 }, { at: [0.003, 0, 0.03], thick: 0.0042 }, { at: [0, 0.002, high * 0.6], thick: 0.0062 }, { at: [0, 0, high * 0.8], thick: 0.0125 }, { at: [0, 0, high], thick: 0.0115 }, { at: [0, 0, high * 1.07], thick: 0 }], { parts: count(20, fine, 8), sides: count(14, fine, 6), colour: (u) => tinted([0.62, 0.4, 0.3], [0.95, 0.76, 0.52], u), own: (u) => [PORES, u, 0.5 + 0.5 * u, 0.01 * u * u], spots: [9, 8] });
  const arms = fine > 0.5 ? 9 : fine > 0.2 ? 5 : 0;
  for (let i = 0; i < arms; i++) {
    const [round, winds] = [(TURN * (i + 0.4 * random())) / arms, i % 2 ? 1 : -1];
    const line = Array.from({ length: 13 }, (_, k): { at: Point; thick: number } => {
      const t = k / 12;
      const [r, curl] = [0.01 + 0.03 * t ** 0.8, winds * t * 11];
      return { at: [r * Math.cos(round) + 0.0055 * t * Math.cos(curl), r * Math.sin(round) + 0.0055 * t * Math.sin(curl), high + 0.062 * t], thick: k === 12 ? 0 : 0.0017 * (1 - 0.55 * t) };
    });
    model.tube(line, { parts: count(30, fine, 9), sides: fine > 0.6 ? 5 : 3, colour: (u) => tinted([0.95, 0.72, 0.5], [1, 0.9, 0.78], u), own: (u) => [SMOOTH, 1, 1, 0.01 + 0.012 * u] });
  }
});

/** Seaweed: thin ribbons that go with the water, forked or full of holes. */
const weed = (seed: number, many: number, long: number, wide: number, colour: Tint) =>
  made(seed, (model, random, fine) => {
    for (let i = 0; i < (fine < 0.2 ? many / 2 : many); i++) {
      const [round, lean, size, twist] = [TURN * random(), 0.12 + 0.5 * random(), long * (0.5 + 0.6 * random()), 3 * (random() - 0.5)];
      const [dx, dy] = [Math.cos(round), Math.sin(round)];
      model.sheet({
        parts: [count(9, fine, 4), 2],
        at: (u, v) => {
          const out = 0.01 + size * lean * u ** 1.5;
          const turn = round + 1.6 + twist * u;
          const w = wide * (v - 0.5) * (0.35 + 1.2 * Math.sin(Math.PI * (0.1 + 0.88 * u))) * (1 + 0.25 * Math.sin(u * 23 + i));
          return [dx * out + Math.cos(turn) * w, dy * out + Math.sin(turn) * w, size * (u - 0.12 * u * u) - 0.004 + 0.14 * wide * Math.sin(u * 17 + 9 * v)];
        },
        colour: (u, v) => tinted(tinted(colour, [0.02, 0.02, 0.02], 0.5), colour, 0.3 + 0.7 * u * (1 - 0.4 * Math.abs(v - 0.5))),
        own: (u) => [SMOOTH, u, 0.35 + 0.65 * u, 0.16 * size * u ** 1.4],
      });
    }
  });

/** Small shells that lie open to the water. */
const shells = made(53, (model, random, fine) => {
  for (let i = 0; i < (fine < 0.2 ? 2 : 5); i++) {
    const [x, y, round, size, up] = [0.05 * (random() - 0.5), 0.05 * (random() - 0.5), TURN * random(), 0.007 + 0.007 * random(), 0.25 + 0.5 * random()];
    for (const half of [1, -0.25]) {
      model.sheet({
        parts: [count(8, fine, 3), count(12, fine, 6)],
        at: (u, v) => {
          const [angle, r] = [Math.PI * (v - 0.5) * 1.25, size * u];
          const [a, b, c] = [r * Math.cos(angle), r * Math.sin(angle), size * 0.42 * Math.sin(Math.PI * 0.5 * (1 - u * u)) * half];
          const [a2, c2] = [a * Math.cos(up * half) - c * Math.sin(up * half), a * Math.sin(up * half) + c * Math.cos(up * half)];
          return [x + a2 * Math.cos(round) - b * Math.sin(round), y + a2 * Math.sin(round) + b * Math.cos(round), c2 + 0.006];
        },
        colour: (u) => tinted([0.95, 0.85, 0.7], [0.55, 0.36, 0.24], 0.5 + 0.5 * Math.sin(u * 40)), own: [SMOOTH, 1, 1, 0],
      });
    }
  }
});

export const GROWS = {
  oneCup: cups(3, 1, [0.72, 0.17, 0.2]),
  threeCups: cups(5, 4, [0.85, 0.36, 0.1]),
  manyCups: cups(8, 7, [0.42, 0.16, 0.5]),
  vases: vases(11, 6, 0.24, 0.017, [0.85, 0.62, 0.18]),
  barrel: vases(12, 2, 0.2, 0.05, [0.75, 0.24, 0.38]),
  net: fingers(17, 0.22, 0.011, [0.86, 0.24, 0.06], false),
  spiny: fingers(19, 0.16, 0.009, [0.5, 0.36, 0.72], true),
  shield, thorny, stalked, shells,
  greens: weed(23, 20, 0.2, 0.016, [0.2, 0.5, 0.1]),
  reds: weed(29, 26, 0.13, 0.009, [0.62, 0.07, 0.13]),
} as const;
export type Growing = keyof typeof GROWS;

/** The water goes to and fro over the floor, and whatever is soft goes with it. */
export const SURGE = /* glsl */ `
  vec3 surged(vec3 foot, float gives, vec3 at) {
    float time = breeze * 0.85 - 0.22 * foot.x - 0.1 * foot.y;
    vec2 push = vec2(0.9, 0.34) * (sin(time) + 0.35 * sin(time * 1.9 + 1.0));
    vec2 flutter = 0.22 * vec2(sin(breeze * 1.7 + 31.0 * at.x + 9.0 * at.z + foot.y), cos(breeze * 1.4 + 27.0 * at.y + 8.0 * at.z + foot.x));
    return vec3(push + flutter, -0.4 * dot(push, push)) * gives;
  }
`;

const SPONGY: Painted = {
  shared: 'varying vec4 vOwn; varying vec2 vWall; varying vec3 vPlace;',
  vertexTop: `attribute vec4 own;\n${SURGE}`,
  bend: /* glsl */ `
    vOwn = own; vWall = uv; vPlace = position;
    #ifdef USE_INSTANCING
      vec3 foot = instanceMatrix[3].xyz;
      mat3 turned = mat3(instanceMatrix);
      vPlace += fract(foot * 7.3) * 3.0;
      transformed += surged(foot, own.w, position) * turned / dot(turned[0], turned[0]);
    #endif`,
  fragmentTop: /* glsl */ `
    ${UNEVEN}
    float hole;
    float lineAt(float at, float wide) {
      float off = abs(fract(at) - 0.5);
      float each = max(fwidth(at), 1e-4);
      // From too far away it is an even grey.
      return mix(1.0 - smoothstep(wide - each, wide + each, 0.5 - off), 2.0 * wide, smoothstep(0.3, 1.0, each));
    }`,
  colour: /* glsl */ `
    vec4 blotch = grainAt(vPlace * 2.1);
    vec4 fuzz = grainAt(vPlace * 13.0);
    vec4 grit = grainAt(vPlace * 61.0);
    diffuseColor.rgb *= 1.0 + 0.5 * blotch.x + 0.3 * fuzz.x + 0.16 * grit.x;
    hole = 0.0;
    if (vOwn.x > 0.5 && vOwn.x < 1.5) {
      // Threads that cross at a slant, around holes.
      vec2 at = vec2(vWall.x * 0.5 + vWall.y, vWall.x * 0.5 - vWall.y) + 0.35 * fuzz.x;
      float thread = max(lineAt(at.x, 0.17), lineAt(at.y, 0.17));
      hole = 1.0 - thread;
      diffuseColor.rgb *= mix(1.15, 0.22, hole);
    } else if (vOwn.x > 1.5 && vOwn.x < 2.5) {
      vec2 cell = vec2(vWall.x, vWall.y * 3.0);
      vec2 off = fract(cell + vec2(0.5 * mod(floor(cell.y), 2.0), 0.0)) - 0.5;
      float each = max(fwidth(cell.x), fwidth(cell.y));
      hole = mix(smoothstep(0.3, 0.17, length(off)), 0.16, smoothstep(0.35, 1.0, each));
      diffuseColor.rgb *= mix(1.06, 0.25, hole) * (0.86 + 0.14 * cos(6.2831853 * vWall.y));
    } else if (vOwn.x > 2.5) {
      float thread = max(max(lineAt(vWall.y, 0.13), 0.8 * lineAt(vWall.x, 0.12)), 0.7 * lineAt(vWall.x * 0.7 + vWall.y * 0.5, 0.08));
      hole = 0.45 * (1.0 - thread);
      diffuseColor.rgb *= mix(1.25, 0.55, 1.0 - thread);
    }
    // Hardly any light gets down between them.
    diffuseColor.rgb *= 0.25 + 0.75 * vOwn.z;`,
  rough: 'roughnessFactor = 0.86 - 0.12 * fuzz.x;',
  normal: 'normal = uneven(normal, blotch.yzw * 0.012 + fuzz.yzw * 0.022 + grit.yzw * 0.014 * exp(-length(vStage - eye) * 0.6));',
  through: 0.55,
};
export const spongeLook = (air: AirUniforms): MeshStandardMaterial => inAir(new MeshStandardMaterial({ vertexColors: true, side: DoubleSide }), air, SPONGY);

export interface Grown {
  at: Point;
  /** Which way it grows. */
  up: readonly [number, number, number];
  size: number;
  round: number;
  tint: Color;
}

/** Many of the same, each at its own place and growing its own way. */
export function grown(shape: BufferGeometry, look: MeshStandardMaterial, all: readonly Grown[], shadows: boolean): InstancedMesh {
  const mesh = new InstancedMesh(shape, look, all.length);
  const [matrix, turn, spin, place, size, up] = [new Matrix4(), new Quaternion(), new Quaternion(), new Vector3(), new Vector3(), new Vector3()];
  all.forEach((one, i) => {
    turn.setFromUnitVectors(Z, up.set(...one.up).normalize()).multiply(spin.setFromAxisAngle(Z, one.round));
    mesh.setMatrixAt(i, matrix.compose(place.set(...one.at), turn, size.setScalar(one.size)));
    mesh.setColorAt(i, one.tint);
  });
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
const Z = new Vector3(0, 0, 1);

/** A mound of the reef, one metre to each side: lumps upon lumps that microbes and cups have built. */
export function lump(seed: number): (up: number, turn: number) => Vector3 {
  return (up, turn) => {
    const [x, y, z] = [Math.cos(up) * Math.cos(turn), Math.cos(up) * Math.sin(turn), Math.sin(up)];
    const [a, b] = [x + 0.6 * z + seed * 3.7, y - 0.5 * z + seed * 1.9];
    const lumps = 0.34 * (rough(a * 1.5, b * 1.5, 2) - 0.5) + 0.3 * Math.abs(rough(a * 3.4 + 9, b * 3.4 + 1.7 * z, 3) - 0.5) + 0.12 * (rough(a * 11, b * 11 + 4 * z, 3) - 0.5);
    const r = 1 + lumps;
    // Its foot spreads over the mud.
    const foot = 1 + 0.5 * smooth(-z, 0.0, 0.5) - 0.16 * Math.exp(-(((z - 0.05) / 0.2) ** 2));
    // Steps, where one crust has grown over another.
    const steps = 0.05 * Math.sin(17 * z + 3 * lumps + 2 * Math.sin(3 * turn));
    return new Vector3(x * (r + steps) * foot, y * (r + steps) * foot, 0.8 * z * r);
  };
}
export const lumpShape = (seed: number, fine: number): BufferGeometry => {
  const at = lump(seed);
  const model = new Model();
  model.sheet({ parts: [count(70, fine, 22), count(150, fine, 44)], round: true, inside: true, at: (u, v) => { const { x, y, z } = at(Math.PI / 2 - u * 2.35, TURN * v); return [x, y, z]; }, own: (u): Own => [0, 0, 1 - 0.75 * smooth(u, 0.55, 0.85), 0] });
  return model.geometry();
};
