import { language, onLanguage, preferredLanguage, rememberLanguage, say, speak, type Language } from './language';

const ATTRIBUTES = ['aria-label', 'title', 'placeholder'];
const hasWords = (text: string | null): text is string => text !== null && /\p{L}/u.test(text);

/** Everything that is written in the page itself, and how to write it again in another language. */
function readPage(root: HTMLElement): (() => void)[] {
  const parts: (() => void)[] = [];
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    const text = node.nodeValue;
    if (!hasWords(text) || node.parentElement!.closest('script, #language')) continue;
    // The spaces around it belong to the sentence that it is a part of.
    const [, before, inner, after] = /^(\s*)(.*?)(\s*)$/s.exec(text)!;
    const [part, key] = [node, inner!.replace(/\s+/g, ' ')];
    parts.push(() => (part.nodeValue = `${before}${say(key)}${after}`));
  }
  for (const name of ATTRIBUTES) {
    for (const element of root.querySelectorAll(`[${name}]:not(#language)`)) {
      const text = element.getAttribute(name);
      if (hasWords(text)) parts.push(() => element.setAttribute(name, say(text)));
    }
  }
  return parts;
}

/** The button that switches between English and Lithuanian. Call before anything else is written on the page. */
export function attachLanguage(): void {
  const button = document.querySelector<HTMLButtonElement>('#language')!;
  const page = readPage(document.body);
  onLanguage(() => {
    document.documentElement.lang = language();
    for (const write of page) write();
    // It says what it leads to, in that language.
    const other = language() === 'lt' ? 'en' : 'lt';
    button.lang = other;
    button.title = other === 'lt' ? 'Lietuviškai' : 'In English';
    button.setAttribute('aria-label', other === 'lt' ? 'LT, lietuviškai' : 'EN, in English');
    for (const name of button.querySelectorAll<HTMLElement>('span')) name.classList.toggle('chosen', name.textContent === language().toUpperCase());
  });
  const change = async (next: Language) => {
    try {
      await speak(next);
    } catch (error) {
      console.warn('The other language did not load', error);
    }
  };
  button.addEventListener('click', () => {
    const next = language() === 'lt' ? 'en' : 'lt';
    rememberLanguage(next);
    void change(next);
  });
  void change(preferredLanguage());
}
