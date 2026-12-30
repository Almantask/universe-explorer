import { Group, Matrix4, Quaternion, Vector3, type Data3DTexture } from 'three';
import type { CameraPose, Frame, FrameTree, LayeredRenderer, ViewState } from '@universe/engine';
import type { PastScene, PastSceneOptions, Veil } from '@universe/layers/past';
import { CLOSE_UPS, eyesIn, nearIn, placeOfSpot, spotOf, type CloseUpName } from '../closeUps';
import type { History } from '../history';
import type { Ground, Of } from '../shots';

type Past = typeof import('@universe/layers/past');

/** How each of them is made. */
const MAKERS: Readonly<Record<CloseUpName, (past: Past, options: PastSceneOptions) => Promise<PastScene>>> = {
  sea: ({ Sea }, options) => Sea.make(options),
  giants: ({ Giants }, options) => Giants.make(options),
  ashore: ({ Ashore }, options) => Ashore.make(options),
  fight: ({ LastHunter }, options) => LastHunter.make(options),
  dust: ({ UnderDust }, options) => UnderDust.make(options),
  hearth: ({ FirstPeople }, options) => FirstPeople.make(options),
  mountains: ({ Mountains }, options) => Mountains.make(options),
};

const FRAME = 'close-up';
/** Metres from its middle within which the view belongs to a close-up, and at which the view has left it. */
const [ENTERS, LEAVES] = [1.6e6, 2e6];
/** Nearer than this, clouds hide all of the globe, and further away than this, all of the ground. */
const HIDDEN = 5e5;
/** So many steps before its own begins, a close-up is made, so that it is there in time. */
const AHEAD = 2;
/** Seconds in which the clouds open if the view had to wait for what is below them. */
const OPENS_IN = 1.2;

export interface CloseUpOptions {
  tree: FrameTree;
  renderer: LayeredRenderer;
  history: History;
  grains: () => Data3DTexture;
  sparing: boolean;
  /** Where a place on the ancient Earth is just then, in the Earth's frame and in metres. */
  placeOf: (name: string) => Vector3 | null;
  /** Something has arrived, so the view needs drawing again. */
  onChange: () => void;
}

interface Made {
  scene: PastScene | null;
  /** From 0 to 1, how much of it may be seen. */
  there: number;
  /** Whether the graphics card knows how to draw it, so that the first look at it does not stutter. */
  warm: boolean;
  failed: boolean;
}

/** The axes of a piece of ground: east, north and up. */
export function groundAt(at: Vector3): Quaternion {
  const up = at.clone().normalize();
  const east = new Vector3(0, 0, 1).cross(up).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(east, new Vector3().crossVectors(up, east), up));
}

/** Puts close-ups on the ancient Earth while the view is near, and takes them away again. */
export class CloseUpScenes {
  /** Seconds that go by in them even while time in the history stands still. */
  breeze = 3;
  private readonly options: CloseUpOptions;
  private readonly made = new Map<CloseUpName, Made>();
  private past: Past | null = null;
  private fetching: Promise<Past> | null = null;
  private veil: Veil | null = null;
  /** The one that the view is near, and how far it was through its steps the last time that it was. */
  private here: { name: CloseUpName; frame: Frame; root: Group; on: number } | null = null;
  /** Metres from the camera to its middle. */
  private away = Infinity;

  constructor(options: CloseUpOptions) {
    this.options = options;
  }

  /** Whether something is on its way that the view is waiting for. */
  get busy(): boolean {
    if (!this.here || this.away > HIDDEN) return false;
    const made = this.made.get(this.here.name);
    return !made || (made.there < 1 && !made.failed);
  }

  /** Whether one of them fills the view. */
  get fills(): boolean {
    return this.here !== null && this.away < HIDDEN;
  }

  /** Where something in a close-up is just then, in the Earth's frame and in metres. For as long as today's Earth is still to be seen, nobody goes down to it. */
  where(of: Of): { at: Vector3; up: Vector3; low: number } | null {
    const { history } = this.options;
    if (history.shows('earth') < 1) return null;
    const found = spotOf(of);
    const middle = found && this.options.placeOf(CLOSE_UPS[found.name].place);
    if (!found || !middle) return null;
    return { at: new Vector3(...placeOfSpot(found.spot, onOf(history, found.name))).applyQuaternion(groundAt(middle)).add(middle), up: middle.clone().normalize(), low: eyesIn(found.name) };
  }

