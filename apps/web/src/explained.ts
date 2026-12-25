import { locate } from '@universe/engine';
import { SUN_RADIUS } from '@universe/layers';
import { language } from './language';
import { insideOf } from './particles';
import { DWARF, isCluster, type PlaceholderWorld } from './placeholder/world';
import type { Subject } from './subjects';

/** How something works or came to be, and the page of Wikipedia that says more. */
export type Explanations = Record<string, readonly [text: string, page?: string]>;

export interface Explained {
  text: string;
  /** Where to read more, if there is such a page in this language. */
  url: string | null;
}

/** Every star is one of these. The limits are rough, because kinds of stars have no sharp borders. */
function starTopic({ stars }: PlaceholderWorld, { star }: Subject & { kind: 'star' }): string {
  const { absoluteMagnitude, kelvin, radiusMetres } = stars.facts(star);
  const suns = radiusMetres / SUN_RADIUS;
  if (suns < 0.03) return 'white dwarf';
  if (kelvin < 4300 && absoluteMagnitude > 8.16) return 'red dwarf';
  if (absoluteMagnitude < -4.5) return 'supergiant';
  if (suns > 2.5 && kelvin < 6000) return 'giant star';
  if (kelvin >= 7500) return 'hot star';
  return kelvin < 5200 ? 'orange dwarf' : 'star like the Sun';
}

/** Which of the explanations goes with something. */
export function topicOf(world: PlaceholderWorld, subject: Subject): string {
  switch (subject.kind) {
    case 'body':
      return subject.body.name;
    case 'ground':
      return subject.body.eyeHeight === null ? 'ground of gas' : `ground of ${subject.body.name}`;
    case 'spot': {
      const building = world.earth.buildingAt(subject.spot);
      const landmark = building ? building.landmark : world.earth.landmarkAt(locate(subject.spot.position));
      return landmark?.id ?? (building ? 'building' : 'ground');
    }
    case 'star':
      return starTopic(world, subject);
    case 'exoplanet': {
      const { kind, periodDays } = subject.planet;
      return kind === 'giant' && periodDays < 10 ? 'hot Jupiter' : `${kind} planet`;
    }
    case 'galaxy': {
      const { kind, plain, diameter } = subject.galaxy;
      if (kind === 'red' || kind === 'busy') return `${kind} galaxy`;
      if (kind === 'quasar') return kind;
      // The shapes of the others are not known.
      if (!world.galaxies.properName(subject.galaxy)) return 'galaxy';
      return plain ? 'round galaxy' : diameter < DWARF ? 'small galaxy' : 'spiral galaxy';
    }
    case 'cluster':
      return isCluster(subject.cluster.name) ? 'cluster' : 'group';
    case 'path':
      return subject.system ? 'path of a far planet' : 'path';
    case 'thing': {
      const { atom, part, thing } = subject;
      if (!atom) return `thing ${thing.name}`;
      if (!part) return `atom ${atom.element}`;
      const model = insideOf(atom.element);
      const kind = model.kindOf(part);
      return kind === 'quark' ? (model.quarks[(part as { index: number }).index]!.up ? 'up quark' : 'down quark') : kind;
    }
    default:
      return subject.kind;
  }
}

/** The explanations of a language are only loaded when somebody asks what something is. */
export async function explain(topic: string): Promise<Explained | null> {
  const chosen = language();
  const all = chosen === 'lt' ? (await import('./explained/lithuanian')).EXPLANATIONS : (await import('./explained/english')).EXPLANATIONS;
  const found = all[topic];
  if (!found) return null;
  const [text, page] = found;
  return { text, url: page ? `https://${chosen}.wikipedia.org/wiki/${encodeURIComponent(page.replaceAll(' ', '_'))}` : null };
}
