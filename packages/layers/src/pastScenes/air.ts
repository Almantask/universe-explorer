import { Color, Matrix4, Vector2, Vector3, type Data3DTexture, type IUniform, type Material, type WebGLProgramParametersWithUniforms } from 'three';
import { GRAIN } from '../grainTexture';

/** The light and the air of a scene. Colours are light, so they may be brighter than 1. */
export interface Weather {
  /** Towards the Sun, along the axes of the stage: east, north and up. */
  sun: readonly [number, number, number];
  sunlight: Color;
  /** Straight up, at the horizon, and what the ground throws back. */
  zenith: Color;
  horizon: Color;
  below: Color;
  /** How much of the light is lost on each metre near the ground, and how many metres up there is only a third of that haze. */
  haze: number;
  hazeHigh: number;
  /** From 0 to 1, how much of the sky has clouds. */
  clouds: number;
  exposure: number;
}

/** What every material on a stage shares. */
export function airUniforms(grains: Data3DTexture, { sun, sunlight, zenith, horizon, below, haze, hazeHigh, clouds, exposure }: Weather) {
  return {
    grains: { value: grains },
    /** From the axes of the camera to those of the stage. */
    toStage: { value: new Matrix4() },
    /** Where the camera is, on the stage. */
    eye: { value: new Vector3() },
    /** Pixels that are drawn, across and up. */
    screen: { value: new Vector2(1, 1) },
    /** Seconds that go by even while time in the history stands still. */
    breeze: { value: 0 },
    sunWay: { value: new Vector3(...sun).normalize() },
    sunlight: { value: sunlight },
    zenith: { value: zenith },
    horizon: { value: horizon },
    below: { value: below },
    haze: { value: haze },
    hazeHigh: { value: hazeHigh },
    clouds: { value: clouds },
    exposure: { value: exposure },
  } satisfies Record<string, IUniform>;
}
export type AirUniforms = ReturnType<typeof airUniforms>;

/** The sky without its clouds, what haze does to what is far away, and how light becomes colours on the screen. */
export const AIR = /* glsl */ `
  uniform mat4 toStage;
  uniform vec3 eye;
  uniform vec2 screen;
  uniform float breeze;
  uniform vec3 sunWay;
  uniform vec3 sunlight;
  uniform vec3 zenith;
  uniform vec3 horizon;
  uniform vec3 below;
  uniform float haze;
  uniform float hazeHigh;
  uniform float clouds;
  uniform float exposure;
  ${GRAIN}
  vec3 openSky(vec3 way) {
    float up = max(way.z, 0.0);
    vec3 sky = mix(horizon, zenith, 1.0 - exp(-2.6 * up));
    float near = max(dot(way, sunWay), 0.0);
    // Haze throws most of the light on in nearly the same direction.
    return sky + sunlight * (0.05 * pow(near, 5.0) + 0.09 * pow(near, 36.0)) * exp(-1.4 * up);
  }
  vec3 throughAir(vec3 light, vec3 at) {
    vec3 gap = at - eye;
    float far = max(length(gap), 1e-4);
    float rise = clamp(gap.z / hazeHigh, -30.0, 30.0);
    float thick = haze * far * exp(-max(eye.z, 0.0) / hazeHigh) * (abs(rise) < 1e-3 ? 1.0 : (1.0 - exp(-rise)) / rise);
    vec3 way = gap / far;
    return mix(openSky(normalize(vec3(way.xy, max(way.z, 0.0) + 0.01))), light, exp(-thick));
  }
  /** Like film: soft in the brightest and the darkest parts, and a little darker towards the corners. */
  vec3 developed(vec3 light) {
    vec2 off = gl_FragCoord.xy / screen - 0.5;
    light *= exposure * (1.0 - 0.55 * dot(off, off));
    return clamp((light * (2.51 * light + 0.03)) / (light * (2.43 * light + 0.59) + 0.14), 0.0, 1.0);
  }
`;

export interface Painted {
  /** GLSL with more functions and uniforms, for both shaders, and for one of them. */
  shared?: string;
  uniforms?: Record<string, IUniform>;
  vertexTop?: string;
  /** What to do with \`transformed\`, the place of a corner in its own mesh, and with \`objectNormal\` before that. */
  bend?: string;
  turn?: string;
  fragmentTop?: string;
  /** What to do with \`diffuseColor\`, \`roughnessFactor\` and \`normal\` at \`vStage\`, the place on the stage. */
  colour?: string;
  rough?: string;
  normal?: string;
  /** From 0 to 1, how much light comes through from behind, as with a leaf. */
  through?: number;
}

/** Puts a material of three.js into the air of a stage, with a look of its own if it is to have one. */
export function inAir<M extends Material>(material: M, air: AirUniforms, { shared = '', uniforms = {}, vertexTop = '', bend = '', turn = '', fragmentTop = '', colour = '', rough = '', normal = '', through = 0 }: Painted = {}): M {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, air, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vStage;\nuniform mat4 toStage;\nuniform float breeze;\n${shared}\n${vertexTop}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${turn}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${bend}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvStage = (toStage * mvPosition).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vStage;\n${AIR}\n${shared}\n${fragmentTop}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = developed(throughAir(gl_FragColor.rgb, vStage));');
    if (through > 0) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_physical_pars_fragment>',
        /* glsl */ `#include <lights_physical_pars_fragment>
        void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          float behind = max(0.0, -dot(geometryNormal, directLight.direction));
          // What comes through a leaf is a warmer green than what it throws back.
          reflectedLight.directDiffuse += ${through.toFixed(3)} * behind * directLight.color * RECIPROCAL_PI * material.diffuseColor * vec3(1.5, 1.45, 0.55);
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Leaf`,
      );
    }
  };
  // Materials with the same source are one program, so whatever differs has to be told.
  material.customProgramCacheKey = () => [shared, vertexTop, bend, turn, fragmentTop, colour, rough, normal, through].join('|');
  return material;
}

/** A turn of the normal, in the axes of the camera, that makes a surface as uneven as hills with this slope would, in the axes of the stage. */
export const UNEVEN = /* glsl */ `
  vec3 uneven(vec3 normal, vec3 slope) {
    vec3 seen = slope * mat3(toStage);
    return normalize(normal - (seen - normal * dot(seen, normal)));
  }
`;
