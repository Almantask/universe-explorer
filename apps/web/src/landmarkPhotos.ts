import photos from './landmarkPhotos.json';
import type { Source } from './credits';

/** The open photos on Wikimedia Commons that each landmark was measured and drawn from: file, author and licence. */
export const PHOTOS = photos as unknown as Record<string, [file: string, author: string, licence: string][]>;

export const pageOf = (file: string): string => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replaceAll(' ', '_'))}`;

/** Who took the photos of a landmark, each with a link to it. */
export function photosOf(id: string): Pick<Source, 'name' | 'url'>[] {
  return (PHOTOS[id] ?? []).map(([file, author, licence]) => ({ name: `${author} (${licence})`, url: pageOf(file) }));
}
