import {
  type Camera,
  DepthTexture,
  DirectionalLight,
  AmbientLight,
  FloatType,
  Group,
  HalfFloatType,
  Matrix4,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { pixelsPerRadian, rebase, type CameraPose, type Viewport } from './camera';
import type { Frame, FrameTree } from './frames';
import type { Anchor } from './orbit';

/** Everything a layer may need to update itself before a frame is drawn. */
export interface ViewState {
  pose: CameraPose;
  viewport: Viewport;
  /** The camera expressed in the layer's own frame. */
  local: CameraPose;
  pixelsPerRadian: number;
  /** The frame's scene and sunlight, for layers with an atmosphere of their own. */
  scene: Scene;
  /** Points from the sun, in camera axes. */
  sun: DirectionalLight;
  /** Light that comes from all sides. */
  around: AmbientLight;
}

/** The picture of all that is far away is used until the camera has moved by this share of how far away the nearest of it is. That is less than half a pixel. */
const SAME_WITHIN = 5e-4;
/** That is as far away as this, or further, in metres. */
const BEYOND = 5e-3;

/** Frames whose content would be smaller than this on screen are skipped. */
const MIN_CONTENT_PIXELS = 0.25;

/** For each pixel, against jagged edges. */
const SAMPLES = 4;

interface FrameScene {
  frame: Frame;
  scene: Scene;
  /** Add objects here, positioned in the frame's own units and axes. */
  root: Group;
  sun: DirectionalLight;
  around: AmbientLight;
  onBeforeRender: ((view: ViewState) => void)[];
}

export interface RendererOptions {
  canvas: HTMLCanvasElement;
  tree: FrameTree;
  /** Where the light in a frame comes from. */
  sun?: (frame: Frame) => Anchor;
}

/**
 * Draws one scene per frame, from the outermost frame inwards.
 *
 * The three.js camera never moves: it sits at the origin and each frame's root
 * matrix carries the 64-bit camera offset instead. three.js multiplies matrices
 * as 64-bit numbers and rounds to 32-bit only when handing them to the GPU, by
 * which point the large offsets have cancelled out.
 */
export class LayeredRenderer {
  readonly gl: WebGLRenderer;
  readonly reversedDepth: boolean;
  private readonly tree: FrameTree;
  private readonly sunOf: ((frame: Frame) => Anchor) | undefined;
  private readonly scenes = new Map<Frame, FrameScene>();
  private readonly camera = new PerspectiveCamera();
  private readonly target: WebGLRenderTarget;
  private readonly outputScene = new Scene();
  private readonly outputCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly nothing = new Scene();
  private readonly backdrop: Backdrop;
  private pixelRatio = 1;
  private part = 1;
  private viewport: Viewport = { width: 1, height: 1, fovY: Math.PI / 3 };
  private lastLayers: string[][] = [];
  /** Draw only this frame and what is in it, because it fills the whole view. */
  outermost: Frame | null = null;
  /** The camera is right in front of what is in this frame. All that lies beyond it is drawn only when it has changed. */
  near: Frame | null = null;

  constructor({ canvas, tree, sun }: RendererOptions) {
    this.tree = tree;
    this.sunOf = sun;
    this.reversedDepth = supportsReversedDepth();
    this.gl = new WebGLRenderer({
      canvas,
      antialias: false,
      reversedDepthBuffer: this.reversedDepth,
      logarithmicDepthBuffer: !this.reversedDepth,
      powerPreference: 'high-performance',
    });
    this.gl.autoClear = false;
    this.gl.info.autoReset = false;

    const depthTexture = new DepthTexture(1, 1, FloatType);
    this.target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: SAMPLES, depthTexture, resolveDepthBuffer: false });
    this.outputScene.add(new Mesh(new PlaneGeometry(2, 2), outputMaterial(this.target)));
    this.backdrop = new Backdrop(this.target);
    // After shadows, three.js goes back to the view that it was drawing. It only finds that with all of its samples while it has some, see `draw`.
    const { shadowMap } = this.gl;
    const drawShadows = shadowMap.render;
    shadowMap.render = (...of) => {
      const { samples } = this.target;
      this.target.samples = SAMPLES;
      drawShadows.apply(shadowMap, of);
      this.target.samples = samples;
    };
    // Everything on the graphics card is lost then, and this picture is on no other place.
    this.gl.domElement.addEventListener('webglcontextrestored', () => this.backdrop.forget());
  }

  /** The container for a frame's objects, in that frame's units and axes. While it is not visible, its frame takes no time at all. */
  rootOf(frame: Frame): Group {
    return this.sceneOf(frame).root;
  }

  /** Run a callback each time this frame is about to be drawn. */
  onBeforeRender(frame: Frame, callback: (view: ViewState) => void): void {
    this.sceneOf(frame).onBeforeRender.push(callback);
  }

  /**
   * Prepare the graphics card programs for a frame's objects before they come
   * into view, so the first look at them does not stutter. Call it after the
   * first render, and set up anything the materials depend on, such as fog, in `prepare`.
   */
  async precompile(frame: Frame, prepare: (scene: Scene) => void = () => {}): Promise<void> {
    const { scene } = this.sceneOf(frame);
    prepare(scene);
    const before = this.gl.getRenderTarget();
    // Programs differ by what they draw into.
    this.gl.setRenderTarget(this.target);
    const done = this.gl.compileAsync(scene, this.camera);
    this.gl.setRenderTarget(before);
    await done;
  }

  /** The camera in another frame's units and axes. */
  positionIn(frame: Frame, pose: CameraPose): Vector3 {
    return this.tree.transformPoint(pose.frame, frame, pose.position);
  }

  /** The turn that takes a direction from one frame's axes to another's. */
  treeRotation(from: Frame, to: Frame): Quaternion {
    return this.tree.rotation(from, to);
  }

  /** Frame ids drawn last time, grouped by depth layer, farthest first. */
  get layers(): readonly (readonly string[])[] {
    return this.lastLayers;
  }

  get view(): Viewport {
    return this.viewport;
  }

  resize(width: number, height: number, pixelRatio: number, fovY: number): void {
    this.viewport = { ...this.viewport, width, height, fovY };
    this.pixelRatio = pixelRatio;
    this.gl.setPixelRatio(pixelRatio);
    this.gl.setSize(width, height, false);
    this.fit();
  }

  /** By how many pixels the middle of the view is above that of the screen. */
  get lift(): number {
    return this.viewport.lift ?? 0;
  }

  set lift(lift: number) {
    if (lift === this.lift) return;
    this.viewport = { ...this.viewport, lift };
    this.backdrop.forget();
  }

  /** The view can be drawn with fewer pixels than the screen has: this share of them, along each side. Memory and work go down with its square. */
  get share(): number {
    return this.part;
  }

  set share(share: number) {
    if (share === this.part) return;
    this.part = share;
    this.fit();
  }

  /** Pixels that are drawn for each of the page. */
  get drawnRatio(): number {
    return this.pixelRatio * this.part;
  }

  private fit(): void {
    const { viewport, drawnRatio } = this;
    this.target.setSize(Math.max(1, Math.round(viewport.width * drawnRatio)), Math.max(1, Math.round(viewport.height * drawnRatio)));
    this.backdrop.forget();
  }

  /** `same` says that nothing has changed since the last view but where the camera is, and what is in the frame `near`. */
  render(pose: CameraPose, same = false): void {
    const { gl, target, near, backdrop } = this;
    gl.info.reset();
    gl.setRenderTarget(target);
    gl.setClearColor(0x000000, 1);
    gl.clear(true, true, false);

    const layers = this.planLayers(pose);
    this.lastLayers = layers.map(({ frames }) => frames.map(({ id }) => id));
    // Between layers, only the colours count.
    const beyond = near ? layers.findIndex(({ owner }) => owner === near) : -1;
    const seen = beyond > 0 ? backdrop.seen(near!, this.positionIn(near!, pose), this.treeRotation(pose.frame, near!).multiply(pose.orientation), same) : 'anew';
    if (beyond <= 0) backdrop.forget();
    if (seen === 'kept') this.draw(backdrop.scene, this.outputCamera);
    else {
      this.renderLayers(layers.slice(0, Math.max(0, beyond)), pose);
      // Only once it stays as it is. While everything turns, a copy would be of no use.
      if (seen === 'still') {
        this.merge();
        backdrop.keep(gl);
        gl.setRenderTarget(target);
      }
    }
    this.renderLayers(layers.slice(Math.max(0, beyond)), pose);

    this.merge();
    gl.setRenderTarget(null);
    gl.render(this.outputScene, this.outputCamera);
  }

  private renderLayers(layers: readonly { owner: Frame; frames: Frame[] }[], pose: CameraPose): void {
    for (const { owner, frames } of layers) {
      this.gl.clearDepth();
      this.setProjection(owner, pose);
      for (const frame of frames) this.renderFrame(frame, owner, pose);
    }
  }

  /** Adds to the view. By itself, three.js would make one pixel out of its samples again after each scene, for the whole screen, which can take longer than all else. */
  private draw(scene: Scene, camera: Camera): void {
    const { target } = this;
    const { samples } = target;
    target.samples = 0;
    this.gl.render(scene, camera);
    target.samples = samples;
  }

  /** Makes one pixel out of its samples, once all of it is there. */
  private merge(): void {
    this.gl.render(this.nothing, this.outputCamera);
  }

  /**
   * One depth layer for each frame the camera is inside. Content of an outer
   * frame always lies beyond the inner frame, so clearing depth in between is
   * safe. A frame the camera is outside of is drawn in the layer of the frame
   * that contains it, where it can pass in front of or behind other objects.
   */
  private planLayers(pose: CameraPose): { owner: Frame; frames: Frame[] }[] {
    const layers = new Map<Frame, Frame[]>();
    const ownerOf = new Map<Frame, Frame>();
    const inside = new Set(pose.frame.chain());
    for (const frame of this.tree.all()) {
      const ownsLayer = !frame.parent || (inside.has(frame) && !frame.spec.sharesParentLayer);
      const owner = ownsLayer ? frame : ownerOf.get(frame.parent!)!;
      ownerOf.set(frame, owner);
      if (ownsLayer) layers.set(frame, []);
      if (inside.has(frame) || this.isLargeEnough(frame, pose)) layers.get(owner)!.push(frame);
    }
    const { outermost } = this;
    const all = [...layers].map(([owner, frames]) => ({ owner, frames }));
    if (!outermost || !inside.has(outermost)) return all;
    return all.map(({ owner, frames }) => ({ owner, frames: frames.filter((frame) => frame.isWithin(outermost)) })).filter(({ frames }) => frames.length > 0);
  }

  private isLargeEnough(frame: Frame, pose: CameraPose): boolean {
    const metres = this.tree.transformPoint(pose.frame, frame, pose.position).length() * frame.metresPerUnit;
    const radius = frame.spec.contentRadiusMetres;
    return metres <= radius || (radius / metres) * pixelsPerRadian(this.viewport) >= MIN_CONTENT_PIXELS;
  }

  private setProjection(owner: Frame, pose: CameraPose): void {
    const { camera, viewport } = this;
    camera.fov = (viewport.fovY * 180) / Math.PI;
    camera.aspect = viewport.width / viewport.height;
    const near = Math.min(owner.spec.nearMetres, ...pose.frame.chain().map(({ spec }) => (spec.touchesParent ? spec.nearMetres : Infinity)));
    camera.near = near / owner.metresPerUnit;
    camera.far = owner.spec.farMetres / owner.metresPerUnit;
    aimCamera(camera, viewport);
  }

  private renderFrame(frame: Frame, owner: Frame, pose: CameraPose): void {
    const entry = this.sceneOf(frame);
    if (!entry.root.visible) return;
    const local = rebase(this.tree, pose, frame);
    frameToView(local, frame.metresPerUnit / owner.metresPerUnit, entry.root.matrix);
    entry.root.matrixWorldNeedsUpdate = true;

    if (this.sunOf) {
      const { frame: sunFrame, position } = this.sunOf(frame);
      const camera = rebase(this.tree, pose, sunFrame);
      entry.sun.position.copy(position).sub(camera.position).applyQuaternion(camera.orientation.conjugate()).normalize();
    }

    const view: ViewState = {
      pose,
      viewport: this.viewport,
      local,
      pixelsPerRadian: pixelsPerRadian(this.viewport),
      scene: entry.scene,
      sun: entry.sun,
      around: entry.around,
    };
    for (const callback of entry.onBeforeRender) callback(view);
    this.draw(entry.scene, this.camera);
  }

  /** Forget a frame that has been removed from the tree. Its objects are not disposed of. */
  release(frame: Frame): void {
    this.scenes.delete(frame);
  }

  private sceneOf(frame: Frame): FrameScene {
    let entry = this.scenes.get(frame);
    if (!entry) {
      const scene = new Scene();
      const root = new Group();
      root.matrixAutoUpdate = false;
      const sun = new DirectionalLight(0xffffff, 3);
      const around = new AmbientLight(0xffffff, 0.35);
      scene.add(root, sun, sun.target, around);
      entry = { frame, scene, root, sun, around, onBeforeRender: [] };
      this.scenes.set(frame, entry);
    }
    return entry;
  }
}

