import type { IUniform, Vector3 } from 'three';

/** Something that glows near what has a wet or a glassy surface: where it is on the stage, and how brightly. */
export interface Glow {
  glowAt: IUniform<Vector3>;
  glows: IUniform<number>;
}

/** What one would see in each direction, without looking: the sky, the ground, and the glow. For mirrors and for glass. */
export const glowsAround = /* glsl */ `
  uniform vec3 glowAt;
  uniform float glows;
  vec3 roundAbout(vec3 at, vec3 way) {
    vec3 seen = mix(horizon, zenith, smoothstep(0.0, 0.7, way.z));
    seen = mix(seen, below, smoothstep(0.03, -0.25, way.z));
    float to = max(dot(way, normalize(glowAt - at)), 0.0);
    return seen + vec3(1.0, 0.4, 0.12) * glows * (9.0 * pow(to, 260.0) + 1.1 * pow(to, 30.0) + 0.16 * pow(to, 4.0));
  }
`;
