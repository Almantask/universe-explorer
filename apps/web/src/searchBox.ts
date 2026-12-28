import { say } from './language';
import type { Result } from './search';

export interface SearchBoxOptions {
  /** What matches the text typed so far. */
  find: (text: string) => Result[];
  /** Called the first time the box is used, to load what is only needed for searching. Reports whenever there is more to find. */
  prepare: (more: () => void) => Promise<void>;
  /** Go there. Returns what went wrong, if anything. */
  choose: (result: Result) => Promise<string | null>;
  /** What the box says once it has led there. */
  keep: (result: Result) => string;
  /** Where the keyboard should go afterwards. */
  after: HTMLElement;
}

/** The search box: a list of suggestions that follows what is typed, for mouse, touch, keyboard and screen readers. */
export function attachSearch({ find, prepare, choose, keep, after }: SearchBoxOptions): void {
  const box = document.querySelector<HTMLInputElement>('#search-box')!;
  const list = document.querySelector<HTMLUListElement>('#search-results')!;
  const note = document.querySelector<HTMLElement>('#search-note')!;
  let results: Result[] = [];
  let active = 0;
  let loading: Promise<void> | null = null;
  let loaded = false;
  /** Only the latest choice counts, if an earlier one is still being looked up. */
  let choice = 0;

  const tell = (text: string) => {
    note.textContent = text;
    note.hidden = text === '';
  };

  const close = () => {
    list.hidden = true;
    box.setAttribute('aria-expanded', 'false');
    box.removeAttribute('aria-activedescendant');
  };

  const mark = (index: number) => {
    active = index;
    [...list.children].forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
    list.children[index]?.scrollIntoView({ block: 'nearest' });
    box.setAttribute('aria-activedescendant', `search-result-${index}`);
  };

  const show = () => {
    const before = results;
    results = find(box.value);
    const empty = box.value.trim() === '';
    if (!list.hidden && same(before, results)) return;
    if (empty || results.length === 0) {
      close();
      tell(empty ? '' : say(loaded ? 'Nothing found. Try a planet, star, galaxy, constellation, town or coordinates.' : 'Loading names…'));
      return;
    }
    tell('');
    list.replaceChildren(
      ...results.map(({ name, detail }, i) => {
        const option = document.createElement('li');
        option.id = `search-result-${i}`;
        option.role = 'option';
        const [title, about] = [document.createElement('strong'), document.createElement('span')];
        title.textContent = name;
        about.textContent = detail;
        option.append(title, ' ', about);
        option.addEventListener('click', () => void go(results[i]!));
        return option;
      }),
    );
    list.hidden = false;
    box.setAttribute('aria-expanded', 'true');
    mark(0);
  };

  /** Whether the list already shows these, so that the marked one can stay as it is while more names load. */
  const same = (a: Result[], b: Result[]) => a.length === b.length && a.every(({ name, detail }, i) => name === b[i]!.name && detail === b[i]!.detail);

  const go = async (result: Result) => {
    const mine = ++choice;
    close();
    tell(say('Going to {0}…', result.name));
    after.focus();
    const problem = await choose(result);
    if (mine !== choice) return;
    tell(problem ?? '');
    // Leave what was typed if it led nowhere, so that it can be corrected.
    if (!problem) box.value = keep(result);
  };

  const load = () => {
    const more = () => {
      if (document.activeElement === box) show();
    };
    loading ??= prepare(more).finally(() => {
      loaded = true;
      more();
    });
  };
  box.addEventListener('focus', () => {
    load();
    if (box.value) show();
    // Typing replaces the place that was chosen before.
    box.select();
  });
  box.addEventListener('input', () => {
    load();
    show();
  });
  box.addEventListener('blur', close);
  // Keep the keyboard in the box while an option is clicked, or the list would close first.
  list.addEventListener('pointerdown', (event) => event.preventDefault());
  list.addEventListener('mousedown', (event) => event.preventDefault());

  box.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const open = !list.hidden;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) show();
      else mark((active + (event.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length);
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      void go(results[active]!);
    } else if (event.key === 'Escape') {
      // First the list, then the text, then the box itself.
      event.preventDefault();
      if (open) close();
      else if (box.value) {
        box.value = '';
        tell('');
      } else after.focus();
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.target === box) return;
    event.preventDefault();
    box.focus();
    box.select();
  });
}
