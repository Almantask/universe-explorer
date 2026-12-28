import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { buildHomestead } from './homestead';
import type { Shade } from './material';
import { Model, type Point3 } from './model';
import { FOUNDATION } from './place';
import { castShade, type ShadeMap } from './shade';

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

/** The side of it that is lit least is lit by the sky across from the sun at noon: east, north and up. */
const SKY: Point3 = [-0.5, 0.5, 0.75];
/** Metres between the spots that are known to be in the sun or not, and the most spots each way. */
const FINEST_SUN = 0.045;
const FINEST_SKY = 0.16;
const MOST_SUN = 2048;
const MOST_SKY = 768;

/** What keeps light away, for as long as it may be asked for again. */
let solid: Float32Array | null = null;

/** Where the light reaches it from a direction: east, north and up. Only after it was drawn with all its details. */
export const shadeHomestead = (towards: Point3): ShadeMap => castShade(solid ?? solidOf(new Model(FOUNDATION, 'near')), towards, FINEST_SUN, MOST_SUN);

function solidOf(model: Model): Float32Array {
  if (model.position.length === 0) {
    buildHomestead(model);
    model.finish();
  }
  return (solid = new Float32Array([...model.position, ...model.unseen]));
}

/** Works out what it looks like, with the light coming from a direction. Takes a while, so it runs in a worker where possible. */
export function drawHomestead(detail: 'far' | 'near', towards: Point3): HomesteadArrays {
  const model = new Model(FOUNDATION, detail);
  buildHomestead(model);
  model.finish();
  return {
    position: new Float32Array(model.position),
    normal: Int8Array.from(model.normal, (value) => Math.round(value * 127)),
    colour: new Float32Array(model.colour),
    pattern: new Float32Array(model.pattern),
    shade: detail === 'near' ? { sky: castShade(solidOf(model), SKY, FINEST_SKY, MOST_SKY), sun: shadeHomestead(towards) } : null,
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
