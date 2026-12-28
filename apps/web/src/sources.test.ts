import { describe, expect, it } from 'vitest';
import { Imagery, tileAt } from '@universe/layers';
import { EARTH_SOURCES } from './sources';

describe('whose photos are on the ground', () => {
  const imagery = new Imagery(EARTH_SOURCES.images);
  const at = (latitude: number, longitude: number, z: number) => imagery.sourcesOf(tileAt({ latitude, longitude }, z));

  // All of these lay partly or wholly outside the outlines once, with nothing but a blurred picture from a satellite.
  it.each([
    ['Palanga, the pier', 55.9195, 21.0515, 'geoportal'],
    ['Palanga, the main street', 55.918, 21.066, 'geoportal'],
    ['Klaipėda, the harbour', 55.708, 21.122, 'geoportal'],
    ['Nida', 55.3035, 21.006, 'geoportal'],
    ['Druskininkai', 54.0165, 23.9725, 'geoportal'],
    ['Den Helder', 52.9563, 4.7608, 'beeldmateriaal'],
    ['Vlissingen', 51.4426, 3.5736, 'beeldmateriaal'],
    ['Terneuzen', 51.336, 3.828, 'beeldmateriaal'],
    ['Scheveningen, the beach', 52.115, 4.28, 'beeldmateriaal'],
    ['El Paso', 31.7587, -106.4869, 'nationalMap'],
    ['Detroit', 42.3314, -83.0458, 'nationalMap'],
    ['Halluin', 50.7836, 3.1256, 'ign'],
    ['Menton', 43.775, 7.502, 'ign'],
    ['Basel', 47.5596, 7.5886, 'swisstopo'],
    ['Lustenau', 47.427, 9.6586, 'basemapAt'],
    ['Melilla', 35.2937, -2.9383, 'pnoa'],
    ['Ceuta', 35.8894, -5.3198, 'pnoa'],
    ['Irun', 43.339, -1.789, 'pnoa'],
    ['Český Těšín', 49.7461, 18.6261, 'cuzk'],
    ['Passau', 48.5747, 13.4609, 'bavaria'],
    ['Wakkanai', 45.4157, 141.673, 'gsi'],
  ])('has sharp ones of %s', (_, latitude, longitude, source) => {
    for (const z of [14, 15, 16]) expect(at(latitude, longitude, z), `level ${z}`).toEqual([source]);
  });

  it.each([
    ['Riga', 56.9496, 24.1052],
    ['Kaliningrad', 54.7104, 20.4522],
    ['Brussels', 50.8466, 4.3528],
    ['Lisbon', 38.7223, -9.1393],
    ['the middle of the Baltic Sea', 56.5, 19.0],
  ])('leaves %s to the satellite', (_, latitude, longitude) => {
    expect(at(latitude, longitude, 14)).toEqual(['eox']);
  });
});
