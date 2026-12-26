import type { Site } from '@universe/engine';
import { HOMESTEAD } from '@universe/layers';
import { CITIES } from './sources';

/** What the address calls the place with everything that opens up. */
export const MICROSCOPE = 'microscope';

/** Where the address asks to start: a city by name, the microscope, or "latitude,longitude" with an optional distance in metres. */
export interface Place {
  title: string | null;
  site: Site;
  metres: number | null;
  /** With the homestead, which is made up, and the things to zoom into. */
  microscope?: boolean;
}

export function readPlace(hash: string): Place {
  // Birštonas is listed as birstonas.
  const text = decoded(hash.replace(/^#/, '')).trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const [first, ...rest] = text.split(',');
  const [latitude, longitude, metres] = [first!, ...rest].map((part) => (part.trim() === '' ? NaN : Number(part)));
  if (valid(latitude, -90, 90) && valid(longitude, -180, 180)) {
    return { title: null, site: { latitude: latitude!, longitude: longitude! }, metres: valid(metres, 1, 1e27) ? metres! : null };
  }
  if (first === MICROSCOPE) return { title: 'the homestead', site: HOMESTEAD.site, metres: HOMESTEAD.distance, microscope: true };
  const { home } = (Object.hasOwn(CITIES, first!) && CITIES[first!]) || Object.values(CITIES)[0]!;
  return { title: home.title, site: { latitude: home.latitude, longitude: home.longitude }, metres: null };
}

/** Undoes the % signs of an address. Text that is not a proper address stays as it is. */
export function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** The planet positions are good for the years 1700 to 2200. */
export const FIRST_MOMENT = Date.UTC(1700, 0, 1);
export const LAST_MOMENT = Date.UTC(2201, 0, 1) - 1;

/** The moment to show, from "?time=2027-01-01T00:00Z" in the address, if it says so. */
export function readTime(search: string): Date | null {
  const time = new Date(new URLSearchParams(search).get('time') ?? NaN);
  return valid(time.getTime(), FIRST_MOMENT, LAST_MOMENT) ? time : null;
}

function valid(value: number | undefined, low: number, high: number): boolean {
  return value !== undefined && value >= low && value <= high;
}
