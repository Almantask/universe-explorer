import { bloodFlow } from './blood';
import type { Crowd } from './crowd';
import { leafStream, photosystems } from './plants';
import { DUST, floating, RAIN, soilLife, waterLife } from './water';
import { chromatin, haemoglobin, ribosomes } from './molecules';

export type { Crowd, CrowdView } from './crowd';

/** Droplets full of pigment, as there are in the sap of many petals. */
const PIGMENT = /* glsl */ `
  clear = 0.9;
  gloss = 0.6;
  bump = rough(own * 4.0 + trait.xyz * 30.0, 0.01);
  return mix(vec3(0.36, 0.05, 0.42), vec3(0.6, 0.12, 0.5), trait.x) * (0.8 + 0.4 * uneven(own * 3.0 + trait.xyz * 9.0));`;

/** Everything in three dimensions that can be met on the way into the things. `depthOf` is how deep the opening of each is, in micrometres. */
export const buildCrowds = (depthOf: (name: 'blood' | 'white' | 'barrel' | 'heap' | 'leaf') => number): Crowd[] => [
  bloodFlow('blood', depthOf('blood'), 6.2, 61),
  haemoglobin(),
  bloodFlow('white', depthOf('white'), 9.5, 62),
  chromatin(),
  ribosomes(),
  waterLife(depthOf('barrel')),
  floating({ thing: 'barrel', haze: RAIN, viruses: true, look: DUST, uneven: 0.5, seed: 63 }),
  soilLife(depthOf('heap')),
  leafStream(depthOf('leaf')),
  photosystems(),
  floating({ thing: 'petal', haze: 0x3b1a52, look: PIGMENT, uneven: 0.06, seed: 64 }),
];