/** A picture of all that is far away, for as long as it looks the same. It takes no memory while there is none. */
class Backdrop {
  readonly scene = new Scene();
  private readonly copying = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly from: WebGLRenderTarget;
  private readonly picture: WebGLRenderTarget;
  /** From where it was taken, or would have been. */
  private taken: { near: Frame; at: Vector3; turn: Quaternion; kept: boolean } | null = null;
  private inMemory = false;

  constructor(from: WebGLRenderTarget) {
    this.from = from;
    // As exact as the screen.
    this.picture = new WebGLRenderTarget(1, 1, { depthBuffer: false, colorSpace: SRGBColorSpace });
    this.copying.add(new Mesh(new PlaneGeometry(2, 2), copyMaterial(from)));
    this.scene.add(new Mesh(new PlaneGeometry(2, 2), copyMaterial(this.picture)));
  }

  /** Whether the picture that is there still shows what can be seen from here, and if not, whether it stays as it is now. */
  seen(near: Frame, at: Vector3, turn: Quaternion, same: boolean): 'kept' | 'still' | 'anew' {
    const { taken } = this;
    const apart = same && taken?.near === near ? taken.at.distanceTo(at) * near.metresPerUnit : Infinity;
    if (taken && apart < SAME_WITHIN * BEYOND && Math.abs(taken.turn.dot(turn)) > 1 - 1e-12) return taken.kept ? 'kept' : 'still';
    this.taken = { near, at, turn, kept: false };
    return 'anew';
  }

