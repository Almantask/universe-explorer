import { Color, PerspectiveCamera, type Material, type Mesh, type Object3D } from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { TilesRenderer } from '3d-tiles-renderer/three';
import { GLTFExtensionsPlugin } from '3d-tiles-renderer/three/plugins';
import { surfaceNormal, type Site, type ViewState } from '@universe/engine';
import type { StandIn } from './earth';
import type { SeaLevel } from './seaLevel';

const ROOT = 'https://tile.googleapis.com/v1/3dtiles/root.json';
/** They are drawn from below this many metres, where it is always day like in their photos, and loaded from a little above. */
const SHOWN_BELOW = 50_000;
const LOADED_BELOW = 60_000;
/** How coarse they may look, in pixels. */
const ERROR_PIXELS = 20;
/** They take the place of our own ground once this much of the view has loaded. */
const LOADED_ENOUGH = 0.85;

export interface GoogleTilesOptions {
  key: string;
  seaLevel: SeaLevel;
  /** Google said no, with this status, or could not be reached if it is 0. */
  onRefused: (status: number) => void;
}

/**
 * Google's Photorealistic 3D Tiles: photos draped over a 3D scan of the ground, buildings and trees.
 * Only for people with a key of their own. They are for looking at, so walls and
 * clicks still go by our own data.
 */
export class GoogleTiles implements StandIn {
  private readonly tiles = new TilesRenderer(ROOT);
  private readonly draco = new DRACOLoader();
  private readonly seaLevel: SeaLevel;
  /** Sees what the real camera sees, which never moves from the origin. */
  private readonly eye = new PerspectiveCamera();
  private readonly light = new Color(1, 1, 1);
  private readonly makers = new Map<string, number>();
  private loading = false;
  private ready = false;
  private refused = false;
  /** Something new has arrived, so the view needs drawing again. */
  onChange: () => void = () => {};

  constructor({ key, seaLevel, onRefused }: GoogleTilesOptions) {
    this.seaLevel = seaLevel;
    const { tiles, draco, eye } = this;
    tiles.registerPlugin(new Access(key, (status) => {
      this.refused = true;
      onRefused(status);
    }));
    tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco, autoDispose: false }));
    tiles.errorTarget = ERROR_PIXELS;
    tiles.setCamera(eye);
    tiles.addEventListener('tiles-load-start', () => (this.loading = true));
    tiles.addEventListener('tiles-load-end', () => {
      this.loading = false;
      this.onChange();
    });
    tiles.addEventListener('needs-update', () => this.onChange());
    tiles.addEventListener('load-model', ({ scene }) => {
      this.dim(scene as Object3D);
      this.onChange();
    });
    tiles.addEventListener('tile-visibility-change', ({ tile, visible }) => this.count(copyrightOf(tile), visible ? 1 : -1));
  }

  get group(): Object3D {
    return this.tiles.group;
  }

  get busy(): boolean {
    return this.loading && !this.refused;
  }

  /** Whose data can be seen, the most used first, in the words that Google sends along. */
  get credits(): string {
    return [...this.makers].sort(([a, m], [b, n]) => n - m || a.localeCompare(b)).map(([name]) => name).join('; ');
  }

  update({ viewport }: ViewState, site: Site & { height: number }, light: Color): boolean {
    const { tiles, eye, group } = this;
    if (this.refused || site.height > LOADED_BELOW) {
      this.ready = false;
      return (group.visible = false);
    }
    group.position.copy(surfaceNormal(site)).multiplyScalar(-this.seaLevel.at(site));
    group.updateWorldMatrix(true, false);
    eye.fov = (viewport.fovY * 180) / Math.PI;
    eye.aspect = viewport.width / viewport.height;
    eye.near = 0.1;
    eye.far = 1e7;
    eye.updateProjectionMatrix();
    tiles.setResolution(eye, viewport.width, viewport.height);
    tiles.update();
    // Not for every step that nobody would see.
    if (Math.max(...light.toArray().map((value, i) => Math.abs(value - this.light.toArray()[i]!))) > 0.004) {
      this.light.copy(light);
      tiles.forEachLoadedModel((scene) => this.dim(scene));
    }
    if (tiles.visibleTiles.size > 0 && (!this.loading || tiles.loadProgress > LOADED_ENOUGH)) this.ready = true;
    return (group.visible = this.ready && site.height < SHOWN_BELOW);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.tiles.dispose();
    this.draco.dispose();
  }

  /** The photos already have their light in them, so all that is left is to dim and colour them in the evening. */
  private dim(scene: Object3D): void {
    scene.traverse((object) => {
      for (const material of [(object as Mesh).material ?? []].flat() as (Material & { color?: Color })[]) {
        if (material.color) material.color.copy((material.userData.byDay ??= material.color.clone()) as Color).multiply(this.light);
      }
    });
  }

  private count(copyright: string, change: 1 | -1): void {
    for (const name of copyright.split(';').map((part) => part.trim()).filter(Boolean)) {
      const count = (this.makers.get(name) ?? 0) + change;
      if (count > 0) this.makers.set(name, count);
      else this.makers.delete(name);
    }
  }
}

const copyrightOf = (tile: unknown): string => (tile as { engineData?: { metadata?: { asset?: { copyright?: string } } } }).engineData?.metadata?.asset?.copyright ?? '';

/** Adds the key to requests, and the session that the first answer opens. A session lasts for about three hours. */
class Access {
  readonly name = 'GOOGLE_ACCESS';
  private readonly key: string;
  private readonly onRefused: (status: number) => void;
  private session = '';
  private opening: Promise<unknown> | null = null;

  constructor(key: string, onRefused: (status: number) => void) {
    this.key = key;
    this.onRefused = onRefused;
  }

  async fetchData(url: string | URL, options: RequestInit): Promise<unknown> {
    const address = new URL(url);
    if (address.origin + address.pathname === ROOT) return this.open();
    // The key is for nobody else.
    if (address.origin !== new URL(ROOT).origin) return fetch(address, options);
    const used = this.session;
    const response = await this.ask(address, options);
    if (response.status < 400 || response.status > 499 || response.status === 429) return response;
    // The session may be over. Everyone waits for the same new one.
    if (this.session === used) await this.open();
    return this.ask(address, options);
  }

  private ask(address: URL, options: RequestInit): Promise<Response> {
    address.searchParams.set('key', this.key);
    address.searchParams.set('session', this.session);
    return fetch(address, options);
  }

  private open(): Promise<unknown> {
    return (this.opening ??= this.openNow().finally(() => (this.opening = null)));
  }

  private async openNow(): Promise<unknown> {
    let status = 0;
    try {
      const response = await fetch(`${ROOT}?key=${encodeURIComponent(this.key)}`);
      status = response.status;
      if (!response.ok) throw new Error(`Google answered ${status}`);
      const tileset = (await response.json()) as { root: TileInfo };
      this.session = sessionIn(tileset.root) ?? '';
      return tileset;
    } catch (error) {
      this.onRefused(status);
      throw error;
    }
  }
}

interface TileInfo {
  content?: { uri?: string };
  children?: TileInfo[];
}

/** The first answer has it in the addresses of its tiles. */
function sessionIn({ content, children = [] }: TileInfo): string | null {
  const session = new URLSearchParams(content?.uri?.split('?')[1]).get('session');
  if (session) return session;
  for (const child of children) {
    const found = sessionIn(child);
    if (found) return found;
  }
  return null;
}
