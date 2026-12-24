import {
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
}

/** Frames whose content would be smaller than this on screen are skipped. */
const MIN_CONTENT_PIXELS = 0.25;

interface FrameScene {
  frame: Frame;
  scene: Scene;
  /** Add objects here, positioned in the frame's own units and axes. */
  root: Group;
  sun: DirectionalLight;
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
  private viewport: Viewport = { width: 1, height: 1, fovY: Math.PI / 3 };
  private lastLayers: string[][] = [];
  /** Draw only this frame and what is in it, because it fills the whole view. */
  outermost: Frame | null = null;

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
    this.target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, depthTexture });
    this.outputScene.add(new Mesh(new PlaneGeometry(2, 2), outputMaterial(this.target)));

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
    this.viewport = { width, height, fovY };
    this.gl.setPixelRatio(pixelRatio);
    this.gl.setSize(width, height, false);
    this.target.setSize(Math.round(width * pixelRatio), Math.round(height * pixelRatio));
  }

  render(pose: CameraPose): void {
    const { gl } = this;
    gl.info.reset();
    gl.setRenderTarget(this.target);
    gl.setClearColor(0x000000, 1);
    gl.clear(true, true, false);

    this.lastLayers = [];
    for (const { owner, frames } of this.planLayers(pose)) {
      gl.clearDepth();
      this.setProjection(owner, pose);
      for (const frame of frames) this.renderFrame(frame, owner, pose);
      this.lastLayers.push(frames.map((f) => f.id));
    }

    gl.setRenderTarget(null);
    gl.render(this.outputScene, this.outputCamera);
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
    camera.updateProjectionMatrix();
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
    };
    for (const callback of entry.onBeforeRender) callback(view);
    this.gl.render(entry.scene, this.camera);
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
      scene.add(root, sun, sun.target, new AmbientLight(0xffffff, 0.35));
      entry = { frame, scene, root, sun, onBeforeRender: [] };
      this.scenes.set(frame, entry);
    }
    return entry;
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
function outputMaterial(target: WebGLRenderTarget): ShaderMaterial {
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
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  });
}
