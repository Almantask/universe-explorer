import { Vector3 } from 'three';
import { direction, orbitalsOf, shellsOf, type Orbital } from './orbitals';
import { seededRandom } from './placeholder/clouds';

/** What an atom is made of, as far down as anybody knows. How many there are of each was measured. How they are arranged here is only a picture. */

/** Something inside an atom. Nucleons are numbered from the middle of the nucleus, and the quarks of the first come first. */
export type Part =
  | { kind: 'nucleus' }
  | { kind: 'nucleon'; index: number }
  | { kind: 'quark'; index: number }
  | { kind: 'electron'; index: number };
export type PartKind = 'proton' | 'neutron' | 'quark' | 'electron' | 'nucleus';

/** A proton is this many femtometres from its middle to its edge, as far as it has one. A neutron is about as large. */
export const PROTON_RADIUS = 0.84;
/** No quark and no electron can be larger than this, in metres from the middle to the edge, or it would have been noticed. */
export const QUARK_LIMIT = 4.3e-19;
export const ELECTRON_LIMIT = 2.8e-19;
/** Femtometres between the middles of two neighbours, which follows from how dense nuclei are. */
const APART = 1.9;
/** The quarks are drawn this many femtometres from the middle of their proton. */
const QUARKS_AT = 0.42;
/** So many ways to mix protons and neutrons are tried. */
const MIXED = 80;
/** Roughly where the view comes from, so that three quarks are not seen in a line. */
const TOWARDS_VIEW = new Vector3(0.2, -0.65, 0.73);
/** So many dots for the electrons of one atom. */
const DOTS = 9000;

/** Protons and neutrons in the nucleus of the most common kind of each element. */
const MAKEUP: Record<string, [number, number]> = {
  H: [1, 0], C: [6, 6], N: [7, 7], O: [8, 8], Na: [11, 12], Mg: [12, 12], Al: [13, 14], Si: [14, 14],
  P: [15, 16], S: [16, 16], Cl: [17, 18], K: [19, 20], Ca: [20, 20], Mn: [25, 30], Fe: [26, 30],
};

export interface Nucleon {
  proton: boolean;
  /** Femtometres from the middle of the nucleus. */
  at: Vector3;
}
export interface Quark {
  /** Up or down. */
  up: boolean;
  nucleon: number;
  /** Femtometres from the middle of the nucleus. */
  at: Vector3;
}
export interface Electron {
  /** Counted from the inside, from 0. */
  shell: number;
  /** One of the places where it could be, in picometres from the nucleus. */
  at: Vector3;
  /** Which of the waves around the nucleus it belongs to, and whether there is a crest (1) or a trough (-1). */
  orbital: number;
  sign: number;
}

/** The inside of an atom of some element, which shares electrons with neighbours that are these ways off, in picometres. */
export class AtomModel {
  readonly protons: number;
  readonly neutrons: number;
  /** How many electrons are drawn in each shell. */
  readonly shells: readonly number[];
  readonly nucleons: readonly Nucleon[];
  readonly quarks: readonly Quark[];
  readonly orbitals: readonly Orbital[];
  readonly electrons: readonly Electron[];
  /** The ways to the atoms that it shares electrons with. */
  readonly bonds: readonly Vector3[];
  /** Femtometres from the middle of the nucleus to its edge. */
  readonly nucleusRadius: number;

  constructor(element: string, bonds: readonly Vector3[] = []) {
    const makeup = MAKEUP[element];
    if (!makeup) throw new Error(`Nothing is known about the inside of ${element}`);
    const [protons, neutrons] = makeup;
    [this.protons, this.neutrons] = [protons, neutrons];
    this.shells = shellsOf(element);
    this.bonds = bonds;
    const random = seededRandom(100 * protons + 7);
    this.nucleons = pack(protons, neutrons, random);
    this.nucleusRadius = Math.max(...this.nucleons.map(({ at }) => at.length())) + PROTON_RADIUS;
    this.quarks = this.nucleons.flatMap(({ proton, at }, nucleon) => trio(random).map((offset, i): Quark => ({ up: i === 0 || (i === 1 && proton), nucleon, at: at.clone().add(offset) })));
    this.orbitals = orbitalsOf(element, bonds);
    // As many dots for each electron, and always as many in all, so that links to one of them keep working.
    const each = DOTS / this.shells.reduce((sum, count) => sum + count, 0);
    let [whole, made] = [0, 0];
    this.electrons = this.orbitals.flatMap(({ shell, electrons, sample }, orbital) => {
      whole += electrons * each;
      const count = Math.round(whole) - made;
      made += count;
      return Array.from({ length: count }, (): Electron => ({ shell, orbital, ...sample(random) }));
    });
  }

  /** The nucleon that something inside the nucleus belongs to. The one in the middle for the nucleus itself, and none for an electron. */
  nucleonOf(part: Part | null): number | null {
    if (part?.kind === 'electron') return null;
    if (part?.kind === 'nucleon') return part.index;
    return part?.kind === 'quark' ? this.quarks[part.index]!.nucleon : 0;
  }