  keep(gl: WebGLRenderer): void {
    const { width, height } = this.from;
    this.picture.setSize(width, height);
    gl.setRenderTarget(this.picture);
    gl.render(this.copying, this.camera);
    this.taken!.kept = this.inMemory = true;
  }

  forget(): void {
    if (this.inMemory) this.picture.dispose();
    this.inMemory = false;
    this.taken = null;
  }
}

/** Has a camera look straight ahead at the middle of the view, which need not be that of the screen. */
export function aimCamera(camera: PerspectiveCamera, { width, height, lift = 0 }: Viewport): void {
  if (lift !== 0) camera.setViewOffset(width, height, 0, lift, width, height);
  else {
    if (camera.view) camera.view.enabled = false;
    camera.updateProjectionMatrix();
  }
}

/** The matrix from a frame's coordinates to camera space, scaled to the layer's units. */
export function frameToView(local: CameraPose, scale: number, out = new Matrix4()): Matrix4 {
  const rotation = new Quaternion().copy(local.orientation).conjugate();
  const translation = local.position.clone().negate().applyQuaternion(rotation).multiplyScalar(scale);
  return out.compose(translation, rotation, new Vector3(scale, scale, scale));
}

function supportsReversedDepth(): boolean {
  const probe = document.createElement('canvas').getContext('webgl2');
  const supported = probe?.getExtension('EXT_clip_control') != null;
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  return supported;
}

/** Copies the finished image to the screen, converting to sRGB. */
const outputMaterial = (target: WebGLRenderTarget) => copyMaterial(target, '#include <colorspace_fragment>');

function copyMaterial(target: WebGLRenderTarget, more = ''): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { image: { value: target.texture } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D image;
      varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(texture2D(image, vUv).rgb, 1.0);
        ${more}
      }`,
    depthTest: false,
    depthWrite: false,
  });
}
