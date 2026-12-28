import type { Site } from '@universe/engine';
import { language } from './language';

/** What a clock on the wall shows. */
export interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const MINUTE = 60_000;
const formats = new Map<string, Intl.DateTimeFormat>();
/** Making one of these takes far longer than using it. */
function format(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale} ${JSON.stringify(options)}`;
  let made = formats.get(key);
  if (!made) formats.set(key, (made = new Intl.DateTimeFormat(locale, options)));
  return made;
}

/** The time zone of whoever looks. */
export const ownZone = (): string => format('en-US', {}).resolvedOptions().timeZone;

let find: ((latitude: number, longitude: number) => string) | null = null;
/** Fetches the map of time zones. Until then nothing is known about them. */
export async function loadZones(): Promise<void> {
  find ??= (await import('@photostructure/tz-lookup')).default;
}

/** The time zone of a place, or null if it is not known, or not to this browser. */
export function zoneAt({ latitude, longitude }: Site): string | null {
  if (!find) return null;
  try {
    return format('en-US', { timeZone: find(latitude, longitude) }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

/** What the clocks show in a time zone. */
export function wallTime(zone: string, date: Date): WallTime {
  const parts = format('en-US', { timeZone: zone, calendar: 'gregory', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)!.value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}

/** The moment at which the clocks in a time zone show something. If they skip it in spring, it is the one an hour on. */
export function momentOf(zone: string, { year, month, day, hour, minute }: WallTime): Date {
  const wanted = Date.UTC(year, month - 1, day, hour, minute);
  let at = wanted;
  // The second round only matters around the hour at which the clocks change.
  for (let i = 0; i < 2; i++) {
    const shown = wallTime(zone, new Date(at));
    at += wanted - Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute);
  }
  return new Date(at);
}

/** The day around a moment: when it starts and ends in a time zone. Twice a year it has 23 or 25 hours. */
export function dayAround(zone: string, date: Date): { start: Date; end: Date } {
  const wall = { ...wallTime(zone, date), hour: 0, minute: 0 };
  const next = new Date(Date.UTC(wall.year, wall.month - 1, wall.day + 1));
  return { start: momentOf(zone, wall), end: momentOf(zone, { ...wall, year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() }) };
}

/** The same time of day some days later. */
export function daysOn(zone: string, date: Date, days: number): Date {
  const wall = wallTime(zone, date);
  const next = new Date(Date.UTC(wall.year, wall.month - 1, wall.day + days));
  const seconds = date.getTime() % MINUTE;
  return new Date(momentOf(zone, { ...wall, year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() }).getTime() + seconds);
}

const two = (value: number) => String(value).padStart(2, '0');
/** As a box for a date and a time wants it. */
export const forInput = ({ year, month, day, hour, minute }: WallTime): string => `${String(year).padStart(4, '0')}-${two(month)}-${two(day)}T${two(hour)}:${two(minute)}`;
export function fromInput(text: string): WallTime | null {
  const parts = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(text);
  if (!parts) return null;
  const [year, month, day, hour, minute] = parts.slice(1).map(Number) as [number, number, number, number, number];
  return { year, month, day, hour, minute };
}

const LOCALES = { en: 'en-GB', lt: 'lt-LT' } as const;
/** Such as 14:05, which everybody can read. */
export const clockText = ({ hour, minute }: WallTime): string => `${two(hour)}:${two(minute)}`;
export const dateText = (zone: string, date: Date, weekday = false): string => format(LOCALES[language()], { timeZone: zone, calendar: 'gregory', year: 'numeric', month: 'long', day: 'numeric', ...(weekday && { weekday: 'long' }) }).format(date);
/** What a time zone is called at a moment, in summer or winter. */
export const zoneText = (zone: string, date: Date): string => format(LOCALES[language()], { timeZone: zone, timeZoneName: 'long' }).formatToParts(date).find(({ type }) => type === 'timeZoneName')?.value ?? zone;
