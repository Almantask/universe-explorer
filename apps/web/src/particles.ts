import { Vector3 } from 'three';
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
/** Picometres in the radius of a hydrogen atom, after Bohr. */
const BOHR = 52.9177;

/**
 * Of the most common kind of each element: how many protons and neutrons are in its nucleus. And how
 * many electrons are drawn in each shell. Metals are without the outermost ones, which they share or give
 * away, and chlorine has the one that it takes. The last number is for the inner part of the third shell.
 */
const MAKEUP: Record<string, { protons: number; neutrons: number; shells: number[]; inner?: number }> = {
  H: { protons: 1, neutrons: 0, shells: [1] },
  C: { protons: 6, neutrons: 6, shells: [2, 4] },
  N: { protons: 7, neutrons: 7, shells: [2, 5] },
  O: { protons: 8, neutrons: 8, shells: [2, 6] },
  Na: { protons: 11, neutrons: 12, shells: [2, 8] },
  Mg: { protons: 12, neutrons: 12, shells: [2, 8] },
  Al: { protons: 13, neutrons: 14, shells: [2, 8] },
  Si: { protons: 14, neutrons: 14, shells: [2, 8, 4] },
  P: { protons: 15, neutrons: 16, shells: [2, 8, 5] },
  S: { protons: 16, neutrons: 16, shells: [2, 8, 6] },
  Cl: { protons: 17, neutrons: 18, shells: [2, 8, 8] },
  K: { protons: 19, neutrons: 20, shells: [2, 8, 8] },
  Ca: { protons: 20, neutrons: 20, shells: [2, 8, 8] },
  Mn: { protons: 25, neutrons: 30, shells: [2, 8, 8], inner: 5 },
  Fe: { protons: 26, neutrons: 30, shells: [2, 8, 8], inner: 6 },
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
}

/** The inside of an atom of some element. */
export class AtomModel {
  readonly protons: number;
  readonly neutrons: number;
  /** How many electrons are drawn in each shell. */
  readonly shells: readonly number[];
  readonly nucleons: readonly Nucleon[];
  readonly quarks: readonly Quark[];
  readonly electrons: readonly Electron[];
  /** Femtometres from the middle of the nucleus to its edge. */
  readonly nucleusRadius: number;

  constructor(element: string) {
    const makeup = MAKEUP[element];
    if (!makeup) throw new Error(`Nothing is known about the inside of ${element}`);
    const { protons, neutrons, shells, inner = 0 } = makeup;
    [this.protons, this.neutrons] = [protons, neutrons];
    this.shells = shells.map((count, i) => count + (i === 2 ? inner : 0));
    const random = seededRandom(100 * protons + 7);
    this.nucleons = pack(protons, neutrons, random);
    this.nucleusRadius = Math.max(...this.nucleons.map(({ at }) => at.length())) + PROTON_RADIUS;
    this.quarks = this.nucleons.flatMap(({ proton, at }, nucleon) => trio(random).map((offset, i): Quark => ({ up: i === 0 || (i === 1 && proton), nucleon, at: at.clone().add(offset) })));
    this.electrons = scatter(protons, shells, inner, random);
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

/** Every atom of an element looks the same, so each is only made once. */
export function insideOf(element: string): AtomModel {
  let model = models.get(element);
  if (!model) models.set(element, (model = new AtomModel(element)));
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

/** Places where the electrons could be: as many dots for each. Worked out after Slater's rules, which say how much of the pull of the nucleus each one feels. */
function scatter(protons: number, shells: readonly number[], inner: number, random: () => number): Electron[] {
  const groups = shells.map((count, shell) => ({ shell, count, screened: count - 1 === 0 ? 0 : (shell === 0 ? 0.3 : 0.35) * (count - 1) + shells.slice(0, shell).reduce((sum, other, i) => sum + (i === shell - 1 ? 0.85 : 1) * other, 0) }));
  if (inner > 0) groups.push({ shell: 2, count: inner, screened: 0.35 * (inner - 1) + shells.reduce((sum, count) => sum + count, 0) });
  const all = groups.reduce((sum, { count }) => sum + count, 0);
  return groups.flatMap(({ shell, count, screened }) => {
    const n = shell + 1;
    const pull = (protons - screened) / n / BOHR;
    return Array.from({ length: Math.round((DOTS * count) / all) }, () => {
      // How likely each distance is follows a gamma distribution.
      let away = 0;
      for (let i = 0; i < 2 * n + 1; i++) away -= Math.log(1 - random());
      return { shell, at: direction(random).multiplyScalar(away / (2 * pull)) };
    });
  });
}

function direction(random: () => number): Vector3 {
  const z = 2 * random() - 1;
  const turn = 2 * Math.PI * random();
  const level = Math.sqrt(1 - z * z);
  return new Vector3(level * Math.cos(turn), level * Math.sin(turn), z);
}