  /** The ground of the one that the moment belongs to, in the Earth's frame and in metres. */
  under(): Ground | null {
    const { history, placeOf } = this.options;
    const name = history.shows('earth') < 1 ? null : this.wanted;
    const at = name && placeOf(CLOSE_UPS[name].place);
    return at ? { name, at, turned: groundAt(at) } : null;
  }

  /**
   * Takes its ground along with the land that it is on. Call it whenever time has gone by and before anybody asks where the
   * camera is, as that is told from this ground: a picture later, land that drifts would be dozens of metres further on.
   */
  carry(): void {
    const { here } = this;
    if (!here || here.name !== this.wanted) return;
    const middle = this.options.placeOf(CLOSE_UPS[here.name].place);
    if (!middle) return;
    here.frame.place(middle, groundAt(middle));
    here.on = onOf(this.options.history, here.name);
  }

  /** Call it before drawing. */
  update(pose: CameraPose): void {
    const { tree, renderer, history } = this.options;
    const shown = history.shows('earth');
    const open = history.open && history.story.name === 'earth';
    if (!open && shown === 0) return this.leave(true);
    const wanted = this.wanted;
    // Who does not read along does not come down here, see `Director`.
    if (open && (history.direction === 0 || history.length === 0)) this.prepare(wanted);
    if (shown === 0) return;
    const planet = tree.get('planet');
    const eye = tree.transformPoint(pose.frame, planet, pose.position);
    const middle = wanted && this.options.placeOf(CLOSE_UPS[wanted].place);
    if (this.here && this.here.name !== wanted) {
      // Whoever drags the slider away is still down there for a moment, while everything stays as it was.
      this.away = eye.distanceTo(this.here.frame.originInParent);
      if (this.away > (wanted ? HIDDEN : LEAVES)) this.leave();
    }
    if (wanted && middle && (!this.here || this.here.name === wanted)) {
      this.away = eye.distanceTo(middle);
      if (!this.here && this.away < LEAVES) this.enter(wanted, middle);
      else if (this.away > LEAVES) this.leave();
      this.carry();
    }
    if (this.fills && shown > 0.5 && pose.frame.isWithin(this.here!.frame)) renderer.outermost = this.here!.frame;
  }

  /** Lets time go by in them. Returns whether something moves that can be seen. */
  advance(seconds: number, still: boolean): boolean {
    if (!this.here || this.away > ENTERS) return false;
    const made = this.made.get(this.here.name);
    const opens = made?.scene != null && made.warm && made.there < 1;
    if (opens) made.there = still || this.away > HIDDEN ? 1 : Math.min(1, made.there + seconds / OPENS_IN);
    if (still || !made?.scene || !this.fills) return opens;
    const { history } = this.options;
    this.breeze += seconds * (history.direction !== 0 ? history.boost : 1);
    return true;
  }

  dispose(): void {
    this.leave(true);
    this.veil?.dispose();
    this.veil = null;
  }

  /** The close-up that the moment belongs to: that of what the view is of, or of what it is on its way to. */
  private get wanted(): CloseUpName | null {
    const { story, share } = this.options.history;
    const i = Math.max(0, story.plan.findLastIndex(({ from }) => from <= share + 1e-12));
    const [stay, next] = [story.plan[i]!, story.plan[i + 1]];
    return spotOf(stay.shot.of)?.name ?? (next && share > stay.until ? (spotOf(next.shot.of)?.name ?? null) : null);
  }

  /** Makes those that come soon, and lets go of those that are long gone. */
  private prepare(wanted: CloseUpName | null): void {
    const { history } = this.options;
    for (const name of Object.keys(CLOSE_UPS) as CloseUpName[]) {
      const until = stepsOf(history, name).map((step) => step - history.step);
      const soon = name === wanted || until.some((until) => until >= -1 && until <= AHEAD);
      if (soon) void this.make(name);
      else if (this.here?.name !== name && until.every((until) => Math.abs(until) > AHEAD + 1)) {
        const made = this.made.get(name);
        if (!made?.scene) continue;
        made.scene.dispose();
        this.made.delete(name);
      }
    }
  }

