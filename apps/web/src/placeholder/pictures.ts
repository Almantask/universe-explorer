import { LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace, Texture, type WebGLRenderer } from 'three';
import { loadFile } from '../garden';

/** A picture is needed from this many times its width on, where it is a few pixels wide, and let go of from this many. */
const UNPACKED_FROM = 500;
const LET_GO_FROM = 1500;
/** Milliseconds between two pictures that go to the graphics card. On the table there are thirteen, and all at once the view would stand still. */
const APART = 40;

export interface Wanted {
  file: string;
  /** In metres. */
  width: number;
  /** It is needed from so many metres on anyway. */
  from: number;
  /** Gets it once it is there, and nothing when it is taken away. */
  show: (picture: Texture | null) => void;
}

/**
 * Pictures of what is small. Unpacked they take thirty times as much memory as their files, so each is there only
 * while the camera is near enough to see it. Its file stays, so that nothing has to be fetched twice.
 */
export class Pictures {
  private readonly gl: WebGLRenderer;
  private readonly files = new Map<string, Promise<Blob>>();
  private readonly shown = new Map<Wanted, Texture | 'on its way'>();
  private handedOver: Promise<unknown> = Promise.resolve();

  constructor(gl: WebGLRenderer) {
    this.gl = gl;
    // Whatever was on the graphics card is gone, and there is no other copy.
    gl.domElement.addEventListener('webglcontextrestored', () => {
      for (const [wanted, picture] of this.shown) if (picture !== 'on its way') this.letGo(wanted);
    });
  }

  /** Fetches the file, so that the picture is there soon once it is needed. */
  async fetch(file: string): Promise<Blob> {
    const known = this.files.get(file);
    if (known) return known;
    const arrival = loadFile(file).then((bytes) => new Blob([bytes], { type: 'image/webp' }));
    this.files.set(file, arrival);
    arrival.catch(() => this.files.delete(file));
    return arrival;
  }

  /** Call for each view, with how many metres away the camera is. Returns what to wait for, if the picture is needed from now on. */
  see(wanted: Wanted, metres: number): Promise<void> | null {
    const { shown } = this;
    const there = shown.get(wanted);
    if (there) {
      if (there !== 'on its way' && metres > Math.max(LET_GO_FROM * wanted.width, 2 * wanted.from)) this.letGo(wanted);
      return null;
    }
    if (metres > Math.max(UNPACKED_FROM * wanted.width, wanted.from)) return null;
    shown.set(wanted, 'on its way');
    return this.unpack(wanted.file).then(
      (picture) => {
        shown.set(wanted, picture);
        wanted.show(picture);
      },
      (reason) => {
        shown.delete(wanted);
        throw reason;
      },
    );
  }

  private letGo(wanted: Wanted): void {
    (this.shown.get(wanted) as Texture).dispose();
    this.shown.delete(wanted);
    wanted.show(null);
  }

  private async unpack(file: string): Promise<Texture> {
    // In the background, unlike what a TextureLoader gets.
    const image = await createImageBitmap(await this.fetch(file), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const picture = new Texture(image);
    picture.flipY = false;
    picture.colorSpace = SRGBColorSpace;
    picture.minFilter = LinearMipmapLinearFilter;
    picture.magFilter = LinearFilter;
    picture.anisotropy = 8;
    picture.needsUpdate = true;
    await (this.handedOver = this.handedOver.then(() => new Promise<void>((done) => window.setTimeout(() => {
      this.gl.initTexture(picture);
      // The graphics card has its own copy now.
      image.close();
      done();
    }, APART))));
    return picture;
  }
}
