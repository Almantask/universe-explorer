import { Color, DirectionalLight, Group, HemisphereLight, Matrix4, PCFShadowMap, Vector3, type Data3DTexture, type WebGLRenderer } from 'three';
import type { ViewState } from '@universe/engine';
import { airUniforms, type AirUniforms, type Weather } from './air';

export interface StageOptions {
  gl: WebGLRenderer;
  grains: Data3DTexture;
  weather: Weather;
  /** Fewer pieces of everything, for phones. */
  sparing: boolean;
  /** Whether no Sun shines on it, as something else does. */
  sunless?: boolean;
}

/** A piece of ground with air, light and shadows of its own. It is in metres: x east, y north and z up, with water at 0. */
export class Stage {
  /** Add it to a frame that has the axes of the stage. */
  readonly group = new Group();
  readonly air: AirUniforms;
  private readonly sun = new DirectionalLight();
  private readonly sky = new HemisphereLight();
  private readonly gl: WebGLRenderer;
  private readonly fromStage = new Matrix4();

  constructor({ gl, grains, weather, sparing, sunless = false }: StageOptions) {
    this.gl = gl;
    this.air = airUniforms(grains, weather);
    const { sun } = this;
    this.lit(weather);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(sparing ? 1024 : 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 2.5;
    if (!sunless) this.group.add(sun, sun.target);
  }

  /** Light as it is at one moment, for a stage on which the Sun goes down. Once it has, only the sky shines, and nothing has a shadow. */
  lit(weather: Weather): void {
    const { sun, sky, air } = this;
    air.sunWay.value.set(...weather.sun).normalize();
    for (const name of ['sunlight', 'zenith', 'horizon', 'below', 'haze', 'clouds', 'exposure'] as const) air[name].value = weather[name];
    // How bright the brightest part of the light is, and which colour it has, are two numbers for three.js.
    const most = Math.max(weather.sunlight.r, weather.sunlight.g, weather.sunlight.b);
    sun.color.copy(weather.sunlight).multiplyScalar(1 / most);
    // It goes down over some time, because it is half a degree wide.
    const up = Math.min(1, Math.max(0, (air.sunWay.value.z + 0.012) / 0.05));
    sun.intensity = most * Math.PI * up;
    sun.shadow.autoUpdate = up > 0;
    sky.color.copy(weather.zenith).lerp(weather.horizon, 0.35);
    sky.groundColor.copy(weather.below);
    sky.intensity = Math.PI;
  }

  /**
   * Where shadows are drawn finely: around a place, and at least so many metres to each side. Both go in steps, the place by
   * whole pixels of the shadows. If they went along smoothly with whoever looks, the edges of all shadows would crawl.
   */
  shade(at: Vector3, least: number, soft = 1): void {
    const { sun, air } = this;
    const reach = STEP ** Math.ceil(Math.log(least) / Math.log(STEP) - 1e-9);
    const pixel = (2 * reach) / sun.shadow.mapSize.x;
    const way = air.sunWay.value;
    EAST.crossVectors(UP, way).normalize();
    NORTH.crossVectors(way, EAST);
    const [east, north, far] = [at.dot(EAST), at.dot(NORTH), at.dot(way)];
    AT.set(0, 0, 0).addScaledVector(EAST, pixel * Math.round(east / pixel)).addScaledVector(NORTH, pixel * Math.round(north / pixel)).addScaledVector(way, far);
    sun.target.position.copy(AT);
    sun.position.copy(AT).addScaledVector(air.sunWay.value, 4 * reach);
    const { camera } = sun.shadow;
    if (camera.right === reach) return;
    // About as much as one pixel of the shadows is wide, and more if the Sun is low.
    sun.shadow.normalBias = (soft * 0.03 * reach) / 34;
    Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5 * reach, far: 7 * reach });
    camera.updateProjectionMatrix();
  }

  update({ local, viewport, scene, sun, around }: ViewState, breeze: number): void {
    const { air, gl, sky, fromStage } = this;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    // The light of the day belongs to everything else.
    sun.visible = around.visible = false;
    if (sky.parent !== scene) scene.add(sky);
    air.eye.value.copy(local.position);
    air.toStage.value.compose(local.position, local.orientation, ONE);
    air.breeze.value = breeze;
    const target = gl.getRenderTarget();
    if (target) air.screen.value.set(target.width, target.height);
    else air.screen.value.set(viewport.width, viewport.height);
    fromStage.copy(air.toStage.value).invert();
    // Up, as the camera sees it. For the shadows too, or they would shiver whenever the view turns.
    sky.position.setFromMatrixColumn(fromStage, 2);
    this.sun.shadow.camera.up.copy(sky.position);
  }

  dispose(): void {
    this.sun.dispose();
    this.sky.dispose();
  }
}

const ONE = new Vector3(1, 1, 1);
const UP = new Vector3(0, 0, 1);
const [AT, EAST, NORTH] = [new Vector3(), new Vector3(), new Vector3()];
/** How much more ground shadows cover from one step to the next. */
const STEP = 1.35;

/** The colour of light, as the screen would show it, and how bright it is. */
export const light = (colour: string, much = 1): Color => new Color(colour).multiplyScalar(much);
