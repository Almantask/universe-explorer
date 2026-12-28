import type { Site } from '@universe/engine';
import type { Kind, Material } from './buildings';

/** What walls or a roof can look like: a colour, what it is made of, and how common that is compared with the others. */
export type Look = readonly [colour: number, material: Material, share?: number];

/**
 * How people build in a part of the world. No open data says what the walls of most buildings look
 * like, so these are typical ones, put together by eye. Each building gets one of them, always the same.
 */
export interface Region {
  name: string;
  /** Share of small houses, and of blocks of flats up to five floors, that have a pitched roof. */
  pitched: { house: number; flats: number };
  /** Share of the pitched roofs that slope to all sides. */
  hipped: number;
  /** Metres up for each metre inwards. */
  slope: readonly [least: number, most: number];
  /** Floors of houses and of flats of unknown height: the least and the most. */
  floors: { house: readonly [number, number]; flats: readonly [number, number] };
  chimneys: number;
  /** Share of the blocks of flats that were put together from ready-made panels. */
  panels: number;
  house: readonly Look[];
  flats: readonly Look[];
  roofs: readonly Look[];
}

const BALTIC: Region = {
  name: 'baltic', pitched: { house: 0.95, flats: 0.35 }, hipped: 0.2, slope: [0.6, 1.05], floors: { house: [1, 2], flats: [2, 5] }, chimneys: 0.85, panels: 0.55,
  house: [[0xc79a55, 'boards', 2], [0xd9bd7a, 'boards', 2], [0x7f9376, 'boards'], [0x8a6a4c, 'boards', 2], [0xa9a69c, 'boards'], [0xe2d6b8, 'plaster', 3], [0xe8e4da, 'plaster', 3], [0xcfa98a, 'plaster'], [0xcdc7b8, 'brick', 3], [0x9c5a44, 'brick', 2]],
  flats: [[0xc4bfb4, 'concrete', 3], [0xcdc6b6, 'brick', 3], [0xe0c48a, 'plaster', 2], [0xdcd6ca, 'plaster', 2], [0xbfcbb5, 'plaster'], [0xcfa98a, 'plaster'], [0xa86650, 'brick']],
  roofs: [[0x8f4c3a, 'tiles', 3], [0x6e4a3b, 'tiles', 2], [0x565b5f, 'metal', 3], [0x7b7a75, 'slate', 3], [0x74362c, 'metal', 2], [0x3f4549, 'metal']],
};
const EAST: Region = {
  ...BALTIC, name: 'east', pitched: { house: 0.95, flats: 0.2 }, panels: 0.65, floors: { house: [1, 2], flats: [3, 9] },
  roofs: [[0x7d7c78, 'slate', 4], [0x5a6b5c, 'metal'], [0x7a3b30, 'metal', 2], [0x4d5a66, 'metal'], [0x8f4c3a, 'tiles']],
};
const NORDIC: Region = {
  name: 'nordic', pitched: { house: 0.96, flats: 0.6 }, hipped: 0.08, slope: [0.5, 0.85], floors: { house: [1, 2], flats: [3, 5] }, chimneys: 0.8, panels: 0.25,
  house: [[0x8c3a2c, 'boards', 5], [0xe9e6dc, 'boards', 4], [0xd9b868, 'boards', 3], [0x8f9a96, 'boards', 2], [0x3f4344, 'boards'], [0x9d5b45, 'brick', 2]],
  flats: [[0xdcc48f, 'plaster', 3], [0xe3ddcf, 'plaster', 3], [0x9d5b45, 'brick', 3], [0xc58f69, 'plaster'], [0xb9b6ad, 'concrete']],
  roofs: [[0x8c4735, 'tiles', 4], [0x3c3f41, 'tiles', 3], [0x55504b, 'metal', 2], [0x2f3335, 'slate', 2]],
};
const BRITISH: Region = {
  name: 'british', pitched: { house: 0.98, flats: 0.6 }, hipped: 0.3, slope: [0.65, 0.95], floors: { house: [2, 2], flats: [3, 5] }, chimneys: 0.9, panels: 0.05,
  house: [[0x8d5b48, 'brick', 5], [0xa9785a, 'brick', 3], [0xb9a077, 'brick', 2], [0xe6e1d3, 'plaster', 2], [0xa8a08d, 'stone', 2]],
  flats: [[0x8d5b48, 'brick', 4], [0xb9a077, 'brick', 4], [0xe6e1d3, 'plaster', 2], [0x7e7a73, 'brick']],
  roofs: [[0x4c4e54, 'slate', 5], [0x74493b, 'tiles', 4], [0x5a4a42, 'tiles', 2]],
};
const LOWLANDS: Region = {
  name: 'lowlands', pitched: { house: 0.92, flats: 0.4 }, hipped: 0.12, slope: [0.75, 1.25], floors: { house: [2, 3], flats: [3, 5] }, chimneys: 0.8, panels: 0.1,
  house: [[0x80503f, 'brick', 5], [0x62463c, 'brick', 3], [0xa9785a, 'brick', 3], [0xc3b08f, 'brick'], [0xe4dfd2, 'plaster', 2], [0x4e4a48, 'brick']],
  flats: [[0x80503f, 'brick', 4], [0x62463c, 'brick', 2], [0xb79f7c, 'brick', 3], [0xd8d2c5, 'plaster', 2], [0x565250, 'brick']],
  roofs: [[0x8d4a35, 'tiles', 5], [0x44464a, 'tiles', 4], [0x5b3f36, 'tiles', 2], [0x4a4d53, 'slate']],
};
const CENTRAL: Region = {
  name: 'central', pitched: { house: 0.95, flats: 0.75 }, hipped: 0.3, slope: [0.65, 1.1], floors: { house: [1, 2], flats: [3, 5] }, chimneys: 0.85, panels: 0.25,
  house: [[0xebe6d9, 'plaster', 5], [0xe6d3a3, 'plaster', 4], [0xd9b98a, 'plaster', 2], [0xc9cbb4, 'plaster'], [0xd3a78c, 'plaster'], [0xa3694f, 'brick']],
  flats: [[0xe6dcc3, 'plaster', 4], [0xdcc08c, 'plaster', 3], [0xd2cbbd, 'plaster', 3], [0xc7a083, 'plaster', 2], [0xb7c0b2, 'plaster'], [0xc4bfb4, 'concrete']],
  roofs: [[0x98503a, 'tiles', 6], [0x7a4333, 'tiles', 4], [0x4a4a4c, 'tiles', 2], [0x54575b, 'slate']],
};
const FRANCE: Region = {
  name: 'france', pitched: { house: 0.96, flats: 0.6 }, hipped: 0.35, slope: [0.7, 1.15], floors: { house: [1, 2], flats: [4, 6] }, chimneys: 0.9, panels: 0.1,
  house: [[0xe7dfcb, 'plaster', 5], [0xd9c8a4, 'plaster', 3], [0xc5b594, 'stone', 3], [0xa9674e, 'brick'], [0xf0ece2, 'plaster', 2]],
  flats: [[0xd9ccb0, 'stone', 6], [0xe2dac6, 'plaster', 3], [0xcfc4ad, 'concrete'], [0xb98f73, 'brick']],
  roofs: [[0x565b66, 'slate', 4], [0x8a4f3b, 'tiles', 4], [0x7c8288, 'metal', 3]],
};
const SOUTH: Region = {
  name: 'south', pitched: { house: 0.7, flats: 0.45 }, hipped: 0.3, slope: [0.3, 0.45], floors: { house: [1, 2], flats: [3, 6] }, chimneys: 0.4, panels: 0.02,
  house: [[0xefe8d8, 'plaster', 6], [0xe5c79a, 'plaster', 3], [0xd9a679, 'plaster', 2], [0xcf8f6b, 'plaster'], [0xc4ad86, 'stone', 2]],
  flats: [[0xe6d6b5, 'plaster', 4], [0xd9b284, 'plaster', 3], [0xc98f6d, 'plaster', 2], [0xe9e4d8, 'plaster', 3], [0xa7654b, 'brick', 2]],
  roofs: [[0xb0704f, 'tiles', 6], [0x9c5d42, 'tiles', 4], [0xc08a64, 'tiles', 3]],
};
const NORTH_AMERICA: Region = {
  name: 'north america', pitched: { house: 0.95, flats: 0.35 }, hipped: 0.4, slope: [0.4, 0.7], floors: { house: [1, 2], flats: [2, 5] }, chimneys: 0.45, panels: 0.02,
  house: [[0xe8e5dc, 'boards', 5], [0xc9c3b2, 'boards', 3], [0x9fb0b8, 'boards', 2], [0xb7a98b, 'boards', 3], [0x865847, 'brick', 3], [0x707a72, 'boards'], [0xdccfa8, 'plaster', 2]],
  flats: [[0x865847, 'brick', 5], [0xb09478, 'brick', 3], [0xcfc7b7, 'plaster', 2], [0x6f4336, 'brick', 2], [0xbab4a8, 'concrete', 2]],
  roofs: [[0x57534e, 'slate', 5], [0x6f665c, 'slate', 4], [0x4a4644, 'slate', 3], [0x7d6b5a, 'slate', 2]],
};
const LATIN: Region = {
  name: 'latin america', pitched: { house: 0.35, flats: 0.1 }, hipped: 0.2, slope: [0.2, 0.4], floors: { house: [1, 2], flats: [3, 6] }, chimneys: 0.02, panels: 0,
  house: [[0xefe6d2, 'plaster', 4], [0xe0a458, 'plaster', 2], [0xc96f4a, 'plaster', 2], [0x7fa7b0, 'plaster', 2], [0xd7c06a, 'plaster', 2], [0xb0694c, 'brick', 3], [0xb7b2a8, 'concrete', 2]],
  flats: [[0xe5dcc8, 'plaster', 4], [0xb0694c, 'brick', 3], [0xd9b284, 'plaster', 2], [0xc9c4b9, 'concrete', 2]],
  roofs: [[0xa7674a, 'tiles', 4], [0x8d9193, 'metal', 4], [0x7d5442, 'metal', 2]],
};
const DESERT: Region = {
  name: 'desert', pitched: { house: 0.03, flats: 0.01 }, hipped: 0.3, slope: [0.25, 0.4], floors: { house: [1, 3], flats: [3, 7] }, chimneys: 0, panels: 0,
  house: [[0xdcc8a0, 'plaster', 5], [0xe9dfc9, 'plaster', 4], [0xc9ab80, 'plaster', 3], [0xb98d68, 'brick', 2], [0xc8bba0, 'stone', 2]],
  flats: [[0xd9c7a2, 'plaster', 5], [0xe6dcc8, 'plaster', 4], [0xbb8b67, 'brick', 3], [0xbfb39c, 'concrete', 2]],
  roofs: [[0xa7674a, 'tiles', 1]],
};
const AFRICA: Region = {
  name: 'africa', pitched: { house: 0.85, flats: 0.25 }, hipped: 0.45, slope: [0.2, 0.4], floors: { house: [1, 1], flats: [2, 5] }, chimneys: 0, panels: 0,
  house: [[0xd9c39a, 'plaster', 4], [0xe7dcc4, 'plaster', 3], [0xb9875f, 'plaster', 3], [0xa3694a, 'brick', 2], [0x9fb39f, 'plaster'], [0xb4ada1, 'concrete', 3]],
  flats: [[0xe2d5b8, 'plaster', 4], [0xc9b48e, 'plaster', 3], [0xb4ada1, 'concrete', 2]],
  roofs: [[0x8f8d88, 'metal', 5], [0x93573d, 'metal', 5], [0x6e4636, 'metal', 2], [0x54708a, 'metal']],
};
const SOUTH_ASIA: Region = {
  name: 'south asia', pitched: { house: 0.15, flats: 0.02 }, hipped: 0.3, slope: [0.25, 0.5], floors: { house: [1, 3], flats: [3, 7] }, chimneys: 0, panels: 0,
  house: [[0xe6d9bb, 'plaster', 3], [0xd99f6a, 'plaster', 2], [0x9cc0b0, 'plaster', 2], [0xc8a0a0, 'plaster', 2], [0xb0674b, 'brick', 3], [0xb5afa4, 'concrete', 3]],
  flats: [[0xdccfb2, 'plaster', 4], [0xc9b9a0, 'plaster', 2], [0xc98e68, 'plaster', 2], [0xb5afa4, 'concrete', 3]],
  roofs: [[0x9a5b44, 'tiles', 3], [0x8c8f90, 'metal', 4], [0x6a7f94, 'metal']],
};
const SOUTH_EAST_ASIA: Region = {
  name: 'south-east asia', pitched: { house: 0.85, flats: 0.15 }, hipped: 0.5, slope: [0.35, 0.65], floors: { house: [1, 2], flats: [3, 6] }, chimneys: 0, panels: 0,
  house: [[0xe9e0ca, 'plaster', 4], [0xcfd6bf, 'plaster', 2], [0xd9b98a, 'plaster', 2], [0x9d7a58, 'boards', 2], [0xb7b2a8, 'concrete', 2]],
  flats: [[0xe2dac6, 'plaster', 4], [0xc7c1b3, 'concrete', 3], [0xcfb08a, 'plaster', 2]],
  roofs: [[0x9b5338, 'tiles', 5], [0x8c8f90, 'metal', 3], [0x4e6f8d, 'metal', 2], [0x5e7a5e, 'metal']],
};
const EAST_ASIA: Region = {
  name: 'east asia', pitched: { house: 0.5, flats: 0.12 }, hipped: 0.35, slope: [0.35, 0.55], floors: { house: [1, 3], flats: [5, 11] }, chimneys: 0.02, panels: 0.15,
  house: [[0xd8d3c7, 'plaster', 4], [0xb5a48c, 'brick', 2], [0xa3705a, 'brick', 3], [0xc4c2bc, 'concrete', 3]],
  flats: [[0xddd4c3, 'plaster', 4], [0xc9ab8d, 'plaster', 3], [0xb8b6b0, 'concrete', 2], [0xe5e1d8, 'plaster', 3]],
  roofs: [[0x5a5f64, 'tiles', 4], [0x8a4b3a, 'tiles', 2], [0x4e6f9a, 'metal', 3]],
};
const JAPAN: Region = {
  name: 'japan', pitched: { house: 0.88, flats: 0.12 }, hipped: 0.45, slope: [0.35, 0.55], floors: { house: [2, 2], flats: [3, 6] }, chimneys: 0.01, panels: 0,
  house: [[0xd9d3c5, 'boards', 4], [0xb9ad99, 'boards', 3], [0xe8e6e0, 'plaster', 3], [0x86786a, 'boards', 2], [0x5d5a57, 'boards', 2], [0xa99f90, 'plaster', 2]],
  flats: [[0xd3cbbd, 'brick', 4], [0xb39c86, 'brick', 3], [0xe4e1da, 'plaster', 3], [0x8f7564, 'brick', 2]],
  roofs: [[0x4b5058, 'tiles', 6], [0x5f5a58, 'slate', 4], [0x6d4a40, 'tiles', 2], [0x3f5468, 'tiles']],
};
const OCEANIA: Region = {
  name: 'oceania', pitched: { house: 0.95, flats: 0.4 }, hipped: 0.65, slope: [0.35, 0.55], floors: { house: [1, 1], flats: [2, 4] }, chimneys: 0.25, panels: 0,
  house: [[0xa8694f, 'brick', 4], [0xcdb48f, 'brick', 3], [0xe9e6dc, 'boards', 3], [0xd9cfbb, 'plaster', 3], [0x9aa39f, 'boards']],
  flats: [[0xa8694f, 'brick', 3], [0xd9d2c4, 'plaster', 3], [0xbab4a8, 'concrete', 2]],
  roofs: [[0x9a5642, 'tiles', 3], [0x6a5a52, 'tiles', 3], [0x7d8488, 'metal', 4], [0x565c60, 'metal', 2], [0xc9c5b9, 'metal']],
};

