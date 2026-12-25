import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import type { Landmark } from './landmark';
import type { Shade } from './material';
import { Model, type Point3 } from './model';
import { FOUNDATION, MODELS } from './place';
import { castShade } from './shade';

/** What a landmark looks like, in metres along its own axes, ready to be sent from one thread to another. */
export interface LandmarkArrays {
  position: Float32Array;
  normal: Int8Array;
  colour: Float32Array;
  /** Metres along the surface, metres up it, its grain, and how brightly it is lit at night. */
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

/** Works out what a landmark looks like. Takes up to a second for a palace, so it runs in a worker where possible. */
export function drawLandmark(id: string, detail: 'far' | 'near'): LandmarkArrays {
  const landmark = MODELS.find((other) => other.id === id)!;
  return arraysOf(landmark, detail);
}

export function arraysOf(landmark: Landmark, detail: 'far' | 'near'): LandmarkArrays {
  const model = new Model(FOUNDATION, detail);
  landmark.build(model);
  model.finish();
  const position = new Float32Array(model.position);
  const solid = model.unseen.length ? new Float32Array([...model.position, ...model.unseen]) : position;
  return {
    position,
    normal: Int8Array.from(model.normal, (value) => Math.round(value * 127)),
    colour: new Float32Array(model.colour),
    pattern: new Float32Array(model.pattern),
    shade: detail === 'near' ? { sun: castShade(solid, turned(SUN, landmark.axis), FINEST_SUN, MOST_SUN), sky: castShade(solid, turned(SKY, landmark.axis), FINEST_SKY, MOST_SKY) } : null,
  };
}

/** From east and north to a landmark's own axes. */
function turned([east, north, up]: Point3, axis: number): Point3 {
  const angle = (axis * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [east * cos + north * sin, north * cos - east * sin, up];
}

/** Everything that can be handed over to another thread rather than copied. */
export const buffersOf = ({ position, normal, colour, pattern, shade }: LandmarkArrays): ArrayBuffer[] =>
  [position, normal, colour, pattern, ...(shade ? [shade.sun.heights, shade.sky.heights] : [])].map(({ buffer }) => buffer as ArrayBuffer);

export function landmarkGeometry({ position, normal, colour, pattern }: LandmarkArrays): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3, true));
  geometry.setAttribute('color', new BufferAttribute(colour, 3));
  geometry.setAttribute('pattern', new BufferAttribute(pattern, 4));
  geometry.boundingSphere = new Sphere(new Vector3(), 0);
  geometry.computeBoundingSphere();
  return geometry;
}
