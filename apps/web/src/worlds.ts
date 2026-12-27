import { MOONS } from '@universe/layers';
import type { Body } from './placeholder/world';

/** What the texts need to know about the moons and small worlds that spacecraft have mapped. */
interface MappedWorld {
  /** Which of the texts about the ground goes with it. */
  ground: 'ice' | 'lava' | 'Titan' | 'asteroid';
  /** Hours for one turn against the stars. For a moon that is one trip round its planet too. */
  hours: number;
  /** Whether much of it has never been photographed, or its map is not what eyes would see. */
  map?: 'unseen' | 'hazy';
  /** Whether the photos were taken in colour. */
  coloured?: true;
}

const MAPPED: Record<string, MappedWorld> = {
  Phobos: { ground: 'asteroid', hours: 7.654 },
  Io: { ground: 'lava', hours: 42.46, coloured: true },
  Europa: { ground: 'ice', hours: 85.23 },
  Ganymede: { ground: 'ice', hours: 171.7, coloured: true },
  Callisto: { ground: 'ice', hours: 400.5 },
  Mimas: { ground: 'ice', hours: 22.6 },
  Enceladus: { ground: 'ice', hours: 32.9 },
  Tethys: { ground: 'ice', hours: 45.3 },
  Dione: { ground: 'ice', hours: 65.7 },
  Rhea: { ground: 'ice', hours: 108.4 },
  Titan: { ground: 'Titan', hours: 382.7, map: 'hazy' },
  Iapetus: { ground: 'ice', hours: 1903.9 },
  Triton: { ground: 'ice', hours: 141, map: 'unseen', coloured: true },
  Charon: { ground: 'ice', hours: 153.3, map: 'unseen' },
  Pluto: { ground: 'ice', hours: 153.3, map: 'unseen' },
  Ceres: { ground: 'asteroid', hours: 9.074 },
  Vesta: { ground: 'asteroid', hours: 5.342 },
  Bennu: { ground: 'asteroid', hours: 4.296 },
};
export const mappedWorld = (name: string): MappedWorld | null => MAPPED[name] ?? null;

/** Hours for one turn against the stars. */
const TURN_HOURS: Record<string, number> = { Mercury: 1407.6, Venus: 5832.5, Earth: 23.93, Moon: 655.7, Mars: 24.62, Jupiter: 9.925, Saturn: 10.66, Uranus: 17.24, Neptune: 16.11 };
export const turnHours = (name: string): number => TURN_HOURS[name] ?? MAPPED[name]!.hours;

/** What a moon goes round, or null for anything else. */
export const planetOf = (name: string): string | null => MOONS.find((moon) => moon.name === name)?.around ?? null;

/** Which texts go with the ground of a planet, moon or small world. */
export const groundTopic = ({ name, eyeHeight }: Pick<Body, 'name' | 'eyeHeight'>): string => `ground of ${eyeHeight === null ? 'gas' : (MAPPED[name]?.ground ?? name)}`;

/** About how many metres there are between two measured heights: around a few places, if those are finer, and everywhere else. */
export const HEIGHTS_EVERY: Record<string, readonly [fine: number | null, coarse: number]> = {
  Moon: [200, 1300],
  Mars: [300, 2600],
  Mercury: [900, 4000],
  // Its radar looked at patches this wide.
  Venus: [null, 10_000],
  Phobos: [null, 100],
  Ceres: [200, 700],
  Vesta: [100, 400],
  Pluto: [500, 2000],
  Charon: [null, 900],
  Bennu: [null, 0.4],
};
