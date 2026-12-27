import { BackSide, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, RGBAFormat, ShaderMaterial, SphereGeometry, Vector2, Vector3, Vector4 } from 'three';
import { WAVES_FROM, WAVES_TO, type Orbital } from '../orbitals';
import type { AtomModel } from '../particles';

/** Looks along each line of sight are this many. They crowd where the line passes closest to the nucleus. */
const STEPS = 22;
const POINTS = 128;
/** There are never more waves than this around a nucleus. The last row is for all of them together. */
export const MOST_ORBITALS = 16;

/** Which of the waves stand out, how much, and how far each of them is up or down right now, from -1 to 1. */
export interface Standing {
  orbital: number;
  share: number;
  swing: number;
}

/**
 * The electrons of an atom as a cloud, worked out from the waves around its nucleus for every point on the screen. It is
 * as thick as an electron is often there. Inner waves are so much smaller that they would hide everything else, so each
 * of them is only as thick as if it was as large as the others.
 */
export class CloudVolume {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  private model: AtomModel | null = null;

  constructor(colors: { shells: readonly number[]; crest: number; trough: number }) {
    const material = new ShaderMaterial({
      uniforms: {
        waves: { value: null as DataTexture | null },
        eye: { value: new Vector3() },
        reach: { value: 1 },
        opacity: { value: 1 },
        shells: { value: colors.shells.map((color) => new Color(color)) },
        crest: { value: new Color(colors.crest) },
        trough: { value: new Color(colors.trough) },
        /** Row, share, swing and shell of the two that stand out, and which way each of them points and what shape it has. */
        which: { value: [new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0)] },
        axes: { value: [new Vector4(), new Vector4()] },
        logs: { value: new Vector2(Math.log(WAVES_FROM), 1 / Math.log(WAVES_TO / WAVES_FROM)) },
      },
      vertexShader: /* glsl */ `
        uniform float reach;
        varying vec3 vAt;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          vAt = position * reach;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D waves;
        uniform vec3 eye;
        uniform float reach;
        uniform float opacity;
        uniform vec3 shells[3];
        uniform vec3 crest;
        uniform vec3 trough;
        uniform vec4 which[2];
        uniform vec4 axes[2];
        uniform vec2 logs;
        varying vec3 vAt;
        #include <common>
        #include <logdepthbuf_pars_fragment>
        vec4 rowAt(float away, float row) {
          return texture2D(waves, vec2(clamp((log(away) - logs.x) * logs.y, 0.0, 1.0) * ${((POINTS - 1) / POINTS).toFixed(6)} + ${(0.5 / POINTS).toFixed(6)}, (row + 0.5) / ${(MOST_ORBITALS + 1).toFixed(1)}));
        }
        // How high the wave is in a direction, for a sphere, a dumbbell and the five kinds of clover.
        float shapeOf(vec3 way, vec4 axis) {
          if (axis.w < 1.5) return 1.7320508 * dot(way, axis.xyz);
          if (axis.w < 2.5) return 3.8729833 * way.x * way.y;
          if (axis.w < 3.5) return 3.8729833 * way.y * way.z;
          if (axis.w < 4.5) return 3.8729833 * way.x * way.z;
          if (axis.w < 5.5) return 1.9364917 * (way.x * way.x - way.y * way.y);
          return 1.118034 * (3.0 * way.z * way.z - 1.0);
        }
        void main() {
          #include <logdepthbuf_fragment>
          vec3 ray = normalize(vAt - eye);
          float nearest = -dot(eye, ray);
          float gap2 = max(dot(eye, eye) - nearest * nearest, 0.0);
          float inside = reach * reach - gap2;
          if (inside <= 0.0) discard;
          float half_ = sqrt(inside);
          float from = max(-half_, -nearest);
          if (from >= half_) discard;
          // Evenly in the logarithm of the distance from where the line comes closest.
          float gap = max(sqrt(gap2), 0.4);
          float start = asinh(from / gap), end = asinh(half_ / gap);
          float step_ = (end - start) / ${STEPS.toFixed(1)};
          // Each point starts a little further on than the one beside it, so that no layers can be seen.
          float shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float alone = min(which[0].y + which[1].y, 1.0);
          vec3 light = vec3(0.0);
          float left = 1.0;
          for (int i = 0; i < ${STEPS}; i++) {
            float at = start + (float(i) + shift) * step_;
            vec3 place = eye + ray * (nearest + gap * sinh(at));
            float away = max(length(place), 0.05);
            float long_ = gap * cosh(at) * step_;
            vec3 all = rowAt(away, ${MOST_ORBITALS.toFixed(1)}).rgb * mix(1.0, 0.12, alone);
            vec3 seen = all.r * shells[0] + all.g * shells[1] + all.b * shells[2];
            float thick = all.r + all.g + all.b;
            for (int n = 0; n < 2; n++) {
              if (which[n].y <= 0.0) continue;
              vec4 row = rowAt(away, which[n].x);
              float wave = row.r + row.g * shapeOf(place / away, axes[n]);
              float dense = which[n].y * wave * wave;
              float up = which[n].z * sign(wave);
              vec3 own = mix(shells[int(which[n].w + 0.5)], up > 0.0 ? crest : trough, abs(up));
              seen += own * dense * 1.25;
              thick += dense;
            }
            float hides = 1.0 - exp(-thick * long_);
            light += left * hides * seen / max(thick, 1e-9);
            left *= 1.0 - hides;
          }
          gl_FragColor = vec4(light * opacity, (1.0 - left) * opacity);
        }`,
      side: BackSide,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new Mesh(new SphereGeometry(1.03, 32, 16), material);
    this.mesh.frustumCulled = false;
  }

  /** `eye` is where the camera is, in picometres from the nucleus. */
  set(model: AtomModel, eye: Vector3, opacity: number, standing: readonly Standing[]): void {
    const { uniforms } = this.mesh.material;
    if (model !== this.model) {
      this.model = model;
      uniforms.waves!.value?.dispose();
      uniforms.waves!.value = tableOf(model.orbitals);
      uniforms.reach!.value = Math.max(...model.orbitals.map(({ reach }) => reach));
    }
    uniforms.eye!.value.copy(eye);
    uniforms.opacity!.value = opacity;
    for (const n of [0, 1]) {
      const one = standing[n];
      const orbital = one && model.orbitals[one.orbital];
      (uniforms.which!.value[n] as Vector4).set(one?.orbital ?? 0, orbital ? one.share : 0, one?.swing ?? 0, orbital?.shell ?? 0);
      if (orbital) (uniforms.axes!.value[n] as Vector4).set(orbital.axis?.x ?? 0, orbital.axis?.y ?? 0, orbital.axis?.z ?? 1, orbital.shape);
    }
  }
}

/** How thick to draw a wave that stands out, and each electron of all of them together, so that one can look into it. */
const [THICK, THIN] = [0.55, 0.04];

/**
 * For each wave a row with its height at all distances: the part that is the same all around, and the one that has a shape.
 * The square of that is how often the electron is there.
 */
function tableOf(orbitals: readonly Orbital[]): DataTexture {
  const table = new Uint16Array(POINTS * (MOST_ORBITALS + 1) * 4);
  const together = new Float64Array(POINTS * 3);
  const parts = orbitals.map(({ wave, half }) => Array.from({ length: POINTS }, (_, i) => {
    const away = WAVES_FROM * (WAVES_TO / WAVES_FROM) ** (i / (POINTS - 1));
    // In its own size, all waves are about as high.
    return wave(away).map((height) => height * half ** 1.5);
  }));
  orbitals.forEach(({ shell, half, electrons }, row) => {
    for (let i = 0; i < POINTS; i++) {
      const [round, shaped] = parts[row]![i]! as [number, number];
      table[(row * POINTS + i) * 4] = DataUtils.toHalfFloat(round * Math.sqrt(THICK / half));
      table[(row * POINTS + i) * 4 + 1] = DataUtils.toHalfFloat(shaped * Math.sqrt(THICK / half));
      together[i * 3 + shell]! += (THIN * electrons * (round ** 2 + shaped ** 2)) / half;
    }
  });
  for (let i = 0; i < POINTS; i++) for (let shell = 0; shell < 3; shell++) table[(MOST_ORBITALS * POINTS + i) * 4 + shell] = DataUtils.toHalfFloat(together[i * 3 + shell]!);
  const texture = new DataTexture(table, POINTS, MOST_ORBITALS + 1, RGBAFormat, HalfFloatType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
