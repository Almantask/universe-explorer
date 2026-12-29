import type { Data3DTexture, Group, WebGLRenderer } from 'three';
import type { ViewState } from '@universe/engine';
import type { Weather } from './air';

/** A close-up of a time long ago: a piece of ground with what lived on it. It is in metres: x east, y north and z up, with water at 0. */
export interface PastScene {
  /** Add it to a frame with those axes. */
  readonly group: Group;
  readonly weather: Weather;
  /** Call it before drawing. `breeze` are seconds that go by even while time in the history stands still, and `on` is how far that is through the step, from 0 to 1. */
  update(view: ViewState, breeze: number, on: number): void;
  dispose(): void;
}

export interface PastSceneOptions {
  gl: WebGLRenderer;
  grains: Data3DTexture;
  /** Fewer pieces of everything, for phones. */
  sparing: boolean;
  /** Lets the page draw before the next piece of work. */
  rest: () => Promise<void>;
}
