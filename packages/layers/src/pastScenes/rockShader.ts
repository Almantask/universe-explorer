import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, SRGBColorSpace } from 'three';
import { hills } from './chance';
import { ACROSS, FAULTS, FIXED, FLAT, FOLDS, HEIGHTS, LAYERS, PEAK, STEEP } from './rock';

const n = (value: number) => (Number.isInteger(value) ? value.toFixed(1) : String(value));
/** How deep the picture of all layers goes, in kilometres. */
const DEPTH = 6.4;

/** All layers from top to bottom, as a line of colours. How hard they are is in the fourth. */
export function layerSheet(): DataTexture {
  const long = 2048;
  const bytes = new Uint8Array(4 * long);
  const [colour, other] = [new Color(), new Color()];
  for (let i = 0; i < long; i++) {
    const high = (-DEPTH * (i + 0.5)) / long;
    let [top, k] = [0, 0];
    while (k < LAYERS.length - 1 && high <= top - LAYERS[k]!.thick) top -= LAYERS[k++]!.thick;
    const { hard, bands, each, colour: name } = LAYERS[k]!;
    const [wide, fine] = [hills(high / each, 7.3) - 0.5, hills(high / (0.31 * each), 3.1) - 0.5];
    colour.set(name);
    // Neighbours are of darker and lighter mud, and of warmer and colder.
    other.set(hills(high / (1.7 * each), 21.7) > 0.5 ? '#e0cba4' : '#3b3a42');
    colour.lerp(other, bands * (0.25 + 0.6 * Math.abs(wide + 0.5 * fine))).multiplyScalar(0.72 * (1 + bands * (1.2 * wide + 0.7 * fine)));
    // Rock is greyer than one thinks.
    colour.lerp(other.setScalar(0.3 * colour.r + 0.6 * colour.g + 0.1 * colour.b), 0.3);
    const { r, g, b } = colour.clone().convertLinearToSRGB();
    bytes.set([r, g, b, hard + 1.2 * bands * wide + 0.4 * fine].map((value) => 255 * Math.min(1, Math.max(0, value))), 4 * i);
  }
  const sheet = new DataTexture(bytes, long, 1, RGBAFormat);
  Object.assign(sheet, { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, colorSpace: SRGBColorSpace, needsUpdate: true });
  return sheet;
}

/** The same as in `rock.ts`, for the graphics card, and in kilometres too. What only depends on how far east a place is comes along from the corners of a mesh. */
export const LINES = /* glsl */ `
  varying vec4 vLineA;
  varying vec3 vLineB;
`;
export const LINES_OUT = /* glsl */ `
  float bentAt(float x) {
    const float turn = ${n((2 * Math.PI) / ACROSS)};
    return 0.85 * sin(turn * x + 0.6) + 0.42 * sin(3.0 * turn * x + 2.2) + 0.16 * sin(7.0 * turn * x + 4.0);
  }
  void linesAt(float x) {
    const float turn = ${n((2 * Math.PI) / ACROSS)};
    float aside = mod(x - ${n(PEAK[0])} + ${n(1.5 * ACROSS)}, ${n(ACROSS)}) - ${n(0.5 * ACROSS)};
    vLineA = vec4(
      exp(-aside * aside / ${n(HEIGHTS.wide)}),
      bentAt(x),
      3.0 * bentAt(x + 9.0),
      0.8 * sin(3.0 * turn * x));
    vLineB = vec3(
      1.0 + 0.24 * sin(2.0 * turn * x + 1.1) + 0.14 * sin(5.0 * turn * x + 3.4),
      1.6 * sin(turn * x + 2.0) + 0.7 * sin(4.0 * turn * x + 1.0) + 0.35 * sin(9.0 * turn * x),
      0.55 * sin(2.0 * turn * x + 5.6));
  }
`;
export const ROCK = /* glsl */ `
  uniform sampler2D layers;
  /** How much is left of a kilometre, how high large and small folds are, and how far they lean. */
  uniform vec4 squeezed;
  /** How far rock has slid along each fault, and how much of its height the land has. */
  uniform vec4 slid;
  const vec3 FAULTS = vec3(${FAULTS.map(({ at }) => n(at)).join(', ')});
  float faultAt(float north) {
    float ahead = 0.35 * log(1.0 + exp(min(40.0, north / 0.35)));
    return -${n(FLAT)} * (1.0 - exp(-${n(STEEP)} * ahead / ${n(FLAT)}));
  }
  float heightAt(float y) {
    float front = y - 0.5 * vLineA.y;
    float rows = ${n(HEIGHTS.rows)} * sin(6.2831853 * (front + vLineB.z) / 3.3) * smoothstep(-16.8, -14.5, front) * (1.0 - smoothstep(-8.0, -5.0, front));
    float foot = rows + ${n(HEIGHTS.foot[0])} * smoothstep(-17.4, -13.5, front) + ${n(HEIGHTS.foot[1])} * smoothstep(-11.5, -5.5, front);
    float range = ${n(HEIGHTS.range)} * smoothstep(-5.2, 0.9, front);
    float behind = ${n(HEIGHTS.behind)} * smoothstep(5.2, 15.0, front);
    float north = y - ${n(PEAK[1] - HEIGHTS.south)};
    return foot + range - behind + ${n(HEIGHTS.top)} * vLineA.x * exp(-north * north / ${n(HEIGHTS.wide)}) + vLineB.z * smoothstep(-5.0, 1.0, front) * (1.0 - 0.7 * smoothstep(5.0, 14.0, front));
  }
  /** Where rock came from: how far north it lay, how high above the floor of the sea, and how near it is to a fault, in kilometres. */
  vec3 rockAt(float y, float z) {
    bool above = true;
    float near = 9.0;
    for (int i = 2; i >= 0; i--) {
      if (slid[i] <= 0.0) continue;
      float north = y - FAULTS[i] - vLineA.y;
      float fault = faultAt(north);
      near = min(near, abs(z - fault) + 9.0 * (1.0 - smoothstep(0.0, 0.4, slid[i])));
      if (z < fault) {
        z += faultAt(north - slid[i]) - fault;
        y -= slid[i];
        if (i == 2) above = false;
      }
    }
    if (above) z -= slid.w * heightAt(y);
    y += squeezed.w * (z + 3.0);
    float along = ${n(FIXED)} + (y - ${n(FIXED)}) / squeezed.x;
    float strong = smoothstep(-52.0, -34.0, along) * (1.0 - smoothstep(13.0, 22.0, along));
    float wave = sin(6.2831853 * (along + 2.1 * vLineA.y) / ${n(FOLDS.long)} + 0.9);
    z -= strong * vLineB.x * (squeezed.y * (wave + 0.22 * wave * wave) + squeezed.z * sin(6.2831853 * (along + vLineA.z) / ${n(FOLDS.short)} + vLineA.w));
    float wavy = along + vLineB.y;
    float sea = smoothstep(-13.5, -4.0, wavy) * (1.0 - smoothstep(11.5, 18.5, wavy));
    z -= mix(0.16 + 0.13 * (1.0 - smoothstep(-24.0, -14.0, wavy)) + 0.5 * smoothstep(17.5, 24.0, wavy), -1.5, sea);
    return vec3(along, z, near);
  }
  /** What rock looks like there, and how hard it is. */
  vec4 layerAt(float high) {
    return texture2D(layers, vec2(-high / ${n(DEPTH)}, 0.5));
  }
`;
