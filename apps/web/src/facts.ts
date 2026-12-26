import { language } from './language';

/** Short facts, by what they are about. Each stands on its own. */
export type Facts = Record<string, readonly string[]>;

/** Only fetched once somebody wants to read them. */
export const loadFacts = async (): Promise<Facts> => (language() === 'lt' ? (await import('./facts/lithuanian')).FACTS : (await import('./facts/english')).FACTS);

export interface Fact {
  /** The same in every language. */
  id: string;
  text: string;
}

/** All that there is to tell somewhere, the best first: what is known about just this in turn with what was worked out for it, and then the rest. */
export function tellOf(facts: Facts, topics: readonly string[], workedOut: readonly Fact[]): Fact[] {
  const [own = [], ...others] = topics.filter((topic) => facts[topic]).map((topic) => facts[topic]!.map((text, i): Fact => ({ id: `${topic} ${i}`, text })));
  const inTurn = Array.from({ length: Math.max(own.length, workedOut.length) }, (_, i) => [own[i], workedOut[i]]).flat();
  return [...inTurn, ...others.flat()].filter((fact) => fact !== undefined);
}

/** Remembers what has been told, so that nothing comes again before the rest has been told too, also after a while somewhere else. */
export class Teller {
  private readonly told = new Map<string, number>();
  private last = '';

  next(facts: readonly Fact[]): Fact | null {
    const times = ({ id }: Fact) => this.told.get(id) ?? 0;
    const others = facts.length > 1 ? facts.filter(({ id }) => id !== this.last) : facts;
    const least = Math.min(...others.map(times));
    const chosen = others.find((fact) => times(fact) === least);
    if (!chosen) return null;
    this.told.set(chosen.id, least + 1);
    this.last = chosen.id;
    return chosen;
  }
}
