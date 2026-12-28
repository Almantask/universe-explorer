import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { buildHomestead } from './homestead';
import type { Shade } from './material';
import { Model, type Point3 } from './model';
import { FOUNDATION } from './place';
import { castShade } from './shade';

/** What it looks like, in metres east, north and up from its middle, ready to be sent from one thread to another. */
export interface HomesteadArrays {
  position: Float32Array;
  normal: Int8Array;
  colour: Float32Array;
  /** Metres along the surface, metres up it, and its grain. */
  pattern: Float32Array;
  /** Only for the detailed version. */
  shade: Shade | null;
}

/** Near the ground it is always about noon, with the sun here: east, north and up. The same as in sky.ts. */
const SUN: Point3 = [0.45, -0.5, 0.75];
/** The side that the sun does not reach is lit by the sky across from it. */
const SKY: Point3 = [-0.5, 0.5, 0.75];
/** Metres between the spots that are known to be in the sun or not, and the most spots each way. */
const FINEST_SUN = 0.045;
const FINEST_SKY = 0.16;
const MOST_SUN = 2048;
const MOST_SKY = 768;

/** Works out what it looks like. Takes a while, so it runs in a worker where possible. */
export function drawHomestead(detail: 'far' | 'near'): HomesteadArrays {
  const model = new Model(FOUNDATION, detail);
  buildHomestead(model);
  model.finish();
  const position = new Float32Array(model.position);
  const solid = model.unseen.length ? new Float32Array([...model.position, ...model.unseen]) : position;
  return {
    position,
    normal: Int8Array.from(model.normal, (value) => Math.round(value * 127)),
    colour: new Float32Array(model.colour),
    pattern: new Float32Array(model.pattern),
    shade: detail === 'near' ? { sun: castShade(solid, SUN, FINEST_SUN, MOST_SUN), sky: castShade(solid, SKY, FINEST_SKY, MOST_SKY) } : null,
  };
}

/** Everything that can be handed over to another thread rather than copied. */
export const buffersOf = ({ position, normal, colour, pattern, shade }: HomesteadArrays): ArrayBuffer[] =>
  [position, normal, colour, pattern, ...(shade ? [shade.sun.heights, shade.sky.heights] : [])].map(({ buffer }) => buffer as ArrayBuffer);

export function homesteadGeometry({ position, normal, colour, pattern }: HomesteadArrays): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3, true));
  geometry.setAttribute('color', new BufferAttribute(colour, 3));
  geometry.setAttribute('pattern', new BufferAttribute(pattern, 3));
  geometry.boundingSphere = new Sphere(new Vector3(), 0);
  geometry.computeBoundingSphere();
  return geometry;
}
