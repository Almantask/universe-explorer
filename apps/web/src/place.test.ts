import { describe, expect, it } from 'vitest';
import { readPlace, readTime } from './place';

describe('places in the address', () => {
  it('starts in Amsterdam unless told otherwise', () => {
    for (const hash of ['', '#', '#amsterdam', '#nowhere', '#91,4', '#52,181', '#52', '#,']) {
      expect(readPlace(hash).title, hash).toBe('the Rembrandt House');
    }
  });

  it('knows Vilnius by name', () => {
    expect(readPlace('#Vilnius')).toMatchObject({ title: 'the House of Signatories', metres: null });
  });

  it('knows Birštonas and Plungė, with or without their accents', () => {
    for (const hash of ['#birstonas', '#Birštonas', '#Bir%C5%A1tonas']) expect(readPlace(hash).title, hash).toBe("St Anthony's Church");
    for (const hash of ['#plunge', '#Plungė']) expect(readPlace(hash).title, hash).toBe('the Oginski Palace');
  });

  it('knows the homestead, which is the only one with things to zoom into', () => {
    for (const hash of ['#microscope', '#Microscope']) expect(readPlace(hash)).toMatchObject({ title: 'the homestead', microscope: true });
    for (const hash of ['', '#vilnius', '#54.62775,24.03681']) expect(readPlace(hash).microscope, hash).toBeFalsy();
  });

  it('reads coordinates, with or without a distance', () => {
    expect(readPlace('#27.9881,86.925')).toEqual({ title: null, site: { latitude: 27.9881, longitude: 86.925 }, metres: null });
    expect(readPlace('#-33.8568, 151.2153, 50')).toEqual({ title: null, site: { latitude: -33.8568, longitude: 151.2153 }, metres: 50 });
    expect(readPlace('#-33.8568%2C151.2153%2C50').metres).toBe(50);
    expect(readPlace('#0,0').site).toEqual({ latitude: 0, longitude: 0 });
    // A distance that makes no sense is left out.
    for (const metres of ['0', '-5', 'far', '1e99']) expect(readPlace(`#10,20,${metres}`).metres).toBeNull();
  });

  it('falls back to the first city when it makes no sense', () => {
    for (const hash of ['', '#nowhere', '#100%', '#%E0%A4%A', '#constructor', '#toString', '#95,10']) expect(readPlace(hash).title, hash).toBe('the Rembrandt House');
  });
});

describe('the time in the address', () => {
  it('is used when it makes sense', () => {
    expect(readTime('?time=2027-01-01T00:00Z').toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(readTime('?time=2027-01-01T00:00%2B02:00').toISOString()).toBe('2026-12-31T22:00:00.000Z');
  });

  it('is now otherwise', () => {
    for (const search of ['', '?time=', '?time=soon', '?time=0900-01-01T00:00Z', '?other=1']) {
      expect(Math.abs(readTime(search).getTime() - Date.now()), search).toBeLessThan(1000);
    }
  });
});