/** Boxes of west, south, east and north. The first that holds a place counts, so small ones come before those around them. */
const WHERE: readonly (readonly [Region, west: number, south: number, east: number, north: number])[] = [
  [JAPAN, 129.8, 30, 146.5, 45.8], [EAST_ASIA, 118, 21, 130.9, 43.5],
  [BALTIC, 20.6, 53.9, 28.3, 59.8],
  [LOWLANDS, 3.2, 50.7, 7.2, 53.7], [LOWLANDS, 2.5, 51, 3.3, 51.5], [LOWLANDS, 7, 52.2, 11.5, 54.9], [LOWLANDS, 8, 54.5, 12.7, 57.8],
  [BRITISH, -11, 49.8, 1.8, 61],
  [NORDIC, 4, 55.3, 31.5, 71.5], [NORDIC, -25, 61, -5, 67],
  [SOUTH, -10, 35.9, -1.9, 43.9], [SOUTH, -1.9, 38, 4.4, 42.6], [SOUTH, 3, 43, 7.6, 44.8], [SOUTH, 6.6, 35.4, 13.7, 45.9], [SOUTH, 12, 35.4, 20.2, 45.5], [SOUTH, 20.2, 34.5, 45, 42],
  [FRANCE, -5.2, 42.3, 7.7, 51.1],
  [CENTRAL, 5.8, 45.4, 24.2, 54.9], [CENTRAL, 20, 42, 29.8, 48.3],
  [EAST, 22, 42, 180, 78],
  [LATIN, -118, 14, -86, 31.8], [LATIN, -118, -56, -34, 25], [NORTH_AMERICA, -180, 24, -50, 80],
  [OCEANIA, 112, -48, 180, -10.5], [OCEANIA, 150, -48, 180, 0],
  [DESERT, -18, 17, 60, 37.5], [DESERT, 44, 12, 63, 40], [AFRICA, -26, -36, 52, 17],
  [SOUTH_ASIA, 60, 5, 92.5, 28], [SOUTH_ASIA, 60, 28, 81, 35.5], [SOUTH_EAST_ASIA, 92, -11.5, 155, 21.5], [EAST_ASIA, 74, 18, 135, 53.5],
];

/** How people build around a place. */
export function regionAt({ latitude, longitude }: Site): Region {
  return WHERE.find(([, west, south, east, north]) => longitude >= west && longitude <= east && latitude >= south && latitude <= north)?.[0] ?? CENTRAL;
}

/** How likely it is that a building of a kind has a pitched roof, from 0 to 1. */
export function pitchedChance({ pitched }: Region, kind: Kind, floors: number, area: number): number {
  if (area > 1400 && kind !== 'church') return 0;
  switch (kind) {
    case 'church':
      return Math.max(0.3, pitched.house);
    case 'house':
      return pitched.house;
    case 'farm':
      return Math.min(0.95, pitched.house + 0.3);
    case 'garage':
      return pitched.house * 0.45;
    case 'greenhouse':
      return 1;
    case 'shop':
    case 'office':
    case 'industry':
      return area < 500 && floors <= 3 ? pitched.flats * 0.7 : 0;
    default:
      return floors > 5 ? 0 : area < 300 ? (pitched.house + pitched.flats) / 2 : pitched.flats;
  }
}
