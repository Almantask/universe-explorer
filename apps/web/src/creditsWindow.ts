import { SOURCES } from './credits';
import { linkTo } from './infoCard';

/** The window that lists everybody whose data is used, and on what terms. */
export function attachCredits(): void {
  const dialog = document.querySelector<HTMLDialogElement>('#credits-window')!;
  const button = document.querySelector<HTMLButtonElement>('#all-credits')!;
  dialog.querySelector('ul')!.append(
    ...Object.values(SOURCES).map(({ name, use, url, credit, licence }) => {
      const item = document.createElement('li');
      const terms = document.createElement('span');
      terms.textContent = `${use}. ${credit === name ? '' : `Credit: ${credit}. `}${licence ? `Licence: ${licence}.` : 'No licence is stated.'}`;
      item.append(linkTo(url, name), ' ', terms);
      return item;
    }),
  );
  openDialogs(dialog, button);
}

/** Makes a button open a window, and a click outside close it, where the browser does not do so itself. */
export function openDialogs(dialog: HTMLDialogElement, button: HTMLButtonElement): void {
  // Older browsers do not open windows from the page itself, or close them with a click outside.
  if (!('commandForElement' in HTMLButtonElement.prototype)) button.addEventListener('click', () => dialog.showModal());
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = ({ clientX: x, clientY: y }: PointerEvent) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return x < left || x > right || y < top || y > bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (event) => (pressedOutside = outside(event)));
  dialog.addEventListener('pointerup', (event) => {
    if (pressedOutside && outside(event)) dialog.close();
  });
}
