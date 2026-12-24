import { SeaLevel, type Earth } from '@universe/layers';
import type { GoogleTiles } from '@universe/layers/google';
import { openDialogs } from './creditsWindow';

const STORED = 'google-map-tiles-key';

/** What to tell somebody whose key did not work. */
export function whyRefused(status: number): string {
  if (status === 400) return 'Google does not know this key.';
  if (status === 403) return 'Google does not send its tiles for this key. Either the Map Tiles API is not switched on for it, or its billing address is in the European Economic Area.';
  if (status === 429) return 'This key has been used too often for now.';
  return status === 0 ? 'Google could not be reached.' : `Google did not answer as it should (${status}).`;
}

/** The window to switch Google's 3D tiles on with a key of one's own, and off again. */
export function attachGoogle(earth: Earth): { readonly credits: string } {
  const dialog = document.querySelector<HTMLDialogElement>('#google-window')!;
  const form = document.querySelector<HTMLFormElement>('#google-form')!;
  const input = document.querySelector<HTMLInputElement>('#google-key')!;
  const forget = document.querySelector<HTMLButtonElement>('#google-forget')!;
  const status = document.querySelector<HTMLElement>('#google-status')!;
  let tiles: GoogleTiles | null = null;
  /** Counts the switches, so that a slow one does not undo a later one. */
  let turn = 0;

  const stop = () => {
    turn++;
    earth.standIn = null;
    tiles?.dispose();
    tiles = null;
  };
  const start = async (key: string) => {
    stop();
    const mine = turn;
    status.textContent = 'On. Fly down to a city to see it.';
    try {
      // Only people who use them have to download the code for them.
      const [{ GoogleTiles }, heights] = await Promise.all([import('@universe/layers/google'), fetch(`${import.meta.env.BASE_URL}sea-level.bin`)]);
      if (!heights.ok) throw new Error(`sea-level.bin: ${heights.status}`);
      const seaLevel = new SeaLevel(await heights.arrayBuffer());
      if (mine !== turn) return;
      earth.standIn = tiles = new GoogleTiles({ key, seaLevel, onRefused: (code) => (status.textContent = `${whyRefused(code)} Our own ground and buildings are shown instead.`) });
    } catch (error) {
      console.warn('Google tiles did not start', error);
      if (mine === turn) status.textContent = 'This part of the page did not load. Try again.';
    }
  };
  const show = (key: string | null) => {
    input.value = key ?? '';
    forget.hidden = key === null;
    if (key === null) status.textContent = '';
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const key = input.value.trim();
    if (!key) return;
    localStorage.setItem(STORED, key);
    show(key);
    void start(key);
  });
  forget.addEventListener('click', () => {
    localStorage.removeItem(STORED);
    stop();
    show(null);
    input.focus();
  });
  openDialogs(dialog, document.querySelector<HTMLButtonElement>('#google-open')!);
  const key = localStorage.getItem(STORED);
  show(key);
  if (key) void start(key);
  return {
    get credits() {
      return tiles?.credits ?? '';
    },
  };
}