  /** The quark that the way into a part ends at, if it does not end at an electron. */
  quarkOf(part: Part | null): number | null {
    if (part?.kind === 'quark') return part.index;
    const nucleon = this.nucleonOf(part);
    return nucleon === null ? null : 3 * nucleon;
  }

  /** What a part is. */
  kindOf(part: Part): PartKind {
    return part.kind === 'nucleon' ? (this.nucleons[part.index]!.proton ? 'proton' : 'neutron') : part.kind;
  }

  has(part: Part): boolean {
    return part.kind === 'nucleus' || part.index < { nucleon: this.nucleons, quark: this.quarks, electron: this.electrons }[part.kind].length;
  }

  /** The first part of a kind, or null if there is none: hydrogen has no neutron. */
  find(kind: PartKind): Part | null {
    if (kind === 'nucleus') return { kind };
    // One from the outermost shell, where there is room around it.
    if (kind === 'electron') return { kind, index: this.electrons.length - 1 };
    if (kind === 'quark') return { kind, index: 0 };
    const index = this.nucleons.findIndex(({ proton }) => proton === (kind === 'proton'));
    return index < 0 ? null : { kind: 'nucleon', index };
  }

  /**
   * Where the view into a part is turned around, in picometres from the nucleus, from this many metres away. On the way
   * in it moves over from the middle of a proton to one of its quarks, because there is nothing in the middle.
   */
  centre(part: Part | null, metres: number): Vector3 {
    if (part?.kind === 'electron') return this.electrons[part.index]!.at.clone();
    const quark = this.quarks[this.quarkOf(part)!]!;
    if (part?.kind === 'quark') return quark.at.clone().multiplyScalar(1e-3);
    const middle = this.nucleons[quark.nucleon]!.at;
    const [far, near] = [3e-15, 5e-16];
    const share = Math.min(1, Math.max(0, Math.log(far / metres) / Math.log(far / near)));
    return middle.clone().lerp(quark.at, share * share * (3 - 2 * share)).multiplyScalar(1e-3);
  }
}

const models = new Map<string, AtomModel>();
/** Only so many are kept: each has thousands of dots. */
const MOST_MODELS = 40;

/** Atoms of an element whose neighbours lie the same way look the same, so each is only made once. */
export function insideOf(element: string, bonds: readonly Vector3[] = []): AtomModel {
  const key = [element, ...bonds.map(({ x, y, z }) => `${Math.round(x)},${Math.round(y)},${Math.round(z)}`)].join(' ');
  let model = models.get(key);
  if (!model) {
    if (models.size >= MOST_MODELS) models.delete(models.keys().next().value!);
    models.set(key, (model = new AtomModel(element, bonds)));
  }
  return model;
}

/** Puts balls as close together as the protons and neutrons in a nucleus are. The first is a proton, in the middle. */
function pack(protons: number, neutrons: number, random: () => number): Nucleon[] {
  const count = protons + neutrons;
  const places = Array.from({ length: count }, (_, i) => (i === 0 ? new Vector3() : direction(random).multiplyScalar(APART * count ** (1 / 3) * (0.4 + random()))));
  const gap = new Vector3();
  for (let round = 0; round < 260; round++) {
    // Pulled together, and pushed apart where they are too close.
    for (const at of places) at.multiplyScalar(round < 200 ? 0.985 : 0.999);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < i; j++) {
        gap.subVectors(places[i]!, places[j]!);
        const short = APART - gap.length();
        if (short <= 0) continue;
        gap.setLength(short * (j === 0 ? 1 : 0.5));
        places[i]!.add(gap);
        if (j > 0) places[j]!.sub(gap);
      }
    }
  }
  places.sort((a, b) => a.length() - b.length());
  // Like charges push each other away, so protons and neutrons are mixed: of many ways, the one where that takes least.
  const kinds = Array.from({ length: count }, (_, i) => i < protons);
  let best = kinds;
  let least = Infinity;
  for (let round = 0; round < MIXED && neutrons > 0; round++) {
    for (let i = count - 1; i > 1; i--) {
      const other = 1 + Math.floor(random() * i);
      [kinds[i], kinds[other]] = [kinds[other]!, kinds[i]!];
    }
    const charged = places.filter((_, i) => kinds[i]);
    const push = charged.reduce((sum, at, i) => charged.slice(0, i).reduce((more, other) => more + 1 / at.distanceTo(other), sum), 0);
    if (push < least) [best, least] = [[...kinds], push];
  }
  return places.map((at, i) => ({ at, proton: best[i]! }));
}

/** Three places round the middle of a proton or neutron, as far from each other as they can be. */
function trio(random: () => number): Vector3[] {
  const axis = direction(random).multiplyScalar(0.45).add(TOWARDS_VIEW).normalize();
  const first = new Vector3().crossVectors(axis, direction(random)).setLength(QUARKS_AT);
  return [0, 1, 2].map((i) => first.clone().applyAxisAngle(axis, (i * 2 * Math.PI) / 3));
}
