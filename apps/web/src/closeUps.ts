import type { Of } from './shots';

/*
 * Close-ups of the ancient Earth: pieces of ground with what lived there, which the view falls down to through clouds.
 * What they look like is only fetched and made once this history is open.
 */

export interface CloseUp {
  /** The step of the history that it belongs to, by its title. */
  step: string;
  /** Where on the ancient Earth it is: one of the places that are known on its maps. */
  place: string;
  /** What to look at, in metres to the east, to the north, and up. */
  spots: Readonly<Record<string, readonly [east: number, north: number, up: number]>>;
}

export const CLOSE_UPS = {
  giants: {
    step: 'Giants',
    place: 'North America',
    spots: { herd: [-3, 1, 5], young: [1.8, -1.2, 2.1], head: [8.8, 0.3, 11.9] },
  },
} as const satisfies Record<string, CloseUp>;
export type CloseUpName = keyof typeof CLOSE_UPS;

/** Which close-up something to look at is in, and where, or null if it is in none. They are written as in `giants/herd`. */
export function spotOf(of: Of): { name: CloseUpName; spot: readonly [number, number, number] } | null {
  if (typeof of !== 'string') return null;
  const [name, spot] = of.split('/') as [CloseUpName, string | undefined];
  const at = spot ? (CLOSE_UPS[name] as CloseUp | undefined)?.spots[spot] : undefined;
  return at ? { name, spot: at } : null;
}
