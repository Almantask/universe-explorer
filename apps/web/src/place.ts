import type { Site } from '@universe/engine';
import { CITIES } from './sources';

/** Where the address asks to start: a city by name, or "latitude,longitude" with an optional distance in metres. */
export interface Place {
  title: string | null;
  site: Site;
  metres: number | null;
}

export function readPlace(hash: string): Place {
  const text = decodeURIComponent(hash.replace(/^#/, '')).trim().toLowerCase();
  const [first, ...rest] = text.split(',');
  const [latitude, longitude, metres] = [first!, ...rest].map((part) => (part.trim() === '' ? NaN : Number(part)));
  if (valid(latitude, -90, 90) && valid(longitude, -180, 180)) {
    return { title: null, site: { latitude: latitude!, longitude: longitude! }, metres: valid(metres, 1, 1e27) ? metres! : null };
  }
  const { home } = CITIES[first!] ?? Object.values(CITIES)[0]!;
  return { title: home.title, site: { latitude: home.latitude, longitude: home.longitude }, metres: null };
}

/** The moment to show, from "?time=2027-01-01T00:00Z" in the address, or else now. */
export function readTime(search: string): Date {
  const time = new Date(new URLSearchParams(search).get('time') ?? NaN);
  // The planet positions are good for this range.
  return valid(time.getUTCFullYear(), 1700, 2200) ? time : new Date();
}

function valid(value: number | undefined, low: number, high: number): boolean {
  return value !== undefined && value >= low && value <= high;
}
