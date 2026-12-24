import { describe, findOut, TRUTHS, type Details, type Findings } from './details';
import type { PlaceholderWorld } from './placeholder/world';
import { isPlace, type Place, type Subject } from './subjects';

export interface InfoCardOptions {
  world: PlaceholderWorld;
  go: (place: Place) => void;
  /** Something else is being asked about, or nothing any more. */
  onChange: () => void;
  /** Where the keyboard goes when the card closes. */
  after: HTMLElement;
}

/** Says what something on the screen is, how much of it is real, and where that comes from. */
export class InfoCard {
  subject: Subject | null = null;
  private readonly options: InfoCardOptions;
  private found: Findings = {};
  /** What the card shows now, to leave it alone while nothing changes. */
  private shown = '';
  private readonly card = document.querySelector<HTMLElement>('#card')!;
  private readonly title = document.querySelector<HTMLElement>('#card-title')!;
  private readonly truth = document.querySelector<HTMLElement>('#card-truth')!;
  private readonly about = document.querySelector<HTMLElement>('#card-about')!;
  private readonly facts = document.querySelector<HTMLElement>('#card-facts')!;
  private readonly sources = document.querySelector<HTMLElement>('#card-sources')!;
  private readonly goThere = document.querySelector<HTMLButtonElement>('#card-go')!;

  constructor(options: InfoCardOptions) {
    this.options = options;
    document.querySelector('#card-close')!.addEventListener('click', () => this.hide());
    this.goThere.addEventListener('click', () => {
      if (this.subject && isPlace(this.subject)) options.go(this.subject);
    });
  }

  /** `reading` moves the keyboard and screen readers to the card, for whoever asked from there. */
  show(subject: Subject, reading = false): void {
    this.subject = subject;
    this.found = {};
    this.shown = '';
    this.refresh();
    this.card.hidden = false;
    this.card.scrollTop = 0;
    if (reading) this.title.focus();
    this.options.onChange();
    void this.lookUp(subject);
  }

  private async lookUp(subject: Subject): Promise<void> {
    try {
      const found = await findOut(this.options.world, subject);
      if (this.subject !== subject) return;
      this.found = found;
      this.refresh();
    } catch (error) {
      console.warn('Part of the details did not load', error);
    }
  }

  /** Returns whether there was anything to hide. */
  hide(): boolean {
    if (!this.subject) return false;
    this.subject = null;
    if (this.card.contains(document.activeElement)) this.options.after.focus();
    this.card.hidden = true;
    this.options.onChange();
    return true;
  }

  /** Call when more has loaded, because that can change what there is to say. */
  refresh(): void {
    if (!this.subject) return;
    const details = describe(this.options.world, this.subject, this.found);
    const text = JSON.stringify(details);
    if (text === this.shown) return;
    this.shown = text;
    this.fill(details, isPlace(this.subject));
  }

  private fill({ title, truth, about, facts, sources }: Details, reachable: boolean): void {
    this.title.textContent = title;
    this.truth.textContent = TRUTHS[truth];
    this.truth.dataset.truth = truth;
    this.about.textContent = about;
    this.goThere.hidden = !reachable;
    this.facts.replaceChildren(...facts.flatMap(([name, value]) => [create('dt', name), create('dd', value)]));
    this.facts.hidden = facts.length === 0;
    this.sources.replaceChildren(
      ...sources.map(([what, ...from]) => {
        const item = create('li', `${what}: `);
        item.append(...from.flatMap(({ name, url }, i) => [i > 0 ? ', ' : '', linkTo(url, name)]));
        return item;
      }),
      ...(sources.length === 0 ? [create('li', 'None. This page made it up.')] : []),
    );
  }
}

function create(tag: string, text: string): HTMLElement {
  const made = document.createElement(tag);
  made.textContent = text;
  return made;
}

/** A link to somebody else's page, which opens beside this one. */
export function linkTo(url: string, text: string): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = text;
  return link;
}
