import { say } from './language';
import { linkTo, NotHere, openLink, readLink, writeLink, type LinkTools } from './link';

/** Seconds that a message stays: a confirmation, and one with something to read. */
const BRIEF = 2.5;
const LONG = 10;

/** Makes links to the current view, and opens the one in the address. */
export class Sharing {
  private readonly tools: LinkTools;
  /** Tells which moment is being shown, as it is written in an address. The sky and the planets depend on it, so every link holds it. */
  private readonly moment: () => string;
  private readonly message = document.querySelector<HTMLElement>('#message')!;
  private timer = 0;
  /** Counts journeys, so that a link that took long to look up does not undo a later one. */
  private journey = 0;
  private opening = false;

  constructor(tools: LinkTools, moment: () => string) {
    this.tools = tools;
    this.moment = moment;
    document.querySelector('#copy-link')!.addEventListener('click', () => void this.copy());
  }

  /** Copies a link to exactly this view, and puts it in the address too. */
  async copy(): Promise<void> {
    let url: string;
    try {
      const link = writeLink(await linkTo(this.tools));
      url = `${location.origin}${location.pathname}?${this.moment()}#${link}`;
      history.replaceState(null, '', url);
    } catch (error) {
      console.warn('Could not make a link', error);
      this.say('The link could not be made. Check the connection and try again.', LONG);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      this.say('Link copied', BRIEF);
    } catch {
      this.say('The browser did not allow copying. The link is in the address bar instead.', LONG);
    }
  }

  /** Goes to the view in an address: at once, or by flying there. Says whether nobody went elsewhere in the meantime. */
  async open(hash: string, fly: boolean): Promise<boolean> {
    const mine = ++this.journey;
    const link = readLink(hash);
    if (!link) {
      this.say('This link is damaged, so its view cannot be shown.', LONG);
      return true;
    }
    this.opening = true;
    this.say('Opening the link…');
    let problem = '';
    try {
      const show = await openLink(this.tools, link);
      if (mine === this.journey) show(fly);
    } catch (error) {
      console.warn('The link did not open', error);
      problem = error instanceof NotHere ? error.message : 'The link could not be opened. Check the connection and try again.';
    }
    if (mine !== this.journey) return false;
    this.opening = false;
    this.say(problem, LONG);
    return true;
  }

  /** Somebody has taken the controls, so forget a link that is still being looked up. */
  interrupt(): void {
    this.journey++;
    if (this.opening) this.say('');
    this.opening = false;
  }

  /** Shows a message, for some seconds or until the next one. */
  private say(text: string, seconds?: number): void {
    window.clearTimeout(this.timer);
    // Screen readers only announce what is different.
    const words = say(text);
    this.message.textContent = words !== '' && words === this.message.textContent ? `${words}\u00A0` : words;
    if (seconds !== undefined) this.timer = window.setTimeout(() => (this.message.textContent = ''), seconds * 1000);
  }
}