  private async make(name: CloseUpName): Promise<void> {
    if (this.made.has(name)) return;
    const made: Made = { scene: null, there: 0, warm: false, failed: false };
    this.made.set(name, made);
    const { renderer, grains, sparing, onChange, history } = this.options;
    try {
      this.fetching ??= import('@universe/layers/past');
      this.past = await this.fetching;
      const scene = await MAKERS[name](this.past, { gl: renderer.gl, grains: grains(), sparing, rest: () => new Promise((done) => setTimeout(done, 16)) });
      // By now, nobody may want it any more.
      if (!history.open || this.made.get(name) !== made) return scene.dispose();
      made.scene = scene;
      if (this.here?.name === name) {
        this.here.root.add(scene.group);
        await this.warm(made);
      }
    } catch (reason) {
      console.warn('A close-up could not be made', reason);
      this.fetching = null;
      made.failed = true;
    }
    onChange();
  }

  private enter(name: CloseUpName, middle: Vector3): void {
    const { tree, renderer } = this.options;
    if (!this.past) return;
    this.veil ??= new this.past.Veil(this.options.grains());
    const { veil } = this;
    const frame = tree.add({
      id: FRAME, name: CLOSE_UPS[name].steps[0], parent: 'planet', metresPerUnit: 1, originInParent: middle, orientationInParent: groundAt(middle),
      contentRadiusMetres: ENTERS, enterMetres: ENTERS, exitMetres: LEAVES, nearMetres: nearIn(name), farMetres: CLOSE_UPS[name].far,
    });
    const root = new Group();
    const made = this.made.get(name);
    if (made?.scene) root.add(made.scene.group);
    renderer.rootOf(frame).add(root, veil.mesh);
    this.here = { name, frame, root, on: 0 };
    if (made?.scene && !made.warm) void this.warm(made);
    renderer.onBeforeRender(frame, (view) => this.draw(view));
  }

  private async warm(made: Made): Promise<void> {
    const { here, options } = this;
    if (!here) return;
    // Light counts too, and only does while it can be seen. Before the next picture, `draw` sets this as it has to be.
    here.root.visible = true;
    await options.renderer.precompile(here.frame).catch(() => {});
    made.warm = true;
    options.onChange();
  }

  private draw(view: ViewState): void {
    const { here, veil, breeze, options } = this;
    if (!here || !veil) return;
    const { scene, there } = this.made.get(here.name) ?? { scene: null, there: 0 };
    const metres = view.local.position.length();
    const shown = options.history.shows('earth');
    here.root.visible = scene !== null && metres < HIDDEN && shown > 0.5;
    if (here.root.visible) scene!.update(view, breeze, here.on);
    // Whoever leaves the history from down here, or comes to it, goes through clouds as well.
    veil.update(view, metres, CLOSE_UPS[here.name].opens, scene?.weather ?? null, Math.min(there, Math.abs(2 * shown - 1)));
  }

  private leave(forGood = false): void {
    const { tree, renderer } = this.options;
    if (this.here) {
      tree.remove(this.here.frame);
      renderer.release(this.here.frame);
      this.here = null;
    }
    this.away = Infinity;
    if (!forGood) return;
    for (const { scene } of this.made.values()) scene?.dispose();
    this.made.clear();
  }
}

const stepsOf = ({ story }: History, name: CloseUpName): number[] => CLOSE_UPS[name].steps.map((step) => story.chapters.findIndex(({ title }) => title === step));
/** How far a history is through the steps of a close-up: up to 1 in the first, up to 2 in the second, and so on. Less than 0 is before it begins. */
export function onOf(history: History, name: CloseUpName): number {
  const { story, share } = history;
  const from = (step: number) => (story.chapters[step] ? story.shareOf(story.chapters[step]!.from) : 1);
  const steps = stepsOf(history, name);
  // In between, it waits.
  const at = Math.max(0, steps.findLastIndex((step) => from(step) <= share));
  const on = (share - from(steps[at]!)) / (from(steps[at]! + 1) - from(steps[at]!));
  return at + (at < steps.length - 1 ? Math.min(1, on) : on);
}
