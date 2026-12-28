import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';

/** How many photos pipeline/surfaces.py puts under each other. */
const ROWS = 10;
/** It stores the average colour of each photo as this share of full brightness. */
export const AVERAGE = 0.4;

function layered(pixels: Uint8Array, size: number): DataArrayTexture {
  const texture = new DataArrayTexture(pixels, size, size, ROWS);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Even surfaces, until the photos are there. */
export const noSurfaces = (): DataArrayTexture => layered(new Uint8Array(ROWS * 4).map((_, i) => (i % 4 === 3 ? 128 : 170)), 1);

/** Photos of brick, plaster and so on, one in each layer: colours next to their average, and height in place of transparency. */
export async function loadSurfaces(url: string): Promise<DataArrayTexture> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const image = await createImageBitmap(await response.blob());
  const size = image.width / 2;
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, image.width, image.height);
  const pixels = new Uint8Array(size * size * ROWS * 4);
  for (let row = 0; row < size * ROWS; row++) {
    // The first row of a texture is at the bottom of what it is laid on.
    const to = (Math.floor(row / size) * size + (size - 1 - (row % size))) * size * 4;
    const from = row * size * 8;
    for (let i = 0; i < size * 4; i += 4) {
      pixels[to + i] = data[from + i]!;
      pixels[to + i + 1] = data[from + i + 1]!;
      pixels[to + i + 2] = data[from + i + 2]!;
      pixels[to + i + 3] = data[from + size * 4 + i]!;
    }
  }
  image.close();
  return layered(pixels, size);
}
