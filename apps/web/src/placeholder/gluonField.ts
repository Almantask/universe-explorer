import { Color, Vector3, Vector4, type Quaternion } from 'three';
import type { LayeredRenderer } from '@universe/engine';
import type { Quarks } from '../quarks';
import { Mist } from './mist';

/** Looks along each line of sight are this many. */
const STEPS = 20;
/** It reaches this many femtometres from the middle of the proton, and the strings are about so wide. */
const REACH = 0.95;
const WIDE = 0.075;
/** What physicists call the three colours of quarks. They have nothing to do with light, but mix to white as well. */
const CHARGES = [0xff4f45, 0x3fe07a, 0x4a86ff].map((color) => new Color(color));

/**
 * The gluons in a proton as something that glows: strings from the quarks to where they meet, in the colours of the quarks,
 * and all around them a field that never comes to rest, not even in empty space.
 */
export class GluonField extends Mist {
  constructor() {
    super(
      {
        time: { value: 0 },
        joint: { value: new Vector3() },
        quarks: { value: [new Vector3(), new Vector3(), new Vector3()] },
        charges: { value: [new Color(), new Color(), new Color()] },
        /** Where a gluon is that goes over from one quark to another, and how bright it is. */
        gluon: { value: new Vector4() },
        glow: { value: new Color() },
      },
      /* glsl */ `
        uniform float time;
        uniform vec3 joint;
        uniform vec3 quarks[3];
        uniform vec3 charges[3];
        uniform vec4 gluon;
        uniform vec3 glow;
        // Lumps that swell and vanish, from 0 to 1.
        float lumps(vec3 at) {
          vec3 q = at + 0.11 * sin(at.yzx * 8.0 + vec3(1.3, -1.7, 1.1) * time);
          float one = sin(13.0 * q.x + 1.9 * time) + sin(12.0 * q.y - 1.6 * time) + sin(14.0 * q.z + 1.4 * time);
          return smoothstep(0.2, 2.4, one);
        }
        vec4 look(vec3 ray) {
          float nearest = -dot(eye, ray);
          float inside = ${(REACH * REACH).toFixed(4)} - max(dot(eye, eye) - nearest * nearest, 0.0);
          if (inside <= 0.0) return vec4(0.0);
          float start = max(nearest - sqrt(inside), 0.0);
          float step_ = (nearest + sqrt(inside) - start) / ${STEPS.toFixed(1)};
          if (step_ <= 0.0) return vec4(0.0);
          float first = shift();
          vec3 light = vec3(0.0);
          float left = 1.0;
          for (int i = 0; i < ${STEPS}; i++) {
            vec3 at = eye + ray * (start + (float(i) + first) * step_);
            float lump = lumps(at);
            float edge = 1.0 - smoothstep(0.45, 0.93, length(at));
            // Empty space is full of them as well, but between the quarks the strings push them aside.
            float thick = 0.75 * lump * edge;
            vec3 seen = thick * vec3(0.36, 0.3, 0.62);
            for (int q = 0; q < 3; q++) {
              vec3 way = quarks[q] - joint;
              float along = clamp(dot(at - joint, way) / max(dot(way, way), 1e-6), 0.0, 1.0);
              vec3 off = at - joint - way * along;
              float string = 5.0 * exp(-dot(off, off) * ${(1 / (2 * WIDE * WIDE)).toFixed(2)}) * (0.55 + 0.9 * lump);
              seen += string * mix(vec3(0.72, 0.68, 0.8), charges[q], 0.15 + 0.85 * along);
              thick += string;
            }
            vec3 off = at - gluon.xyz;
            float bright = 26.0 * gluon.w * exp(-dot(off, off) * 210.0);
            seen += bright * glow;
            thick += bright;
            float hides = 1.0 - exp(-thick * step_);
            light += left * hides * seen / max(thick, 1e-6);
            left *= 1.0 - hides;
          }
          return vec4(light, 1.0 - left);
        }`,
    );
  }

  /** `eye` is where the camera is, in femtometres from the middle of the proton, and `turn` how it is turned. */
  set(renderer: LayeredRenderer, quarks: Quarks, eye: Vector3, turn: Quaternion, opacity: number, time: number): void {
    const { uniforms } = this;
    uniforms.time!.value = time;
    uniforms.joint!.value.copy(quarks.joint);
    quarks.at.forEach((at, i) => {
      (uniforms.quarks!.value[i] as Vector3).copy(at);
      (uniforms.charges!.value[i] as Color).copy(CHARGES[quarks.colors[i]!]!).lerp(CHARGES[quarks.before[i]!]!, quarks.changing);
    });
    const { gluon } = quarks;
    const spot = uniforms.gluon!.value as Vector4;
    spot.w = gluon ? Math.sin(Math.PI * gluon.share) ** 0.5 : 0;
    if (gluon) {
      // Down one string and up the other.
      const [from, to] = [quarks.at[gluon.from]!, quarks.at[gluon.to]!];
      const { joint } = quarks;
      const place = gluon.share < 0.5 ? from.clone().lerp(joint, 2 * gluon.share) : joint.clone().lerp(to, 2 * gluon.share - 1);
      spot.set(place.x, place.y, place.z, spot.w);
      // It carries the colour of the one, and what the other one has to lose.
      (uniforms.glow!.value as Color).copy(CHARGES[quarks.colors[gluon.from]!]!).lerp(WHITE, 0.55);
    }
    this.draw(renderer, eye, turn, opacity);
  }
}

const WHITE = new Color(0xffffff);
